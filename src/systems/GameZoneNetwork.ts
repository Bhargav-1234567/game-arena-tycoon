import { INFRASTRUCTURE_CATALOG, INFRASTRUCTURE_DEMAND, INFRASTRUCTURE_TIER_DEMAND } from '../data/infrastructure.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';

export const ISP_PLANS = [100, 300, 1000, 2500, 10000] as const;
export const ISP_UPGRADE_PRICES = [0, 800, 2400, 6500, 15000] as const;
export const NETWORK_PRICES = { network: [500, 650, 1800, 4600, 11000], server: [800, 900, 2600, 6700, 16000] } as const;
export const NETWORK_NAMES = {
  network: ['Basic Router', 'Gaming Router', 'Commercial Switch', 'Advanced Fiber', 'Enterprise Fiber'],
  server: ['Basic Server', 'Gaming Server', 'Performance Rack', 'Enterprise Rack', 'Super Server'],
} as const;
export function networkSlot(kind: 'network' | 'server', index: number): { x: number; z: number } {
  return { x: kind === 'server' ? 1.95 : 4.82, z: 1.5 + index };
}

export function networkForecast(providers: readonly InfrastructureProvider[], ispTier: number, headroom: number,
  waterReady: boolean, roomTemperature: number, onlineStations: number, counters: number) {
  let bandwidth = 0, serverCapacity = 0, power = 0;
  for (const kind of ['network', 'server'] as const) {
    for (const unit of providers.filter(provider => provider.kind === kind)) {
      const kw = INFRASTRUCTURE_DEMAND[kind].activeKw * INFRASTRUCTURE_TIER_DEMAND[unit.tier - 1];
      if (unit.condition <= 0 || power + kw > headroom + 1e-8) continue;
      power += kw;
      const capacity = INFRASTRUCTURE_CATALOG[kind].capacities[unit.tier - 1] * unit.condition / 100;
      if (kind === 'network') bandwidth += capacity;
      else if (waterReady) serverCapacity += capacity * Math.max(0, Math.min(1, (45 - roomTemperature) / 13));
    }
  }
  bandwidth = Math.min(bandwidth, ISP_PLANS[ispTier - 1]);
  const reception = INFRASTRUCTURE_DEMAND.reception, pc = INFRASTRUCTURE_DEMAND.pc;
  const bandwidthDemand = counters * reception.onlineMbps + onlineStations * pc.onlineMbps;
  const serverDemand = counters * reception.onlineServerUnits + onlineStations * pc.onlineServerUnits;
  const ratio = bandwidthDemand === 0 ? 0 : bandwidth > 0 ? bandwidthDemand / bandwidth : Infinity;
  const connectivity = bandwidth <= 0 ? 'Offline' : ratio > 1.5 ? 'Severe lag' : ratio > 1.2 ? 'Frequent lag' :
    ratio > 1 ? 'Occasional lag' : ratio >= .8 ? 'Near capacity' : 'Smooth';
  return { bandwidth, serverCapacity, bandwidthDemand, serverDemand, connectivity, power,
    serverStatus: serverCapacity <= 0 ? 'Offline' : serverDemand > serverCapacity ? 'Overloaded' : 'Ready',
    bandwidthLimited: bandwidthDemand > bandwidth ? onlineStations : 0,
    serverLimited: serverDemand > serverCapacity ? onlineStations : 0 };
}
