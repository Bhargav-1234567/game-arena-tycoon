import assert from 'node:assert/strict';
import test from 'node:test';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { ARENA_CELEBRATION_SECONDS, ARENA_EXIT_SECONDS, arenaScore, arenaTeams } from '../../src/data/TournamentArena.ts';

test('arena reserves the prize and settles a reloaded match exactly once', () => {
  let cash = 10000;
  let changes = 0;
  const system = new NeighborhoodSystem();
  system.getCash = () => cash;
  system.getPlayerLevel = () => 10;
  system.getReputation = () => 75;
  system.persist = (_state, amount) => { cash += amount; return true; };
  system.buildArena();
  system.startArenaMatch();
  const live = system.state.arena!.active!;
  assert.equal(cash, 10000 - 4800 - live.prize);
  assert.throws(() => system.startArenaMatch());
  const restored = new NeighborhoodSystem(system.state);
  restored.getCash = () => cash;
  restored.persist = (_state, amount, _rep, settlement) => {
    assert.equal(settlement?.tickets, live.ticketRevenue);
    assert.equal(settlement?.prize, 0);
    cash += amount;
    changes++;
    return true;
  };
  restored.update(live.remaining + 1);
  assert.equal(restored.state.arena!.postMatchRemaining, ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS - 1);
  assert.throws(() => restored.startArenaMatch());
  restored.update(ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS);
  assert.equal(changes, 1);
  assert.equal(cash, 10000 - 4800 - live.prize + live.ticketRevenue + live.sponsorRevenue);
  const score = arenaScore(restored.state.arena!.last!);
  assert.equal(Math.max(...score), 2);
  restored.persist = () => true;
  restored.startArenaMatch();
  const previous = arenaTeams(live);
  const next = arenaTeams(restored.state.arena!.active);
  assert.equal(new Set([...previous, ...next].map(team => team.name)).size, 4);
  assert.equal(new Set([...previous, ...next].map(team => team.color)).size, 4);
});

test('failed arena saves preserve the construction and prize transactions', () => {
  const system = new NeighborhoodSystem();
  system.getCash = () => 10000;
  system.getPlayerLevel = () => 9;
  assert.throws(() => system.buildArena(), /level 10/);
  system.getPlayerLevel = () => 10;
  assert.throws(() => system.buildArena(), /Could not save/);
  assert.equal(system.state.arena, undefined);
  system.persist = () => true;
  system.buildArena();
  system.persist = () => false;
  assert.throws(() => system.startArenaMatch(), /Could not save/);
  assert.equal(system.state.arena!.active, null);
});

test('a Tournament Pass covers the prize and a rejected save keeps the arena idle', () => {
  const system = new NeighborhoodSystem();
  system.getPlayerLevel = () => 10;
  system.getCash = () => 5000;
  system.persist = () => true;
  system.buildArena();
  system.getCash = () => 0;
  assert.throws(() => system.startArenaMatch(), /guarantee the prize/);
  system.persist = (_draft, amount, _reputation, settlement, usePass) => {
    assert.equal(Math.abs(amount), 0);
    assert.equal(settlement?.prize, 0);
    assert.equal(usePass, true);
    return false;
  };
  assert.throws(() => system.startArenaMatch(true), /Could not save/);
  assert.equal(system.state.arena?.active, null);
  system.persist = (_draft, _amount, _reputation, _settlement, usePass) => usePass === true;
  system.startArenaMatch(true);
  assert.ok(system.state.arena!.active!.prize > 0);
});

test('arena upgrade and final payout survive rejected saves without a second charge', t => {
  const system = new NeighborhoodSystem();
  system.getPlayerLevel = () => 10;
  let cash = 20000;
  let reject = false;
  const receipts: number[] = [];
  system.getCash = () => cash;
  system.persist = (_, amount) => {
    if (reject) return false;
    receipts.push(amount);
    cash += amount;
    return true;
  };
  system.buildArena();
  reject = true;
  assert.throws(() => system.upgradeArena(6), /Could not save/);
  assert.equal(system.arena!.equipment[6], 1);
  reject = false;
  system.upgradeArena(6);
  system.startArenaMatch();
  const { ticketRevenue, sponsorRevenue, remaining } = system.arena!.active!;
  const reserved = cash;
  reject = true;
  t.mock.method(console, 'warn', () => {});
  system.update(remaining - .05);
  system.update(.06);
  assert.equal(system.arena!.active!.remaining, 0);
  assert.equal(cash, reserved);
  assert.throws(() => system.startArenaMatch());
  reject = false;
  system.update(1);
  assert.equal(system.arena!.active, null);
  assert.equal(cash, reserved + ticketRevenue + sponsorRevenue);
  assert.throws(() => system.upgradeArena(0));
  system.update(ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS);
  system.upgradeArena(0);
  assert.deepEqual(receipts.filter(amount => amount > 0), [ticketRevenue + sponsorRevenue]);
});
