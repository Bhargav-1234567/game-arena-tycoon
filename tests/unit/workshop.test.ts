import { PASS_DURATION_MS, PASS_LEVELS } from '../../src/data/GameLabPass.ts';
import { PART_SLOTS } from '../../src/data/parts.ts';
import { STORE_GAMES } from '../../src/data/GameStore.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkshopSystem, newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { getLevel, PIECES } from '../../src/puzzle/catalog.ts';
import { getRegisteredGame, getRegisteredGames } from '../../src/gamelab/registry.ts';
import type { WorkshopState } from '../../src/systems/WorkshopSystem.ts';

const setup = (state = newWorkshopState()) => {
  const system = new WorkshopSystem(state); system.persist = () => true;
  system.stationExists = (id) => ['pc_a', 'pc_b'].includes(id);
  return system;
};

function winningState(): WorkshopState {
  const system = setup(); system.start();
  const state = system.state, session = state.session!;
  session.collected = getLevel(1).targetCount - 1; session.movesLeft = 1;
  session.board.cells.forEach((cell, i) => Object.assign(cell, {
    piece: PIECES[(Math.floor(i / 7) + i % 7) % 6], special: 'none', obstacle: 'none'
  }));
  [0, 1, 9].forEach((i) => { session.board.cells[i].piece = 'power'; });
  session.board.cells[2].piece = 'ram';
  return state;
}

test('City Rush hints are limited to the first run, including after a reload or a legacy result', () => {
  const system = setup();
  assert.equal(system.beginCityRush(), true);
  assert.equal(system.beginCityRush(), false);
  assert.equal(setup(system.state).beginCityRush(), false);
  const legacy = setup();
  legacy.recordMiniGameResult('game_03', { distance: 10, score: 15, sessionWon: false });
  assert.equal(legacy.beginCityRush(), false);
});

test('first puzzle win awards hardware alongside unchanged pass progress', () => {
  const system = setup(winningState());
  let cash = 0;
  system.persist = (_draft, change = 0) => { cash += change; return true; };
  system.play(2, 9);
  assert.equal(cash, 100);
  assert.equal(system.dailyLabPlays, 1);
  assert.equal(system.state.session!.status, 'won');
  assert.equal(system.state.parts.length, 1);
  assert.equal(system.state.pass?.points, 10);
  assert.equal(system.state.diamonds, 30);
  assert.equal(system.state.highestUnlocked, 2);
  const won = system.state;
  assert.throws(() => system.play(2, 9), /no longer/);
  assert.throws(() => setup(won).play(2, 9), /no longer/);
  assert.deepEqual(system.state, won);
});

test('six-point lifelines rotate independently of score and survive reloads', () => {
  const rotation = ['mouse', 'cpu', 'cooling', 'gpu', 'mouse', 'cpu', 'cooling', 'gpu'] as const;
  for (let index = 0; index < rotation.length; index++) {
    const state = winningState(); state.completed = [1]; state.charge = 5; state.lifelinesEarned = index;
    state.session!.score = index * 1700 + 400;
    const system = setup(state), result = system.play(2, 9);
    assert.equal(result.lifelineReward, rotation[index]); assert.equal(system.state.boosters[rotation[index]], 3);
    assert.equal(system.state.lifelinesEarned, index + 1);
    assert.equal(setup(system.state).state.lifelinesEarned, index + 1);
    assert.ok(system.state.charge < 6);
  }
});

test('first clears award the catalog booster once while replays earn spare credit', () => {
  const system = setup(winningState()), result = system.play(2, 9);
  assert.equal(result.firstClearReward, 'mouse'); assert.equal(system.state.boosters.mouse, 3);
  const replay = winningState(); replay.completed = [1];
  const second = setup(replay), replayResult = second.play(2, 9);
  assert.equal(replayResult.firstClearReward, undefined); assert.equal(second.state.boosters.mouse, 2);
  assert.equal(second.state.parts.length, 1);
  assert.deepEqual(second.state.pass, { points: 1, spares: 1, nextReward: 0 });
});

