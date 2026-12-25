import { expect, test } from '@playwright/test';

test('City Rush keeps a live street through ready, movement, and pause', async ({ page, context }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Game Lab', exact: true }).click();
  await page.locator('[data-launch-game="game_03"]').click();
  const stage = page.locator('.city-stage');
  const canvas = stage.locator('canvas');
  const distance = stage.locator('[data-city-dist]');
  await expect(stage.getByRole('heading', { name: 'Ready to Run?' })).toBeVisible();
  await expect(distance).toHaveText('0m');
  await canvas.evaluate((element) => element.dataset.contextProbe = 'retained');
  await stage.getByRole('button', { name: 'Start Run' }).click();
  await expect(stage).toHaveAttribute('data-lane', '1');
  await stage.getByRole('button', { name: 'Move left' }).click();
  await expect(stage).toHaveAttribute('data-lane', '0');
  if (info.project.name === 'mobile') {
    const bounds = (await canvas.boundingBox())!;
    const x = bounds.x + bounds.width * .38;
    const y = bounds.y + bounds.height * .55;
    const input = await context.newCDPSession(page);
    try {
      await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 53, y }] });
      await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await input.detach();
    }
  } else {
    await page.keyboard.press('ArrowRight');
  }
  await expect(stage).toHaveAttribute('data-lane', '1');
  await stage.getByRole('button', { name: 'Jump', exact: true }).click();
  await expect(distance).not.toHaveText('0m');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(stage.getByRole('heading', { name: 'Run Paused' })).toBeVisible();
  const pausedAt = await distance.innerText();
  await expect(canvas).toHaveAttribute('data-context-probe', 'retained');
  await expect(distance).toHaveText(pausedAt);
  await stage.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(distance).not.toHaveText(pausedAt);
  await expect(canvas).toHaveAttribute('data-context-probe', 'retained');
  expect(await page.getByRole('dialog').evaluate((dialog) => dialog.scrollWidth <= dialog.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({ path: info.outputPath('city-rush.png') });
});
