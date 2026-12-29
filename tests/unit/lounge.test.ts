import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3, Group } from 'three';
import { GridSystem } from '../../src/systems/GridSystem.ts';
import { PlacementSystem } from '../../src/systems/PlacementSystem.ts';
import { EconomySystem } from '../../src/systems/EconomySystem.ts';
import { SECONDS_PER_GAME_HOUR } from '../../src/data/simulation.ts';
import { StaffSystem } from '../../src/systems/StaffSystem.ts';
import { Workforce } from '../../src/systems/Workforce.ts';
import { CustomerSystem } from '../../src/systems/CustomerSystem.ts';
import { GuestDemand } from '../../src/systems/GuestDemand.ts';
import { GamingStation } from '../../src/entities/GamingStation.ts';
import { Customer } from '../../src/entities/Customer.ts';
import { ReceptionDesk, RECEPTION_TIERS } from '../../src/entities/ReceptionDesk.ts';
import { FacilityEntity, SOFA_TIERS, VENDING_TIERS } from '../../src/entities/FacilityEntity.ts';
import { geometryFor } from '../../src/systems/LayoutGeometry.ts';
import { BUILDABLE_ITEMS } from '../../src/data/assets.ts';
import { BUS_PASSENGERS, EMPLOYEE_ROOM_WIDTH, NAVIGATION, RECEPTION_WALL_Z, WAITING_SOFA, ZONED_STARTER_RECEPTION, ROOM_FOOTPRINTS, ZONED_ROOM_FOOTPRINTS } from '../../src/data/world-layout.ts';
import { MAX_HIRED_WORKERS } from '../../src/data/employees.ts';
import { PhysicalCash } from '../../src/systems/PhysicalCash.ts';
import { serviceWing } from '../../src/data/world-layout.ts';
import { walkwayLayout } from '../../src/systems/LoungeWalkways.ts';
import { annexRooms, UtilitySuite } from '../../src/systems/UtilitySuite.ts';
import { UtilityAnnex } from '../../src/systems/UtilityAnnex.ts';
import { VISIBLE_RESOURCES } from '../../src/ui/ResourceMeters.ts';
import { unrestrictedService } from '../../src/systems/GameZoneNetwork.ts';
import { ManagerOffice } from '../../src/systems/ManagerOffice.ts';
import { playerSpeedMultiplier } from '../../src/data/PlayerPowerups.ts';
import { EmployeeRoom } from '../../src/systems/EmployeeRoom.ts';
import { ZonedLobby } from '../../src/systems/ZonedLobby.ts';
import { NeighborhoodScene } from '../../src/systems/NeighborhoodScene.ts';
import { pcUpgrades } from '../../src/data/pc-upgrades.ts';
import { AssetManager } from '../../src/services/AssetManager.ts';
import { SoundManager } from '../../src/services/SoundManager.ts';
import { chairUpgrades } from '../../src/data/chair-upgrades.ts';

const item = (id: string) => BUILDABLE_ITEMS.find((entry) => entry.id === id)!;
function setup() {
  const scene = new Scene(), grid = new GridSystem(), economy = new EconomySystem();
  grid.setZoneUnlocked(-6, 5, -2, 7);
  const placement = new PlacementSystem(scene, grid, economy);
  return { scene, grid, economy, placement, collision: placement.collisionSystem };
}
function stationAt(placement: PlacementSystem, x = -4, z = 0, rotation = 0) {
  const station = new GamingStation(`pc_${placement.stations.size}`, x, z, rotation);
  station.group.position.set(x + (rotation % 2 ? .5 : 1), 0, z + (rotation % 2 ? 1 : .5));
  station.updateLayout(); placement.stations.set(station.id, station);
  (placement as any).reserve(item('station_bundle'), x, z, rotation, station.id);
  (placement as any).configureStation(station);
  placement.refreshLayout();
  return station;
}

test('PC purchases preserve starter positions and fill newly unlocked rows after expansion', async (t) => {
  const { placement, grid, collision, economy } = setup();
  const pc = item('station_bundle');
  economy.cash = 5000;
  grid.setZoneUnlocked(-6, 7, -4, 7, true);
  collision.setRoomBounds(-5.8, 7.8, -3.8, 7.8);
  collision.fixedObstacles = new ZonedLobby().obstacles;
  const starters = [stationAt(placement, 3, -1, 2), stationAt(placement, 5, -1, 2)];
  placement.relocateOriginalStarterPCs();
  assert.deepEqual(starters.map(station => station.gridX), [2, 4]);
  collision.fixedObstacles = new ZonedLobby(false, true).obstacles;
  assert.ok(placement.routeTo({ x: -3, z: -1.5 }).length, 'Chill remains accessible through the glass doorway');
  assert.ok(starters.every(station => placement.routeTo(station.getApproachWorldPosition()).length));

  t.mock.method(AssetManager.getInstance(), 'loadRequiredModel', async () => new Group());
  t.mock.method(SoundManager.getInstance(), 'playPlacement', () => {});
  await assert.rejects(placement.buyStation(pc, () => true), /No clear PC row slots/);
  grid.setZoneUnlocked(-6, 7, -6, 7, true);
  collision.setRoomBounds(-5.8, 7.8, -5.8, 7.8);
  await assert.rejects(placement.buyStation(pc, () => false), /Could not save/);
  assert.equal(economy.cash, 5000);
  assert.equal(placement.stations.size, 2);
  await placement.buyStation(pc, () => true);
  assert.deepEqual([...placement.stations.values()].map(({ gridX, gridZ, rotationIndex }) =>
    [gridX, gridZ, rotationIndex]), [[2, -2, 0], [4, -2, 0], [2, -5, 0]]);
  for (const station of placement.stations.values()) {
    assert.equal(station.group.rotation.y, 0);
    assert.ok(station.getApproachWorldPosition().z > station.group.position.z);
  }
  assert.ok(starters.every(station => placement.stations.get(station.id) === station));
  assert.equal(economy.cash, 5000 - pc.price);
});

test('L01/L02: a rotated PC reserves four furniture tiles and requires a clear approach', () => {
  const { placement, grid } = setup();
  stationAt(placement);
  assert.match(placement.validateGeometry(geometryFor(item('plant_indoor'), -3, 1, 0)), /reserved|chair/);
  assert.equal(grid.canOccupy(-3, 2), true);
  assert.match(placement.validateGeometry(geometryFor(item('plant_indoor'), -3, 2, 0)), /block access/);
  assert.match(placement.validateGeometry(geometryFor(item('station_bundle'), -1, -2, 2)), /inside|clear route|chair clear/);
  for (let rotation = 0; rotation < 4; rotation++) {
    const geometry = geometryFor(item('station_bundle'), 0, 0, rotation, 'pc', 4, 4);
    assert.equal((geometry.reserved.maxX - geometry.reserved.minX) * (geometry.reserved.maxZ - geometry.reserved.minZ), 4);
    for (const solid of geometry.solids) {
      assert.ok(solid.minX >= geometry.reserved.minX && solid.maxX <= geometry.reserved.maxX);
      assert.ok(solid.minZ >= geometry.reserved.minZ && solid.maxZ <= geometry.reserved.maxZ);
    }
  }
});

test('both saved and new starter sofas can upgrade through tier four', async () => {
  const { placement, grid, collision, economy } = setup();
  economy.cash = 10_000;
  const { minX, maxX, minZ, maxZ } = ZONED_ROOM_FOOTPRINTS[0];
  grid.setZoneUnlocked(minX, maxX - 1, minZ, maxZ - 1, true);
  collision.setRoomBounds(minX + .2, maxX - .2, minZ + .2, maxZ - .2);
  collision.fixedObstacles = new ZonedLobby().obstacles;
  const reception = new ReceptionDesk('check-in', -3, 4, 1);
  reception.group.position.set(-1.5, 0, 5.5);
  placement.receptionDesks.set(reception.id, reception);
  const manager = AssetManager.getInstance(), original = manager.loadModel;
  manager.loadModel = async () => new Group();
  try {
    for (const x of [5, 6]) {
      const sofa = new FacilityEntity('starter-sofa', 'sofa', x, 5, 3, x === 5 ? 2 : 1);
      sofa.group.position.set(x + .5, 0, 6);
      (placement as any).registerFacility(sofa, item('sofa_lvl1'));
      const nextTiers = SOFA_TIERS.slice(sofa.currentTier.level);
      const cash = economy.cash;
      for (const tier of nextTiers) {
        await sofa.upgrade(tier, () => economy.spend(tier.price));
      }
      assert.equal(sofa.currentTier.level, 4);
      assert.equal(economy.cash, cash - nextTiers.reduce((total, tier) => total + tier.price, 0));
      placement.facilities.delete(sofa.id);
    }
  } finally { manager.loadModel = original; }
});

test('waiting lounge keeps its doorway, cross-room aisle and sofa approach clear through every upgrade', async (t) => {
  t.mock.method(AssetManager.getInstance(), 'loadModel', async () => new Group());
  for (const bounds of [ZONED_ROOM_FOOTPRINTS[0], ZONED_ROOM_FOOTPRINTS.at(-1)!]) {
    const { placement, grid, collision } = setup();
    grid.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, bounds.maxZ - 1, true);
    collision.setRoomBounds(bounds.minX + .2, bounds.maxX - .2, bounds.minZ + .2, bounds.maxZ - .2);
    const lobby = new ZonedLobby(false, true, bounds);
    collision.fixedObstacles = lobby.obstacles;
    const { gridX, gridZ, rotationIndex } = WAITING_SOFA;
    const sofa = new FacilityEntity('waiting-sofa', 'sofa', gridX, gridZ, rotationIndex);
    const { center } = geometryFor(item('sofa_lvl1'), gridX, gridZ, rotationIndex);
    sofa.group.position.set(center.x, 0, center.z);
    (placement as any).registerFacility(sofa, item('sofa_lvl1'));
    (placement as any).reserve(item('sofa_lvl1'), gridX, gridZ, rotationIndex, sofa.id);
    for (const tier of SOFA_TIERS) {
      assert.equal(placement.validateGeometry(geometryFor(item('sofa_lvl1'), gridX, gridZ, rotationIndex,
        sofa.id, 1, 1, tier.level), true), '', `Tier ${tier.level} fits the fixtures`);
      if (tier.level > 1) await sofa.upgrade(tier);
      assert.deepEqual([sofa.gridX, sofa.gridZ, sofa.rotationIndex], [gridX, gridZ, rotationIndex]);
      assert.ok(placement.routeTo(sofa.getApproachPosition()).length, `Tier ${tier.level} seating is reachable`);
      const blocked = collision.createNavigationQuery(.32);
      assert.equal(blocked(new Vector3(2, 0, 6.4), new Vector3(7.2, 0, 6.4)), false,
        `Tier ${tier.level} leaves a direct clear aisle through the doorway`);
      assert.ok(placement.routeTo({ x: 7.2, z: 6.4 }).length);
    }
    lobby.dispose();
  }
});