test('old saves without a rotation counter retain inventory and start the next rotation at Free Move', () => {
  const state = winningState(); delete state.lifelinesEarned; state.charge = 5; state.completed = [1];
  const system = setup(state), result = system.play(2, 9);
  assert.equal(result.lifelineReward, 'mouse'); assert.equal(system.state.lifelinesEarned, 1);
  const malformed = system.state; malformed.lifelinesEarned = -1;
  assert.throws(() => setup(malformed), /invalid/);
});

test('failure awards nothing; retry and reload preserve offer and price counter', () => {
  const state = winningState(); state.session!.collected = 0;
  state.session!.changeCount = 1; state.session!.rewardPartId = 'gpu_t1'; state.diamonds = 95;
  const system = setup(state);
  system.play(2, 9);
  assert.equal(system.state.session!.status, 'lost'); assert.equal(system.state.parts.length, 0);
  assert.throws(() => system.start(), /Finish or retry/);
  const restored = setup(system.state); restored.retry();
  assert.equal(restored.state.session!.changeCount, 1); assert.equal(restored.state.session!.rewardPartId, 'gpu_t1');
  assert.equal(restored.state.diamonds, 95); assert.equal(restored.state.session!.movesLeft, 20);
});

test('inventory attachment, replacement and detachment conserve ownership across PCs', () => {
  const state = newWorkshopState();
  state.parts = [1, 2, 3].map((id) => ({ id: `gpu_${id}`, partId: id === 3 ? 'gpu_t2' : 'gpu_t1', stationId: null }));
  const system = setup(state);
  system.attach('gpu_1', 'pc_a', 'gpu'); system.attach('gpu_2', 'pc_b', 'gpu');
  assert.equal(system.state.parts.filter((part) => !part.stationId).length, 1);
  assert.throws(() => system.attach('gpu_1', 'pc_b', 'gpu'), /no longer available/);
  assert.throws(() => system.attach('gpu_3', 'missing', 'gpu'), /no longer exists/);
  assert.throws(() => system.attach('gpu_3', 'pc_a', 'cpu'), /does not fit/);
  system.attach('gpu_3', 'pc_a', 'gpu');
  assert.equal(system.state.parts.find((part) => part.id === 'gpu_1')!.stationId, null);
  system.detach('gpu_3', 'pc_a');
  assert.equal(system.state.parts.length, 3);
  assert.equal(system.state.parts.filter((part) => !part.stationId).length, 2);
  assert.throws(() => system.detach('gpu_3', 'pc_a'), /no longer attached/);
});

test('failed persistence rolls back pass progress, board moves, completion and equipment', () => {
  const system = setup(winningState()); const before = system.state;
  system.persist = () => false;
  assert.throws(() => system.play(2, 9), /Could not save/);
  assert.deepEqual(system.state, before);
  const inventory = newWorkshopState(); inventory.parts = [{ id: 'owned', partId: 'gpu_t1', stationId: null }];
  const equipment = setup(inventory); equipment.persist = () => false;
  assert.throws(() => equipment.attach('owned', 'pc_a', 'gpu'), /Could not save/);
  assert.deepEqual(equipment.state, { ...inventory, gameLicenses: [] });
});

test('mutating a returned snapshot cannot alter the real inventory', () => {
  const system = setup(); system.state.diamonds = 100000;
  assert.equal(system.state.diamonds, 25);
});

test('malformed balances, duplicate instances and duplicate PC slots are rejected', () => {
  const invalid = newWorkshopState(); invalid.diamonds = -1;
  assert.throws(() => setup(invalid), /invalid/);
  const duplicate = newWorkshopState(); duplicate.parts = [1, 2].map(() => ({ id: 'same', partId: 'gpu_t1', stationId: null }));
  assert.throws(() => setup(duplicate), /duplicate/);
  duplicate.parts[1].id = 'other'; duplicate.parts.forEach((part) => { part.stationId = 'pc_a'; });
  assert.throws(() => setup(duplicate), /same slot/);
});

