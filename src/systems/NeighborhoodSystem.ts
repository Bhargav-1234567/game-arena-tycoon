import { AVATARS } from '../data/TycoonJourney.ts';
import type { DiamondPayment } from '../data/DiamondEconomy.ts';
import { CAMPAIGN_KEYS, type StoreCoupon } from '../data/PremiumStore.ts';
import { ADS, campaign, newOffice, validateOffice, type EventPlan, type OfficeState } from '../data/OfficeBusiness.ts';
import { buyAd, book, finishBooking, report, type OfficeAccess } from './OfficeActions.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { LOUNGE_FINISHES, LOUNGE_FINISH_KEYS } from '../data/LoungeDesign.ts';
import type { LoungeDesign, LoungeFinish } from '../data/LoungeDesign.ts';
import { upgradePopularity } from '../data/EquipmentBalance.ts';
import { ARENA_CELEBRATION_SECONDS, ARENA_EXIT_SECONDS, generateArenaTeams, ARENA_CHECK_IN_SECONDS, ARENA_EQUIPMENT, ARENA_PRICES, ARENA_ROUND_SECONDS, ARENA_UNLOCK_LEVEL, arenaOffer, validateArena, scheduleShow, UNLOCK_HALL, upgradeCost } from '../data/TournamentArena.ts';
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
  avatar?: string;
  frontageLevel: number;
  cafePartner: boolean;
  view: WorldView;
  lighting: WorldLighting;
  event: NeighborhoodEvent | null;
  eventsWon: number;
  busIn: number;
  arena?: ArenaState;
  office?: OfficeState;
  gameSessions?: Record<string, number>;
  publisherEvents?: Record<string, number>;
  loungeDesign?: LoungeDesign;
}
export const FRONTAGE_PRICES = [500, 1200, 2500];
export const FRONTAGE_NAMES = ['Local Gaming Corner', 'Neon Street Lounge', 'Esports Destination', 'District Flagship'];
export const CAFE_PRICE = 750;
export const EVENT_GOAL = 3;
export const EVENT_SECONDS = 120;

export function newNeighborhoodState(): NeighborhoodState {
  return { shopName: 'ZONE Gaming Lounge', frontageLevel: 0, cafePartner: false,
    view: 'lounge', lighting: 'auto', event: null, eventsWon: 0, busIn: 24 };
}

export interface ArenaSettlement { community?: boolean; refund?: boolean; tickets: number; sponsors: number; prize: number }

export class NeighborhoodSystem {
  private value: NeighborhoodState;
  private listeners = new Set<() => void>();
  private uiTimer = 0;
  public hasCoupon = (_key: StoreCoupon) => false;
  public insideArena = () => false;
  public persist: (state: NeighborhoodState, cashChange: number, reputationChange: number, settlement?: ArenaSettlement, usePass?: boolean, coupon?: StoreCoupon, payment?: DiamondPayment) => boolean = () => false;
  public getPlayerLevel: () => number = () => 1;
  public getReputation: () => number = () => 0;
  public getCash: () => number = () => 0;
  public onBusArrival?: () => void;

