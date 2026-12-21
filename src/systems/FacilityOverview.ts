import * as THREE from 'three';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import { OVERVIEW_HEIGHT } from './StationOverview.ts';

interface Source {
  model: THREE.Group;
  matrix: THREE.Matrix4;
}

// Only identical, fixed equipment shares draws. Leave screens, glass and
// the VR motion indicator in their original scene graph.
function fixedParts(model: THREE.Group): THREE.Mesh[] {
  const parts: THREE.Mesh[] = [];
  model.updateWorldMatrix(true, true);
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
  private readonly copies = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.copies.visible = false;
    this.copies.name = 'Facility overview';
    scene.add(this.copies);
  }

  private sync(facilities: ReadonlyMap<string, FacilityEntity>): void {
    let count = 0, changed = false;
    for (const facility of facilities.values()) {
      const root = facility.group, model = facility.overviewModel;
      if (!model?.visible || !root.visible || root.parent !== this.copies.parent) continue;
      root.updateMatrix();
      const old = this.sources[count];
      if (old?.model !== model || !old.matrix.equals(root.matrix)) {
        this.sources[count] = { model, matrix: root.matrix.clone() };
        changed = true;
      }
      count++;
    }
    if (!changed && count === this.sources.length) return;
    this.sources.length = count;
    this.originals.length = 0;
    // Source models own geometry and materials. Release only instance buffers.
    for (const node of this.copies.children) if (node instanceof THREE.InstancedMesh) node.dispose();
    this.copies.clear();
    const byModel = new Map<string, THREE.Group[]>();
    for (const { model } of this.sources) {
      const key = model.userData.overviewKey;
      if (!byModel.has(key)) byModel.set(key, []);
      byModel.get(key)!.push(model);
    }
    for (const models of byModel.values()) {
      if (models.length < 2) continue;
      const lists = models.map(fixedParts);
      if (lists.some(parts => parts.length !== lists[0].length)) continue;
      lists[0].forEach((part, i) => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, lists.length);
        for (let j = 0; j < lists.length; j++) {
          mesh.setMatrixAt(j, lists[j][i].matrixWorld);
          this.originals.push(lists[j][i]);
        }
        this.copies.add(mesh);
      });
    }
  }

  render(zoom: number, facilities: ReadonlyMap<string, FacilityEntity>, draw: () => void): void {
    if (zoom < OVERVIEW_HEIGHT) { draw(); return; }
    this.sync(facilities);
    this.copies.visible = true;
    for (const mesh of this.originals) mesh.visible = false;
    try { draw(); }
    finally {
      for (const mesh of this.originals) mesh.visible = true;
      this.copies.visible = false;
    }
  }
}
