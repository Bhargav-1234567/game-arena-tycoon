import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { OrthographicCamera, Vector3 } from 'three';
import { getLevel } from '../../src/puzzle/catalog.ts';
import { MatchBoard } from '../../src/puzzle/MatchBoard.ts';
import type { GameSaveState } from '../../src/services/SaveManager.ts';

const KEY = 'gaming_zone_tycoon_save_v1';
async function saved(page: Page): Promise<GameSaveState> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
}
async function ready(page: Page) {
  await page.goto('/');
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const district = page.getByRole('button', { name: 'District and camera' });
  await district.click();
  await page.locator('button[data-view="lounge"]').click();
  await district.click();
  await expect(page.locator('body')).toHaveAttribute('data-camera-moving', 'false');
}
async function openPuzzle(page: Page) {
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: /Game Lab/ }).click();
  await page.locator('[data-launch-game="game_01"]').click();
}
async function start(page: Page) { await openPuzzle(page); await page.getByRole('button', { name: /Start Puzzle 1/ }).click(); }
async function close(page: Page) { await page.getByRole('button', { name: 'Close workshop' }).click(); }

/** Choose moves from the current saved board; all moves are played through real UI clicks. */
async function solve(page: Page) {
  for (let step = 0; step < 160; step++) {
    const state = (await saved(page)).workshop, session = state.session!;
    if (session.status === 'won') return;
    if (session.status === 'lost') { await page.getByRole('button', { name: 'Retry puzzle' }).click(); continue; }
    const level = getLevel(session.level);
    const board = new MatchBoard(level, 1, session.board);
    const score = (next: MatchBoard, pieces: number, value: number) =>
      Math.min(pieces, Math.max(0, level.targetCount - session.collected)) * 1000 +
      (board.remainingObstacles() - next.remainingObstacles()) * 1300 + value / 100 + next.cells.filter((cell) => cell.special !== 'none').length * 40;
    let best: { a: number; b: number; value: number; booster?: 'cpu' | 'gpu' } | undefined;
    for (const [a, b] of board.legalMoves()) {
      const next = new MatchBoard(level, 1, session.board), result = next.swap(a, b);
      const value = score(next, result.pieces[level.target] ?? 0, result.score);
      if (!best || value > best.value) best = { a, b, value };
    }
    if (session.movesLeft <= 6) for (const kind of ['cpu', 'gpu'] as const) {
      if (!state.boosters[kind]) continue;
      for (let index = 0; index < 49; index++) {
        const next = new MatchBoard(level, 1, session.board), result = next.useBooster(kind, index);
        const value = score(next, result.pieces[level.target] ?? 0, result.score) + 200;
        if (!best || value > best.value) best = { a: index, b: index, value, booster: kind };
      }
    }
    expect(best).toBeTruthy();
    const before = session.board;
    if (best!.booster) {
      await page.locator(`[data-booster="${best!.booster}"]`).click();
      await page.locator(`[data-cell="${best!.a}"]`).click();
    } else {
      await page.locator(`[data-cell="${best!.a}"]`).click();
      await page.locator(`[data-cell="${best!.b}"]`).click();
    }
    await expect.poll(async () => (await saved(page)).workshop.session!.board).not.toEqual(before);
    await expect(page.locator('.board-resolving')).toHaveCount(0);
  }
  throw new Error('Could not complete puzzle through UI within 160 actions.');
}

async function selectPc(page: Page, index = 0) {
  const data = await saved(page), station = data.stations[index], viewport = page.viewportSize()!;
  const camera = new OrthographicCamera(-4 * viewport.width / viewport.height, 4 * viewport.width / viewport.height, 4, -4, .1, 1000);
  const iso = Math.atan(1 / Math.SQRT2);
  camera.position.set(40 * Math.cos(iso) * Math.sin(Math.PI / 4), 40 * Math.sin(iso), 40 * Math.cos(iso) * Math.cos(Math.PI / 4));
  camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const center = new Vector3(station.gridX + 1.46, 1.05, station.gridZ + .5).project(camera);
  const x = (center.x + 1) / 2 * viewport.width, y = (1 - center.y) / 2 * viewport.height;
  await page.mouse.click(x, y);
  await expect(page.locator('.hardware-slots')).toBeVisible();
}

