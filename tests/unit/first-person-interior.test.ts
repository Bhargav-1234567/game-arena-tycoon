import test from 'node:test';
import { GLASS_WALL_CONFIG, USE_LEGACY_GLASS } from '../../src/data/GlassWallConfig.ts';
import assert from 'node:assert/strict';
import { FirstPersonRooms } from '../../src/systems/FirstPersonRooms.ts';
import { PerspectiveCamera, Group, Raycaster, Scene, Vector3 } from 'three';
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
    annex.group.updateMatrixWorld(true);
    // Sample the exposed end of the cross wall and both sides of its outside corner.
    const xEdge = maxX - .16, zEdge = annex.entrance!.minZ;
    for (const [y, color] of [[.82, 0xe6a2ff], [.45, 0x665b64]]) {
      for (const offset of [-.005, .004, .08, .158, .17]) {
        const ray = new Raycaster(new Vector3(xEdge - .2, y, zEdge + offset), new Vector3(1, 0, 0), 0, .3);
        if (offset < .17) assert.equal(ray.intersectObject(annex.group)[0]?.object.material.color.getHex(), color);
        const face = new Raycaster(new Vector3(xEdge + offset, y, zEdge + .4), new Vector3(0, 0, -1), 0, .3);
        assert.equal(face.intersectObject(annex.group)[0]?.object.material.color.getHex(), color);
      }
    }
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
      for (const panel of lobby.obstacles) {
        if (panel.type !== 'wall' || panel.opaqueHeight !== .5) continue;
        const x = (panel.minX + panel.maxX) / 2, z = (panel.minZ + panel.maxZ) / 2;
        if (x === EMPLOYEE_ROOM_X) continue;
        const dx = panel.maxX - panel.minX < .15 ? 1 : 0, dz = 1 - dx;
        for (const y of [.85, 1.58, 2.32]) {
          const ray = new Raycaster(new Vector3(x - dx * .35, y, z - dz * .35), new Vector3(dx, 0, dz), 0, .7);
          const surface = ray.intersectObject(shell)[0]?.object;
          assert.ok(surface?.isMesh && surface.material.isMeshBasicMaterial);
          assert.equal(surface.material.transparent, !USE_LEGACY_GLASS && GLASS_WALL_CONFIG.transparent);
          const texture = surface.material.map;
          assert.ok(texture?.isDataTexture && texture.generateMipmaps);
          const { data, width, height } = texture.image;
          const center = Math.floor(width / 2);
          const pixel = (x: number, y: number) => Array.from(data.slice(4 * (x + width * y), 4 * (x + width * y + 1)));
          if (USE_LEGACY_GLASS) {
            assert.deepEqual(pixel(0, center), [11, 31, 45, 255]);
            assert.ok(pixel(center, 110)[0] > pixel(center, 109)[0]);
            assert.equal(surface.material.opacity, 1);
          } else {
            const rgba = (hex: string) => [...Buffer.from(hex.slice(1), 'hex'), 255];
            assert.deepEqual(pixel(32, 0), rgba(GLASS_WALL_CONFIG.bottomColor));
            assert.deepEqual(pixel(32, height - 1), rgba(GLASS_WALL_CONFIG.topColor));
            assert.equal(surface.material.opacity, GLASS_WALL_CONFIG.opacity);
          }
        }
      }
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

