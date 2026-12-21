import assert from 'node:assert/strict';
import test from 'node:test';
import { BusArrivalScale, customerFlowMultiplier, equipmentDemand, GuestDemand, repeatChance, reputationDemand, type GuestOffering } from '../../src/systems/GuestDemand.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';

test('daytime flow is 80% of the previous rate and nighttime is 10% of reduced daytime', () => {
  assert.equal(customerFlowMultiplier(false), .8);
  assert.ok(Math.abs(customerFlowMultiplier(true) / customerFlowMultiplier(false) - .1) < 1e-12);
  const previousInterval = 4;
  const dayInterval = previousInterval / customerFlowMultiplier(false);
  const nightInterval = previousInterval / customerFlowMultiplier(true);
  assert.equal(dayInterval, 5);
  assert.ok(Math.abs(nightInterval - 50) < 1e-12);
});

test('bus flow preserves fractional passengers instead of forcing oversized nighttime crowds', () => {
  for (const base of [2, 10, 20, 40]) {
    const scale = new BusArrivalScale();
    let day = 0, night = 0;
    for (let bus = 0; bus < 100; bus++) {
      day += scale.next(base, false);
      night += scale.next(base, true);
    }
    assert.equal(day, base * 80);
    assert.equal(night, day / 10);
  }
});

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
  assert.equal(economy.reputation, 50.16);
});

test('equipment throughput scales arrivals, buses and crowd capacity beyond starter limits', () => {
  const small = equipmentDemand([{ activity: 'pc', capacity: 2, seconds: 20, price: 20 }], .2);
  const large = equipmentDemand([
    { activity: 'pc', capacity: 40, seconds: 20, price: 20 },
    { activity: 'vr', capacity: 20, seconds: 22, price: 40 },
    { activity: 'console', capacity: 10, seconds: 20, price: 30 },
  ], 2);
  assert.ok(large.interval < small.interval);
  assert.ok(large.bus > 12 && large.limit > 100);
  const slowReception = equipmentDemand([{ activity: 'pc', capacity: 40, seconds: 20, price: 20 }], .1);
  const fastReception = equipmentDemand([{ activity: 'pc', capacity: 40, seconds: 20, price: 20 }], 1);
  assert.ok(fastReception.interval < slowReception.interval);
  const demand = new GuestDemand();
  demand.configure([], large.bus);
  demand.tick(1000, large.interval);
  assert.equal(demand.take(large.bus), large.bus);
  assert.ok(equipmentDemand([], 0).capacity === 0);
});

test('equipment-aware visits balance first activities and choose one to three distinct owned activities', () => {
  const offerings: GuestOffering[] = [
    { activity: 'pc', capacity: 20, seconds: 20, price: 20 },
    { activity: 'pool', capacity: 4, seconds: 20, price: 40 },
    { activity: 'console', capacity: 4, seconds: 20, price: 60 },
    { activity: 'vr', capacity: 4, seconds: 22, price: 80 },
  ];
  const demand = new GuestDemand();
  demand.configure(offerings, 12);
  let pc = 0;
  for (let i = 0; i < 100; i++) {
    const profile = demand.arrive(100, () => .95);
    if (profile.activity === 'pc') pc++;
    assert.equal(profile.activities!.length, 3);
    assert.equal(new Set(profile.activities).size, 3);
    assert.equal(profile.activities![0], profile.activity);
    assert.ok(profile.activities!.every(a => offerings.some(o => o.activity === a)));
  }
  assert.equal(pc, 50);
  for (const [random, expected] of [[.2, 1], [.8, 2], [.95, 3]]) {
    assert.equal(demand.arrive(100, () => random).activities!.length, expected);
  }
  demand.configure([offerings[1]], 2);
  assert.deepEqual(demand.arrive(100, () => .99).activities, ['pool']);
});
