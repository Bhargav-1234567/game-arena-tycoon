import test from 'node:test';
import assert from 'node:assert/strict';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';

test('sales, purchases, pricing and XP retain distinct financial totals', () => {
  const economy = new EconomySystem();
  economy.earn(500);
  assert.equal(economy.business.lifetimeRevenue, 0);
  assert.equal(economy.setPricing(1.2), false);
  for (let i = 0; i < 5; i++) economy.revenue(100, 'pc', 95);
  assert.equal(economy.level, 2);
  assert.equal(economy.setPricing(1.2), true);
  assert.equal(economy.revenue(100, 'vending', 70), 120);
  assert.equal(economy.business.lifetimeRevenue, 620);
  assert.equal(economy.business.today.supplies, 36);
  assert.equal(economy.spend(50), true);
  assert.equal(economy.business.today.purchases, 50);
  assert.equal(economy.spend(-1), false);
  validateBusiness(economy.business);
});

test('midnight electricity bills charge once and legacy rent balances are ignored', () => {
  const economy = new EconomySystem();
  economy.cash = 0;
  economy.powerKw = 2;
  economy.update(15);
  assert.equal(economy.business.today.kwh, 2);
  assert.equal(economy.business.today.electricity, .5);
  const restored = new EconomySystem();
  restored.cash = 0;
  restored.timeMinutes = economy.timeMinutes;
  restored.business = structuredClone(economy.business);
  Object.assign(restored.business, { rentDue: 50 });
  Object.assign(restored.business.today, { rent: 30 });
  restored.powerKw = 2;
  restored.update((1440 - restored.timeMinutes) / 4);
  assert.equal(restored.day, 2);
  assert.equal(restored.business.electricityDue, 7.5);
  assert.equal(EconomySystem.costs(restored.business.previous!), 7.5);
  restored.earn(100);
  restored.update(.01);
  const cash = restored.cash;
  assert.equal(cash, 92.5);
  restored.update(.01);
  assert.equal(restored.cash, cash);
  assert.ok(restored.business.electricityDue < 1);
  validateBusiness(restored.business);
});

test('invalid financial saves are rejected and unhappy visits reduce reputation', () => {
  const economy = new EconomySystem();
  const reputation = economy.reputation;
  economy.lostCustomer();
  assert.ok(economy.reputation < reputation);
  const invalid = structuredClone(economy.business);
  invalid.today.kwh = NaN;
  assert.throws(() => validateBusiness(invalid));
});
