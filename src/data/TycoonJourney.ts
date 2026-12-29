import { JOURNEY_GAMES } from './GameStore.ts';
import type { GrantItem } from './RewardGrant.ts';

const specials: GrantItem[] = [
  { type: 'part', id: 'cpu_t2' }, { type: 'ticket', coupon: 'vip' },
  { type: 'part', id: 'gpu_t3' }, { type: 'ticket', coupon: 'unlimited' },
  { type: 'ticket', coupon: 'spare3' }, { type: 'part', id: 'ram_t4' },
  { type: 'ticket', coupon: 'game4' }, { type: 'ticket', coupon: 'international' },
  { type: 'ticket', coupon: 'spare5' }, { type: 'part', id: 'gpu_t5' }
];

export function milestone(level: number): GrantItem[] {
  if (!Number.isSafeInteger(level) || level < 1) throw new Error('Invalid business level.');
  if (level % 5 === 2) return [{ type: 'diamonds', amount: Math.min(7, 5 + Math.floor(level / 35)) }];
  const amount = 500 + level * 100 + Math.max(0, level - 25) * 20 +
    Math.max(0, level - 50) * 40 + Math.max(0, level - 75) * 40;
  const items: GrantItem[] = [{ type: 'cash', amount }];
  if (level % 5 === 0) {
    const game = JOURNEY_GAMES[level / 10 - 1];
    items.push(game ? { type: 'game', id: game.id } :
      { ...specials[level <= 100 ? Math.floor(level / 10) : 6 + (level / 5 - 21) % 4] });
  }
  return items;
}

export const AVATARS = ['happy', 'gamer', 'guide', 'excited', 'celebrate', 'manager', 'host', 'analyst', 'cash'];
export const avatarUrl = (id = 'happy') => '/assets/training/alex-' + id + '.png';

export const ranks = [
  [0, 'Beginner'], [3000, 'Entrepreneur'], [10000, 'Business Owner'],
  [20000, 'Magnate'], [50000, 'Tycoon'], [100000, 'Empire']
] as const;

export const arenaValue = (cash: number, stations: number, reputation: number) =>
  Math.round(cash + stations * 1200 + reputation * 30);
