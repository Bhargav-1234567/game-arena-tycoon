import { VipVisits } from '../../src/systems/VipVisits.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { maximizeZone } from '../../src/game/MaxZone.ts';
import { getRegisteredGames } from '../../src/gamelab/registry.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveManager } from '../../src/services/SaveManager.ts';
import { StaffSystem } from '../../src/systems/StaffSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';
import type { GameSaveState } from '../../src/services/SaveManager.ts';
import { newWorkshopState } from '../../src/systems/WorkshopSystem.ts';
import { MAX_LOUNGE_EXPANSIONS } from '../../src/data/world-layout.ts';

const KEY = 'gaming_zone_tycoon_save_v1';
function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}
function snapshot(): GameSaveState {
  return { version: 2, timestamp: 1000, economy: { cash: 400, reputation: 75, day: 2, timeMinutes: 800 },
    stations: [{ id: 'pc_a', gridX: 0, gridZ: 0, rotationIndex: 1, pcLevel: 2, chairLevel: 1,
      monitorLevel: 1, deskLevel: 1, keyboardLevel: 1, mouseLevel: 1, speakerLevel: 1 }],
    facilities: [], receptions: [], objects: [], staff: [{ id: 'receptionist', hiredCount: 1 }],
    workshop: newWorkshopState(), expansionCount: 6, infrastructure: newInfrastructureState() };
}

test('Max Zone fills the fixed layout and survives repeated application without duplicate purchases', () => {
  const state = snapshot();
  const manager = new SaveManager(storage());
  maximizeZone(state);
  assert.ok(manager.save(state));
  const loaded = manager.load()!;
  assert.equal(loaded.expansionCount, MAX_LOUNGE_EXPANSIONS);
  assert.equal(loaded.stations.length, 38);
  assert.ok(loaded.stations.some(s => s.id === 'pc_a'));
  assert.equal(loaded.facilities.filter(f => f.vrWing).length, 6);
  assert.equal(loaded.facilities.filter(f => f.id.startsWith('arcade_')).length, 17);
  assert.equal(loaded.facilities.filter(f => f.vendingStock).length, 8);
  assert.equal(loaded.receptions?.length, 4);
  assert.equal(loaded.workforce?.employees.length, 10);
  assert.equal(loaded.infrastructure?.providers.length, 20);
  assert.ok(loaded.infrastructure?.providers.every(unit => unit.kind !== 'server' && unit.kind !== 'network'));
  assert.equal(loaded.neighborhood?.arena?.level, 5);
  assert.deepEqual(loaded.neighborhood?.office?.completed,[30,30,30,30,0]);
  const firstSave = structuredClone(loaded);
  const legacy = structuredClone(loaded);
  const row = legacy.facilities.filter(f => f.gridZ === -20 && f.gridX < 2);
  assert.equal(row.length, 7);
  for (const cabinet of row) cabinet.gridZ = -18;
  const oldStorage = storage();
  oldStorage.setItem(KEY, JSON.stringify(legacy));
  assert.deepEqual(new SaveManager(oldStorage).load(), firstSave);
  maximizeZone(loaded);
  assert.ok(manager.save(loaded));
  assert.deepEqual(manager.load(), firstSave);
});

test('Max Zone completes every Game Lab game on reload without extra payouts or lost records', () => {
  const state = snapshot();
  const manager = new SaveManager(storage());
  const { diamonds, pass } = structuredClone(state.workshop);
  state.workshop.miniGames = {
    game_03: { currentLevel: 2, completedLevels: [1], bestDistance: 4500, bestScore: 9000, sessionsCompleted: 25 },
  };
  maximizeZone(state);
  assert.ok(manager.save(state));
  const workshop = manager.load()!.workshop;
  for (const game of getRegisteredGames()) assert.ok(game.getProgress(workshop).completed, game.name);
  assert.equal(workshop.highestUnlocked, 100);
  assert.equal(workshop.miniGames!.game_02.currentLevel, 100);
  assert.equal(workshop.miniGames!.game_03.bestScore, 9000);
  assert.equal(workshop.miniGames!.game_03.bestDistance, 4500);
  assert.equal(workshop.miniGames!.game_03.sessionsCompleted, 25);
  assert.equal(workshop.miniGames!.game_04.currentLevel, 100);
  assert.equal(Object.values(workshop.miniGames!.game_04.cooking!.stars).reduce((a, b) => a + b, 0), 300);
  assert.equal(workshop.diamonds, diamonds);
  assert.deepEqual(workshop.pass, pass);
});

