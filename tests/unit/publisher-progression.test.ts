import test from 'node:test';
import assert from 'node:assert/strict';
import { NeighborhoodSystem, newNeighborhoodState } from '../../src/systems/NeighborhoodSystem.ts';
import { WorkshopSystem, newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { getPart } from '../../src/data/parts.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';

test('five wins across games grant individual inventory parts and survive reload without changing pass rewards', () => {
  let lab = new WorkshopSystem(newWorkshopState());
  lab.persist = () => true;
  for (let win = 0; win < 7; win++) {
    lab.recordMiniGameResult(win % 2 ? 'game_04' : 'game_02', { sessionWon: true, completedLevel: win + 1 });
    const snapshot = lab.state;
    assert.equal(snapshot.parts.length, Math.min(5, win + 1));
    assert.equal(snapshot.pass?.points, (win + 1) * 10);
    assert.equal(snapshot.pass?.spares, (win + 1) * 3);
    assert.ok(snapshot.parts.every(part => part.stationId === null && getPart(part.partId).tier === 1));
    assert.equal(new Set(snapshot.parts.map(part => part.id)).size, snapshot.parts.length);
    lab = new WorkshopSystem(snapshot);
    lab.persist = () => true;
  }
});

test('failed hardware award save does not consume a drop or publish inventory', () => {
  const lab = new WorkshopSystem(newWorkshopState());
  lab.persist = () => false;
  const before = lab.state;
  assert.throws(() => lab.recordMiniGameResult('game_02', { sessionWon: true, completedLevel: 1 }), /save/);
  assert.deepEqual(lab.state, before);
});

test('publisher investment, per-title interest and event rewards settle once and roll back failed saves', () => {
  const state = newNeighborhoodState();
  state.arena = { level: 5, equipment: Array(8).fill(5), active: null, last: null };
  state.gameSessions = { minecrafters: 30 };
  const system = new NeighborhoodSystem(state);
  let cash = 20000, popularity = 0, saves = true;
  system.getCash = () => cash;
  system.persist = (_draft, amount, reputation) => {
    if (!saves) return false;
    cash += amount; popularity += reputation; return true;
  };
  assert.equal(system.publisherOffers()[0].ready, true);
  assert.throws(() => system.startArenaMatch(false, 'fitman'), /more sessions/);
  saves = false;
  assert.throws(() => system.startArenaMatch(false, 'minecrafters'), /save/);
  assert.equal(cash, 20000);
  assert.equal(system.arena?.active, null);
  saves = true;
  system.startArenaMatch(false, 'minecrafters');
  const match = system.arena!.active!;
  assert.equal(match.publisherGameId, 'minecrafters');
  assert.equal(cash, 20000 - match.prize);
  system.update(match.remaining);
  // The publisher adds 8 points and 36 arena upgrade steps contribute another 1.8.
  assert.equal(popularity, 9.8);
  assert.equal(system.state.publisherEvents?.minecrafters, 1);
  assert.equal(cash, 20000 - match.prize + match.ticketRevenue + match.sponsorRevenue);
  const settled = cash;
  system.update(200);
  assert.equal(cash, settled);
  assert.equal(system.publisherOffers()[0].ready, false);
  const restored = new NeighborhoodSystem(system.state);
  assert.equal(restored.publisherOffers()[0].sessions, 30);
  assert.equal(restored.publisherOffers()[0].required, 55);
});

test('visit popularity rewards quality, holds for ordinary visits, penalizes poor service and stays bounded', () => {
  const economy = new EconomySystem();
  economy.reputation = 80;
  economy.applyVisitSatisfaction(80);
  assert.ok(economy.reputation > 80);
  const good = economy.reputation;
  economy.applyVisitSatisfaction(55);
  assert.equal(economy.reputation, good);
  economy.applyVisitSatisfaction(20);
  assert.ok(economy.reputation < good);
  economy.reputation = 99.99;
  economy.applyVisitSatisfaction(100);
  assert.equal(economy.reputation, 100);
});
