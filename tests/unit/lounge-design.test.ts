import test from 'node:test';
import assert from 'node:assert/strict';
import { LOUNGE_FINISH_KEYS, LOUNGE_FINISHES } from '../../src/data/LoungeDesign.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { renderPropertyDialog } from '../../src/ui/property/PropertyDialog.ts';
import { buildStorefront } from '../../src/entities/Storefront.ts';
import { Mesh, Raycaster, Vector3 } from 'three';
import { PropertyTerminal } from '../../src/entities/PropertyTerminal.ts';

test('the property touchscreen is accessible from the lounge side of both layouts', () => {
  for (const zoned of [true, false]) {
    const terminal = new PropertyTerminal(zoned);
    terminal.group.updateMatrixWorld(true);
    const toward = new Vector3(0, 0, zoned ? -1 : 1);
    const tap = (distance: number) => terminal.hit(new Raycaster(
      terminal.group.position.clone().addScaledVector(toward, -distance),
      toward.clone().multiplyScalar(Math.sign(distance))), true);
    assert.ok(tap(2));
    assert.equal(tap(-2), undefined);
    assert.equal(tap(7), undefined);
  }
});

test('property upgrades offer storefront and finishes while expansion stays on pads', () => {
  const system = new NeighborhoodSystem();
  const html = renderPropertyDialog(system.state, '');
  for (const action of ['frontage', 'finish-entrance', 'finish-walls', 'finish-lighting', 'finish-decor']) {
    assert.ok(html.includes('data-world-action="' + action + '"'));
  }
  assert.doesNotMatch(html, /VR Wing|Building expansion|Air conditioning|data-world-action="(expand|cooling)"/);
  system.getCash = () => 100000;
  system.persist = () => true;
  for (let i = 0; i < 3; i++) system.upgradeFrontage();
  const max = renderPropertyDialog(new NeighborhoodSystem(system.state).state, '');
  assert.match(max, /District Flagship/);
  assert.doesNotMatch(max, /data-world-action="frontage"/);
});

test('each storefront tier adds visible geometry on both sides outside the doorway', () => {
  let previous = 0;
  assert.equal(buildStorefront(0, 6, 6).children.length, 0);
  for (let tier = 1; tier <= 3; tier++) {
    const sides = new Set<number>();
    let count = 0;
    buildStorefront(tier, 6, 13).traverse(mesh => {
      if (!(mesh instanceof Mesh)) return;
      const positions = mesh.geometry.getAttribute('position');
      count += positions.count;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i);
        assert.ok(Math.abs(x) > 1.1 && x >= -6 && x <= 13);
        sides.add(Math.sign(x));
      }
    });
    assert.equal(sides.size, 2);
    assert.ok(count > previous);
    previous = count;
  }
});

test('lounge finish purchases save independently and preserve operating state', () => {
  const system = new NeighborhoodSystem();
  const initial = system.state;
  let cash = 30000;
  system.getCash = () => cash;
  system.persist = () => false;
  assert.throws(() => system.upgradeLoungeFinish('entrance'), /Could not save/);
  assert.deepEqual(system.state, initial);
  system.persist = (_state, cashChange) => { cash += cashChange; return true; };
  for (const key of LOUNGE_FINISH_KEYS) {
    for (let level = 1; level <= 4; level++) system.upgradeLoungeFinish(key);
    assert.throws(() => system.upgradeLoungeFinish(key), /fully upgraded/);
  }
  const restored = new NeighborhoodSystem(system.state).state;
  assert.deepEqual(restored.loungeDesign, Object.fromEntries(LOUNGE_FINISH_KEYS.map((key) => [key, 5])));
  assert.equal(cash, 30000 - LOUNGE_FINISH_KEYS.reduce((sum, key) => sum + LOUNGE_FINISHES[key].price * 10, 0));
  const { loungeDesign: _, ...operations } = restored;
  assert.deepEqual(operations, initial);
});
