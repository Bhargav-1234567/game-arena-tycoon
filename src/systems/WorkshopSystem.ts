import { AD_OFFERS, CASH_AD_REWARDS, grantChest, newLedger, TEST_PRODUCTS, type Product } from '../data/PremiumStore.ts';
import { COUPONS, DAY_MS, LOGIN, grantItem, newStore, openChest, rentalPart, replayReward, spendDiamonds, validateStore,
  type ChestKind, type StoreCoupon, type StoreState } from '../data/PremiumStore.ts';
import type { PassCoupon, PassTrack } from '../data/GameLabPass.ts';
import { chestItems, type RewardGrant } from '../data/RewardGrant.ts';
import { PASS_FIRST_CLEAR, PASS_REPLAY, PASS_COUPONS, PASS_DURATION_MS, PASS_LEVELS } from '../data/GameLabPass.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { getPart, HARDWARE_PARTS, PART_SLOTS } from '../data/parts.ts';
import type { PartSlot } from '../data/parts.ts';
import { getLevel } from '../puzzle/catalog.ts';
import type { BoosterKind } from '../puzzle/catalog.ts';
import { MatchBoard } from '../puzzle/MatchBoard.ts';
import type { BoardSnapshot, MoveResult } from '../puzzle/MatchBoard.ts';

export type { BoosterKind } from '../puzzle/catalog.ts';
export interface OwnedPart { id: string; partId: string; stationId: string | null; }
export interface GameLicense {
  id: string;
  gameId: string;
  stationId: string | null;
  expiresAt?: number;
}

export interface PuzzleSession {
  diamondReward?: number;
  id: string;
  level: number;
  rewardPartId: string;
  passRewardPartId?: string;
  changeCount: number;
  board: BoardSnapshot;
  movesLeft: number;
  collected: number;
  score: number;
  status: 'playing' | 'won' | 'lost';
}
export interface MiniGameProgress {
  currentLevel: number;
  completedLevels: number[];
  bestScore: number;
  bestDistance: number;
  sessionsCompleted: number;
}
export interface LivesState {
  current: number;
  max: number;
  recoveryIntervalMs: number;
  nextRecoveryAt: number | null;
  lastConsumedKey?: string;
}
export interface LivesSnapshot extends LivesState {
  msUntilNext: number;
}
export interface WorkshopState {
  offlineBonus?: number;
  store?: StoreState;
  hardwareDropClears?: string[];
  diamonds: number;
  highestUnlocked: number;
  completed: number[];
  wins: number;
  parts: OwnedPart[];
  boosters: Record<BoosterKind, number>;
  charge: number;
  lifelinesEarned?: number;
  session: PuzzleSession | null;
  miniGames?: Record<string, MiniGameProgress>;
  cityRushStarted?: boolean;
  lives?: LivesState;
  pass?: { points: number; nextReward: number; spares: number };
  ownedGames?: string[];
  gameLicenses?: GameLicense[];
  passAccess?: {
    premium: boolean;
    claimedFree: number[];
    claimedPremium: number[];
    coupons: Partial<Record<PassCoupon, number>>;
    unlimitedUntil?: number;
    vipArmed?: boolean;
    rental?: { id: string; until: number };
  };
}

export function passProgress(state: WorkshopState) {
  const points = state.pass?.points ?? 0;
  const level = PASS_LEVELS.filter((entry) => points >= entry.xp).length;
  return { points, level, next: PASS_LEVELS[level], premium: state.passAccess?.premium ?? false };
}

export const LIFE_CONFIG = {
  maxLives: 5,
  initialLives: 5,
  recoveryIntervalMs: 30 * 60 * 1000,
} as const;

export function newLivesState(): LivesState {
  return {
    current: LIFE_CONFIG.initialLives,
    max: LIFE_CONFIG.maxLives,
    recoveryIntervalMs: LIFE_CONFIG.recoveryIntervalMs,
    nextRecoveryAt: null,
  };
}

export function syncLivesState(raw: LivesState | undefined, now = Date.now()): { state: LivesState; changed: boolean } {
  const base: LivesState = raw
    ? {
      current: Math.max(0, Math.min(raw.max, raw.current)),
      max: raw.max,
      recoveryIntervalMs: raw.recoveryIntervalMs,
      nextRecoveryAt: raw.nextRecoveryAt,
      ...(raw.lastConsumedKey ? { lastConsumedKey: raw.lastConsumedKey } : {}),
    }
    : newLivesState();
  let changed = !raw;

  if (base.current >= base.max) {
    if (base.nextRecoveryAt !== null) { base.nextRecoveryAt = null; changed = true; }
    return { state: base, changed };
  }

  // Guard against missing or corrupted far-future timestamps.
  const maxWindow = base.max * base.recoveryIntervalMs;
  if (base.nextRecoveryAt === null || !Number.isFinite(base.nextRecoveryAt) || base.nextRecoveryAt > now + maxWindow) {
    base.nextRecoveryAt = now + base.recoveryIntervalMs;
    return { state: base, changed: true };
  }

  if (now >= base.nextRecoveryAt) {
    const gained = 1 + Math.floor((now - base.nextRecoveryAt) / base.recoveryIntervalMs);
    base.current = Math.min(base.max, base.current + gained);
    if (base.current >= base.max) {
      base.nextRecoveryAt = null;
    } else {
      base.nextRecoveryAt += gained * base.recoveryIntervalMs;
    }
    changed = true;
  }
  return { state: base, changed };
}

export const STARTING_DIAMONDS = 25;
export const WIN_DIAMONDS = 5;
const integer = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function newWorkshopState(): WorkshopState {
  return {
    diamonds: STARTING_DIAMONDS, highestUnlocked: 1, completed: [], wins: 0, parts: [],
    boosters: { gpu: 2, cpu: 2, mouse: 2, cooling: 2 }, charge: 0, lifelinesEarned: 0, session: null,
    lives: newLivesState()
  };
}

