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
