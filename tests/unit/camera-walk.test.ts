import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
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
