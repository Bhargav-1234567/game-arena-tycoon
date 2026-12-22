import test from 'node:test';
import assert from 'node:assert/strict';
import { InstancedMesh, Mesh, OrthographicCamera, Scene } from 'three';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { StationOverview } from '../../src/systems/StationOverview.ts';
import { buildStationModel } from '../../src/entities/StationModels.ts';

function count(scene: Scene) {
  let meshes = 0, triangles = 0, versions = 0;
  scene.traverseVisible(node => {
    if (!(node instanceof Mesh)) return;
    meshes++;
    const g = node.geometry;
    triangles += (g.index?.count ?? g.attributes.position.count) / 3 *
      (node instanceof InstancedMesh ? node.count : 1);
    if (node instanceof InstancedMesh) versions += node.instanceMatrix.version;
  });
  return { meshes, triangles, versions };
}

test('max zone PCs share wide-view draws and restore original models after rendering', async t => {
  const scene = new Scene(), stations = new Map<string, GamingStation>();
  const overview = new StationOverview(scene);
  const camera = new OrthographicCamera(-28, 28, 18, -18, .1, 150);
  camera.position.set(31, 24, 13);
  camera.lookAt(10, 0, -6);
  for (let z = -2; z >= -11; z -= 3) {
    for (let x = z <= -8 ? 4 : 2; x + 2 <= 19; x += 2) {
      const station = new GamingStation(x + ',' + z, x, z);
      await station.loadTiers(4, 4, 4, 4, 4, 4, 4, 4);
      station.group.position.set(x, 0, z);
      scene.add(station.group);
      stations.set(station.id, station);
    }
  }
  const before = count(scene);
  let wide = before;
  overview.render(camera, stations, () => { wide = count(scene); });
  t.diagnostic(JSON.stringify({ pcs: stations.size, before, wide }));
  assert.ok(wide.meshes < before.meshes / 10);
  assert.ok(wide.triangles < before.triangles / 2 && wide.triangles > 0);
  assert.deepEqual(count(scene), before);
  camera.zoom = 1.21;
  camera.updateProjectionMatrix();
  let medium = before;
  overview.render(camera, stations, () => { medium = count(scene); });
  t.diagnostic(JSON.stringify({ medium }));
  assert.ok(wide.triangles < medium.triangles / 2);
  assert.ok(wide.meshes < medium.meshes);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  overview.render(camera, stations, () => {
    assert.deepEqual(count(scene), wide);
    scene.traverseVisible(node => {
      if (node instanceof InstancedMesh) assert.equal(node.count, stations.size);
    });
  });
  const first = stations.get('2,-2')!;
  first.setSelected(true);
  overview.render(camera, stations, () => assert.ok(first.group.children.every(c => c.visible)));
  first.setSelected(false);
  assert.throws(() => overview.render(camera, stations, () => { throw Error('draw failed'); }), /draw failed/);
  assert.deepEqual(count(scene), before);
  camera.zoom = 4;
  camera.updateProjectionMatrix();
  overview.render(camera, stations, () => assert.deepEqual(count(scene), before));
});

test('far battle station keeps every component at all upgrade tiers', () => {
  for (let level = 1; level <= 4; level++) {
    let medium = 0, far = 0;
    for (const part of ['desk', 'chair', 'pc', 'monitor', 'keyboard', 'mouse', 'speaker', 'headphones']) {
      const id = 'builtin:station-' + part + '-' + level;
      const scene = new Scene();
      scene.add(buildStationModel(id, 'medium'));
      const current = count(scene).triangles;
      scene.clear();
      scene.add(buildStationModel(id, 'far'));
      const reduced = count(scene).triangles;
      assert.ok(reduced > 0 && reduced <= current, id);
      medium += current;
      far += reduced;
    }
    assert.ok(far < medium * .65, 'tier ' + level);
  }
});
