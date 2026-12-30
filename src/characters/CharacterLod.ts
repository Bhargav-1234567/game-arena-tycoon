import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/meshopt_simplifier.module.js';

type Levels = [Uint32Array, Uint32Array];
const reductions = new WeakMap<THREE.BufferGeometry, Levels>();

// Run once per GLB primitive during preload. Every outfit clone shares the source geometry.
export async function prepareCharacterLod(model: THREE.Group): Promise<void> {
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  model.traverse(node => {
    if (!(node instanceof THREE.SkinnedMesh) || node.morphTargetInfluences) return;
    const g = node.geometry;
    const position = g.getAttribute('position');
    if (reductions.has(g) || !g.index || !(position instanceof THREE.BufferAttribute) ||
        position.itemSize !== 3 || !(position.array instanceof Float32Array)) return;
    const indices = Uint32Array.from(g.index.array);
    const material = node.material;
    const cosmetic = !Array.isArray(material) && material.name === 'Hair';
    // Clothes overlap the body by very small margins. Preserve both authored
    // surfaces and all facial details, including their deformation under animation.
    // Only rigid hair shells can use reduced topology, with their boundaries locked.
    const joints = g.getAttribute('skinIndex'), weights = g.getAttribute('skinWeight');
    const rigid = cosmetic && joints && weights && Array.from({ length: position.count }, (_, i) => i)
      .every(i => [0, 1, 2, 3].every(k => joints.getComponent(i, k) === joints.getComponent(0, k) &&
        weights.getComponent(i, k) === weights.getComponent(0, k)));
    if (!rigid) {
      reductions.set(g, [indices, indices]);
      return;
    }
    const reduce = (fraction: number, tolerance: number) => {
      const target = Math.max(36, Math.floor(indices.length * fraction / 3) * 3);
      if (target >= indices.length) return indices;
      const [result] = MeshoptSimplifier.simplify(indices, position.array as Float32Array, 3, target, tolerance, ['LockBorder']);
      return result.length >= 12 ? result : indices;
    };
    reductions.set(g, [reduce(.50, .0005), reduce(.25, .001)]);
  });
}

// A single index buffer per outfit keeps zoom changes free of GPU uploads and rig swaps.
export function addCharacterRanges(merged: THREE.BufferGeometry, parts: THREE.SkinnedMesh[]): void {
  const full = merged.index;
  if (!full || !parts.every(p => reductions.has(p.geometry))) return;
  const levels = parts.map(p => reductions.get(p.geometry)!);
  const middle = levels.reduce((sum, [indices]) => sum + indices.length, 0);
  const far = levels.reduce((sum, [, indices]) => sum + indices.length, 0);
  const combined = merged.attributes.position.count < 65535
    ? new Uint16Array(full.count + middle + far) : new Uint32Array(full.count + middle + far);
  combined.set(full.array);
  let cursor = full.count;
  for (const tier of [0, 1]) {
    let offset = 0;
    for (let i = 0; i < levels.length; i++) {
      for (const index of levels[i][tier]) combined[cursor++] = offset + index;
      offset += parts[i].geometry.attributes.position.count;
    }
  }
  merged.setIndex(new THREE.BufferAttribute(combined, 1));
  merged.setDrawRange(0, full.count);
  merged.userData.characterRanges = [
    { start: 0, count: full.count }, { start: full.count, count: middle },
    { start: full.count + middle, count: far },
  ];
}

// In an orthographic view, zoom determines projected size, not distance from the camera.
export const selectCharacterLod: THREE.SkinnedMesh['onBeforeRender'] = (_renderer, _scene, camera, geometry) => {
  const ranges = geometry.userData.characterRanges;
  if (!ranges) return;
  const height = camera instanceof THREE.OrthographicCamera ? 2 / camera.projectionMatrix.elements[5] : 0;
  const range = ranges[height <= 10 ? 0 : height <= 28 ? 1 : 2];
  geometry.setDrawRange(range.start, range.count);
};
