import { LOUNGE_FINISHES, LOUNGE_FINISH_KEYS } from '../data/LoungeDesign.ts';
import type { LoungeDesign, LoungeFinish } from '../data/LoungeDesign.ts';
import { ARENA_CELEBRATION_SECONDS, ARENA_EXIT_SECONDS, generateArenaTeams, ARENA_CHECK_IN_SECONDS, ARENA_EQUIPMENT, ARENA_PRICES, ARENA_ROUND_SECONDS, ARENA_UNLOCK_LEVEL, arenaOffer, validateArena } from '../data/TournamentArena.ts';
import type { ArenaState } from '../data/TournamentArena.ts';
import { lightPeriod } from '../data/world-layout.ts';

export type WorldView = 'lounge' | 'neighborhood';
export const BUS_MIN_REPUTATION = 80;

export type WorldLighting = 'auto' | 'day' | 'evening' | 'night';
export interface NeighborhoodEvent {
  id: string;
  status: 'active' | 'won' | 'expired';
  served: number;
  remaining: number;
}
export interface NeighborhoodState {
  shopName: string;
  frontageLevel: number;
  cafePartner: boolean;
  view: WorldView;
  lighting: WorldLighting;
  event: NeighborhoodEvent | null;
  eventsWon: number;
  busIn: number;
  arena?: ArenaState;
  loungeDesign?: LoungeDesign;
}
export const FRONTAGE_PRICES = [500, 1200, 2500];
export const FRONTAGE_NAMES = ['Local Gaming Corner', 'Neon Street Lounge', 'Esports Destination', 'District Flagship'];
export const CAFE_PRICE = 750;
export const EVENT_GOAL = 3;
export const EVENT_SECONDS = 120;

export function newNeighborhoodState(): NeighborhoodState {
  return { shopName: 'ZONE Gaming Lounge', frontageLevel: 0, cafePartner: false,
    view: 'neighborhood', lighting: 'auto', event: null, eventsWon: 0, busIn: 24 };
}

export interface ArenaSettlement { tickets: number; sponsors: number; prize: number }

export class NeighborhoodSystem {
  private value: NeighborhoodState;
  private listeners = new Set<() => void>();
  private uiTimer = 0;
  public persist: (state: NeighborhoodState, cashChange: number, reputationChange: number, settlement?: ArenaSettlement, usePass?: boolean) => boolean = () => false;
  public getPlayerLevel: () => number = () => 1;
  public getReputation: () => number = () => 0;
  public getCash: () => number = () => 0;
  public onBusArrival?: () => void;

  constructor(state = newNeighborhoodState()) {
    NeighborhoodSystem.validate(state);
    this.value = structuredClone(state);
  }
  get arena(): Readonly<ArenaState> | undefined { return this.value.arena; }
  get state(): NeighborhoodState { return structuredClone(this.value); }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private notify(): void { for (const listener of this.listeners) listener(); }

