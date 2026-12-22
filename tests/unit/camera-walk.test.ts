import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { CameraController } from '../../src/game/CameraController.ts';

test('measurement locks follow, zoom, drag and immediate reframing until released', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const surface = new EventTarget();
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { innerWidth: 390, innerHeight: 844, addEventListener() {} }
  });
  try {
    const camera = new CameraController(Object.assign(surface, { style: {} }) as unknown as HTMLElement);
    const position = camera.camera.position.clone();
    const projection = camera.camera.projectionMatrix.clone();
    const zoom = camera.zoomLevel;
    camera.zoomBy(1.4);
    camera.lockForMeasurement(true);
    camera.setView('lounge', { minX: -10, maxX: 20, minZ: -25, maxZ: 8 }, true);
    camera.zoomBy(.5);
    surface.dispatchEvent(Object.assign(new Event('wheel'), { deltaY: 1 }));
    camera.panPlacement(1, 1, .1);
    for (let i = 0; i < 240; i++) camera.update(.05, new Vector3(10, 0, -6));
    assert.equal(camera.zoomLevel, zoom);
    assert.ok(camera.camera.position.equals(position));
    assert.ok(camera.camera.projectionMatrix.equals(projection));
    camera.lockForMeasurement(false);
    camera.update(.1);
    assert.notEqual(camera.zoomLevel, zoom);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('steady walking stays aligned with the camera across uneven frames', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true, value: { innerWidth: 390, innerHeight: 844, addEventListener() {} }
  });
  try {
    const camera = new CameraController({ addEventListener() {} } as unknown as HTMLElement);
    const player = new Vector3();
    const samples: number[] = [];
    for (let i = 0; i < 100; i++) {
      const dt = i % 2 ? .012 : .048;
      player.x += 2.8 * dt;
      camera.update(dt, player);
      camera.camera.updateMatrixWorld();
      if (i >= 60) samples.push(player.clone().project(camera.camera).x * 195);
    }
    const jitter = Math.max(...samples) - Math.min(...samples);
    assert.ok(jitter < .01, 'screen drift in pixels ' + jitter);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('first person follows player, supports drag and restores the isometric view', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const surface = Object.assign(new EventTarget(), { style: {}, setPointerCapture() {} });
  const win = Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 844 });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
  try {
    const controller = new CameraController(surface as unknown as HTMLElement);
    const before = controller.camera.position.clone();
    const player = new Group();
    controller.previewPlayer(player);
    const camera = controller.viewCamera;
    assert.ok(camera instanceof PerspectiveCamera);
    assert.ok(camera.getWorldDirection(new Vector3()).z > .9);
    player.position.set(3, 0, 7);
    controller.update(.016);
    assert.deepEqual(camera.position.toArray(), [3, 1.58, 7]);
    const pointer = { pointerId: 2, pointerType: 'touch', clientX: 0, clientY: 0 };
    surface.dispatchEvent(Object.assign(new Event('pointerdown'), pointer));
    win.dispatchEvent(Object.assign(new Event('pointermove'), pointer, { clientX: 220 }));
    const forward = camera.getWorldDirection(new Vector3()).setY(0).normalize();
    assert.ok(Math.abs(forward.x) > .8);
    const input = new Vector2(0, -1);
    controller.orientInput(input);
    const direction = new Vector3(input.x + input.y, 0, input.y - input.x).normalize();
    assert.ok(direction.distanceTo(forward) < 1e-6);
    controller.previewPlayer();
    assert.equal(controller.viewCamera, controller.camera);
    assert.ok(controller.camera.position.equals(before));
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
