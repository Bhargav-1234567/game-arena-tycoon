import assert from 'node:assert/strict';
import test from 'node:test';
import { WorkshopSystem, newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { chestOdds } from '../../src/data/PremiumStore.ts';

test('mixed spend reservation, rollback, crash, reload and duplicate delivery', () => {
  const game = new WorkshopSystem({ ...newWorkshopState(), diamonds: 10 }, 'browser');
  game.persist = () => true;
  const order = { actionId: crypto.randomUUID(), item: { kind: 'coupon', id: 'vip' }, earned: 10, revision: 0 } as const;
  game.reserveOrder(order);
  assert.equal(game.state.diamonds, 0);
  game.cancelOrder(order.actionId);
  assert.equal(game.state.diamonds, 10);
  game.reserveOrder(order);
  const restored = new WorkshopSystem(game.state, 'browser');
  const result = { ...order, credit: 0, debit: 5 };
  restored.persist = () => false;
  assert.throws(() => restored.applyPaidGrant(result, 1), /save/);
  assert.deepEqual(restored.store.pendingOrder, order);
  restored.persist = () => true;
  restored.applyPaidGrant(result, 1);
  restored.applyPaidGrant(result, 1);
  assert.equal(restored.store.pendingOrder, undefined);
  assert.equal(restored.storeCount('vip'), 1);
  assert.equal(restored.state.diamonds, 0);
});

test('chest disclosures show guarantee and normal bundle distribution', () => {
  assert.match(chestOdds(2, 4), /100%/);
  assert.match(chestOdds(1), /0% \/ 20% \/ 45% \/ 30% \/ 5%/);
});

test('purchased upgrade shortfall survives a failed save and replay without consuming earned balance', () => {
  const game = new WorkshopSystem({ ...newWorkshopState(), diamonds: 8 }, 'browser');
  const grant = { item: { kind: 'upgrade', quantity: 7 }, actionId: crypto.randomUUID(), credit: 0, earned: 0, debit: 7 } as const;
  game.persist = () => false;
  assert.throws(() => game.applyPaidGrant(grant, 1), /save/);
  assert.equal(game.store.upgradeCredit ?? 0, 0);
  game.persist = () => true;
  game.applyPaidGrant(grant, 1);
  const reload = new WorkshopSystem(game.state, 'browser');
  reload.applyPaidGrant(grant, 1);
  assert.equal(reload.store.upgradeCredit, 7);
  assert.equal(reload.state.diamonds, 8);
});
