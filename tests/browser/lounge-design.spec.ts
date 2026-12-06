import { expect, test } from '@playwright/test';

const KEY = 'gaming_zone_tycoon_save_v1_layout_preview';

test('lounge interior finishes persist through view changes and reload', async ({ page }, info) => {
  const issues: string[] = [];
  page.on('pageerror', (error) => issues.push(error.message));
  page.on('console', (message) => {
    if (message.text().startsWith('Starter furniture could not be placed:')) issues.push(message.text());
  });
  const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
  await page.goto('/?layout-preview=1');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.screenshot({ path: info.outputPath('storefront.png') });
  const before = await saved();
  expect(before.lobbyLayout).toBe('zoned');
  expect(before.stations).toHaveLength(2);
  expect(before.receptions).toHaveLength(1);
  expect(before.receptions[0]).toEqual(expect.objectContaining({ gridX: -3, gridZ: 2, rotationIndex: 1 }));
  expect(before.facilities.filter((entry: { itemId: string }) => entry.itemId === 'vending')).toHaveLength(2);
  expect(before.facilities).toEqual(expect.arrayContaining([
    expect.objectContaining({ itemId: 'sofa', gridX: 6 }),
    expect.objectContaining({ itemId: 'arcade', gridX: -6 }),
  ]));
  await page.getByRole('button', { name: 'District and camera', exact: true }).click();
  await page.locator('.district-options').locator('summary').click();
  await page.getByRole('button', { name: 'Property', exact: true }).click();
  for (const key of ['entrance', 'walls', 'lighting', 'cooling', 'decor']) {
    await page.locator(`[data-world-action="finish-${key}"]`).click();
  }
  const after = await saved();
  expect(after.neighborhood.loungeDesign).toEqual({ entrance: 2, walls: 2, lighting: 2, cooling: 2, decor: 2 });
  expect(after.neighborhood.frontageLevel).toBe(before.neighborhood.frontageLevel);
  expect(after.stations.map((station: { id: string }) => station.id)).toEqual(before.stations.map((station: { id: string }) => station.id));
  expect(after.receptions.map((desk: { id: string }) => desk.id)).toEqual(before.receptions.map((desk: { id: string }) => desk.id));
  await page.getByRole('button', { name: 'Close district panel' }).click();
  await page.locator('.world-hotspot[data-place="lounge"]').click();
  await expect(page.locator('body')).toHaveAttribute('data-world-view', 'lounge');
  await expect(page.locator('body')).toHaveAttribute('data-camera-moving', 'false');
  await page.screenshot({ path: info.outputPath('lounge.png') });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const reloaded = await saved();
  expect(reloaded.lobbyLayout).toBe('zoned');
  expect(await page.evaluate(() => localStorage.getItem('gaming_zone_tycoon_save_v1'))).toBeNull();
  expect(reloaded.neighborhood.loungeDesign).toEqual(after.neighborhood.loungeDesign);
  expect(issues).toEqual([]);
});
