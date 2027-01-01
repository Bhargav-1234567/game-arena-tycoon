import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BranchBenchmark, drawCategory, guestBranch, profileDraw, type Branch } from '../../src/game/BranchBenchmark.ts';
import { maximizeZone } from '../../src/game/MaxZone.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';
import { newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import type { GameSaveState } from '../../src/services/SaveManager.ts';
import { StationOverview } from '../../src/systems/StationOverview.ts';
import { FacilityOverview } from '../../src/systems/FacilityOverview.ts';
import { FirstPersonInterior } from '../../src/systems/FirstPersonInterior.ts';
import { FirstPersonRooms } from '../../src/systems/FirstPersonRooms.ts';
import { LOBBY_PORTALS, loungeRooms, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { EquipmentGlow } from '../../src/systems/EquipmentGlow.ts';
import type { PlacementSystem } from '../../src/systems/PlacementSystem.ts';

test('one-frame profiling attributes actual renderer increments and restores hooks after errors', () => {
  const stats = { calls: 0, triangles: 0 };
  const original = () => { stats.calls++; stats.triangles += 36; };
  const renderer = { info: { render: stats }, renderBufferDirect: original } as unknown as THREE.WebGLRenderer;
  const scene = new THREE.Scene(), root = new THREE.Group(), child = new THREE.Mesh();
  root.add(child);
  const draw = () => renderer.renderBufferDirect(new THREE.Camera(), scene, child.geometry, child.material, child, null);
  const profile = profileDraw(renderer, new Map([[root, 'PCs']]), () => { draw(); draw(); });
  assert.deepEqual(profile.get('PCs'), { calls: 2, triangles: 72 });
  assert.throws(() => profileDraw(renderer, new Map(), () => { throw Error('interrupt'); }));
  assert.equal(renderer.renderBufferDirect, original);
});

test('seeded Max Zone equipment benchmark splits real overview batches and restores the full view', async t => {
  const save: GameSaveState = {
    version: 2, timestamp: 1000, economy: { cash: 400, reputation: 75, day: 2, timeMinutes: 800 },
    stations: [], facilities: [], receptions: [], objects: [], staff: [], expansionCount: 0,
    workshop: newWorkshopState(), infrastructure: newInfrastructureState(),
  };
  maximizeZone(save);
  const scene = new THREE.Scene(), arena = new THREE.Group(), glow = new EquipmentGlow();
  const camera = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 200);
  camera.position.set(40, 40, 28);
  camera.lookAt(0, 0, -12);
  const pcs = new StationOverview(scene), machines = new FacilityOverview(scene);
  const stations = new Map<string, GamingStation>(), facilities = new Map<string, FacilityEntity>();
  for (const s of save.stations) {
    const pc = new GamingStation(s.id, s.gridX, s.gridZ);
    if (s.premium) {
      pc.premium = s.premium;
      pc.refreshPremium();
    } else await pc.loadTiers(4, 4, 4, 4, 4, 4, 4, 4);
    pc.group.position.set(s.gridX, 0, s.gridZ);
    stations.set(s.id, pc);
    scene.add(pc.group);
  }
  for (const f of save.facilities) {
    if (!f.vrWing && !f.id.startsWith('arcade_')) continue;
    const item = new FacilityEntity(f.id, f.vrWing ? 'vr' : 'arcade', f.gridX, f.gridZ, 0, 5);
    if (f.vrEquipment) item.vrEquipment = f.vrEquipment;
    await item.build();
    item.group.position.set(f.gridX, 0, f.gridZ);
    facilities.set(item.id, item);
    scene.add(item.group);
  }
  const equipment = { stations, facilities, receptionDesks: new Map(), layoutRevision: 1 };
  const eyes = new THREE.PerspectiveCamera(70, 2.12, .045, 300);
  eyes.position.set(1, 1.58, 1.3);
  eyes.lookAt(8, 1, -9);
  eyes.updateMatrixWorld();
  const view = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse));
  const estimate = () => {
    scene.updateMatrixWorld(true);
    let meshes = 0, triangles = 0;
    scene.traverseVisible(node => {
      if (!(node instanceof THREE.Mesh) || (node.frustumCulled && !view.intersectsObject(node))) return;
      meshes++;
      const g = node.geometry;
      triangles += (g.index?.count ?? g.attributes.position.count) / 3 *
        (node instanceof THREE.InstancedMesh ? node.count : 1);
    });
    return { meshes, triangles };
  };
  const before = estimate();
  const rooms = new FirstPersonRooms();
  const bounds = { ...ZONED_ROOM_FOOTPRINTS.at(-1)!, maxX: 21 };
  const portals = [...LOBBY_PORTALS, ...loungeRooms(bounds).portals];
  const perspective = (draw: () => void) => pcs.render(eyes, stations,
    () => machines.render(10, facilities, draw, eyes, rooms.hiddenFacilities));
  perspective(() => {
    const after = estimate();
    t.diagnostic(JSON.stringify({ before, after }));
    assert.ok(after.meshes < before.meshes && after.triangles < before.triangles);
  });
  assert.throws(() => perspective(() => { throw Error('interrupt'); }), /interrupt/);
  assert.deepEqual(estimate(), before);
  const facing = (x: number, z: number) => {
    eyes.lookAt(x, 1.58, z);
    rooms.update(eyes, portals, 8, bounds);
    view.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse));
    let result = { meshes: 0, triangles: 0 };
    rooms.render({ ...equipment, decorObjects: [] }, [], arena, () => perspective(() => { result = estimate(); }));
    return result;
  };
  eyes.position.set(4, 1.58, -11);
  const straight = facing(-6, -11);
  perspective(() => assert.ok(straight.triangles <= estimate().triangles));
  // Angle away from the VR entrance so the opaque partition fills the view.
  const acrossWall = facing(-6, -16);
  perspective(() => {
    const unrestricted = estimate();
    t.diagnostic(JSON.stringify({ unrestricted, acrossWall }));
    assert.ok(acrossWall.triangles < unrestricted.triangles);
  });
  const turned = facing(10, -11);
  assert.ok(turned.triangles > 0);
  assert.deepEqual(facing(-6, -16), acrossWall);
  const probe = new BranchBenchmark();
  const guests = Array.from({ length: 100 }, (_, i) => ({ id: String(i), group: new THREE.Group() }));
  scene.add(arena, ...guests.map(g => g.group));
  const premium = [...stations.values()].find(pc => pc.premium)!;
  assert.equal(guestBranch({ ...guests[0], assignedStation: premium }), 'arena');
  const labels = new Map<THREE.Object3D, string>();
  for (const pc of stations.values()) labels.set(pc.group, pc.premium?.kind ?? 'PCs');
  for (const item of facilities.values()) labels.set(item.group, item.sport?.kind ?? item.type);
  const render = (branch?: Branch) => {
    const byCategory: Record<string, number> = {};
    probe.prepare(branch, equipment, guests, arena, glow.group, new THREE.Group(), false);
    glow.update(.01, equipment as unknown as PlacementSystem, 'night', branch && probe.filters[branch]);
    let meshes = 0, triangles = 0;
    probe.render(scene, {} as THREE.WebGLRenderer, false, () => {
      assert.equal(arena.visible, branch !== 'lounge');
      assert.equal(guests.filter(g => g.group.visible).length, probe.guests);
      pcs.render(camera, stations, () => machines.render(60, facilities, () => {
        scene.traverseVisible(node => {
          if (!(node instanceof THREE.Mesh)) return;
          meshes++;
          const g = node.geometry;
          const count = (g.index?.count ?? g.attributes.position.count) / 3 *
            (node instanceof THREE.InstancedMesh ? node.count : 1);
          triangles += count;
          const category = drawCategory(node, labels);
          byCategory[category] = (byCategory[category] ?? 0) + count;
        });
      }, camera));
    });
    assert.ok(arena.visible && guests.every(g => g.group.visible));
    return { meshes, triangles, byCategory, guests: probe.guests, glowPoints: glow.points.geometry.attributes.position.count };
  };
  const full = render(), lounge = render('lounge'), arenaOnly = render('arena');
  t.diagnostic(JSON.stringify({ stations: stations.size, facilities: facilities.size, full, lounge, arenaOnly }));
  assert.deepEqual(Object.keys(lounge.byCategory).sort(), ['PCs', 'vr']);
  assert.ok(arenaOnly.byCategory.console > 0 && arenaOnly.byCategory.stream > 0 && arenaOnly.byCategory.racing > 0);
  assert.ok(lounge.triangles > 0 && arenaOnly.triangles > 0);
  assert.equal(lounge.triangles + arenaOnly.triangles, full.triangles);
  assert.equal(lounge.glowPoints + arenaOnly.glowPoints, full.glowPoints);
  assert.equal(lounge.guests + arenaOnly.guests, 100);
  assert.deepEqual(render(), full);
});

test('first person keeps outdoor scenery through the entrance', () => {
  const interior = new FirstPersonInterior();
  const bounds = { minX: -10, maxX: 12, minZ: -10, maxZ: 8 };
  const camera = new THREE.PerspectiveCamera(70, 2, .045, 300);
  camera.position.set(0, 1.58, 0);
  camera.updateMatrixWorld();
  assert.equal(interior.canSeeStreet(camera, bounds), false);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  assert.equal(interior.canSeeStreet(camera, bounds), true);
  camera.position.z = 8;
  camera.rotation.y = 0;
  camera.updateMatrixWorld();
  assert.equal(interior.canSeeStreet(camera, bounds), true);
});
