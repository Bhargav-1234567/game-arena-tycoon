import test from 'node:test';
import assert from 'node:assert/strict';
import { EXCHANGE_PACKS, exchangeCash, upgradeDiamonds } from '../../src/data/DiamondEconomy.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { newWorkshopState, WorkshopSystem, type WorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { renderArcadeStore } from '../../src/ui/ArcadeStore.ts';

test('upgrade pricing discounts the entire price before rounding up', () => {
  assert.deepEqual([1, 1000, 2200, 2400].map(upgradeDiamonds), [1, 9, 20, 22]);
  assert.throws(() => upgradeDiamonds(-1));
  assert.deepEqual(EXCHANGE_PACKS.map(exchangeCash), [1050, 10500, 52500, 210000]);
});

test('confirmed upgrade saves diamonds and reputation without spending cash or reusing the quote', () => {
  const workshop = new WorkshopSystem();
  const economy = new EconomySystem();
  economy.cash = 500;
  const reputation = economy.reputation;
  const before = workshop.state;
  const payment = workshop.upgradePayment(2400);
  assert.equal(payment(2200, () => true), false);
  let saved: WorkshopState | undefined;
  assert.equal(economy.purchaseUpgrade(2400, 1, draft => {
    saved = draft;
    return true;
  }, payment), true);
  assert.ok(saved);
  assert.equal(economy.reputation, reputation + 1);
  assert.equal(economy.cash, 500);
  assert.equal(economy.business.today.purchases, 0);
  assert.equal(payment(2400, () => true), false);
  assert.deepEqual(new WorkshopSystem(saved).state, { ...before, diamonds: before.diamonds - 22 });
});

test('insufficient diamonds and failed saves preserve balances, inventory and reputation', () => {
  const workshop = new WorkshopSystem();
  const economy = new EconomySystem();
  const before = workshop.state;
  const reputation = economy.reputation;
  const cash = economy.cash;
  assert.equal(economy.purchaseUpgrade(2400, 1, () => false, workshop.upgradePayment(2400)), false);
  assert.equal(economy.purchaseUpgrade(99999, 1, () => true, workshop.upgradePayment(99999)), false);
  assert.equal(economy.cash, cash);
  assert.equal(economy.reputation, reputation);
  assert.throws(() => workshop.exchangeDiamonds(10), /save/i);
  assert.throws(() => workshop.exchangeDiamonds(100), /diamonds/i);
  assert.throws(() => workshop.exchangeDiamonds(11), /invalid/i);
  assert.deepEqual(workshop.state, before);
});

test('currency exchange persists both balances and only grants after saving', () => {
  const workshop = new WorkshopSystem({ ...newWorkshopState(), diamonds: 2000 });
  const before = workshop.state;
  let cash = 0;
  let grants = 0;
  workshop.persist = (draft, change) => {
    assert.deepEqual(new WorkshopSystem(draft).state, { ...before, diamonds: 0 });
    cash += change!;
    return true;
  };
  workshop.onGrant = () => { grants++; };
  workshop.exchangeDiamonds(2000);
  assert.throws(() => workshop.exchangeDiamonds(2000));
  assert.equal(grants, 1);
  assert.equal(cash, 210000);
  const html = renderArcadeStore(workshop, 'gem', false, () => '', { level: 1, xp: 0, target: 100, popularity: 50 }, '');
  assert.match(html, /Currency/);
  assert.equal(html.match(/data-exchange=/g)?.length, 4);
  assert.match(html, /diamond-line[^>]*>Exchange<svg/);
});
