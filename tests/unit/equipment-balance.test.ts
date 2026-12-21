import test from 'node:test';
import assert from 'node:assert/strict';
import { stationStats, upgradePopularity } from '../../src/data/EquipmentBalance.ts';
import { PART_SLOTS } from '../../src/data/parts.ts';
import { premiumParts } from '../../src/data/PremiumStation.ts';
import { recreationSlots } from '../../src/data/Recreation.ts';
import { ARENA_EQUIPMENT, arenaOffer } from '../../src/data/TournamentArena.ts';
import { arenaElectricalDemand } from '../../src/data/infrastructure.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { stationDemand, facilityDemand } from '../../src/systems/GameZonePower.ts';

test('each station component improves hourly earnings, discounted sessions, popularity, cooling demand and peak power', () => {
  for (const kind of [undefined, 'console', 'stream'] as const) {
    const count = kind ? premiumParts[kind].length : 8;
    for (let level = 1; level < (kind ? 5 : 4); level++) {
      for (let index = 0; index < count; index++) {
        const pc = new GamingStation('pc', 0, 0);
        const levels = Array(count).fill(level);
        if (kind) pc.premium = { kind, levels };
        const before = stationStats(levels, {}, kind);
        const projected = stationDemand(pc, index);
        assert.ok(projected.peak > stationDemand(pc).peak);
        levels[index]++;
        const after = stationStats(levels, {}, kind);
        assert.ok(after.hourly > before.hourly);
        assert.ok(after.popularity > before.popularity);
        assert.ok(after.heat > before.heat);
        if (kind) {
          assert.deepEqual(stationDemand(pc), projected);
          assert.equal(pc.getHourlyRevenue(), after.hourly);
        }
        for (const seconds of [8, 20, 22, 24, 25, 26]) {
          const price = (rate: number) => {
            const gross = rate * seconds / 15;
            return Math.round((seconds === 8 ? gross : Math.round(gross)) * .8);
          };
          assert.ok(price(after.hourly) > price(before.hourly), [kind, level, index, seconds].join('/'));
        }
      }
    }
  }
});

test('hardware affects the installed PC only, and removing it restores stock values', () => {
  const pc = new GamingStation('pc', 0, 0);
  const stock = pc.balance;
  for (const slot of PART_SLOTS) {
    for (let tier = 1; tier <= 5; tier++) {
      const before = pc.balance;
      pc.installedParts = { [slot]: tier };
      assert.ok(pc.balance.hourly > before.hourly && pc.balance.popularity > before.popularity);
      if (slot === 'psu') assert.ok(pc.balance.kw < before.kw);
      if (slot === 'cooling') assert.ok(pc.balance.heat < before.heat);
    }
    pc.installedParts = {};
    assert.deepEqual(pc.balance, stock);
  }
});

test('all VR component and facility tiers reward completed activities, with free lounge seats', () => {
  const vr = new FacilityEntity('vr', 'vr', 0, 0);
  for (let index = 0; index < vr.vrEquipment.length; index++) {
    for (let level = 1; level < 5; level++) {
      const before = vr.rewards();
      const next = facilityDemand(vr, 1, index);
      assert.ok(next.peak > facilityDemand(vr).peak);
      vr.vrEquipment[index]++;
      assert.deepEqual(facilityDemand(vr), next);
      assert.ok(vr.payment > before.payment && vr.rewards().popularity > before.popularity);
    }
  }
  const facilities = [...recreationSlots.keys()].map(id => new FacilityEntity(id, 'arcade', 0, 0));
  facilities.push(vr, new FacilityEntity('retro', 'arcade', 0, 0), new FacilityEntity('seat', 'sofa', 0, 0),
    new FacilityEntity('drink', 'vending', 0, 0), new FacilityEntity('food', 'vending', 0, 0, 0, 1, 'food'));
  for (const f of facilities) for (const tier of f.getTiers().slice(1)) {
    const before = f.rewards();
    f.currentTier = tier;
    assert.ok(f.rewards().popularity > before.popularity);
    assert.ok(f.type === 'sofa' ? f.payment === 0 : f.payment > before.payment);
  }
});

test('each arena upgrade increases earnings at attendance cap and adds popularity and load', () => {
  for (let index = -1; index < ARENA_EQUIPMENT.length; index++) {
    const arena = { level: 1, equipment: ARENA_EQUIPMENT.map(() => 1), active: null, last: null };
    const before = arenaOffer(arena, 100);
    const demand = arenaElectricalDemand(arena.level, arena.equipment);
    if (index < 0) arena.level++;
    else arena.equipment[index]++;
    const after = arenaOffer(arena, 100);
    assert.ok(after.sponsorRevenue > before.sponsorRevenue && after.popularity > before.popularity);
    assert.ok(arenaElectricalDemand(arena.level, arena.equipment).peak > demand.peak);
  }
});

test('upgrade cash and popularity roll back together on save failure', () => {
  const e = new EconomySystem();
  e.cash = 500;
  e.reputation = 99.99;
  assert.equal(e.purchaseUpgrade(250, upgradePopularity(2), () => false), false);
  assert.equal(e.reputation, 99.99);
  assert.equal(e.cash, 500);
  assert.equal(e.purchaseUpgrade(250, upgradePopularity(2), () => true), true);
  assert.equal(e.reputation, 100);
  assert.equal(e.cash, 250);
});
