import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWater, drinkWaterPerSale, loungeWaterPerHour, loungeWaterDemand, equipmentWater, waterEffects,
  reserveWarning, waterDuration, waterForecast, serverWaterPerHour, tankPumpRate, tankCapacity } from '../../src/systems/GameZoneWater.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { ReceptionDesk } from '../../src/entities/ReceptionDesk.ts';
import { SECONDS_PER_GAME_HOUR } from '../../src/data/simulation.ts';
import { networkForecast, networkSlot } from '../../src/systems/GameZoneNetwork.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';
import { InfrastructureSystem, newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';

test('routine water use scales with guests and survives a reload without drink sales', () => {
  const state = newInfrastructureState();
  state.providers.push({ id: 'tank', kind: 'waterTank', tier: 2, condition: 100,
    commissionedOrder: 0, position: { x: 4.82, z: 1.5 }, waterLitres: 376 });
  const water = new InfrastructureSystem(state);
  assert.equal(loungeWaterPerHour(true, 0), 5);
  assert.equal(loungeWaterPerHour(true, 110), 225);
  assert.equal(water.drawLoungeWater(loungeWaterPerHour(false, 10), 1, 10), 0);
  const rate = loungeWaterPerHour(true, 20);
  assert.equal(water.drawLoungeWater(rate, 1, 0), 0);
  assert.equal(water.drawLoungeWater(rate, 0, 10), 0);
  for (let i = 0; i < 60; i++) water.drawLoungeWater(rate, 1 / 60, 1);
  const restored = new InfrastructureSystem(water.snapshot());
  assert.ok(Math.abs(restored.waterLitres - 331) < 1e-8);
  assert.equal(restored.drawLoungeWater(rate, 1, .25), .25);
  assert.ok(restored.consumeWater(330.5));
  restored.drawLoungeWater(rate, 1, 4);
  assert.equal(restored.waterLitres, 0);
});

test('starter lounge and expanded equipment consume predictable litres per game hour', () => {
  const layout = { stations: new Map<string, GamingStation>(), facilities: new Map<string, FacilityEntity>(),
    receptionDesks: new Map([['desk', new ReceptionDesk('desk', 0, 0)]]) };
  const power = new Set(['desk', 'ac']);
  const gaming = new Set<string>();
  const units = [{ id: 'ac', kind: 'airConditioner' as const, tier: 1, condition: 100, commissionedOrder: 0, mount: 0 }];
  const use = (guests: number, staff = 0, open = true) =>
    loungeWaterDemand(layout, units, power, gaming, () => false, open, guests, staff);
  for (let i = 0; i < 2; i++) {
    const id = 'pc' + i;
    layout.stations.set(id, new GamingStation(id, i, 0));
    power.add(id);
  }
  assert.equal(use(2, 0, false).total, 0);
  assert.equal(use(0).total, 8.5);
  gaming.add('pc0');
  gaming.add('pc1');
  assert.equal(use(2).total, 18.5);
  assert.ok(tankCapacity(1) / use(2).total > 24);
  for (const type of ['arcade','vr','vending'] as const) {
    const machine = new FacilityEntity(type, type, 0, 0, 0);
    machine.inUse = true;
    layout.facilities.set(type, machine);
    power.add(type);
  }
  assert.equal(use(4, 2).total, 30);
  power.delete('vr');
  assert.equal(use(4, 2).total, 26);
  for (let i = 2; i < 38; i++) {
    const id = 'pc' + i;
    layout.stations.set(id, new GamingStation(id, i, 0));
    power.add(id);
    gaming.add(id);
  }
  const busy = use(40, 6);
  assert.equal(busy.stations, 76);
  assert.ok(busy.total > tankPumpRate(1) * SECONDS_PER_GAME_HOUR);
  assert.ok(busy.total < tankPumpRate(3) * SECONDS_PER_GAME_HOUR);
  assert.equal(equipmentWater('ac', 5, true), 8);
  assert.equal(equipmentWater('pc', 2, true), 2.3);
});

test('reserve thresholds trigger refill, comfort and cooling changes with recovery', () => {
  const effects = (litres: number) => waterEffects(drawWater(500, litres, 0, 0).level);
  assert.equal(effects(150).refill, true);
  assert.equal(effects(151).refill, false);
  assert.equal(effects(75).satisfactionPenalty, 5);
  assert.equal(effects(76).satisfactionPenalty, 0);
  assert.deepEqual(effects(0), { satisfactionPenalty: 15, coolingFactor: .75, refill: true });
  assert.deepEqual(effects(500), { satisfactionPenalty: 0, coolingFactor: 1, refill: false });
  assert.deepEqual(waterForecast(450, 120, 90), { delivery: 90, remaining: '5h 0m', recommended: 2880, overloaded: true });
  assert.equal(waterForecast(450, 120, 0).remaining, 'Pump offline');
  assert.equal(waterDuration(320, 84), '3h 48m');
  assert.equal(reserveWarning(120, 500, 18, 2), '');
  assert.match(reserveWarning(119, 500, 18, 2), /Refill/);
  assert.match(reserveWarning(119, 500, 20, 2), /Upgrade/);
});

test('water delivery respects storage and flow independently', () => {
  assert.deepEqual(drawWater(500, 160, 20, 10), {
    remainingLitres: 150, deliveredLitres: 10, unmetLitres: 10, level: 'warning',
  });
  assert.deepEqual(drawWater(500, 8, 20, 15), {
    remainingLitres: 0, deliveredLitres: 8, unmetLitres: 12, level: 'empty',
  });
  assert.equal(drawWater(500, 75, 0, 10).level, 'critical');
  assert.equal(drawWater(500, 151, 0, 0).level, 'normal');
  assert.equal(drawWater(0, 0, 2, 10).unmetLitres, 2);
  assert.throws(() => drawWater(500, 501, 0, 0), /Invalid water/);
});

test('only a completed refill purchases water and records the actual amount as an expense', () => {
  const state = newInfrastructureState();
  state.waterRefilling = true;
  state.providers.push({ id: 'tank-1', kind: 'waterTank', tier: 1, condition: 100,
    commissionedOrder: 0, position: { x: 4.82, z: 1.5 }, waterLitres: 0 });
  const water = new InfrastructureSystem(state);
  const economy = new EconomySystem();
  const charge = (amount: number) => economy.spend(amount, 'water');
  assert.equal(water.waterLitres, 0);
  assert.equal(water.refillWater(500, () => false), false);
  assert.equal(water.waterLitres, 0);
  assert.equal(water.refillWater(economy.cash, charge), true);
  assert.equal(water.waterLitres, 500);
  assert.equal(economy.business.today.water, 25);
  const restored = new InfrastructureSystem(water.snapshot());
  assert.equal(restored.refillWater(economy.cash, charge), false);
  assert.equal(economy.business.today.water, 25);
  assert.equal(restored.consumeWater(500), true);
  assert.equal(restored.refillWater(0, charge), false);
  assert.equal(restored.waterLitres, 0);
  validateBusiness(economy.business);
});

test('vending cannot reserve without water or sell twice from a single reservation', () => {
  const machine = new FacilityEntity('drink', 'vending', 0, 0, 0);
  machine.waterAvailable = false;
  assert.equal(machine.reserve('guest'), false);
  machine.waterAvailable = true;
  assert.equal(machine.reserve('guest'), true);
  machine.inUse = true;
  machine.drawDrinkWater = () => false;
  assert.equal(machine.completeUse('guest'), 0);
  assert.equal(machine.salesSinceRefill, 0);
  let draws = 0;
  machine.drawDrinkWater = () => { draws++; return true; };
  assert.ok(machine.completeUse('guest') > 0);
  assert.equal(machine.completeUse('guest'), 0);
  assert.equal(machine.salesSinceRefill, 1);
  assert.equal(draws, 1);
});

test('higher tiers increase water requirements and a limited flow powers only the servers it can cool', () => {
  assert.ok(drinkWaterPerSale(5) > drinkWaterPerSale(1));
  assert.ok(serverWaterPerHour(5) > serverWaterPerHour(1));
  assert.ok(tankPumpRate(2) > tankPumpRate(1));
  const state = newInfrastructureState();
  for (let index = 0; index < 2; index++) state.providers.push({
    id: 'server-' + index, kind: 'server', tier: 1, condition: 100, commissionedOrder: index, position: networkSlot('server', index),
  });
  const forecast = networkForecast(state.providers, 1, 5, true, 0, 0, 30);
  assert.equal(forecast.waterPerHour, 26);
  assert.deepEqual([...forecast.runningServers], ['server-0']);
  assert.equal(forecast.serverCapacity, 55);
});
