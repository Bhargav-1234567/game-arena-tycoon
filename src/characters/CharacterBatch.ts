import { attachCharacterStyle } from './CharacterStyle.ts';
import * as THREE from 'three';
import { addCharacterRanges, selectCharacterLod } from './CharacterLod.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Part = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// GLTFLoader/SkeletonUtils can create separate skeleton objects for the same bones.
// Share one palette per actor so WebGL updates and uploads it once each frame.
export function shareCharacterSkeleton(root: THREE.Group): void {
  const skeletons: THREE.Skeleton[] = [];
  root.traverse(node => {
    if (!(node instanceof THREE.SkinnedMesh)) return;
    const original = node.skeleton;
    const same = skeletons.find(s => s.bones.length === original.bones.length &&
      s.bones.every((bone, i) => bone === original.bones[i] && s.boneInverses[i].equals(original.boneInverses[i])));
    if (same) node.skeleton = same;
    else skeletons.push(original);
  });
}

// Only for finalized outfits. Keep the original skeleton, clip targets and linear surface values.
export function batchCharacter(root: THREE.Group, allowLod = true, template = false): void {
  root.userData.characterModel = true;
  const unused: THREE.Object3D[] = [];
  root.traverse(node => {
    // Multi-material wardrobe options are groups. Their visible children would
    // otherwise still receive world-matrix updates under an invisible parent.
    if (!node.visible && (node.userData.customAppearance ||
        (node instanceof THREE.SkinnedMesh && !node.children.length))) unused.push(node);
  });
  for (const part of unused) part.removeFromParent();
  shareCharacterSkeleton(root);
  if (template) mergeOutfit(root, allowLod);
  else attachCharacterStyle(root, () => mergeOutfit(root, allowLod));
}

function mergeOutfit(root: THREE.Group, allowLod: boolean): void {
  const sets = new Map<string, Part[]>();
  root.traverse(node => {
    const part = node as Part;
    if (!part.visible || !part.isSkinnedMesh || part.children.length || part.morphTargetInfluences) return;
    const m = part.material;
    if (!m.isMeshStandardMaterial || m.transparent || m.vertexColors || m.roughnessMap ||
        m.normalMap || m.emissiveMap || m.metalnessMap || m.alphaMap || m.aoMap) return;
    const key = [m.map?.uuid, m.side, m.metalness, m.emissive.getHex(), m.alphaTest,
      part.skeleton.bones[0].uuid, ...part.bindMatrix.elements].join('/');
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key)!.push(part);
  });
  for (const parts of sets.values()) {
    if (parts.length < 2) continue;
    const geometry = mergeGeometries(parts.map(({ geometry: source, material }) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(source.index);
      for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
      const count = source.attributes.position.count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) material.color.toArray(colors, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.setAttribute('surfaceRoughness', new THREE.BufferAttribute(new Float32Array(count).fill(material.roughness), 1));
      return g;
    }));
    if (!geometry) continue;
    const first = parts[0];
    if (allowLod) {
      addCharacterRanges(geometry, parts);
      first.onBeforeRender = selectCharacterLod;
    }
    first.geometry = geometry;
    first.userData.ownedCharacterGeometry = true;
    const material = first.material;
    material.color.set(0xffffff);
    material.vertexColors = true;
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float surfaceRoughness; varying float vSurfaceRoughness;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurfaceRoughness = surfaceRoughness;');
      shader.fragmentShader = 'varying float vSurfaceRoughness;\n' +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurfaceRoughness;');
    };
    for (const part of parts.slice(1)) part.removeFromParent();
  }
}
