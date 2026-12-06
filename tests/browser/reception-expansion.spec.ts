import { expect, test } from '@playwright/test';

test('reception adds four fixed counters and restores the enlarged lobby', async ({ page }) => {
  const key = 'gaming_zone_tycoon_save_v1';
  await page.route(/\/src\/main\.ts(?:\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('const game = new Game(canvas, uiContainer);',
      'const game = new Game(canvas, uiContainer); window.receptionGame = game;') });
  });
  const ready = () => expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
  const inspect = () => page.evaluate(() => {
    const game = (window as any).receptionGame;
    game.stationInspector.inspectReception(game.placementSystem.receptionDesk);
  });
  await page.goto('/');
  await ready();
  await page.locator('.world-hotspot[data-place="lounge"]').click();
  await inspect();
  await expect(page.locator('#move-item-btn')).toHaveCount(0);
  const initial = await saved();
  for (let count = 2; count <= 4; count++) {
    await page.locator('#add-reception-counter').click();
    await expect.poll(async () => (await saved()).receptions.length).toBe(count);
  }
  await expect(page.locator('#add-reception-counter')).toHaveCount(0);
  const expanded = await saved();
  expect(expanded.receptionWingSize).toBe(4);
  expect(expanded.receptions.map((entry: { gridZ: number }) => entry.gridZ)).toEqual([2, 1, 0, -1]);
  expect(expanded.business.today.purchases - initial.business.today.purchases).toBe(900);
  const fixture = { ...expanded, receptions: expanded.receptions.map((desk: { gridZ: number }, index: number) =>
    ({ ...desk, gridZ: 2 - index * 4 })) };
  // Seed the previous four-meter spacing to verify the compact layout migrates without changing desk IDs.
  await page.addInitScript(({ key, fixture }) => {
    if (sessionStorage.getItem('reception-spacing-fixture')) return;
    localStorage.setItem(key, JSON.stringify(fixture));
    sessionStorage.setItem('reception-spacing-fixture', '1');
  }, { key, fixture });
  await page.reload();
  await ready();
  expect((await saved()).receptions).toEqual(expanded.receptions);
  expect((await saved()).receptionWingSize).toBe(4);
  const walls = await page.evaluate(() => (window as any).receptionGame.placementSystem.collisionSystem.fixedObstacles);
  expect(walls.some((wall: { minZ: number }) => wall.minZ < -2)).toBe(true);
  const spacing = await page.evaluate(() => {
    const game = (window as any).receptionGame;
    const desk = game.placementSystem.receptionDesk;
    const staff = desk.getStaffPosition();
    const guest = desk.getCustomerQueuePosition(0);
    return {
      staff: staff.distanceTo(desk.group.position),
      guest: guest.distanceTo(desk.group.position),
      queue: guest.distanceTo(desk.getCustomerQueuePosition(1)),
      player: staff.distanceTo(game.customerSystem.player.group.position)
    };
  });
  expect(spacing.staff).toBeCloseTo(.94);
  expect(spacing.guest).toBeCloseTo(.94);
  expect(spacing.queue).toBeCloseTo(.68);
  expect(spacing.player).toBeLessThan(.08);
  await page.evaluate(() => {
    const game = (window as any).receptionGame;
    game.staffSystem.hire('receptionist');
    const [, desk] = [...game.placementSystem.receptionDesks.values()] as any[];
    game.workforce.assignReceptionist(desk.id, game.workforce.receptionists[0].id);
  });
  await expect.poll(() => page.evaluate(() => {
    const game = (window as any).receptionGame;
    const [, desk] = [...game.placementSystem.receptionDesks.values()] as any[];
    for (let step = 0; step < 20 && !game.workforce.receptionistAt(desk); step++) game.workforce.update(.05);
    const employee = game.workforce.receptionistAt(desk);
    const target = desk.getStaffPosition();
    return employee ? Math.hypot(employee.x - target.x, employee.z - target.z) : Infinity;
  }), { timeout: 30000 }).toBeLessThan(.12);
});
