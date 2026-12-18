import assert from 'node:assert/strict';
import test from 'node:test';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { Box3, Mesh, Scene, Vector3 } from 'three';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { VR_ADDITIONAL_SYSTEM_PRICE, VR_EQUIPMENT, VR_MAX_SYSTEMS, vrBaySlot } from '../../src/data/VRRoom.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { loungeRooms, ZONED_ROOM_FOOTPRINTS, ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';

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
  const tread = room.group.getObjectByName('VR motion indicator')!;
  const start = tread.rotation.y;
  for (let frame = 0; frame < 50; frame++) guest.update(.1);
  assert.notEqual(tread.rotation.y, start);
  assert.equal(room.inUse, true);
  for (let frame = 0; frame < 145; frame++) guest.update(.1);
  assert.equal(revenue, 80);
  assert.equal(room.reservedBy, undefined);
});

test('the VR Wing grows through six automatic bays with every rig reachable from the lounge', async () => {
  const scene = new Scene(), grid = new GridSystem(32, 72), economy = new EconomySystem();
  economy.cash = 30_000;
  const placement = new PlacementSystem(scene, grid, economy);
  const { minX, maxX, minZ, maxZ } = ROOM_FOOTPRINTS[7];
  grid.setZoneUnlocked(minX, maxX - 1, minZ, maxZ - 1);
  placement.collisionSystem.setRoomBounds(minX + .2, maxX - .2, minZ + .2, maxZ - .2);
  placement.collisionSystem.fixedObstacles = new ZonedLobby(false, true, ROOM_FOOTPRINTS[7]).obstacles;
  const cash = economy.cash;
  await assert.rejects(() => placement.addVRSystem(() => false), /Could not save/);
  assert.equal(placement.vrSystemCount, 0);
  assert.equal(economy.cash, cash);
  for (let i = 0; i < VR_MAX_SYSTEMS; i++) {
    const rig = await placement.addVRSystem(() => true);
    assert.deepEqual({ gridX: rig.gridX, gridZ: rig.gridZ }, vrBaySlot(i));
    assert.equal(placement.vrSystemCount, i + 1);
    for (const system of placement.facilities.values()) assert.ok(placement.routeTo(system.getApproachPosition()).length);
  }
  assert.equal(economy.cash, cash - VR_MAX_SYSTEMS * VR_ADDITIONAL_SYSTEM_PRICE);
  await assert.rejects(() => placement.addVRSystem(() => true), /six systems/);
});

test('each VR component has five distinguishable geometry or material designs', async () => {
  const names = ['Docked headset', 'Tracking sensor', 'Haptic controller', 'Charging dock',
    'Sanitizing station', 'Spectator display', 'Safety partition'];
  for (const [index, name] of names.entries()) {
    const variants = new Set<string>();
    for (let level = 1; level <= 5; level++) {
      const booth = new FacilityEntity('appearance', 'vr', 0, 0);
      booth.vrEquipment = VR_EQUIPMENT.map((_, component) => component === index ? level : 1);
      await booth.build();
      const part = booth.group.getObjectByName(name)!;
      const dimensions = new Box3().setFromObject(part).getSize(new Vector3());
      const colors: number[] = [];
      part.traverse((node) => {
        if (node instanceof Mesh && 'color' in node.material) colors.push(node.material.color.getHex());
      });
      variants.add(JSON.stringify({ dimensions, colors }));
      booth.disposeVRModel();
    }
    assert.equal(variants.size, 5, name);
  }
});

test('expanded glass rooms connect to the perimeter and remain accessible before purchases', () => {
  for (const [stage, bounds] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const { panels, portals } = loungeRooms(bounds);
    assert.equal(panels[0].start, stage < 7 ? bounds.minZ : -6);
    assert.equal(portals.some(door => door.label === 'VR WING'), stage >= 7);
    assert.equal(portals.some(door => door.label === 'TOURNAMENT'), stage >= 11);
    const placement = new PlacementSystem(new Scene(), new GridSystem(32, 72), new EconomySystem());
    placement.gridSystem.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, bounds.maxZ - 1);
    const collision = placement.collisionSystem;
    collision.setRoomBounds(bounds.minX + .2, bounds.maxX - .2, bounds.minZ + .2, bounds.maxZ - .2);
    collision.fixedObstacles = new ZonedLobby(false, true, bounds).obstacles;
    for (const door of portals) {
      const inside = door.axis === 'x' ? { x: door.x - 1, z: door.z } : { x: door.x, z: door.z - 1 };
      assert.ok(placement.routeTo(inside).length, door.label + ' at stage ' + stage);
    }
  }
});

test('saved corner wing moves all six rigs together without losing upgrades or blocking the new door', async () => {
  const grid = new GridSystem(32, 72);
  const placement = new PlacementSystem(new Scene(), grid, new EconomySystem());
  const bounds = ZONED_ROOM_FOOTPRINTS[12];
  grid.setZoneUnlocked(-12, 15, -36, 7);
  placement.collisionSystem.setRoomBounds(-11.8, 15.8, -35.8, 7.8);
  const facilities = Array.from({ length: VR_MAX_SYSTEMS }, (_, i) => ({
    id: 'vr_' + i, itemId: 'vr', vrWing: true, ...vrBaySlot(i, 'corner'), rotationIndex: 0, level: 2
  }));
  await placement.restore({ stations: [], receptions: [], facilities } as unknown as Parameters<PlacementSystem['restore']>[0]);
  placement.collisionSystem.fixedObstacles = new ZonedLobby(false, true, bounds).obstacles;
  assert.equal(placement.usesLegacyVR, false);
  assert.equal(placement.collisionSystem.vrWalls.length, 0);
  for (const [index, entry] of facilities.entries()) {
    const rig = placement.facilities.get(entry.id)!;
    assert.equal(rig.currentTier.level, 2);
    assert.deepEqual({ gridX: rig.gridX, gridZ: rig.gridZ }, vrBaySlot(index));
    assert.ok(placement.routeTo(rig.getApproachPosition()).length);
  }
});
