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
  { name: 'Broadcast desk', price: 680, benefit: 'Sponsor income +$45 per event' },
  { name: 'Replay camera', price: 470, benefit: 'Sponsor income +$25 per event' }
] as const;

export const ARENA_CHECK_IN_SECONDS = 12;
export const ARENA_ROUND_SECONDS = 12;
export const ARENA_TEAMS = ['Blue Circuit', 'Crimson Core'] as const;

export interface ArenaMatch {
  remaining: number;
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
}

export function arenaCapacity(arena: ArenaState): number {
  return 8 + (arena.level - 1) * 3 + (arena.equipment[4] - 1) * 2;
}

export function arenaOffer(arena: ArenaState, reputation: number) {
  const [pc, desk, chair, scoreboard, , lights, broadcast, camera] = arena.equipment;
  return {
    attendance: Math.min(arenaCapacity(arena), Math.max(1, Math.floor(3 + reputation / 10) + desk + chair + lights - 3)),
    ticket: 30 + arena.level * 8 + (pc + scoreboard - 2) * 2,
    sponsorRevenue: (broadcast - 1) * 45 + (camera - 1) * 25,
    prize: 180 + (arena.level - 1) * 100
  };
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
  for (const match of [arena.active, arena.last]) {
    if (match === null) continue;
    if (!match || !whole(match.attendance, 1, arenaCapacity(arena)) || !whole(match.ticketRevenue, 0, 10000) ||
      !whole(match.sponsorRevenue, 0, 10000) || !whole(match.prize, 1, 10000) ||
      !Array.isArray(match.rounds) || match.rounds.length < 2 || match.rounds.length > 3 ||
      Array.from(match.rounds).some(team => team !== 0 && team !== 1) ||
      (match.rounds.length === 2) !== (match.rounds[0] === match.rounds[1]) ||
      !Number.isFinite(match.remaining) || match.remaining < 0 ||
      match.remaining > ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS) throw new Error('Invalid arena match.');
  }
  if (arena.last && arena.last.remaining !== 0) throw new Error('Invalid completed arena match.');
}
