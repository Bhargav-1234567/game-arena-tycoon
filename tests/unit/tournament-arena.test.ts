import assert from 'node:assert/strict';
import test from 'node:test';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { arenaScore } from '../../src/data/TournamentArena.ts';

test('arena reserves the prize and settles a reloaded match exactly once', () => {
  let cash = 10000;
  let changes = 0;
  const system = new NeighborhoodSystem();
  system.getCash = () => cash;
  system.getPlayerLevel = () => 6;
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
  restored.update(1);
  assert.equal(changes, 1);
  assert.equal(cash, 10000 - 4800 - live.prize + live.ticketRevenue + live.sponsorRevenue);
  const score = arenaScore(restored.state.arena!.last!);
  assert.equal(Math.max(...score), 2);
});

test('failed arena saves preserve the construction and prize transactions', () => {
  const system = new NeighborhoodSystem();
  system.getCash = () => 10000;
  assert.throws(() => system.buildArena(), /level 6/);
  system.getPlayerLevel = () => 6;
  assert.throws(() => system.buildArena(), /Could not save/);
  assert.equal(system.state.arena, undefined);
  system.persist = () => true;
  system.buildArena();
  system.persist = () => false;
  assert.throws(() => system.startArenaMatch(), /Could not save/);
  assert.equal(system.state.arena!.active, null);
});