test('existing waiting sofa moves away from the entrance without losing its identity or upgrade', () => {
  for (const [x, z, rotation] of [[3, 6, 2], [6, 5, 3], [5, 5, 3]]) {
    const { placement, grid, collision } = setup();
    grid.setZoneUnlocked(-6, 11, -4, 7, true);
    collision.setRoomBounds(-5.8, 11.8, -3.8, 7.8);
    const sofa = new FacilityEntity('owned-waiting-sofa', 'sofa', x, z, rotation, 4);
    (placement as any).registerFacility(sofa, item('sofa_lvl1'));
    (placement as any).reserve(item('sofa_lvl1'), x, z, rotation, sofa.id);
    placement.alignWaitingFurniture();
    assert.equal(placement.facilities.get(sofa.id), sofa);
    assert.equal(sofa.currentTier.level, 4);
    assert.deepEqual([sofa.gridX, sofa.gridZ, sofa.rotationIndex],
      [WAITING_SOFA.gridX, WAITING_SOFA.gridZ, WAITING_SOFA.rotationIndex]);
    assert.equal(grid.canOccupy(x, z), true, 'Old entrance-side reservation is released');
    assert.equal(grid.canOccupy(WAITING_SOFA.gridX, WAITING_SOFA.gridZ), false);
    const revision = placement.layoutRevision;
    placement.alignWaitingFurniture();
    assert.equal(placement.layoutRevision, revision, 'Rebuilding the room does not keep moving furniture');
  }
});

test('L03: the entrance and existing service routes stay connected', () => {
  const { placement } = setup();
  stationAt(placement);
  for (const x of [-1, 0]) assert.match(placement.validateGeometry(geometryFor(item('plant_indoor'), x, 7, 0)), /entrance/);
  // A sealed physical wall is rejected even when its catalog reservation does not cover a PC.
  const candidate = geometryFor(item('plant_indoor'), 0, 4, 0);
  candidate.reserved = { minX: -6, maxX: 6, minZ: 4, maxZ: 5 };
  candidate.solids = [{ ...candidate.reserved, id: 'barrier', type: 'wall' }];
  assert.match(placement.validateGeometry(candidate), /block access/);
});

test('L05/L06: impossible paths and blocked endpoints return no route', () => {
  const { grid } = setup();
  grid.setOccupied(-6, 3, 12, 1, true, 'wall');
  assert.deepEqual(grid.findPath(new Vector3(0, 0, 0), new Vector3(0, 0, 5)), []);
  assert.deepEqual(grid.findPath(new Vector3(0, 0, 0), new Vector3(0, 0, 3.5)), []);
});

test('L07/L08: all returned path segments have radius clearance; desk stays solid for its owner', () => {
  const { placement, grid, collision } = setup();
  const station = stationAt(placement, 0, 0);
  const start = new Vector3(-1.5, 0, 1.5), end = new Vector3(3.5, 0, 1.5);
  const blocked = collision.createNavigationQuery(.32);
  const path = grid.findPath(start, end, blocked);
  assert.ok(path.length);
  let previous = start;
  for (const waypoint of path) { assert.equal(blocked(previous, waypoint), false); previous = waypoint; }
  assert.equal(collision.isPointBlocked(1, .5, .28, station.id), true);
  assert.ok(collision.getObstacles(station.id).some((obstacle) => obstacle.type === 'desk'));
  assert.equal(collision.getObstacles(station.id).some((obstacle) => obstacle.type === 'chair'), false);
});

test('L04: an impossible arrival releases the PC without paying for an unplayed session', () => {
  const { placement, grid, collision } = setup();
  const station = stationAt(placement);
  const customer = new Customer('blocked'); customer.gridSystem = grid; customer.collisionSystem = collision;
  customer.group.position.set(0, 0, 6);
  customer.assignedStation = station; station.currentGamerId = customer.id; station.isOccupied = true;
  let paid = 0; customer.onPayment = () => paid++;
  customer.moveTo(new Vector3(-3, 0, .5), 'WALKING_TO_STATION');
  for (let tick = 0; tick < 80; tick++) customer.update(.1);
  assert.equal(station.isOccupied, false); assert.equal(station.currentGamerId, undefined);
  assert.equal(customer.assignedStation, undefined); assert.notEqual(customer.state, 'WALKING_TO_STATION'); assert.equal(paid, 0);
});

test('L09/L10: assigned PCs cannot move; hidden moving PCs neither collide nor accept assignments', async () => {
  const { placement, collision } = setup(); const station = stationAt(placement);
  station.isOccupied = true; station.currentGamerId = 'walking_customer';
  await placement.startMoveStation(station);
  assert.equal(placement.isMovingItem, false); assert.equal(station.group.visible, true);
  station.isOccupied = false; station.currentGamerId = undefined; station.group.visible = false;
  assert.equal(placement.getAvailableStation(), null);
  assert.equal(collision.getObstacles().some((obstacle) => obstacle.id.startsWith(station.id)), false);
});

test('L11: reception validates staff space and releasing overlapping legacy owners preserves other furniture', () => {
  const { placement, grid } = setup();
  grid.setOccupied(0, -1, 1, 1, true, 'plant');
  assert.match(placement.validateGeometry(geometryFor(item('reception_counter'), -2, 0, 0)), /reserved/);
  grid.setOccupied(-2, -1, 4, 4, true, 'legacy_counter');
  grid.releaseOwner('legacy_counter');
  assert.equal(grid.getCell(0, -1)?.occupied, true); assert.equal(grid.getCell(0, -1)?.occupantId, 'plant');
  assert.equal(grid.canOccupy(0, -1), false);
});

test('L12: all reception queue points must be inside and reachable', () => {
  const { placement } = setup();
  assert.match(placement.validateGeometry(geometryFor(item('reception_counter'), -6, -2, 2)), /route|inside/);
  assert.equal(placement.validateGeometry(geometryFor(item('reception_counter'), -2, 2, 0)), '');
});

test('L13: waiting queues retarget on layout changes and the playable receptionist stays in place', () => {
  const { scene, placement, economy } = setup(); const system = new CustomerSystem(scene, placement, economy);
  const desk = new ReceptionDesk('desk', -2, 2); desk.group.position.set(0, 0, 3.5); placement.receptionDesks.set(desk.id, desk);
  const customer = new Customer('queue'); customer.state = 'WAITING_CHECKIN'; customer.targetDesk = desk;
  customer.group.position.copy(desk.getCustomerQueuePosition());
  (system as any).deskQueues.set(desk.id, [customer]); (system as any).customers.set(customer.id, customer);
  system.player.enabled = true; system.player.group.position.copy(desk.getStaffPosition());
  desk.gridX = 0; desk.group.position.x = 2; placement.layoutRevision++;
  system.update(.01);
  assert.equal((customer as any).targetPosition.x, 2);
  assert.equal(system.player.group.position.x, 0); assert.equal(system.activeDesk, undefined);
});

test('L14: rotated walls use matching visual and collision orientation', () => {
  const wall = BUILDABLE_ITEMS.find((entry) => entry.id.startsWith('wall_') && entry.height > 1)!;
  const first = geometryFor(wall, -4, -1, 0).solids[0], rotated = geometryFor(wall, -4, -1, 1).solids[0];
  assert.ok(first.maxZ - first.minZ > first.maxX - first.minX);
  assert.ok(rotated.maxX - rotated.minX > rotated.maxZ - rotated.minZ);
});

test('L15: every visible expansion cell is usable, including all 528 final cells', () => {
  const { grid } = setup();
  for (const bounds of ROOM_FOOTPRINTS) {
    grid.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, bounds.maxZ - 1);
    let count = 0;
    for (let x = bounds.minX; x < bounds.maxX; x++) for (let z = bounds.minZ; z < bounds.maxZ; z++) {
      assert.equal(grid.getCell(x, z)?.isUnlocked, true); count++;
    }
    assert.equal(count, (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ));
  }
  assert.ok(grid.findPath(new Vector3(0, 0, 7), new Vector3(13.5, 0, -13.5)).length);
});

test('L16: delayed component upgrade commits once, with no charge or tier change while loading', async () => {
  const station = new GamingStation('upgrade', 0, 0), manager = AssetManager.getInstance();
  const original = manager.loadModel;
  let resolve!: (model: Group) => void;
  manager.loadModel = () => new Promise<Group>((done) => { resolve = done; });
  let charges = 0;
  try {
    const first = station.upgradePC(pcUpgrades[1], () => { charges++; return true; });
    await assert.rejects(station.upgradePC(pcUpgrades[1], () => { charges++; return true; }));
    assert.equal(charges, 0); assert.equal(station.currentPC.level, 1);
    resolve(new Group()); await first;
    assert.equal(charges, 1); assert.equal(station.currentPC.level, 2); assert.equal(station.isUpgrading, false);
  } finally { manager.loadModel = original; }
});

