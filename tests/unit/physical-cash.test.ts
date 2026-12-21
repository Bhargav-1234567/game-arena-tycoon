import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, InstancedMesh, Scene, Vector3 } from 'three';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { entranceReachability, findNavigationPath } from '../../src/systems/Navigation.ts';
import { SoundManager } from '../../src/services/SoundManager.ts';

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
  assert.equal(economy.cash, balance + 34);
  assert.equal(economy.piles.desk, 66);
  assert.equal(stacks[0].count, 3);
  cash.update(.25, player, true, false, () => assert.fail('Cached position expected'), () => true, assert.fail);
  assert.equal(economy.cash, balance + 67);
  assert.equal(economy.piles.desk, 33);
  assert.equal(stacks[0].count, 2);
  cash.update(.25, player, true, false, () => assert.fail('Cached position expected'), () => true, assert.fail);
  assert.equal(economy.cash, balance + 100);
  assert.equal(stacks[0].count, 1);
});

test('partial collection saves only transferred cash and rolls back failed or throwing saves', () => {
  const economy = new EconomySystem();
  economy.cash = -10;
  economy.piles = { counter: 100 };
  assert.equal(economy.collect('counter', () => false, 34), 0);
  assert.equal(economy.cash, -10);
  assert.equal(economy.piles.counter, 100);
  assert.equal(economy.collect('counter', () => { throw new Error('Storage unavailable'); }, 34), 0);
  assert.equal(economy.cash, -10);
  assert.equal(economy.piles.counter, 100);
  let saved = { cash: 0, piles: {} as Record<string, number> };
  assert.equal(economy.collect('counter', () => {
    saved = { cash: economy.cash, piles: { ...economy.piles } }; return true;
  }, 34), 34);
  assert.deepEqual(saved, { cash: 24, piles: { counter: 66 } });
  const reloaded = new EconomySystem();
  reloaded.cash = saved.cash;
  reloaded.piles = saved.piles;
  assert.equal(reloaded.collect('counter', () => true, 33), 33);
  assert.equal(reloaded.collect('counter', () => true, 33), 33);
  assert.equal(reloaded.collect('counter', () => true, 33), 0);
  assert.equal(reloaded.cash, 90);
});

test('pickup emits one flight and sound per disappearing stack, stops out of range and keeps failed stacks', (t) => {
  const scene = new Scene(), player = new Group(), economy = new EconomySystem();
  scene.add(player);
  const cash = new PhysicalCash(scene, economy);
  economy.piles = { 'vip-counter': 100 };
  let sounds = 0, failures = 0;
  t.mock.method(SoundManager.getInstance(), 'playCash', () => { sounds++; });
  const point = () => new Vector3(0, 0, 0);
  const tick = (dt: number, save = () => true) => cash.update(dt, player, true, false, point, save, () => { failures++; });
  cash.update(0, player, false, false, point, () => true, assert.fail);
  const piles = scene.children.find(child => child instanceof InstancedMesh) as InstancedMesh;
  const initialStacks = piles.count;
  assert.equal(initialStacks, 5);
  const before = economy.cash;
  tick(.25, () => false);
  assert.equal(sounds, 0); assert.equal(failures, 1); assert.equal(piles.count, initialStacks);
  assert.equal(economy.cash, before);
  tick(.25);
  assert.equal(piles.count, initialStacks - 1);
  assert.equal(sounds, 1);
  assert.equal(economy.piles['vip-counter'], 80);
  assert.equal(scene.children.filter(child => !(child instanceof InstancedMesh) && child.type === 'Mesh' && child.visible).length, 1);
  player.position.x = 5;
  tick(1);
  assert.equal(economy.piles['vip-counter'], 80); assert.equal(sounds, 1);
  player.position.x = 0;
  for (let stack = 1; stack < initialStacks; stack++) {
    tick(.25);
    assert.equal(piles.count, initialStacks - stack - 1);
    assert.equal(sounds, stack + 1);
  }
  assert.equal(economy.piles['vip-counter'], undefined);
  assert.equal(economy.cash, before + 100);
});

test('purchase deposits play once per transferred stack, including the final remainder, but not on failed saves', async (t) => {
  const scene = new Scene(), player = new Group(), economy = new EconomySystem();
  scene.add(player);
  economy.cash = 101;
  const cash = new PhysicalCash(scene, economy);
  let sounds = 0, reports = 0, completed = 0;
  t.mock.method(SoundManager.getInstance(), 'playEvent', event => { if (event === 'cashSpend') sounds++; });
  t.mock.method(SoundManager.getInstance(), 'playPlacement', () => {});
  // Stub only pad artwork to keep this transfer/save test independent of a browser canvas.
  (cash as any).pads = [{ id: 'purchase', price: 101, x: 0, z: 0, size: 1, complete: () => { completed++; } }];
  (cash as any).surfaces.set('purchase', { draw() {} });
  const tick = (dt: number, save = () => true) => cash.update(dt, player, true, false,
    () => new Vector3(), save, () => { reports++; });
  tick(.6); tick(.6);
  assert.equal(economy.deposits.purchase, 6);
  assert.equal(sounds, 1);
  tick(.2, () => false);
  assert.equal(reports, 1);
  assert.equal(economy.deposits.purchase, 6);
  assert.equal(economy.cash, 95);
  assert.equal(sounds, 1);
  tick(3);
  while (economy.cash > 0) tick(.2);
  for (let flush = 0; flush < 6; flush++) await Promise.resolve();
  assert.equal(economy.deposits.purchase, 101);
  assert.equal(economy.cash, 0);
  assert.equal(sounds, 17, 'Sixteen $6 stacks plus one $5 remainder');
  assert.equal(completed, 1);
});
