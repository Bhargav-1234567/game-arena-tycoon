import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { NeighborhoodScene } from '../../src/systems/NeighborhoodScene.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { HallSurroundings } from '../../src/systems/HallSurroundings.ts';
import { PLAZA_HALL, PLAZA_PAVEMENT, PLAZA_ENTRY, districtLayout, RESERVED_PROPERTY, serviceWing } from '../../src/data/world-layout.ts';
import { hallBounds, queueSpot } from '../../src/data/HallLayout.ts';

test('only the exterior travels with the player and the district stays anchored across upgrades', () => {
  const home = new Scene(), hall = new Scene();
  const district = new Group(), parking = new Group(), vip = new Group(), pc = new Group();
  parking.position.set(districtLayout(RESERVED_PROPERTY).parkingX,0,4);
  district.add(parking);
  const original = parking.position.clone();
  home.add(district,vip,pc);
  for (let level=1;level<=5;level++) {
    const view = new HallSurroundings(home,hall,[district],RESERVED_PROPERTY,serviceWing().power);
    assert.ok(hall.getObjectById(parking.id) === parking);
    assert.ok(hall.getObjectById(pc.id) === undefined);
    assert.ok(home.getObjectById(vip.id) === vip);
    assert.ok(view.district.localToWorld(new Vector3(PLAZA_ENTRY.x,0,PLAZA_HALL.minZ)).distanceTo(new Vector3(7,0,10))<1e-6);
    const bounds = hallBounds(level);
    const pavement = view.district.localToWorld(new Vector3(12,PLAZA_PAVEMENT.top,25));
    assert.ok(pavement.y < 0, 'pavement stays below the hall and VIP carpet');
    const lamp = view.district.localToWorld(new Vector3(PLAZA_PAVEMENT.lampX,0,20));
    assert.ok(lamp.x < bounds.minX, 'lamp clears the spectator sightline');
    for (const x of [bounds.minX,bounds.maxX+6]) {
      const corner = view.district.worldToLocal(new Vector3(x,0,bounds.maxZ));
      assert.ok(corner.x >= PLAZA_HALL.minX-1e-6 && corner.x <= PLAZA_HALL.maxX+1e-6);
    }
    const back = view.district.worldToLocal(new Vector3(0,0,bounds.minZ));
    assert.ok(back.z<=PLAZA_HALL.maxZ+1e-6);
    for (let i=0;i<80;i++) {
      const [x,z] = queueSpot(i,bounds.maxX);
      assert.ok(x>bounds.maxX && x<bounds.maxX+6 && z<bounds.maxZ);
    }
    view.dispose();
    assert.equal(hall.children.length,0);
    assert.ok(district.parent===home && vip.parent===home);
    assert.ok(parking.getWorldPosition(new Vector3()).equals(original));
  }
});

test('arena excludes lounge guests and VIPs, and late bus arrivals stay hidden at native scale', () => {
  const home = new Scene(), hall = new Scene(), city = new NeighborhoodScene(home);
  const guest = new Group(), car = new Group(), bus = new Group(), walker = new Group();
  guest.position.set(2,0,10);
  home.add(guest,car);
  city.loungeTraffic.add(bus,walker);
  Object.assign(city,{bus});
  const view = new HallSurroundings(home,hall,[city.group],RESERVED_PROPERTY,serviceWing().power,city.loungeTraffic);
  city.arriveBus();
  city.advanceBus(1);
  assert.ok(bus.position.x < 34);
  const visible = new Set<number>();
  hall.traverseVisible(object => visible.add(object.id));
  for (const item of [guest,car,bus,walker]) assert.ok(!visible.has(item.id));
  assert.ok(visible.has(city.group.id));
  assert.deepEqual(city.group.getWorldScale(new Vector3()).toArray(),[1,1,1]);
  view.dispose();
  assert.ok(city.loungeTraffic.parent === city.group);
  assert.ok(city.group.parent===home && guest.parent===home && bus.visible);
  assert.deepEqual(guest.position.toArray(),[2,0,10]);
});

test('travel frees lounge partitions and restores one copy without changing navigation', () => {
  const scene = new Scene();
  const lobby = new ZonedLobby(true, true, RESERVED_PROPERTY);
  scene.add(lobby.group);
  const count = lobby.group.children.length;
  const walls = [...lobby.obstacles];
  for (let visit=0; visit<2; visit++) {
    lobby.unloadInterior();
    assert.equal(scene.children.length,0);
    assert.equal(lobby.group.children.length,0);
    lobby.restoreInterior(scene);
    assert.equal(scene.children.length,1);
    assert.equal(lobby.group.children.length,count);
    assert.ok(walls.every((wall,i) => lobby.obstacles[i] === wall));
  }
  lobby.dispose();
});
