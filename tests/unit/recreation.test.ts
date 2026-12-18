import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Mesh, Scene } from 'three';
import { availableRecreation, recreationSlots } from '../../src/data/Recreation.ts';
import { BUILDABLE_ITEMS } from '../../src/data/assets.ts';
import { ZONED_ROOM_FOOTPRINTS, loungeRooms } from '../../src/data/world-layout.ts';
import { walkwayLayout } from '../../src/systems/LoungeWalkways.ts';
import { vrRefreshments } from '../../src/data/ChillLayout.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { facilityDemand } from '../../src/systems/GameZonePower.ts';

test('all fixed equipment fits with max PC rows and six VR rigs, including both player approaches', async () => {
  const grid = new GridSystem(48, 80);
  const p = new PlacementSystem(new Scene(), grid, new EconomySystem());
  const bounds = { ...ZONED_ROOM_FOOTPRINTS[12], maxX: 21 };
  grid.setZoneUnlocked(-12, 20, -36, 7);
  p.collisionSystem.setRoomBounds(-11.8, 20.8, -35.8, 7.8);
  p.collisionSystem.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
  const pc = BUILDABLE_ITEMS.find(i => i.id === 'station_bundle')!;
  for (let i = 0; i < 60; i++) {
    const s = p.findStationSlot(pc, true);
    if (!s) break;
    const id = 'pc_' + i;
    p.stations.set(id, new GamingStation(id, s.x, s.z, 0));
  }
  assert.equal(p.stations.size, 30);
  for (let i = 0; i < 6; i++) await p.addVRSystem(() => true, true);
  for (const s of recreationSlots.values()) {
    try {
      await p.installFacility(s.item, s.x, s.z, 0, () => true);
    } catch (err) { throw new Error(s.id + ' ' + err); }
  }
  assert.equal(p.facilities.size, 23);
  for (const g of p.getPlacedGeometries()) {
    for (const a of g.access) assert.ok(p.routeTo(a).length, g.id);
  }
  for (const gate of loungeRooms(bounds).portals) assert.ok(p.routeTo(gate).length, gate.label);
});

test('all 35 variants fit reservations with stable anchors and distinct geometry', async () => {
  const kinds = new Set();
  for (const s of recreationSlots.values()) {
    if (kinds.has(s.kind)) continue;
    kinds.add(s.kind);
    const f = new FacilityEntity(s.id, 'arcade', s.x, s.z);
    await f.build();
    const counts = new Set();
    for (const tier of f.getTiers()) {
      if (tier.level > 1) await f.upgrade(tier);
      if (s.kind === 'pool') assert.equal(facilityDemand(f).peak === 0, tier.level < 3);
      let count = 0;
      f.group.traverse(o => { if (o instanceof Mesh) count += o.geometry.attributes.position.count; });
      counts.add(count);
      for (const t of [0, .5, 1, 1.5]) {
        f.animateGame(t);
        const b = new Box3().setFromObject(f.group, true);
        assert.ok(Math.max(b.max.x, -b.min.x) <= s.item.width / 2 + .001, s.id);
        assert.ok(Math.max(b.max.z, -b.min.z) <= s.item.height / 2 + .001, s.id + ' ' + b.max.z);
      }
    }
    assert.equal(counts.size, 5, s.kind);
    const guests = [new Customer('one')];
    if (s.paired) guests.push(new Customer('two'));
    const payments: number[] = [];
    for (const guest of guests) {
      guest.onFacilityPayment = amount => payments.push(amount);
      assert.ok(guest.visitFacility(f));
    }
    for (let i = 0; i < 330; i++) for (const guest of guests) guest.update(.1);
    assert.equal(payments.length, guests.length, s.kind);
    assert.equal(f.reservedBy, undefined);
    assert.equal(f.playsSinceService, 1);
  }
  assert.equal(kinds.size, 7);
});

test('a lone table guest times out without being billed', () => {
  const table = new FacilityEntity('arcade_pool_1', 'arcade', 5, -16);
  const guest = new Customer('alone');
  guest.onFacilityPayment = () => assert.fail('no solo charge');
  assert.ok(guest.visitFacility(table));
  for (let i = 0; i < 400; i++) guest.update(.1);
  assert.equal(table.reservedBy, undefined);
  assert.equal(table.playsSinceService, 0);
});

