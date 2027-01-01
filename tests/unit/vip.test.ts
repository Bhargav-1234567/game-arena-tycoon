import { requestVipReward } from '../../src/services/VipReward.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { VIP_RULES, validVip } from '../../src/data/Vip.ts';
import { DAY_MS } from '../../src/data/PremiumStore.ts';
import { VipVisits } from '../../src/systems/VipVisits.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { CustomerSystem } from '../../src/systems/CustomerSystem.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { ReceptionDesk } from '../../src/entities/ReceptionDesk.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';

const ok = () => true;
test('VIP allowances migrate to midnight UTC without resetting on game days', t => {
  t.mock.method(Date, 'now', () => 100 * DAY_MS - 1);
  const saved = new VipVisits(7).state;
  saved.free = 0;
  saved.ads = ['ad1', 'ad2'];
  saved.recoveryDay = 9;
  const visits = VipVisits.restore(saved, Date.now());
  const economy = new EconomySystem();
  economy.day = 50;
  assert.equal(visits.state.day, 99);
  assert.equal(visits.state.recoveryDay, 101);
  assert.equal(visits.due(180, economy, true), undefined);
  assert.equal(visits.state.ads.length, 2);
  t.mock.method(Date, 'now', () => 100 * DAY_MS);
  const next = VipVisits.restore(visits.state);
  assert.equal(next.state.ads.length, 0);
  assert.ok(next.state.free > 0);
  assert.equal(next.state.recoveryDay, 101);
});
test('VIP offline free schedule, rollover, cooldown and clock rollback', () => {
  const v = new VipVisits(1), e = new EconomySystem();
  assert.equal(v.due(1, e, true), undefined);
  assert.equal(v.due(VIP_RULES.firstDelay, e, true), 'free');
  const n = v.state.free;
  assert.ok(v.start('free', 'a', v.estimate(e, 25), ok));
  assert.equal(v.state.free, n - 1);
  assert.equal(v.due(500, e, false), undefined);
  v.roll(5);
  assert.ok(v.state.free >= 1 && v.state.free <= 2);
  v.roll(1);
  assert.equal(v.state.day, 5);
  const rescue = new VipVisits(1);
  e.cash = -200;
  assert.equal(rescue.due(0, e, false), 'recovery');
  const reward = rescue.estimate(e, 25, true);
  assert.ok(reward.cash > 200);
  assert.ok(rescue.start('recovery', 'r', reward, ok));
  rescue.state.active!.phase = 'payment';
  assert.ok(rescue.pay(e, ok));
  assert.equal(new VipVisits(1, rescue.state).due(0, e, false), undefined);
});

test('VIP two ad visits, active limit, duplicate IDs, failed save and reload at payment', () => {
  let v = new VipVisits(1);
  const e = new EconomySystem(), reward = v.estimate(e, 25);
  assert.equal(v.start('ad', 'a', reward, () => false), false);
  assert.equal(v.state.ads.length, 0);
  const initial = e.cash, rep = e.reputation;
  for (let i = 0; i < 2; i++) {
    const id = 'ad-' + i;
    assert.ok(v.start('ad', id, reward, ok));
    assert.equal(v.start('ad', 'duplicate', reward, ok), false);
    for (const phase of ['arrival','tour','payment'] as const) {
      v.state.active!.phase = phase;
      assert.ok(validVip(v.state));
      v = new VipVisits(1, JSON.parse(JSON.stringify(v.state)));
      assert.equal(v.state.active?.phase, phase);
    }
    assert.equal(v.pay(e, () => false), false);
    assert.equal(e.reputation, rep + i * reward.stars);
    assert.ok(v.pay(e, ok));
    assert.ok(validVip(v.state));
    v = new VipVisits(1, v.state);
    assert.equal(v.pay(e, ok), false);
    assert.equal(v.start('ad', id, reward, ok), false);
  }
  assert.equal(v.start('ad', 'three', reward, ok), false);
  assert.equal(e.cash, initial);
  assert.equal(e.collect('vip-front', () => false), 0);
  assert.equal(e.collect('vip-front', ok), reward.cash * 2);
  assert.equal(e.collect('vip-front', ok), 0);
  assert.equal(e.cash, initial + 2 * reward.cash);
  v.roll(2);
  assert.equal(v.state.ads.length, 0);
});

