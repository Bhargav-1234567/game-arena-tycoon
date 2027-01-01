import { STORE_GAMES } from './GameStore.ts';
import { PREMIUM_PASS_PRICE } from './GameLabPass.ts';
import { HARDWARE_PARTS, getPart } from './parts.ts';
import type { WorkshopState } from '../systems/WorkshopSystem.ts';

export const CHESTS = [
  { name: 'Rare', game: 40, spare: 30, odds: [35,35,22,7,1], cash: [250,750], gems: [1,3] },
  { name: 'Epic', game: 100, spare: 75, odds: [0,20,45,30,5], cash: [1000,3000], gems: [3,8] },
  { name: 'Legendary', game: 220, spare: 150, odds: [0,0,15,50,35], cash: [3000,8000], gems: [8,15] }
] as const;
export const COUPONS = {
  vip: ['VIP arrival', 15, 'Invite a VIP when the lounge is open.'],
  international: ['International', 250, 'Skip the league requirement once. Normal costs apply.'],
  hall: ['Hall rental', 100, 'Use a basic arena for one event. Normal costs apply.'],
  flyers: ['Flyers', 5, 'One free flyer campaign.'],
  newspaper: ['Newspaper', 10, 'One free newspaper campaign.'],
  web: ['Web ads', 20, 'One free web campaign.'],
  tv: ['TV ads', 40, 'One free TV campaign.'],
  unlimited: ['Unlimited health', 30, 'Play without losing lives for 30 minutes.'],
  rent: ['Game rental', 15, 'Rent a compatible game for 30 minutes.'],
  spareRent: ['Spare rental', 10, 'Borrow a part for one PC for 30 minutes.'],
  refill: ['Health refill', 10, 'Restore all Game Lab lives.'],
  game3: ['Rare game', 80, 'Choose one Tier 3 game.'],
  game4: ['Epic game', 180, 'Choose one Tier 4 game.'],
  game5: ['Legendary game', 400, 'Choose one Tier 5 game.'],
  spare3: ['Rare spare', 60, 'Choose one Tier 3 part.'],
  spare4: ['Epic spare', 125, 'Choose one Tier 4 part.'],
  spare5: ['Legendary spare', 250, 'Choose one Tier 5 part.']
} as const;
export type StoreCoupon = keyof typeof COUPONS;
export const CAMPAIGN_KEYS = ['flyers','newspaper','web','tv'] as const;
export const LOGIN = [3,4,5,6,7,8,10];
export const REPLAY_LIMIT = 5;
export const DAY_MS = 86400000;
export const CASH_AD_REWARDS = [250, 500, 1000] as const;
export const AD_OFFERS = [
  ['5 diamonds', 5], ['Rare chest', 1], ['Restore one life', 5], ['Double offline earnings', 2],
  ['VIP arrival', 2], ['Free repair', 3], ['Double session earnings · 5 min', 3],
  ...CASH_AD_REWARDS.map(amount => ['Cash · $' + amount.toLocaleString('en-US'), 1] as const)
] as const;
export const TEST_PRODUCTS = {
  diamonds_100: [49, 100], diamonds_250: [99, 250], diamonds_600: [199, 600], diamonds_1800: [499, 1800],
  premium_pass: [PREMIUM_PASS_PRICE, 0], starter_bundle: [99, 200], no_ads: [199, 0]
} as const;
export type Product = keyof typeof TEST_PRODUCTS;
export interface TestLedger {
  day: number;
  counts: number[];
  receipts: string[];
  starter: boolean;
  noAds: boolean;
  boostUntil: number;
  repairs: number;
}
export function newLedger(): TestLedger {
  return { day: 0, counts: AD_OFFERS.map(() => 0), receipts: [], starter: false, noAds: false,
    boostUntil: 0, repairs: 0 };
}
export type ChestKind = 'game' | 'spare';
export type PaidItem =
  | { kind: 'product'; id: Product }
  | { kind: 'coupon'; id: StoreCoupon }
  | { kind: 'upgrade'; quantity: number }
  | { kind: 'exchange'; quantity: number }
  | { kind: 'chest'; index: number; type: ChestKind; misses: number };
