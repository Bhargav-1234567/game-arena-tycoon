import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { InstancedMesh, Raycaster, Scene, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AssetManager } from '../../src/services/AssetManager.ts';
import { TournamentArenaScene } from '../../src/systems/TournamentArenaScene.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { arenaCommentary, ARENA_TRAVEL_SECONDS, ARENA_EQUIPMENT, arenaPhase, arenaScore } from '../../src/data/TournamentArena.ts';
import { renderTournamentDialog } from '../../src/ui/tournament/TournamentDialog.ts';

test('full indoor tournament with game rigs, simulated clock and a recording score canvas', async t => {
  const labels: string[] = [];
  const ctx = { fillRect() {}, measureText: () => ({ width: 300 }), save() {}, translate() {},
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
  arena.setEntranceRoute([]);
  assert.equal(arena.hasRoute, false);
  arena.setEntranceRoute([new Vector3(0, 0, 1), new Vector3(7, 0, -22.15)]);
  const tick = (dt: number) => {
    system.update(dt);
    arena.sync(system.arena, 21);
    arena.update(system.arena, .016);
    scene.updateMatrixWorld(true);
  };
  for (let level = 1; level < 5; level++) {
    system.upgradeArena();
    ARENA_EQUIPMENT.forEach((_, i) => system.upgradeArena(i));
    tick(0);
  }
  assert.ok(arena.hitTest(new Raycaster(new Vector3(7, 10, -30), new Vector3(0, -1, 0))));
  assert.ok(arena.hitTest(new Raycaster(new Vector3(20, 10, -30), new Vector3(0, -1, 0))));
  const dialog = () => renderTournamentDialog('upgrades', system.arena, 100, 100, false, 0, '', '');
  assert.doesNotMatch(dialog(), /data-world-action="arena-component-/);
  system.startArenaMatch();
  assert.throws(() => system.upgradeArena());
  const live = system.arena!.active!;
  tick(0);
  await Promise.all(loads);
  tick(.1);
  const [, crowd, confetti] = arena.group.children;
  const visible = () => crowd.children.filter(child => child.visible);
  assert.ok(arena.doorBusy);
  assert.equal(visible().length, 2);
  assert.ok(visible().every(child => child.position.z < -40));
  tick(1.3);
  assert.ok(arena.isDoorwayBusy());
  const anchors = () => visible().filter(child => child.name === 'Anchor' || child.name === 'Analyst');
  assert.equal(anchors().length, 2);
  assert.ok(anchors().every(child => child.position.z < -38));
  tick(ARENA_TRAVEL_SECONDS + 10.7);
  assert.equal(visible().length, live.attendance + 10);
  assert.equal(new Set(visible().map(child => child.position.toArray().join())).size, live.attendance + 10);
  assert.equal(arenaPhase(system.arena!), 'playing');
  assert.ok(anchors().every(child => child.position.x < -9 && child.position.y === .48));
  assert.equal(arenaCommentary(system.arena!)?.host, 0);
  tick(6);
  assert.equal(arenaCommentary(system.arena!)?.host, 1);
  assert.ok(labels.includes('ROUND 1 · BEST OF THREE'));
  tick(6);
  assert.equal(arenaScore(live).reduce((a, b) => a + b), 1);
  assert.ok(labels.includes('ROUND 2 · BEST OF THREE'));
  tick(live.remaining + .1);
  assert.equal(arenaPhase(system.arena!), 'celebration');
  assert.ok(labels.at(-1)?.includes(' WINS'));
  assert.ok(confetti.visible);
  const winner = arenaScore(live)[0] > arenaScore(live)[1] ? 0 : 1;
  assert.ok(arenaCommentary(system.arena!)?.line.startsWith(live.teams![winner].name));
  assert.ok(confetti instanceof InstancedMesh);
  assert.equal(confetti.geometry.type, 'PlaneGeometry');
  tick(1.5);
  const heights = Array.from({ length: confetti.count }, (_, i) => confetti.instanceMatrix.array[i * 16 + 13]);
  assert.ok(Math.max(...heights) > 4 && Math.min(...heights) < 2);
  tick(2.6);
  assert.ok(arena.doorBusy);
  assert.equal(confetti.visible, false);
  tick(14.8);
  assert.ok(visible().length);
  let passedGate = false;
  const returning = new Set<string>();
  for (let i = 0; i < ARENA_TRAVEL_SECONDS; i++) {
    tick(1);
    passedGate ||= arena.isDoorwayBusy();
    for (const host of anchors()) if (host.position.z < -38) returning.add(host.name);
  }
  assert.ok(passedGate);
  assert.equal(returning.size, 2);
  assert.equal(visible().length, 0);
  tick(.2);
  assert.equal(arenaPhase(system.arena!), 'ready');
  system.startArenaMatch();
  tick(.1);
  assert.equal(visible().length, 2);
});
