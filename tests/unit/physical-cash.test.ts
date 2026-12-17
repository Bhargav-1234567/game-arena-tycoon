import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh, Scene, Vector3 } from 'three';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { entranceReachability, findNavigationPath } from '../../src/systems/Navigation.ts';

test('shared placement search preserves blocked and reachable routes across queries', () => {
  const bounds = { minX: -5, maxX: 5, minZ: -6, maxZ: 8 };
  const blocked = (a: Vector3, b: Vector3) => Math.min(a.x, b.x) <= 1 && Math.max(a.x, b.x) >= 1;
  const reachable = entranceReachability(bounds, blocked);
  for (const target of [new Vector3(0, 0, 6), new Vector3(-4, 0, -5), new Vector3(3, 0, 2), new Vector3(-2, 0, 1)]) {
    assert.equal(reachable(target), findNavigationPath(new Vector3(0, 0, 7), target, bounds, blocked).length > 0);
  }
});

test('cash stacks share one floor mesh and reuse positions until layout changes', () => {
  const scene = new Scene();
  const economy = new EconomySystem();
  const cash = new PhysicalCash(scene, economy);
  const player = new Group();
  scene.add(player);
  economy.piles = { desk: 100, station: 20 };
  let calls = 0;
  const tick = (enabled = false) => cash.update(.016, player, enabled, false, id => {
    calls++;
    return new Vector3(id === 'desk' ? 2 : 4, 0, 0);
  }, () => true, message => assert.fail(message));
  tick();
  const stacks = scene.children.filter(o => o instanceof InstancedMesh);
  assert.equal(stacks.length, 1);
  assert.equal(stacks[0].count, 4);
  tick();
  assert.equal(calls, 2);
  cash.setPads([]);
  player.position.x = 2;
  const balance = economy.cash;
  tick(true);
  assert.equal(calls, 4);
  assert.equal(economy.cash, balance + 100);
  assert.equal(stacks[0].count, 1);
});