export interface PaidOrder { actionId: string; revision: number; item: PaidItem; earned: number }
export interface PaidGrant extends Omit<PaidOrder, 'revision'> {
  credit: number;
  debit: number;
  cash?: number;
  reward?: ReturnType<typeof grantChest>;
}
export function chestOdds(index: number, misses = 0): string {
  const chest = CHESTS[index];
  return (index === 2 && misses === 4 ? 'Tier 5 guaranteed (100%)' :
    'Tiers 1–5: ' + chest.odds.join('% / ') + '%') +
    ' · Equal chance per item within tier · $' + chest.cash.join('–') + ' + ' + chest.gems.join('–') + ' earned diamonds';
}
export interface StoreState {
  pendingOrder?: PaidOrder;
  paidRevision?: number;
  upgradeCredit?: number;
  sandbox?: TestLedger;
  coupons: Partial<Record<StoreCoupon, number>>;
  misses: Record<ChestKind, number>;
  loginDay: number;
  loginCount: number;
  replayDay: number;
  replayCount: number;
  spare?: { id: string; station: string; until: number };
}
export function newStore(): StoreState {
  return { coupons: {}, misses: { game: 0, spare: 0 }, loginDay: 0, loginCount: 0, replayDay: 0, replayCount: 0 };
}
export function validateStore(value: StoreState): void {
  const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
  const pending = value?.pendingOrder;
  if ((value?.upgradeCredit !== undefined && !count(value.upgradeCredit)) || (value?.paidRevision !== undefined && !count(value.paidRevision)) ||
      (pending !== undefined && (!pending || typeof pending.actionId !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(pending.actionId) || pending.revision !== (value.paidRevision ?? 0) ||
        !count(pending.earned) || !pending.item || !['chest','exchange','coupon','product','upgrade'].includes(pending.item.kind)))) {
    throw new Error('Invalid payment record.');
  }
  const test = value?.sandbox;
  if (test !== undefined && (!test || typeof test.starter !== 'boolean' || typeof test.noAds !== 'boolean' ||
    ![test.day,test.boostUntil,test.repairs].every(count) ||
    !Array.isArray(test.receipts) || !test.receipts.every(id => typeof id === 'string' && id.length > 0 && id.length <= 128) ||
    new Set(test.receipts).size !== test.receipts.length || !Array.isArray(test.counts) ||
    test.counts.length !== AD_OFFERS.length ||
    !test.counts.every((n,i) => count(n) && n <= AD_OFFERS[i][1]))) throw new Error('Invalid test reward history.');
  if (!value || !value.coupons || typeof value.coupons !== 'object' || Array.isArray(value.coupons) ||
      !Object.entries(value.coupons).every(([key,n]) => Object.hasOwn(COUPONS,key) && count(n)) ||
      !value.misses || ![value.misses.game,value.misses.spare].every(n => count(n) && n <= 4) ||
      ![value.loginDay,value.loginCount,value.replayDay,value.replayCount].every(count) ||
      value.replayCount > REPLAY_LIMIT || (value.spare !== undefined && (!value.spare ||
        typeof value.spare.station !== 'string' || !value.spare.station || !count(value.spare.until) ||
        !HARDWARE_PARTS.some(p => p.id === value.spare?.id)))) throw new Error('Invalid saved store data.');
}

export function spendDiamonds(state: WorkshopState, price: number): void {
  if (!Number.isSafeInteger(price) || price < 1 || state.diamonds < price) throw new Error('Not enough diamonds.');
  state.diamonds -= price;
}

export function grantItem(state: WorkshopState, kind: ChestKind, id: string, tier: number): string {
  const item = (kind === 'game' ? STORE_GAMES : HARDWARE_PARTS).find(i => i.id === id && i.tier === tier);
  if (!item) throw new Error('Select an eligible item.');
  const copy = { id: crypto.randomUUID(), stationId: null };
  if (kind === 'game') (state.gameLicenses ??= []).push({ ...copy, gameId: id });
  else state.parts.push({ ...copy, partId: id });
  return item.name;
}

export function openChest(state: WorkshopState, kind: ChestKind, index: number, random = Math.random) {
  const chest = CHESTS[index];
  if (!chest || (kind !== 'game' && kind !== 'spare')) throw new Error('Unknown chest.');
  spendDiamonds(state, chest[kind]);
  return grantChest(state, kind, index, random);
}

export function grantChest(state: WorkshopState, kind: ChestKind, index: number, random = Math.random) {
  const chest = CHESTS[index];
  const store = state.store ??= newStore();
  const roll = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  let r = roll(0,99);
  const tier = index === 2 && store.misses[kind] === 4 ? 5 : 1 + chest.odds.findIndex(n => (r -= n) < 0);
  const pool = (kind === 'game' ? STORE_GAMES : HARDWARE_PARTS).filter(item => item.tier === tier);
  const id = pool[roll(0,pool.length - 1)].id;
  const name = grantItem(state, kind, id, tier);
  if (index === 2) store.misses[kind] = tier === 5 ? 0 : store.misses[kind] + 1;
  const cash = roll(chest.cash[0],chest.cash[1]);
  const gems = roll(chest.gems[0],chest.gems[1]);
  state.diamonds += gems;
  return { id, name, tier, cash, gems };
}

export function replayReward(state: WorkshopState, day: number): number {
  const store = state.store ??= newStore();
  if (day > store.replayDay) { store.replayDay = day; store.replayCount = 0; }
  if (day < store.replayDay || store.replayCount >= REPLAY_LIMIT) return 0;
  store.replayCount++;
  return 1;
}

export function rentalPart(store: StoreState | undefined, station: string) {
  const rent = store?.spare;
  return rent && rent.station === station && rent.until > Date.now() ? getPart(rent.id) : undefined;
}

export function maxPrice(full: number, tracks: { level: number; costs: readonly number[] }[]): number {
  let total = 0, left = 0;
  for (const { level, costs } of tracks) {
    for (let step = 1; step < costs.length; step++) {
      total += costs[step];
      if (step >= level) left += costs[step];
    }
  }
  return total ? Math.ceil(full * left / total) : 0;
}

// Save a projected upgrade before updating the visual model.
export function commitFields<T extends object>(target: T, changes: Partial<T>, save: () => void) {
  const before: Partial<T> = {};
  for (const key in changes) before[key] = target[key];
  Object.assign(target, changes);
  try { save(); }
  catch (error) { Object.assign(target, before); throw error; }
}
