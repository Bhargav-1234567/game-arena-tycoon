import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_MS } from '../../src/data/PremiumStore.ts';
import { firstClearCash, WorkshopSystem, type WorkshopState } from '../../src/systems/WorkshopSystem.ts';

function setup(state?: WorkshopState) {
  const game = new WorkshopSystem(state, 'browser');
  game.persist = () => true;
  return game;
}

test('cash scales with difficulty and only pays once per game and level', () => {
  const game = setup();
  let cash = 0;
  game.persist = (_draft, change = 0) => { cash += change; return true; };
  game.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 1 });
  game.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 1 });
  game.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 2 });
  game.finishCooking(1, 1, 100, 1, []);
  game.finishCooking(1, 2, 100, 1, []);
  game.recordMiniGameResult('game_03', { sessionWon: true, completedLevel: 2, distance: 350 });
  assert.equal(cash, 100 + 110 + 100 + 250);
  assert.equal(firstClearCash('game_04', 100), 1090);
  assert.equal(firstClearCash('game_03', 7), 1000);
});

test('five mixed finished attempts give five diamonds once per UTC day across reloads', t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const game = setup();
  const before = game.state.diamonds;
  game.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 1, attemptId: 'snake' });
  game.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 1, attemptId: 'snake' });
  game.recordMiniGameResult('game_03', { sessionWon: false, distance: 80, attemptId: 'run' });
  game.finishCooking(1, 1, 10, 0, []);
  game.finishCooking(1, 1, 10, 0, []);
  game.recordMiniGameResult('game_02', { sessionWon: false, attemptId: 'lost' });
  assert.equal(game.dailyLabPlays, 4);
  assert.equal(game.state.diamonds, before);
  const next = setup(game.state);
  next.persist = () => false;
  assert.throws(() => next.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 2 }), /save/);
  assert.deepEqual(next.state, game.state);
  next.persist = () => true;
  const play = () => next.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 2 });
  play();
  play();
  assert.equal(next.state.diamonds, before + 5);
  now += DAY_MS;
  assert.equal(next.dailyLabPlays, 0);
  for (let i = 0; i < 5; i++) play();
  assert.equal(next.state.diamonds, before + 10);
});

test('ads use separate clear counters, ignore failures and respect No Ads', () => {
  const game = setup();
  const win = { sessionWon: true, completedLevel: 1 };
  game.recordMiniGameResult('game_02', win);
  game.finishCooking(1, 1, 100, 1, []);
  const next = setup(game.state);
  let ads = 0;
  next.onLabBreak = ad => { if (ad) ads++; };
  next.recordMiniGameResult('game_02', { sessionWon: false });
  next.recordMiniGameResult('game_03', { sessionWon: true, distance: 110 });
  assert.equal(ads, 0);
  next.persist = () => false;
  assert.throws(() => next.recordMiniGameResult('game_02', win), /save/);
  assert.equal(ads, 0);
  next.persist = () => true;
  next.recordMiniGameResult('game_02', win);
  next.finishCooking(1, 2, 100, 1, []);
  assert.equal(ads, 2);
  next.applyPaidGrant({ item: { kind: 'product', id: 'no_ads' }, earned: 0, actionId: 'ad', credit: 0, debit: 0 }, 1);
  next.recordMiniGameResult('game_02', win);
  next.recordMiniGameResult('game_02', win);
  assert.equal(ads, 2);
});