test('failed station, reception and facility upgrades keep cash and current tiers', async () => {
  const manager = AssetManager.getInstance(), original = manager.loadModel;
  manager.loadModel = async () => { throw new Error('Network unavailable'); };
  let charges = 0; const commit = () => { charges++; return true; };
  const station = new GamingStation('pc', 0, 0), desk = new ReceptionDesk('desk', 0, 0), facility = new FacilityEntity('vendor', 'vending', 0, 0);
  try {
    await assert.rejects(station.upgradePC(pcUpgrades[1], commit));
    await assert.rejects(desk.upgrade(RECEPTION_TIERS[1], () => false), /Not enough cash/);
    await assert.rejects(facility.upgrade(VENDING_TIERS[1], commit));
    assert.equal(charges, 0); assert.equal(station.currentPC.level, 1); assert.equal(desk.currentTier.level, 1); assert.equal(facility.currentTier.level, 1);
  } finally { manager.loadModel = original; }
});

test('L17/L18: technicians and cashier/counter upgrades apply the advertised benefits', () => {
  const { scene, placement, economy } = setup(); const staff = new StaffSystem(economy), station = stationAt(placement);
  placement.getTechnicianMultiplier = () => staff.getTechnicianMultiplier();
  const base = station.getSatisfactionScore(); staff.hire('technician'); assert.equal(station.getSatisfactionScore(), Math.round(base * 1.25));
  staff.fire('technician'); assert.equal(station.getSatisfactionScore(), base);
  const system = new CustomerSystem(scene, placement, economy), desk = new ReceptionDesk('service', -2, 2);
  system.getCashierMultiplier = () => staff.getCashierMultiplier();
  assert.equal(system.getCheckInSeconds(desk), 2);
  staff.hire('receptionist'); assert.equal(system.getCheckInSeconds(desk), 2 / 1.35);
  desk.currentTier = RECEPTION_TIERS[1]; assert.equal(system.getCheckInSeconds(desk), 2 / (1.35 * 1.25));
});

test('L19: session billing uses service time and pays exactly once', () => {
  const station = new GamingStation('billing', 0, 0), customer = new Customer('paid');
  customer.assignedStation = station; station.isOccupied = true; station.currentGamerId = customer.id; customer.state = 'GAMING';
  const payments: number[] = []; customer.onPayment = (amount) => payments.push(amount);
  customer.finishSession(); customer.finishSession();
  assert.deepEqual(payments, [Math.round(station.getHourlyRevenue() * 20 / SECONDS_PER_GAME_HOUR)]);
  assert.equal(customer.state, 'UNSEATING'); assert.equal(station.isOccupied, true);
  customer.update(.7); assert.equal(station.isOccupied, true);
  customer.update(1.3); assert.equal(station.isOccupied, false);
});

test('building unrelated furniture does not restart a waiting customer\'s service timer', () => {
  const { scene, placement, economy, grid } = setup(); const station = stationAt(placement);
  const desk = new ReceptionDesk('busy_counter', -2, 2); desk.group.position.set(0, 0, 3.5); placement.receptionDesks.set(desk.id, desk);
  const system = new CustomerSystem(scene, placement, economy), customer = new Customer('waiting_while_building');
  customer.gridSystem = grid; customer.collisionSystem = placement.collisionSystem;
  customer.state = 'WAITING_CHECKIN'; customer.group.position.copy(desk.getCustomerQueuePosition()); customer.targetDesk = desk;
  (system as any).customers.set(customer.id, customer); (system as any).deskQueues.set(desk.id, [customer]);
  system.player.enabled = true;
  system.player.group.position.copy(desk.getStaffPosition());
  station.powerAvailable = false;
  for (let tick = 0; tick < 22; tick++) { placement.layoutRevision++; system.update(.1); }
  assert.equal(customer.state, 'WAITING_PC');
  system.player.onDuty = false;
  station.powerAvailable = true;
  system.update(.1);
  assert.equal(customer.assignedStation, station); assert.equal(customer.state, 'WALKING_TO_STATION');
});

test('occupied chair and desk can upgrade without clearing the assignment', async () => {
  const { placement } = setup(), station = stationAt(placement), manager = AssetManager.getInstance();
  const original = manager.loadModel; let loads = 0, charges = 0;
  manager.loadModel = async () => { loads++; return new Group(); };
  station.isOccupied = true;
  placement.getCustomerBodies = () => [{
    ...station.getSeatingWorldPosition(), stationId: station.id, followsFurniture: true,
  }];
  try {
    const { chairUpgrades } = await import('../../src/data/chair-upgrades.ts');
    const { deskUpgrades } = await import('../../src/data/desk-upgrades.ts');
    await station.upgradeChair(chairUpgrades[1], () => { charges++; return true; });
    await station.upgradeDesk(deskUpgrades[1], () => { charges++; return true; });
    assert.ok(loads >= 2); assert.equal(charges, 2); assert.equal(station.currentChair.level, 2); assert.equal(station.currentDesk.level, 2);
    assert.equal(station.isOccupied, true);
  } finally { manager.loadModel = original; }
});

test('failed placement model preparation retains cash and creates no partial entity', async () => {
  const { placement, economy } = setup(), manager = AssetManager.getInstance(), original = manager.loadModel;
  manager.loadModel = async () => { const fallback = new Group(); fallback.userData.assetFallback = true; return fallback; };
  try {
    await placement.setBuildItem(item('station_bundle'));
    placement.updateHover(new Vector3(-3.8, 0, .2)); const cash = economy.cash;
    assert.equal(await placement.tryPlace(), false);
    assert.equal(economy.cash, cash); assert.equal(placement.stations.size, 0); assert.equal(placement.busy, false);
    assert.match(placement.validationMessage, /cash has been kept/);
  } finally { manager.loadModel = original; }
});

test('chair entry and exit choose a clear side and keep the customer inside perimeter walls in every rotation', () => {
  for (const [x, z, rotation] of [[-6, 0, 0], [-6, -2, 1], [3, 5, 2], [5, 1, 3]]) {
    const { placement, grid, collision } = setup(), station = stationAt(placement, x, z, rotation);
    station.currentChair = chairUpgrades[3]; station.updateLayout(); placement.refreshLayout();
    const customer = new Customer(`edge_${rotation}`); customer.gridSystem = grid; customer.collisionSystem = collision;
    customer.assignedStation = station; station.isOccupied = true; station.currentGamerId = customer.id;
    customer.group.position.copy(station.getApproachWorldPosition());
    customer.moveTo(station.getApproachWorldPosition(), 'WALKING_TO_STATION'); customer.update(1 / 60);
    for (let frame = 0; frame < 150 && customer.state !== 'GAMING'; frame++) {
      customer.update(1 / 60);
      assert.equal(collision.isOutsideWorld(customer.group.position.x, customer.group.position.z, .28), false, `entry rotation ${rotation}`);
    }
    assert.equal(customer.state, 'GAMING'); assert.ok(customer.group.position.distanceTo(station.getSeatingWorldPosition()) < .001);
    customer.finishSession();
    for (let frame = 0; frame < 150 && customer.state === 'UNSEATING'; frame++) {
      customer.update(1 / 60);
      assert.equal(collision.isOutsideWorld(customer.group.position.x, customer.group.position.z, .28), false, `exit rotation ${rotation}`);
    }
    assert.equal(customer.state, 'LEAVING'); assert.equal(station.isOccupied, false);
  }
});

test('all 14 sofa, vending and arcade tiers have reachable rotated anchors and pay once after completed use', () => {
  for (const type of ['sofa', 'vending', 'arcade'] as const) for (let level = 1; level <= (type === 'sofa' ? 4 : 5); level++) {
    for (let rotation = 0; rotation < 4; rotation++) {
      const { placement, grid, collision } = setup();
      const facility = new FacilityEntity('fixture', type, 0, 2, rotation, level);
      const geometry = geometryFor(item(type + '_lvl1'), 0, 2, rotation, facility.id, undefined, undefined, level);
      facility.group.position.set(geometry.center.x, 0, geometry.center.z);
      placement.facilities.set(facility.id, facility);
      const approach = facility.getApproachPosition();
      assert.ok(Math.hypot(approach.x - geometry.access[0].x, approach.z - geometry.access[0].z) < 1e-8);
      assert.ok(placement.routeTo(approach).length, `${type} level ${level}, rotation ${rotation}`);
      const customer = new Customer('visitor');
      customer.gridSystem = grid; customer.collisionSystem = collision;
      customer.group.position.set(-2, 0, 5);
      const payments: number[] = [];
      customer.onFacilityPayment = (amount) => payments.push(amount);
      assert.ok(customer.visitFacility(facility));
      assert.equal(new Customer('other').visitFacility(facility), false);
      assert.equal(facility.completeUse(customer.id), 0);
      let interacted = false;
      for (let tick = 0; tick < 650 && customer.facility; tick++) {
        customer.update(.05);
        if (facility.inUse) {
          interacted = true;
          assert.ok(customer.group.position.distanceTo(facility.getUsePosition()) < .002);
          assert.deepEqual(payments, []);
        }
      }
      assert.ok(interacted);
      assert.equal(customer.state, 'LEAVING');
      assert.equal(facility.reservedBy, undefined);
      assert.equal(facility.completeUse(customer.id), 0);
      assert.deepEqual(payments, type === 'sofa' ? [] : [facility.payment]);
      assert.ok(customer.group.position.distanceTo(approach) < .002);
    }
  }
});

test('a racing arcade upgrades and accepts visitors when only the opposite side is clear', async () => {
  const manager = AssetManager.getInstance(), original = manager.loadModel;
  manager.loadModel = async () => new Group();
  try {
    for (let rotation = 0; rotation < 4; rotation++) {
      const { placement, collision, grid, economy } = setup();
  economy.cash = 10_000;
      const arcade = new FacilityEntity('racing', 'arcade', 0, 2, rotation, 3);
      const [tier] = arcade.getTiers().slice(3);
      const catalogItem = item('arcade_lvl1');
      const geometry = geometryFor(catalogItem, 0, 2, rotation, arcade.id, 1, 1, tier.level);
      arcade.group.position.set(geometry.center.x, 0, geometry.center.z);
      (placement as any).registerFacility(arcade, catalogItem);
      const block = ({ x, z }: { x: number; z: number }, id: string) => ({
        id, type: 'wall' as const, minX: x - .03, maxX: x + .03, minZ: z - .03, maxZ: z + .03
      });
      const [left, right] = geometry.access;
      collision.fixedObstacles.push(block(left, 'left-wall'));
      await arcade.upgrade(tier, () => economy.spend(tier.price));
      const approach = arcade.getApproachPosition();
      assert.ok(approach.distanceTo(new Vector3(right.x, 0, right.z)) < .001);
      const visitor = new Customer('arcade-visitor');
      visitor.collisionSystem = collision;
      visitor.gridSystem = grid;
      visitor.group.position.set(0, 0, 7);
      assert.ok(visitor.visitFacility(arcade));
      collision.fixedObstacles.push(block(right, 'right-wall'));
      assert.match(placement.validateGeometry(geometry), /Leave a clear route/);
    }
  } finally { manager.loadModel = original; }
});

