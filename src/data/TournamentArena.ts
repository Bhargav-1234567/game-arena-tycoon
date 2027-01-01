import { arenaSteps, BALANCE } from './EquipmentBalance.ts';
import { STORE_GAMES } from './GameStore.ts';
import type { WorldBounds } from './world-layout.ts';

export const ARENA_BOUNDS: WorldBounds = { minX: 5, maxX: 19, minZ: 20, maxZ: 30 };
export const ARENA_UNLOCK_LEVEL = 10;
export const ARENA_PRICES = [4800, 7200, 11000, 16500, 24000];
export const ARENA_EQUIPMENT = [
  { name: 'Competition PCs', price: 560, benefit: 'Tickets +$2 per spectator' },
  { name: 'Player desks', price: 300, benefit: 'Demand +1 spectator' },
  { name: 'Player chairs', price: 260, benefit: 'Demand +1 spectator' },
  { name: 'Scoreboard', price: 420, benefit: 'Tickets +$2 per spectator' },
  { name: 'Grandstand seats', price: 350, benefit: 'Capacity +3 seats' },
  { name: 'Stage lighting', price: 390, benefit: 'Demand +1 spectator' },
  { name: 'Broadcast stage', price: 680, benefit: 'Sponsor income +$45 per event' },
  { name: 'Replay camera', price: 470, benefit: 'Sponsor income +$25 per event' },
  { name: 'Trophy podium', price: 600, benefit: 'Bigger ceremony and extra popularity' },
  { name: 'Public entrance', price: 425, benefit: 'Higher attendance and VIP tips' },
  { name: 'Sound system', price: 350, benefit: 'Higher audience demand' },
  { name: 'Snack kiosk', price: 420, benefit: 'Automatic snack sales' },
  { name: 'Drink kiosk', price: 380, benefit: 'Automatic drink sales' },
  { name: 'VIP lounge', price: 980, benefit: 'Higher VIP contributions' },
  { name: 'Security checkpoint', price: 480, benefit: 'Faster admission' }
] as const;

export const ARENA_TRAVEL_SECONDS = 16;
export const ARENA_CHECK_IN_SECONDS = 12 + ARENA_TRAVEL_SECONDS;
export const ARENA_ROUND_SECONDS = 12;
export const ARENA_CELEBRATION_SECONDS = 50;
export const ARENA_EXIT_SECONDS = 55;
export const SHOW_SECONDS = 480;
export const RESULT_AT = 375;
export const UNLOCK_HALL = [1,1,1,1,1,1,1,1,1,1,2,2,2,4,2];
export function upgradeCost(arena: ArenaState, index: number) {
  return ARENA_EQUIPMENT[index].price * Math.max(1, arena.equipment[index]);
}
export interface Show {
  rank: number;
  vips: number;
  tips: number;
  sales: number;
  buyers: number;
  cost: number;
}
export function vipCount(rank: number, roll: number) {
  return rank >= 2 ? rank - 1 : Number(roll < (rank ? .3 : .1));
}
export function showIncome(arena: ArenaState, attendance: number, rank: number, roll: number) {
  const e = arena.equipment;
  const vips = vipCount(rank, roll);
  const buyers = e[11] || e[12] ? Math.ceil(attendance / 4) : 0;
  const sales = buyers * (e[11] ? 8 + 4 * e[11] : 0) + buyers * (e[12] ? 5 + 3 * e[12] : 0);
  const tips = vips * (150 + 100 * rank + 80 * (e[13] || 0) + 20 * (e[9] || 0));
  return { rank,vips,tips,sales,buyers };
}
export function scheduleShow(arena: ArenaState, match: ArenaMatch, rank: number, cost: number, roll = Math.random()) {
  if (match.show) throw new Error('Tournament already scheduled.');
  match.show = { ...showIncome(arena,match.attendance,rank,roll), cost };
  match.remaining = RESULT_AT;
  match.sponsorRevenue += match.show.tips + match.show.sales;
}
export function showTime(arena: ArenaState): number {
  if (arena.active) return RESULT_AT - arena.active.remaining;
  return arena.postMatchRemaining ? SHOW_SECONDS - arena.postMatchRemaining : 0;
}
export function showPhase(arena: ArenaState): string {
  const t = showTime(arena);
  if (!arena.active && !arena.postMatchRemaining) return 'Ready';
  if (t < 40) return 'Audience gathering';
  if (t < 90) return 'Doors open';
  if (t < 120) return arena.active?.show?.vips ? 'VIP arrivals' : 'Pre-show';
  if (t < 150) return 'Team introductions';
  if (t < 180) return 'Player setup';
  if (t < 240) return 'Round 1';
  if (t < 255) return 'Intermission';
  if (t < 315) return 'Round 2';
  if (t < 375) return arena.active?.rounds.length === 3 ? 'Deciding round' : 'Match highlights';
  if (t < 395) return 'Victory';
  if (t < 425) return 'Trophy ceremony';
  return t < 460 ? 'Departure' : 'Cleaning';
}
export interface ArenaTeam { name: string; color: string }
const LEGACY_TEAMS: [ArenaTeam, ArenaTeam] = [
  { name: 'Blue Circuit', color: '#4d9fff' }, { name: 'Crimson Core', color: '#f46075' }
];
const PREFIXES = ['Neon', 'Nova', 'Pixel', 'Volt', 'Solar', 'Lunar', 'Ghost', 'Turbo', 'Echo', 'Quantum'];
const SUFFIXES = ['Circuit', 'Core', 'Raiders', 'Titans', 'Pulse', 'Rivals', 'Phantoms', 'Squad', 'Storm', 'Aces'];
const TEAM_COLORS = ['#43a9ff', '#f45a72', '#58e195', '#be82ff', '#ffb84c', '#39dce0', '#f77bd0', '#c5eb5b'];

