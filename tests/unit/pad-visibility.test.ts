import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { annexRooms, utilityPadPosition, UtilitySuite } from '../../src/systems/UtilitySuite.ts';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { revealFloorPads } from '../../src/systems/PadVisibility.ts';

const bounds = { minX: -6, maxX: 6, minZ: -6, maxZ: 6 };
const camera = { x: 1, z: 1 };
const wall = { id: 'wall', type: 'wall' as const, minX: -5, maxX: 5, minZ: 1, maxZ: 1.1 };
const pad = (x: number, z: number) => ({ x, z, id: 'AC', size: 1, icon: '', label: 'AC', price: 500, complete() {} });

test('hidden pad moves to reachable floor without crossing walls or covering another pad', () => {
  const hidden = pad(0, 0);
  const other = pad(0, -2);
  const complete = hidden.complete;
  revealFloorPads([hidden, other], [wall], bounds, undefined, camera, point => point.x >= 0);
  assert.ok(hidden.z < -1.18 && hidden.x >= 0);
  assert.ok(Math.max(Math.abs(hidden.x), Math.abs(hidden.z + 2)) >= 1);
  assert.equal(hidden.complete, complete);
  assert.deepEqual([other.x, other.z], [0, -2]);
});

test('pad stays on its original tile when all nearby alternatives are unreachable', () => {
  const original = pad(0, 0);
  revealFloorPads([original], [wall], bounds, undefined, camera, () => false);
  assert.deepEqual([original.x, original.z], [0, 0]);
});

test('utility pads remain in the entrance aisle across every equipment depth and lounge width', () => {
  const power = new UtilitySuite(), server = new UtilitySuite('server');
  for (const maxX of [13, 15, 19, 21]) {
    const lounge = { ...bounds, maxX, maxZ: 8 };
    const kinds = ['generator', 'waterTank', 'network', 'server'] as const;
    const positions = kinds.map(kind => utilityPadPosition(lounge, kind));
    assert.equal(new Set(positions.map(p => p.z)).size, 4);
    for (let count = 1; count <= 5; count++) {
      const rooms = annexRooms(lounge, count);
      power.move(rooms.power, count, count, true);
      server.move(rooms.server, count, count, true);
      const obstacles = [...power.obstacles, ...server.obstacles];
      const pads = positions.map(({ x, z }) => ({ ...pad(x, z), fixedUtility: true }));
      const annex = { ...rooms.power, minX: maxX, minZ: rooms.server.minZ };
      revealFloorPads(pads, obstacles, lounge, annex, camera, () => true);
      assert.deepEqual(pads.map(({ x, z }) => ({ x, z })), positions);
      for (const { x, z } of pads) {
        assert.ok(x > maxX + .5 && x < rooms.power.minX);
        assert.ok(!obstacles.some(b => x + .5 > b.minX && x - .5 < b.maxX && z + .5 > b.minZ && z - .5 < b.maxZ));
      }
    }
  }
});

test('the visibility pass leaves a fixed utility pad alone even when obscured', () => {
  const fixed = { ...pad(0, 0), fixedUtility: true };
  revealFloorPads([fixed], [wall], bounds, undefined, camera, () => true);
  assert.deepEqual([fixed.x, fixed.z], [0, 0]);
});

test('remaining on a fixed pad cannot automatically purchase another machine', async () => {
  const economy = new EconomySystem(), player = new Group();
  const cash = new PhysicalCash(new Scene(), economy);
  let purchases = 0;
  const fixed = { ...pad(0, 0), fixedUtility: true, id: 'generator_1', complete: () => { purchases++; } };
  // Seed fully paid pads without constructing browser canvas textures.
  Object.assign(cash, { pads: [fixed] });
  economy.deposits[fixed.id] = fixed.price;
  const tick = () => cash.update(.7, player, true, false, () => new Vector3(), () => true, assert.fail);
  tick(); tick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(purchases, 1);
  fixed.id = 'generator_2';
  economy.deposits[fixed.id] = fixed.price;
  tick(); tick(); tick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(purchases, 1);
  player.position.x = 1;
  tick();
  player.position.x = 0;
  tick(); tick();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(purchases, 2);
});
