import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3, Group, SkinnedMesh, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ORIGINAL_CHARACTERS } from '../../src/data/characters.ts';
import { applyCharacterAppearance, APPEARANCE_SLOTS, wardrobeFor } from '../../src/characters/CharacterAppearance.ts';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { batchCharacter, shareCharacterSkeleton } from '../../src/characters/CharacterBatch.ts';
import { attachCharacterStyle, releaseCharacterStyle, setCharacterStyle } from '../../src/characters/CharacterStyle.ts';
import { OriginalCharacterMotion } from '../../src/characters/OriginalCharacterMotion.ts';

const loader = new GLTFLoader().register(() => ({ name: 'test-texture', loadTexture: async () => new Texture() }));
function load(path: string) {
  return loader.parseAsync(Uint8Array.from(readFileSync('public' + path)).buffer, '');
}
function visible(root: Group) {
  const parts: SkinnedMesh[] = [];
  root.traverseVisible(node => { if (node instanceof SkinnedMesh) parts.push(node); });
  return parts;
}

test('switching all six live rigs preserves pose, outfit, animation time and original geometry', async () => {
  for (const character of ORIGINAL_CHARACTERS) {
    const { scene, animations } = await load(character.gamePath);
    const group = new Group();
    group.add(scene);
    setCharacterStyle(group, 'original');
    const look = scene.userData.customHuman.defaultAppearance;
    applyCharacterAppearance(scene, look);
    batchCharacter(scene);
    const original = visible(scene);
    const skeleton = original[0].skeleton;
    const mixer = new AnimationMixer(scene);
    const rig = new OriginalCharacterMotion(scene, group);
    const walk = mixer.clipAction(animations.find(a => a.name === 'Walk')!).play();
    mixer.update(.37);
    const pose = skeleton.bones.map(b => b.quaternion.toArray());
    setCharacterStyle(group, 'square');
    const [square] = visible(scene);
    assert.equal(visible(scene).length, 1);
    assert.equal(square.skeleton, skeleton);
    assert.ok(square.geometry.index!.count / 3 < 600);
    assert.equal(walk.time, .37);
    assert.deepEqual(skeleton.bones.map(b => b.quaternion.toArray()), pose);
    assert.deepEqual(scene.userData.appearance, look);
    for (const clip of animations) {
      mixer.stopAllAction();
      mixer.clipAction(clip).play();
      mixer.update(clip.duration * .5);
      group.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(square, true);
      assert.ok(bounds.max.y > .5 && bounds.max.y < 2.5 && bounds.min.y > -.5, character.id + ' ' + clip.name);
    }
    for (const activity of ['racing', 'pool', 'hockey', 'hoops', 'dance', 'boxing', 'claw']) {
      rig.recreationPose(activity, 1.7, false, .4);
      group.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(square, true);
      assert.ok(Number.isFinite(bounds.max.y), activity);
      rig.restoreAnimationPose();
    }
    rig.fit(1);
    rig.premiumActivity(true, 4, 1);
    rig.restoreAnimationPose();
    rig.premiumActivity(false, 4, 1);
    rig.restoreAnimationPose();
    rig.useVR(2, 0);
    rig.hideVRGear();
    setCharacterStyle(group, 'original');
    assert.equal(square.parent, null);
    assert.deepEqual(visible(scene), original);
  }
});

test('square spawns and studio wardrobe edits survive repeat switches', async () => {
  const group = new Group();
  setCharacterStyle(group, 'square');
  try {
    for (const id of ['anaya', 'aarav']) {
      const character = ORIGINAL_CHARACTERS.find(c => c.id === id)!;
      const { scene } = await load(character.path);
      group.add(scene);
      const wardrobe = wardrobeFor(character.gender);
      for (const slot of APPEARANCE_SLOTS) for (const value of wardrobe[slot]) {
        const look = { ...scene.userData.customHuman.defaultAppearance, [slot]: value };
        applyCharacterAppearance(scene, look);
        attachCharacterStyle(scene);
        assert.equal(visible(scene).length, 1);
        assert.equal(visible(scene)[0].name, 'Square character');
        assert.equal(scene.userData.appearance[slot], value);
        releaseCharacterStyle(scene);
      }
      batchCharacter(scene);
      assert.equal(visible(scene)[0].name, 'Square character');
      group.visible = false;
      setCharacterStyle(group, 'original');
      group.visible = true;
      assert.ok(visible(scene).length > 1);
      setCharacterStyle(group, 'square');
      assert.equal(visible(scene).length, 1);
    }
  } finally {
    setCharacterStyle(group, 'original');
  }
});

test('arena clones have independent square skins and keep the shared template intact', async () => {
  const { scene: template } = await load(ORIGINAL_CHARACTERS[0].gamePath);
  applyCharacterAppearance(template, template.userData.customHuman.defaultAppearance);
  batchCharacter(template, true, true);
  const arena = new Group();
  setCharacterStyle(arena, 'square');
  try {
    const visitors = [clone(template), clone(template)] as Group[];
    for (const actor of visitors) {
      shareCharacterSkeleton(actor);
      attachCharacterStyle(actor);
      arena.add(actor);
      assert.equal(visible(actor).length, 1);
    }
    const [a, b] = visitors.map(actor => visible(actor)[0]);
    assert.notEqual(a.skeleton, b.skeleton);
    assert.notEqual(a.geometry, b.geometry);
    assert.equal(template.getObjectByName('Square character'), undefined);
    setCharacterStyle(arena, 'original');
    for (const actor of visitors) assert.equal(visible(actor)[0].geometry, visible(template)[0].geometry);
  } finally {
    setCharacterStyle(arena, 'original');
  }
});
