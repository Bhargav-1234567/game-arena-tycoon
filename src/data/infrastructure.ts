export const GAME_ZONE = 'GAME_ZONE';

export function conditionFactor(condition: number): number {
  return condition >= 80 ? 1 : condition >= 40 ? .9 : condition > 0 ? .7 : 0;
}

export const INFRASTRUCTURE_CATALOG = {
  generator: { maxUnits: 5, resource: 'powerKw', capacities: [5, 12, 25, 50, 100] },
  waterTank: { maxUnits: 5, resource: 'waterLitres', capacities: [500, 1200, 2500, 5000, 10000] },
  airConditioner: { maxUnits: 10, resource: 'coolingTons', capacities: [1, 1.5, 2, 3, 5], powerKw: [1, 1.4, 1.8, 2.6, 4] },
  network: { maxUnits: 5, resource: 'bandwidthMbps', capacities: [100, 300, 1000, 2500, 10000] },
  server: { maxUnits: 5, resource: 'serverUnits', capacities: [100, 250, 600, 1500, 3000] },
} as const;

export const VENDING_INFRASTRUCTURE_TIERS = [
  { stock: 20, serviceSeconds: 12, quality: 'Basic' },
  { stock: 40, serviceSeconds: 10, quality: 'Standard' },
  { stock: 75, serviceSeconds: 8, quality: 'Good' },
  { stock: 120, serviceSeconds: 6, quality: 'Premium' },
  { stock: 200, serviceSeconds: 4, quality: 'Luxury' },
] as const;

export const INFRASTRUCTURE_TIER_DEMAND = [1, 1.25, 1.6, 2.1, 2.8] as const;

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