test('real puzzle win, inventory attachment, PC popover, detachment and reload', async ({ page }, info) => {
  const errors: string[] = [], failedAssets: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) failedAssets.push(response.url()); });
  await ready(page); const initial = await saved(page); expect(initial.stations).toHaveLength(2);
  await start(page);
  await page.screenshot({ path: info.outputPath('puzzle.png') });
  await solve(page);
  expect((await saved(page)).workshop.parts).toHaveLength(0);
  await page.getByRole('button', { name: 'Next Puzzle →' }).click();
  await solve(page);
  const won = await saved(page); expect(won.workshop.parts).toHaveLength(0); expect(won.workshop.diamonds).toBe(110);
  await page.getByRole('button', { name: 'Open Inventory' }).click();
  await page.getByRole('button', { name: 'Hardware Exchange' }).click();
  await page.locator('[data-exchange-part="cpu_t1"]').click();
  await page.locator('[data-action="hub"]').click();
  await page.locator('[data-action="inventory"]').click();
  await expect(page.locator('.inventory-summary')).toContainText('1');
  await expect(page.locator('.inventory-card img')).toHaveAttribute('src', /CoreBolt%20C3/);
  await page.getByRole('button', { name: 'Attach part', exact: true }).click();
  expect((await saved(page)).workshop.parts[0].stationId).toBe(initial.stations[0].id);
  await page.screenshot({ path: info.outputPath('inventory-attached.png') });
  await close(page);
  // 3D selection has a desktop camera target; mobile inspector is checked via the inventory and restored assignments.
  if (info.project.name === 'desktop') {
    await selectPc(page);
    await expect(page.locator('[data-hardware-slot="cpu"]')).toContainText('CoreBolt C3');
    await expect(page.locator('.station-inspector')).toHaveCSS('opacity', '1');
    await page.screenshot({ path: info.outputPath('pc-popover.png') });
    await page.locator('[data-hardware-detach]').click();
    expect((await saved(page)).workshop.parts[0].stationId).toBeNull();
    await page.locator('[data-hardware-attach="cpu"]').click();
    expect((await saved(page)).workshop.parts[0].stationId).toBe(initial.stations[0].id);
  }
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const restored = await saved(page);
  expect(restored.stations.map((station) => station.id)).toEqual(initial.stations.map((station) => station.id));
  expect(restored.workshop.parts).toHaveLength(1); expect(restored.workshop.parts[0].stationId).toBe(initial.stations[0].id);
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: /Inventory/ }).click();
  await page.getByRole('button', { name: 'Detach', exact: true }).click();
  expect((await saved(page)).workshop.parts[0].stationId).toBeNull();
  expect(errors).toEqual([]);
  expect(failedAssets).toEqual([]);
});

test('pass navigation, active-board resume and pause', async ({ page }, info) => {
  await ready(page); await start(page);
  const original = await saved(page);
  await page.getByRole('button', { name: 'View Pass' }).click();
  await expect(page.getByRole('heading', { name: 'Game Lab Pass' })).toBeVisible();
  await expect(page.locator('[data-pass-level]')).toHaveCount(50);
  await expect(page.locator('.pass-lanes')).toContainText('Free');
  await expect(page.locator('.pass-lanes')).toContainText('Premium');
  await page.locator('[data-action="hub"]').click();
  await page.locator('[data-launch-game="game_01"]').click();
  await page.keyboard.press('r'); await page.keyboard.press('m');
  await page.waitForTimeout(1200);
  expect((await saved(page)).economy.timeMinutes).toBe(original.economy.timeMinutes);
  await page.screenshot({ path: info.outputPath('pass-and-pause.png') });
  const beforeReload = (await saved(page)).workshop;
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  expect((await saved(page)).workshop).toEqual(beforeReload);
  await openPuzzle(page);
  await expect(page.getByRole('button', { name: 'View Pass' })).toBeVisible();
  await page.getByRole('button', { name: /Show a possible move/ }).click();
  await expect(page.locator('.tile-hint')).toHaveCount(2);
  const hinted = await page.locator('.tile-hint').evaluateAll((cells) => cells.map((cell) => Number((cell as HTMLElement).dataset.cell)));
  await page.locator(`[data-cell="${hinted[0]}"]`).click(); await page.locator(`[data-cell="${hinted[1]}"]`).click();
  expect((await saved(page)).workshop.session!.movesLeft).toBe(19);
});

