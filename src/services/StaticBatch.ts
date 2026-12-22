import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Opt in only for freshly built, untextured scenery and overview components
// with private geometry. Preserve linear RGB while sharing the surface finish.
export class StaticPalette {
  private readonly paints = new Map<string, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>();

  batch(group: THREE.Group): void {
    for (const node of group.children) {
      if (!(node instanceof THREE.Mesh) || node.type !== 'Mesh' || node instanceof THREE.InstancedMesh ||
          node.children.length || node.name || !node.visible || node.renderOrder || node.geometry.attributes.color) continue;
      const paint = node.material;
      if (!(paint instanceof THREE.MeshStandardMaterial || paint instanceof THREE.MeshBasicMaterial) ||
          paint.transparent || paint.map || paint.vertexColors || !paint.visible) continue;
      const standard = paint instanceof THREE.MeshStandardMaterial;
      if (standard && paint.emissive.getHex() !== 0) continue;
      const key = [paint.type, paint.toneMapped, paint.side, standard && paint.metalness,
        standard && paint.roughness].join('/');
      let shared = this.paints.get(key);
      if (!shared) {
        shared = paint.clone();
        shared.vertexColors = true;
        shared.color.setScalar(1);
        this.paints.set(key, shared);
      }
      const rgb = new Float32Array(node.geometry.attributes.position.count * 3);
      for (let offset = 0; offset < rgb.length; offset += 3) paint.color.toArray(rgb, offset);
      node.geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      node.material = shared;
    }
    batchFixtures(group);
  }
}

// Only direct, stationary parts. Keep door groups, decals and transparent panes separate.
export function batchFixtures(group: THREE.Group, preserveEmitters = false,
  onMerge?: (merged: THREE.Mesh, parts: THREE.Mesh[]) => void): void {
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
    onMerge?.(mesh, parts);
    group.remove(...parts);
    group.add(mesh);
  }
}