/** One owner per part; every money/reward/equipment operation is persisted before publication. */
export class WorkshopSystem {
  private value: WorkshopState;
  private listeners = new Set<() => void>();
  public persist: (state: WorkshopState, cashChange?: number) => boolean = () => false;
  public getCash: () => number = () => 0;
  public onGrant?: (grant: RewardGrant) => void;
  public getStationIds: () => string[] = () => [];
  public stationExists: (id: string) => boolean = () => false;

  readonly sandbox?: 'android' | 'browser';
  constructor(state = newWorkshopState(), sandbox?: 'android' | 'browser') {
    this.sandbox = sandbox;
    WorkshopSystem.validate(state);
    this.value = structuredClone(state);
    const counts = this.value.store?.sandbox?.counts;
    if (counts) while (counts.length < AD_OFFERS.length) counts.push(0);
    this.value.gameLicenses ??= (state.ownedGames ?? []).map((gameId) => ({
      id: crypto.randomUUID(), gameId, stationId: null,
    }));
    const legacyRental = this.value.passAccess?.rental;
    if (legacyRental) {
      this.value.gameLicenses.push({
        id: crypto.randomUUID(), gameId: legacyRental.id, stationId: null, expiresAt: legacyRental.until,
      });
      delete this.value.passAccess!.rental;
    }
    delete this.value.ownedGames;
  }

  hasPerformancePart(stationId: string): boolean {
    const rental = rentalPart(this.value.store, stationId);
    if (rental && ['cpu','gpu'].includes(rental.slot)) return true;
    return this.value.parts.some(part => part.stationId === stationId && ['cpu', 'gpu'].includes(getPart(part.partId).slot));
  }

  installedTiers(stationId: string): Partial<Record<PartSlot, number>> {
    const result: Partial<Record<PartSlot, number>> = {};
    for (const instance of this.value.parts) {
      if (instance.stationId !== stationId) continue;
      const part = getPart(instance.partId);
      result[part.slot] = part.tier;
    }
    const rental = rentalPart(this.value.store, stationId);
    if (rental) result[rental.slot] = Math.max(result[rental.slot] ?? 1, rental.tier);
    return result;
  }

  stationTiers(stationId: string): Record<PartSlot, number> {
    const tiers = Object.fromEntries(PART_SLOTS.map((slot) => [slot, 1])) as Record<PartSlot, number>;
    return Object.assign(tiers, this.installedTiers(stationId));
  }

  stationBuild(stationId: string): number {
    return Math.min(...Object.values(this.stationTiers(stationId)));
  }

  buyGame(id: string): void {
    const game = STORE_GAMES.find((entry) => entry.id === id);
    if (!game) throw new Error('This title is unavailable.');
    if (!this.getStationIds().some((stationId) => this.stationBuild(stationId) >= game.tier)) {
      throw new Error('Upgrade all six parts on a PC to unlock this title.');
    }
    if (this.getCash() < game.price) throw new Error('Your lounge needs more cash.');
    this.transact((draft) => { (draft.gameLicenses ??= []).push({ id: crypto.randomUUID(), gameId: id, stationId: null }); }, -game.price);
    this.onGrant?.({ title: 'Game purchased', items: [{ type: 'game', id }] });
  }

  gameLicenses(now = Date.now()): GameLicense[] {
    return (this.value.gameLicenses ?? []).filter((copy) => copy.expiresAt === undefined || copy.expiresAt > now)
      .map((copy) => ({ ...copy }));
  }

  playableGames(stationId: string, now = Date.now()): string[] {
    const build = this.stationBuild(stationId);
    return this.gameLicenses(now).filter((copy) => copy.stationId === stationId &&
      STORE_GAMES.some((game) => game.id === copy.gameId && game.tier <= build)).map((copy) => copy.gameId);
  }

  reservedCopy = (_id: string) => false;
  reservedPC = (_id: string) => false;

  installGame(copyId: string, stationId: string): void {
    if (this.reservedCopy(copyId)) throw new Error('This copy is reserved for the tournament.');
    if (!this.stationExists(stationId)) throw new Error('That PC no longer exists.');
    const build = this.stationBuild(stationId);
    this.transact((draft) => {
      const copies = draft.gameLicenses ?? [];
      const copy = copies.find((entry) => entry.id === copyId && entry.stationId === null);
      if (!copy) throw new Error('That copy is no longer available.');
      const game = STORE_GAMES.find((entry) => entry.id === copy.gameId)!;
      if (build < game.tier) throw new Error(`This title requires Build ${game.tier}.`);
      if (copies.some((entry) => entry.gameId === copy.gameId && entry.stationId === stationId)) {
        throw new Error('This PC already has a copy of that title.');
      }
      copy.stationId = stationId;
    });
  }

  uninstallGame(copyId: string, stationId: string): void {
    this.transact((draft) => {
      const copy = draft.gameLicenses?.find((entry) => entry.id === copyId && entry.stationId === stationId);
      if (!copy) throw new Error('That copy is no longer installed on this PC.');
      copy.stationId = null;
    });
  }

  get doubleSessions(): boolean {
    return !!this.sandbox && (this.value.store?.sandbox?.boostUntil ?? 0) > Date.now();
  }

  get offlineBonus(): number { return this.value.offlineBonus ?? 0; }
  get repairCredits(): number { return this.value.store?.sandbox?.repairs ?? 0; }
  get automaticAdsEnabled(): boolean { return !!this.sandbox && !this.value.store?.sandbox?.noAds; }

  creditOfflineIncome(amount: number): void {
    if (!Number.isSafeInteger(amount) || amount <= 0) return;
    this.transact(draft => { draft.offlineBonus = amount; }, amount);
    this.onGrant?.({ title: 'Offline earnings', items: [{ type: 'cash', amount }] });
  }

  private testDraft(receipt: string) {
    if (!this.sandbox) throw new Error('Test rewards disabled.');
    const draft = this.state;
    const ledger = (draft.store ??= newStore()).sandbox ??= newLedger();
    if (!receipt || ledger.receipts.includes(receipt)) throw new Error('Already processed.');
    ledger.receipts.push(receipt);
    return { draft, ledger };
  }

