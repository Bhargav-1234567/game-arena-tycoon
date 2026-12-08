import assert from 'node:assert/strict';
import test from 'node:test';
import { acMount, approachTemperature, coolingTarget } from '../../src/systems/GameZoneCooling.ts';

test('powered AC cools its local zone while an unpowered AC produces no cooling', () => {
  const near = { x: 0, z: 0 };
  const far = { x: 30, z: 30 };
  const ac = { ...near, tier: 2, condition: 100, powered: true };
  const uncooled = coolingTarget(29, 80, 6, 1, [], near);
  assert.ok(coolingTarget(29, 80, 6, 1, [ac], near) < uncooled);
  assert.equal(coolingTarget(29, 80, 6, 1, [ac], far), uncooled);
  assert.equal(coolingTarget(29, 80, 6, 1, [{ ...ac, powered: false }], near), uncooled);
});

test('wall mounts follow an expansion and temperature changes gradually', () => {
  const bounds = { minX: -9, maxX: 9, minZ: -10, maxZ: 10 };
  assert.equal(acMount({ ...bounds, maxX: 12 }, 8).x - acMount(bounds, 8).x, 3);
  assert.equal(approachTemperature(25, 35, 0, 28), 25);
  const next = approachTemperature(25, 35, 2, 28);
  assert.ok(next > 25 && next < 35);
});