test('an arcade that outgrows its spot is repositioned only after payment succeeds', async () => {
  const { placement, grid, economy } = setup();
  economy.cash = 10_000;
  const arcadeItem = item('arcade_lvl1');
  const machine = new FacilityEntity('tight-arcade', 'arcade', -6, 1, 1, 3);
  machine.group.position.set(-5.5, 0, 1.5);
  (placement as any).registerFacility(machine, arcadeItem);
  grid.setOccupied(-6, 1, 1, 1, true, machine.id);
  assert.equal(machine.reserve('arcade-guest'), true);
  machine.inUse = true;
  placement.getCustomerBodies = () => [{
    ...machine.getUsePosition(), stationId: machine.id, followsFurniture: true,
  }];
  const tier = machine.getTiers()[3], startingCash = economy.cash;
  assert.match(placement.validateGeometry(geometryFor(arcadeItem, -6, 1, 1, machine.id, 1, 1, 4)), /inside the room/);
  await assert.rejects(() => machine.upgrade(tier, () => false), /Not enough cash/);
  assert.deepEqual([machine.gridX, machine.gridZ, machine.rotationIndex, machine.currentTier.level], [-6, 1, 1, 3]);
  await machine.upgrade(tier, () => economy.spend(tier.price));
  assert.notDeepEqual([machine.gridX, machine.gridZ, machine.rotationIndex], [-6, 1, 1]);
  assert.equal(machine.currentTier.level, 4);
  assert.equal(machine.reservedBy, 'arcade-guest');
  assert.equal(machine.inUse, true);
  assert.equal(economy.cash, startingCash - tier.price);
  const destination = geometryFor(arcadeItem, machine.gridX, machine.gridZ, machine.rotationIndex, machine.id, 1, 1, 4);
  assert.equal(placement.validateGeometry(destination), '');
  assert.ok(placement.routeTo(machine.getApproachPosition()).length);
});

test('new reception guests choose the shortest reachable queue, with distance breaking ties', () => {
  const { placement, scene, economy } = setup();
  stationAt(placement);
  const system = new CustomerSystem(scene, placement, economy);
  const nearer = new ReceptionDesk('nearer', -2, 2);
  const farther = new ReceptionDesk('farther', -2, -1);
  nearer.group.position.set(0, 0, 3.5);
  farther.group.position.set(0, 0, .5);
  placement.receptionDesks.set(nearer.id, nearer);
  placement.receptionDesks.set(farther.id, farther);
  const visitor = (id: string) => {
    const guest = new Customer(id);
    guest.group.position.set(0, 0, 7);
    guest.pathTo = (destination) => [destination.clone()];
    return guest;
  };
  const first = visitor('first');
  assert.ok((system as any).assignVisit(first));
  assert.equal(first.targetDesk?.id, nearer.id);
  const second = visitor('second');
  assert.ok((system as any).assignVisit(second));
  assert.equal(second.targetDesk?.id, farther.id);
  assert.equal(first.targetDesk?.id, nearer.id);
  const third = visitor('third');
  third.pathTo = (destination) => destination.z > 5 ? [] : [destination.clone()];
  assert.ok((system as any).assignVisit(third));
  assert.equal(third.targetDesk?.id, farther.id);
});

test('closing clears reception and prevents arrivals while active PC sessions can finish', async (t) => {
  t.mock.method(SoundManager.getInstance(), 'playCash', () => {});
  const { scene, placement, economy } = setup();
  const pc = stationAt(placement);
  const system = new CustomerSystem(scene, placement, economy);
  const waiting = new Customer('waiting');
  waiting.group.position.set(0, 0, 7);
  waiting.state = 'WAITING_CHECKIN';
  const playing = new Customer('playing');
  playing.group.position.copy(pc.getSeatingWorldPosition());
  playing.state = 'GAMING';
  playing.assignedStation = pc;
  pc.currentGamerId = playing.id;
  pc.isOccupied = true;
  const internals = system as any;
  internals.addCustomer(waiting);
  internals.addCustomer(playing);
  system.pending.push(waiting);
  system.setOpen(false);
  assert.equal(waiting.state, 'LEAVING');
  assert.deepEqual(system.pending, []);
  assert.equal(playing.state, 'GAMING');
  assert.equal(pc.isOccupied, true);
  assert.equal(playing.onPcDeparture?.(), false);
  await system.spawnBusPassenger(0);
  await system.spawnInitialCustomer();
  assert.equal(system.getActiveCustomerCount(), 2);
  playing.finishSession();
  assert.equal(playing.state, 'UNSEATING');
  assert.ok(economy.business.today.pc > 0);
});

test('a full waiting room uses one fresh navigation snapshot per admission sweep', () => {
  const { scene, placement, economy, collision, grid } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  const guests = Array.from({ length: 100 }, (_, i) => {
    const guest = new Customer('overflow-' + i);
    guest.group.position.set(0, 0, 7);
    guest.gridSystem = grid;
    guest.collisionSystem = collision;
    guest.waitingForReception = true;
    guest.state = 'WAITING_FOR_RECEPTION';
    return guest;
  });
  (system as any).arrivals.push(...guests);
  let snapshots = 0;
  collision.createNavigationQuery = () => {
    const blocked = ++snapshots === 1;
    return () => blocked;
  };
  (system as any).admitArrivals();
  assert.equal(snapshots, 1);
  assert.equal((system as any).waitingSpots.size, 0);
  (system as any).admitArrivals();
  assert.equal(snapshots, 2);
  const moving = guests.filter(g => g.state === 'WALKING_IN_WAITING_ROOM');
  assert.equal(moving.length, 16);
  assert.equal(new Set(moving.map(g => g.targetPosition.toArray().join())).size, 16);
  assert.ok(moving.every((guest, i) => guest === guests[i]));
});

test('overflow guests share one FIFO across bus passengers and walk-ins', () => {
  const { scene, placement, economy } = setup();
  stationAt(placement);
  const system = new CustomerSystem(scene, placement, economy);
  const desk = new ReceptionDesk('desk', -2, 2);
  desk.group.position.set(0, 0, 3.5);
  placement.receptionDesks.set(desk.id, desk);
  const arrive = (id: string) => {
    const guest = new Customer(id);
    guest.group.position.set(0, 0, 7);
    guest.pathTo = (destination) => [destination.clone()];
    (system as any).walkToEntrance(guest);
    guest.state = 'WAITING_FOR_RECEPTION';
    guest.onEntranceReached?.();
    return guest;
  };
  const first = arrive('bus-first');
  assert.equal(first.targetDesk, desk);
  const second = arrive('street-second');
  const third = arrive('bus-third');
  const fourth = arrive('street-overflow');
  const fifth = arrive('bus-overflow');
  assert.equal(fourth.waitingForReception, true);
  assert.equal(fifth.waitingForReception, true);
  (system as any).admitArrivals();
  assert.equal(fourth.state, 'WALKING_IN_WAITING_ROOM');
  const queue = (system as any).deskQueues.get(desk.id);
  assert.deepEqual(queue, [first, second, third]);
  queue.shift();
  (system as any).admitArrivals();
  assert.deepEqual(queue, [second, third, fourth]);
  assert.equal(fourth.waitingForReception, false);
  assert.equal(fifth.waitingForReception, true);
});

test('regular guests choose one activity before reaching reception and exit after payment', t => {
  t.mock.method(SoundManager.getInstance(), 'playCash', () => {});
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  const internal = system as any;
  system.demand = new GuestDemand();
  const vr = new FacilityEntity('vr-plan', 'vr', 0, 2);
  const arcade = new FacilityEntity('arcade-plan', 'arcade', 3, 2);
  placement.facilities.set(vr.id, vr);
  const guest = new Customer('plan');
  guest.pathTo = destination => [destination.clone()];
  internal.walkToEntrance(guest);
  assert.equal(internal.visits.get(guest).profile.activity, 'vr');
  placement.facilities.set(arcade.id, arcade);
  stationAt(placement);
  const desk = new ReceptionDesk('plan-desk', -2, 2);
  placement.receptionDesks.set(desk.id, desk);
  system.refreshDemandCapacity();
  guest.waitForActivity();
  guest.onEntranceReached?.();
  assert.equal(guest.facility, vr);
  assert.equal(arcade.reservedBy, undefined);
  assert.equal(guest.targetDesk, undefined);
  // Simulate completed service and the end of its existing exit animation.
  guest.onFacilityPayment?.(20, vr);
  vr.release(guest.id);
  guest.facility = undefined;
  assert.equal(guest.onVipNext?.(), false);
  internal.admitArrivals(false);
  assert.equal(arcade.reservedBy, undefined);
  assert.equal(guest.targetDesk, undefined);
  assert.equal(internal.visits.get(guest).paid, 20);
  assert.equal(system.operations.shift.visits.admitted, 1);
});

test('waiting VR guests do not block PC admission or switch to PC', () => {
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy), internal = system as any;
  stationAt(placement);
  const desk = new ReceptionDesk('plan-desk', -2, 2);
  placement.receptionDesks.set(desk.id, desk);
  const waiting = new Customer('waiting-vr');
  const pc = new Customer('pc-after-vr');
  for (const [guest, activities] of [[waiting, ['vr']], [pc, ['pc']]] as const) {
    guest.pathTo = destination => [destination.clone()];
    guest.waitingForReception = true;
    guest.waitForActivity();
    internal.visits.set(guest, { profile: { activity: activities[0], activities: [...activities], patience: 60,
      budget: 100, sessionSeconds: 20, quality: 50 }, paid: 0, completed: false, settled: false });
    internal.arrivals.push(guest);
  }
  internal.admitArrivals(false);
  assert.equal(waiting.targetDesk, undefined);
  assert.equal(pc.targetDesk, desk);
  internal.admitArrivals(false);
  assert.equal(waiting.targetDesk, undefined);
  assert.equal(internal.visits.get(waiting).profile.activity, 'vr');
  internal.customers.set(waiting.id, waiting);
  assert.equal(system.activities().find(row => row.id === waiting.id)?.requested, 'vr');
});

