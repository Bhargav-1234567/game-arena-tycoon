import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_ZONE } from '../../src/data/infrastructure.ts';
import { allocateResource, InfrastructureSystem } from '../../src/systems/InfrastructureSystem.ts';
import type { InfrastructureState } from '../../src/systems/InfrastructureSystem.ts';

test('allocation uses priority, commissioning order and stable IDs without exceeding capacity', () => {
  const requests = [
    { id: 'later', demand: 2, priority: 1, commissionedOrder: 2 },
    { id: 'reception', demand: 1, priority: 0, commissionedOrder: 3 },
    { id: 'pc-b', demand: 2, priority: 1, commissionedOrder: 1 },
    { id: 'pc-a', demand: 2, priority: 1, commissionedOrder: 1 },
  ];
  const allocation = allocateResource(5, requests);
  assert.equal(allocation.requested, 7);
  assert.equal(allocation.allocated, 5);
  assert.deepEqual([...allocation.supplied], [['reception', 1], ['pc-a', 2], ['pc-b', 2], ['later', 0]]);
  assert.deepEqual(allocateResource(5, requests.toReversed()), allocation);
  assert.throws(() => allocateResource(5, [...requests, requests[0]]), /Invalid resource request/);
});

test('zero capacity, exact capacity, and decimal requests remain bounded', () => {
  const request = { id: 'pc', demand: .2, priority: 0, commissionedOrder: 0 };
  const empty = allocateResource(0, []);
  assert.equal(empty.band, 'healthy');
  assert.equal(empty.utilization, 0);
  const offline = allocateResource(0, [request]);
  assert.equal(offline.band, 'critical');
  assert.equal(offline.utilization, null);
  assert.equal(offline.supplied.get(request.id), 0);
  const full = allocateResource(.3, [{ ...request, id: 'reception', demand: .1 }, request]);
  assert.equal(full.allocated, .3);
  assert.equal(full.band, 'warning');
  assert.ok(Math.abs(full.supplied.get(request.id)! - .2) < 1e-12);
});

test('Game Zone snapshots own their provider records and reject invalid tiers or duplicate IDs', () => {
  const provider = { id: 'generator-1', kind: 'generator' as const, tier: 2, condition: 90,
    commissionedOrder: 0, position: { x: 1, z: 2 } };
  const state: InfrastructureState = { version: 1, propertyId: GAME_ZONE, providers: [provider] };
  const system = new InfrastructureSystem(state);
  const snapshot = system.snapshot();
  snapshot.providers[0].tier = 4;
  assert.equal(system.installedCapacity('powerKw'), 12);
  assert.equal(system.installedCapacity('waterLitres'), 0);
  assert.throws(() => new InfrastructureSystem({ ...state, providers: [provider, provider] }), /Invalid/);
  assert.throws(() => new InfrastructureSystem({ ...state, providers: [{ ...provider, tier: 6 }] }), /Invalid/);
});