test('Max Zone unlocks International booking without erasing higher league totals',()=>{
  const state=snapshot();
  maximizeZone(state);
  state.neighborhood!.office!.completed=[44,0,1,2,7];
  maximizeZone(state);
  const system=new NeighborhoodSystem(state.neighborhood);
  assert.deepEqual(system.office.completed,[44,30,30,30,7]);
  system.officeAccess={
    levels:state.officeLevels!, day:()=>1, stations:()=>[], copies:()=>[],
    arenaReachable:()=>true, seated:()=>false
  };
  system.getReputation=()=>100;
  system.getPlayerLevel=()=>100;
  system.getCash=()=>999999;
  system.persist=()=>true;
  system.host({rank:4,prize:10000});
  assert.equal(system.arena?.active?.attendance,80);
  assert.equal(system.arena?.active?.show?.vips,3);
});

test('four hired receptionists and a full support crew survive save and reload', t => {
  // Seed the same name pool for the full crew, including overflow names.
  t.mock.method(crypto, 'getRandomValues', (values: Uint32Array) => values.fill(0));
  const economy = new EconomySystem();
  economy.business.xp = 36_100;
  const staff = new StaffSystem(economy);
  for (const role of staff.roles) {
    const hires = role.maxCount - role.hiredCount;
    for (let index = 0; index < hires; index++) assert.equal(staff.hire(role.id), true);
    assert.equal(staff.hire(role.id), false);
  }
  const state = snapshot();
  state.staff = staff.roles.map(({ id, hiredCount }) => ({ id, hiredCount }));
  state.workforce = { employees: staff.employees, litter: [], payrollSeconds: 0, owed: 0 };
  const save = new SaveManager(storage());
  assert.equal(save.save(state), true);
  const loaded = save.load()!;
  const restored = new StaffSystem(new EconomySystem());
  restored.restore(loaded.staff, loaded.workforce);
  assert.equal(restored.employees.length, 11);
  assert.equal(restored.employees.filter((e) => e.role === 'receptionist').length, 4);
  assert.equal(restored.employees.filter((e) => e.role === 'collector').length, 1);
});

test('full state round-trips through browser storage including assignments and diamonds', () => {
  const save = new SaveManager(storage()), state = snapshot();
  state.playerPowerups = { operation: 3, movement: 2 };
  state.workshop.parts = [{ id: 'part_a', partId: 'gpu_t4', stationId: 'pc_a' }];
  state.workshop.diamonds = 42;
  assert.equal(save.save(state), true); assert.deepEqual(save.load(), state);
});

test('all twelve expansion stages can be persisted', () => {
  const save = new SaveManager(storage()), state = snapshot();
  assert.equal(MAX_LOUNGE_EXPANSIONS, 12);
  for (let stage = 6; stage <= MAX_LOUNGE_EXPANSIONS; stage++) {
    state.expansionCount = stage;
    assert.equal(save.save(state), true);
    assert.equal(save.load()!.expansionCount, stage);
  }
});

test('version 1 migrates without changing PC IDs, tiers or cash', () => {
  const memory = storage(), legacy = snapshot(); legacy.version = 1;
  const raw = { ...legacy } as Partial<GameSaveState>; delete raw.workshop; delete raw.receptions; delete raw.infrastructure;
  memory.setItem(KEY, JSON.stringify(raw));
  const restored = new SaveManager(memory).load()!;
  assert.equal(restored.version, 2); assert.deepEqual(restored.stations, legacy.stations);
  assert.equal(restored.economy.cash, 400); assert.equal(restored.workshop.diamonds, 100);
  assert.equal(restored.receptions, undefined);
  assert.deepEqual(restored.infrastructure, { version: 1, propertyId: 'GAME_ZONE', providers: [] });
});

