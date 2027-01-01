import * as THREE from 'three';
import type { GamingStation } from '../entities/GamingStation.ts';
import { buildStationModel } from '../entities/StationModels.ts';
import { StaticPalette } from '../services/StaticBatch.ts';

export const OVERVIEW_HEIGHT = 20;
const FAR_STATION_HEIGHT = 30;

// At arena scale a keyboard may be only a few pixels wide. Reuse the same
// tier-specific geometry across all matching desks for the render pass only.
export class StationOverview {
  private readonly palette = new StaticPalette();
  private readonly group = new THREE.Group();
  private readonly batches = new Map<string, THREE.InstancedMesh[]>();
  private readonly hidden: THREE.Object3D[] = [];
  private readonly previous = new THREE.Matrix4();
  private readonly projection = new THREE.Matrix4();
  private readonly transform = new THREE.Matrix4();
  private readonly view = new THREE.Frustum();
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), 2.5);

  constructor(scene: THREE.Scene) {
    this.group.name = 'Station overview';
    this.group.visible = false;
    scene.add(this.group);
  }

  unloadVisual(): void {
    this.batches.clear();
    this.group.clear();
  }

  private create(name: string, key: string, far: boolean): THREE.InstancedMesh[] {
    const model = buildStationModel(name, far ? 'far' : 'medium');
    this.palette.batch(model);
    const parts: THREE.InstancedMesh[] = [];
    for (const node of model.children) {
      if (!(node instanceof THREE.Mesh)) continue;
      node.updateMatrix();
      const mesh = new THREE.InstancedMesh(node.geometry.applyMatrix4(node.matrix), node.material, 128);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = false; // culled per station below
      parts.push(mesh);
      this.group.add(mesh);
    }
    this.batches.set(key, parts);
    return parts;
  }

  render(camera: THREE.OrthographicCamera | THREE.PerspectiveCamera, stations: ReadonlyMap<string, GamingStation>, draw: () => void): void {
    const fps = camera instanceof THREE.PerspectiveCamera;
    const height = fps ? 0 : (camera.top - camera.bottom) / camera.zoom;
    if (!fps && (height < OVERVIEW_HEIGHT || (height < FAR_STATION_HEIGHT && stations.size < 4))) {
      draw();
      return;
    }
    camera.updateMatrixWorld();
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const parts of this.batches.values()) for (const mesh of parts) mesh.count = 0;
    try {
      for (const station of stations.values()) {
        const root = station.group;
        if (!root.visible || root.parent !== this.group.parent || station.premium || station.isSelected || station.isUpgrading) continue;
        this.bounds.center.copy(root.position);
        this.bounds.center.y += .75;
        const visible = this.view.intersectsSphere(this.bounds);
        const distanceSq = fps ? camera.position.distanceToSquared(this.bounds.center) : 0;
        if (fps && visible && distanceSq < 25) continue;
        const far = fps ? distanceSq >= 196 : height >= FAR_STATION_HEIGHT;
        if (visible) root.updateMatrix();
        for (const node of root.children) {
          if (!node.visible || !node.name.startsWith('builtin:station-')) continue;
          if (visible) {
            const key = far ? 'far/' + node.name : node.name;
            const parts = this.batches.get(key) ?? this.create(node.name, key, far);
            if (!parts.length || parts[0].count >= parts[0].instanceMatrix.count) continue;
            node.updateMatrix();
            this.transform.multiplyMatrices(root.matrix, node.matrix);
            // The camera can move without changing the instance transforms.
            // Avoid re-uploading unchanged buffers on every rendered frame.
            parts[0].getMatrixAt(parts[0].count, this.previous);
            const values = this.transform.elements;
            for (let i = 0; i < 16; i++) values[i] = Math.fround(values[i]);
            const changed = !this.previous.equals(this.transform);
            for (const mesh of parts) {
              if (changed) {
                mesh.setMatrixAt(mesh.count, this.transform);
                mesh.userData.dirty = true;
              }
              mesh.count++;
            }
          }
          node.visible = false;
          this.hidden.push(node);
        }
      }
      for (const parts of this.batches.values()) for (const mesh of parts) {
        mesh.visible = mesh.count > 0;
        if (mesh.userData.dirty) {
          mesh.instanceMatrix.needsUpdate = true;
          mesh.userData.dirty = false;
        }
      }
      this.group.visible = true;
      draw();
    } finally {
      this.group.visible = false;
      for (const node of this.hidden) node.visible = true;
      this.hidden.length = 0;
    }
  }
}
