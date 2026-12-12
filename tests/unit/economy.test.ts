import test from 'node:test';
import assert from 'node:assert/strict';
import { EconomySystem, validateBusiness } from '../../src/systems/EconomySystem.ts';
import { SaveManager, type GameSaveState } from '../../src/services/SaveManager.ts';
import { newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { newShift, shiftVisits } from '../../src/systems/LoungeOperations.ts';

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
  economy.update(45);
  assert.equal(economy.business.today.kwh, 2);
  assert.equal(economy.business.today.electricity, .5);
  const restored = new EconomySystem();
  restored.cash = 0;
  restored.timeMinutes = economy.timeMinutes;
  restored.business = structuredClone(economy.business);
  Object.assign(restored.business, { rentDue: 50 });
  Object.assign(restored.business.today, { rent: 30 });
  restored.powerKw = 2;
  restored.update((19 * 60 - restored.timeMinutes) / (4 / 3) + 240 / 4 + 60 / 5);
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

test('operating profit counts electricity when incurred while cash flow counts the later settlement once', () => {
  const economy = new EconomySystem();
  economy.powerKw = 4;
  economy.timeMinutes = 1380;
  economy.revenue(100, 'pc', 90);
  economy.spend(3, 'water');
  economy.spend(20);
  economy.update(12, 3);
  const prior = economy.business.previous!;
  assert.equal(prior.gameZoneElectricity, .75);
  assert.equal(prior.electricity, 1);
  assert.equal(EconomySystem.revenueTotal(prior) - EconomySystem.costs(prior), 96);
  assert.equal(EconomySystem.cashFlow(prior), 77);
  assert.equal(EconomySystem.cashFlow(economy.business.today), -1);
});

test('current and previous visit reports survive save and reload without resetting their counters', () => {
  let raw: string | null = null;
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; }, removeItem: () => { raw = null; } };
  const save = new SaveManager(storage);
  const shift = newShift(2), previousShift = newShift(1);
  Object.assign(shiftVisits(shift), { arrivals: 2, admitted: 1, completed: 1, happy: 1, satisfaction: 90,
    turnedAway: 1, lossReasons: { 'Lounge at capacity': 1 } });
  shift.lost = 1;
  const state: GameSaveState = { version: 2, timestamp: 1, economy: { cash: 3000, reputation: 50, day: 2, timeMinutes: 600 },
    stations: [], facilities: [], staff: [], workshop: newWorkshopState(), shift, previousShift };
  assert.equal(save.save(state), true);
  const restored = new SaveManager(storage).load()!;
  assert.deepEqual(restored.shift, shift);
  assert.deepEqual(restored.previousShift, previousShift);
});

test('daylight lasts three times as long and night crosses dawn at the faster rate', () => {
  const economy = new EconomySystem();
  economy.timeMinutes = 360;
  economy.update(585);
  assert.equal(economy.timeMinutes, 1140);
  economy.update(60 + 84 + 3);
  assert.equal(economy.day, 2);
  assert.equal(economy.timeMinutes, 364);
});
