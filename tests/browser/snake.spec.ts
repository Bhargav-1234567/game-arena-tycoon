import { SnakeBoard } from '../../src/gamelab/snake/SnakeBoard.ts';
import { getSnakeLevel } from '../../src/gamelab/snake/levels.ts';
import { expect, test } from '@playwright/test';

test('Snake Escape boards clear through open edges and save real wins', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: info.project.name === 'mobile' ? 'reduce' : 'no-preference' });
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Game Lab', exact: true }).click();
  await page.locator('[data-launch-game="game_02"]').click();
  const board = page.getByRole('grid', { name: 'Snake Escape board' });
  await expect(board).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close workshop' })).toBeInViewport();
  expect(await page.getByRole('dialog').evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  const solution = new SnakeBoard(getSnakeLevel(1));
  const head = (id: string) => board.locator(`[data-snake-id="${id}"][tabindex="0"]`);
  await expect(board.locator('[data-snake-id][tabindex="0"]')).toHaveCount(solution.snakes.length);
  await expect(page.locator('.snake-exit, .snake-route, [data-action="snake-routes"]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('snake-board.png') });
  const blocked = solution.snakes.find((snake) => !solution.previewMove(snake.id).valid)!;
  await head(blocked.id).click();
  await expect(page.getByRole('status')).toContainText('Blocked by another snake');
  await expect(head(blocked.id)).toHaveCount(1);
  while (solution.snakes.length) {
    const next = solution.snakes.find((snake) => solution.previewMove(snake.id).escapes)!;
    await head(next.id).click();
    await expect(head(next.id)).toHaveCount(0);
    solution.move(next.id);
  }
  await expect(page.getByRole('heading', { name: 'All Snakes Escaped!' })).toBeVisible();
  const saves = await page.evaluate(() => JSON.parse(localStorage.getItem('gaming_zone_tycoon_save_v1')!).workshop);
  expect(saves.miniGames.game_02.completedLevels).toContain(1);
  expect(saves.pass.points).toBe(10);
  expect(errors).toEqual([]);
});
