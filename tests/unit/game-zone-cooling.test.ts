import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { serviceWing, WAITING_ROOM_BOUNDS, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { CoolingSystem } from '../../src/systems/CoolingSystem.ts';
import type { InfrastructureProvider } from '../../src/systems/InfrastructureSystem.ts';
import { acCapacity, acMount, allocatePcCooling } from '../../src/systems/GameZoneCooling.ts';

test('PC upgrades consume additional units from the shared AC capacity', () => {
  const capacity = acCapacity(1);
  assert.deepEqual(capacity, { pc: 2, people: 10 });
  const pcs = [{ id: 'first', tier: 1 }, { id: 'second', tier: 1 }];
  assert.equal(allocatePcCooling(pcs, capacity.pc).size, 0);
  pcs[0].tier++;
  assert.deepEqual([...allocatePcCooling(pcs, capacity.pc)], ['second']);
  assert.equal(allocatePcCooling(pcs, acCapacity(2).pc).size, 0);
});

test('tier 3 AC sits against the back and side walls without extending into the aisle', () => {
  const cooling = new CoolingSystem();
  const bounds = ZONED_ROOM_FOOTPRINTS[0];
  const units: InfrastructureProvider[] = [0, 6].map(mount => ({
    id: 'ac-' + mount, kind: 'airConditioner', tier: 3, mount, commissionedOrder: mount, condition: 100,
  }));
  cooling.update(bounds, units, [], [], new Set());
  const back = new Box3().setFromObject(cooling.group.children[0]);
  const side = new Box3().setFromObject(cooling.group.children[1]);
  assert.ok(Math.abs(back.min.z - bounds.minZ - .16) < .0001);
  assert.ok(Math.abs(side.min.x - bounds.minX - .16) < .0001);
  assert.ok(back.max.z - back.min.z < .36 && side.max.x - side.min.x < .36);
});

test('waiting and office ACs stay on the wall through expansions and all upgrades', () => {
  const cooling = new CoolingSystem();
  for (const employeeX of [8, 11]) {
    const { office, doors } = serviceWing(employeeX);
    for (const bounds of ZONED_ROOM_FOOTPRINTS) {
      assert.equal(acMount(bounds, 5).z, bounds.minZ + .27);
      assert.equal(acMount(bounds, 7).x, bounds.minX + .27);
      for (let tier = 1; tier <= 5; tier++) {
        const units: InfrastructureProvider[] = [8, 9].map(mount => ({
          id: 'ac-' + mount, kind: 'airConditioner', tier, mount, commissionedOrder: mount, condition: 100,
        }));
        cooling.update(bounds, units, [], [], new Set(), employeeX);
        assert.equal(cooling.group.children.length, 2);
        cooling.group.children.forEach((model, index) => {
          const room = index ? office : WAITING_ROOM_BOUNDS;
          const box = new Box3().setFromObject(model);
          assert.ok(Math.abs(box.min.z - room.minZ - .08) < .0001);
          assert.ok(box.min.x > (index ? doors[1] + .9 : room.minX) && box.max.x < room.maxX);
          assert.ok(box.min.y > 1.83 && box.max.y < 2.18);
          assert.equal(model.rotation.y, 0);
        });
      }
    }
  }
});

test('the eleventh occupant feels heat and coverage recovers when occupancy drops', () => {
  const cooling = new CoolingSystem();
  const bounds = { minX: -9, maxX: 9, minZ: -10, maxZ: 10 };
  const ac: InfrastructureProvider = { id: 'ac', kind: 'airConditioner', tier: 1, mount: 0,
    condition: 100, commissionedOrder: 0 };
  const people = Array.from({ length: 11 }, (_, index) => String(index));
  const powered = new Set(['ac']);
  const readout = cooling.update(bounds, [ac], people, [], powered);
  assert.equal(readout.peopleDemand, 11);
  assert.deepEqual(people.filter(id => cooling.isPersonHot(id)), ['10']);
  cooling.update(bounds, [{ ...ac, mount: 8 }], people.slice(1), [], powered);
  assert.ok(people.every(id => !cooling.isPersonHot(id)));
  assert.equal(cooling.update(bounds, [ac], people, [], new Set()).peopleCapacity, 0);
});