for (const scenario of ['no stations', 'all equipment', 'full reception', 'resumed tour']) test('VIP checks in and returns to the car: ' + scenario, async t => {
  const working = scenario === 'all equipment' || scenario === 'resumed tour';
  t.mock.method(Customer.prototype, 'build', async function(this: Customer, p: Vector3) { this.group.position.copy(p); });
  const e = new EconomySystem(), scene = new Scene(), grid = new GridSystem();
  const layout = new PlacementSystem(scene, grid, e);
  grid.setZoneUnlocked(-6, 12, -4, 7);
  layout.collisionSystem.setRoomBounds(-5.8, 12.8, -3.8, 7.8);
  layout.collisionSystem.fixedObstacles = new ZonedLobby(true,true).obstacles;
  const desk = new ReceptionDesk('desk', -3, 5, 1);
  desk.group.position.set(-1.5, 0, 6.5);
  desk.group.rotation.y = Math.PI / 2;
  layout.receptionDesks.set(desk.id, desk);
  if (working) {
    grid.setZoneUnlocked(-6, 12, -12, 7);
    layout.collisionSystem.setRoomBounds(-5.8, 12.8, -11.8, 7.8);
    const pc = new GamingStation('pc', 2, -2, 0);
    pc.group.position.set(3, 0, -1.5);
    pc.updateLayout();
    layout.stations.set(pc.id, pc);
    for (const [index, kind] of (['console', 'stream'] as const).entries()) {
      const station = new GamingStation(kind, 5 + index * 3, -2);
      station.premium = { kind, levels: Array(kind === 'console' ? 5 : 10).fill(1) };
      station.group.position.set(6 + index * 3, 0, -1.5);
      station.updateLayout();
      layout.stations.set(kind, station);
    }
    for (const [index, kind] of (['sofa', 'arcade', 'vr', 'drink', 'food'] as const).entries()) {
      const vending = kind === 'drink' || kind === 'food';
      const machine = new FacilityEntity(kind, vending ? 'vending' : kind, 0, 0, 0, 1, kind === 'food' ? 'food' : 'drink');
      machine.group.position.set(1 + index * 2.6, 0, -8);
      layout.facilities.set(kind, machine);
    }
  }
  const guests = new CustomerSystem(scene, layout, e);
  guests.getSpawnInterval = () => Infinity;
  const v = new VipVisits(1);
  v.start('free', 'fixture', v.estimate(e, 25), ok);
  if (scenario === 'full reception') {
    const queue = Array.from({ length: 3 }, (_, i) => {
      const guest = new Customer('queue-' + i);
      guest.targetDesk = desk;
      guest.state = 'WAITING_CHECKIN';
      return guest;
    });
    (guests as any).deskQueues.set(desk.id, queue);
  }
  if (scenario === 'resumed tour') {
    const active = v.state.active!;
    active.phase = 'tour';
    active.used = ['pc', 'console', 'stream'];
  }
  let finished = false;
  await guests.welcomeVip(v.state.active!, () => { finished = true; });
  for (let i = 0; i < 4200 && !finished; i++) guests.update(.05);
  assert.ok(finished, guests.vipStatus);
  if (scenario === 'resumed tour') assert.equal(layout.stations.get('pc')!.sessionsSinceService, 0);
  if (scenario === 'full reception') assert.equal((guests as any).deskQueues.get(desk.id).length, 3);
  assert.equal(v.state.active?.phase, 'payment');
  assert.equal(v.state.active?.counter, 'desk');
  assert.deepEqual(v.state.active?.used, working ? ['pc', 'console', 'stream', 'sofa', 'arcade', 'vr', 'drink', 'food'] : []);
});

test('only a verified ad reward can invite a VIP, even with late or repeated callbacks', async () => {
  let count = 0;
  const invite = () => { count++; return true; };
  let late: (id: string) => void = () => {};
  assert.equal(await requestVipReward({ available: ok, show: async (_, grant) => {
    late = grant;
    grant('wrong');
  } }, 'valid', invite), 'cancelled');
  late('valid');
  assert.equal(await requestVipReward({ available: ok, show: async () => { throw Error('offline'); } }, 'fail', invite), 'failed');
  assert.equal(count, 0);
  assert.equal(await requestVipReward({ available: ok, show: async (id, grant) => {
    grant(id);
    grant(id);
  } }, 'earned', invite), 'confirmed');
  assert.equal(count, 1);
});