  static validate(state: NeighborhoodState): void {
    const whole = (value: number, max: number) => Number.isSafeInteger(value) && value >= 0 && value <= max;
    if (!state || typeof state.shopName !== 'string' || !/^[\p{L}\p{N} .&'!-]{2,28}$/u.test(state.shopName) ||
      state.shopName.trim() !== state.shopName || !whole(state.frontageLevel, 3) || typeof state.cafePartner !== 'boolean' ||
      !['lounge', 'neighborhood'].includes(state.view) || !['auto', 'day', 'evening', 'night'].includes(state.lighting) ||
      !whole(state.eventsWon, Number.MAX_SAFE_INTEGER) || !Number.isFinite(state.busIn) || state.busIn < 0 || state.busIn > 60) {
      throw new Error('The saved neighborhood is invalid.');
    }
    if (state.loungeDesign !== undefined && (!state.loungeDesign || typeof state.loungeDesign !== 'object' ||
      Array.isArray(state.loungeDesign) || Object.entries(state.loungeDesign).some(([key, level]) =>
        !LOUNGE_FINISH_KEYS.includes(key as LoungeFinish) || !whole(level, 5) || level < 1))) {
      throw new Error('The saved lounge design is invalid.');
    }
    if (state.arena !== undefined) validateArena(state.arena);
    const event = state.event;
    if (event !== null && (!event || typeof event.id !== 'string' || !event.id ||
      !['active', 'won', 'expired'].includes(event.status) || !whole(event.served, EVENT_GOAL) ||
      !Number.isFinite(event.remaining) || event.remaining < 0 || event.remaining > EVENT_SECONDS ||
      (event.status === 'won' && event.served !== EVENT_GOAL))) throw new Error('The saved tournament is invalid.');
  }

  private transact(change: (draft: NeighborhoodState) => void, cashChange = 0, reputationChange = 0, settlement?: ArenaSettlement, usePass = false): void {
    if (cashChange < 0 && this.getCash() + cashChange < 0) throw new Error('Not enough cash for this improvement.');
    const draft = this.state; change(draft); NeighborhoodSystem.validate(draft);
    if (!this.persist(draft, cashChange, reputationChange, settlement, usePass)) throw new Error('Could not save. No cash or improvements changed. Please retry.');
    this.value = draft; this.notify();
  }

  rename(name: string): void {
    const trimmed = name.trim();
    if (!/^[\p{L}\p{N} .&'!-]{2,28}$/u.test(trimmed)) throw new Error('Use 2–28 letters, numbers, spaces or simple punctuation for your lounge name.');
    this.transact((state) => { state.shopName = trimmed; });
  }
  setView(view: WorldView): void { this.transact((state) => { state.view = view; }); }
  setLighting(lighting: WorldLighting): void { this.transact((state) => { state.lighting = lighting; }); }
  upgradeLoungeFinish(key: LoungeFinish): void {
    if (!LOUNGE_FINISH_KEYS.includes(key)) throw new Error('Unknown lounge finish.');
    const tier = this.value.loungeDesign?.[key] ?? 1;
    if (tier >= 5) throw new Error('This finish is fully upgraded.');
    this.transact((state) => { (state.loungeDesign ??= {})[key] = tier + 1; }, -LOUNGE_FINISHES[key].price * tier);
  }
  upgradeFrontage(): void {
    const cost = FRONTAGE_PRICES[this.value.frontageLevel];
    if (cost === undefined) throw new Error('Your frontage is fully upgraded.');
    this.transact((state) => { state.frontageLevel++; }, -cost, 2);
  }
  partnerCafe(): void {
    if (this.value.cafePartner) throw new Error('Your café partnership is already active.');
    this.transact((state) => { state.cafePartner = true; }, -CAFE_PRICE);
  }
  startEvent(): void {
    if (this.value.event?.status === 'active') throw new Error('A neighborhood tournament is already running.');
    this.transact((state) => {
      state.event = { id: crypto.randomUUID(), status: 'active', served: 0, remaining: EVENT_SECONDS };
    });
  }
  recordCustomer(): void {
    if (this.value.event?.status !== 'active') return;
    const winning = this.value.event.served + 1 >= EVENT_GOAL;
    this.transact((state) => {
      state.event!.served++;
      if (winning) { state.event!.status = 'won'; state.eventsWon++; }
    }, winning ? 500 : 0, winning ? 5 : 0);
  }
  buildArena(prepaid = false): void {
    if (this.value.arena) throw new Error('The arena is already built.');
    if (this.getPlayerLevel() < ARENA_UNLOCK_LEVEL) throw new Error('Reach player level 6 to build the arena.');
    this.transact(state => {
      state.arena = { level: 1, equipment: ARENA_EQUIPMENT.map(() => 1), active: null, last: null };
    }, prepaid ? 0 : -ARENA_PRICES[0]);
  }

  upgradeArena(component?: number): void {
    const arena = this.value.arena;
    if (!arena || arena.active || arena.postMatchRemaining) throw new Error('Arena upgrades are available between matches.');
    const equipment = component === undefined ? undefined : ARENA_EQUIPMENT[component];
    const level = component === undefined ? arena.level : arena.equipment[component];
    const price = component === undefined ? ARENA_PRICES[level] : equipment && equipment.price * level;
    if (!price || level >= 5) throw new Error('No further upgrade is available.');
    this.transact(state => {
      if (component === undefined) state.arena!.level++;
      else state.arena!.equipment[component]++;
    }, -price);
  }

  startArenaMatch(usePass = false): void {
    const arena = this.value.arena;
    if (!arena || arena.active || arena.postMatchRemaining) throw new Error('There is already a match scheduled.');
    const offer = arenaOffer(arena, this.getReputation());
    const cost = usePass ? 0 : offer.prize;
    if (this.getCash() < cost) throw new Error('Keep enough cash on hand to guarantee the prize.');
    const coin = (): 0 | 1 => Math.random() < .5 ? 0 : 1;
    const rounds = [coin(), coin()];
    if (rounds[0] !== rounds[1]) rounds.push(coin());
    this.transact(state => {
      state.arena!.active = {
        remaining: ARENA_CHECK_IN_SECONDS + ARENA_ROUND_SECONDS * rounds.length,
        attendance: offer.attendance, ticketRevenue: offer.attendance * offer.ticket,
        sponsorRevenue: offer.sponsorRevenue, prize: offer.prize, rounds, teams: generateArenaTeams(arena.last)
      };
    }, -cost, 0, { tickets: 0, sponsors: 0, prize: cost }, usePass);
  }

  public getMinutes: () => number = () => 540;
  public isLoungeOpen: () => boolean = () => true;

  public allowsBusArrivals(): boolean {
    return this.isLoungeOpen() && this.getReputation() >= BUS_MIN_REPUTATION;
  }
  update(deltaTime: number): void {
    if (!Number.isFinite(deltaTime) || deltaTime < 0) return;
    if (this.allowsBusArrivals()) {
      this.value.busIn = Math.max(0, this.value.busIn - deltaTime);
      if (this.value.busIn <= 0) {
        const hour = this.getMinutes() / 60;
        this.value.busIn = hour >= 17 && hour < 21 ? 30 : 45;
        this.onBusArrival?.();
      }
    }
    if (this.value.event?.status === 'active') {
      this.value.event.remaining = Math.max(0, this.value.event.remaining - deltaTime);
      if (this.value.event.remaining === 0) this.value.event.status = 'expired';
    }
    const arena = this.value.arena;
    if (arena?.postMatchRemaining) arena.postMatchRemaining = Math.max(0, arena.postMatchRemaining - deltaTime);
    const match = arena?.active;
    if (match) {
      const wasPlaying = match.remaining > 0;
      match.remaining = Math.max(0, match.remaining - deltaTime);
      if (match.remaining === 0 && (wasPlaying || this.uiTimer + deltaTime >= 1)) {
        const { ticketRevenue, sponsorRevenue } = match;
        try {
          this.transact(state => {
            state.arena!.last = state.arena!.active;
            state.arena!.active = null;
            state.arena!.postMatchRemaining = ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS;
          }, ticketRevenue + sponsorRevenue, 2, { tickets: ticketRevenue, sponsors: sponsorRevenue, prize: 0 });
        } catch (error) {
          console.warn('Tournament settlement will retry after the game can save.', error);
        }
      }
    }
    this.uiTimer += deltaTime;
    if (this.uiTimer >= 1) { this.uiTimer = 0; this.notify(); }
  }
  getSatisfactionBonus(): number { return this.value.cafePartner ? 5 : 0; }
  getSpawnInterval(reputation: number): number { return Math.max(2.5, 20 - Math.max(0, Math.min(100, reputation)) * .17 - this.value.frontageLevel * .4); }
  getLighting(minutes: number): 'day' | 'evening' | 'night' {
    return this.value.lighting === 'auto' ? lightPeriod(minutes) : this.value.lighting;
  }
}
