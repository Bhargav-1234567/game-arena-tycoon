import test from 'node:test';
import assert from 'node:assert/strict';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { DAY_SECONDS, LEAGUES, quote, trend } from '../../src/data/OfficeBusiness.ts';
import { STORE_GAMES } from '../../src/data/GameStore.ts';

const local = { rank: 0, prize: 200 };
function fixture(saved?: NeighborhoodSystem['state']) {
  const system = new NeighborhoodSystem(saved);
  const data = { cash: 50000, popularity: 0, level: 20, seats: false, save: true, copies: 4, tier: 0 };
  const pcs = Array.from({ length: 5 }, (_, i) => ({ id: 'pc' + i, x: i, z: 1, busy: i < 2 }));
  system.officeAccess = {
    levels: Array(7).fill(1), day: () => 1, arenaReachable: () => true,
    stations: tier => { data.tier = tier; return pcs; },
    seated: () => data.seats, copies: () => Array.from({ length: data.copies }, (_, i) => 'copy' + i)
  };
  system.getPlayerLevel = () => data.level;
  system.getCash = () => data.cash;
  system.persist = (_, cash, popularity) => {
    if (!data.save) return false;
    data.cash += cash;
    data.popularity += popularity;
    return true;
  };
  return { system, data, pcs };
}

test('community tournament preserves customers, reserves idle PCs first and refunds on timeout', () => {
  const { system, data, pcs } = fixture();
  const initial = structuredClone(pcs);
  system.host(local);
  const booking = system.office.booking!;
  assert.equal(data.cash, 49750);
  assert.equal(booking.stations.length, 4);
  assert.ok(pcs.slice(2).every(pc => booking.stations.includes(pc.id)));
  assert.deepEqual(pcs, initial);
  const time = booking.match.remaining;
  system.update(119);
  assert.equal(system.office.booking?.match.remaining, time);
  assert.throws(() => system.host(local));
  system.update(1);
  assert.equal(system.office.booking, undefined);
  assert.equal(data.cash, 50000);
  assert.equal(system.office.completed[0], 0);
  assert.equal(data.popularity, 0);
});

test('failed bookings and refunds roll back, four permanent copies remain reserved across reload', () => {
  const { system, data } = fixture();
  const game = STORE_GAMES[0];
  const plan = { ...local, game: game.id };
  data.copies = 3;
  assert.throws(() => system.host(plan), /four permanent/);
  data.copies = 5;
  data.save = false;
  assert.throws(() => system.host(plan), /save/);
  assert.equal(system.office.booking, undefined);
  data.save = true;
  system.host(plan);
  assert.equal(data.tier, game.tier);
  const restored = fixture(system.state);
  assert.equal(restored.system.office.booking?.copies.length, 4);
  restored.data.save = false;
  assert.throws(() => restored.system.cancelBooking(), /save/);
  assert.ok(restored.system.office.booking);
  restored.data.save = true;
  restored.system.cancelBooking();
  assert.equal(restored.data.cash, 50250);
  assert.throws(() => restored.system.cancelBooking());
});

test('progress counts completed matches only and arena pays once without reserving PCs', () => {
  const { system, data } = fixture();
  data.seats = true;
  for (let i = 0; i < 10; i++) {
    assert.throws(() => system.host({ rank: 1, prize: 500 }), /ten/);
    system.host(local);
    system.update(100);
    assert.equal(system.office.completed[0], i + 1);
    assert.throws(() => system.host(local), /cooldown/);
    system.update(61);
  }
  assert.ok(data.popularity > 0);
  system.buildArena(true);
  system.host({ rank: 1, prize: 500 });
  assert.deepEqual(system.office.booking?.stations, []);
  const arena = system.arena!.active!;
  const total = data.cash + arena.sponsorRevenue + arena.ticketRevenue;
  system.update(200);
  system.update(200);
  assert.equal(data.cash, total);
  assert.equal(system.office.completed[1], 1);
  assert.equal(system.office.booking, undefined);
  assert.ok(system.arena?.last);
});

test('campaign levels, concurrent slots, traffic cap, report and expiry', () => {
  const { system, data } = fixture();
  data.level = 1;
  assert.throws(() => system.advertise(3));
  data.level = 20;
  system.advertise(3);
  assert.throws(() => system.advertise(2));
  system.officeAccess!.levels[3] = 5;
  system.advertise(2);
  assert.equal(system.trafficBoost, 70);
  system.recordArrival();
  system.update(3 * DAY_SECONDS);
  assert.equal(system.trafficBoost, 55);
  assert.match(system.office.history[0], /1 arrivals/);
  system.update(DAY_SECONDS);
  assert.equal(system.trafficBoost, 0);
});

test('larger prizes improve odds and popularity, trends rotate and boost earnings', () => {
  const levels = Array(7).fill(5);
  for (const [rank, [, min, max]] of LEAGUES.entries()) {
    const low = quote({ rank, prize: min }, levels, 1);
    const high = quote({ rank, prize: max }, levels, 1);
    assert.ok(high.popularity > low.popularity);
    assert.ok(high.odds[0] < low.odds[0]);
    assert.equal(high.odds.reduce((sum, p) => sum + p), 100);
  }
  const game = STORE_GAMES[0].id;
  assert.notEqual(trend(game, 1).name, trend(game, 4).name);
  assert.ok(quote({ ...local, game }, levels, 1).basis > quote(local, levels, 1).basis);
});

test('power failure pauses a community match, recovery resumes it and a reload cannot pay twice', () => {
  const { system, data } = fixture();
  data.seats = true;
  system.host(local);
  system.update(2);
  const left = system.office.booking!.match.remaining;
  data.seats = false;
  system.update(15);
  assert.equal(system.office.booking!.match.remaining, left);
  assert.equal(system.office.booking!.preparation, 105);
  const resumed = fixture(system.state);
  resumed.data.seats = true;
  const payout = resumed.system.office.booking!.match.sponsorRevenue;
  resumed.system.update(left);
  assert.equal(resumed.data.cash, 50000 + payout);
  const saved = fixture(resumed.system.state);
  saved.system.update(120);
  assert.equal(saved.data.cash, 50000);
  assert.equal(saved.system.office.completed[0], 1);
});

test('country and international require a dedicated venue even after league progression', () => {
  const { system } = fixture();
  const saved = system.state;
  saved.office = { ...system.office, completed: [10, 10, 10, 10, 0] };
  const unlocked = fixture(saved).system;
  assert.throws(() => unlocked.host({ rank: 3, prize: 4000 }), /arena/);
  assert.throws(() => unlocked.host({ rank: 4, prize: 30000 }), /arena/);
  unlocked.buildArena(true);
  unlocked.host({ rank: 4, prize: 30000, game: STORE_GAMES[0].id });
  const restored = fixture(unlocked.state).system;
  restored.update(120);
  assert.equal(restored.office.completed[4], 0);
  restored.update(255);
  assert.equal(restored.office.completed[4], 1);
});