test('replays cannot select a locked level', () => {
  const system = setup(winningState()); system.play(2, 9);
  assert.throws(() => system.start(100), /locked/);
  system.start(1); assert.equal(system.state.session!.level, 1); assert.equal(system.state.parts.length, 1);
});

test('invalid move never spends a lifeline or changes saved state', () => {
  const system = setup(winningState());
  const before = system.state;
  assert.throws(() => system.play(0, 48), /neighboring/);
  assert.deepEqual(system.state, before);
});

test('2,000 mixed equipment operations preserve every copy and one part per slot', () => {
  const state = newWorkshopState();
  state.parts = Array.from({ length: 12 }, (_, index) => ({ id: `copy_${index}`, partId: `gpu_t${index % 4 + 1}`, stationId: null }));
  let system = setup(state);
  for (let step = 0; step < 2000; step++) {
    const snapshot = system.state;
    const chosen = snapshot.parts[(step * 7 + Math.floor(step / 11)) % snapshot.parts.length];
    if (chosen.stationId) system.detach(chosen.id, chosen.stationId);
    else system.attach(chosen.id, step % 2 ? 'pc_a' : 'pc_b', 'gpu');
    const updated = system.state;
    assert.equal(updated.parts.length, 12); assert.equal(new Set(updated.parts.map((part) => part.id)).size, 12);
    for (const station of ['pc_a', 'pc_b']) assert.ok(updated.parts.filter((part) => part.stationId === station).length <= 1);
    if (step % 25 === 0) system = setup(updated);
  }
});

test('Game Lab registry exposes all 4 mini-games as available', () => {
  const games = getRegisteredGames();
  assert.deepEqual(games.map((g) => g.id), ['game_01', 'game_02', 'game_03', 'game_04']);
  assert.ok(games.every((g) => g.available));
  assert.equal(games[0].gameType, 'puzzle');
  assert.equal(games[1].gameType, 'snake_escape');
  assert.equal(games[2].gameType, 'city_rush');
  assert.equal(games[3].gameType, 'cooking_rush');
  assert.equal(getRegisteredGame('game_01')?.number, 1);
  assert.equal(getRegisteredGame('game_04')?.number, 4);
  assert.equal(getRegisteredGame('missing'), undefined);
});

test('two clears across Game Lab games earn enough credits to exchange for a starter part', () => {
  const system = setup(newWorkshopState());
  const awarded = system.recordMiniGameResult('game_02', {
    completedLevel: 1,
    score: 450,
    diamonds: 5,
    sessionWon: true,
  });
  assert.equal(awarded, undefined);
  assert.equal(system.state.parts.length, 1);
  system.recordMiniGameResult('game_04', { completedLevel: 1, sessionWon: true });
  assert.equal(system.state.pass?.points, 20);
  assert.equal(system.state.parts.length, 2);
  system.redeemSpare('cpu_t1');
  assert.equal(system.state.parts.length, 3);
  assert.equal(system.state.diamonds, 30);
  assert.deepEqual(system.state.miniGames?.game_02, {
    currentLevel: 2,
    completedLevels: [1],
    bestScore: 450,
    bestDistance: 0,
    sessionsCompleted: 1,
  });
  const restored = setup(system.state);
  assert.deepEqual(restored.state.miniGames?.game_02, system.state.miniGames?.game_02);
});