  simulatePurchase(id: Product, receipt: string, result: 'approved' | 'cancelled' | 'declined' | 'pending') {
    if (!Object.hasOwn(TEST_PRODUCTS, id)) throw new Error('Unknown product.');
    if (result !== 'approved') return 'Test payment ' + result + '. Nothing granted.';
    const { draft, ledger } = this.testDraft(receipt);
    const access = this.passAccess(draft);
    const day = Math.floor(Date.now() / DAY_MS);
    if ((id === 'starter_bundle' && ledger.starter) || (id === 'premium_pass' && access.premium) ||
        (id === 'no_ads' && ledger.noAds) || (id === 'monthly_membership' && ledger.membershipEnd > day)) {
      throw new Error('Already owned.');
    }
    let cash = 0;
    const amount = TEST_PRODUCTS[id][1];
    draft.diamonds += amount;
    let details = amount ? '+' + amount + ' diamonds' : 'Unlocked';
    const grant: RewardGrant = { title: 'Test purchase complete', items: [] };
    if (amount) grant.items.push({ type: 'diamonds', amount });
    if (id === 'premium_pass') grant.items.push({ type: 'active', icon: 'premium', name: 'Premium Pass', detail: 'Premium rewards unlocked' });
    if (id === 'no_ads') grant.items.push({ type: 'active', icon: 'rewards', name: 'No Ads', detail: 'Automatic ads disabled' });
    if (id === 'premium_pass') access.premium = true;
    if (id === 'no_ads') ledger.noAds = true;
    if (id === 'monthly_membership') {
      ledger.membershipEnd = day + 30;
      ledger.lastClaim = day;
      grant.items.push({ type: 'active', icon: 'premium', name: 'Monthly membership',
        detail: 'Active until ' + new Date(ledger.membershipEnd * DAY_MS).toISOString().slice(0, 10) + ' UTC' });
    }
    if (id === 'starter_bundle') {
      ledger.starter = true;
      access.coupons.vip = (access.coupons.vip ?? 0) + 1;
      const r = grantChest(draft,'game',1);
      grant.title = 'Starter Bundle · Test purchase';
      grant.chest = { kind: 'game', index: 1 };
      grant.items.push({ type: 'coupon', coupon: 'vip' }, ...chestItems('game', r));
      cash = r.cash;
      details += ' · VIP coupon · ' + r.name + ' · $' + cash + ' · +' + r.gems + ' diamonds';
    }
    this.commitWorkshop(draft, cash);
    this.onGrant?.(grant);
    return 'Test payment approved · ' + details;
  }

  claimMembership() {
    const day = Math.floor(Date.now() / DAY_MS);
    const { draft, ledger } = this.testDraft('membership-' + day);
    if (day >= ledger.membershipEnd || day <= ledger.lastClaim) throw new Error('Daily membership reward unavailable.');
    draft.diamonds += TEST_PRODUCTS.monthly_membership[1];
    ledger.lastClaim = day;
    this.commitWorkshop(draft);
    this.onGrant?.({ title: 'Membership reward', items: [{ type: 'diamonds', amount: TEST_PRODUCTS.monthly_membership[1] }] });
  }

  adRemaining(index: number) {
    if (!this.sandbox || !AD_OFFERS[index]) return 0;
    const ledger = this.value.store?.sandbox;
    const day = Math.floor(Date.now() / DAY_MS);
    if (ledger && day < ledger.day) return 0;
    return AD_OFFERS[index][1] - (ledger?.day === day ? ledger.counts[index] : 0);
  }

  adBlock(index: number) {
    if (this.adRemaining(index) <= 0) return 'Daily limit reached';
    if (index === 2 && this.getLives().current >= this.getLives().max) return 'Lives full';
    if (index === 3 && !this.offlineBonus) return 'No offline earnings available';
    if (index === 4 && this.vipPending) return 'VIP pending';
    if (index === 6 && this.doubleSessions) return 'Boost active';
    return '';
  }

  rewardTestAd(index: number, receipt: string, earned: boolean, spare = false) {
    if (!earned) return 'Ad closed early. No reward granted.';
    const { draft, ledger } = this.testDraft(receipt);
    const reason = this.adBlock(index);
    if (reason) throw new Error(reason);
    const day = Math.floor(Date.now() / DAY_MS);
    if (day > ledger.day) { ledger.counts.fill(0); ledger.day = day; }
    ledger.counts[index]++;
    let cash = 0;
    let message: string = AD_OFFERS[index][0];
    const grant: RewardGrant = { title: 'Ad reward', items: [] };
    switch (index) {
      case 0: draft.diamonds += 5; grant.items.push({ type: 'diamonds', amount: 5 }); break;
      case 1: {
        const kind = spare ? 'spare' : 'game';
        const r = grantChest(draft, kind, 0);
        grant.chest = { kind, index: 0 };
        grant.items.push(...chestItems(kind, r));
        cash = r.cash;
        message = r.name + ' · $' + r.cash + ' · +' + r.gems + ' diamonds';
        break;
      }
      case 2: {
        const { state } = syncLivesState(draft.lives);
        state.current++;
        if (state.current === state.max) state.nextRecoveryAt = null;
        draft.lives = state;
        grant.items.push({ type: 'active', icon: 'rewards', name: '+1 life', detail: state.current + '/' + state.max + ' lives' });
        break;
      }
      case 3:
        cash = this.offlineBonus;
        delete draft.offlineBonus;
        message = 'Offline earnings doubled · +$' + cash.toLocaleString('en-US');
        break;
      case 4: {
        const pass = this.passAccess(draft);
        pass.coupons.vip = (pass.coupons.vip ?? 0) + 1;
        pass.vipArmed = true;
        message = 'VIP invited · Arrives when the lounge is open';
        grant.items.push({ type: 'active', icon: 'star', name: 'VIP invited', detail: 'Arrives when the lounge is open' });
        break;
      }
      case 5: ledger.repairs++; message = 'Repair credit ready'; grant.items.push({ type: 'repair' }); break;
      case 6:
        ledger.boostUntil = Date.now() + 300000;
        grant.items.push({ type: 'active', icon: 'upgrades', name: 'Double session earnings', detail: 'Active for 5 minutes' });
        break;
      default: cash = CASH_AD_REWARDS[index - 7]; break;
    }
    if (cash && !grant.chest) grant.items.push({ type: 'cash', amount: cash });
    this.commitWorkshop(draft, cash);
    this.onGrant?.(grant);
    return 'Reward · ' + message;
  }

