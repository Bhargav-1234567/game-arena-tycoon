import { conditionFactor, electricalDemand, INFRASTRUCTURE_CATALOG, INFRASTRUCTURE_DEMAND } from '../data/infrastructure.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';
import { serverWaterPerHour } from './GameZoneWater.ts';

export const ISP_PLANS = [100, 300, 1000, 2500, 10000] as const;
export const ISP_UPGRADE_PRICES = [0, 800, 2400, 6500, 15000] as const;
export const NETWORK_PRICES = { network: [500, 650, 1800, 4600, 11000], server: [800, 900, 2600, 6700, 16000] } as const;
export const NETWORK_NAMES = {
  network: ['Basic Router', 'Gaming Router', 'Commercial Switch', 'Advanced Fiber', 'Enterprise Fiber'],
  server: ['Basic Server', 'Gaming Server', 'Performance Rack', 'Enterprise Rack', 'Super Server'],
} as const;
export interface ServerDemand {
  pc: number;
  reception: number;
  vr: number;
  arcade: number;
  sessions: number;
}
export function networkSlot(kind: 'network' | 'server', index: number): { x: number; z: number } {
  return { x: kind === 'server' ? 1.95 : 4.82, z: 1.5 + index };
}

export function networkForecast(providers: readonly InfrastructureProvider[], ispTier: number, headroom: number,
  waterReady: boolean, onlineStations: number, counters: number, waterBudgetPerHour = Infinity,
  serverLoads?: ServerDemand) {
  let bandwidth = 0, serverCapacity = 0, power = 0, waterPerHour = 0;
  const runningServers = new Set<string>();
  for (const kind of ['network', 'server'] as const) {
    for (const unit of providers.filter(provider => provider.kind === kind)) {
      const water = kind === 'server' ? serverWaterPerHour(unit.tier) : 0;
      if (kind === 'server' && (!waterReady || waterPerHour + water > waterBudgetPerHour + 1e-8)) continue;
      const kw = electricalDemand(kind, unit.tier).peak;
      if (unit.condition <= 0 || power + kw > headroom + 1e-8) continue;
      power += kw;
      const capacity = INFRASTRUCTURE_CATALOG[kind].capacities[unit.tier - 1] * conditionFactor(unit.condition);
      if (kind === 'network') bandwidth += capacity;
      else {
        serverCapacity += capacity;
        waterPerHour += water;
        runningServers.add(unit.id);
      }
    }
  }
  bandwidth = Math.min(bandwidth, ISP_PLANS[ispTier - 1]);
  const reception = INFRASTRUCTURE_DEMAND.reception, pc = INFRASTRUCTURE_DEMAND.pc;
  const bandwidthDemand = counters * reception.onlineMbps + onlineStations * pc.onlineMbps;
  const loads = serverLoads ?? { reception: counters * reception.onlineServerUnits, pc: onlineStations * pc.onlineServerUnits,
    vr: 0, arcade: 0, sessions: onlineStations };
  const serverDemand = loads.pc + loads.vr + loads.arcade + loads.reception;
  const ratio = bandwidthDemand === 0 ? 0 : bandwidth > 0 ? bandwidthDemand / bandwidth : Infinity;
  const connectivity = bandwidth <= 0 ? 'Offline' : ratio > 1.5 ? 'Severe lag' : ratio > 1.2 ? 'Frequent lag' :
    ratio > 1 ? 'Occasional lag' : ratio >= .8 ? 'Near capacity' : 'Smooth';
  const serverRatio = serverCapacity > 0 ? serverDemand / serverCapacity : Infinity;
  const serverRate = serverRatio > 2.5 ? 0 : 1 / Math.max(1, serverRatio);
  const internetRate = bandwidth <= 0 || ratio > 2.5 ? 0 : 1 / Math.max(1, ratio);
  const sessionRate = Math.min(serverRate, internetRate);
  return { bandwidth, serverCapacity, bandwidthDemand, serverDemand, serverRate, connectivity, power, waterPerHour, runningServers, sessionRate,
    serverStatus: serverCapacity <= 0 ? 'Offline' : serverDemand > serverCapacity ? 'Overloaded' : 'Ready',
    bandwidthLimited: bandwidthDemand > bandwidth ? onlineStations : 0,
    serverLimited: serverDemand > serverCapacity ? loads.sessions : 0 };
}

export function unrestrictedService(): ReturnType<typeof networkForecast> {
  return {
    bandwidth: Infinity, serverCapacity: Infinity, bandwidthDemand: 0, serverDemand: 0,
    serverRate: 1, sessionRate: 1, connectivity: 'Smooth', serverStatus: 'Ready',
    power: 0, waterPerHour: 0, runningServers: new Set(), bandwidthLimited: 0, serverLimited: 0,
  };
}
