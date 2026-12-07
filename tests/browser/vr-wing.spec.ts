import { expect, test } from '@playwright/test';
import { VR_MAX_SYSTEMS, VR_UNLOCK_REPUTATION, VR_UNLOCK_WING, vrBaySlot } from '../../src/data/VRRoom.ts';

test('Reception unlocks the VR Wing, buys ten automatic bays and saves upgraded rigs', async ({ page }, info) => {
  test.setTimeout(180000);
  const key = 'gaming_zone_tycoon_save_v1';
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('const game = new Game(canvas, uiContainer);',
      'const game = new Game(canvas, uiContainer); window.vrWingGame = game;') });
  });
  const ready = () => expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
  const property = async () => {
    await page.getByRole('button', { name: 'District and camera', exact: true }).click();
    await page.locator('.district-options summary').click();
    await page.getByRole('button', { name: 'Property', exact: true }).click();
  };
  const add = page.locator('#add-vr-system');
  await page.goto('/');
  await ready();
  await property();
  await expect(page.getByRole('dialog')).toContainText(`Requires expansion ${VR_UNLOCK_WING}`);
  await page.getByRole('button', { name: 'Open Reception' }).click();
  await expect(page.locator('.station-inspector')).toContainText(`Expansion 0 / ${VR_UNLOCK_WING}`);
  await expect(add).toHaveCount(0);

  const fixture = await saved();
  fixture.expansionCount = VR_UNLOCK_WING;
  fixture.economy.reputation = VR_UNLOCK_REPUTATION - 1;
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.getItem('vr-wing-fixture')) return;
    sessionStorage.setItem('vr-wing-fixture', '1');
    localStorage.setItem(key, JSON.stringify(fixture));
  }, { key, fixture });
  await page.reload();
  await ready();
  await property();
  await page.getByRole('button', { name: 'Open Reception' }).click();
  await expect(page.locator('.station-inspector')).toContainText(`Reputation ${(VR_UNLOCK_REPUTATION - 1).toFixed(1)}%`);
  await expect(add).toHaveCount(0);
  await page.evaluate((minimum) => {
    const game = (window as any).vrWingGame;
    game.economySystem.reputation = minimum;
    game.stationInspector.refreshReception();
  }, VR_UNLOCK_REPUTATION);
  const systems = async () => (await saved()).facilities.filter((entry: { vrWing?: boolean }) => entry.vrWing);
  await expect(add).toContainText('Open VR Wing');
  for (let count = 1; count <= VR_MAX_SYSTEMS; count++) {
    await add.click();
    await expect.poll(async () => (await systems()).length).toBe(count);
    if (count === 1) await expect(add).toContainText('Add VR System');
  }
  await expect(add).toHaveCount(0);
  const before = await systems();
  expect(before.map(({ gridX, gridZ }: { gridX: number; gridZ: number }) => ({ gridX, gridZ })))
    .toEqual(Array.from({ length: VR_MAX_SYSTEMS }, (_, index) => vrBaySlot(index)));
  await page.getByRole('button', { name: 'View VR Wing' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-world-view', 'lounge');
  await expect(page.locator('body')).toHaveAttribute('data-camera-moving', 'false');
  await page.evaluate(() => {
    const game = (window as any).vrWingGame;
    const system = [...game.placementSystem.facilities.values()].find((entry: any) => entry.vrWing);
    game.stationInspector.inspectFacility(system);
  });
  await expect(page.locator('#move-item-btn')).toHaveCount(0);
  for (let tier = 2; tier <= 5; tier++) {
    await page.locator('#upgrade-facility-btn').click();
    await expect(page.locator('.inspector-header h3')).toHaveText(`LEVEL ${tier}/5`);
  }
  await page.locator('[data-vr-upgrade="0"]').click();
  await expect.poll(async () => (await systems())[0].vrEquipment[0]).toBe(2);
  await page.locator('#close-inspector-btn').click();
  await page.screenshot({ path: info.outputPath('vr-wing.png') });
  await page.reload();
  await ready();
  const restored = await systems();
  expect(restored.map((system: { id: string }) => system.id)).toEqual(before.map((system: { id: string }) => system.id));
  expect(restored[0].level).toBe(5);
  expect(restored[0].vrEquipment[0]).toBe(2);
  expect(errors).toEqual([]);
});

test('the starter VR room uses the shared floor and guests visibly run with a blaster', async ({ page }, info) => {
  const key = 'gaming_zone_tycoon_save_v1';
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('const game = new Game(canvas, uiContainer);',
      'const game = new Game(canvas, uiContainer); window.vrWingGame = game;') });
  });
  const ready = () => expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.goto('/');
  await ready();
  const fixture = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
  fixture.expansionCount = VR_UNLOCK_WING;
  fixture.economy.reputation = 90;
  fixture.neighborhood.view = 'lounge';
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.getItem('vr-visual-fixture')) return;
    sessionStorage.setItem('vr-visual-fixture', '1');
    localStorage.setItem(key, JSON.stringify(fixture));
  }, { key, fixture });
  await page.reload();
  await ready();
  await page.evaluate(() => {
    const game = (window as any).vrWingGame;
    game.stationInspector.inspectReception(game.placementSystem.receptionDesk);
  });
  await page.locator('#add-vr-system').click();
  await expect(page.locator('.station-inspector')).toContainText('VR Wing · 1/10 systems');
  await page.locator('#view-vr-wing').click();
  const state = await page.evaluate(async () => {
    const game = (window as any).vrWingGame;
    const wing = game.sceneManager.scene.getObjectByName('VR Wing');
    const floorOverlay = wing.children.some((part: any) => part.geometry?.parameters?.width === 3.98);
    const tallOpaqueSides = wing.children.filter((part: any) => part.geometry?.parameters?.height === 2.72);
    const rig = [...game.placementSystem.facilities.values()].find((facility: any) => facility.vrWing) as any;
    const system = game.customerSystem;
    game.clock.getDelta = () => 0;
    const guest = await system.createCustomer('vr-demo', rig.getApproachPosition());
    if (!guest.visitFacility(rig)) throw new Error('The guest could not reach the VR rig.');
    system.addCustomer(guest);
    for (let frame = 0; frame < 95; frame++) guest.update(.05);
    const blaster = guest.group.getObjectByName('VR game blaster');
    game.cameraController.setCenter(rig.group.position.clone().setY(.85));
    game.cameraController.zoomBy(.27);
    game.cameraController.update(1);
    return { floorOverlay, tallOpaqueSides: tallOpaqueSides.length, running: rig.inUse && !!blaster?.visible };
  });
  expect(state).toEqual({ floorOverlay: false, tallOpaqueSides: 0, running: true });
  await page.screenshot({ path: info.outputPath('vr-room-running.png') });
});
