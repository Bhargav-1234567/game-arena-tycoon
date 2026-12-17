import test from 'node:test';
import assert from 'node:assert/strict';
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
