import { expect, test } from '@playwright/test';

const KEY = 'gaming_zone_tycoon_save_v1';

test('original station models upgrade through all four tiers and survive reload', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  const oldModelRequests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/models\/(equipment\/(chairs|pcs|monitors|keyboards|mice|speakers)|furniture\/desks)\//.test(request.url())) {
      oldModelRequests.push(request.url());
    }
  });
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('const game = new Game(canvas, uiContainer);',
      'const game = new Game(canvas, uiContainer); window.stationModelGame = game;') });
  });
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const fixture = await saved();
  const id = fixture.stations[0].id;
  // Legacy station save with an existing installed part and no headphone field.
  fixture.neighborhood.view = 'lounge';
  delete fixture.stations[0].headphoneLevel;
  fixture.workshop.parts = [{ id: 'station_fixture_gpu', partId: 'gpu_t4', stationId: id }];
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.getItem('station-model-fixture')) return;
    localStorage.setItem(key, JSON.stringify(fixture));
    sessionStorage.setItem('station-model-fixture', '1');
  }, { key: KEY, fixture });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.evaluate((id) => {
    const game = (window as any).stationModelGame;
    game.stationInspector.inspectStation(game.placementSystem.stations.get(id));
  }, id);
  expect((await saved()).stations[0].headphoneLevel).toBe(1);
  await page.getByRole('button', { name: 'Upgrades', exact: true }).click();
  const components = [
    ['pc', 'pcLevel'], ['monitor', 'monitorLevel'], ['chair', 'chairLevel'], ['desk', 'deskLevel'],
    ['kb', 'keyboardLevel'], ['mouse', 'mouseLevel'], ['speaker', 'speakerLevel'], ['headphones', 'headphoneLevel']
  ] as const;
  for (let level = 2; level <= 4; level++) {
    for (const [button, field] of components) {
      await page.locator(`#upgrade-${button}-btn`).click();
      await expect.poll(async () => (await saved()).stations[0][field]).toBe(level);
    }
  }
  await page.locator('#close-inspector-btn').click();
  await page.screenshot({ path: info.outputPath('tier-four-station.png') });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const restored = await saved();
  expect(restored.stations[0].id).toBe(id);
  expect(restored.workshop.parts).toEqual(fixture.workshop.parts);
  for (const [, field] of components) expect(restored.stations[0][field]).toBe(4);
  const meshes = await page.evaluate((id) => (window as any).stationModelGame.placementSystem.stations.get(id).group.children
    .map((child: { name: string }) => child.name).filter((name: string) => name.startsWith('builtin:station-')), id);
  expect(meshes).toHaveLength(8);
  expect(meshes.every((name: string) => name.endsWith('-4'))).toBe(true);
  expect(oldModelRequests).toEqual([]);
  expect(errors).toEqual([]);
});
