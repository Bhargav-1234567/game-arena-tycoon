import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { InstancedMesh, Raycaster, Scene, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AssetManager } from '../../src/services/AssetManager.ts';
import { hallEntrances, hallPads, audienceShift } from '../../src/data/HallLayout.ts';
import { TournamentArenaScene } from '../../src/systems/TournamentArenaScene.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { arenaCommentary, showPhase, ARENA_EQUIPMENT, arenaPhase, arenaScore } from '../../src/data/TournamentArena.ts';
import { renderTournamentDialog } from '../../src/ui/tournament/TournamentDialog.ts';

test('full indoor tournament with game rigs, simulated clock and a recording score canvas', async t => {
  const labels: string[] = [];
  const ctx = { clearRect() {}, beginPath() {}, roundRect() {}, fill() {}, setLineDash() {}, stroke() {},
    createRadialGradient: () => ({addColorStop() {}}), fillRect() {}, measureText: () => ({ width: 300 }), save() {}, translate() {},
    scale() {}, restore() {}, fillText: (text: string) => labels.push(text) };
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  const loads: Promise<unknown>[] = [];
  t.mock.method(AssetManager.getInstance(), 'loadRequiredModel', (path: string) => {
    const bytes = readFileSync('public' + path);
    // Keep real meshes, skeletons and clips. Node has no browser image decoder.
    const loader = new GLTFLoader().register(() => ({
      name: 'test-texture', loadTexture: async () => new Texture(),
    }));
    const loaded = loader.parseAsync(Uint8Array.from(bytes).buffer, '').then(gltf => {
      gltf.scene.userData.animations = gltf.animations;
      return gltf.scene;
    });
    loads.push(loaded);
    return loaded;
  });
  const system = new NeighborhoodSystem();
  system.getPlayerLevel = () => 100;
  system.getReputation = () => 100;
  system.getCash = () => 1000000;
  system.persist = () => true;
  system.buildArena();
  const scene = new Scene();
  const arena = new TournamentArenaScene(scene);
  arena.sync(system.arena!);
  const cash = new PhysicalCash(scene, new EconomySystem(), 'arena');
  const [x, z] = hallPads(1)[9];
  cash.setPads([{ id: 'hall_9', x, z, size: 1.46, fixedUtility: true, label: ARENA_EQUIPMENT[9].name,
    icon: '★', price: 425, complete() {} }]);
  scene.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(x, .1, z), new Vector3(0, -1, 0));
  const runner = ray.intersectObject(arena.fixtures, true)[0];
  const pad = ray.intersectObjects(scene.children, false).find(hit => hit.object.position.x === x && hit.object.position.z === z);
  assert.ok(pad && runner && pad.point.y > runner.point.y, 'entrance price must sit above the runner');
  cash.dispose();
  const player = new Vector3(7,0,8);
  const tick = async (seconds: number) => {
    system.update(seconds);
    for (let i=0;i<14;i++) {
      arena.update(system.arena!, .016, player);
      await Promise.all(loads);
      await Promise.resolve();
    }
  };
  for (let i=0;i<4;i++) system.upgradeArena();
  ARENA_EQUIPMENT.forEach((_,i) => {
    if (i>=8) system.upgradeArena(i,true);
  });
  const upgrades = (index?:number) => renderTournamentDialog('upgrades', system.arena, 100, 100, false, 0, '', '', [], index);
  const pads=hallPads(system.arena!.level);
  const [vx,vz]=hallEntrances(system.arena!.level).vip;
  for (let level=1;level<=5;level++) {
    arena.sync(system.arena!);
    scene.updateMatrixWorld(true);
    for (const [index,z] of [[11,pads[11][1]],[12,pads[12][1]]]) {
      const kiosk = new Raycaster(new Vector3(.54,10,z),new Vector3(0,-1,0));
      assert.equal(arena.itemAt(kiosk,system.arena!),index);
    }
    const carpet=arena.fixtures.getObjectByName('VIP carpet '+level);
    assert.ok(carpet);
    const vipHit=new Raycaster(new Vector3(vx,10,vz-2),new Vector3(0,-1,0));
    assert.equal(arena.itemAt(vipHit,system.arena!),13);
    const sliders=arena.fixtures.children.filter(child=>child.name==='hallSlider');
    assert.equal(sliders.length,10);
    const closed=sliders[4].position.x;
    arena.update(system.arena!, .1, new Vector3(vx,0,vz));
    assert.ok(sliders[4].position.x<closed);
    arena.update(system.arena!, .1, player);
    assert.equal(sliders[4].position.x,closed);
    assert.ok(upgrades(11).includes(level===5 ? 'Max level' : 'arena-component-11'));
    assert.doesNotMatch(upgrades(11),/Drink kiosk|Arena expansion|VIP lounge/);
    assert.doesNotMatch(upgrades(),/arena-component-/);
    assert.match(upgrades(0),/Player desks/);
    assert.match(upgrades(2),/Competition PCs/);
    assert.match(upgrades(0),new RegExp((2+level*2)+' installed PCs'));
    assert.doesNotMatch(upgrades(1),/VIP lounge/);
    assert.match(upgrades(13),/VIP lounge/);
    assert.equal(arena.itemAt(new Raycaster(new Vector3(18,10,pads[10][1]),new Vector3(0,-1,0)),system.arena!),10);
    if (level<5) ARENA_EQUIPMENT.forEach((_,i) => system.upgradeArena(i));
  }
  await tick(0);
  assert.equal(arena.visibleCount,2);
  const trapped = new Vector3(.54,0,pads[11][1]);
  const query = arena.createNavigationQuery();
  assert.ok(query(trapped,trapped));
  arena.clearFootprint(trapped);
  assert.equal(query(trapped,trapped),false);
  scene.updateMatrixWorld(true);
  assert.equal(arena.itemAt(new Raycaster(new Vector3(10, 10, -4.6-audienceShift(system.arena!.level)),new Vector3(0,-1,0)),system.arena!),8);
  assert.doesNotMatch(renderTournamentDialog('upgrades', system.arena, 100, 100, false, 0, '', ''), /data-world-action="arena-component-/);
  system.startArenaMatch();
  assert.throws(()=>system.upgradeArena());
  await tick(38);
  assert.equal(arena.visibleCount,system.arena!.active!.attendance+2);
  await tick(32);
  assert.ok(arenaCommentary(system.arena!));
  await tick(115);
  assert.equal(arenaPhase(system.arena!),'playing');
  assert.ok(scene.getObjectByName('Floor official')?.getObjectByName('Official headset'));
  assert.ok(arena.visibleCount>=system.arena!.active!.attendance+8);
  await tick(191);
  assert.equal(Math.max(...arenaScore(system.arena!.last!)),2);
  assert.ok(labels.some(label=>label.includes('WINS')));
  const confetti = arena.group.children.find(c=>c instanceof InstancedMesh) as InstancedMesh;
  assert.ok(confetti.visible);
  await tick(20);
  assert.ok(confetti.visible);
  assert.ok(arenaCommentary(system.arena!));
  await tick(40);
  assert.equal(arenaPhase(system.arena!),'exit');
  await tick(25);
  assert.match(showPhase(system.arena!),/clean/i);
  assert.equal(arena.visibleCount,4);
  await tick(19);
  assert.equal(arenaPhase(system.arena!),'ready');
  assert.equal(arena.visibleCount,2);
  arena.dispose();
  assert.equal(scene.children.length,0);
});
