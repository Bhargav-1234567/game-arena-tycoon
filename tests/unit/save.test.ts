import { VipVisits } from '../../src/systems/VipVisits.ts';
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

test('four hired receptionists and a full support crew survive save and reload', () => {
  const staff = new StaffSystem(new EconomySystem());
  for (const role of staff.roles) {
    const hires = role.id === 'receptionist' ? 4 : 2;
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
  assert.equal(restored.employees.length, 10);
  assert.equal(restored.employees.filter((e) => e.role === 'receptionist').length, 4);
});

test('full state round-trips through browser storage including assignments and diamonds', () => {
  const save = new SaveManager(storage()), state = snapshot();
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
