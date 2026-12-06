export const PASS_FIRST_CLEAR = 10;
export const PASS_REPLAY = 1;
export const PREMIUM_PASS_PRICE = 250;
export const PASS_DURATION_MS = 30 * 60 * 1000;

export const PASS_COUPONS = ['refill', 'unlimited', 'tournament', 'maxUpgrade', 'vip', 'rent', 'vr'] as const;
export type PassCoupon = typeof PASS_COUPONS[number];
export type PassTrack = 'free' | 'premium';
export type PassReward =
  | { type: 'cash' | 'diamonds'; amount: number }
  | { type: 'part' | 'game'; id: string }
  | { type: 'coupon'; coupon: PassCoupon };

export interface PassLevel {
  level: number;
  xp: number;
  free: PassReward;
  premium: PassReward;
}

export const COUPON_LABELS: Record<PassCoupon, [string, string, string]> = {
  refill: ['Health refill', 'Restore all Game Lab lives when you use it.', 'coffee'],
  unlimited: ['Unlimited health', 'Play Game Lab for 30 minutes without losing lives.', 'clock'],
  tournament: ['Tournament pass', 'Cover the winner’s prize for one arena match.', 'trophy'],
  maxUpgrade: ['Max Upgrade coupon', 'Upgrade one owned internal PC component to Tier 5.', 'wrench'],
  vip: ['VIP invitation', 'Double the next paying guest’s bill.', 'star'],
  rent: ['Game Rent coupon', 'Rent one compatible Game Store title for 30 minutes.', 'ticket'],
  vr: ['VR Room coupon', 'Cover one equipment upgrade in a VR Room.', 'gamepad'],
};

const FREE_MILESTONES: Record<number, PassReward> = {
  5: { type: 'coupon', coupon: 'refill' },
  15: { type: 'coupon', coupon: 'refill' },
  26: { type: 'part', id: 'ssd_t3' },
  33: { type: 'coupon', coupon: 'refill' },
  45: { type: 'diamonds', amount: 20 },
  50: { type: 'game', id: 'far-sky' },
};

const PREMIUM_MILESTONES: Record<number, PassReward> = {
  3: { type: 'coupon', coupon: 'refill' },
  8: { type: 'coupon', coupon: 'rent' },
  12: { type: 'coupon', coupon: 'vip' },
  16: { type: 'coupon', coupon: 'unlimited' },
  20: { type: 'coupon', coupon: 'vr' },
  24: { type: 'coupon', coupon: 'tournament' },
  29: { type: 'part', id: 'cpu_t4' },
  34: { type: 'game', id: 'borderlines' },
  38: { type: 'part', id: 'gpu_t4' },
  42: { type: 'coupon', coupon: 'maxUpgrade' },
  46: { type: 'part', id: 'ram_t5' },
  50: { type: 'game', id: 'doomed' },
};

let xp = 0;
export const PASS_LEVELS: PassLevel[] = Array.from({ length: 50 }, (_, index) => {
  const level = index + 1;
  xp += 10 + 8 * Math.floor(index / 10);
  return {
    level, xp,
    free: FREE_MILESTONES[level] ?? (level % 4 === 0
      ? { type: 'diamonds', amount: 3 + Math.floor(level / 10) }
      : { type: 'cash', amount: 150 + 30 * level }),
    premium: PREMIUM_MILESTONES[level] ?? (level % 2 === 0
      ? { type: 'diamonds', amount: 5 + Math.floor(level / 5) }
      : { type: 'cash', amount: 400 + 100 * level }),
  };
});
