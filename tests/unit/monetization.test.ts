import assert from 'node:assert/strict';
import test from 'node:test';
import { AD_OFFERS, DAY_MS, TEST_PRODUCTS } from '../../src/data/PremiumStore.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { offlineEarnings } from '../../src/systems/OfflineEarnings.ts';
import { WorkshopSystem, newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { renderArcadeStore } from '../../src/ui/ArcadeStore.ts';
import { renderRewardWallet } from '../../src/ui/RewardWallet.ts';
import { renderPass } from '../../src/ui/WorkshopCatalogUI.ts';
import type { RewardGrant } from '../../src/data/RewardGrant.ts';
import { STORE_GAMES } from '../../src/data/GameStore.ts';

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

test('Game Lab and Store share premium pricing and hide checkout after approval', () => {
  const game = sandbox();
  const store = () => renderArcadeStore(game, 'premium', false, () => '',
    { level: 1, xp: 0, target: 100, popularity: 0 }, '');
  const checkout = `data-test-buy="premium_pass">Test · ₹${TEST_PRODUCTS.premium_pass[0]}`;
  assert.ok(store().includes(checkout));
  assert.ok(renderPass(game).includes(checkout));
  assert.doesNotMatch(renderPass(new WorkshopSystem()), /data-test-buy|Coming soon/);
  game.simulatePurchase('premium_pass', 'premium-test', 'pending');
  assert.ok(renderPass(game).includes(checkout));
  game.simulatePurchase('premium_pass', 'premium-test', 'approved');
  assert.match(renderPass(sandbox(game.state)), /Premium active/);
  assert.doesNotMatch(renderPass(game) + store(), /data-test-buy="premium_pass"/);
});

test('only approved payments grant items and receipts survive reload', () => {
  const w = sandbox(), before = w.state;
  const grants: RewardGrant[] = [];
  w.onGrant = grant => grants.push(grant);
  for (const status of ['cancelled','declined','pending'] as const) w.simulatePurchase('diamonds_250', 'pay', status);
  assert.deepEqual(w.state, before);
  w.persist = () => false;
  assert.throws(() => w.simulatePurchase('diamonds_250', 'pay', 'approved'));
  assert.deepEqual(w.state, before);
  assert.equal(grants.length, 0);
  w.persist = () => true;
  w.simulatePurchase('diamonds_250', 'pay', 'approved');
  assert.deepEqual(grants.map(grant => grant.items), [[{ type: 'diamonds', amount: 250 }]]);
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

test('chest reveals match committed inventory and the wallet uses the saved balances', () => {
  const w = sandbox();
  const grants: RewardGrant[] = [];
  w.onGrant = grant => grants.push(grant);
  w.rewardTestAd(1, 'skipped', false, true);
  assert.equal(grants.length, 0);
  w.rewardTestAd(1, 'earned', true, true);
  assert.deepEqual(grants[0].chest, { kind: 'spare', index: 0 });
  assert.deepEqual(grants[0].items[0], { type: 'part', id: w.state.parts[0].partId });
  w.simulatePurchase('starter_bundle', 'bundle', 'approved');
  assert.deepEqual(grants[1].chest, { kind: 'game', index: 1 });
  assert.ok(grants[1].items.some(item => item.type === 'game' && item.id === w.state.gameLicenses![0].gameId));
  w.buyCoupon('vip');
  w.buyCoupon('game3');
  w.rewardTestAd(5, 'repair', true);
  const restored = sandbox(w.state);
  const wallet = renderRewardWallet(restored);
  assert.match(wallet, /VIP arrival × 2/);
  assert.match(wallet, /data-use-ticket="game3"/);
  assert.match(wallet, /Repair credit × 1/);
  restored.persist = () => false;
  assert.throws(() => restored.chooseItem('game3', STORE_GAMES.find(game => game.tier === 3)!.id), /Could not save/);
  assert.equal(restored.storeCount('game3'), 1);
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

test('offline income is capped, credited once and only doubled after an earned ad', () => {
  const w = sandbox();
  const hour = 3_600_000;
  assert.equal(offlineEarnings(120, hour, hour - 1), 0);
  assert.equal(offlineEarnings(120, 0, 59_999), 0);
  assert.equal(offlineEarnings(120, 0, 20 * hour), 960);
  assert.equal(offlineEarnings(120, 0, hour / 2), 60);
  assert.throws(() => w.rewardTestAd(3, 'empty', true), /No offline earnings/);
  w.persist = () => false;
  assert.throws(() => w.creditOfflineIncome(60));
  assert.equal(w.offlineBonus, 0);
  w.persist = () => true;
  w.creditOfflineIncome(60);
  const restored = sandbox(w.state);
  restored.rewardTestAd(3, 'skipped', false);
  assert.equal(restored.offlineBonus, 60);
  restored.persist = () => false;
  assert.throws(() => restored.rewardTestAd(3, 'retry', true));
  assert.equal(restored.offlineBonus, 60);
  restored.persist = () => true;
  restored.rewardTestAd(3, 'retry', true);
  assert.equal(restored.offlineBonus, 0);
  assert.throws(() => restored.rewardTestAd(3, 'repeat', true));
});

test('legacy ad counts migrate and cash offers renew at UTC midnight', t => {
  t.mock.method(Date, 'now', () => 99 * DAY_MS - 1);
  const w = sandbox();
  w.rewardTestAd(0, 'diamonds', true);
  const old = w.state;
  old.store!.sandbox!.counts.length = 7;
  const restored = sandbox(old);
  let cash = 0;
  restored.persist = (_, amount) => { cash += amount ?? 0; return true; };
  for (const index of [7, 8, 9]) {
    restored.rewardTestAd(index, String(index), true);
    assert.equal(restored.adRemaining(index), 0);
  }
  assert.equal(cash, 1750);
  assert.equal(restored.adRemaining(0), 4);
  t.mock.method(Date, 'now', () => 99 * DAY_MS);
  assert.equal(restored.adRemaining(7), 1);
  assert.equal(restored.automaticAdsEnabled, true);
  restored.simulatePurchase('no_ads', 'no-ads', 'approved');
  assert.equal(restored.automaticAdsEnabled, false);
  assert.equal(restored.adRemaining(0), 5);
});

test('ad grants for spare chest, life, offline income, VIP, repairs and session boost', t => {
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
  w.creditOfflineIncome(81);
  w.rewardTestAd(3,'away',true);
  assert.equal(cash,old+162);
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