test('upgrades rebuild FPS finishes on the expanded perimeter and both sides of partitions', () => {
  const bounds = { ...ZONED_ROOM_FOOTPRINTS.at(-1)!, maxX: 21 };
  const lobby = new ZonedLobby(true, true, bounds);
  const annex = new UtilityAnnex(), rooms = annexRooms(bounds, 5);
  annex.move(rooms.server, rooms.power, bounds, false, 5);
  const scene = new Scene(), preview = new FirstPersonInterior();
  const walls: never[] = [];
  const render = (check: (group: Group) => void) => preview.render(scene, bounds, EMPLOYEE_ROOM_X,
    lobby, annex, walls, () => check(scene.getObjectByName('Game Zone wall finishes') as Group));
  let initial = '';
  render(group => { initial = group.uuid; });
  const design = { walls: 5, decor: 5, lighting: 5 };
  preview.setDesign(design);
  render(group => {
    assert.notEqual(group.uuid, initial);
    initial = group.uuid;
    group.updateMatrixWorld(true);
    const panel = (x: number, z: number, dx: number, dz: number, y = 3.835) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(dx, 0, dz), 0, .55).intersectObject(group).length;
    assert.ok(panel(-5, bounds.minZ + .6, 0, -1));
    assert.ok(panel(bounds.maxX - .6, -12, 1, 0));
    assert.ok(panel(4, 2.7, 0, -1));
    assert.ok(panel(4, 1.5, 0, 1));
    assert.ok(panel(1.5, -10, 1, 0));
    assert.ok(panel(2.5, -10, -1, 0));
    assert.equal(panel(0, 2.7, 0, -1), 0);
    assert.ok(panel(bounds.maxX - .6, -12, 1, 0, 1.15));
    assert.ok(panel(4, 2.7, 0, -1, 1.15));
    assert.ok(panel(4, 1.5, 0, 1, 1.15));
    for (const y of [1.15, 3.835]) {
      assert.ok(panel(7.5, 4, 1, 0, y));
      assert.equal(panel(8.6, 4, -1, 0, y), 0);
      for (const x of [9, 14, 24]) assert.equal(panel(x, 2.7, 0, -1, y), 0);
    }
    for (const x of [10.5, 16, annex.doorX]) {
      assert.equal(panel(x, 1.5, 0, 1, 1.15), 0);
    }
    for (let x = 8.35; x < rooms.power.maxX - .3; x += .25) {
      assert.ok(panel(x, 1.5, 0, 1), `continuous entrance lighting at ${x}`);
    }
  });
  preview.setDesign({ ...design });
  render(group => assert.equal(group.uuid, initial));
  preview.dispose();
  lobby.dispose();
});

test('a failed first-person frame cannot leave a ceiling in the isometric scene', () => {
  const preview = new FirstPersonInterior(), scene = new Scene();
  assert.throws(() => preview.render(scene, ZONED_ROOM_FOOTPRINTS[0], 8, undefined,
    new UtilityAnnex(), [], () => { throw Error('draw failed'); }), /draw failed/);
  assert.equal(scene.children.length, 0);
  preview.dispose();
});

test('doorways filter room contents in both directions and restore them after a failed frame', () => {
  const rooms = new FirstPersonRooms();
  const camera = new PerspectiveCamera(70, 1.8, .045, 300);
  const lobby = new ZonedLobby(true, true, ZONED_ROOM_FOOTPRINTS.at(-1)!);
  function look(x: number, z: number, tx: number, tz: number) {
    camera.position.set(x, 1.58, z);
    camera.lookAt(tx, 1.58, tz);
    rooms.update(camera, lobby.portals, 8, ZONED_ROOM_FOOTPRINTS.at(-1)!);
  }
  for (const gate of lobby.portals.filter(p => ['CONSOLE', 'STREAMING', 'ROOM 1', 'ROOM 2'].includes(p.label))) {
    const { x, z } = gate;
    look(x, z + 1.5, x, z - 2);
    assert.ok(rooms.visible(x, z - 2, .5), gate.label);
    assert.ok(!rooms.visible(x + 5, z - 2, .5), 'outside ' + gate.label);
    look(x, z - 2, x, z + 1.5);
    assert.ok(rooms.visible(x, z + 1.5, .5));
  }
  look(2, -21, 2, -35);
  assert.ok(rooms.visible(2, -35, .5), 'open central aisle');
  look(.45, -3, .45, -9);
  assert.ok(rooms.visible(.45, -8, .5));
  assert.ok(!rooms.visible(-7, -8, .5));
  look(.45, -6, .45, -8);
  assert.ok(rooms.visible(.45, -7, .5));
  look(.45, -8, .45, -12);
  assert.ok(rooms.visible(-5, -14, .5));
  assert.ok(!rooms.visible(.45, -2, .5));
  const arena = new Group(), outside = new Group(), inside = new Group();
  outside.position.set(2, 0, 0);
  inside.position.set(.45, 0, -10);
  const placement = { stations: new Map(), receptionDesks: new Map(), decorObjects: [],
    facilities: new Map([['machine', { group: outside }]]) };
  assert.throws(() => rooms.render(placement, [{ group: inside }], arena, () => {
    assert.equal(inside.visible, true);
    assert.equal(outside.visible, false);
    assert.equal(arena.visible, false);
    throw Error('draw interrupted');
  }), /draw interrupted/);
  assert.ok(outside.visible && arena.visible && inside.visible);
  assert.equal(rooms.hiddenFacilities.size, 0);
  lobby.dispose();
});
