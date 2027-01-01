import type { Sport } from './Recreation.ts';
import type { FacilityType } from './facility-layout.ts';
import type { PremiumKind } from './PremiumStation.ts';

export const CUSTOMER_FLOW_MULTIPLIER = .8;
export const NIGHT_DEMAND_MULTIPLIER = .1;
export const BUS_SHARE = .18;
export const MAX_BUS_GROUP = 40;
export const FULL_RECEPTION_RATE = .75;

// Operational places, no ad, flyers, newspaper, web, TV. Interpolate between rows.
const LIMITS = [
  [0,   0,  0,  0,  0,   0],
  [2,   4,  5,  5,  6,   7],
  [5,   8,  9, 10, 11,  12],
  [10, 14, 16, 18, 20,  22],
  [15, 20, 23, 26, 29,  32],
  [20, 26, 30, 34, 38,  42],
  [30, 35, 40, 46, 52,  58],
  [40, 42, 49, 56, 63,  70],
  [50, 48, 56, 64, 73,  82],
  [60, 53, 62, 71, 81,  92],
  [70, 57, 67, 77, 89, 101],
  [80, 60, 70, 80, 95, 110],
] as const;

export function customerLimit(places: number, adTier = 0): number {
  const column = 1 + Math.max(0, Math.min(4, Math.floor(adTier)));
  if (places <= 0) return 0;
  for (let i = 1; i < LIMITS.length; i++) {
    const lo = LIMITS[i - 1], hi = LIMITS[i];
    if (places > hi[0]) continue;
    const fraction = (places - lo[0]) / (hi[0] - lo[0]);
    return Math.round(lo[column] + fraction * (hi[column] - lo[column]));
  }
  return LIMITS[LIMITS.length - 1][column];
}

export function occupancyRate(occupied: number, limit: number): number {
  if (occupied >= limit) return 0;
  const fraction = occupied / limit;
  return fraction < .6 ? 1 : fraction < .8 ? .75 : fraction < .9 ? .5 : .2;
}

const SESSION_BONUS = {
  pc: 30, console: 35, stream: 40, vr: 40, arcade: 30, racing: 35,
  pool: 25, hockey: 25, hoops: 25, dance: 30, claw: 25, boxing: 30,
  sofa: 0, vending: 0,
} as const;

export function sessionPrice(amount: number, kind: 'pc' | PremiumKind | FacilityType | Sport): number {
  return Math.round(amount * (100 + SESSION_BONUS[kind]) / 100);
}
