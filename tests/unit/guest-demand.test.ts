import assert from 'node:assert/strict';
import test from 'node:test';
import { GuestDemand, repeatChance, reputationDemand } from '../../src/systems/GuestDemand.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';

test('street and bus arrivals draw from the same bounded budget', () => {
  const demand = new GuestDemand();
  assert.equal(demand.take(), 1);
  assert.equal(demand.take(8), 5);
  assert.equal(demand.take(), 0);
  demand.tick(100, 2);
  assert.equal(demand.take(20), 12);
  assert.equal(reputationDemand(80), 2);
  assert.ok(reputationDemand(79.9) < reputationDemand(80));
});

test('repeat guests retain preferences and return only when selected', () => {
  const demand = new GuestDemand();
  const guest = demand.arrive(100, () => .5);
  const initial = demand.take();
  demand.remember(guest, 92, () => .8);
  assert.equal(demand.arrive(20, () => .2), guest);
  assert.equal(initial, 1);
  assert.equal(repeatChance(19), 0);
  assert.equal(repeatChance(60), .5);
});

test('separate service payments can defer popularity to a single visit settlement', () => {
  const economy = new EconomySystem();
  economy.revenue(50, 'pc', 90, false, false);
  economy.revenue(15, 'vending', 90, true, false);
  assert.equal(economy.business.lifetimeRevenue, 65);
  assert.equal(economy.reputation, 50);
  economy.applyVisitSatisfaction(90);
  assert.equal(economy.reputation, 51);
});
