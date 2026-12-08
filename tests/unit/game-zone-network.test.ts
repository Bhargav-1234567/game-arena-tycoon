import assert from 'node:assert/strict';
import test from 'node:test';
import { networkSlot, networkForecast } from '../../src/systems/GameZoneNetwork.ts';
import type { InfrastructureProvider } from '../../src/systems/InfrastructureSystem.ts';

const equipment: InfrastructureProvider[] = (['network', 'server'] as const).map(kind => ({
  id: kind, kind, tier: 2, condition: 100, commissionedOrder: 0, position: networkSlot(kind, 0),
}));

test('ISP capacity caps bandwidth and a water outage only disables the server', () => {
  const result = networkForecast(equipment, 1, 2, false, 24, 6, 1);
  assert.equal(result.bandwidth, 100);
  assert.equal(result.connectivity, 'Frequent lag');
  assert.equal(result.serverCapacity, 0);
  assert.equal(result.serverStatus, 'Offline');
  assert.equal(result.sessionRate, 0);
  assert.equal(result.waterPerHour, 0);
});

test('online stations share bandwidth and active servers draw power and cooling water', () => {
  const online = networkForecast(equipment, 1, 2, true, 24, 6, 1);
  assert.equal(online.sessionRate, .8);
  assert.equal(online.bandwidthLimited, 6);
  assert.equal(online.serverLimited, 0);
  assert.equal(online.power, .875);
  assert.equal(online.waterPerHour, 6.25);
  assert.equal(networkForecast(equipment, 1, 2, true, 24, 15, 1).sessionRate, 0);
});

test('server overload is independent of connectivity and both devices respect available power', () => {
  const warm = networkForecast(equipment, 2, 2, true, 42, 8, 1);
  assert.equal(warm.connectivity, 'Smooth');
  assert.equal(warm.serverStatus, 'Overloaded');
  const lowPower = networkForecast(equipment, 2, .2, true, 24, 1, 1);
  assert.equal(lowPower.bandwidth, 300);
  assert.equal(lowPower.serverCapacity, 0);
});
