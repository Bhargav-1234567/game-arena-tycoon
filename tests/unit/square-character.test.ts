import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnimationMixer, Box3, Group, SkinnedMesh, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ORIGINAL_CHARACTERS } from '../../src/data/characters.ts';
import { applyCharacterAppearance, APPEARANCE_SLOTS, wardrobeFor } from '../../src/characters/CharacterAppearance.ts';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { batchCharacter, shareCharacterSkeleton } from '../../src/characters/CharacterBatch.ts';
import { characterStyle, attachCharacterStyle, releaseCharacterStyle, setCharacterStyle } from '../../src/characters/CharacterStyle.ts';
import { OriginalCharacterMotion } from '../../src/characters/OriginalCharacterMotion.ts';
import { GuestBatch } from '../../src/characters/GuestBatch.ts';
import { Scene, Vector3 } from 'three';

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

test('square crowd draws preserve animated world vertices, cull guests and release departed rigs', async () => {
  const scene = new Scene();
  const batch = new GuestBatch(scene);
  setCharacterStyle(scene, 'square');
  const { scene: template, animations } = await load(ORIGINAL_CHARACTERS[0].gamePath);
  applyCharacterAppearance(template, template.userData.customHuman.defaultAppearance);
  batchCharacter(template, true, true);
  const guests = Array.from({ length: 160 }, (_, i) => {
    const model = clone(template) as Group, group = new Group();
    shareCharacterSkeleton(model);
    attachCharacterStyle(model);
    group.add(model);
    scene.add(group);
    group.position.set(i % 20, .02, Math.floor(i / 20));
    group.rotation.y = .2 * i;
    const mixer = new AnimationMixer(model);
    mixer.clipAction(animations.find(clip => clip.name === (i % 2 ? 'Walk' : 'Gaming'))!).play();
    mixer.update(.17 * i);
    return { group, mixer, skin: visible(group)[0] };
  });
  function pages() {
    const result: SkinnedMesh[] = [];
    scene.traverseVisible(node => {
      if (node instanceof SkinnedMesh && node.name === 'Guest batch') result.push(node);
    });
    return result;
  }
  // Exercise the same mapped skin and UV path as mobile without a browser.
  const faces = Array.from({ length: 2 }, () => new Texture({ width: 256, height: 256 } as HTMLCanvasElement));
  guests.forEach(({ skin }, i) => { skin.material.map = faces[i % 2]; });
  const draws: number[][] = [];
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => ({ getContext: () => ({ drawImage: (_: unknown, x: number, y: number) => draws.push([x, y]) }) }),
  } });
  try {
    batch.render(guests, () => {
      assert.deepEqual(draws, [[0, 768], [256, 768]]);
      const first = pages().find(p => p.skeleton.bones[0] === guests[0].skin.skeleton.bones[0])!;
      const uv = first.geometry.attributes.uv;
      const original = guests[1].skin.geometry.attributes.uv;
      const base = guests[0].skin.geometry.attributes.position.count;
      for (let i = 0; i < original.count; i++) {
        assert.ok(Math.abs(uv.getX(base + i) * 4 - 1 - original.getX(i)) < 1e-6);
        assert.ok(Math.abs(uv.getY(base + i) * 4 - original.getY(i)) < 1e-6);
      }
    });
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  for (const dt of [.02, .23]) {
    for (const guest of guests) guest.mixer.update(dt);
    batch.render(guests, () => {
      scene.updateMatrixWorld(true);
      assert.equal(pages().length, 10);
      const page = pages().find(p => p.skeleton.bones[0] === guests[0].skin.skeleton.bones[0])!;
      let offset = 0;
      for (const { skin } of guests.slice(0, 16)) {
        assert.equal(skin.visible, false);
        for (let i = 0; i < skin.geometry.attributes.position.count; i += 23) {
          const a = skin.getVertexPosition(i, new Vector3()).applyMatrix4(skin.matrixWorld);
          const b = page.getVertexPosition(offset + i, new Vector3()).applyMatrix4(page.matrixWorld);
          assert.ok(a.distanceTo(b) < 1e-5);
        }
        offset += skin.geometry.attributes.position.count;
      }
    });
  }
  guests[2].group.visible = false;
  batch.render(guests, () => assert.equal(pages().reduce((n,p) => n + p.geometry.drawRange.count, 0), guests[0].skin.geometry.index!.count * 159));
  guests[2].group.visible = true;
  assert.throws(() => batch.render(guests, () => { throw Error('render interrupted'); }), /interrupted/);
  assert.ok(guests.every(g => g.skin.visible));
  for (const guest of guests.splice(16)) guest.group.removeFromParent();
  batch.render(guests, () => assert.equal(pages().length, 1));
  setCharacterStyle(scene, 'original');
  batch.render(guests, () => assert.equal(pages().length, 0));
  assert.equal(scene.getObjectByName('Guest batch'), undefined);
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

test('a real guest can discard and rebuild its rig without resetting its route or appearance', async t => {
  const { Customer } = await import('../../src/entities/Customer.ts');
  const { AssetManager } = await import('../../src/services/AssetManager.ts');
  const previous = characterStyle;
  setCharacterStyle(new Group(), 'square');
  t.after(() => setCharacterStyle(new Group(), previous));
  const path = ORIGINAL_CHARACTERS[0].gamePath;
  const { scene, animations } = await load(path);
  t.mock.method(AssetManager.getInstance(), 'loadRequiredModel', async () => {
    const group = clone(scene) as Group;
    group.userData.animations = animations;
    return group;
  });
  const guest = new Customer('traveller');
  await guest.build(new Vector3(),path);
  guest.setWaypoints([new Vector3(10,0,0)],'WALKING_TO_ENTRANCE');
  const first = visible(guest.group)[0];
  const colors = first.geometry.getAttribute('color').array.slice();
  for (let trip=0;trip<2;trip++) {
    guest.unloadVisual();
    assert.equal(guest.group.children.length,0);
    guest.update(.2,undefined,.2,true);
    const position = guest.group.position.clone();
    await guest.restoreVisual();
    assert.deepEqual(guest.group.position,position);
    const skin = visible(guest.group)[0];
    assert.notEqual(skin,first);
    assert.deepEqual(skin.geometry.getAttribute('color').array,colors);
    guest.update(.1);
    assert.ok(guest.group.position.x > position.x);
  }
  guest.dispose();
});
