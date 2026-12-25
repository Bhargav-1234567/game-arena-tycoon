import { expect, test } from '@playwright/test';
import { getCookingLevel, getRecipe, COOKING_RECIPES } from '../../src/gamelab/cooking/catalog.ts';

test('Cooking Rush tickets drive a real shift and the kitchen survives pause', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Game Lab', exact: true }).click();
  await page.locator('[data-launch-game="game_04"]').click();
  await expect(page.locator('.cook-ticket')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close workshop' })).toBeInViewport();
  expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.locator('.cook-dining-room .cook-cafe-customer')).toBeVisible();
  await expect(page.locator('.cook-worktop .cook-pan')).toBeVisible();
  await expect(page.locator('.cook-prep-counter')).toHaveText('');
  expect(await page.locator('.cook-worktop').evaluate((node) => getComputedStyle(node).transform)).not.toBe('none');
  const sprite = page.locator('.cook-ingredient .cook-food-sprite').first();
  await expect(sprite).toBeVisible();
  const atlasWidth = await sprite.evaluate(async (node) => {
    const url = getComputedStyle(node).backgroundImage.slice(5, -2);
    const image = new Image();
    image.src = url;
    await image.decode();
    return image.naturalWidth;
  });
  expect(atlasWidth).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('cooking-counter.png') });
  await page.getByRole('button', { name: 'Kitchen camera' }).click();
  const canvas = page.locator('.cook-3d-canvas');
  await canvas.evaluate((node) => node.dataset.pauseProbe = 'retained');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kitchen Paused' })).toBeVisible();
  await page.getByRole('dialog', { name: 'Game paused' }).getByRole('button', { name: 'Resume' }).click();
  await expect(canvas).toHaveAttribute('data-pause-probe', 'retained');
  await page.getByRole('button', { name: 'Kitchen camera' }).click();

  for (let served = 1; served <= getCookingLevel(1).targetOrders; served++) {
    const ticket = page.locator('.cook-ticket-waiting');
    await expect(ticket).toBeVisible();
    const name = await ticket.locator('strong').innerText();
    const recipe = getRecipe(COOKING_RECIPES.find((entry) => entry.name === name)!.id);
    for (const ingredient of recipe.ingredients) {
      await page.locator(`[data-cook-ing="${ingredient}"]`).click();
      await expect(page.locator(`[data-cook-ing="${ingredient}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator(`[data-cook-prepared="${ingredient}"]`)).toBeVisible();
    }
    await page.getByRole('button', { name: 'Cook order' }).click();
    await expect(page.locator('[data-cook-prep]')).toBeVisible();
    await expect(page.locator('.cook-pan .cook-food-dish')).toBeVisible();
    await expect(page.locator('[data-cook-prepared]')).toHaveCount(0);
    await expect(page.locator('.cook-pass-plate .cook-food-dish')).toBeVisible();
    await page.getByRole('button', { name: `Serve ${name}` }).click();
    await expect(page.locator('[data-cook-orders]')).toContainText(String(served));
  }

  await expect(page.getByRole('heading', { name: 'Kitchen Mastered!' })).toBeVisible();
  const workshop = await page.evaluate(() => JSON.parse(localStorage.getItem('gaming_zone_tycoon_save_v1')!).workshop);
  expect(workshop.miniGames.game_04.completedLevels).toContain(1);
  expect(workshop.pass.points).toBe(10);
  expect(errors).toEqual([]);
});