test('capacity and preferred equipment include premium stations and specific recreation types', () => {
  const { scene, placement, economy, grid } = setup();
  const system = new CustomerSystem(scene, placement, economy), internal = system as any;
  const pc = stationAt(placement);
  const consoleBay = stationAt(placement, 0, 0);
  consoleBay.premium = { kind: 'console', levels: Array(10).fill(1) };
  system.demand = new GuestDemand();
  system.refreshDemandCapacity();
  assert.deepEqual(system.demand.arrive(100, () => .25).activities, ['pc']);
  pc.powerAvailable = false;
  system.refreshDemandCapacity();
  assert.deepEqual(system.demand.arrive(100, () => .99).activities, ['console']);
  const guest = new Customer('console-only');
  guest.pathTo = point => [point.clone()];
  grid.findPath = (_start, target) => [target.clone()];
  assert.equal(internal.matchActivity(guest, 'console', 100000), true);
  assert.equal(guest.assignedStation, consoleBay);
  assert.equal(pc.isOccupied, false);
});

test('non-PC admission bypasses full reception while preserving FIFO for each activity', () => {
  const { scene, placement, economy } = setup();
  stationAt(placement);
  const system = new CustomerSystem(scene, placement, economy);
  const desk = new ReceptionDesk('desk', -2, 2);
  placement.receptionDesks.set(desk.id, desk);
  const internal = system as any;
  const arrive = (id: string, activity: 'pc' | 'arcade' | 'vr') => {
    const guest = new Customer(id);
    guest.group.position.set(0, 0, 7);
    guest.pathTo = destination => [destination.clone()];
    guest.waitingForReception = true;
    guest.state = 'WAITING_FOR_RECEPTION';
    internal.visits.set(guest, {
      profile: { name: id, activity, budget: 10000, patience: 60, quality: 50, sessionSeconds: 20 },
      paid: 0, completed: false, settled: false,
    });
    internal.arrivals.push(guest);
    return guest;
  };
  for (let i = 0; i < 3; i++) {
    arrive('checked-' + i, 'pc');
    internal.admitArrivals(false);
  }
  const pc = arrive('pc-overflow', 'pc');
  const first = arrive('arcade-first', 'arcade');
  const second = arrive('arcade-second', 'arcade');
  const vrGuest = arrive('vr', 'vr');
  const arcade = new FacilityEntity('arcade', 'arcade', 0, 2);
  const vr = new FacilityEntity('vr', 'vr', 3, 2);
  placement.facilities.set(arcade.id, arcade);
  placement.facilities.set(vr.id, vr);
  internal.admitArrivals(false);
  assert.equal(pc.waitingForReception, true);
  assert.equal(first.facility, arcade);
  assert.equal(first.waitingForReception, false);
  assert.equal(second.waitingForReception, true);
  assert.equal(vrGuest.facility, vr);
  assert.deepEqual(internal.arrivals, [pc, second]);
  assert.equal(internal.deskQueues.get(desk.id).length, 3);
  arcade.release(first.id);
  internal.admitArrivals(false);
  assert.equal(second.facility, arcade);
  assert.equal(pc.waitingForReception, true);
  assert.deepEqual(internal.arrivals, [pc]);
});

test('a failed reception counter save keeps the original counter, walls and cash', () => {
  const { placement, grid, collision, economy } = setup();
  grid.setZoneUnlocked(-6, 7, -4, 7);
  collision.setRoomBounds(-5.8, 7.8, -3.8, 7.8);
  const original = new ZonedLobby();
  collision.fixedObstacles = original.obstacles;
  const { gridX, gridZ, rotationIndex } = ZONED_STARTER_RECEPTION;
  const desk = new ReceptionDesk('starter', gridX, gridZ, rotationIndex);
  desk.group.position.set(-1.5, 0, 6.5);
  placement.receptionDesks.set(desk.id, desk);
  const cash = economy.cash;
  let attempts = 0;
  try {
    assert.throws(() => placement.addReceptionCounter(() => {
      attempts++;
      return false;
    }), /Could not save/);
    assert.equal(attempts, 1);
    assert.equal(placement.receptionDesks.size, 1);
    assert.equal(economy.cash, cash);
    assert.equal(collision.fixedObstacles, original.obstacles);
    for (let i = 0; i < 3; i++) placement.addReceptionCounter(() => true);
    assert.deepEqual([...placement.receptionDesks.values()].map(counter => counter.gridZ), [5, 4, 3, 2]);
    assert.equal(collision.fixedObstacles, original.obstacles);
  } finally {
    original.dispose();

  }
});

test('unreachable, interrupted and reserved facilities cannot charge or move under a visitor', async () => {
  const { placement, collision, grid } = setup();
  const machine = new FacilityEntity('vendor', 'vending', 0, 2);
  machine.group.position.set(.5, 0, 2.5);
  placement.facilities.set(machine.id, machine);
  const visitor = new Customer('visitor');
  visitor.onFacilityPayment = () => assert.fail('Unexpected charge');
  visitor.gridSystem = grid; visitor.collisionSystem = collision;
  visitor.group.position.set(-20, 0, 2);
  assert.equal(visitor.visitFacility(machine), false);
  assert.equal(machine.reservedBy, undefined);
  visitor.group.position.copy(machine.getApproachPosition());
  assert.ok(visitor.visitFacility(machine));
  visitor.update(.1);
  assert.ok(machine.inUse);
  await placement.startMoveFacility(machine);
  assert.equal(placement.isMovingItem, false);
  const manager = AssetManager.getInstance();
  const original = manager.loadModel;
  manager.loadModel = async () => new Group();
  try { await machine.upgrade(VENDING_TIERS[1]); }
  finally { manager.loadModel = original; }
  assert.equal(machine.reservedBy, visitor.id);
  assert.equal(machine.inUse, true);
  visitor.update(1);
  visitor.leave();
  visitor.update(5);
  assert.equal(machine.reservedBy, undefined);
  assert.equal(machine.completeUse(visitor.id), 0);
});

test('each bus unloads a full crowd and overflow waits inside before leaving', async (t) => {
  const { scene, placement, economy } = setup();
  const district = new NeighborhoodScene(scene), bus = new Group();
  (district as any).bus = bus;
  const system = new CustomerSystem(scene, placement, economy);
  const customers: Map<string, Customer> = (system as any).customers;
  for (let i = 0; i < 6; i++) {
    const existing = new Customer('existing-' + i);
    customers.set(existing.id, existing);
  }
  t.mock.method(Customer.prototype, 'build', async function (this: Customer, point: Vector3) {
    this.group.position.copy(point);
  });
  let unloaded = 0;
  district.onBusPassenger = async (index) => {
    assert.equal((district as any).busPhase, 'stopped');
    assert.equal(index, unloaded % BUS_PASSENGERS);
    await system.spawnBusPassenger(index);
    unloaded++;
  };
  for (let run = 1; run <= 2; run++) {
    district.arriveBus();
    let peakCrossing = 0, peakWaiting = 0;
    for (let frame = 0; frame < 1150; frame++) {
      district.update(.1); system.update(.1);
      await Promise.resolve();
      peakCrossing = Math.max(peakCrossing, system.getCrossingCount());
      const waiting = [...customers.values()].filter((c) => c.waitingForReception);
      peakWaiting = Math.max(peakWaiting, waiting.length);
      for (const guest of waiting) assert.ok(guest.group.position.z < NAVIGATION.doorZ);
      for (const c of customers.values()) {
        const { x, z } = c.group.position;
        if (z > 12.8 && z < 18.8) assert.ok(Math.abs(x - NAVIGATION.doorX) < .5);
      }
    }
    assert.equal(unloaded, BUS_PASSENGERS * run);
    assert.equal((district as any).busPhase, 'away');
    assert.ok(peakCrossing >= 5);
    assert.equal(peakWaiting, BUS_PASSENGERS);
    assert.equal(customers.size, 6);
  }
});

test('two counters retain independent FIFO heads and paused timers with one player', () => {
  const {scene,placement,economy} = setup();
  const system = new CustomerSystem(scene,placement,economy);
  system.player.enabled = true;
  const desks = [new ReceptionDesk('north',0,0),new ReceptionDesk('east',0,0)];
  desks[1].group.position.x = 4;
  for (const desk of desks) {
    placement.receptionDesks.set(desk.id,desk);
    const customer = new Customer(desk.id);
    customer.targetDesk = desk; customer.state = 'WAITING_CHECKIN';
    customer.group.position.copy(desk.getCustomerQueuePosition());
    (system as any).customers.set(customer.id, customer);
    (system as any).deskQueues.set(desk.id, [customer]);
  }
  const stand = (i: number) => system.player.group.position.copy(desks[i].getStaffPosition());
  stand(0); for (let i=0;i<10;i++) system.update(.1);
  const first = (system as any).serviceTimers.get('north').elapsed;
  stand(1); for (let i=0;i<24;i++) system.update(.1);
  assert.deepEqual(system.pending.map(c => c.id),['east']);
  assert.equal((system as any).serviceTimers.get('north').elapsed,first);
  stand(0); for (let i=0;i<14;i++) system.update(.1);
  assert.deepEqual(system.pending.map(c => c.id),['east','north']);
});

