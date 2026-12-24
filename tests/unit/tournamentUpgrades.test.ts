import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_EQUIPMENT, arenaOffer } from '../../src/data/TournamentArena.ts';
import { NeighborhoodSystem, newNeighborhoodState } from '../../src/systems/NeighborhoodSystem.ts';
import { arenaUpgradePreview } from '../../src/ui/tournament/TournamentUpgrades.ts';
import { renderTournamentDialog } from '../../src/ui/tournament/TournamentDialog.ts';

test('every arena upgrade preview agrees with a saved upgrade and a settled local event', () => {
  for (const i of [undefined, ...ARENA_EQUIPMENT.keys()]) {
    for (let level = 1; level < 5; level++) {
      const state = newNeighborhoodState();
      const equipment = ARENA_EQUIPMENT.map(() => 1 as number);
      if (i !== undefined) equipment[i] = level;
      state.arena = { level: i === undefined ? level : 5, equipment, active: null, last: null };
      const initial = structuredClone(state.arena);
      let reputation = 59.96;
      const preview = arenaUpgradePreview(state.arena, reputation, i);
      assert.deepEqual(state.arena, initial);
      assert.ok(preview.next.gross > preview.current.gross);
      assert.ok(preview.next.popularity > preview.current.popularity);
      const system = new NeighborhoodSystem(state);
      system.getReputation = () => reputation;
      system.getCash = () => 100000;
      system.persist = (_, amount, change) => {
        assert.ok(amount < 0);
        assert.ok(change > 0);
        reputation += change;
        return true;
      };
      system.upgradeArena(i);
      assert.equal(reputation, preview.after);
      const restored = new NeighborhoodSystem(system.state);
      restored.getCash = system.getCash;
      restored.getReputation = system.getReputation;
      let paid = 0, stars = 0;
      restored.persist = (_, amount, change) => {
        if (amount > 0) { paid += amount; stars += change; }
        return true;
      };
      assert.equal(arenaOffer(restored.arena!, reputation).popularity, preview.next.popularity);
      restored.startArenaMatch();
      const match = restored.arena!.active!;
      restored.update(match.remaining + 1);
      assert.equal(paid, preview.next.gross + match.show!.tips);
      assert.equal(stars, 2 + preview.next.popularity);
    }
  }
});

test('arena upgrades use standard utility markup, show capped popularity and retain max-level details', () => {
  for (const level of [1, 5]) {
    const arena = { level: 5, equipment: ARENA_EQUIPMENT.map(() => level), active: null, last: null };
    for (const i of [undefined, ...ARENA_EQUIPMENT.keys()]) {
      const html = renderTournamentDialog('upgrades', arena, 100, 100, false, 0, '', '', [], i);
      for (const part of ['utility-tabs', 'utility-telemetry-bar', 'utility-equipment-list',
        'utility-equipment-detail', 'utility-card-head', 'utility-details', 'utility-specs', 'utility-card-actions']) {
        assert.ok(html.includes('class="' + part + '"'), part);
      }
      assert.match(html, /Popularity capped at 100%/);
      assert.match(html, /Local gross/);
      if (level === 5 || i === undefined) assert.match(html, /Max level/);
    }
  }
});