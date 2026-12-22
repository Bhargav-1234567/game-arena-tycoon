import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Scene, Vector3 } from 'three';
import { FirstPersonInterior } from '../../src/systems/FirstPersonInterior.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { UtilityAnnex } from '../../src/systems/UtilityAnnex.ts';
import { annexRooms } from '../../src/systems/UtilitySuite.ts';
import { EMPLOYEE_ROOM_X, serviceWing, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';

test('first-person shell covers the lounge and wing without blocking doors at any expansion', () => {
  const scene = new Scene(), original = new Group(), annex = new UtilityAnnex();
  scene.add(original);
  const preview = new FirstPersonInterior();
  const { doors } = serviceWing();
  for (const [stage, footprint] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const maxX = stage < 2 ? 13 : stage < 4 ? 15 : stage < 10 ? 19 : 21;
    const bounds = { ...footprint, maxX };
    const lobby = new ZonedLobby(true, true, bounds);
    const rooms = annexRooms(bounds, 5);
    annex.move(rooms.server, rooms.power, bounds, maxX === 13, 5);
    preview.render(scene, bounds, EMPLOYEE_ROOM_X, lobby, annex, [], () => {
      const shell = scene.getObjectByName('First-person interior')!;
      shell.updateMatrixWorld(true);
      function hit(x: number, y: number, z: number, dx: number, dy: number, dz: number, far = 1) {
        return new Raycaster(new Vector3(x, y, z), new Vector3(dx, dy, dz), 0, far)
          .intersectObject(shell).length > 0;
      }
      for (const [x, z] of [[0, -1], [bounds.minX + 1, bounds.minZ + 1], [maxX - 1, -2],
        [10, 5], [16, 5], [26, 6], [26, 1]]) {
        assert.ok(hit(x, 1.58, z, 0, 1, 0, 3), 'ceiling at stage ' + stage);
      }
      assert.ok(hit(0, 3.5, bounds.minZ + .5, 0, 0, -1));
      assert.ok(hit(bounds.minX + .5, 3.5, -2, -1, 0, 0));
      assert.ok(hit(maxX - .5, 1.58, -2, 1, 0, 0));
      assert.ok(hit(26.5, 1.58, 5, 1, 0, 0));
      assert.ok(hit(18.5, 1.58, 5, 1, 0, 0));
      for (const x of [-3, 5, 10, 16, 24]) assert.ok(hit(x, 3.5, 7.55, 0, 0, 1));
      const openings = [...lobby.portals, ...doors.map(x => ({ x, z: 2.1, axis: 'z' })),
        { x: 0, z: 8, axis: 'z' }];
      for (const { x, z, axis } of openings) {
        const dx = axis === 'x' ? 1 : 0, dz = 1 - dx;
        assert.equal(hit(x - dx * .4, 1.58, z - dz * .4, dx, 0, dz, .8), false);
        assert.ok(hit(x - dx * .4, 3.4, z - dz * .4, dx, 0, dz, .8));
      }
    });
    assert.deepEqual(scene.children, [original]);
    lobby.dispose();
  }
  preview.dispose();
});

test('a failed first-person frame cannot leave a ceiling in the isometric scene', () => {
  const preview = new FirstPersonInterior(), scene = new Scene();
  assert.throws(() => preview.render(scene, ZONED_ROOM_FOOTPRINTS[0], 8, undefined,
    new UtilityAnnex(), [], () => { throw Error('draw failed'); }), /draw failed/);
  assert.equal(scene.children.length, 0);
  preview.dispose();
});