test('stock and wear require completed visits and manual service requires an operator at the machine', () => {
  const {scene,placement,economy} = setup();
  const system = new CustomerSystem(scene,placement,economy), ops = system.operations;
  const pc = stationAt(placement);
  const vendor = new FacilityEntity('v','vending',0,3), arcade = new FacilityEntity('a','arcade',3,2);
  placement.facilities.set(vendor.id,vendor); placement.facilities.set(arcade.id,arcade);
  for (const [machine,uses] of [[vendor,vendor.capacity],[arcade,3]] as const) {
    for (let i=0;i<uses;i++) {
      assert.ok(machine.reserve('guest'));
      assert.equal(machine.completeUse('guest'),0);
      machine.inUse=true;
      assert.ok(machine.completeUse('guest')>0);
      assert.equal(machine.completeUse('guest'),0);
      machine.release('guest');
    }
    assert.equal(machine.reserve('extra'),false);
  }
  pc.sessionsSinceService=6;
  ops.update(2,placement,vendor.getApproachPosition());
  ops.update(2,placement);
  assert.equal(vendor.stock,0); assert.equal(pc.needsService,true);
  ops.update(1,placement,vendor.getApproachPosition());
  assert.equal(vendor.stock,vendor.capacity); assert.equal(pc.needsService,true); assert.equal(arcade.needsService,true);
  ops.update(5,placement,pc.getApproachWorldPosition()); assert.equal(pc.needsService,false);
  ops.update(5,placement,arcade.getApproachPosition()); assert.equal(arcade.needsService,false);
});

test('waiting on a sofa keeps the PC reservation through standing and pays one matched performance bonus', () => {
  const {scene,placement,economy,grid,collision} = setup();
  const system = new CustomerSystem(scene,placement,economy), pc=stationAt(placement);
  system.hasPerformancePart=()=>true;
  const sofa = new FacilityEntity('couch','sofa',2,4); sofa.group.position.set(3,0,4.5);
  placement.facilities.set(sofa.id,sofa);
  const guest = new Customer('first');
  guest.gridSystem=grid; guest.collisionSystem=collision;
  guest.group.position.copy(sofa.getApproachPosition());
  guest.waitingForPc=guest.wantsPerformance=true;
  assert.ok(guest.visitFacility(sofa));
  for(let i=0;i<170;i++) guest.update(.1);
  assert.equal(sofa.inUse,true); assert.equal(guest.state,'USING_FACILITY');
  system.pending.push(guest); assert.ok((system as any).dispatchGuest(guest, pc));
  assert.equal(sofa.reservedBy,guest.id); assert.equal(pc.currentGamerId,guest.id);
  const payments: number[]=[]; guest.onPayment=amount=>payments.push(amount);
  for(let i=0;i<550;i++) guest.update(.1);
  assert.equal(sofa.reservedBy,undefined); assert.equal(pc.isOccupied,false);
  assert.deepEqual(payments,[Math.round(pc.getHourlyRevenue()*20/15*1.25)]);
});

test('player movement stops at furniture and walls but can leave through the entrance', () => {
  const {scene,placement,economy,collision} = setup();
  const system = new CustomerSystem(scene,placement,economy);
  const desk = new ReceptionDesk('test_counter',-2,2);
  desk.group.position.set(0,0,3.5); placement.receptionDesks.set(desk.id,desk);
  const player = system.player; player.enabled = true;
  player.group.position.copy(desk.getStaffPosition());
  player.input.set(-1,1);
  for(let i=0;i<40;i++) {
    player.update(.05,collision);
    const {x,z} = player.group.position;
    assert.equal(collision.isPointBlocked(x,z,.23),false);
  }
  assert.ok(player.group.position.z > desk.getStaffPosition().z);
  assert.ok(player.group.position.z < desk.group.position.z);
  player.group.position.set(0,0,7);
  for(let i=0;i<30;i++) player.update(.05,collision);
  assert.ok(player.group.position.z > collision.roomBounds.maxZ);
  player.group.position.set(2,0,7);
  for(let i=0;i<30;i++) player.update(.05,collision);
  assert.ok(player.group.position.z < collision.roomBounds.maxZ);
  player.input.set(1, 0);
  const openSpace = { createNavigationQuery: () => () => false };
  player.group.position.set(0, 0, 0);
  player.movementSpeed = playerSpeedMultiplier('movement', 5);
  player.update(.1, openSpace);
  assert.ok(Math.abs(player.group.position.length() - .392) < 1e-8);
  const before=player.group.position.clone(); player.onDuty=false; player.input.set(1,0);
  player.update(.1,collision); assert.ok(player.group.position.equals(before));
});

test('manual utility repair uses the normal service marker and completion timing', () => {
  const { scene, placement, economy } = setup();
  const { operations } = new CustomerSystem(scene, placement, economy);
  const point = new Vector3(1, 0, 1);
  let completed = 0;
  operations.utilityRepairs = [{ id: 'provider-router-1', label: 'Router 1', point, facing: point.clone(),
    complete: () => { completed++; operations.utilityRepairs = []; } }];
  assert.equal(operations.update(1, placement, point)?.pose, 'Repair');
  assert.equal(operations.manualTarget, 'provider-router-1');
  assert.equal(completed, 0);
  operations.update(10, placement, point);
  operations.update(10, placement, point);
  assert.equal(completed, 1);
});


test('cleaners reserve separate reachable jobs and retry blocked litter when a route opens', () => {
  const {scene,placement,economy}=setup(), staff=new StaffSystem(economy);
  const system=new CustomerSystem(scene,placement,economy);
  const workforce=new Workforce(scene,placement,staff,system.operations);
  staff.hire('janitor'); staff.hire('janitor');
  for (const e of staff.employees) {
    const group=new Group(); group.position.set(0,0,6);
    const avatar={ready:true,group,animate() {},dispose() {}};
    e.x=0; e.z=6;
    workforce.workers.set(e.id,{avatar,status:'On call',arrived:false,duty:false,path:[],revision:-1,retry:0,entering:false} as any);
  }
  const blocked={id:'spill_under_desk',kind:'spill' as const,x:-3,z:.5,delay:0};
  const pc=stationAt(placement);
  workforce.litter=[blocked,{id:'spill_at_door',kind:'spill',x:0,z:6,delay:0}];
  workforce.update(.1);
  assert.equal(staff.employees.filter(e=>e.job?.target==='spill_at_door').length,1);
  assert.equal(staff.employees.filter(e=>e.job?.target===blocked.id).length,0);
  assert.ok([...workforce.workers.values()].some(w=>w.status.startsWith('Blocked')));
  pc.group.visible=false;
  placement.refreshLayout();
  for(let i=0;i<400 && workforce.litter.length;i++) workforce.update(.05);
  assert.equal(workforce.litter.length,0);
  assert.equal(system.operations.shift.jobs,2);
  assert.deepEqual(staff.employees.map(e=>e.jobs).sort(),[1,1]);
});

test('a cleaner batches four pickups before disposal and empties a final partial bag', () => {
  const { scene, placement, economy } = setup();
  const staff = new StaffSystem(economy);
  staff.hire('janitor');
  const employee = staff.employees[0];
  const workforce = new Workforce(scene, placement, staff, new CustomerSystem(scene, placement, economy).operations);
  const group = new Group();
  group.position.set(0, 0, 6);
  workforce.workers.set(employee.id, {
    avatar: { ready: true, group, animate() {}, dispose() {} },
    status: '', arrived: false, duty: false, path: [], revision: -1, retry: 0, entering: false,
  } as any);
  workforce.litter = Array.from({ length: 5 }, (_, index) => ({
    id: 'cup-' + index, kind: 'cup', x: -2 + index, z: 5.8, delay: 0,
  }));
  const bags: number[] = [];
  let wasDisposing = false;
  for (let tick = 0; tick < 1600 && (workforce.litter.length || employee.bagItems); tick++) {
    workforce.update(.05);
    const disposing = employee.job?.stage === 'dispose';
    if (disposing && !wasDisposing) bags.push(employee.bagItems ?? 0);
    wasDisposing = disposing;
  }
  assert.deepEqual(bags, [4, 1]);
  assert.equal(workforce.litter.length, 0);
  assert.equal(employee.bagItems, undefined);
  assert.equal(employee.jobs, 5);
});

test('uncollected litter is capped both locally and across the lounge', () => {
  const {scene,placement,economy}=setup(),staff=new StaffSystem(economy);
  const workforce=new Workforce(scene,placement,staff,new CustomerSystem(scene,placement,economy).operations);
  const origin=new Vector3(0,0,6);
  for(let i=0;i<8;i++) workforce.drop('cup',origin);
  assert.equal(workforce.litter.length,2);
  for(let x=-5;x<=5;x+=2.5) for(let z=-1;z<=7;z+=2.5) {
    for(let i=0;i<3;i++) workforce.drop('wrapper',new Vector3(x,0,z));
  }
  assert.equal(workforce.litter.length,24);
});

test('the collector walks to cash piles and skips cash the player already picked up', () => {
  const { scene, placement, economy } = setup();
  economy.business.xp = 36_100;
  const staff = new StaffSystem(economy);
  assert.equal(staff.hire('collector'), true);
  const [collector] = staff.employees;
  const operations = new CustomerSystem(scene, placement, economy).operations;
  const workforce = new Workforce(scene, placement, staff, operations);
  const group = new Group();
  group.position.set(0, 0, 6);
  workforce.workers.set(collector.id, {
    avatar: { ready: true, group, animate() {}, dispose() {} },
    status: '', arrived: false, duty: false, path: [], revision: -1, retry: 0, entering: false,
  } as any);
  const targets = {
    vip: new Vector3(0, 0, 5.8),
    station: new Vector3(0, 0, 5),
    arena: new Vector3(16.5, 0, 19.6),
  };
  economy.piles = { vip: 20, station: 40, arena: 100 };
  const cash = new PhysicalCash(scene, economy);
  workforce.cashSites = () => Object.entries(targets).filter(([id]) => economy.piles[id]).map(([id, point]) => ({
    id, point, label: id, collect: () => {
      if (!cash.collectBundle(id, () => true)) return 'failed';
      return economy.piles[id] ? 'more' : 'done';
    },
  }));
  workforce.update(.05);
  assert.equal(collector.job?.target, 'cash-vip');
  assert.equal(economy.collect('vip', () => true), 20);

  for (let tick = 0; tick < 100 && economy.piles.station === 40; tick++) workforce.update(.05);
  assert.equal(economy.piles.station, 20);
  assert.equal(collector.job?.target, 'cash-station');
  assert.equal(collector.jobs, 0);
  for (let tick = 0; tick < 1400 && Object.keys(economy.piles).length; tick++) workforce.update(.05);
  assert.deepEqual(economy.piles, {});
  assert.equal(economy.cash, 2_660);
  assert.equal(collector.jobs, 2);
  assert.equal(operations.shift.jobs, 2);
  assert.ok(group.position.distanceTo(targets.arena) < .1);
});


