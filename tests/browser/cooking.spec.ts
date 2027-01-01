import { expect, test } from '@playwright/test';
import { getCookingLevel, getRecipe } from '../../src/gamelab/cooking/catalog.ts';

test('Cooking Rush tickets drive a real shift and the kitchen survives pause', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Game Lab', exact: true }).click();
  await page.locator('[data-launch-game="game_04"]').click();
  await expect(page.locator('[data-cr-shift]')).toHaveCount(100);
  await page.locator('[data-action="cr-play"]').click();
  await page.locator('[data-action="cr-dismiss"]').click();
  await expect(page.locator('.cr-ticket').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to shifts' })).toBeInViewport();
  await expect(page.locator('.cr-tray img').first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('cooking-counter.png') });
  await page.getByRole('button', { name: 'Kitchen camera' }).click();
  const canvas = page.locator('.cr-camera canvas');
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kitchen paused' })).toBeVisible();
  await page.locator('.cr-modal [data-action="cooking-pause"]').click();
  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Kitchen camera' }).click();

  for (let served = 1; served <= getCookingLevel(1).orders; served++) {
    const ticket = page.locator('.cr-ticket').first();
    await expect(ticket).toBeVisible();
    const lesson = page.locator('[data-action="cr-dismiss"]');
    if (await lesson.isVisible()) await lesson.click();
    const line = ticket.locator('[data-cr-line]').first();
    const job = await line.getAttribute('data-cr-line');
    await line.click();
    await page.locator('[data-action="cr-menu"]').click();
    const recipe = getRecipe((await page.locator('[data-cr-recipe][aria-pressed="true"]').getAttribute('data-cr-recipe'))!);
    for (const ingredient of recipe.ingredients) await page.locator(`[data-cook-ing="${ingredient}"]`).click();
    for (const step of recipe.steps) {
      await page.locator(`[data-cr-station="${step.station}"]`).click();
      const ready = page.locator(`[data-cr-job="${job}"][data-state="ready"]`);
      await expect(ready.or(lesson).first()).toBeVisible({ timeout: 10000 });
      if (await lesson.isVisible()) await lesson.click();
      await ready.click({ timeout: 10000 });
    }
    await ticket.locator('.cr-guest').click();
    await expect(page.locator('[data-cook-orders]')).toContainText(String(served));
  }

  await expect(page.getByRole('heading', { name: /Shift complete/ })).toBeVisible();
  const workshop = await page.evaluate(() => JSON.parse(localStorage.getItem('gaming_zone_tycoon_save_v1')!).workshop);
  expect(workshop.miniGames.game_04.completedLevels).toContain(1);
  expect(workshop.pass.points).toBe(10);
  expect(errors).toEqual([]);
});