test('Shared Game Lives system deducts once per failure, recovers every 30m, and blocks at zero', () => {
  const baseTime = Date.now();
  const interval = 30 * 60 * 1000;
  const system = setup(newWorkshopState());
  assert.equal(system.getLives(baseTime).current, 5);
  assert.equal(system.canPlayMiniGame(baseTime), true);

  // Deduplicate same attempt key
  assert.equal(system.consumeLife('game_02', 'collisions', 'attempt-1', baseTime), true);
  assert.equal(system.consumeLife('game_02', 'collisions', 'attempt-1', baseTime + 1000), false);
  assert.equal(system.getLives(baseTime + 1000).current, 4);

  // Drain remaining 4 lives
  for (let i = 2; i <= 5; i++) {
    assert.equal(system.consumeLife('game_02', 'moves', `attempt-${i}`, baseTime + i * 1000), true);
  }
  assert.equal(system.getLives(baseTime + 6000).current, 0);
  assert.equal(system.canPlayMiniGame(baseTime + 6000), false);
  assert.throws(() => system.start(1), /Out of lives/);

  // Recover 1 life after 30 minutes, all 5 after 150 minutes
  assert.equal(system.getLives(baseTime + interval).current, 1);
  assert.equal(system.getLives(baseTime + 3 * interval).current, 3);
  const full = system.refreshLives(baseTime + 6 * interval);
  assert.equal(full.current, 5);
  assert.equal(full.nextRecoveryAt, null);
});

test('premium access and both claim tracks persist atomically and can catch up', () => {
  const state = newWorkshopState();
  state.diamonds = 250;
  state.pass = { points: PASS_LEVELS.at(-1)!.xp, nextReward: 0, spares: 0 };
  let system = setup(state);
  assert.throws(() => system.claimPass('premium', 1), /no rewards/);
  system.claimPass('free', 1);
  assert.throws(() => system.claimPass('free', 1), /no rewards/);
  const owned = system.state;
  owned.passAccess!.premium = true;
  system = setup(owned);
  const before = system.state;
  system.persist = () => false;
  assert.throws(() => system.claimPass(), /Could not save/);
  assert.deepEqual(system.state, before);
  let rewardCash = 0;
  system.persist = (_draft, change = 0) => { rewardCash += change; return true; };
  system.claimPass();
  const restored = setup(system.state);
  assert.equal(restored.state.passAccess?.claimedFree.length, 50);
  assert.equal(restored.state.passAccess?.claimedPremium.length, 50);
  assert.deepEqual(restored.state.parts.map((part) => part.partId).sort(), ['cpu_t4', 'gpu_t4', 'ram_t5', 'ssd_t3']);
  assert.deepEqual(restored.gameLicenses().map((copy) => copy.gameId).sort(), ['borderlines', 'doomed', 'far-sky']);
  assert.ok(rewardCash > 0);
  assert.throws(() => restored.claimPass(), /no rewards/);
});

test('reward coupons are single use and health and rental timers expire', () => {
  const now = Date.now();
  const state = newWorkshopState();
  state.passAccess = { premium: true, claimedFree: [], claimedPremium: [],
    coupons: { unlimited: 1, refill: 1, vip: 1, maxUpgrade: 1, rent: 1 } };
  state.lives = { ...state.lives!, current: 0, nextRecoveryAt: now + 1000 };
  state.parts = [
    { id: 'a', partId: 'cpu_t2', stationId: 'pc_a' },
    { id: 'b', partId: 'cpu_t2', stationId: null },
  ];
  const system = setup(state);
  system.activateHealthCoupon('unlimited', now);
  assert.equal(system.canPlayMiniGame(now), true);
  assert.equal(system.consumeLife('game_02', 'moves', 'failed', now), false);
  assert.equal(system.hasUnlimitedHealth(now + PASS_DURATION_MS), false);
  system.activateHealthCoupon('refill', now);
  assert.equal(system.getLives(now).current, 5);
  system.upgradeWithCoupon('a');
  assert.deepEqual(system.state.parts.map(({ partId, stationId }) => [partId, stationId]), [['cpu_t5', 'pc_a'], ['cpu_t2', null]]);
  assert.throws(() => system.upgradeWithCoupon('b'), /unavailable/);
  system.armVIPInvitation();
  assert.equal(system.useArmedVIPInvitation(), true);
  assert.equal(system.useArmedVIPInvitation(), false);
  system.getStationIds = () => ['pc_a'];
  system.rentGame('minecrafters', now);
  const [rental] = system.gameLicenses(now);
  assert.equal(rental.gameId, 'minecrafters');
  assert.equal(rental.expiresAt, now + PASS_DURATION_MS);
  system.installGame(rental.id, 'pc_a');
  assert.deepEqual(system.playableGames('pc_a', now), ['minecrafters']);
  assert.deepEqual(system.playableGames('pc_a', now + PASS_DURATION_MS), []);
});

