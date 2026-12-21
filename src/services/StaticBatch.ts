import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Only direct, stationary parts. Keep door groups, decals and transparent panes separate.
export function batchFixtures(group: THREE.Group, preserveEmitters = false): void {
  const batches = new Map<string, THREE.Mesh[]>();
  for (const node of group.children) {
    if (!(node instanceof THREE.Mesh) || node.type !== 'Mesh' || node.children.length ||
        !node.visible || node.name || node.renderOrder || Array.isArray(node.material) ||
        (preserveEmitters && node.material instanceof THREE.MeshBasicMaterial) ||
        node.material.transparent || node.material.map || node instanceof THREE.InstancedMesh) continue;
    const key = [node.material.uuid, !!node.geometry.index, node.castShadow, node.receiveShadow,
      Object.keys(node.geometry.attributes).sort()].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(node);
  }
  for (const parts of batches.values()) {
    if (parts.length < 2) continue;
    const geometry = mergeGeometries(parts.map(part => {
      part.updateMatrix();
      return part.geometry.clone().applyMatrix4(part.matrix);
    }));
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, parts[0].material);
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    group.remove(...parts);
    group.add(mesh);
  }
}
