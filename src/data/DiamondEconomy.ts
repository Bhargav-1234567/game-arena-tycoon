import type { WorkshopState } from '../systems/WorkshopSystem.ts';

export const CASH_PER_DIAMOND = 100;
export const UPGRADE_DISCOUNT = 10;
export const EXCHANGE_BONUS = 5;
export const EXCHANGE_PACKS = [10, 100, 500, 2000] as const;

export type DiamondPayment = (price: number, save: (draft: WorkshopState) => boolean) => boolean;

export function upgradeDiamonds(price: number): number {
  if (!Number.isFinite(price) || price <= 0) throw new Error('Invalid upgrade price.');
  return Math.ceil(price * (100 - UPGRADE_DISCOUNT) / (100 * CASH_PER_DIAMOND));
}

export function exchangeCash(quantity: number): number {
  if (!EXCHANGE_PACKS.some(pack => pack === quantity)) throw new Error('Invalid exchange amount.');
  return quantity * CASH_PER_DIAMOND * (100 + EXCHANGE_BONUS) / 100;
}
