import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWater } from '../../src/systems/GameZoneWater.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';
import { InfrastructureSystem, newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';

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

test('automatic refill resumes from a snapshot, respects cash, and stops at 80%', () => {
  const state = newInfrastructureState();
  state.providers.push({ id: 'tank-1', kind: 'waterTank', tier: 1, condition: 100,
    commissionedOrder: 0, position: { x: 4.82, z: 1.5 }, waterLitres: 120 });
  const water = new InfrastructureSystem(state);
  const economy = new EconomySystem();
  const charge = (amount: number) => economy.spend(amount, 'water');
  water.refillWater(60, economy.cash, charge);
  assert.equal(water.waterLitres, 180);
  assert.equal(economy.business.today.water, 3);
  const restored = new InfrastructureSystem(water.snapshot());
  restored.refillWater(300, economy.cash, charge);
  assert.equal(restored.waterLitres, 400);
  assert.equal(economy.business.today.water, 14);
  restored.refillWater(100, economy.cash, charge);
  assert.equal(economy.business.today.water, 14);
  assert.equal(restored.consumeWater(405), false);
  assert.equal(restored.waterLitres, 400);
  assert.equal(restored.consumeWater(400), true);
  economy.cash = 0;
  restored.refillWater(60, economy.cash, charge);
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
