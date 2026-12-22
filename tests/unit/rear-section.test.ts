import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RearSection, inFront, REAR_CUT } from '../../src/game/RearSection.ts';
import { VR_REGION } from '../../src/data/world-layout.ts';
import { recreationSlots } from '../../src/data/Recreation.ts';

test('rear cutoff keeps VR and table games and excludes racing and arcade cabinets', () => {
  assert.ok(REAR_CUT < VR_REGION.minZ);
  for (const slot of recreationSlots.values()) {
    const model = new THREE.Group();
    model.position.z = slot.z + slot.item.height / 2;
    assert.equal(inFront(model), slot.kind === 'pool' || slot.kind === 'hockey', slot.kind);
  }
});

test('rear view filters repeated draws and restores visibility, lights and clipping even on failure', () => {
  const rear = new RearSection(), scene = new THREE.Scene();
  const original = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 50)];
  const renderer = { clippingPlanes: original };
  const arena = new THREE.Group(), guest = new THREE.Group(), decoration = new THREE.Group();
  const light = new THREE.PointLight(), fixture = new THREE.PointLight();
  const pc = new THREE.Group(), consoleGroup = new THREE.Group(), machine = new THREE.Group();
  const placement = {
    stations: new Map([['pc', { group: pc }], ['console', { group: consoleGroup }]]),
    facilities: new Map([['machine', { group: machine }]]), decorObjects: [decoration],
  } as unknown as Parameters<RearSection['render']>[2];
  scene.add(light);
  decoration.visible = false;
  const behind = [arena, light, fixture, consoleGroup, machine, decoration];
  for (const item of behind) item.position.z = -25;
  const render = (draw: () => void) => rear.render(renderer, scene, placement, [{ group: guest }], arena, [fixture], draw);
  for (const z of [0, -23, -3]) {
    guest.position.z = z;
    render(() => {
      assert.ok(behind.every(item => !item.visible));
      assert.equal(guest.visible, z >= REAR_CUT);
      assert.ok(pc.visible);
      const plane = renderer.clippingPlanes[1];
      assert.ok(plane.distanceToPoint(pc.position) > 0 && plane.distanceToPoint(arena.position) < 0);
    });
    assert.equal(renderer.clippingPlanes, original);
    assert.ok(guest.visible);
  }
  assert.throws(() => render(() => { throw Error('interrupted'); }));
  assert.ok(behind.every(item => item.visible === (item !== decoration)));
  assert.equal(renderer.clippingPlanes, original);
});
