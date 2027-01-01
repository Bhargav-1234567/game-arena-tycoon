import { ARENA_UNLOCK_LEVEL } from './TournamentArena.ts';

export const COUNTER_UNLOCK_LEVELS = [1, 5, 15, 30] as const;
export function purchasePhase(level: number): number {
  return level < 5 ? 0 : level < 15 ? 1 : level < 30 ? 2 : 3;
}
export interface PurchaseProgress {
  level: number; pcs: number; counters: number; food: number; drinks: number; arcade: number;
  hasPCSlot: boolean; utilitiesHealthy: boolean; utilityNeeds: ReadonlySet<string>; showOptional: boolean;
}
export function canExpandPurchases(state: PurchaseProgress): boolean {
  const target = [4, 6, 10, 14][purchasePhase(state.level)];
  return state.level >= 3 && (state.pcs >= target || !state.hasPCSlot) &&
    state.food > 0 && state.drinks > 0 && state.utilitiesHealthy;
}
export function purchaseVisible(id: string, label: string, state: PurchaseProgress): boolean {
  if (id === 'arena') return state.level >= ARENA_UNLOCK_LEVEL;
  if (id.startsWith('expand_')) return canExpandPurchases(state);
  if (['generator', 'waterTank', 'network', 'server', 'airConditioner'].some(kind => id.startsWith(kind + '_'))) {
    return state.utilityNeeds.has(id.split('_')[0]);
  }
  if (label === 'COUNTER') return state.level >= (COUNTER_UNLOCK_LEVELS[state.counters] ?? Infinity);
  if (label === 'PC') return true;
  if (label === 'SNACKS') return (state.pcs >= 3 || !state.hasPCSlot) && (state.food === 0 || state.level >= 5);
  if (label === 'DRINKS') return state.food > 0 && (state.drinks === 0 || state.level >= 5);
  if (label === 'ARCADE') return state.food > 0 && state.drinks > 0 && (state.arcade === 0 || state.level >= 5);
  if (['SOFA', 'BIN', 'PLANT', 'NEON'].includes(label)) return state.level >= 5 && state.showOptional;
  return state.level >= 15;
}

/** Preserve funded purchases and remembered essential unlocks as demand fluctuates. */
export function revealPurchase(id: string, label: string, state: PurchaseProgress, unlocked: Set<string>, paid: number): boolean {
  const optional = ['SOFA', 'BIN', 'PLANT', 'NEON'].includes(label);
  if (paid > 0 || (!optional && unlocked.has(id))) return true;
  if (!purchaseVisible(id, label, state)) return false;
  if (!optional) unlocked.add(id);
  return true;
}