test('a receptionist can move between counters without finishing a guest remotely or duplicating progress', () => {
  const {scene,placement,economy} = setup();
  const system = new CustomerSystem(scene,placement,economy);
  const staff = new StaffSystem(economy);
  const workforce = new Workforce(scene,placement,staff,system.operations);
  system.workforce = workforce;
  system.getCashierMultiplier = desk => workforce.cashierRate(desk);
  const internals = system as any;
  system.getSpawnInterval = () => Infinity;
  const first = new ReceptionDesk('north',-5,2), second = new ReceptionDesk('east',1,2);
  for (const desk of [first,second]) desk.group.position.set(desk.gridX+2,0,desk.gridZ+1.5);
  for (const desk of [first,second]) placement.receptionDesks.set(desk.id,desk);
  staff.hire('receptionist');
  const employee = staff.employees[0], group = new Group();
  group.position.set(0,0,6);
  workforce.workers.set(employee.id,{avatar:{group,ready:true,animate() {},dispose() {}},status:'',path:[],
    retry:0,revision:-1,arrived:false,duty:false,entering:false} as any);
  const guest = new Customer('waiting');
  guest.group.position.copy(first.getCustomerQueuePosition());
  guest.targetDesk = first;
  guest.state = 'WAITING_CHECKIN';
  internals.customers.set(guest.id,guest);
  internals.deskQueues.set(first.id,[guest]);
  internals.observedLayout=placement.layoutRevision;
  const tick = () => system.update(.05);
  assert.equal(workforce.assignReceptionist('missing-counter',employee.id),false);
  assert.equal(workforce.assignReceptionist(first.id,employee.id),true);
  tick();
  assert.equal(internals.serviceTimers.get(first.id).elapsed,0);
  for(let i=0;i<200 && !internals.serviceTimers.get(first.id).elapsed;i++) tick();
  const progress=internals.serviceTimers.get(first.id).elapsed;
  assert.ok(progress>0);
  workforce.assignReceptionist(second.id,employee.id);
  assert.equal(workforce.receptionistAt(first),undefined);
  for(let i=0;i<120;i++) tick();
  assert.equal(internals.serviceTimers.get(first.id).elapsed,progress);
  assert.equal(employee.jobs,0);
  assert.equal(workforce.receptionistAt(second)?.id,employee.id,workforce.workers.get(employee.id)?.status);
  workforce.assignReceptionist(first.id,employee.id);
  for(let i=0;i<200 && !system.pending.length;i++) tick();
  assert.equal(employee.jobs,1);
  assert.deepEqual(system.pending.map(c=>c.id),['waiting']);
  for(let i=0;i<50;i++) tick();
  assert.equal(employee.jobs,1);
});

test('legacy cashier preferences migrate to exclusive, existing counters without charging for hires', () => {
  const {scene,placement,economy}=setup(),staff=new StaffSystem(economy);
  const workforce=new Workforce(scene,placement,staff,new CustomerSystem(scene,placement,economy).operations);
  const desk=new ReceptionDesk('front',0,2);
  placement.receptionDesks.set(desk.id,desk);
  staff.hire('receptionist'); staff.hire('receptionist');
  const [implicit,explicit]=staff.employees;
  implicit.priority='auto';
  implicit.job={kind:'assist',stage:'work',target:desk.id,elapsed:0};
  explicit.priority=desk.id;
  const cash=economy.cash;
  workforce.restoreCounterAssignments();
  assert.equal(explicit.priority,desk.id);
  assert.equal(implicit.priority,'unassigned');
  assert.equal(implicit.job,undefined);
  explicit.priority='missing-desk';
  implicit.priority='auto';
  implicit.job={kind:'assist',stage:'work',target:desk.id,elapsed:0};
  workforce.restoreCounterAssignments();
  assert.equal(implicit.priority,desk.id);
  assert.equal(explicit.priority,'unassigned');
  assert.equal(economy.cash,cash);
});

test('the player can resume a staff-assigned repair, refill vending stock and clean', () => {
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  const staff = new StaffSystem(economy);
  const workforce = new Workforce(scene, placement, staff, system.operations);
  const station = stationAt(placement);
  station.sessionsSinceService = 6;
  const approach = station.getApproachWorldPosition();
  const tick = (seconds: number, position?: Vector3) =>
    system.operations.update(seconds, placement, position, workforce);
  assert.equal(tick(2, approach)?.pose, 'Repair');
  assert.equal(station.serviceOwner, 'player');
  assert.equal(tick(3), undefined);
  assert.equal(station.needsService, true);
  assert.equal(station.serviceOwner, undefined);
  const marker = scene.getObjectByName('Player job marker · ' + station.id);
  assert.ok(marker);
  assert.equal(marker.children.length, 0);
  assert.equal(system.operations.maintenanceActivities.find(row => row.id === 'maintenance-' + station.id)?.progress, .4);
  assert.equal(staff.hire('technician'), true);
  staff.employees[0].job = { kind: 'repair', target: station.id, elapsed: 0, stage: 'work' };
  assert.equal(tick(1, approach)?.pose, 'Repair');
  assert.equal(station.needsService, true);
  assert.equal(system.operations.manualTarget, station.id);
  tick(2, approach);
  assert.equal(station.needsService, false);

  const vending = new FacilityEntity('drink', 'vending', 3, 0, 0);
  vending.group.position.set(3.5, 0, .5);
  vending.salesSinceRefill = vending.capacity;
  placement.facilities.set(vending.id, vending);
  assert.equal(tick(1, vending.getApproachPosition())?.pose, 'Restock');
  tick(2, vending.getApproachPosition());
  assert.equal(vending.stock, vending.capacity);

  workforce.litter.push({ id: 'spill', kind: 'spill', x: 1.5, z: 4, delay: 0 });
  const spill = new Vector3(1.5, 0, 3.64);
  assert.equal(tick(1, spill)?.pose, 'Mop');
  tick(3, spill);
  assert.equal(workforce.litter.length, 0);
  assert.equal(system.operations.shift.jobs, 3);
});

test('the shared employee room reserves build space and has a walkable route to each idle spot', () => {
  const { placement, grid, collision } = setup();
  const room = new EmployeeRoom(8);
  const eastEdge = room.x + EMPLOYEE_ROOM_WIDTH;
  grid.setZoneUnlocked(-6, eastEdge - 1, -4, 7);
  collision.setRoomBounds(-5.8, eastEdge - .2, -3.8, 7.8);
  collision.fixedObstacles = [...new ZonedLobby().obstacles, ...room.obstacles];
  grid.setOccupied(room.x, 3, EMPLOYEE_ROOM_WIDTH, 5, true, 'employee-room');
  stationAt(placement, 3, -1, 2);
  stationAt(placement, 5, -1, 2);
  for (let index = 0; index < MAX_HIRED_WORKERS; index++) {
    assert.ok(placement.routeTo(room.idlePosition(index)).length, `staff spot ${index + 1} must be reachable`);
  }
  assert.match(placement.validateGeometry(geometryFor(item('station_bundle'), 9, 4, 0)), /reserved/);
});

test('office fits the east wing with a shared frontage and a reachable open doorway', () => {
  const { placement, grid, collision } = setup();
  const office = new ManagerOffice();
  const staff = new EmployeeRoom(8);
  office.fit(13, 15);
  assert.equal(office.group.children.length, 0);
  for (const right of [19, 21]) {
    office.fit(13, right);
    const walls = office.obstacles.filter(o => o.type === 'wall');
    assert.equal(walls.length, 2);
    assert.equal(walls[0].minX, 13);
    assert.equal(walls[1].maxX, right);
    assert.ok(walls.every(w => (w.minZ + w.maxZ) / 2 === RECEPTION_WALL_Z));
    assert.ok(staff.obstacles.some(w => w.maxX === 13 && w.minZ === walls[0].minZ && w.maxZ === walls[0].maxZ));
    grid.setZoneUnlocked(-6, right - 1, -4, 7);
    collision.setRoomBounds(-5.8, right - .2, -3.8, 7.8);
    collision.fixedObstacles = [...new ZonedLobby(true).obstacles, ...staff.obstacles, ...office.obstacles];
    assert.ok(placement.routeTo({ x: (right + 13) / 2, z: 3.5 }).length);
  }
});

test('office upgrades respect cash, failed saves, reload and level caps', () => {
  const office = new ManagerOffice();
  office.fit(13, 19);
  assert.equal(office.levels.length, 7);
  assert.ok(office.upgrade(0, 0, () => assert.fail()));
  assert.ok(office.upgrade(0, 1000, () => false));
  assert.equal(office.levels[0], 1);
  let saved: number[] = [];
  for (let index = 0; index < 7; index++) {
    for (let level = 2; level <= 5; level++) {
      const price = office.price(index);
      assert.equal(office.upgrade(index, price, cost => {
        assert.equal(price, cost);
        saved = office.levels.slice();
        return true;
      }), '');
      assert.equal(new ManagerOffice(saved).levels[index], level);
    }
    assert.ok(office.upgrade(index, 99999, () => assert.fail()));
  }
});