test('legacy version 2 saves receive Game Zone scaffolding without touching existing values', () => {
  const memory = storage(), save = new SaveManager(memory), legacy = snapshot();
  delete legacy.infrastructure;
  assert.equal(save.save(legacy), true);
  const raw = memory.getItem(KEY);
  const migrated = save.load()!;
  assert.equal(memory.getItem(KEY), raw);
  assert.deepEqual(migrated, { ...legacy, infrastructure: { version: 1, propertyId: 'GAME_ZONE', providers: [] } });
  assert.equal(save.save(migrated), true);
  assert.deepEqual(save.load(), migrated);

  migrated.infrastructure!.providers.push({
    id: 'generator-1', kind: 'generator', tier: 1, condition: 100,
    commissionedOrder: 0, position: { x: 1, z: 2 },
  });
  assert.equal(save.save(migrated), true);
  assert.deepEqual(save.load(), migrated);
  const current = memory.getItem(KEY);
  const invalid = { ...migrated, infrastructure: { ...migrated.infrastructure!, version: 2 } };
  assert.equal(save.save(invalid as GameSaveState), false);
  assert.equal(memory.getItem(KEY), current);
});

test('corrupt and future saves are retained rather than silently starting over', () => {
  const memory = storage(), save = new SaveManager(memory);
  for (const raw of ['invalid-json', JSON.stringify({ ...snapshot(), version: 99 })]) {
    memory.setItem(KEY, raw); assert.throws(() => save.load()); assert.equal(memory.getItem(KEY), raw);
  }
});

test('invalid station references, duplicate IDs and nonfinite values cannot overwrite a valid save', () => {
  const memory = storage(), save = new SaveManager(memory), valid = snapshot(); save.save(valid);
  const orphan = snapshot(); orphan.workshop.parts = [{ id: 'part_a', partId: 'gpu_t1', stationId: 'missing' }];
  assert.equal(save.save(orphan), false);
  const duplicate = snapshot(); duplicate.stations.push({ ...duplicate.stations[0] });
  assert.equal(save.save(duplicate), false);
  const infinity = snapshot(); infinity.economy.cash = Infinity; assert.equal(save.save(infinity), false);
  assert.deepEqual(save.load(), valid);
});

test('storage failures report failure, and reset removes the entire shared save', () => {
  const memory = storage(), save = new SaveManager(memory); save.save(snapshot());
  assert.equal(save.hasSave(), true); save.clear(); assert.equal(save.load(), null);
  const blocked = new SaveManager({ ...memory, setItem() { throw new Error('Quota exceeded'); } });
  assert.equal(blocked.save(snapshot()), false);
});

test('a stale tab cannot overwrite newer diamonds or inventory', () => {
  const memory = storage(), first = new SaveManager(memory), second = new SaveManager(memory);
  const initial = snapshot(); first.save(initial); second.load();
  const updated = snapshot(); updated.workshop.diamonds = 95; first.save(updated);
  const stale = snapshot(); stale.workshop.diamonds = 500;
  assert.equal(second.save(stale), false); assert.equal(first.load()!.workshop.diamonds, 95);
});

test('premium equipment and incomplete floor payments persist separately', () => {
  const save = new SaveManager(storage()), state = snapshot();
  state.expansionCount = MAX_LOUNGE_EXPANSIONS;
  const station = state.stations[0];
  station.id = 'stream_abc';
  station.gridX = -12;
  station.gridZ = -35;
  station.rotationIndex = 0;
  station.premium = { kind: 'stream', levels: [2, 1, 1, 1, 1, 1, 1, 1, 5, 4] };
  state.economy.deposits = { 'console_-12': 120, 'stream_-9': 360 };
  assert.equal(save.save(state), true);
  station.gridX = 9;
  state.studioLayout = 'east';
  station.gridZ = -26;
  assert.deepEqual(save.load(), state);
  station.premium.levels[8] = 6;
  assert.equal(save.save(state), false);
  assert.equal(save.load()!.stations[0].premium!.levels[8], 5);
});