  redeemRepair(save: (state: WorkshopState) => boolean) {
    if (!this.sandbox || !this.value.store?.sandbox?.repairs) throw new Error('No repair credits.');
    this.transact(draft => { draft.store!.sandbox!.repairs--; }, 0, save);
  }

  get vipPending() { return !!this.value.passAccess?.vipArmed; }
  private expiredRental = 0;
  checkSpareExpiry(): void {
    const until = this.value.store?.spare?.until;
    if (until && until !== this.expiredRental && until <= Date.now()) {
      this.expiredRental = until;
      for (const listener of this.listeners) listener();
    }
  }

  get store(): StoreState { return structuredClone(this.value.store ?? newStore()); }

  purchaseChest(kind: ChestKind, index: number) {
    const draft = this.state;
    const reward = openChest(draft, kind, index);
    this.commitWorkshop(draft, reward.cash);
    this.onGrant?.({ title: 'Chest opened', chest: { kind, index }, items: chestItems(kind, reward) });
    return reward;
  }

  claimDaily(): number {
    const day = Math.floor(Date.now() / DAY_MS);
    let reward = 0;
    this.transact(draft => {
      const store = draft.store ??= newStore();
      if (store.loginDay >= day) throw new Error('Already claimed today.');
      reward = LOGIN[store.loginCount % LOGIN.length];
      store.loginDay = day;
      store.loginCount++;
      draft.diamonds += reward;
    });
    this.onGrant?.({ title: 'Daily reward', items: [{ type: 'diamonds', amount: reward }] });
    return reward;
  }

  storeCount(key: StoreCoupon): number {
    return PASS_COUPONS.includes(key as PassCoupon) ? this.couponCount(key as PassCoupon) : this.value.store?.coupons[key] ?? 0;
  }

  buyCoupon(key: StoreCoupon): void {
    if (!Object.hasOwn(COUPONS, key)) throw new Error('Unknown coupon.');
    this.transact(draft => {
      spendDiamonds(draft, COUPONS[key][1]);
      if (PASS_COUPONS.includes(key as PassCoupon)) {
        const bag = this.passAccess(draft).coupons, id = key as PassCoupon;
        bag[id] = (bag[id] ?? 0) + 1;
      } else {
        const bag = (draft.store ??= newStore()).coupons;
        bag[key] = (bag[key] ?? 0) + 1;
      }
    });
    this.onGrant?.({ title: 'Coupon purchased', items: [{ type: 'ticket', coupon: key }] });
  }

  redeemStore(keys: StoreCoupon[], persist: (draft: WorkshopState) => boolean, change?: (draft: WorkshopState) => void): void {
    this.transact(draft => {
      const store = draft.store ??= newStore();
      for (const key of keys) {
        const count = store.coupons[key] ?? 0;
        if (!count) throw new Error('Coupon unavailable.');
        store.coupons[key] = count - 1;
      }
      change?.(draft);
    }, 0, persist);
  }

  chooseItem(key: StoreCoupon, id: string): string {
    if (!/^(game|spare)[345]$/.test(key)) throw new Error('Invalid selection coupon.');
    let name = '';
    this.redeemStore([key], this.persist, draft => {
      name = grantItem(draft, key.startsWith('game') ? 'game' : 'spare', id, Number(key.slice(-1)));
    });
    this.onGrant?.({ title: 'Selection confirmed', items: [{ type: key.startsWith('game') ? 'game' : 'part', id }] });
    return name;
  }

  rentPart(id: string, station: string): void {
    if (!this.stationExists(station) || this.reservedPC(station)) throw new Error('Choose an available PC.');
    const part = getPart(id);
    if ((this.installedTiers(station)[part.slot] ?? 1) >= part.tier) throw new Error('Choose a stronger part.');
    if ((this.value.store?.spare?.until ?? 0) > Date.now()) throw new Error('A spare rental is active.');
    this.redeemStore(['spareRent'], this.persist, draft => {
      draft.store!.spare = { id, station, until: Date.now() + PASS_DURATION_MS };
    });
    this.onGrant?.({ title: 'Spare rental', items: [{ type: 'active', name: part.name, detail: 'Installed for 30 minutes', icon: 'upgrades' }] });
  }

  purchaseUpgrade(price: number, persist: (draft: WorkshopState) => boolean): void {
    this.transact(draft => spendDiamonds(draft, price), 0, persist);
  }

  private passAccess(draft: WorkshopState): NonNullable<WorkshopState['passAccess']> {
    return draft.passAccess ??= { premium: false, claimedFree: [], claimedPremium: [], coupons: {} };
  }

  claimPass(track?: PassTrack, level?: number): void {
    const access = this.value.passAccess;
    const highest = passProgress(this.value).level;
    const claims = PASS_LEVELS.slice(0, highest).flatMap((entry) => {
      if (level !== undefined && entry.level !== level) return [];
      const tracks: PassTrack[] = track ? [track] : ['free', 'premium'];
      return tracks.filter((lane) => lane === 'free'
        ? !access?.claimedFree.includes(entry.level)
        : access?.premium && !access.claimedPremium.includes(entry.level))
        .map((lane) => ({ lane, entry }));
    });
    if (!claims.length) throw new Error('There are no rewards ready to claim.');
    const cash = claims.reduce((total, { lane, entry }) => {
      const reward = entry[lane];
      return total + (reward.type === 'cash' ? reward.amount : 0);
    }, 0);
    this.transact((draft) => {
      const pass = this.passAccess(draft);
      for (const { lane, entry } of claims) {
        const reward = entry[lane];
        if (reward.type === 'diamonds') draft.diamonds += reward.amount;
        if (reward.type === 'part') draft.parts.push({ id: crypto.randomUUID(), partId: reward.id, stationId: null });
        if (reward.type === 'coupon') pass.coupons[reward.coupon] = (pass.coupons[reward.coupon] ?? 0) + 1;
        if (reward.type === 'game') {
          (draft.gameLicenses ??= []).push({ id: crypto.randomUUID(), gameId: reward.id, stationId: null });
        }
        (lane === 'free' ? pass.claimedFree : pass.claimedPremium).push(entry.level);
      }
    }, cash);
    this.onGrant?.({ title: 'Game Lab Pass rewards', items: claims.map(({ lane, entry }) => entry[lane]) });
  }