  constructor(state = newNeighborhoodState()) {
    NeighborhoodSystem.validate(state);
    this.value = structuredClone(state);
    if (this.value.arena?.equipment.length === 8) this.value.arena.equipment.push(...Array(ARENA_EQUIPMENT.length - 8).fill(0));
    this.value.view = 'lounge';
  }
  get arena(): Readonly<ArenaState> | undefined { return this.value.arena; }
  get state(): NeighborhoodState { return structuredClone(this.value); }
  subscribe(listener: () => void): () => void { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private notify(): void { for (const listener of this.listeners) listener(); }

  static validate(state: NeighborhoodState): void {
    if (!state) throw new Error('The saved neighborhood is invalid.');
    for (const counters of [state.gameSessions, state.publisherEvents]) {
      if (counters !== undefined && (!counters || typeof counters !== 'object' || Array.isArray(counters) ||
        Object.entries(counters).some(([id, count]) => !STORE_GAMES.some(game => game.id === id) || !Number.isSafeInteger(count) || count < 0))) throw new Error('Invalid publisher progression.');
    }
    const whole = (value: number, max: number) => Number.isSafeInteger(value) && value >= 0 && value <= max;
    if (!state || (state.avatar !== undefined && !AVATARS.includes(state.avatar)) || typeof state.shopName !== 'string' || !/^[\p{L}\p{N} .&'!-]{2,28}$/u.test(state.shopName) ||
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
    if (state.office !== undefined) {
      validateOffice(state.office);
      const booking = state.office.booking;
      if (booking && (booking.stations.length ? !!state.arena?.active : !state.arena?.active))
        throw new Error('Invalid tournament venue.');
    }
    const event = state.event;
    if (event !== null && (!event || typeof event.id !== 'string' || !event.id ||
      !['active', 'won', 'expired'].includes(event.status) || !whole(event.served, EVENT_GOAL) ||
      !Number.isFinite(event.remaining) || event.remaining < 0 || event.remaining > EVENT_SECONDS ||
      (event.status === 'won' && event.served !== EVENT_GOAL))) throw new Error('The saved tournament is invalid.');
  }

  private transact(change: (draft: NeighborhoodState) => void, cashChange = 0, reputationChange = 0, settlement?: ArenaSettlement, usePass = false, coupon?: StoreCoupon, payment?: DiamondPayment): void {
    if (!payment && cashChange < 0 && this.getCash() + cashChange < 0) throw new Error('Not enough cash for this improvement.');
    const draft = this.state; change(draft); NeighborhoodSystem.validate(draft);
    if (!this.persist(draft, cashChange, reputationChange, settlement, usePass, coupon, payment)) throw new Error('Could not save. No cash or improvements changed. Please retry.');
    this.value = draft; this.notify();
  }

  rename(name: string, avatar = this.value.avatar): void {
    const trimmed = name.trim();
    if (trimmed !== this.value.shopName && !/^[\p{L}\p{N} .&'!-]{2,20}$/u.test(trimmed)) throw new Error('Use 2–20 letters, numbers, spaces or simple punctuation for your lounge name.');
    this.transact((state) => { state.shopName = trimmed; state.avatar = avatar; });
  }
  setView(_view: WorldView): void { this.transact((state) => { state.view = 'lounge'; }); }
  setLighting(lighting: WorldLighting): void { this.transact((state) => { state.lighting = lighting; }); }
  upgradeLoungeFinish(key: LoungeFinish, payment?: DiamondPayment): void {
    if (!LOUNGE_FINISH_KEYS.includes(key)) throw new Error('Unknown lounge finish.');
    const tier = this.value.loungeDesign?.[key] ?? 1;
    if (tier >= 5) throw new Error('This finish is fully upgraded.');
    this.transact((state) => { (state.loungeDesign ??= {})[key] = tier + 1; }, -LOUNGE_FINISHES[key].price * tier, upgradePopularity(tier + 1), undefined, false, undefined, payment);
  }
  upgradeFrontage(payment?: DiamondPayment): void {
    const cost = FRONTAGE_PRICES[this.value.frontageLevel];
    if (cost === undefined) throw new Error('Your frontage is fully upgraded.');
    this.transact((state) => { state.frontageLevel++; }, -cost, 2, undefined, false, undefined, payment);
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
  buildArena(prepaid = false, rented = false): void {
    if (this.value.arena) throw new Error('The arena is already built.');
    if (rented && !this.hasCoupon('hall')) throw new Error('Hall rental coupon required.');
    if (this.value.office?.booking) throw new Error('Finish the current event first.');
    if (!rented && this.getPlayerLevel() < ARENA_UNLOCK_LEVEL) throw new Error(`Reach player level ${ARENA_UNLOCK_LEVEL} to build the arena.`);
    this.transact(state => {
      state.arena = { rented, level: 1, equipment: ARENA_EQUIPMENT.map((_, i) => i < 8 ? 1 : 0), active: null, last: null };
    }, prepaid || rented ? 0 : -ARENA_PRICES[0], 0, undefined, false, rented ? 'hall' : undefined);
  }

  maxArenaItem(index: number, save: (state: NeighborhoodState) => boolean): void {
    const draft = this.state, arena = draft.arena;
    if (!arena || arena.rented || arena.active || arena.postMatchRemaining || !arena.equipment[index] ||
      arena.equipment[index] >= 5 || arena.level < UNLOCK_HALL[index]) throw new Error('Arena upgrade unavailable.');
    arena.equipment[index] = 5;
    NeighborhoodSystem.validate(draft);
    if (!save(draft)) throw new Error('Could not save arena upgrade.');
    this.value = draft;
    this.notify();
  }

  upgradeArena(component?: number, prepaid = false, payment?: DiamondPayment): void {
    const arena = this.value.arena;
    if (!arena || arena.rented || arena.active || arena.postMatchRemaining) throw new Error('Arena upgrades are available between matches.');
    const equipment = component === undefined ? undefined : ARENA_EQUIPMENT[component];
    const level = component === undefined ? arena.level : arena.equipment[component];
    if (component !== undefined && arena.level < UNLOCK_HALL[component]) throw new Error('Expand the hall first.');
    const price = component === undefined ? ARENA_PRICES[level] : equipment && upgradeCost(arena, component);
    if (level === 0 && !prepaid) throw new Error('Use the build pad inside the arena.');
    if (!price || level >= 5) throw new Error('No further upgrade is available.');
    this.transact(state => {
      if (component === undefined) state.arena!.level++;
      else state.arena!.equipment[component]++;
    }, level === 0 && prepaid ? 0 : -price, upgradePopularity(level + 1), undefined, false, undefined, payment);
  }

  publisherOffers() {
    return STORE_GAMES.map(game => {
      const completed = this.value.publisherEvents?.[game.id] ?? 0;
      const required = 25 + game.tier * 5 + completed * 25;
      const sessions = this.value.gameSessions?.[game.id] ?? 0;
      return { game, sessions, required, ready: sessions >= required,
        investment: 600 + game.tier * 400, reward: 1800 + game.tier * 900 };
    }).filter(offer => offer.sessions > 0);
  }

  recordGameSession(gameId: string, popularity: number): void {
    if (!STORE_GAMES.some(game => game.id === gameId)) return;
    this.transact(state => {
      const sessions = state.gameSessions ??= {};
      sessions[gameId] = (sessions[gameId] ?? 0) + 1;
    }, 0, popularity);
  }

  baseInterval = () => 5;
  officeAccess?: OfficeAccess;
  get office(): Readonly<OfficeState> { return this.value.office ??= newOffice(); }
  get campaignTier(): number {
    return this.value.office?.campaigns.reduce((tier, campaign) => Math.max(tier, campaign.index + 1), 0) ?? 0;
  }
  get trafficBoost(): number {
    return Math.min(70, this.value.office?.campaigns.reduce((sum, c) => sum + c.boost, 0) ?? 0);
  }
  recordArrival(): void {
    this.value.office?.campaigns.forEach(c => c.arrivals++);
  }
  advertise(index: number, free = false): void {
    if (free && (!CAMPAIGN_KEYS[index] || !this.hasCoupon(CAMPAIGN_KEYS[index]))) throw new Error('Campaign coupon required.');
    const levels = this.officeAccess!.levels;
    this.transact(state => {
      buyAd(state, index, levels, this.getPlayerLevel());
      if (free) state.office!.campaigns.at(-1)!.cost = 0;
    }, free ? 0 : -campaign(index, levels).cost, 0, undefined, false, free ? CAMPAIGN_KEYS[index] : undefined);
  }
  host(plan: EventPlan): void {
    const booking = book(this, plan);
    this.transact(state => {
      (state.office ??= newOffice()).booking = booking;
      if (state.arena) state.arena.active = { ...booking.match };
    }, -booking.cost, 0, { tickets: 0, sponsors: 0, prize: booking.cost }, false,
      plan.rank === 4 && this.office.completed[3] < 10 ? 'international' : undefined);
  }
  cancelBooking(): void {
    const booking = this.value.office?.booking;
    if (!booking?.preparation) throw new Error('Only preparing tournaments can be cancelled.');
    this.transact(state => {
      report(state.office!, 'Community cup cancelled · $' + booking.cost + ' refunded');
      delete state.office!.booking;
    }, booking.cost, 0, { tickets: 0, sponsors: 0, prize: -booking.cost, refund: true });
  }
  private updateOffice(dt: number): void {
    const office = this.value.office;
    if (!office) return;
    office.cooldown = Math.max(0, office.cooldown - dt);
    for (let i = office.campaigns.length - 1; i >= 0; i--) {
      const c = office.campaigns[i];
      c.left = Math.max(0, c.left - dt);
      if (!c.left) {
        report(office, ADS[c.index][0] + ' · $' + c.cost + ' spent · ' + c.arrivals + ' arrivals during campaign');
        office.campaigns.splice(i, 1);
      }
    }
    const b = office.booking;
    if (!b?.stations.length || !this.officeAccess) return;
    const seated = this.officeAccess.seated();
    if (!seated) {
      if (!b.preparation) b.preparation = 120;
      if (b.preparation <= dt) {
        b.preparation = 1;
        this.cancelBooking();
      }
      else b.preparation -= dt;
      return;
    }

    b.preparation = 0;
    const match = b.match;
    if (!match.remaining && this.uiTimer + dt < 1) return;
    match.remaining = Math.max(0, match.remaining - dt);
    if (match.remaining === 0) this.transact(state => finishBooking(state, this.officeAccess!.levels),
      match.sponsorRevenue, b.popularity, { community: true, tickets: 0, sponsors: match.sponsorRevenue, prize: 0 });
  }

  startArenaMatch(usePass = false, gameId?: string): void {
    if (this.value.office?.booking || this.value.office?.cooldown) throw new Error('Wait until the current event and cooldown end.');
    if (this.officeAccess && !usePass) {
      this.host({ rank: 0, prize: 200, game: gameId, publisher: !!gameId });
      return;
    }
    const arena = this.value.arena;
    if (!arena || arena.rented || arena.active || arena.postMatchRemaining) throw new Error('There is already a match scheduled.');
    const offer = arenaOffer(arena, this.getReputation());
    const publisher = gameId ? this.publisherOffers().find(entry => entry.game.id === gameId && entry.ready) : undefined;
    if (gameId && !publisher) throw new Error('Complete more sessions of this game to attract its publisher.');
    if (publisher && usePass) throw new Error('Publisher investment requires cash.');
    const cost = publisher ? offer.prize + publisher.investment : usePass ? 0 : offer.prize;
    if (this.getCash() < cost) throw new Error('Keep enough cash on hand to guarantee the prize.');
    const coin = (): 0 | 1 => Math.random() < .5 ? 0 : 1;
    const rounds = [coin(), coin()];
    if (rounds[0] !== rounds[1]) rounds.push(coin());
    this.transact(state => {
      state.arena!.active = {
        remaining: ARENA_CHECK_IN_SECONDS + ARENA_ROUND_SECONDS * rounds.length,
        attendance: offer.attendance, ticketRevenue: offer.attendance * offer.ticket,
        sponsorRevenue: offer.sponsorRevenue + (publisher?.reward ?? 0), prize: cost || offer.prize, publisherGameId: gameId, rounds, teams: generateArenaTeams(arena.last)
      };
      scheduleShow(state.arena!, state.arena!.active, 0, cost);
    }, -cost, 0, { tickets: 0, sponsors: 0, prize: cost }, usePass);
  }

  public getMinutes: () => number = () => 540;
  public isLoungeOpen: () => boolean = () => true;

  public allowsBusArrivals(): boolean {
    return this.isLoungeOpen() && this.getReputation() >= BUS_MIN_REPUTATION;
  }
  update(deltaTime: number): void {
    if (!Number.isFinite(deltaTime) || deltaTime < 0) return;
    try { this.updateOffice(deltaTime); }
    catch (error) { console.warn('Office transaction will retry.', error); }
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
    if (arena?.rented && arena.last && !arena.active && !arena.postMatchRemaining && !this.insideArena()) {
      try { this.transact(state => { delete state.arena; }); }
      catch { arena.postMatchRemaining = 2; }
      return;
    }
    const match = arena?.active;
    if (match) {
      const wasPlaying = match.remaining > 0;
      const excess = wasPlaying ? Math.max(0, deltaTime - match.remaining) : 0;
      match.remaining = Math.max(0, match.remaining - deltaTime);
      if (match.remaining === 0 && (wasPlaying || this.uiTimer + deltaTime >= 1)) {
        const { ticketRevenue, sponsorRevenue } = match;
        try {
          this.transact(state => {
            if (match.publisherGameId) {
              const events = state.publisherEvents ??= {};
              events[match.publisherGameId] = (events[match.publisherGameId] ?? 0) + 1;
            }
            if (state.office?.booking) finishBooking(state, this.officeAccess?.levels ?? Array(7).fill(1));
            state.arena!.last = state.arena!.active;
            state.arena!.active = null;
            state.arena!.postMatchRemaining = Math.max(0, ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS - excess);
          }, ticketRevenue + sponsorRevenue, this.value.office?.booking?.popularity ?? ((match.publisherGameId ? 8 : 2) + arenaOffer(arena, this.getReputation()).popularity), { tickets: ticketRevenue, sponsors: sponsorRevenue, prize: 0 });
        } catch (error) {
          console.warn('Tournament settlement will retry after the game can save.', error);
        }
      }
    }
    this.uiTimer += deltaTime;
    if (this.uiTimer >= 1) { this.uiTimer = 0; this.notify(); }
  }
  getSatisfactionBonus(): number {
    const design = this.value.loungeDesign;
    return (this.value.cafePartner ? 5 : 0) + (design?.lighting ?? 1) + (design?.walls ?? 1) - 2;
  }
  getSpawnInterval(reputation: number): number { return Math.max(2.5, 20 - Math.max(0, Math.min(100, reputation)) * .17 - this.value.frontageLevel * .4); }
  getLighting(minutes: number): 'day' | 'evening' | 'night' {
    return this.value.lighting === 'auto' ? lightPeriod(minutes) : this.value.lighting;
  }
}
