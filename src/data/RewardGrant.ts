import type { PassReward } from './GameLabPass.ts';
import type { ChestKind, StoreCoupon } from './PremiumStore.ts';

export type GrantItem = (PassReward & { rental?: boolean })
  | { type: 'ticket'; coupon: StoreCoupon }
  | { type: 'repair' }
  | { type: 'active'; name: string; detail: string; icon: 'premium' | 'upgrades' | 'star' | 'rewards' };

export interface RewardGrant {
  title: string;
  items: GrantItem[];
  chest?: { kind: ChestKind; index: number };
}

export function chestItems(kind: ChestKind, reward: { id: string; cash: number; gems: number }): GrantItem[] {
  return [
    { type: kind === 'game' ? 'game' : 'part', id: reward.id },
    { type: 'cash', amount: reward.cash },
    { type: 'diamonds', amount: reward.gems }
  ];
}
