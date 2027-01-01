import { ADS, LEAGUES, OUTCOMES, campaign, drawOutcome, newOffice, perks, quote, scoreboard, type Booking, type EventPlan, type OfficeState } from '../data/OfficeBusiness.ts';
import { ARENA_CHECK_IN_SECONDS, ARENA_ROUND_SECONDS, arenaOffer, generateArenaTeams, scheduleShow } from '../data/TournamentArena.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import type { NeighborhoodState, NeighborhoodSystem } from './NeighborhoodSystem.ts';

export interface Candidate { id: string; x: number; z: number; busy: boolean }
export interface OfficeAccess {
  levels: number[];
  day: () => number;
  stations: (tier: number) => Candidate[];
  copies: (game: string) => string[];
  arenaReachable: () => boolean;
  seated: () => boolean;
  clearing?: () => boolean;
}
export function chooseStations(options: Candidate[]) {
  // Favor free stations first, then minimize the distance to a common anchor.
  let best: Candidate[] = [], distance = Infinity;
  for (const anchor of options) {
    const score = (p: Candidate) => Number(p.busy) * 1000 + Math.hypot(p.x - anchor.x, p.z - anchor.z);
    const group = [...options].sort((a, b) => score(a) - score(b)).slice(0, 4);
    const cost = group.reduce((sum, p) => sum + score(p), 0);
    if (cost < distance) { best = group; distance = cost; }
  }
  return best.map(p => p.id);
}
export function report(o: OfficeState, text: string) {
  o.history.unshift(text);
  o.history.length = Math.min(o.history.length, 30);
}
export function book(system: NeighborhoodSystem, plan: EventPlan) {
  const access = system.officeAccess!;
  const { arena } = system;
  const office = system.office;
  if (arena?.rented && arena.last) throw new Error('Return to the lounge to finish the rental.');
  if (arena?.active || arena?.postMatchRemaining || office.booking) throw new Error('Finish the current event first.');
  if (access.clearing?.()) throw new Error('Wait for the previous players to exit.');
  if (office.cooldown > 0) throw new Error('Wait for the tournament cooldown.');
  if (system.getPlayerLevel() < 3) throw new Error('Reach XP level 3 first.');
  const { rank, prize, game } = plan;
  if (!Number.isInteger(rank) || !LEAGUES[rank] || (rank > 0 && office.completed[rank - 1] < 10 && !(rank === 4 && system.hasCoupon('international'))))
    throw new Error('Complete ten tournaments in the preceding league.');
  if (rank >= 3 && !arena) throw new Error('Build the tournament arena for this league.');
  if (!Number.isSafeInteger(prize) || prize < LEAGUES[rank][1] || prize > LEAGUES[rank][2])
    throw new Error('Select a prize within the league range.');
  const title = STORE_GAMES.find(g => g.id === game);
  if (game && !title) throw new Error('Unknown game.');
  const copies = game ? access.copies(game).slice(0, 4) : [];
  if (game && copies.length < 4) throw new Error('Keep four permanent, uninstalled copies in inventory.');
  const stations = arena ? [] : chooseStations(access.stations(title?.tier ?? 0));
  if (!arena && stations.length < 4) throw new Error('Four working, compatible battle stations are required.');
  if (arena && !access.arenaReachable()) throw new Error('Clear the route to the arena.');
  const publisher = plan.publisher && arena ? system.publisherOffers().find(p => p.game.id === game && p.ready) : undefined;
  if (plan.publisher && !publisher) throw new Error('This publisher is not ready.');
  const q = quote(plan, access.levels, access.day(), office.lastGame);
  const cost = q.cost + (publisher?.investment ?? 0);
  const offer = arena && arenaOffer(arena, system.getReputation(), rank);
  const ticketRevenue = offer ? offer.ticket * offer.attendance : 0;
  const roll = drawOutcome(q.odds);
  const gross = Math.round(q.basis * roll.multiplier) + (publisher?.reward ?? 0) + (offer?.sponsorRevenue ?? 0);
  const coin = (): 0 | 1 => Math.random() < .5 ? 0 : 1;
  const rounds = [coin(), coin()];
  if (rounds[0] !== rounds[1]) rounds.push(coin());
  const booking: Booking = { ...plan, stations, copies, cost, popularity: q.popularity + (publisher ? 8 : 0) + (offer?.popularity ?? 0),
    outcome: roll.index, preparation: arena ? 0 : 120,
    match: { teams: generateArenaTeams(arena?.last), rounds, attendance: offer?.attendance ?? 1,
      prize, ticketRevenue, sponsorRevenue: gross,
      publisherGameId: publisher?.game.id, remaining: rounds.length * ARENA_ROUND_SECONDS + (arena ? ARENA_CHECK_IN_SECONDS : 0) } };
  if (arena) scheduleShow(arena, booking.match, rank, cost);
  return booking;
}
export function finishBooking(state: NeighborhoodState, levels: number[]) {
  const office = state.office!, booking = office.booking!;
  const { match, cost, rank, game, popularity } = booking;
  const net = match.ticketRevenue + match.sponsorRevenue - cost;
  office.completed[rank]++;
  office.cooldown = Math.round(60 * (1 - perks(levels).cooldown));
  office.lastGame = game;
  report(office, LEAGUES[rank][0] + ' · ' + (STORE_GAMES.find(g => g.id === game)?.name ?? 'Open cup') +
    ' · ' + scoreboard({ ...match, remaining: 0 }) + ' · ' + OUTCOMES[booking.outcome][0] +
    ' · $' + cost + ' spent · $' + (net + cost) + ' earned · Net ' + (net >= 0 ? '+' : '−') + '$' + Math.abs(net) +
    ' · +' + popularity.toFixed(2) + '% popularity');
  delete office.booking;
}
export function buyAd(state: NeighborhoodState, index: number, levels: number[], level: number) {
  const office = state.office ??= newOffice();
  if (!ADS[index] || level < ADS[index][4]) throw new Error('Reach the required XP level.');
  if (office.campaigns.some(c => c.index === index)) throw new Error('This campaign is running.');
  if (office.campaigns.length >= perks(levels).slots) throw new Error('All campaign slots are busy.');
  office.campaigns.push(campaign(index, levels));
}
