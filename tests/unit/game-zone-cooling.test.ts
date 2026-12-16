import assert from 'node:assert/strict';
import test from 'node:test';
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

test('wall mounts follow expansion', () => {
  const bounds = { minX: -9, maxX: 9, minZ: -10, maxZ: 10 };
  assert.equal(acMount({ ...bounds, maxX: 12 }, 8).x - acMount(bounds, 8).x, 3);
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
