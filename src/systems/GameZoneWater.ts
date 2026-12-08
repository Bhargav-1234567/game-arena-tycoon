export type WaterLevel = 'normal' | 'warning' | 'critical' | 'empty';

export interface WaterStep {
  remainingLitres: number;
  deliveredLitres: number;
  unmetLitres: number;
  level: WaterLevel;
}

/** Evaluate a water draw without mutating tanks, equipment, or the ledger. */
export function drawWater(capacity: number, stored: number, demand: number, flowBudget: number): WaterStep {
  if (![capacity, stored, demand, flowBudget].every(value => Number.isFinite(value) && value >= 0) || stored > capacity) {
    throw new Error('Invalid water capacity, storage or demand.');
  }
  const deliveredLitres = Math.min(stored, demand, flowBudget);
  const remainingLitres = stored - deliveredLitres;
  const fraction = capacity > 0 ? remainingLitres / capacity : 0;
  const level = fraction === 0 ? 'empty' : fraction <= .15 ? 'critical' : fraction <= .30 ? 'warning' : 'normal';
  return { remainingLitres, deliveredLitres, unmetLitres: demand - deliveredLitres, level };
}
import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';

export const WATER_PRICE_PER_LITRE = .05;
export const WATER_REFILL_LITRES_PER_GAME_HOUR = 60;
export const DRINK_WATER_LITRES = 1;
export const WATER_TANK_PRICES = [500, 900, 1700, 3200, 6000] as const;


export function tankCapacity(tier: number): number {
  return INFRASTRUCTURE_CATALOG.waterTank.capacities[tier - 1];
}

export function tankSlot(index: number): { x: number; z: number } {
  return { x: 4.82, z: 1.5 + index };
}

export function waterStock(providers: InfrastructureProvider[]) {
  const tanks = providers.filter(provider => provider.kind === 'waterTank');
  const litres = tanks.reduce((sum, tank) => sum + (tank.waterLitres ?? 0), 0);
  const capacity = tanks.reduce((sum, tank) => sum + tankCapacity(tank.tier), 0);
  return { tanks, litres, capacity, level: drawWater(capacity, litres, 0, 0).level };
}
