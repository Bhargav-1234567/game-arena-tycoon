import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTS, commitFields, maxPrice, openChest, replayReward } from '../../src/data/PremiumStore.ts';
import { newWorkshopState, WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { STORE_GAMES } from '../../src/data/GameStore.ts';

function stocked() {
  const s = newWorkshopState();
  s.diamonds = 5000;
  const w = new WorkshopSystem(s);
  w.persist = () => true;
  return w;
}

test('Legendary guarantees survive reload and count game and spare chests separately', () => {
  let state = stocked().state;
  for (const chest of CHESTS) assert.equal(chest.odds.reduce<number>((a,b) => a+b,0), 100);
  for (let n = 0; n < 4; n++) {
    assert.equal(openChest(state, 'game', 2, () => 0).tier, 3);
    state = new WorkshopSystem(state).state;
  }
  assert.equal(openChest(state, 'spare', 2, () => 0).tier, 3);
  assert.equal(openChest(state, 'game', 2, () => 0).tier, 5);
  assert.equal(state.parts.length, 1);
  assert.equal(state.gameLicenses!.length, 5);
  assert.deepEqual(state.store!.misses, { game: 0, spare: 1 });
  state.store!.misses.game = 5;
  assert.throws(() => new WorkshopSystem(state));
});

test('chest, cash and diamond change commit together or roll back', () => {
  const w = stocked(), before = w.state;
  w.persist = () => false;
  assert.throws(() => w.purchaseChest('game', 0));
  assert.deepEqual(w.state, before);
  let cash = 0;
  w.persist = (draft, delta) => {
    cash = delta!;
    assert.equal(draft.parts.length, 1);
    return true;
  };
  const r = w.purchaseChest('spare', 1);
  assert.equal(r.cash, cash);
  assert.ok(cash >= 1000 && cash <= 3000 && r.gems >= 3 && r.gems <= 8);
  assert.equal(w.state.diamonds, 5000 - 75 + r.gems);
  assert.throws(() => new WorkshopSystem().purchaseChest('spare', 0), /diamonds/);
});

test('daily claims and replay limits persist', () => {
  const w = stocked();
  assert.equal(w.claimDaily(), 3);
  const restored = new WorkshopSystem(w.state);
  restored.persist = () => true;
  assert.throws(() => restored.claimDaily(), /claimed/);
  const state = restored.state;
  for (let i = 0; i < 5; i++) assert.equal(replayReward(state, 7), 1);
  assert.equal(replayReward(new WorkshopSystem(state).state, 7), 0);
  assert.equal(replayReward(state, 6), 0);
  assert.equal(replayReward(state, 8), 1);
});

test('selection coupons conserve inventory and reject wrong tiers', () => {
  const w = stocked();
  w.buyCoupon('game4');
  const title = STORE_GAMES.find(g => g.tier === 4)!;
  assert.throws(() => w.chooseItem('game4', STORE_GAMES[0].id));
  assert.equal(w.storeCount('game4'), 1);
  w.chooseItem('game4', title.id);
  assert.throws(() => w.chooseItem('game4', title.id));
  assert.equal(new WorkshopSystem(w.state).state.gameLicenses!.length, 1);
  w.buyCoupon('spare5');
  w.chooseItem('spare5', 'cpu_t5');
  assert.equal(w.state.parts[0].partId, 'cpu_t5');
  assert.equal(w.state.diamonds, 5000 - 180 - 250);
});

test('rental overlays one PC without creating a permanent part', () => {
  const w = stocked();
  w.stationExists = id => id === 'pc';
  w.buyCoupon('spareRent');
  assert.throws(() => w.rentPart('cpu_t5', 'missing'));
  w.rentPart('cpu_t5', 'pc');
  assert.equal(new WorkshopSystem(w.state).installedTiers('pc').cpu, 5);
  const state = w.state;
  state.store!.spare!.until = 1;
  assert.notEqual(new WorkshopSystem(state).installedTiers('pc').cpu, 5);
  assert.equal(state.parts.length, 0);
});

test('discounts use remaining cost and failed upgrades restore both fields and balance', () => {
  const w = stocked(), obj = { level: 2 };
  assert.equal(maxPrice(100, [{ level: 2, costs: [0,10,30] }]), 75);
  assert.equal(maxPrice(100, [{ level: 3, costs: [0,10,30] }]), 0);
  assert.throws(() => commitFields(obj, { level: 3 }, () => w.purchaseUpgrade(75, () => false)));
  assert.equal(obj.level, 2);
  assert.equal(w.state.diamonds, 5000);
});

test('campaign, rental and International entry consume separate coupons only on save', () => {
  const w = stocked(), n = new NeighborhoodSystem();
  n.getCash = () => 50000;
  n.getPlayerLevel = () => 5;
  n.officeAccess = { levels: Array(7).fill(1), day: () => 1, stations: () => [], copies: () => [], seated: () => true, arenaReachable: () => true };
  n.hasCoupon = key => w.storeCount(key) > 0;
  let saved = false, spent = 0;
  n.persist = (_, cash, _r, _s, _p, coupon) => {
    if (coupon) w.redeemStore([coupon], () => saved);
    spent -= cash;
    return saved;
  };
  w.buyCoupon('flyers');
  assert.throws(() => n.advertise(0,true));
  assert.equal(w.storeCount('flyers'), 1);
  saved = true;
  n.advertise(0,true);
  assert.equal(n.office.campaigns[0].cost, 0);
  assert.equal(w.storeCount('flyers'), 0);
  w.buyCoupon('hall');
  n.buildArena(false,true);
  assert.equal(spent, 0);
  assert.equal(w.storeCount('hall'), 0);
  assert.throws(() => n.upgradeArena(0));
  const plan = { rank: 4, prize: 10000 };
  assert.throws(() => n.host(plan));
  w.buyCoupon('international');
  n.host(plan);
  assert.equal(w.storeCount('international'), 0);
  assert.ok(spent > 10000);
  n.update(10000);
  n.update(10000);
  assert.equal(n.arena, undefined);
});