test('failed recreation installations and upgrades preserve money and ownership', async () => {
  const e = new EconomySystem(), grid = new GridSystem(48, 80);
  const p = new PlacementSystem(new Scene(), grid, e);
  grid.setZoneUnlocked(-12, 20, -36, 7);
  p.collisionSystem.setRoomBounds(-11.8, 20.8, -35.8, 7.8);
  const slot = recreationSlots.get('arcade_pool_1')!;
  e.cash = 5000;
  assert.equal(e.deposit(slot.id, slot.item.price, 900, () => true), slot.item.price);
  await assert.rejects(p.installFacility(slot.item, slot.x, slot.z, 0, () => false), /save/);
  assert.equal(p.facilities.size, 0);
  assert.equal(e.deposits[slot.id], slot.item.price);
  await p.installFacility(slot.item, slot.x, slot.z, 0, () => true);
  const table = p.facilities.get(slot.id)!;
  const cash = e.cash, rep = e.reputation, next = table.getTiers()[1];
  await assert.rejects(table.upgradeRecreation(next, e, () => false), /save/);
  assert.equal(e.cash, cash);
  assert.equal(e.reputation, rep);
  assert.equal(table.currentTier.level, 1);
  await table.upgradeRecreation(next, e, () => table.currentTier.level === 2);
  assert.equal(e.cash, cash - next.price);
  assert.equal(table.currentTier.level, 2);
  await assert.rejects(p.installFacility(slot.item, slot.x, slot.z, 0, () => true), /slot/);
});

test('unlock stages leave cross-aisles clear with VR vending and recreation installed first', async () => {
  for (const stage of [7, 8, 9, 10, 11, 12]) {
    const bounds = { ...ZONED_ROOM_FOOTPRINTS[stage], maxX: 19 };
    const grid = new GridSystem(48, 80);
    const layout = new PlacementSystem(new Scene(), grid, new EconomySystem());
    grid.setZoneUnlocked(bounds.minX, 18, bounds.minZ, 7);
    layout.collisionSystem.setRoomBounds(bounds.minX + .2, 18.8, bounds.minZ + .2, 7.8);
    layout.collisionSystem.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
    const paths = walkwayLayout(bounds, loungeRooms(bounds).portals);
    for (const s of recreationSlots.values()) {
      if (s.stage > stage) continue;
      await layout.installFacility(s.item, s.x, s.z, 0, () => true);
    }
    for (const g of layout.getPlacedGeometries()) for (const solid of g.solids) {
      assert.ok(paths.every(p => solid.maxX <= p.minX || solid.minX >= p.maxX ||
        solid.maxZ <= p.minZ || solid.minZ >= p.maxZ), g.id);
    }
    for (const [id, , , x, z, rotation] of vrRefreshments(stage)) {
      await layout.installFacility(BUILDABLE_ITEMS.find(item => item.id === id)!, x, z, rotation, () => true);
    }
    for (let i = 0; i < 6; i++) await layout.addVRSystem(() => true, true);
    assert.ok(layout.collisionSystem.isPointBlocked(-5, -16, .29));
    for (let x = -9; x <= 3; x++) {
      assert.ok(layout.routeTo({ x, z: -17 }).length, 'Arcade aisle at stage ' + stage + ', x=' + x);
    }
    for (const g of layout.getPlacedGeometries()) {
      for (const a of g.access) assert.ok(layout.routeTo(a).length, g.id);
    }
  }
});

test('pads progress one machine at a time with stage and VR unlocks', () => {
  const owned = new Map();
  assert.equal(availableRecreation(6, true, owned).length, 0);
  assert.equal(availableRecreation(7, false, owned).length, 0);
  assert.equal(availableRecreation(7, true, owned).length, 4);
  assert.equal(availableRecreation(9, false, owned).length, 3);
  for (let round = 1; round <= 6; round++) {
    const next = availableRecreation(12, true, owned);
    assert.equal(next.length, round === 1 ? 7 : round === 2 ? 6 : 1);
    for (const slot of next) {
      assert.equal(slot.id, 'arcade_' + slot.kind + '_' + round);
      owned.set(slot.id, true);
    }
  }
  assert.equal(owned.size, 17);
  assert.equal(availableRecreation(12, true, owned).length, 0);
});
