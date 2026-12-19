import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { findNavigationPath } from '../../src/systems/Navigation.ts';
import { CollisionSystem } from '../../src/systems/CollisionSystem.ts';
import type { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';

test('walking radius preserves route snapshots and collider edits invalidate them', () => {
  const collision = new CollisionSystem({ getPlacedGeometries: () => [] } as unknown as PlacementSystem);
  const navigation = collision.createNavigationQuery(.32);
  collision.createNavigationQuery(.28);
  assert.equal(collision.createNavigationQuery(.32), navigation);
  collision.fixedObstacles.push({ id: 'wall', type: 'wall', minX: 1, maxX: 2, minZ: 1, maxZ: 2 });
  const changed = collision.createNavigationQuery(.32);
  assert.notEqual(changed, navigation);
  assert.equal(changed(new Vector3(1.5, 0, 1.5), new Vector3(1.5, 0, 1.5)), true);
  collision.fixedObstacles[0].minX = 3;
  collision.fixedObstacles[0].maxX = 4;
  assert.notEqual(collision.createNavigationQuery(.32), changed);
  const grid = new GridSystem();
  const wrapped = grid.unlockedQuery(changed);
  assert.equal(grid.unlockedQuery(changed), wrapped);
  grid.setZoneUnlocked(-2, 5, -2, 7);
  assert.notEqual(grid.unlockedQuery(changed), wrapped);
});

test('overflow guests reuse exhausted components and still route to reachable destinations', () => {
  const bounds = { minX: 0, maxX: 20, minZ: 0, maxZ: 20 };
  let checks = 0;
  const blocked = (a: Vector3, b: Vector3) => {
    checks++;
    return Math.min(a.x, b.x) < 10 && Math.max(a.x, b.x) >= 10;
  };
  const start = new Vector3(2, 0, 2);
  assert.deepEqual(findNavigationPath(start, new Vector3(15, 0, 2), bounds, blocked), []);
  const first = checks;
  checks = 0;
  for (let i = 0; i < 100; i++) {
    assert.deepEqual(findNavigationPath(new Vector3(2 + (i % 8) / 2, 0, 2),
      new Vector3(15, 0, 3 + i % 15), bounds, blocked), []);
  }
  assert.ok(checks < first, '100 guests must cost less than one exhausted search');
  const route = findNavigationPath(start, new Vector3(8, 0, 2), bounds, blocked);
  assert.ok(route.length);
  // A new collision snapshot opens the passage and must not reuse the failed proof.
  const open = () => false;
  assert.ok(findNavigationPath(start, new Vector3(15, 0, 2), bounds, open).length);
});
