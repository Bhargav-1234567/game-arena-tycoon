import test from 'node:test';
import assert from 'node:assert/strict';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { Scene, Vector3 } from 'three';
import { BUILDABLE_ITEMS } from '../../src/data/assets.ts';
import { chillSlots, vrRefreshments } from '../../src/data/ChillLayout.ts';
import { ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { geometryFor, overlaps } from '../../src/systems/LayoutGeometry.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';

test('player can use both aisles beside the sectional without walking through the booth or sofa', () => {
  const stage = ZONED_ROOM_FOOTPRINTS.length - 1;
  const bounds = ZONED_ROOM_FOOTPRINTS[stage];
  const placement = new PlacementSystem(new Scene(), new GridSystem(48, 80), new EconomySystem());
  const collision = placement.collisionSystem;
  collision.setRoomBounds(bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ);
  collision.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
  const solids = chillSlots(stage).flatMap(([id, , , x, z, rotation, key]) =>
    geometryFor(BUILDABLE_ITEMS.find(item => item.id === id)!, x, z, rotation, key, 1, 1, id === 'sofa_lvl1' ? 4 : 5).solids);
  const blocked = collision.createNavigationQuery(.23, undefined, solids, true);
  const aisle = new Vector3(-2, 0, -2.3);
  assert.equal(blocked(aisle, new Vector3(-5.6, 0, -2.3)), false);
  assert.equal(blocked(new Vector3(-1.46, 0, -2.5), new Vector3(-1.46, 0, -4.5)), false);
  for (const [x, z] of [[-4, -1.5], [-6, -.9], [-3.8, -3.1], [-2.7, -2.75], [-2, -3.6]]) {
    const point = new Vector3(x, 0, z);
    assert.ok(blocked(point, point), 'solid furniture at ' + x + ', ' + z);
  }
});

test('Chill expansions retain slots and leave upgraded facilities accessible', () => {
  for (const [stage, bounds] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const slots = chillSlots(stage);
    for (const previous of chillSlots(stage - 1)) {
      assert.ok(slots.some(slot => slot[6] === previous[6]));
    }
    const grid = new GridSystem(48, 80);
    grid.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, 7);
    const placement = new PlacementSystem(new Scene(), grid, new EconomySystem());
    const collision = placement.collisionSystem;
    collision.setRoomBounds(bounds.minX + .2, bounds.maxX - .2, bounds.minZ + .2, 7.8);
    collision.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
    const entries = slots.map(([id, , , x, z, rotation], index) => {
      const item = BUILDABLE_ITEMS.find(item => item.id === id)!;
      return geometryFor(item, x, z, rotation, String(index), 1, 1, id === 'sofa_lvl1' ? 4 : 5);
    });
    for (const entry of entries) {
      const others = entries.filter(other => other !== entry).flatMap(other => other.solids);
      const obstacles = [...others, ...collision.fixedObstacles];
      assert.ok(entry.solids.every(box => !obstacles.some(other => overlaps(box, other))));
      if (entry.access.length) {
        assert.ok(entry.access.some(point => placement.routeTo(point, entries).length),
          [stage, entry.item.id, entry.id].join(' '));
      }
    }
  }
});

test('owned machines track moving walls and retain their level, stock and identity', () => {
  const grid = new GridSystem(48, 80);
  grid.setZoneUnlocked(-12, 15, -36, 7);
  const placement = new PlacementSystem(new Scene(), grid, new EconomySystem());
  for (const [stage, bounds] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const machines = chillSlots(stage).filter(([id]) => /^(vending|arcade)/.test(id));
    for (const [id, , , x, z, turn, key] of machines) {
      if (placement.facilities.has(key)) continue;
      const machine = new FacilityEntity(key, id.startsWith('arcade') ? 'arcade' : 'vending',
        x, z, turn, 5, id.includes('food') ? 'food' : 'drink');
      machine.salesSinceRefill = 3;
      placement.facilities.set(key, machine);
    }
    placement.alignChillFurniture(stage);
    for (const [, , , x, z, turn, key] of machines) {
      const machine = placement.facilities.get(key)!;
      assert.deepEqual([machine.gridX, machine.gridZ, machine.rotationIndex], [x, z, turn]);
      assert.equal(machine.salesSinceRefill, 3);
      assert.equal(machine.currentTier.level, 5);
      const rear = stage < 7 ? bounds.minZ : -6;
      const distance = turn ? machine.group.position.x - bounds.minX : machine.group.position.z - rear;
      assert.ok(Math.abs(distance - machine.layout.halfDepth - .13) < .001);
    }
  }
});

test('both custom seats build and upgrade without external assets', async () => {
  for (const x of [-10, -7]) {
    const seat = new FacilityEntity('seat', 'sofa', x, -2, 0);
    await seat.build();
    for (const tier of seat.getTiers()) {
      if (tier.level > 1) await seat.upgrade(tier);
      assert.ok(seat.group.getObjectByName(seat.chillSeat! + tier.level));
    }
  }
});

test('Chill has three vending pairs and four cabinets, with separate VR purchases', () => {
  const slots = chillSlots(ZONED_ROOM_FOOTPRINTS.length - 1);
  const count = (item: string) => slots.filter(([id]) => id === item).length;
  assert.equal(count('vending_lvl1'), 3);
  assert.equal(count('vending_food_lvl1'), 3);
  assert.equal(count('arcade_lvl1'), 4);
  assert.equal(new Set(slots.map(slot => slot[6])).size, slots.length);
  assert.deepEqual(vrRefreshments(12).map(slot => slot[0]), ['vending_food_lvl1', 'vending_lvl1']);
});

test('carpets render before transparent purchase surfaces and VR carpet follows room unlock', () => {
  for (const [stage, bounds] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const lobby = new ZonedLobby(true, true, bounds);
    const chill = lobby.group.getObjectByName('Chill area carpet');
    const vr = lobby.group.getObjectByName('VR carpet');
    assert.ok(chill && chill.renderOrder < 0);
    assert.equal(!!vr, stage >= 7);
    if (vr) assert.ok(vr.renderOrder < 0);
    lobby.dispose();
  }
});

test('VR vending follows the west aisle without changing payment IDs or stock', () => {
  const grid = new GridSystem(48, 80);
  grid.setZoneUnlocked(-12, 15, -36, 7);
  const placement = new PlacementSystem(new Scene(), grid, new EconomySystem());
  for (const [id, , , x, z, turn, key] of vrRefreshments(7)) {
    const machine = new FacilityEntity(key, 'vending', x, z, turn, 3, id.includes('food') ? 'food' : 'drink');
    machine.salesSinceRefill = 2;
    placement.facilities.set(key, machine);
  }
  placement.alignChillFurniture(8);
  for (const [, , , x, z, turn, key] of vrRefreshments(12)) {
    const machine = placement.facilities.get(key)!;
    assert.equal(x, -12);
    assert.equal(turn, 1);
    assert.deepEqual([machine.gridX, machine.gridZ, machine.rotationIndex], [x, z, turn]);
    assert.equal(machine.salesSinceRefill, 2);
  }
});
