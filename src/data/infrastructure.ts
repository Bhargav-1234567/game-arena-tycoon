import { BALANCE, arenaSteps } from './EquipmentBalance.ts';

export const GAME_ZONE = 'GAME_ZONE';

export function conditionFactor(condition: number): number {
  return condition >= 80 ? 1 : condition >= 40 ? .9 : condition > 0 ? .7 : 0;
}

export const INFRASTRUCTURE_CATALOG = {
  // Upper tiers cover the full fixed layout, tournament and ordinary condition loss.
  generator: { maxUnits: 5, resource: 'powerKw', capacities: [5, 8, 12, 22, BALANCE.maxGeneratorKw] },
  waterTank: { maxUnits: 5, resource: 'waterLitres', capacities: [500, 1200, 2500, 5000, 10000] },
  // Ten industrial units supply 200 PC-tier units versus 152 in the maxed layout.
  airConditioner: { maxUnits: 10, resource: 'coolingTons', capacities: [1, 1.5, 2, 5, BALANCE.maxAcUnits], powerKw: [1, 1.4, 1.8, 2.6, 4] },
  network: { maxUnits: 5, resource: 'bandwidthMbps', capacities: [100, 300, 1000, 2500, 10000] },
  server: { maxUnits: 5, resource: 'serverUnits', capacities: [55, 95, 150, 235, 350] },
} as const;

export const VENDING_INFRASTRUCTURE_TIERS = [
  { stock: 20, serviceSeconds: 12, quality: 'Basic' },
  { stock: 40, serviceSeconds: 10, quality: 'Standard' },
  { stock: 75, serviceSeconds: 8, quality: 'Good' },
  { stock: 120, serviceSeconds: 6, quality: 'Premium' },
  { stock: 200, serviceSeconds: 4, quality: 'Luxury' },
] as const;

export const INFRASTRUCTURE_TIER_DEMAND = [1, 1.25, 1.6, 2.1, 2.8] as const;

export function serverUnitsFor(kind: 'pc' | 'reception' | 'vr' | 'arcade', level: number): number {
  if (kind === 'vr' && level < 3 || kind === 'arcade' && level < 4) return 0;
  return Math.ceil(INFRASTRUCTURE_DEMAND[kind].onlineServerUnits * INFRASTRUCTURE_TIER_DEMAND[level - 1]);
}

export type ElectricalConsumer = 'pc' | 'vr' | 'arcade' | 'reception' | 'foodVending' | 'drinkVending' |
  'server' | 'network' | 'pump' | 'airConditioner' | 'lighting';

export function arenaElectricalDemand(level: number, equipment: readonly number[] = []) {
  const extra = arenaSteps(1, equipment) * BALANCE.arenaStep.kw;
  return { idle: .12 + extra * .2, peak: 1.2 + level * .22 + extra };
}

export function electricalDemand(kind: ElectricalConsumer, level = 1, accessoriesKw = 0) {
  if (kind === 'airConditioner') {
    const peak = INFRASTRUCTURE_CATALOG.airConditioner.powerKw[level - 1];
    return { idle: 0, peak };
  }
  if (kind === 'lighting') {
    const peak = .15 * INFRASTRUCTURE_TIER_DEMAND[level - 1];
    return { idle: peak, peak };
  }
  const spec = INFRASTRUCTURE_DEMAND[kind], scale = INFRASTRUCTURE_TIER_DEMAND[level - 1];
  const peak = spec.activeKw * scale + accessoriesKw;
  const idleBase = 'idleKw' in spec ? spec.idleKw : kind === 'pump' || kind === 'server' ? 0 :
    kind === 'reception' || kind === 'network' ? spec.activeKw : spec.activeKw * .4;
  return { idle: idleBase * scale + accessoriesKw * .25, peak };
}

// Proposed requirements used by future resource phases. Rates are per game hour where noted.
export const INFRASTRUCTURE_DEMAND = {
  pc: { idleKw: .08, activeKw: .35, waterLitresPerHour: .5, onlineMbps: 20, onlineServerUnits: 10 },
  vr: { idleKw: .15, activeKw: .8, waterLitresPerHour: 1, onlineMbps: 50, onlineServerUnits: 25 },
  arcade: { activeKw: .3, onlineMbps: 10, onlineServerUnits: 5 },
  reception: { activeKw: .15, onlineMbps: 5, onlineServerUnits: 2 },
  foodVending: { idleKw: .1, activeKw: .25 },
  drinkVending: { activeKw: .35, waterLitresPerHour: 5 },
  server: { activeKw: .6, waterLitresPerHour: 5 },
  network: { activeKw: .1 },
  pump: { activeKw: .2 },
} as const;

export type InfrastructureProviderKind = keyof typeof INFRASTRUCTURE_CATALOG;
export type InfrastructureResource = (typeof INFRASTRUCTURE_CATALOG)[InfrastructureProviderKind]['resource'];