test('lost puzzle can retry without awarding pass progress', async ({ page }) => {
  await ready(page); await start(page);
  // A saved near-failure fixture exercises the failure/retry UI; completion tests above use real full puzzles.
  const failureFixture = await saved(page);
  failureFixture.workshop.session!.movesLeft = 1; failureFixture.workshop.session!.collected = 0;
  await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), { key: KEY, data: JSON.stringify(failureFixture) });
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 }); await openPuzzle(page);
  const session = (await saved(page)).workshop.session!;
  const board = new MatchBoard(getLevel(1), 1, session.board);
  const move = board.legalMoves().find(([a, b]) => {
    const clone = new MatchBoard(getLevel(1), 1, session.board); return (clone.swap(a, b).pieces.power ?? 0) < 10;
  })!;
  await page.locator(`[data-cell="${move[0]}"]`).click(); await page.locator(`[data-cell="${move[1]}"]`).click();
  await expect(page.getByRole('button', { name: 'Retry puzzle' })).toBeVisible();
  expect((await saved(page)).workshop.parts).toHaveLength(0);
  await expect(page.locator('.board-resolving')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retry puzzle' }).click();
  expect((await saved(page)).workshop.pass).toBeUndefined();
  await expect(page.locator('[data-moves]')).toHaveText('20');
});

test('Store purchases create individual game copies and failed saves preserve cash', async ({ page }, info) => {
  await ready(page);
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Store', exact: true }).click();
  await expect(page.locator('.store-game-card')).toHaveCount(37);
  await expect(page.locator('[data-buy-game="need-for-steed"]')).toBeDisabled();
  const before = await saved(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (JSON.parse(value).workshop?.gameLicenses?.length) throw new Error('Test quota failure');
      return set.call(this, key, value);
    };
  });
  await page.locator('[data-buy-game="minecrafters"]').click();
  await expect(page.locator('.workshop-error')).toContainText('Could not save');
  expect((await saved(page)).economy.cash).toBe(before.economy.cash);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Store', exact: true }).click();
  const beforePurchase = await saved(page);
  await page.locator('[data-buy-game="minecrafters"]').click();
  await page.locator('[data-buy-game="minecrafters"]').click();
  const purchased = await saved(page);
  expect(purchased.workshop.gameLicenses?.map((copy) => copy.gameId)).toEqual(['minecrafters', 'minecrafters']);
  expect(purchased.economy.cash).toBe(beforePurchase.economy.cash - 500);
  await page.getByRole('button', { name: 'Game Inventory' }).click();
  await page.getByRole('button', { name: 'Install copy' }).click();
  await page.getByRole('button', { name: 'Install copy' }).click();
  expect((await saved(page)).workshop.gameLicenses?.map((copy) => copy.stationId)).toEqual(purchased.stations.map((station) => station.id));
  await page.getByRole('button', { name: 'Uninstall', exact: true }).first().click();
  await expect(page.locator('.license-card')).toContainText('1 available · 1 installed · 2 owned');
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  expect((await saved(page)).workshop.gameLicenses?.map((copy) => copy.stationId)).toEqual([null, purchased.stations[1].id]);
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await page.getByRole('button', { name: 'Games', exact: true }).click();
  await expect(page.locator('.license-card')).toContainText('1 available · 1 installed · 2 owned');
  expect(await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('game-inventory.png') });
});

test('corrupt save is preserved and reset requires explicit confirmation', async ({ page }) => {
  await page.addInitScript((key) => { if (!localStorage.getItem(key)) localStorage.setItem(key, '{corrupt'); }, KEY);
  await page.goto('/'); await expect(page.getByRole('heading', { name: 'Your lounge could not be opened' })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe('{corrupt');
  page.once('dialog', (dialog) => dialog.dismiss()); await page.getByRole('button', { name: 'Reset saved game' }).click();
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe('{corrupt');
});

test('responsive layout and keyboard focus stay inside the dialog', async ({ page }, info) => {
  await ready(page); await start(page);
  const overflow = await page.locator('.workshop-dialog').evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(overflow).toBe(false);
  const bounds = await page.locator('.puzzle-board').boundingBox(); expect(bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.keyboard.press('Tab');
  expect(await page.locator('.workshop-dialog').evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.screenshot({ path: info.outputPath('responsive-puzzle.png') });
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Game menu', exact: true })).toBeFocused();
});

test('swipe plays a real move and lifelines do not consume moves', async ({ page, context }, info) => {
  await ready(page); await start(page);
  const session = (await saved(page)).workshop.session!;
  const board = new MatchBoard(getLevel(1), 1, session.board), [a, b] = board.legalMoves()[0];
  await page.locator(`[data-cell="${a}"]`).scrollIntoViewIfNeeded();
  const from = (await page.locator(`[data-cell="${a}"]`).boundingBox())!;
  const to = (await page.locator(`[data-cell="${b}"]`).boundingBox())!;
  const x1 = from.x + from.width / 2, y1 = from.y + from.height / 2;
  const x2 = to.x + to.width / 2, y2 = to.y + to.height / 2;
  if (info.project.name === 'mobile') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 5 }); await page.mouse.up();
  }
  await expect.poll(async () => (await saved(page)).workshop.session!.movesLeft).toBe(19);
  await expect(page.locator('.board-resolving')).toHaveCount(0);
  const before = (await saved(page)).workshop;
  await page.locator('[data-booster="gpu"]').click(); await page.locator('[data-cell="24"]').click();
  await expect.poll(async () => (await saved(page)).workshop.boosters.gpu).toBe(before.boosters.gpu - 1);
  expect((await saved(page)).workshop.session!.movesLeft).toBe(19);
});

