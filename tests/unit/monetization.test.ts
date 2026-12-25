import assert from 'node:assert/strict';
import test from 'node:test';
import { AD_OFFERS, DAY_MS, TEST_PRODUCTS } from '../../src/data/PremiumStore.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { WorkshopSystem, newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { renderArcadeStore } from '../../src/ui/ArcadeStore.ts';

function sandbox(state = newWorkshopState()) {
  const system = new WorkshopSystem(state, 'android');
  system.persist = () => true;
  return system;
}

test('normal builds expose no ad or purchase controls and cannot grant test rewards', () => {
  const game = new WorkshopSystem();
  game.persist = () => true;
  assert.throws(() => game.simulatePurchase('diamonds_100', 'a', 'approved'), /disabled/);
  assert.throws(() => game.rewardTestAd(0, 'a', true), /disabled/);
  const html = (sys: WorkshopSystem) => (['gem','premium','rewards'] as const).map(tab =>
    renderArcadeStore(sys, tab, false, () => '', { level: 1, xp: 0, target: 100, popularity: 0 }, '')).join('');
  assert.doesNotMatch(html(game), /data-watch|data-test-buy/);
  const dev = html(sandbox());
  for (const key of Object.keys(TEST_PRODUCTS)) assert.ok(dev.includes('data-test-buy="' + key + '"'));
  assert.equal(dev.match(/data-watch=/g)?.length, AD_OFFERS.length);
});

test('only approved payments grant items and receipts survive reload', () => {
  const w = sandbox(), before = w.state;
  for (const status of ['cancelled','declined','pending'] as const) w.simulatePurchase('diamonds_250', 'pay', status);
  assert.deepEqual(w.state, before);
  w.persist = () => false;
  assert.throws(() => w.simulatePurchase('diamonds_250', 'pay', 'approved'));
  assert.deepEqual(w.state, before);
  w.persist = () => true;
  w.simulatePurchase('diamonds_250', 'pay', 'approved');
  const next = sandbox(w.state);
  assert.throws(() => next.simulatePurchase('diamonds_250', 'pay', 'approved'));
  assert.equal(next.state.diamonds, before.diamonds + 250);
  next.simulatePurchase('premium_pass', 'pass', 'approved');
  assert.ok(next.state.passAccess?.premium);
  assert.throws(() => next.simulatePurchase('premium_pass', 'pass2', 'approved'));
  next.simulatePurchase('starter_bundle', 'starter', 'approved');
  assert.equal(next.state.gameLicenses?.length, 1);
  assert.equal(next.storeCount('vip'), 1);
  assert.throws(() => next.simulatePurchase('starter_bundle', 'another', 'approved'));
});

test('membership pays exactly once per UTC day and stops after day 30', t => {
  const w = sandbox(), before = w.state.diamonds;
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  w.simulatePurchase('monthly_membership', 'month', 'approved');
  assert.throws(() => w.claimMembership());
  for (let i = 1; i < 30; i++) {
    t.mock.method(Date, 'now', () => now + i * DAY_MS);
    w.claimMembership();
    assert.throws(() => w.claimMembership());
  }
  t.mock.method(Date, 'now', () => now + 30 * DAY_MS);
  assert.throws(() => w.claimMembership());
  assert.equal(w.state.diamonds, before + 450);
});

test('ad rewards require completion, persist with caps and retry on failed save', t => {
  const w = sandbox(), before = w.state;
  w.rewardTestAd(0,'cancel',false);
  assert.deepEqual(w.state, before);
  w.persist = () => false;
  assert.throws(() => w.rewardTestAd(0,'ad',true));
  assert.deepEqual(w.state, before);
  w.persist = () => true;
  for (let i = 0; i < 5; i++) w.rewardTestAd(0,'ad'+i,true);
  const restored = sandbox(w.state);
  assert.equal(restored.state.diamonds, before.diamonds + 25);
  assert.equal(restored.adRemaining(0), 0);
  assert.throws(() => restored.rewardTestAd(0,'extra',true));
  assert.throws(() => restored.rewardTestAd(1,'ad1',true));
  const today = Date.now();
  t.mock.method(Date,'now', () => today + DAY_MS);
  assert.equal(restored.adRemaining(0),5);
  restored.rewardTestAd(0,'next',true);
  assert.equal(restored.adRemaining(0),4);
});

test('ad grants for spare chest, life, sample income, VIP, repairs and session boost', t => {
  const state = newWorkshopState();
  state.lives!.current--;
  state.lives!.nextRecoveryAt = Date.now() + 10000;
  const w = sandbox(state);
  let cash = 0;
  w.persist = (_, delta) => { cash += delta ?? 0; return true; };
  w.rewardTestAd(1,'box',true,true);
  assert.equal(w.state.parts.length,1);
  assert.ok(cash >= 250 && cash <= 750);
  const old = cash;
  w.rewardTestAd(2,'life',true);
  assert.equal(w.getLives().current, w.getLives().max);
  assert.throws(() => w.rewardTestAd(2,'life2',true));
  w.rewardTestAd(3,'away',true);
  assert.equal(cash,old+200);
  w.rewardTestAd(4,'vip',true);
  assert.ok(w.vipPending);
  assert.ok(w.useArmedVIPInvitation());
  w.rewardTestAd(5,'repair',true);
  assert.throws(() => w.redeemRepair(() => false));
  w.redeemRepair(() => true);
  assert.throws(() => w.redeemRepair(() => true));
  w.rewardTestAd(6,'boost',true);
  const e = new EconomySystem();
  e.sessionBoost = () => w.doubleSessions;
  assert.equal(e.revenue(20,'pc',90),40);
  assert.equal(e.revenue(20,'vending',90),20);
  const end = w.store.sandbox!.boostUntil;
  t.mock.method(Date,'now', () => end);
  assert.equal(e.revenue(20,'pc',90),20);
});
