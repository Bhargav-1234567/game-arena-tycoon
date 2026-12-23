import test from 'node:test';
import assert from 'node:assert/strict';
import { purchasePhase, purchaseVisible, revealPurchase, canExpandPurchases, type PurchaseProgress } from '../../src/data/PurchaseProgression.ts';

const start: PurchaseProgress = {
  level: 1, pcs: 2, counters: 1, food: 0, drinks: 0, arcade: 0,
  hasPCSlot: true, utilitiesHealthy: true, utilityNeeds: new Set(), showOptional: false,
};
test('Tournament Plaza opens at XP level 10 even with an unexpanded starter lounge', () => {
  const visible = (level: number) => revealPurchase('arena', 'TOURNAMENT',
    { ...start, level, utilitiesHealthy: false }, new Set(), 0);
  assert.equal(visible(9), false);
  assert.equal(visible(10), true);
  assert.equal(visible(11), true);
});

test('partial deposits stay visible and utility unlocks survive alert resolution and serialization', () => {
  const unlocked = new Set<string>();
  assert.equal(revealPurchase('server_1', 'SERVER', start, unlocked, 50), true);
  assert.equal(revealPurchase('generator_1', 'POWER', {...start, utilityNeeds: new Set(['generator'])}, unlocked, 0), true);
  const restored = new Set<string>(JSON.parse(JSON.stringify([...unlocked])));
  assert.equal(revealPurchase('generator_1', 'POWER', start, restored, 0), true);
  assert.equal(revealPurchase('generator_2', 'POWER', start, restored, 0), false);
  assert.equal(revealPurchase('sofa', 'SOFA', {...start, level: 5, showOptional: true}, unlocked, 0), true);
  assert.equal(revealPurchase('sofa', 'SOFA', {...start, level: 5}, unlocked, 0), false);
  assert.equal(revealPurchase('sofa', 'SOFA', start, unlocked, 1), true);
});
test('phase boundaries are unambiguous and reception offers follow ownership', () => {
  assert.deepEqual([1,4,5,14,15,29,30,100].map(purchasePhase), [0,0,1,1,2,2,3,3]);
  for (const [counters, level] of [[1,5],[2,15],[3,30]]) {
    assert.equal(purchaseVisible('counter', 'COUNTER', {...start, counters, level: level-1}), false);
    assert.equal(purchaseVisible('counter', 'COUNTER', {...start, counters, level}), true);
  }
  assert.equal(purchaseVisible('counter', 'COUNTER', {...start, counters: 4, level: 100}), false);
});
test('starter sequence reveals PC then food then drinks then arcade', () => {
  assert.equal(purchaseVisible('pc', 'PC', start), true);
  for (const label of ['COUNTER','SNACKS','DRINKS','ARCADE','SOFA','VR']) assert.equal(purchaseVisible('new', label, start), false);
  assert.equal(purchaseVisible('food', 'SNACKS', {...start, pcs: 3}), true);
  assert.equal(purchaseVisible('drink', 'DRINKS', {...start, food: 1}), true);
  assert.equal(purchaseVisible('arcade', 'ARCADE', {...start, food: 1, drinks: 1}), true);
  assert.equal(purchaseVisible('food', 'SNACKS', {...start, pcs: 3, food: 1}), false);
});
test('utility offers require a relevant capacity warning, not unrelated shortages', () => {
  const state = {...start, utilityNeeds: new Set(['generator', 'airConditioner'])};
  assert.equal(purchaseVisible('generator_1', 'POWER', state), true);
  assert.equal(purchaseVisible('airConditioner_2', 'AC', state), true);
  assert.equal(purchaseVisible('server_1', 'SERVER', state), false);
  assert.equal(purchaseVisible('waterTank_1', 'WATER', start), false);
});
test('expansion needs essential purchases and sufficient utility capacity, not decorations', () => {
  const ready = {...start, level: 3, pcs: 4, food: 1, drinks: 1};
  assert.equal(canExpandPurchases(ready), true);
  for (const change of [{level: 2}, {food: 0}, {drinks: 0}, {pcs: 3}, {utilitiesHealthy: false}]) {
    assert.equal(canExpandPurchases({...ready, ...change}), false);
  }
  assert.equal(canExpandPurchases({...ready, level: 15, pcs: 6}), false);
  assert.equal(canExpandPurchases({...ready, level: 15, pcs: 10}), true);
});
test('a full small area cannot deadlock food unlock or expansion behind unavailable PC slots', () => {
  const full = {...start, level: 5, hasPCSlot: false};
  assert.equal(purchaseVisible('food', 'SNACKS', full), true);
  assert.equal(canExpandPurchases({...full, food: 1, drinks: 1}), true);
});
test('optional furniture requires the toggle and phase, later activities keep their level gate', () => {
  assert.equal(purchaseVisible('sofa', 'SOFA', {...start, showOptional: true}), false);
  assert.equal(purchaseVisible('sofa', 'SOFA', {...start, level: 5}), false);
  assert.equal(purchaseVisible('sofa', 'SOFA', {...start, level: 5, showOptional: true}), true);
  assert.equal(purchaseVisible('vr', 'VR', {...start, level: 14}), false);
  assert.equal(purchaseVisible('vr', 'VR', {...start, level: 15}), true);
});