test('play six campaign levels through dust, heat, cable and virus hazards', async ({ page }, info) => {
  test.setTimeout(240000);
  await ready(page); await start(page);
  for (let level = 1; level <= 6; level++) {
    expect((await saved(page)).workshop.session!.level).toBe(level);
    await solve(page);
    expect((await saved(page)).workshop.parts).toHaveLength(0);
    expect((await saved(page)).workshop.pass?.points).toBe(level * 10);
    if (level < 6) await page.getByRole('button', { name: 'Next Puzzle →' }).click();
  }
  const state = (await saved(page)).workshop;
  expect(state.completed.sort()).toEqual([1, 2, 3, 4, 5, 6]); expect(state.diamonds).toBe(130);
  await page.screenshot({ path: info.outputPath('campaign-six-wins.png') });
});

test('replace parts across two PCs, upgrade and move a PC, then restore the same ownership', async ({ page }, info) => {
  await ready(page);
  const fixture = await saved(page), firstPc = fixture.stations[0].id, secondPc = fixture.stations[1].id;
  fixture.workshop.parts = [
    { id: 'test_gpu_a', partId: 'gpu_t1', stationId: null },
    { id: 'test_gpu_b', partId: 'gpu_t2', stationId: null },
    { id: 'test_cpu_a', partId: 'cpu_t1', stationId: null }
  ];
  // This fixture isolates equipment operations; rewards are earned through full UI play in other tests.
  await page.addInitScript(({ key, raw }) => {
    if (!sessionStorage.getItem('equipment-fixture')) {
      localStorage.setItem(key, raw); sessionStorage.setItem('equipment-fixture', 'applied');
    }
  }, { key: KEY, raw: JSON.stringify(fixture) });
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: /Inventory/ }).click();
  await page.locator('[data-part="gpu_t1"]').click();
  await expect(page.locator('[data-part="gpu_t2"]')).toHaveText('Replace installed part');
  await page.locator('[data-part="gpu_t2"]').click();
  let state = (await saved(page)).workshop;
  expect(state.parts.find((part) => part.id === 'test_gpu_a')!.stationId).toBeNull();
  expect(state.parts.find((part) => part.id === 'test_gpu_b')!.stationId).toBe(firstPc);
  await page.locator('[data-equip-station="gpu_t1"]').selectOption(secondPc);
  await page.locator('[data-part="gpu_t1"]').click(); await page.locator('[data-part="cpu_t1"]').click();
  state = (await saved(page)).workshop;
  expect(state.parts.filter((part) => !part.stationId)).toHaveLength(0);
  await close(page);
  if (info.project.name === 'desktop') {
    await selectPc(page);
    await page.getByRole('button', { name: 'Upgrades', exact: true }).click();
    await page.locator('#upgrade-pc-btn').click();
    await expect(page.locator('.station-inspector')).toContainText('Gamer Rig (Lvl 2)');
    await page.locator('#move-item-btn').click();
    await page.keyboard.press('r');
    const viewport = page.viewportSize()!, camera = new OrthographicCamera(-4 * viewport.width / viewport.height, 4 * viewport.width / viewport.height, 4, -4, .1, 1000);
    const iso = Math.atan(1 / Math.SQRT2);
    camera.position.set(40 * Math.cos(iso) * Math.sin(Math.PI / 4), 40 * Math.sin(iso), 40 * Math.cos(iso) * Math.cos(Math.PI / 4));
    camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const target = new Vector3(-3.8, 0, -1.8).project(camera);
    const x = (target.x + 1) / 2 * viewport.width, y = (1 - target.y) / 2 * viewport.height;
    await page.mouse.move(x, y); await page.mouse.click(x, y);
  }
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: /Management/ }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: /Save Game Progress/ }).click();
  const before = await saved(page);
  if (info.project.name === 'desktop') {
    expect(before.stations[0].pcLevel).toBe(2); expect(before.stations[0].rotationIndex).toBe(1);
    expect(before.stations[0].gridZ).toBe(-2);
  }
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  const after = await saved(page);
  expect(after.workshop.parts).toEqual(before.workshop.parts);
  expect(after.stations).toEqual(before.stations);
  expect(after.objects).toEqual(before.objects); expect(after.receptions).toEqual(before.receptions);
});

