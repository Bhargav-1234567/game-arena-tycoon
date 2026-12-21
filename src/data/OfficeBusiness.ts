import { STORE_GAMES } from './GameStore.ts';
import { ARENA_EQUIPMENT, arenaScore, arenaTeams, validateArena, type ArenaMatch } from './TournamentArena.ts';
import { SECONDS_PER_GAME_HOUR } from './simulation.ts';

export const DAY_SECONDS = 24 * SECONDS_PER_GAME_HOUR;
export const ADS = [
  ['Flyers', 150, 10, 1, 1], ['Newspaper', 400, 20, 2, 5],
  ['Web ads', 900, 35, 3, 10], ['TV ads', 2500, 55, 4, 20],
] as const;
export const LEAGUES = [
  ['Local', 100, 500, 50, .3, 1], ['Street', 500, 1500, 200, .6, 1.5],
  ['City', 1500, 4000, 600, 1, 2.5], ['Country', 4000, 10000, 1500, 2, 4],
  ['International', 10000, 30000, 4000, 3, 6],
] as const;
export const OUTCOMES = [
  ['Poor turnout', .6, .9], ['Average', 1.1, 1.4], ['Successful', 1.5, 2],
  ['Major success', 2.1, 3], ['Viral', 3.5, 5],
] as const;
export const BENEFITS = ['Hosting discount', 'Shorter cooldown', 'Ad effectiveness', 'Second campaign at Lv. 5',
  'Campaign duration', 'Sponsor odds', 'Ad discount'];
export function perks(levels: number[]) {
  const [fees, cooldown, ads, storage, duration, odds, discount] = levels.map(n => (n - 1) / 4);
  return { fees: .1 * fees, cooldown: .1 * cooldown, ads: .15 * ads, slots: storage === 1 ? 2 : 1,
    duration: .15 * duration, odds: 5 * odds, discount: .1 * discount };
}
export interface Campaign {
  index: number; cost: number; boost: number; duration: number; left: number; arrivals: number;
}
export interface EventPlan {
  rank: number; prize: number; game?: string; publisher?: boolean;
}
export interface Booking extends EventPlan {
  stations: string[]; copies: string[]; cost: number; popularity: number; outcome: number;
  preparation: number; match: ArenaMatch;
}
export interface OfficeState {
  campaigns: Campaign[]; completed: number[]; cooldown: number;
  booking?: Booking; history: string[]; lastGame?: string;
}
export function newOffice(): OfficeState {
  return { campaigns: [], completed: [0, 0, 0, 0, 0], cooldown: 0, history: [] };
}
export function campaign(index: number, levels: number[]): Campaign {
  const [, price, percent, days] = ADS[index];
  const bonus = perks(levels);
  const duration = Math.round(days * DAY_SECONDS * (1 + bonus.duration));
  return { index, cost: Math.round(price * (1 - bonus.discount)), boost: percent * (1 + bonus.ads),
    duration, left: duration, arrivals: 0 };
}
export function trend(id: string | undefined, day: number) {
  const offset = Math.floor((day - 1) / 3) * 5;
  const i = id ? STORE_GAMES.findIndex(game => game.id === id) : -1;
  const slot = i < 0 ? -1 : ((i - offset) % STORE_GAMES.length + STORE_GAMES.length) % STORE_GAMES.length;
  if (slot === 0) return { name: 'Viral', cash: .8, popularity: .6 };
  if (slot === 1 || slot === 2) return { name: 'Trending', cash: .5, popularity: .4 };
  if (slot === 3 || slot === 4) return { name: 'New release', cash: .25, popularity: .2 };
  return { name: 'Regular', cash: 0, popularity: 0 };
}
export function quote(plan: EventPlan, levels: number[], day: number, lastGame?: string) {
  const [, min, max, fee, low, high] = LEAGUES[plan.rank];
  const scale = (plan.prize - min) / (max - min);
  const bonus = perks(levels);
  const game = trend(plan.game, day);
  const shift = Math.round(10 * scale + bonus.odds);
  const odds = [15 - Math.floor(shift / 2), 40 - Math.ceil(shift / 2), 30 + Math.ceil(shift / 2),
    12 + Math.floor(shift / 2) - Math.floor(shift / 4), 3 + Math.floor(shift / 4)];
  const popularity = (low + scale * (high - low)) * (1 + game.popularity) *
    (plan.game && plan.game === lastGame ? .65 : 1);
  const expense = Math.round(fee * (1 - bonus.fees));
  return { odds, expense, cost: expense + plan.prize, popularity: Math.round(popularity * 100) / 100,
    basis: (expense + plan.prize) * (1 + game.cash) };
}
export function drawOutcome(odds: number[]) {
  let roll = Math.random() * 100;
  const index = odds.findIndex(chance => (roll -= chance) < 0);
  const [, min, max] = OUTCOMES[index];
  return { index, multiplier: min + Math.random() * (max - min) };
}
export function scoreboard(match: ArenaMatch) {
  const teams = arenaTeams(match), [a, b] = arenaScore(match);
  return match.remaining > 0 ? teams[0].name + '  ' + a + ' – ' + b + '  ' + teams[1].name
    : teams[a > b ? 0 : 1].name + ' win ' + Math.max(a, b) + '–' + Math.min(a, b);
}

export function validateOffice(o: OfficeState) {
  const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const ids = (v: string[]) => Array.isArray(v) && new Set(v).size === v.length && v.every(s => typeof s === 'string' && s);
  if (!o || !Array.isArray(o.completed) || o.completed.length !== 5 || !o.completed.every(natural) ||
    !Number.isFinite(o.cooldown) || o.cooldown < 0 || !Array.isArray(o.history) || o.history.length > 30 ||
    o.history.some(line => typeof line !== 'string') || !Array.isArray(o.campaigns) || o.campaigns.length > 2 ||
    o.campaigns.some(c => !c || !ADS[c.index] || !natural(c.cost) || !natural(c.arrivals) ||
      !Number.isFinite(c.boost) || c.boost <= 0 || !natural(c.duration) || !Number.isFinite(c.left) ||
      c.left < 0 || c.left > c.duration)) throw new Error('Invalid office report.');
  const b = o.booking;
  if (b === undefined) return;
  if (!b || !natural(b.rank) || !natural(b.outcome) || !LEAGUES[b.rank] ||
    b.prize < LEAGUES[b.rank][1] || b.prize > LEAGUES[b.rank][2] || b.match?.prize !== b.prize || !natural(b.cost) || !natural(b.prize) || b.cost < b.prize ||
    !OUTCOMES[b.outcome] || !Number.isFinite(b.popularity) || b.popularity <= 0 ||
    !ids(b.stations) || ![0, 4].includes(b.stations.length) || !ids(b.copies) ||
    b.copies.length !== (b.game ? 4 : 0) || (b.game && !STORE_GAMES.some(g => g.id === b.game)) ||
    !Number.isFinite(b.preparation) || b.preparation < 0 || b.preparation > 120 || !b.match)
    throw new Error('Invalid office tournament.');
  validateArena({ level: 1, equipment: ARENA_EQUIPMENT.map(() => 1), active: { ...b.match, attendance: 1 }, last: null });
}