test('Tier 5 hardware exchange requires expert clears or preserves old eligibility', () => {
  const state = newWorkshopState();
  state.pass = { points: PASS_LEVELS.at(-1)!.xp, nextReward: 0, spares: 75 };
  const system = setup(state);
  assert.throws(() => system.redeemSpare('gpu_t5'), /expert/);
  system.recordMiniGameResult('game_02', { completedLevel: 12, sessionWon: true });
  system.recordMiniGameResult('game_04', { completedLevel: 8, sessionWon: true });
  system.redeemSpare('gpu_t5');
  assert.ok(system.state.parts.some(part => part.partId === 'gpu_t5'));
});

test('store eligibility needs a full build on one PC and library purchases save atomically', () => {
  const title = STORE_GAMES.find((game) => game.tier === 2)!;
  const state = newWorkshopState();
  state.parts = PART_SLOTS.map((slot, index) => ({
    id: slot, partId: slot + '_t2', stationId: index === 0 ? 'pc_b' : 'pc_a',
  }));
  const system = setup(state);
  system.getStationIds = () => ['pc_a', 'pc_b'];
  let cash = title.price;
  system.getCash = () => cash;
  assert.throws(() => system.buyGame(title.id), /all six/);
  system.detach('cpu', 'pc_b');
  system.attach('cpu', 'pc_a', 'cpu');
  assert.equal(system.stationBuild('pc_a'), 2);
  system.persist = () => false;
  assert.throws(() => system.buyGame(title.id), /Could not save/);
  assert.equal(system.gameLicenses().length, 0);
  system.persist = (_draft, change = 0) => { cash += change; return true; };
  system.buyGame(title.id);
  assert.equal(cash, 0);
  assert.deepEqual(setup(system.state).gameLicenses().map((copy) => copy.gameId), [title.id]);
  assert.throws(() => system.buyGame(title.id), /needs more cash/);
  cash = title.price;
  system.buyGame(title.id);
  assert.equal(new Set(system.gameLicenses().map((copy) => copy.id)).size, 2);
});

test('legacy titles migrate to one copy each and installations conserve individual licenses', () => {
  const legacy = newWorkshopState();
  legacy.ownedGames = ['minecrafters'];
  const system = setup(legacy);
  const [copy] = system.gameLicenses();
  assert.equal(copy.stationId, null);
  assert.equal(system.state.ownedGames, undefined);
  system.installGame(copy.id, 'pc_a');
  assert.throws(() => system.installGame(copy.id, 'pc_b'), /no longer available/);
  const restored = setup(system.state);
  assert.deepEqual(restored.playableGames('pc_a'), ['minecrafters']);
  assert.deepEqual(restored.playableGames('pc_b'), []);
  restored.persist = () => false;
  assert.throws(() => restored.uninstallGame(copy.id, 'pc_a'), /Could not save/);
  assert.deepEqual(restored.playableGames('pc_a'), ['minecrafters']);
  restored.persist = () => true;
  restored.uninstallGame(copy.id, 'pc_a');
  restored.installGame(copy.id, 'pc_b');
  assert.deepEqual(restored.playableGames('pc_b'), ['minecrafters']);
  assert.equal(restored.gameLicenses().length, 1);
});
