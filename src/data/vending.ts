import { VENDING_INFRASTRUCTURE_TIERS } from './infrastructure.ts';

export type VendingProduct = 'drink' | 'food';
export const vendingTier = (level: number) => VENDING_INFRASTRUCTURE_TIERS[level - 1];
export const FOOD_SUPPLY_UNIT_PRICE = 2;
export const foodUnitsPerSale = (level: number) => level;

export function vendingStockOnLoad(level: number, legacySales: number, savedStock?: number): number {
  return savedStock ?? Math.max(0, 2 + 2 * level - legacySales);
}
