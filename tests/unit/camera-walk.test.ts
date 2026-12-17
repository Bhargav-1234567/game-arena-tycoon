import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CameraController } from '../../src/game/CameraController.ts';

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