  couponCount(coupon: PassCoupon): number {
    return this.value.passAccess?.coupons[coupon] ?? 0;
  }

  armVIPInvitation(): void {
    this.transact((draft) => {
      const pass = this.passAccess(draft);
      if (!pass.coupons.vip || pass.vipArmed) throw new Error('An invitation is already active or unavailable.');
      pass.vipArmed = true;
    });
  }

  useArmedVIPInvitation(persist?: (draft: WorkshopState) => boolean): boolean {
    if (!this.value.passAccess?.vipArmed) return false;
    this.useCoupon('vip', (draft) => { this.passAccess(draft).vipArmed = false; }, persist);
    return true;
  }

  hardwareOffer(partId: string): { cost: number; unlocked: boolean } {
    const part = getPart(partId);
    const level = passProgress(this.value).level;
    const advancedClears = [
      this.value.completed.includes(60),
      this.value.miniGames?.game_02?.completedLevels.includes(12),
      this.value.miniGames?.game_03?.completedLevels.includes(7),
      this.value.miniGames?.game_04?.completedLevels.includes(8),
    ].filter(Boolean).length;
    const legacyIndex = HARDWARE_PARTS.indexOf(part);
    const unlocked = legacyIndex < (this.value.pass?.nextReward ?? 0) ||
      (level >= [0, 10, 20, 34, 46][part.tier - 1] && advancedClears >= [0, 0, 0, 1, 2][part.tier - 1]);
    return { cost: [6, 16, 30, 50, 75][part.tier - 1], unlocked };
  }

  redeemSpare(partId: string): void {
    const { cost, unlocked } = this.hardwareOffer(partId);
    if (!unlocked) throw new Error('Reach the required pass level and expert milestones to exchange for this part.');
    this.transact((draft) => {
      const pass = draft.pass;
      if (!pass || pass.spares < cost) throw new Error('Earn more spare credits in Game Lab.');
      pass.spares -= cost;
      draft.parts.push({ id: crypto.randomUUID(), partId, stationId: null });
    });
    this.onGrant?.({ title: 'Hardware exchange', items: [{ type: 'part', id: partId }] });
  }

  useCoupon(coupon: PassCoupon, update?: (draft: WorkshopState) => void,
    persist?: (draft: WorkshopState) => boolean): void {
    this.transact((draft) => {
      const pass = this.passAccess(draft);
      const count = pass.coupons[coupon] ?? 0;
      if (!count) throw new Error('This coupon is unavailable.');
      update?.(draft);
      pass.coupons[coupon] = count - 1;
    }, 0, persist);
  }

  activateHealthCoupon(coupon: 'refill' | 'unlimited', now = Date.now()): void {
    this.useCoupon(coupon, (draft) => {
      if (coupon === 'unlimited') {
        if (this.hasUnlimitedHealth(now)) throw new Error('Unlimited health is already active.');
        this.passAccess(draft).unlimitedUntil = now + PASS_DURATION_MS;
      } else {
        const { state } = syncLivesState(draft.lives, now);
        if (state.current === state.max) throw new Error('Your lives are already full.');
        draft.lives = { ...state, current: state.max, nextRecoveryAt: null };
      }
    });
  }

  hasUnlimitedHealth(now = Date.now()): boolean {
    return (this.value.passAccess?.unlimitedUntil ?? 0) > now;
  }

  upgradeWithCoupon(instanceId: string): void {
    this.useCoupon('maxUpgrade', (draft) => {
      const instance = draft.parts.find((part) => part.id === instanceId);
      if (!instance) throw new Error('Select an owned component.');
      const part = getPart(instance.partId);
      if (part.tier === 5) throw new Error('This component already has the maximum tier.');
      instance.partId = getPart(part.slot + '_t5').id;
    });
    const part = this.value.parts.find(part => part.id === instanceId)!;
    this.onGrant?.({ title: 'Component upgraded', items: [{ type: 'part', id: part.partId }] });
  }

  rentGame(id: string, now = Date.now()): void {
    const game = STORE_GAMES.find((entry) => entry.id === id);
    if (!game || !this.getStationIds().some((station) => this.stationBuild(station) >= game.tier)) {
      throw new Error('A compatible PC is required to rent this title.');
    }
    this.useCoupon('rent', (draft) => {
      const copies = draft.gameLicenses ??= [];
      if (copies.some((copy) => copy.expiresAt !== undefined && copy.expiresAt > now)) throw new Error('A rental is already active.');
      copies.push({ id: crypto.randomUUID(), gameId: id, stationId: null, expiresAt: now + PASS_DURATION_MS });
    });
    this.onGrant?.({ title: 'Game rental', items: [{ type: 'game', id, rental: true }] });
  }

  private awardHardwareDrop(draft: WorkshopState, clearId: string): void {
    const clears = draft.hardwareDropClears ??= [];
    if (clears.length >= 5 || clears.includes(clearId)) return;
    clears.push(clearId);
    const progress = passProgress(draft).level;
    const maxTier = progress >= 46 ? 5 : progress >= 34 ? 4 : progress >= 20 ? 3 : progress >= 10 ? 2 : 1;
    const roll = Math.random();
    const tier = Math.min(maxTier, roll < .60 ? 1 : roll < .85 ? 2 : roll < .96 ? 3 : roll < .995 ? 4 : 5);
    const pool = HARDWARE_PARTS.filter(part => part.tier === tier);
    const part = pool[Math.floor(Math.random() * pool.length)];
    draft.parts.push({ id: crypto.randomUUID(), partId: part.id, stationId: null });
  }

