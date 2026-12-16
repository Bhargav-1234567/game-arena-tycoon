import assert from 'node:assert/strict';
import test from 'node:test';
import { networkSlot, networkForecast } from '../../src/systems/GameZoneNetwork.ts';
import type { InfrastructureProvider } from '../../src/systems/InfrastructureSystem.ts';
import { serverUnitsFor } from '../../src/data/infrastructure.ts';

const equipment: InfrastructureProvider[] = (['network', 'server'] as const).map(kind => ({
  id: kind, kind, tier: 2, condition: 100, commissionedOrder: 0, position: networkSlot(kind, 0),
}));

test('ISP capacity caps bandwidth and a water outage only disables the server', () => {
  const result = networkForecast(equipment, 1, 2, false, 6, 1);
  assert.equal(result.bandwidth, 100);
  assert.equal(result.connectivity, 'Frequent lag');
  assert.equal(result.serverCapacity, 0);
  assert.equal(result.serverStatus, 'Offline');
  assert.equal(result.sessionRate, 0);
  assert.equal(result.waterPerHour, 0);
});

test('online stations share bandwidth and active servers draw power and cooling water', () => {
  const online = networkForecast(equipment, 1, 2, true, 6, 1);
  assert.equal(online.sessionRate, .8);
  assert.equal(online.bandwidthLimited, 6);
  assert.equal(online.serverLimited, 0);
  assert.equal(online.power, .875);
  assert.equal(online.waterPerHour, 39);
  assert.equal(networkForecast(equipment, 1, 2, true, 15, 1).sessionRate, 0);
});

test('server overload is independent of connectivity and both devices respect available power', () => {
  const loaded = networkForecast(equipment, 2, 2, true, 1, 1, Infinity,
    { pc: 1000, reception: 0, vr: 0, arcade: 0, sessions: 1 });
  assert.equal(loaded.connectivity, 'Smooth');
  assert.equal(loaded.serverStatus, 'Overloaded');
  const lowPower = networkForecast(equipment, 2, .2, true, 1, 1);
  assert.equal(lowPower.bandwidth, 300);
  assert.equal(lowPower.serverCapacity, 0);
});

test('connected facility tiers contribute server demand without adding PC internet demand', () => {
  assert.equal(serverUnitsFor('vr', 2), 0);
  assert.equal(serverUnitsFor('arcade', 3), 0);
  const loads = { pc: serverUnitsFor('pc', 3), reception: serverUnitsFor('reception', 2),
    vr: serverUnitsFor('vr', 3), arcade: serverUnitsFor('arcade', 4), sessions: 3 };
  const result = networkForecast(equipment, 2, 2, true, 1, 1, Infinity, loads);
  assert.equal(result.bandwidthDemand, 25);
  assert.equal(result.serverDemand, 70);
  assert.equal(result.serverRate, 1);
  const overloaded = networkForecast(equipment, 2, 2, true, 1, 1, Infinity, { ...loads, vr: 90 });
  assert.equal(overloaded.serverLimited, 3);
  assert.ok(overloaded.serverRate < 1);
});