test('another tab cannot overwrite newly spent diamonds', async ({ page, context }) => {
  await ready(page); await start(page);
  const second = await context.newPage(); await ready(second); await openPuzzle(second);
  await second.getByRole('button', { name: /Change reward/ }).click();
  await second.locator('#reward-choice').selectOption('gpu_t1');
  await second.getByRole('button', { name: /Confirm/ }).click();
  await expect(page.getByRole('alert')).toContainText('changed in another tab');
  await page.close();
  expect((await saved(second)).workshop.diamonds).toBe(95);
  await second.close();
});

test('vertical pass shows both tracks, claims rewards and saves Premium', async ({ page }, info) => {
  await ready(page);
  // Seed earned XP and diamonds so this test can exercise both claim tracks without grinding.
  const fixture = await saved(page);
  fixture.workshop.pass = { points: 1300, nextReward: 0, spares: 0 };
  fixture.workshop.diamonds = 250;
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEY, value: JSON.stringify(fixture) });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-game-ready', 'true', { timeout: 60000 });
  await page.getByRole('button', { name: 'Game menu', exact: true }).click();
  await page.getByRole('button', { name: 'Game Lab' }).click();
  await page.getByRole('button', { name: 'View Pass' }).click();
  await expect(page.locator('[data-pass-level]')).toHaveCount(50);
  await expect(page.locator('[aria-current="step"]')).toHaveAttribute('data-pass-level', '50');
  await expect(page.locator('[data-pass-level="50"]')).toContainText('Premium required');
  await page.getByRole('button', { name: /Unlock Premium/ }).click();
  await expect(page.locator('.pass-membership')).toContainText('Premium active');
  await page.getByRole('button', { name: 'Claim all' }).click();
  const workshop = (await saved(page)).workshop;
  expect(workshop.passAccess?.claimedFree).toHaveLength(50);
  expect(workshop.passAccess?.claimedPremium).toHaveLength(50);
  expect(workshop.gameLicenses?.map((copy) => copy.gameId).sort()).toEqual(['borderlines', 'doomed', 'far-sky']);
  await expect(page.getByRole('button', { name: 'Claim all' })).toBeDisabled();
  expect(await page.locator('.pass-timeline').evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(page.getByRole('button', { name: 'Close workshop' })).toBeInViewport();
  const dialog = page.getByRole('dialog');
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('vertical-pass.png') });
});

test('PC Games tab installs a migrated copy and returns it to inventory', async ({ page }, info) => {
  await ready(page);
  const fixture = await saved(page);
  // Seed a save from before per-PC licenses were introduced.
  delete fixture.workshop.gameLicenses;
  fixture.workshop.ownedGames = ['minecrafters'];
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: KEY, value: JSON.stringify(fixture) });
  await ready(page);
  await selectPc(page);
  await page.getByRole('button', { name: 'Games', exact: true }).click();
  await expect(page.locator('.pc-tab-content')).toContainText('Available in Inventory');
  await expect(page.locator('#upgrade-pc-btn')).toHaveCount(0);
  await page.locator('[data-pc-install]').click();
  await expect(page.locator('.pc-tab-content')).toContainText('Ready to play');
  expect((await saved(page)).workshop.gameLicenses?.[0].stationId).toBe(fixture.stations[0].id);
  await page.screenshot({ path: info.outputPath('pc-games.png') });
  await page.locator('[data-pc-uninstall]').click();
  expect((await saved(page)).workshop.gameLicenses?.[0].stationId).toBeNull();
  await page.getByRole('button', { name: 'Upgrades', exact: true }).click();
  await expect(page.locator('#upgrade-pc-btn')).toBeVisible();
});
