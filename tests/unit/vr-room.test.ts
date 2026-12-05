import assert from 'node:assert/strict';
import test from 'node:test';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';

test('VR upgrades change the booth and completed sessions post one VR payment', async () => {
  const room = new FacilityEntity('test-vr', 'vr', 0, 0);
  await room.build();
  const starter = room.group.children[0];
  assert.equal(room.upgradeVRComponent(0, () => false), false);
  assert.equal(room.payment, 80);
  assert.equal(room.upgradeVRComponent(0, price => price === 320), true);
  assert.notEqual(room.group.children.find(child => child.type === 'Group'), starter);
  assert.equal(room.reserve('guest'), true);
  room.inUse = true;
  for (const tier of room.getTiers().slice(1)) await room.upgrade(tier);
  assert.equal(room.currentTier.level, 5);
  assert.equal(room.payment, 280);
  assert.equal(room.reservedBy, 'guest');
  assert.equal(room.inUse, true);
  assert.equal(room.upgradeVRComponent(0, () => true), true);
  const economy = new EconomySystem();
  economy.revenue(room.completeUse('guest'), 'vr', 90);
  assert.equal(room.completeUse('guest'), 0);
  assert.equal(economy.business.today.vr, 290);
  assert.equal(EconomySystem.revenueTotal(economy.business.today), 290);
  assert.equal(economy.business.today.supplies, 0);
  room.release('guest');
  assert.equal(room.reserve('next'), false);
});



test('a VR visitor moves the belt, finishes the session and releases the booth', async () => {
  const room = new FacilityEntity('test-treadmill', 'vr', 0, 0);
  await room.build();
  const guest = new Customer('treadmill-guest');
  assert.ok(guest.visitFacility(room));
  let revenue = 0;
  guest.onFacilityPayment = amount => { revenue += amount; };
  const tread = room.group.getObjectByName('VR belt tread')!;
  const start = tread.position.z;
  for (let frame = 0; frame < 50; frame++) guest.update(.1);
  assert.notEqual(tread.position.z, start);
  assert.equal(room.inUse, true);
  for (let frame = 0; frame < 145; frame++) guest.update(.1);
  assert.equal(revenue, 80);
  assert.equal(room.reservedBy, undefined);
});
