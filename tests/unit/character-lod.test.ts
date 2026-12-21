import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, OrthographicCamera, SkinnedMesh, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ORIGINAL_CHARACTERS } from '../../src/data/characters.ts';
import { applyCharacterAppearance } from '../../src/characters/CharacterAppearance.ts';
import { setCharacterStyle } from '../../src/characters/CharacterStyle.ts';
import { batchCharacter } from '../../src/characters/CharacterBatch.ts';
import { prepareCharacterLod } from '../../src/characters/CharacterLod.ts';

test('character zoom changes only triangle ranges, retaining the rig, pose and original close view', async () => {
  const loader = new GLTFLoader().register(() => ({
    name: 'test-texture', loadTexture: async () => new Texture(),
  }));
  for (const character of ORIGINAL_CHARACTERS) {
    const data = Uint8Array.from(readFileSync('public' + character.gamePath));
    const { scene, animations } = await loader.parseAsync(data.buffer, '');
    await prepareCharacterLod(scene);
    applyCharacterAppearance(scene, scene.userData.customHuman.defaultAppearance);
    const player = character.role === 'receptionist';
    const protectedTriangles = new Set<string>();
    const triangleKey = (mesh: SkinnedMesh, i: number) => [0, 1, 2].flatMap(k => {
      const vertex = mesh.geometry.index!.getX(i + k);
      const p = mesh.geometry.attributes.position;
      return [p.getX(vertex), p.getY(vertex), p.getZ(vertex)];
    }).join(',');
    let original = 0;
    scene.traverseVisible(node => {
      if (!(node instanceof SkinnedMesh)) return;
      original += node.geometry.index!.count;
      if (!Array.isArray(node.material) && node.material.name === 'Hair') return;
      for (let i = 0; i < node.geometry.index!.count; i += 3) protectedTriangles.add(triangleKey(node, i));
    });
    setCharacterStyle(scene, 'original');
    batchCharacter(scene, !player);
    const skeletons = new Set();
    scene.traverseVisible(node => {
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
    });
    assert.equal(skeletons.size, 1, 'all outfit pieces share one bone palette per actor');
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(animations.find(clip => clip.name === 'Walk')!).play();
    mixer.update(.37);
    const camera = new OrthographicCamera();
    const counts = [7, 18, 60, 7].map(height => {
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      let count = 0;
      const triangles = new Set<string>();
      scene.traverseVisible(node => {
        if (!(node instanceof SkinnedMesh)) return;
        const g = node.geometry;
        const bones = node.skeleton.bones.map(bone => bone.quaternion.clone());
        node.onBeforeRender(null!, scene, camera, g, node.material, null!);
        assert.ok(node.skeleton.bones.every((bone, i) => bone.quaternion.equals(bones[i])));
        const size = Math.min(g.drawRange.count, g.index!.count);
        for (let i = g.drawRange.start; i < g.drawRange.start + size; i++) {
          assert.ok(g.index!.getX(i) < g.attributes.skinWeight.count);
        }
        count += size;
        for (let i = g.drawRange.start; i < g.drawRange.start + size; i += 3) triangles.add(triangleKey(node, i));
      });
      for (const triangle of protectedTriangles) assert.ok(triangles.has(triangle),
        'body, clothing, facial and accessory triangles must survive every detail level');
      return count;
    });
    assert.equal(counts[0], original);
    assert.equal(counts[3], original);
    if (player) assert.ok(counts.every(n => n === original));
    else assert.ok(original >= counts[1] && counts[1] >= counts[2] && counts[2] > 0);
    assert.equal(mixer.time, .37);
  }
});
