import * as THREE from 'three';
import { distantVRShape } from '../data/VRRoom.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import { OVERVIEW_HEIGHT } from './StationOverview.ts';

const DISTANT_HEIGHT = 32;

interface Source {
  model: THREE.Group;
  matrix: THREE.Matrix4;
  hidden: boolean;
}

// Only identical, fixed equipment shares draws. Leave screens, glass and
// the VR motion indicator in their original scene graph.
function fixedParts(model: THREE.Group): THREE.Mesh[] {
  const parts: THREE.Mesh[] = [];
  model.updateWorldMatrix(true, true);
  if (model.userData.overviewKey.startsWith('sport-')) {
    const body = model.getObjectByName('Fixed cabinet');
    return body instanceof THREE.Mesh ? [body] : [];
  }
  model.traverseVisible(node => {
    if (!(node instanceof THREE.Mesh) || node.type !== 'Mesh' || node.children.length ||
        node.parent?.name === 'VR motion indicator' || node.renderOrder ||
        Array.isArray(node.material) || !node.material.visible ||
        node.material.transparent || node.material.map) return;
    parts.push(node);
  });
  return parts;
}

export class FacilityOverview {
  private readonly sources: Source[] = [];
  private readonly originals: THREE.Mesh[] = [];
  // Close cabinets keep their original geometry when the distant batch uses a proxy.
  private readonly closeParts: THREE.Mesh[] = [];
  private readonly moving: { mesh: THREE.InstancedMesh; parts: THREE.Mesh[]; colors: Float32Array }[] = [];
  private readonly tint = new THREE.Color();
  private readonly motionPaint = new THREE.MeshStandardMaterial();
  private readonly fixed: {
    bounds: THREE.Sphere[]; visible: number[]; simplified: boolean; parts: THREE.Mesh[][]; meshes: THREE.InstancedMesh[];
    models: THREE.Group[];
  }[] = [];
  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly previous = new THREE.Matrix4();
  private viewValid = false;
  private distant = false;
  private readonly owned = new Set<THREE.BufferGeometry>();
  private readonly copies = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.copies.visible = false;
    this.copies.name = 'Facility overview';
    scene.add(this.copies);
  }

  // Cabinet controls share the same opaque standard finish. Keep the actual
  // animation hierarchy intact and submit its current transforms by shape.
  private batchControls(models: THREE.Group[]): void {
    const shapes = new Map<THREE.BufferGeometry, THREE.Mesh[]>();
    for (const model of models) {
      model.traverseVisible(node => {
        if (!(node instanceof THREE.Mesh) || node.name === 'Fixed cabinet' ||
            !(node.material instanceof THREE.MeshStandardMaterial) || node.material.transparent) return;
        const list = shapes.get(node.geometry) ?? [];
        list.push(node);
        shapes.set(node.geometry, list);
      });
    }
    for (const [geometry, parts] of shapes) {
      // A child of a batched wheel/paddle must still draw with its parent hidden.
      if (parts.length < 2 && !(parts[0].parent instanceof THREE.Mesh)) continue;
      const mesh = new THREE.InstancedMesh(geometry, this.motionPaint, parts.length);
      mesh.name = 'Recreation controls';
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      parts.forEach((part, i) => mesh.setColorAt(i, (part.material as THREE.MeshStandardMaterial).color));
      this.moving.push({ mesh, parts, colors: new Float32Array(mesh.instanceColor!.array) });
      this.originals.push(...parts);
      this.copies.add(mesh);
    }
  }

  private syncControls(): void {
    if (!this.moving.length) return;
    for (const { model } of this.sources) {
      if (model.userData.distantBody) model.updateWorldMatrix(true, true);
    }
    for (const { mesh, parts, colors } of this.moving) {
      const values = mesh.instanceMatrix.array;
      let changed = false, recolor = false, count = 0;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].userData.facility?.group.visible === false) continue;
        const index = count++;
        const rgb = mesh.instanceColor!.array;
        if (rgb[index * 3] !== colors[i * 3] || rgb[index * 3 + 1] !== colors[i * 3 + 1] ||
            rgb[index * 3 + 2] !== colors[i * 3 + 2]) {
          mesh.setColorAt(index, this.tint.fromArray(colors, i * 3));
          recolor = true;
        }
        const matrix = parts[i].matrixWorld;
        for (let k = 0; k < 16; k++) {
          if (values[index * 16 + k] === Math.fround(matrix.elements[k])) continue;
          mesh.setMatrixAt(index, matrix);
          changed = true;
          break;
        }
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (recolor) mesh.instanceColor!.needsUpdate = true;
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  // Three normally culls the union of all instances. Compact each static
  // group only when camera movement actually changes its visible members.
  private cull(camera?: THREE.Camera): void {
    if (camera) {
      camera.updateMatrixWorld();
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (this.viewValid && this.previous.equals(this.projection)) return;
      this.previous.copy(this.projection);
      this.view.setFromProjectionMatrix(this.projection);
    } else if (!this.viewValid) return;
    this.viewValid = !!camera;
    this.closeParts.length = 0;
    for (const batch of this.fixed) {
      let changed = false;
      for (let i = 0; i < batch.bounds.length; i++) {
        const sphere = batch.bounds[i];
        const close = batch.simplified && camera instanceof THREE.PerspectiveCamera &&
          camera.position.distanceToSquared(sphere.center) < 100;
        const hidden = batch.models[i].userData.facility?.group.visible === false;
        const visible = hidden || (camera && !this.view.intersectsSphere(sphere)) ? 0 : close ? 2 : 1;
        if (visible === 2) this.closeParts.push(...batch.parts[i]);
        if (visible !== batch.visible[i]) changed = true;
        batch.visible[i] = visible;
      }
      if (!changed) continue;
      for (let i = 0; i < batch.meshes.length; i++) {
        const mesh = batch.meshes[i];
        mesh.count = 0;
        for (let j = 0; j < batch.visible.length; j++) {
          if (batch.visible[j] === 1) mesh.setMatrixAt(mesh.count++, batch.parts[j][i].matrixWorld);
        }
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  unloadVisual(): void {
    this.sync(new Map(), false);
  }

  private sync(facilities: ReadonlyMap<string, FacilityEntity>, distant: boolean, culled?: ReadonlySet<THREE.Group>): void {
    let count = 0, changed = distant !== this.distant;
    this.distant = distant;
    for (const facility of facilities.values()) {
      const root = facility.group, model = facility.overviewModel;
      // Keep the same buffers as the camera turns past a door.
      if (!model?.visible || (!root.visible && !culled?.has(root)) || root.parent !== this.copies.parent) continue;
      root.updateMatrix();
      const old = this.sources[count];
      if (old?.model !== model || !old.matrix.equals(root.matrix)) {
        this.sources[count] = { model, matrix: root.matrix.clone(), hidden: !root.visible };
        changed = true;
      } else if (old.hidden !== !root.visible) {
        old.hidden = !root.visible;
        this.viewValid = false;
      }
      count++;
    }
    if (!changed && count === this.sources.length) return;
    this.sources.length = count;
    this.originals.length = 0;
    this.closeParts.length = 0;
    this.moving.length = 0;
    this.fixed.length = 0;
    this.viewValid = false;
    // Close models and recreation caches own their geometry. Only the VR
    // overview generates private buffers, released on a layout or LOD change.
    for (const geometry of this.owned) geometry.dispose();
    this.owned.clear();
    for (const node of this.copies.children) if (node instanceof THREE.InstancedMesh) node.dispose();
    this.copies.clear();
    const byModel = new Map<string, THREE.Group[]>();
    for (const { model } of this.sources) {
      const key = model.userData.overviewKey;
      if (!byModel.has(key)) byModel.set(key, []);
      byModel.get(key)!.push(model);
    }
    this.batchControls(this.sources.filter(s => s.model.userData.distantBody).map(s => s.model));
    for (const models of byModel.values()) {
      if (models.length < 2) continue;
      const lists = models.map(fixedParts);
      if (lists.some(parts => parts.length !== lists[0].length)) continue;
      const meshes: THREE.InstancedMesh[] = [];
      const bounds = lists.map(() => new THREE.Sphere());
      const sphere = new THREE.Sphere();
      lists[0].forEach((part, i) => {
        let geometry = part.geometry;
        if (distant && models[0].userData.distantBody) {
          geometry = models[0].userData.distantBody().geometry;
        } else if (distant && models[0].userData.overviewKey.startsWith('vr-')) {
          const simplified = distantVRShape(part);
          if (simplified) {
            geometry = simplified;
            this.owned.add(geometry);
          }
        }
        const mesh = new THREE.InstancedMesh(geometry, part.material, lists.length);
        const source = models[0].userData.facility as FacilityEntity | undefined;
        mesh.userData.benchmarkCategory = source?.sport?.kind ?? source?.type;
        for (let j = 0; j < lists.length; j++) {
          mesh.setMatrixAt(j, lists[j][i].matrixWorld);
          if (!geometry.boundingSphere) geometry.computeBoundingSphere();
          bounds[j].union(sphere.copy(geometry.boundingSphere!).applyMatrix4(lists[j][i].matrixWorld));
          if (geometry !== part.geometry) {
            if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
            bounds[j].union(sphere.copy(part.geometry.boundingSphere!).applyMatrix4(lists[j][i].matrixWorld));
          }
          this.originals.push(lists[j][i]);
        }
        mesh.frustumCulled = false;
        meshes.push(mesh);
        this.copies.add(mesh);
      });
      this.fixed.push({ bounds, models, parts: lists, meshes, visible: lists.map(() => 1),
        simplified: meshes.some((mesh, i) => mesh.geometry !== lists[0][i].geometry) });
    }
  }

  render(zoom: number, facilities: ReadonlyMap<string, FacilityEntity>, draw: () => void, camera?: THREE.Camera,
    culled?: ReadonlySet<THREE.Group>): void {
    const fps = camera instanceof THREE.PerspectiveCamera;
    if (!fps && zoom < OVERVIEW_HEIGHT) { draw(); return; }
    this.sync(facilities, fps || zoom >= DISTANT_HEIGHT, culled);
    this.cull(camera);
    this.syncControls();
    this.copies.visible = true;
    for (const mesh of this.originals) mesh.visible = false;
    for (const mesh of this.closeParts) mesh.visible = true;
    try { draw(); }
    finally {
      for (const mesh of this.originals) mesh.visible = true;
      this.copies.visible = false;
    }
  }
}
