import test from 'node:test';
import assert from 'node:assert/strict';
import { InstancedMesh, Matrix4, Mesh, Scene, OrthographicCamera } from 'three';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { FacilityOverview } from '../../src/systems/FacilityOverview.ts';
import { VR_EQUIPMENT, VR_MAX_SYSTEMS } from '../../src/data/VRRoom.ts';
import { recreationSlots } from '../../src/data/Recreation.ts';

function measure(scene: Scene) {
  let draws = 0, triangles = 0;
  const copies: InstancedMesh[] = [];
  scene.traverseVisible(node => {
    if (!(node instanceof Mesh) || !node.material.visible) return;
    draws++;
    if (node instanceof InstancedMesh) copies.push(node);
    const g = node.geometry;
    triangles += (g.index?.count ?? g.attributes.position.count) / 3 * (node instanceof InstancedMesh ? node.count : 1);
  });
  return { draws, triangles, copies };
}

test('wide view shares fixed meshes while retaining VR movement, selection and upgrades', async () => {
  const scene = new Scene(), overview = new FacilityOverview(scene);
  const machines = new Map<string, FacilityEntity>();
  for (let i = 0; i < VR_MAX_SYSTEMS; i++) {
    const booth = new FacilityEntity('vr-' + i, 'vr', i, 0, i % 4, 5);
    booth.vrEquipment = VR_EQUIPMENT.map(() => 4);
    await booth.build();
    booth.group.position.x = i * 3;
    machines.set(booth.id, booth);
    scene.add(booth.group);
  }
  const first = machines.get('vr-0')!;
  first.setSelected(true);
  first.animateVRTreadmill(2);
  const before = measure(scene);
  overview.render(24, machines, () => assert.equal(measure(scene).triangles, before.triangles));
  overview.render(53, machines, () => {
    const wide = measure(scene);
    assert.ok(wide.draws < before.draws / 3);
    assert.ok(wide.triangles > 0 && wide.triangles < before.triangles / 2);
    assert.ok(wide.copies.every(m => m.count === VR_MAX_SYSTEMS));
    const indicator = first.group.getObjectByName('VR motion indicator')!;
    assert.equal(indicator.rotation.y, 3);
    assert.ok(indicator.children[0].visible);
    assert.ok(first.group.children.some(o => o instanceof Mesh && o.visible && o.material.opacity === .9));
  });
  assert.deepEqual(measure(scene), before);
  first.upgradeVRComponent(0, () => true);
  const upgraded = measure(scene);
  overview.render(24, machines, () => assert.equal(measure(scene).triangles, upgraded.triangles));
  overview.render(53, machines, () => {
    const wide = measure(scene);
    assert.ok(wide.triangles > 0 && wide.triangles < upgraded.triangles / 2);
    assert.ok(wide.copies.every(m => m.count === VR_MAX_SYSTEMS - 1));
  });
  assert.throws(() => overview.render(53, machines, () => { throw Error('interrupted'); }), /interrupted/);
  overview.render(8, machines, () => assert.deepEqual(measure(scene), upgraded));
});

test('recreation overview preserves live transforms, glass and close geometry', async t => {
  const scene = new Scene(), overview = new FacilityOverview(scene);
  const machines = new Map<string, FacilityEntity>();
  for (const { id, x, z } of recreationSlots.values()) {
    const item = new FacilityEntity(id, 'arcade', x, z, 0, 5);
    await item.build();
    item.group.position.set(x, 0, z);
    scene.add(item.group);
    machines.set(id, item);
  }
  const before = measure(scene);
  overview.render(23, machines, () => assert.equal(measure(scene).triangles, before.triangles));
  for (const time of [.12, .78]) {
    const controls: Mesh[] = [];
    for (const item of machines.values()) {
      item.animateGame(time);
      item.group.updateMatrixWorld(true);
      item.overviewModel!.traverseVisible(node => {
        if (node instanceof Mesh && !node.material.transparent && node.name !== 'Fixed cabinet') controls.push(node);
      });
    }
    overview.render(50, machines, () => {
      const wide = measure(scene);
      if (time === .12) t.diagnostic(JSON.stringify({ before, draws: wide.draws, triangles: wide.triangles }));
      assert.ok(wide.draws < before.draws / 2);
      assert.ok(wide.triangles < before.triangles);
      for (const batch of wide.copies.filter(m => m.name === 'Recreation controls')) {
        const source = controls.filter(part => part.geometry === batch.geometry);
        assert.equal(batch.count, source.length);
        source.forEach((part, i) => {
          const matrix = new Matrix4();
          batch.getMatrixAt(i, matrix);
          assert.deepEqual(matrix.elements, part.matrixWorld.elements.map(Math.fround));
        });
      }
    });
    assert.deepEqual(measure(scene), before);
  }
});

test('matching vending models follow placement, visibility and product changes', async () => {
  const scene = new Scene(), overview = new FacilityOverview(scene);
  const machines = new Map<string, FacilityEntity>();
  for (const id of ['a', 'b', 'c']) {
    const machine = new FacilityEntity(id, 'vending', 0, 0, 0, 5, id === 'c' ? 'food' : 'drink');
    await machine.build();
    machines.set(id, machine);
    scene.add(machine.group);
  }
  const second = machines.get('b')!;
  const before = measure(scene);
  for (const x of [2, 9]) {
    second.group.position.x = x;
    overview.render(53, machines, () => {
      const wide = measure(scene);
      assert.equal(wide.triangles, before.triangles);
      assert.ok(wide.copies.length);
      const a = new Matrix4(), b = new Matrix4();
      for (const mesh of wide.copies) {
        assert.equal(mesh.count, 2);
        mesh.getMatrixAt(0, a);
        mesh.getMatrixAt(1, b);
        assert.ok(Math.abs(b.elements[12] - a.elements[12] - x) < .0001);
      }
    });
  }
  const camera = new OrthographicCamera(-3, 3, 4, -4, .1, 50);
  camera.position.z = 10;
  overview.render(53, machines, () => {
    const copies = measure(scene).copies;
    assert.ok(copies.length && copies.every(mesh => mesh.count === 1));
  }, camera);
  camera.position.x = 25;
  overview.render(53, machines, () => assert.equal(measure(scene).copies.length, 0), camera);
  overview.render(53, machines, () => assert.ok(measure(scene).copies.every(mesh => mesh.count === 2)));
  second.group.visible = false;
  overview.render(53, machines, () => assert.equal(measure(scene).copies.length, 0));
});
