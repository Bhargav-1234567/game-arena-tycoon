import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWater, drinkWaterPerSale, loungeWaterPerHour, serverWaterPerHour, tankPumpRate } from '../../src/systems/GameZoneWater.ts';
import { networkForecast, networkSlot } from '../../src/systems/GameZoneNetwork.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';
import { InfrastructureSystem, newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';

test('routine water use scales slowly with guests and survives a reload without drink sales', () => {
  const state = newInfrastructureState();
  state.providers.push({ id: 'tank', kind: 'waterTank', tier: 2, condition: 100,
    commissionedOrder: 0, position: { x: 4.82, z: 1.5 }, waterLitres: 376 });
  const water = new InfrastructureSystem(state);
  assert.equal(loungeWaterPerHour(true, 0), 2);
  assert.equal(loungeWaterPerHour(true, 400), 8);
  assert.ok(loungeWaterPerHour(true, 400) < serverWaterPerHour(1));
  assert.equal(water.drawLoungeWater(loungeWaterPerHour(false, 10), 1, 10), 0);
  const rate = loungeWaterPerHour(true, 20);
  assert.equal(water.drawLoungeWater(rate, 1, 0), 0);
  assert.equal(water.drawLoungeWater(rate, 0, 10), 0);
  for (let i = 0; i < 60; i++) water.drawLoungeWater(rate, 1 / 60, 1);
  const restored = new InfrastructureSystem(water.snapshot());
  assert.ok(Math.abs(restored.waterLitres - 372) < 1e-8);
  assert.equal(restored.drawLoungeWater(rate, 1, .25), .25);
  assert.ok(restored.consumeWater(371.5));
  restored.drawLoungeWater(rate, 1, 4);
  assert.equal(restored.waterLitres, 0);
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