  private awardPassProgress(draft: WorkshopState, firstClear: boolean): void {
    const pass = draft.pass ??= { points: 0, nextReward: 0, spares: 0 };
    pass.spares += firstClear ? 3 : 1;
    pass.points += firstClear ? PASS_FIRST_CLEAR : PASS_REPLAY;
  }

  get introductoryDropsRemaining() { return Math.max(0, 5 - (this.value.hardwareDropClears?.length ?? 0)); }

  get state(): WorkshopState {
    const snapshot = structuredClone(this.value);
    snapshot.gameLicenses = this.gameLicenses();
    return snapshot;
  }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }

  static validate(state: WorkshopState): void {
    if (state?.store !== undefined) validateStore(state.store);
    if (!state || !integer(state.diamonds) || !integer(state.highestUnlocked, 1, 100) ||
      !integer(state.wins) || !integer(state.charge, 0, 5) ||
      (state.lifelinesEarned !== undefined && !integer(state.lifelinesEarned)) || !Array.isArray(state.completed) ||
      state.completed.some((level) => !integer(level, 1, 100)) || new Set(state.completed).size !== state.completed.length ||
      !Array.isArray(state.parts) || state.parts.length > 100000 || !state.boosters ||
      (['gpu', 'cpu', 'mouse', 'cooling'] as const).some((kind) => !integer(state.boosters[kind]))) {
      throw new Error('The saved workshop is invalid.');
    }
    if (state.pass !== undefined && (!state.pass || !integer(state.pass.points) ||
      !integer(state.pass.nextReward, 0, 30) || !integer(state.pass.spares))) {
      throw new Error('The saved Game Lab Pass is invalid.');
    }
    if (state.ownedGames !== undefined && (!Array.isArray(state.ownedGames) ||
      new Set(state.ownedGames).size !== state.ownedGames.length ||
      state.ownedGames.some((id) => !STORE_GAMES.some((game) => game.id === id)))) {
      throw new Error('The saved game library is invalid.');
    }
    if (state.hardwareDropClears !== undefined && (!Array.isArray(state.hardwareDropClears) ||
      state.hardwareDropClears.length > 5 || new Set(state.hardwareDropClears).size !== state.hardwareDropClears.length ||
      state.hardwareDropClears.some(id => typeof id !== 'string' || !/^game_0[1-4]:[0-9]+$/.test(id)))) throw new Error('Invalid hardware drop rewards.');
    if (state.gameLicenses !== undefined) {
      const ids = new Set<string>();
      const installations = new Set<string>();
      if (!Array.isArray(state.gameLicenses) || state.gameLicenses.length > 100000 ||
        (state.ownedGames?.length ?? 0) > 0 || state.gameLicenses.some((copy) => {
          if (!copy || typeof copy.id !== 'string' || !copy.id || ids.has(copy.id) ||
            !STORE_GAMES.some((game) => game.id === copy.gameId) ||
            (copy.stationId !== null && (typeof copy.stationId !== 'string' || !copy.stationId)) ||
            (copy.expiresAt !== undefined && !integer(copy.expiresAt))) return true;
          ids.add(copy.id);
          if (!copy.stationId) return false;
          const key = JSON.stringify([copy.stationId, copy.gameId]);
          if (installations.has(key)) return true;
          installations.add(key);
          return false;
        })) throw new Error('The saved game licenses are invalid.');
    }
    const access = state.passAccess;
    if (access !== undefined) {
      const validClaims = (claims: number[]) => Array.isArray(claims) &&
        new Set(claims).size === claims.length && claims.every((level) => integer(level, 1, PASS_LEVELS.length));
      if (!access || typeof access.premium !== 'boolean' || !validClaims(access.claimedFree) ||
        !validClaims(access.claimedPremium) || (!access.premium && access.claimedPremium.length) ||
        !access.coupons || typeof access.coupons !== 'object' || Array.isArray(access.coupons) ||
        !Object.entries(access.coupons).every(([kind, count]) => PASS_COUPONS.includes(kind as PassCoupon) && integer(count)) ||
        (access.vipArmed !== undefined && typeof access.vipArmed !== 'boolean') ||
        (access.vipArmed && !access.coupons.vip) ||
        (access.unlimitedUntil !== undefined && !integer(access.unlimitedUntil)) ||
        (access.rental !== undefined && (!access.rental || !integer(access.rental.until) ||
          !STORE_GAMES.some((game) => game.id === access.rental?.id)))) {
        throw new Error('The saved pass rewards are invalid.');
      }
    }
    const ids = new Set<string>(), installed = new Set<string>();
    for (const part of state.parts) {
      if (!part || typeof part.id !== 'string' || !part.id || ids.has(part.id) ||
        (part.stationId !== null && (typeof part.stationId !== 'string' || !part.stationId))) {
        throw new Error('The saved inventory contains invalid or duplicate parts.');
      }
      ids.add(part.id);
      const definition = getPart(part.partId);
      if (part.stationId) {
        const key = `${part.stationId}:${definition.slot}`;
        if (installed.has(key)) throw new Error('A PC has two parts in the same slot.');
        installed.add(key);
      }
    }
    const session = state.session;
    if (session !== null) {
      if (!session || typeof session.id !== 'string' || !session.id || !integer(session.level, 1, state.highestUnlocked) ||
        !integer(session.changeCount) || !integer(session.movesLeft, 0, getLevel(session.level).moves) ||
        !integer(session.collected) || !integer(session.score) || !['playing', 'won', 'lost'].includes(session.status)) {
        throw new Error('The saved puzzle session is invalid.');
      }
      if (getPart(session.rewardPartId).tier !== getLevel(session.level).rewardTier) throw new Error('Invalid puzzle reward tier.');
      if (session.passRewardPartId !== undefined) {
        getPart(session.passRewardPartId);
        if (session.status !== 'won') throw new Error('Invalid Game Lab Pass reward.');
      }
      if (session.diamondReward !== undefined && (session.status !== 'won' || ![0, 1, WIN_DIAMONDS].includes(session.diamondReward))) {
        throw new Error('Invalid saved puzzle reward.');
      }
      MatchBoard.validate(session.board);
      const complete = session.collected >= getLevel(session.level).targetCount && session.board.cells.every((cell) => cell.obstacle === 'none');
      if ((session.status === 'won') !== complete || (session.status === 'lost' && session.movesLeft !== 0) ||
        (session.status === 'playing' && session.movesLeft === 0)) throw new Error('Invalid puzzle completion state.');
    }
    if (state.offlineBonus !== undefined && !integer(state.offlineBonus, 1)) {
      throw new Error('Invalid offline earnings.');
    }
    if (state.cityRushStarted !== undefined && typeof state.cityRushStarted !== 'boolean') {
      throw new Error('Invalid City Rush tutorial state.');
    }
    if (state.miniGames !== undefined) {
      if (!state.miniGames || typeof state.miniGames !== 'object' || Array.isArray(state.miniGames)) {
        throw new Error('The saved Game Lab progress is invalid.');
      }
      for (const [gameId, progress] of Object.entries(state.miniGames)) {
        if (!gameId || !progress || !integer(progress.currentLevel, 1) || !integer(progress.bestScore) ||
          !integer(progress.bestDistance) || !integer(progress.sessionsCompleted) || !Array.isArray(progress.completedLevels) ||
          progress.completedLevels.some((lvl) => !integer(lvl, 1)) ||
          new Set(progress.completedLevels).size !== progress.completedLevels.length) {
          throw new Error('The saved Game Lab progress entry is invalid.');
        }
      }
    }
    if (state.lives !== undefined) {
      const l = state.lives;
      if (!l || !integer(l.max, 1, 10) || !integer(l.current, 0, l.max) ||
        !integer(l.recoveryIntervalMs, 1000) ||
        (l.nextRecoveryAt !== null && (typeof l.nextRecoveryAt !== 'number' || !Number.isFinite(l.nextRecoveryAt) || l.nextRecoveryAt < 0))) {
        throw new Error('The saved Game Lab lives state is invalid.');
      }
    }
  }

  setDevDiamonds(diamonds: number, persist: (draft: WorkshopState) => boolean): void {
    this.transact(draft => { draft.diamonds = diamonds; }, 0, persist);
  }

  private transact(change: (draft: WorkshopState) => void, cashChange?: number, persist = this.persist): void {
    const draft = this.state;
    change(draft);
    this.commitWorkshop(draft, cashChange, persist);
  }

  private commitWorkshop(draft: WorkshopState, cashChange?: number, persist = this.persist) {
    WorkshopSystem.validate(draft);
    if (!persist(draft, cashChange)) throw new Error('Could not save. Check browser storage and try again.');
    this.value = draft;
    for (const listener of this.listeners) listener();
  }

  start(levelNumber = this.value.highestUnlocked): void {
    this.transact((draft) => {
      if (draft.session && draft.session.status !== 'won') throw new Error('Finish or retry your current puzzle first.');
      const synced = syncLivesState(draft.lives);
      draft.lives = synced.state;
      if (draft.lives.current <= 0 && !this.hasUnlimitedHealth()) throw new Error('Out of lives! Wait for your energy to recover.');
      if (!integer(levelNumber, 1, draft.highestUnlocked)) throw new Error('This puzzle is locked.');
      const level = getLevel(levelNumber);
      const pool = HARDWARE_PARTS.filter((part) => part.tier === level.rewardTier);
      draft.session = {
        id: crypto.randomUUID(), level: levelNumber, rewardPartId: pool[draft.wins % pool.length].id,
        changeCount: 0, board: new MatchBoard(level).snapshot(), movesLeft: level.moves,
        collected: 0, score: 0, status: 'playing'
      };
    });
  }

  retry(): void {
    this.transact((draft) => {
      const session = draft.session;
      if (!session || session.status !== 'lost') throw new Error('Retry is available after running out of moves.');
      const synced = syncLivesState(draft.lives);
      draft.lives = synced.state;
      if (draft.lives.current <= 0 && !this.hasUnlimitedHealth()) throw new Error('Out of lives! Wait for your energy to recover.');
      const level = getLevel(session.level);
      Object.assign(session, { id: crypto.randomUUID(), board: new MatchBoard(level).snapshot(), movesLeft: level.moves, collected: 0, score: 0, status: 'playing' });
    });
  }

  play(a: number, b: number, booster?: 'mouse'): MoveResult {
    return this.perform((board) => board.swap(a, b, booster === 'mouse'), booster);
  }

  useBooster(kind: Exclude<BoosterKind, 'mouse'>, target = 0): MoveResult {
    return this.perform((board) => board.useBooster(kind, target), kind);
  }

  private perform(action: (board: MatchBoard) => MoveResult, booster?: BoosterKind): MoveResult {
    let result: MoveResult | undefined;
    this.transact((draft) => {
      const session = draft.session;
      if (!session || session.status !== 'playing') throw new Error('This puzzle is no longer in progress.');
      if (booster && draft.boosters[booster] <= 0) throw new Error('No charges of this lifeline remain.');
      const level = getLevel(session.level);
      const board = new MatchBoard(level, 1, session.board);
      result = action(board);
      if (!result.valid) throw new Error(result.message);
      if (booster) draft.boosters[booster]--;
      if (result.consumesMove) {
        session.movesLeft--;
        result.chargeGained = 1 + Math.min(2, Math.max(0, result.cascades - 1));
        draft.charge += result.chargeGained;
        if (draft.charge >= 6) {
          draft.charge -= 6;
          const kinds: BoosterKind[] = ['mouse', 'cpu', 'cooling', 'gpu'];
          result.lifelineReward = kinds[(draft.lifelinesEarned ?? 0) % kinds.length];
          draft.lifelinesEarned = (draft.lifelinesEarned ?? 0) + 1;
          draft.boosters[result.lifelineReward]++;
        }
      }
      session.collected += result.pieces[level.target] ?? 0;
      session.score += result.score;
      session.board = board.snapshot();
      if (session.collected >= level.targetCount && board.remainingObstacles() === 0) {
        session.status = 'won';
        const firstClear = !draft.completed.includes(session.level);
        session.diamondReward = firstClear ? WIN_DIAMONDS : replayReward(draft, Math.floor(Date.now() / DAY_MS));
        draft.diamonds += session.diamondReward;
        draft.wins++;
        this.awardHardwareDrop(draft, `game_01:${draft.wins}`);
        if (firstClear) {
          draft.completed.push(session.level);
          result.firstClearReward = level.rewardBooster;
          draft.boosters[level.rewardBooster]++;
        }
        this.awardPassProgress(draft, firstClear);
        draft.highestUnlocked = Math.max(draft.highestUnlocked, Math.min(100, session.level + 1));
      } else if (!session.movesLeft) {
        session.status = 'lost';
        const now = Date.now();
        const { state: lives } = syncLivesState(draft.lives, now);
        const key = `game_01:${session.id}:${draft.wins}:${session.movesLeft}`;
        if (!this.hasUnlimitedHealth(now) && lives.lastConsumedKey !== key && lives.current > 0) {
          lives.current--;
          lives.lastConsumedKey = key;
          if (lives.nextRecoveryAt === null) lives.nextRecoveryAt = now + lives.recoveryIntervalMs;
        }
        draft.lives = lives;
      }
    });
    return result!;
  }

  attach(instanceId: string, stationId: string, slot: PartSlot): void {
    if (this.reservedPC(stationId)) throw new Error('Tournament hardware is locked.');
    this.transact((draft) => {
      if (!this.stationExists(stationId)) throw new Error('This PC no longer exists.');
      const part = draft.parts.find((entry) => entry.id === instanceId);
      if (!part || part.stationId !== null) throw new Error('That part is no longer available.');
      if (getPart(part.partId).slot !== slot) throw new Error('This part does not fit that slot.');
      for (const existing of draft.parts) {
        if (existing.stationId === stationId && getPart(existing.partId).slot === slot) existing.stationId = null;
      }
      part.stationId = stationId;
    });
  }

  detach(instanceId: string, stationId: string): void {
    if (this.reservedPC(stationId)) throw new Error('Tournament hardware is locked.');
    this.transact((draft) => {
      const part = draft.parts.find((entry) => entry.id === instanceId && entry.stationId === stationId);
      if (!part) throw new Error('This part is no longer attached to that PC.');
      part.stationId = null;
    });
  }

  getLives(now = Date.now()): LivesSnapshot {
    const { state } = syncLivesState(this.value.lives, now);
    const msUntilNext = state.current >= state.max || state.nextRecoveryAt === null
      ? 0
      : Math.max(0, state.nextRecoveryAt - now);
    return { ...state, msUntilNext };
  }

  canPlayMiniGame(now = Date.now()): boolean {
    return this.hasUnlimitedHealth(now) || this.getLives(now).current > 0;
  }

  refreshLives(now = Date.now()): LivesSnapshot {
    const { changed } = syncLivesState(this.value.lives, now);
    if (changed) {
      this.transact((draft) => {
        draft.lives = syncLivesState(draft.lives, now).state;
      });
    }
    return this.getLives(now);
  }

  consumeLife(gameId: string, reason: string, attemptKey?: string, now = Date.now()): boolean {
    if (this.hasUnlimitedHealth(now)) return false;
    let consumed = false;
    this.transact((draft) => {
      const { state } = syncLivesState(draft.lives, now);
      const dedupeKey = attemptKey ?? `${gameId}:${reason}:${now}`;
      if (state.lastConsumedKey === dedupeKey) {
        draft.lives = state;
        return;
      }
      if (state.current > 0) {
        state.current--;
        state.lastConsumedKey = dedupeKey;
        if (state.nextRecoveryAt === null) state.nextRecoveryAt = now + state.recoveryIntervalMs;
        consumed = true;
      }
      draft.lives = state;
    });
    return consumed;
  }

  beginCityRush(): boolean {
    if (this.value.cityRushStarted || this.value.miniGames?.game_03) return false;
    this.transact(draft => { draft.cityRushStarted = true; });
    return true;
  }

  recordMiniGameResult(
    gameId: string,
    result: {
      level?: number;
      completedLevel?: number;
      score?: number;
      distance?: number;
      diamonds?: number;
      sessionWon?: boolean;
    }
  ): void {
    this.transact((draft) => {
      if (!draft.miniGames) draft.miniGames = {};
      const entry: MiniGameProgress = draft.miniGames[gameId] ?? {
        currentLevel: 1,
        completedLevels: [],
        bestScore: 0,
        bestDistance: 0,
        sessionsCompleted: 0,
      };
      if (result.level !== undefined && result.level > entry.currentLevel) entry.currentLevel = result.level;
      const firstClear = result.completedLevel !== undefined && !entry.completedLevels.includes(result.completedLevel);
      if (firstClear && result.completedLevel !== undefined) {
        entry.completedLevels.push(result.completedLevel);
        entry.currentLevel = Math.max(entry.currentLevel, result.completedLevel + 1);
      }
      if (result.score !== undefined) entry.bestScore = Math.max(entry.bestScore, result.score);
      if (result.distance !== undefined) entry.bestDistance = Math.max(entry.bestDistance, result.distance);
      if (result.sessionWon) {
        entry.sessionsCompleted++;
        this.awardHardwareDrop(draft, `${gameId}:${entry.sessionsCompleted}`);
      }
      draft.miniGames[gameId] = entry;

      if (result.sessionWon && (firstClear || gameId === 'game_02' || gameId === 'game_04' ||
        (gameId === 'game_03' && (result.distance ?? 0) >= 150))) {
        this.awardPassProgress(draft, firstClear);
      }
      if (result.diamonds && result.diamonds > 0) {
        draft.diamonds += result.diamonds;
      }
    });
  }
}