test('office player powerups have independent levels, prices and rollback', () => {
  const office = new ManagerOffice();
  assert.deepEqual(office.playerPowerups, { operation: 1, movement: 1 });
  assert.ok(office.upgradePowerup('operation', 5_000, () => assert.fail('Office must be available')));
  office.fit(13, 19);
  assert.ok(office.upgradePowerup('operation', 749, () => assert.fail('Requires collected cash')));
  assert.ok(office.upgradePowerup('operation', 750, () => false));
  assert.equal(office.playerPowerups.operation, 1);
  assert.equal(office.upgradePowerup('operation', 750, cost => {
    assert.equal(cost, 750);
    assert.deepEqual(office.playerPowerups, { operation: 2, movement: 1 });
    return true;
  }), '');
  assert.equal(office.powerupPrice('operation'), 1_500);
  assert.equal(office.powerupPrice('movement'), 500);
  const restored = new ManagerOffice(office.levels, office.playerPowerups);
  assert.equal(playerSpeedMultiplier('operation', restored.playerPowerups.operation), 1.15);
  assert.equal(playerSpeedMultiplier('movement', restored.playerPowerups.movement), 1);
});

test('player Operation Speed reduces time spent standing on repair markers', () => {
  const { scene, placement, economy } = setup();
  const { operations } = new CustomerSystem(scene, placement, economy);
  const station = stationAt(placement);
  station.sessionsSinceService = 6;
  const speed = playerSpeedMultiplier('operation', 5);
  const approach = station.getApproachWorldPosition();
  const work = operations.update(2, placement, approach, undefined, false, speed);
  assert.equal(work?.pose, 'Repair');
  assert.ok(Math.abs(work!.progress - .64) < 1e-8);
  operations.update(1.125, placement, approach, undefined, false, speed);
  assert.equal(station.needsService, false);
});

test('zoned starter reception placement clears the entrance check while doorway stays blocked', () => {
  const { placement, grid, collision } = setup();
  const bounds = ZONED_ROOM_FOOTPRINTS[0];
  grid.setZoneUnlocked(bounds.minX, bounds.maxX - 1, bounds.minZ, bounds.maxZ - 1);
  collision.setRoomBounds(bounds.minX + .2, bounds.maxX - .2, bounds.minZ + .2, bounds.maxZ - .2);
  collision.fixedObstacles = [...new ZonedLobby(true).obstacles];
  const { gridX, gridZ, rotationIndex } = ZONED_STARTER_RECEPTION;
  assert.equal(placement.validateGeometry(geometryFor(item('reception_counter'), gridX, gridZ, rotationIndex)), '');
  assert.match(placement.validateGeometry(geometryFor(item('sofa_lvl1'), -1, 7, 0)), /entrance/);
});

test('hidden networking leaves check-in and sessions unrestricted without utility costs', () => {
  assert.deepEqual(VISIBLE_RESOURCES, ['power', 'water', 'cooling', 'peopleCooling', 'food', 'drinks']);
  const service = unrestrictedService();
  assert.ok(service.bandwidth > 0 && service.serverCapacity > 0);
  assert.equal(service.sessionRate, 1);
  assert.equal(service.serverRate, 1);
  assert.equal(service.waterPerHour + service.power + service.runningServers.size, 0);
});

test('all service doors share a continuous path and aligned walls through each expansion', () => {
  const { collision } = setup();
  const office = new ManagerOffice(), annex = new UtilityAnnex(), power = new UtilitySuite();
  const staff = new EmployeeRoom(8);
  const { doors } = serviceWing();
  for (const [stage, footprint] of ZONED_ROOM_FOOTPRINTS.entries()) {
    const maxX = stage < 2 ? 13 : stage < 4 ? 15 : stage < 10 ? 19 : 21;
    const bounds = { ...footprint, maxX, minZ: Math.min(-4, footprint.minZ) };
    const rooms = annexRooms(bounds, 5);
    assert.equal(rooms.server.minX, staff.x + EMPLOYEE_ROOM_WIDTH);
    assert.equal(rooms.server.maxX, rooms.power.minX);
    office.fit(rooms.server.minX, rooms.server.maxX);
    power.move(rooms.power, 5, 5, true);
    annex.move(rooms.server, rooms.power, bounds, maxX === 13, 5);
    assert.equal(annex.doorX, doors[2]);
    assert.equal(office.deskPosition.x, doors[1]);
    assert.ok(annex.waterPanelPosition.x > rooms.power.minX);
    collision.setRoomBounds(bounds.minX + .2, maxX - .2, bounds.minZ + .2, 7.8);
    collision.utilityEntrance = annex.entrance;
    collision.utilityDoor = { z: 1.13, width: 1.8 };
    collision.fixedObstacles = [...staff.obstacles, ...office.obstacles, ...annex.obstacles, ...power.obstacles];
    const strips = walkwayLayout(bounds, [], 8);
    const at = (x: number, z: number) => new Vector3(x, 0, z);
    for (const player of [false, true]) {
      const blocked = collision.createNavigationQuery(.32, undefined, undefined, player);
      assert.equal(blocked(at(9, 1.13), at(doors[2], 1.13)), false, 'main path at ' + stage);
      for (const x of doors) {
        assert.ok(strips.some(s => x > s.minX && x < s.maxX && s.maxZ === RECEPTION_WALL_Z));
        assert.equal(blocked(at(x, 1.13), at(x, 3.22)), false, 'door ' + x + ' at ' + stage);
      }
      assert.equal(blocked(at(doors[2], 3.22), at(doors[2], 7)), false);
      assert.equal(blocked(at(doors[1], 3.22), office.deskPosition), true);
      assert.equal(blocked(at(23, 1.13), at(23, 3)), true);
    }
    const walls = collision.fixedObstacles.filter(o => o.type === 'wall' &&
      Math.abs(o.minZ - (RECEPTION_WALL_Z - .08)) < .001 && Math.abs(o.maxZ - (RECEPTION_WALL_Z + .08)) < .001)
      .sort((a, b) => a.minX - b.minX);
    assert.equal(walls.length, 6);
    assert.equal(walls[1].maxX, walls[2].minX);
    assert.equal(walls[3].maxX, walls[4].minX);
  }
});

test('a completed upgraded PC session pays and awards equipment popularity once, interrupted play receives no bonus', () => {
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  const station = stationAt(placement);
  station.installedParts = { gpu: 3 };
  const before = economy.reputation;
  const serve = (id: string, seconds: number) => {
    const guest = new Customer(id);
    (system as any).addCustomer(guest);
    guest.assignedStation = station;
    guest.state = 'GAMING';
    guest.gamingDuration = 20;
    guest.finishSession(seconds);
    guest.finishSession(seconds);
  };
  serve('interrupted', 5);
  assert.equal(economy.reputation, before);
  serve('completed', 20);
  assert.equal(economy.reputation, before + station.balance.popularity);
  assert.equal(economy.business.today.pc, Math.round(station.getHourlyRevenue() * 5 / SECONDS_PER_GAME_HOUR) +
    Math.round(station.getHourlyRevenue() * 20 / SECONDS_PER_GAME_HOUR));
});

test('background PC sessions preserve progress, pile, rates, XP and completed payment across visual rebuilds', async t => {
  t.mock.method(Math, 'random', () => .5);
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  system.setOpen(false);
  const pc = stationAt(placement);
  await pc.build();
  const vending = new FacilityEntity('vending', 'vending', 3, 1, 0, 3);
  await vending.build();
  placement.facilities.set(vending.id, vending);
  const guest = new Customer('mid-session');
  (system as any).addCustomer(guest);
  guest.assignedStation = pc;
  guest.state = 'GAMING';
  pc.currentGamerId = guest.id;
  pc.isOccupied = true;
  guest.gamingDuration = 10;
  const before = [economy.cash, economy.business.xp, economy.reputation];
  const rate = pc.getHourlyRevenue(), seat = pc.getSeatingWorldPosition();
  const cost = Math.round(rate * 10 / SECONDS_PER_GAME_HOUR);
  const update = () => system.update(.2, undefined, true, undefined, true);
  for (let i=0; i<10; i++) update();
  for (let trip=0; trip<2; trip++) {
    system.unloadVisuals();
    placement.unloadVisuals();
    assert.equal(pc.group.children.length + vending.group.children.length, 0);
    assert.deepEqual(pc.getSeatingWorldPosition(), seat);
    assert.equal(pc.currentGamerId, guest.id);
    for (let i=0; i<10; i++) update();
    await placement.restoreVisuals();
    await system.restoreVisuals();
    assert.ok(pc.group.children.length && vending.group.children.length);
    assert.equal(vending.currentTier.level, 3);
    assert.equal(pc.getHourlyRevenue(), rate);
    assert.equal(guest.assignedStation, pc);
    assert.equal(guest.state, 'GAMING');
    assert.ok(Math.abs(guest.operationProgress! - (.4 + trip*.2)) < .00001);
  }
  assert.equal(economy.business.today.pc, 0);
  system.unloadVisuals();
  placement.unloadVisuals();
  for (let i=0; i<21; i++) update();
  assert.equal(economy.business.today.pc, cost);
  assert.equal(economy.piles.front, cost);
  assert.equal(economy.cash, before[0]);
  assert.equal(economy.business.xp, before[1]+20);
  assert.equal(economy.reputation, before[2]+pc.balance.popularity);
  assert.equal(pc.sessionsSinceService, 1);
  await placement.restoreVisuals();
  await system.restoreVisuals();
  assert.equal(economy.piles.front, cost);
});

test('background bus admissions and VIP greeting require no character models', async t => {
  const { scene, placement, economy } = setup();
  const system = new CustomerSystem(scene, placement, economy);
  const load = t.mock.method(AssetManager.getInstance(), 'loadRequiredModel', async () => { throw Error('unexpected model request'); });
  system.unloadVisuals();
  await system.spawnBusPassenger(0);
  const [guest] = [...system.guestModels];
  assert.equal(guest.group.children.length, 0);
  const start = guest.group.position.clone();
  system.update(.2, undefined, true, undefined, true);
  assert.ok(guest.group.position.distanceTo(start) > 0);
  const vip = new Customer('royal_headless');
  await vip.build(new Vector3(), undefined, true);
  vip.setWaypoints([new Vector3(3,0,0)], 'WALKING_TO_ENTRANCE');
  for (let i=0;i<8;i++) vip.update(.2, undefined, .2, true);
  assert.equal(vip.group.position.x, 0);
  vip.update(.2, undefined, .2, true);
  vip.update(.2, undefined, .2, true);
  assert.ok(vip.group.position.x > 0);
  assert.equal(load.mock.callCount(), 0);
});
