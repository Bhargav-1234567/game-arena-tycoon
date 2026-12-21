import { arenaSteps, BALANCE } from './EquipmentBalance.ts';
import { STORE_GAMES } from './GameStore.ts';
import type { WorldBounds } from './world-layout.ts';

export const ARENA_BOUNDS: WorldBounds = { minX: 5, maxX: 19, minZ: 20, maxZ: 30 };
export const ARENA_UNLOCK_LEVEL = 6;
export const ARENA_PRICES = [4800, 7200, 11000, 16500, 24000];
export const ARENA_EQUIPMENT = [
  { name: 'Competition PCs', price: 560, benefit: 'Tickets +$2 per spectator' },
  { name: 'Player desks', price: 300, benefit: 'Demand +1 spectator' },
  { name: 'Player chairs', price: 260, benefit: 'Demand +1 spectator' },
  { name: 'Scoreboard', price: 420, benefit: 'Tickets +$2 per spectator' },
  { name: 'Grandstand seats', price: 350, benefit: 'Capacity +2 seats' },
  { name: 'Stage lighting', price: 390, benefit: 'Demand +1 spectator' },
  { name: 'Broadcast stage', price: 680, benefit: 'Sponsor income +$45 per event' },
  { name: 'Replay camera', price: 470, benefit: 'Sponsor income +$25 per event' }
] as const;

export const ARENA_TRAVEL_SECONDS = 16;
export const ARENA_CHECK_IN_SECONDS = 12 + ARENA_TRAVEL_SECONDS;
export const ARENA_ROUND_SECONDS = 12;
export const ARENA_CELEBRATION_SECONDS = 4;
export const ARENA_EXIT_SECONDS = 15 + ARENA_TRAVEL_SECONDS;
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
  level: number;
  equipment: number[];
  active: ArenaMatch | null;
  last: ArenaMatch | null;
  postMatchRemaining?: number;
}

export function arenaCapacity(arena: ArenaState): number {
  return 8 + (arena.level - 1) * 3 + (arena.equipment[4] - 1) * 2;
}

export function arenaOffer(arena: ArenaState, reputation: number) {
  const [pc, desk, chair, scoreboard, , lights, broadcast, camera] = arena.equipment;
  const steps = arenaSteps(arena.level, arena.equipment);
  return {
    attendance: Math.min(arenaCapacity(arena), Math.max(1, Math.floor(3 + reputation / 10) + desk + chair + lights - 3)),
    ticket: 30 + arena.level * 8 + (pc + scoreboard - 2) * 2,
    popularity: +(steps * BALANCE.arenaStep.popularity).toFixed(2),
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
  return match.remaining > match.rounds.length * ARENA_ROUND_SECONDS ? 'check-in' : 'playing';
}

export function arenaRound(match: ArenaMatch): number {
  return Math.min(match.rounds.length, Math.max(1,
    match.rounds.length - Math.ceil(match.remaining / ARENA_ROUND_SECONDS) + 1));
}

export function arenaScore(match: ArenaMatch): [number, number] {
  const elapsed = ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS - match.remaining;
  const completed = Math.max(0, Math.floor((elapsed - ARENA_CHECK_IN_SECONDS) / ARENA_ROUND_SECONDS));
  const score: [number, number] = [0, 0];
  for (const winner of match.rounds.slice(0, completed)) score[winner]++;
  return score;
}

export function validateArena(arena: ArenaState): void {
  const whole = (value: number, min: number, max: number) => Number.isSafeInteger(value) && value >= min && value <= max;
  if (!arena || !whole(arena.level, 1, 5) || !Array.isArray(arena.equipment) ||
    arena.equipment.length !== ARENA_EQUIPMENT.length || Array.from(arena.equipment).some(level => !whole(level, 1, 5))) {
    throw new Error('Invalid tournament arena.');
  }
  if (arena.postMatchRemaining !== undefined && (!Number.isFinite(arena.postMatchRemaining) ||
    arena.postMatchRemaining < 0 || arena.postMatchRemaining > ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS ||
    (arena.postMatchRemaining > 0 && (!arena.last || !!arena.active)))) throw new Error('Invalid arena exit time.');
  for (const match of [arena.active, arena.last]) {
    if (match === null) continue;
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
      match.remaining > ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS) throw new Error('Invalid arena match.');
  }
  if (arena.last && arena.last.remaining !== 0) throw new Error('Invalid completed arena match.');
}

export function arenaCommentary(arena: ArenaState): { host: number; line: string } | undefined {
  const phase = arenaPhase(arena);
  const match = arena.active ?? arena.last;
  if (!match || (phase !== 'playing' && phase !== 'celebration')) return;
  const [a, b] = arenaScore(match);
  const teams = arenaTeams(match);
  const leader = teams[a > b ? 0 : 1].name;
  if (phase === 'celebration') {
    return { host: 0, line: `${leader} win ${match.publisherGameId ? STORE_GAMES.find(game => game.id === match.publisherGameId)?.name + ' publisher tournament' : 'the tournament'}, ${Math.max(a, b)} to ${Math.min(a, b)}!` };
  }
  const round = arenaRound(match);
  const seconds = match.remaining % ARENA_ROUND_SECONDS || ARENA_ROUND_SECONDS;
  if (seconds <= ARENA_ROUND_SECONDS / 2) {
    return { host: 1, line: round === 1 ? 'Six seconds left to take the opening round!'
      : a === b ? 'One round each. This is the decider!' : `Can ${leader} close it out in two?` };
  }
  return { host: 0, line: round === 1 ? `${teams[0].name} versus ${teams[1].name}. Round one is live!`
    : a === b ? 'We are tied! Here comes round three.' : `${leader} take the opener. Round two is live!` };
}
