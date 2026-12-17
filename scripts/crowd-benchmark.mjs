// Seeded CPU fixture. Run from repository root with node --experimental-strip-types scripts/crowd-benchmark.mjs
import assert from 'node:assert/strict';
import { ZONED_ROOM_FOOTPRINTS } from '../src/data/world-layout.ts';
let reference;
import { readFileSync } from 'node:fs';
import { Scene, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AssetManager, attachClips } from '../src/services/AssetManager.ts';
import { CustomerSystem } from '../src/systems/CustomerSystem.ts';
import { GridSystem } from '../src/systems/GridSystem.ts';
import { EconomySystem } from '../src/systems/EconomySystem.ts';
import { PlacementSystem } from '../src/systems/PlacementSystem.ts';
import { ZonedLobby } from '../src/systems/ZonedLobby.ts';
import { GamingStation } from '../src/entities/GamingStation.ts';
import { ReceptionDesk } from '../src/entities/ReceptionDesk.ts';
import { CUSTOMER_CHARACTERS } from '../src/data/characters.ts';
const mgr = AssetManager.getInstance();
const models = new Map();
for (const c of CUSTOMER_CHARACTERS) {
  const loader = new GLTFLoader().register(() => ({ name: 'test-texture', loadTexture: async () => new Texture() }));
  const gltf = await loader.parseAsync(Uint8Array.from(readFileSync('public' + c.gamePath)).buffer, '');
  models.set(c.gamePath, gltf);
}
const pct = (a, p) => +a.sort((x, y) => x - y)[Math.floor(a.length * p)].toFixed(3);
for (const [n, expanded] of [[3, false], [9, false], [18, true]])
  for (const legacy of [true, false]) {
    for (const [path, gltf] of models) {
      delete gltf.scene.userData.animations;
      if (legacy)
        gltf.scene.userData.animations = gltf.animations;
      else
        attachClips(gltf.scene, gltf.animations);
      mgr.cache.set(path, gltf.scene);
    }
    let seed = 123;
    Math.random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
    const scene = new Scene(), grid = new GridSystem(), e = new EconomySystem(), p = new PlacementSystem(scene, grid, e), c = p.collisionSystem;
    const bounds = ZONED_ROOM_FOOTPRINTS[expanded ? ZONED_ROOM_FOOTPRINTS.length - 1 : 0];
    const { minX, maxX, minZ, maxZ } = bounds;
    grid.setZoneUnlocked(minX, maxX - 1, minZ, maxZ - 1);
    c.setRoomBounds(minX + .2, maxX - .2, minZ + .2, maxZ - .2);
    c.fixedObstacles = new ZonedLobby(true, true, bounds).obstacles;
    const d = new ReceptionDesk('desk', -3, 5, 1);
    d.group.position.set(-1.5, 0, 6.5);
    d.group.rotation.y = Math.PI / 2;
    p.receptionDesks.set(d.id, d);
    for (const z of expanded ? [-2, -6, -10, -14] : [-2])
      for (const x of expanded ? [2, 4, 6, 8, 10, 12] : [2, 4]) {
        const pc = new GamingStation('pc' + x + '_' + z, x, z, 0);
        pc.group.position.set(x + 1, 0, z + .5);
        pc.updateLayout();
        p.stations.set(pc.id, pc);
      }
    const g = new CustomerSystem(scene, p, e);
    g.getSpawnInterval = () => Infinity;
    let queries = 0, builds = 0;
    const q = c.createNavigationQuery.bind(c), geo = p.getPlacedGeometries.bind(p);
    p.getPlacedGeometries = () => { builds++; return geo(); };
    c.createNavigationQuery = (...args) => { queries++; return q(...args); };
    const spawn = [], times = [], walk = [], wait = [];
    for (let frame = 0; frame < 1800; frame++) {
      if (frame % 29 === 0 && frame / 29 < n) {
        const t = performance.now();
        await g.spawnBusPassenger(frame / 29);
        spawn.push(performance.now() - t);
        if (legacy) {
          const actor = [...g.customers.values()].at(-1);
          const update = actor.update.bind(actor);
          actor.update = dt => update(dt);
        }
      }
      const t = performance.now();
      g.update(1 / 60);
      g.activities();
      scene.updateMatrixWorld();
      const dt = performance.now() - t;
      times.push(dt);
      if (frame >= 270 && frame < 450)
        walk.push(dt);
      if (frame > 1200)
        wait.push(dt);
    }
    const trace = [...g.customers.values()].map(a => [a.state, ...a.group.position.toArray()]);
    if (legacy)
      reference = trace;
    else
      assert.deepEqual(trace, reference);
    let meshes = 0, tri = 0, hidden = 0;
    scene.traverseVisible(m => { if (m.isMesh) {
      meshes++;
      tri += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
    } });
    scene.traverse(m => { if (m.isMesh)
      hidden++; });
    console.log({ n, expanded, legacy, meshes, tri, all: hidden, queries, builds, spawn: n ? pct(spawn, .5) : 0, walk: pct(walk, .5), wait: pct(wait, .5), p95: pct(times, .95), p99: pct(times, .99), max: pct(times, .9999) });
  }