test('VIP reward and physical pile round-trip together without paying twice', () => {
  const memory = storage(), manager = new SaveManager(memory), state = snapshot();
  const e = new EconomySystem();
  const vip = new VipVisits(state.economy.day);
  const persist = () => {
    state.vip = structuredClone(vip.state);
    state.economy.piles = { ...e.piles };
    state.economy.cash = e.cash;
    state.economy.reputation = e.reputation;
    return manager.save(state);
  };
  const reward = vip.estimate(e, 25);
  assert.ok(vip.start('ad', 'saved-ad', reward, persist));
  for (const phase of ['arrival', 'tour', 'payment'] as const) {
    vip.state.active!.phase = phase;
    assert.ok(persist());
    assert.deepEqual(new SaveManager(memory).load()!.vip, vip.state);
  }
  assert.ok(vip.pay(e, persist));
  const loaded = new SaveManager(memory).load()!;
  assert.equal(loaded.economy.piles?.['vip-front'], reward.cash);
  assert.equal(loaded.economy.reputation, e.reputation);
  const restored = new VipVisits(loaded.economy.day, loaded.vip);
  assert.equal(restored.pay(e, persist), false);
  assert.equal(restored.start('ad', 'saved-ad', reward, persist), false);
});

test('recreation saves preserve deposits, ownership, income and upgrades without touching the original lounge', () => {
  const memory = storage(), state = snapshot();
  const original = new SaveManager(memory);
  assert.ok(original.save(state));
  const game = new SaveManager(memory, KEY + '_recreation');
  assert.equal(game.load(), null);
  state.expansionCount = 9;
  state.economy.deposits = { arcade_pool_1: 170 };
  assert.ok(game.save(state));
  const loaded = game.load()!;
  assert.equal(loaded.economy.deposits?.arcade_pool_1, 170);
  loaded.economy.deposits = {};
  loaded.economy.piles = { arcade_pool_1: 40 };
  loaded.facilities.push({ id: 'arcade_pool_1', itemId: 'arcade', gridX: 5, gridZ: -16, rotationIndex: 0, level: 4 });
  assert.ok(game.save(loaded));
  assert.deepEqual(game.load(), loaded);
  assert.deepEqual(original.load()!.facilities, []);
});

test('Max Zone preserves hidden network equipment and ISP tier through reload', () => {
  const state = snapshot();
  const manager = new SaveManager(storage());
  const hidden = (['network', 'server'] as const).map((kind, i) => ({
    id: 'saved-' + kind, kind, tier: 3, condition: 47, position: { x: i, z: 1 }, commissionedOrder: i,
  }));
  state.infrastructure!.providers.push(...hidden);
  state.infrastructure!.ispTier = 2;
  maximizeZone(state);
  maximizeZone(state);
  assert.ok(manager.save(state));
  const saved = manager.load()!.infrastructure!;
  assert.equal(saved.ispTier, 2);
  assert.deepEqual(saved.providers.filter(unit => ['network', 'server'].includes(unit.kind)), hidden);
});

test('all four old studio slots move east exactly once on a wider save', () => {
  const save = new SaveManager(storage()), state = snapshot();
  state.expansionCount = MAX_LOUNGE_EXPANSIONS;
  state.employeeRoomX = 9;
  state.stations = [1, 4, 7, 10].map((gridX, i) => ({
    ...state.stations[0], id: 'stream_' + i, gridX, gridZ: -26, rotationIndex: 0,
    premium: { kind: 'stream', levels: Array(10).fill(i + 1) }
  }));
  assert.ok(save.save(state));
  const migrated = save.load()!;
  assert.deepEqual(migrated.stations, state.stations.map(s => ({ ...s, gridX: s.gridX + 9 })));
  assert.ok(save.save(migrated));
  assert.deepEqual(save.load(), migrated);
});