export function arenaTeams(match?: ArenaMatch | null): [ArenaTeam, ArenaTeam] {
  return match?.teams ?? LEGACY_TEAMS;
}

export function generateArenaTeams(previous?: ArenaMatch | null): [ArenaTeam, ArenaTeam] {
  const usedNames = new Set(arenaTeams(previous).map(team => team.name));
  const usedColors = new Set(arenaTeams(previous).map(team => team.color));
  const names = PREFIXES.flatMap(prefix => SUFFIXES.map(suffix => prefix + ' ' + suffix))
    .filter(name => !usedNames.has(name));
  const colors = TEAM_COLORS.filter(color => !usedColors.has(color));
  const pick = (choices: string[]) => choices.splice(Math.floor(Math.random() * choices.length), 1)[0];
  return [{ name: pick(names), color: pick(colors) }, { name: pick(names), color: pick(colors) }];
}

export interface ArenaMatch {
  show?: Show;
  publisherGameId?: string;
  remaining: number;
  teams?: [ArenaTeam, ArenaTeam];
  attendance: number;
  ticketRevenue: number;
  sponsorRevenue: number;
  prize: number;
  rounds: (0 | 1)[];
}

export interface ArenaState {
  rented?: boolean;
  level: number;
  equipment: number[];
  active: ArenaMatch | null;
  last: ArenaMatch | null;
  postMatchRemaining?: number;
}

export const installedArenaPCs = (pcLevel: number) => 2 + 2 * pcLevel;

export function arenaCapacity(arena: ArenaState): number {
  return [8, 20, 36, 52, 68][arena.level - 1] + (arena.equipment[4] - 1) * 3;
}

export function arenaOffer(arena: ArenaState, reputation: number, rank = 0) {
  const [pc, desk, chair, scoreboard, , lights, broadcast, camera] = arena.equipment;
  const steps = arenaSteps(arena.level, arena.equipment);
  return {
    attendance: Math.min(arenaCapacity(arena), Math.min([20,30,45,60,80][rank], [12,20,30,45,60][rank] +
      Math.floor(reputation / 10) + desk + chair + lights - 3 + (arena.equipment[9] || 0) + (arena.equipment[10] || 0))),
    ticket: 30 + arena.level * 8 + (pc + scoreboard - 2) * 2,
    popularity: +(steps * BALANCE.arenaStep.popularity + (arena.equipment[8] || 0) * .1).toFixed(2),
    sponsorRevenue: steps * BALANCE.arenaStep.sponsors + (broadcast - 1) * 45 + (camera - 1) * 25,
    prize: 180 + (arena.level - 1) * 100
  };
}

export function arenaPhase(arena: ArenaState) {
  const match = arena.active;
  if (!match) {
    const remaining = arena.postMatchRemaining ?? 0;
    if (remaining > ARENA_EXIT_SECONDS) return 'celebration';
    return remaining > 0 ? 'exit' : 'ready';
  }
  if (match.remaining <= 0) return 'settling';
  if (match.show) return showTime(arena) < 180 ? 'check-in' : 'playing';
  return match.remaining > match.rounds.length * ARENA_ROUND_SECONDS ? 'check-in' : 'playing';
}

export function arenaRound(match: ArenaMatch): number {
  if (match.show) return Math.min(match.rounds.length, match.remaining > 120 ? 1 : match.remaining > 60 ? 2 : 3);
  return Math.min(match.rounds.length, Math.max(1,
    match.rounds.length - Math.ceil(match.remaining / ARENA_ROUND_SECONDS) + 1));
}

export function arenaScore(match: ArenaMatch): [number, number] {
  const elapsed = ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS - match.remaining;
  const completed = match.show ? Number(match.remaining <= 135) + Number(match.remaining <= 60) + Number(match.remaining <= 0) : Math.max(0, Math.floor((elapsed - ARENA_CHECK_IN_SECONDS) / ARENA_ROUND_SECONDS));
  const score: [number, number] = [0, 0];
  for (const winner of match.rounds.slice(0, completed)) score[winner]++;
  return score;
}

