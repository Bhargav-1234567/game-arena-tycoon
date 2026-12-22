import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { renderProbe, SampleWindow } from '../../src/game/PerformanceProbe.ts';

test('diagnostic draws restore shared material, light and equipment visibility even on exceptions', () => {
  const scene = new THREE.Scene();
  const glass = new THREE.MeshBasicMaterial({ transparent: true });
  const solid = new THREE.MeshBasicMaterial();
  const light = new THREE.PointLight();
  const actor = new THREE.Group();
  actor.userData.characterModel = true;
  const item = new THREE.Group();
  const hidden = new THREE.Group();
  hidden.visible = false;
  scene.add(actor, item, hidden, light, new THREE.Mesh(undefined, [glass, solid]), new THREE.Mesh(undefined, glass));
  renderProbe('transparency', scene, [], () => {
    assert.equal(glass.visible, false);
    assert.equal(solid.visible, true);
  });
  assert.equal(glass.visible, true);
  renderProbe('lights', scene, [], () => assert.equal(light.visible, false));
  assert.equal(light.visible, true);
  renderProbe('characters', scene, [], () => assert.equal(actor.visible, false));
  assert.equal(actor.visible, true);
  assert.throws(() => renderProbe('equipment', scene, [item, hidden], () => {
    assert.equal(item.visible, false);
    throw Error('draw failed');
  }), /draw failed/);
  assert.equal(item.visible, true);
  assert.equal(hidden.visible, false);
});

test('comparison averages account for slow frames and missing GPU samples', () => {
  const samples = new SampleWindow();
  samples.add(25, 3, 4, undefined, 20, 100, 10);
  assert.equal(samples.result().gpu, undefined);
  samples.add(75, 7, 8, 12, 40, 300, 12);
  assert.equal(samples.elapsed, 100);
  assert.deepEqual(samples.result(), {
    fps: 20, p95: 75, update: 5, render: 6, gpu: 12, calls: 30, triangles: 200, guests: 11,
  });
});
