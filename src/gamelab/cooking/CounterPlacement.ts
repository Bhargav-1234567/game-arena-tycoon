import * as THREE from 'three';
import { applianceSlot } from './KitchenModels.ts';
import type { StationId } from './catalog.ts';

// Positive yaw brings the handles on the left return toward the center aisle.
export function counterYaw(index: number, total: number): number {
  if (total < 2) return 0;
  const offset = 1 - 2 * index / (total - 1);
  const corner = total >= 3 && (index === 0 || index === total - 1);
  return THREE.MathUtils.degToRad(offset * (corner ? 36 : 16));
}

/** Project the model and its food positions through the same camera. */
export function frameAppliance(camera: THREE.PerspectiveCamera, model: THREE.Group,
  id: StationId, count: number, yaw: number) {
  model.rotation.y = yaw;
  model.updateMatrixWorld(true);
  camera.position.set(0, 3.4, 6.5);
  camera.lookAt(0, .5, 0);
  camera.updateMatrixWorld(true);
  camera.zoom = 1;
  camera.clearViewOffset();

  // Measure the visible silhouette, including protruding handles, before framing it.
  const bounds = new THREE.Box2();
  const vertex = new THREE.Vector3();
  const point = new THREE.Vector2();
  const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  for (const mesh of model.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const transform = projection.clone().multiply(mesh.matrixWorld);
    const positions = mesh.geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(transform);
      bounds.expandByPoint(point.set(vertex.x, vertex.y));
    }
  }
  const size = bounds.getSize(point);
  camera.zoom = Math.min(1.88 / size.x, 1.82 / size.y);
  // Align the feet to 94% of the canvas, regardless of appliance height.
  const x = (bounds.min.x + bounds.max.x) * .5 * camera.zoom;
  const y = bounds.min.y * camera.zoom + .88;
  camera.setViewOffset(2, 2, x, -y, 2, 2);
  const slots = Array.from({ length: count }, (_, i) => {
    const p = applianceSlot(id, count, i).applyMatrix4(model.matrixWorld).project(camera);
    return { x: (p.x + 1) * 50, y: (1 - p.y) * 50 };
  });
  return slots;
}