export function validateArena(arena: ArenaState): void {
  if (arena.rented !== undefined && typeof arena.rented !== 'boolean') throw new Error('Invalid arena rental.');
  const whole = (value: number, min: number, max: number) => Number.isSafeInteger(value) && value >= min && value <= max;
  if (!arena || !whole(arena.level, 1, 5) || !Array.isArray(arena.equipment) ||
    ![8, ARENA_EQUIPMENT.length].includes(arena.equipment.length) || Array.from(arena.equipment).some((level, i) => !whole(level, i < 8 ? 1 : 0, 5))) {
    throw new Error('Invalid tournament arena.');
  }
  if (arena.postMatchRemaining !== undefined && (!Number.isFinite(arena.postMatchRemaining) ||
    arena.postMatchRemaining < 0 || arena.postMatchRemaining > ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS ||
    (arena.postMatchRemaining > 0 && (!arena.last || !!arena.active)))) throw new Error('Invalid arena exit time.');
  for (const match of [arena.active, arena.last]) {
    if (match === null) continue;
    if (match?.show !== undefined) {
      const h = match.show;
      if (!h || !whole(h.rank, 0, 4) || !whole(h.vips, 0, 3) || !whole(h.tips, 0, 10000) ||
        !whole(h.sales, 0, 10000) || !whole(h.cost, 0, 100000) || !whole(h.buyers, 0, 20) ||
        h.sales + h.tips > match.sponsorRevenue) throw new Error('Invalid tournament show.');
    }
    if (match?.publisherGameId !== undefined && !STORE_GAMES.some(game => game.id === match.publisherGameId)) throw new Error('Invalid publisher game.');
    if (match?.teams !== undefined && (!Array.isArray(match.teams) || match.teams.length !== 2 ||
      Array.from(match.teams).some(team => !team || typeof team.name !== 'string' || !/^[A-Za-z ]{1,30}$/.test(team.name) ||
        typeof team.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(team.color)) ||
      match.teams[0].name === match.teams[1].name || match.teams[0].color === match.teams[1].color)) throw new Error('Invalid arena teams.');
    if (!match || !whole(match.attendance, 1, arenaCapacity(arena)) || !whole(match.ticketRevenue, 0, 400000) ||
      !whole(match.sponsorRevenue, 0, 400000) || !whole(match.prize, 1, 40000) ||
      !Array.isArray(match.rounds) || match.rounds.length < 2 || match.rounds.length > 3 ||
      Array.from(match.rounds).some(team => team !== 0 && team !== 1) ||
      (match.rounds.length === 2) !== (match.rounds[0] === match.rounds[1]) ||
      !Number.isFinite(match.remaining) || match.remaining < 0 ||
      match.remaining > (match.show ? RESULT_AT : ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS)) throw new Error('Invalid arena match.');
  }
  if (arena.last && arena.last.remaining !== 0) throw new Error('Invalid completed arena match.');
}

export function arenaCommentary(arena: ArenaState): { host: number; line: string } | undefined {
  const phase = arenaPhase(arena);
  const match = arena.active ?? arena.last;
  if (match?.show && phase === 'check-in') {
    const t = showTime(arena);
    if (t < 60) return;
    const [a,b] = arenaTeams(match);
    return { host: Math.floor(t / 8) % 2, line: t < 90 ? 'Welcome! Find your seats, the show is about to begin.'
      : t < 120 && match.show.vips ? 'A big welcome to our VIP guests!'
      : t < 150 ? a.name + ' versus ' + b.name + '!' : 'Headsets on. Players, get ready!' };
  }
  if (!match || (phase !== 'playing' && phase !== 'celebration')) return;
  const [a, b] = arenaScore(match);
  const teams = arenaTeams(match);
  const leader = teams[a > b ? 0 : 1].name;
  if (phase === 'celebration') {
    return { host: 0, line: `${leader} win ${match.publisherGameId ? STORE_GAMES.find(game => game.id === match.publisherGameId)?.name + ' publisher tournament' : 'the tournament'}, ${Math.max(a, b)} to ${Math.min(a, b)}!` };
  }
  const round = arenaRound(match);
  if (match.show) {
    const t = showTime(arena);
    return { host: Math.floor((t - 180) / 8) % 2, line: t >= 315 && match.rounds.length === 2
      ? leader + ' swept both rounds! Watch that final play again.' : t >= 240 && t < 255
      ? leader + ' take the opener. Next round coming up!' : t >= 315 ? 'One round each. Winner takes all!'
      : t % 16 < 8 ? 'Round ' + round + ' is live!' : 'What a close fight between ' + teams[0].name + ' and ' + teams[1].name + '!' };
  }
  const seconds = match.remaining % ARENA_ROUND_SECONDS || ARENA_ROUND_SECONDS;
  if (seconds <= ARENA_ROUND_SECONDS / 2) {
    return { host: 1, line: round === 1 ? 'Six seconds left to take the opening round!'
      : a === b ? 'One round each. This is the decider!' : `Can ${leader} close it out in two?` };
  }
  return { host: 0, line: round === 1 ? `${teams[0].name} versus ${teams[1].name}. Round one is live!`
    : a === b ? 'We are tied! Here comes round three.' : `${leader} take the opener. Round two is live!` };
}
