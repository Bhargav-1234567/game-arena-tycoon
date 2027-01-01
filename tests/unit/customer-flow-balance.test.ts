import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { customerLimit, occupancyRate, sessionPrice } from '../../src/data/CustomerFlowBalance.ts';
import { WAITING_SOFA } from '../../src/data/world-layout.ts';
import { recreationSlots } from '../../src/data/Recreation.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { ReceptionDesk } from '../../src/entities/ReceptionDesk.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { CustomerSystem } from '../../src/systems/CustomerSystem.ts';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { GuestDemand } from '../../src/systems/GuestDemand.ts';
import { NeighborhoodSystem } from '../../src/systems/NeighborhoodSystem.ts';
import { campaign } from '../../src/data/OfficeBusiness.ts';

function lounge(places: number) {
  const scene = new Scene(), economy = new EconomySystem();
  const placement = new PlacementSystem(scene, new GridSystem(), economy);
  const system = new CustomerSystem(scene, placement, economy);
  system.demand = new GuestDemand();
  for (let i = 0; i < places; i++) {
    const pc = new GamingStation('pc-' + i, i, 0);
    placement.stations.set(pc.id, pc);
  }
  system.refreshDemandCapacity();
  return { system, placement, economy };
}

test('equipment and strongest campaign set a bounded, monotonic ceiling', () => {
  const caps = (places: number) => [0, 1, 2, 3, 4].map(tier => customerLimit(places, tier));
  assert.deepEqual(caps(0), [0, 0, 0, 0, 0]);
  assert.deepEqual(caps(2), [4, 5, 5, 6, 7]);
  assert.deepEqual(caps(20), [26, 30, 34, 38, 42]);
  assert.deepEqual(caps(80), [60, 70, 80, 95, 110]);
  assert.deepEqual(caps(150), caps(80));
  assert.equal(customerLimit(25, 4), 50);
  for (let n = 1; n <= 110; n++) {
    const row = caps(n), previous = caps(n - 1);
    assert.ok(row.every((cap, i) => cap >= previous[i] && (!i || cap >= row[i - 1])));
  }
  const district = new NeighborhoodSystem();
  assert.equal(district.campaignTier, 0);
  const levels = Array(7).fill(1);
  district.office.campaigns.push(campaign(3, levels), campaign(0, levels));
  assert.equal(district.campaignTier, 4);
  district.office.campaigns.shift();
  assert.equal(district.campaignTier, 1);
});

test('arrival slowdown applies at each threshold including after a capacity reduction', () => {
  assert.deepEqual([0, 59, 60, 80, 90, 99, 100, 110].map(n => occupancyRate(n, 100)),
    [1, 1, .75, .5, .2, .2, 0, 0]);
  assert.equal(occupancyRate(0, 0), 0);
});

test('only operational gaming places count, including two players per pool table', () => {
  const { system, placement } = lounge(2);
  const pool = [...recreationSlots.values()].find(s => s.kind === 'pool')!;
  for (const f of [new FacilityEntity('wait', 'sofa', WAITING_SOFA.gridX, WAITING_SOFA.gridZ),
    new FacilityEntity('snacks', 'vending', 0, 1), new FacilityEntity(pool.id, 'arcade', pool.x, pool.z),
    new FacilityEntity('rest', 'sofa', -4, -5)]) placement.facilities.set(f.id, f);
  system.refreshDemandCapacity();
  assert.equal(system.customerLimit, 8);
  placement.stations.get('pc-0')!.powerAvailable = false;
  placement.stations.get('pc-1')!.isUpgrading = true;
  placement.facilities.get('rest')!.serviceOwner = 'cleaner';
  system.refreshDemandCapacity();
  assert.equal(system.customerLimit, 4);
  placement.facilities.get(pool.id)!.playsSinceService = 3;
  system.refreshDemandCapacity();
  assert.equal(system.customerLimit, 0);
});

test('full reception slows arrivals and repeated play rotates between identical machines', () => {
  const { system, placement } = lounge(2);
  const desk = new ReceptionDesk('front', 0, 1);
  placement.receptionDesks.set(desk.id, desk);
  const internal = system as any;
  internal.deskQueues.set(desk.id, [new Customer('a'), new Customer('b'), new Customer('c')]);
  system.refreshDemandCapacity();
  assert.equal(system.arrivalRate, .75);
  internal.deskQueues.clear();
  system.refreshDemandCapacity();
  assert.equal(system.arrivalRate, 1);
  const visits: string[] = [];
  for (const id of ['first', 'second']) placement.facilities.set(id, new FacilityEntity(id, 'arcade', 1, 1));
  const guest = { visitFacility: (machine: FacilityEntity) => !!visits.push(machine.id) };
  for (let i = 0; i < 3; i++) internal.matchActivity(guest, 'arcade', 100);
  assert.deepEqual(visits, ['first', 'second', 'first']);
});

test('seeded 103 guests leave seven reserved bus places, expiry pauses without losses or eviction', async t => {
  const { system, economy } = lounge(80);
  system.campaignTier = () => 4;
  system.refreshDemandCapacity();
  system.demand!.tick(100, 1);
  const guests = (system as any).customers as Map<string, Customer>;
  for (let i = 0; i < 103; i++) {
    const id = i ? 'cust_' + i : 'royal_seed';
    guests.set(id, new Customer(id));
  }
  const reputation = economy.reputation;
  let builds = 0;
  t.mock.method(Customer.prototype, 'build', async function (this: Customer, position: Vector3) {
    builds++;
    this.group.position.copy(position);
  });
  assert.equal(system.reserveBusDemand(20), 7);
  assert.equal(system.arrivalRate, 0);
  await system.spawnInitialCustomer();
  assert.equal(builds, 0);
  for (let i = 0; i < 7; i++) await system.spawnBusPassenger(i);
  assert.equal(system.getActiveCustomerCount(), 110);
  assert.equal(system.reserveBusDemand(20), 0);
  system.campaignTier = () => 0;
  system.refreshDemandCapacity();
  assert.equal(system.customerLimit, 60);
  await system.spawnInitialCustomer();
  assert.equal(system.getActiveCustomerCount(), 110);
  assert.equal(system.operations.shift.lost, 0);
  assert.equal(economy.reputation, reputation);
  assert.equal(system.recentVisits.length, 0);
});

test('campaign expiry and cancellation release unused reservations', () => {
  const { system } = lounge(2);
  system.campaignTier = () => 4;
  system.refreshDemandCapacity();
  assert.equal(system.reserveBusDemand(6), 6);
  system.campaignTier = () => 0;
  system.refreshDemandCapacity();
  assert.equal(system.arrivalRate, 0);
  system.cancelBusReservations();
  assert.equal(system.arrivalRate, 1);
});

test('gaming session increases apply once, leaving vending and rest unchanged', () => {
  const expected = { pc: 130, console: 135, stream: 140, vr: 140, arcade: 130, racing: 135,
    pool: 125, hockey: 125, hoops: 125, dance: 130, claw: 125, boxing: 130, vending: 100, sofa: 100 };
  for (const kind of Object.keys(expected) as (keyof typeof expected)[]) {
    assert.equal(sessionPrice(100, kind), expected[kind]);
  }
  const pc = new GamingStation('basic', 0, 0);
  assert.equal(pc.getHourlyRevenue(), 36);
  const arcade = new FacilityEntity('retro', 'arcade', 0, 0);
  assert.equal(arcade.payment, 26);
  assert.equal(arcade.rewards().payment, arcade.payment);
});
