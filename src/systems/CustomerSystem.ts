import type { Workforce } from './Workforce.ts';
import type { Litter } from '../data/employees.ts';
import * as THREE from 'three';
import { BASE_CHECK_IN_SECONDS } from '../data/simulation.ts';
import { NAVIGATION } from '../data/world-layout.ts';
import { Customer } from '../entities/Customer.ts';
import { PlacementSystem } from './PlacementSystem.ts';
import { EconomySystem } from './EconomySystem.ts';
import { Receptionist } from '../entities/Receptionist.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import { LoungeOperations } from './LoungeOperations.ts';
import type { Activity } from './LoungeOperations.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { ReceptionDesk } from '../entities/ReceptionDesk.ts';

export class CustomerSystem {
  public getSpawnInterval: () => number = () => 5;
  public onCustomerServed?: () => void;
  private admissionTimer = 0;
  private spawning = false;
  private admissionEpoch = 0;
  private acceptingGuests = true;

  get isOpen(): boolean { return this.acceptingGuests; }

  setOpen(open: boolean): void {
    if (open === this.isOpen) return;
    this.acceptingGuests = open;
    this.admissionEpoch++;
    this.spawnTimer = 0;
    if (open) {
      void this.trySpawnCustomer();
      return;
    }
    this.arrivals.length = 0;
    this.waitingSpots.clear();
    this.deskQueues.clear();
    this.serviceTimers.clear();
    this.pending = [];
    for (const guest of this.customers.values()) {
      if (['GAMING', 'SEATING', 'UNSEATING', 'LEAVING', 'WALKING_TO_BIN', 'USING_BIN', 'DESPAWNED'].includes(guest.state)) continue;
      if (guest.state === 'USING_FACILITY' && !guest.waitingForReception && !guest.waitingForPc) continue;
      this.recordWait(guest);
      guest.leave();
    }
  }
  private readonly arrivals: Customer[] = [];
  private readonly waitingSpots = new Map<string, { point: THREE.Vector3; pause: number }>();
  public zonedWaitingRoom = false;
  private nextArrivalUsesAmenity = false;
  private nextFacility = 0;
  public getCrossingCount(): number {
    return [...this.customers.values()].filter((customer) => customer.group.position.z > 12.8 && customer.group.position.z < 18.8).length;
  }
  public getStreetCount(): number {
    return [...this.customers.values()].filter((customer) => customer.group.position.z > NAVIGATION.doorZ).length;
  }
  private scene: THREE.Scene;
  private placementSystem: PlacementSystem;
  private economySystem: EconomySystem;
  public collisionSystem: CollisionSystem;

  public isDoorwayBusy(x: number = NAVIGATION.doorX, z: number = NAVIGATION.doorZ): boolean {
    const near = (position: THREE.Vector3) =>
      Math.abs(position.x - x) < 1.35 && Math.abs(position.z - z) < 1.85;
    if (this.player.enabled && near(this.player.group.position)) return true;
    for (const customer of this.customers.values()) {
      if (customer.state !== 'DESPAWNED' && near(customer.group.position)) return true;
    }
    return false;
  }

  private customers: Map<string, Customer> = new Map();
  // Multi-desk queues (keyed by deskId)
  private deskQueues: Map<string, Customer[]> = new Map();
  public getInstalledGameName: (stationId: string) => string | undefined = () => undefined;
  public useVIPInvitation: () => boolean = () => false;
  public getCashierMultiplier: (desk: ReceptionDesk) => number = () => 1;
  public receptionHasPower: (id: string) => boolean = () => true;
  public receptionOnline = true;
  public onlineSessionRate = 1;
  public selectStationGame?: (stationId: string) => { name: string; requiresOnline: boolean } | undefined;

  countOnlineSessions(): number {
    let count = 0;
    for (const guest of this.customers.values()) {
      if (guest.state === 'GAMING' && guest.onlineGame && guest.assignedStation?.powerAvailable) count++;
    }
    return count;
  }
  private serviceTimers = new Map<string, { customerId: string; elapsed: number }>();
  private observedLayout = -1;
  private deskLayouts = new Map<string, string>();
  private waitTimers = new Map<string, number>();
  private spawnTimer: number = 0;

  public readonly player = new Receptionist();
  public workforce?: Workforce;
  public readonly operations: LoungeOperations;
  public hasPerformancePart = (_stationId: string) => false;
  public pending: Customer[] = [];
  private requests = 0;
  private waitTotals = new Map<string, number>();
  private playerCheckingIn = false;
  private readonly counterProgress = new Map<string, number>();

  public onFloatingText?: (text: string, worldPos: THREE.Vector3, color?: string) => void;

  constructor(scene: THREE.Scene, placementSystem: PlacementSystem, economySystem: EconomySystem) {
    this.scene = scene;
    this.operations = new LoungeOperations(scene);
    this.operations.payForRestock = amount => this.economySystem.charge(amount, 'supplies');
    this.operations.restockCash = () => this.economySystem.cash;
    this.placementSystem = placementSystem;
    this.economySystem = economySystem;
    this.collisionSystem = placementSystem.collisionSystem;
    placementSystem.getCustomerBodies = () => {
      const bodies = [...this.customers.values()].filter((customer) => customer.state !== 'DESPAWNED')
        .map((customer) => ({
          x: customer.group.position.x, z: customer.group.position.z,
          stationId: customer.facility?.id ?? customer.assignedStation?.id,
          followsFurniture: ['SEATING', 'GAMING', 'UNSEATING', 'USING_FACILITY'].includes(customer.state),
        }));
      if (this.player.enabled) bodies.push({ x: this.player.group.position.x, z: this.player.group.position.z, stationId: undefined, followsFurniture: false });
      for (const worker of this.workforce?.workers.values() ?? []) {
        const {x,z} = worker.avatar.group.position;
        bodies.push({x,z,stationId:undefined,followsFurniture:false});
      }
      return bodies;
    };
  }

  public async setupReceptionist(saved?: { x: number; z: number }) {
    await this.player.build(this.scene);
    const desk = this.placementSystem.receptionDesks.values().next().value;
    const marker = desk?.getStaffPosition() ?? new THREE.Vector3(0, 0, NAVIGATION.insideZ);
    const candidates = [marker, new THREE.Vector3(0, 0, NAVIGATION.insideZ)];
    if (saved) {
      const position = new THREE.Vector3(saved.x, 0, saved.z);
      const oldCounter = [...this.placementSystem.receptionDesks.values()].find((entry) => {
        const local = entry.group.worldToLocal(position.clone());
        return Math.abs(local.x) <= .48 && Math.abs(local.z + 2.08) <= .45;
      });
      candidates.unshift(oldCounter?.getStaffPosition() ?? position);
    }
    const spawn = candidates.find(p => p.z <= this.collisionSystem.roomBounds.maxZ - .23 && !this.collisionSystem.isPointBlocked(p.x,p.z,.23));
    this.player.group.position.copy(spawn ?? marker);
    if (desk && !saved) this.player.group.rotation.y = desk.group.rotation.y;
  }

  public get activeDesk() {
    if (!this.player.enabled || !this.player.onDuty) return undefined;
    return [...this.placementSystem.receptionDesks.values()].find(desk => desk.group.visible && !desk.isUpgrading &&
      this.player.group.position.distanceTo(desk.getStaffPosition()) <= .51);
  }

  private available(station: GamingStation) {
    return station.powerAvailable && station.group.visible && !station.serviceOwner && !station.isUpgrading && !station.isOccupied && !station.needsService && !station.accessIssue;
  }

  public assignStation(station: GamingStation): boolean {
    const head = this.pending[0];
    return !!head && this.dispatchGuest(head, station);
  }

  private dispatchGuest(head: Customer, station: GamingStation): boolean {
    if (!this.available(station)) return false;
    // A seated visitor starts its next route from the accessible side of the sofa.
    const destination = station.getApproachWorldPosition();
    const start = head.facility?.getApproachPosition() ?? head.group.position;
    if (!this.placementSystem.gridSystem.findPath(start, destination, this.collisionSystem.createNavigationQuery()).length) return false;
    head.dispatch(station, head.wantsPerformance && this.hasPerformancePart(station.id));
    const game = this.selectStationGame?.(station.id);
    head.gameTitle = game?.name;
    head.onlineGame = game?.requiresOnline ?? false;
    this.pending.splice(this.pending.indexOf(head), 1);
    this.recordWait(head);
    if (head.targetDesk) this.removeFromCounter(head, head.targetDesk);
    return true;
  }

  private recordWait(customer: Customer) {
    if (this.waitTotals.has(customer.id)) {
      this.operations.shift.waitSamples++;
      this.operations.shift.waitSeconds += this.waitTotals.get(customer.id)!;
    }
    customer.group.userData.waitSeconds = this.waitTotals.get(customer.id) ?? customer.group.userData.waitSeconds ?? 0;
    this.waitTotals.delete(customer.id);
    this.waitTimers.delete(customer.id);
  }

  private removeFromCounter(customer: Customer, desk: ReceptionDesk) {
    const queue = this.deskQueues.get(desk.id) ?? [];
    const index = queue.indexOf(customer);
    if (index >= 0) { queue.splice(index, 1); this.advanceQueue(desk); }
  }

  public activities(): Activity[] {
    const rows: Activity[] = [...this.operations.maintenanceActivities, ...(this.workforce?.activities() ?? [])];
    for (const c of this.customers.values()) {
      if (['LEAVING','DESPAWNED','UNSEATING','WALKING_TO_ENTRANCE'].includes(c.state)) continue;
      const type = c.facility?.type;
      const labels = { sofa: 'Sofa', vending: c.facility?.vendingProduct === 'food' ? 'Snack' : 'Drink', arcade: 'Arcade', vr: 'VR session' };
      const title = c.assignedStation ? this.getInstalledGameName(c.assignedStation.id) : undefined;
      let label = c.waitingForPc ? 'Waiting for a PC' : type ? labels[type] : title ?? (c.wantsPerformance ? 'Performance PC' : 'PC');
      let progress = c.operationProgress;
      const offline = c.assignedStation?.powerAvailable === false || c.facility?.powerAvailable === false;
      if (c.state === 'WALKING_TO_BIN' || c.state === 'USING_BIN') label='Using bin';
      if (c.state === 'GAMING') label = c.onlineGame && c.onlineRate < 1
        ? c.onlineRate <= 0 ? 'Online session interrupted' : 'Online session lag'
        : c.gameTitle ?? (c.performanceBonus ? 'Gaming +25%' : 'Gaming');
      if (c.waitingForReception) label = 'Waiting for reception';
      if (c.state === 'WAITING_CHECKIN' && c.targetDesk) {
        const timer = this.serviceTimers.get(c.targetDesk.id);
        if (timer?.customerId === c.id) {
          label = this.counterProgress.has(c.targetDesk.id) ? 'Check-in' : timer.elapsed ? 'Check-in paused' : 'Awaiting check-in';
          progress = timer.elapsed * c.targetDesk.currentTier.checkInMultiplier / BASE_CHECK_IN_SECONDS;
        }
      }
      if (offline) label = 'Waiting for power';
      else if (c.facility?.waterAvailable === false) label = 'Waiting for water';
      const waited = this.waitTimers.get(c.id);
      rows.push({ id: c.id, position: c.group.position, label, progress,
        patience: waited === undefined ? undefined : Math.max(0, 1-waited/60) });
    }
    return rows;
  }

  public async spawnInitialCustomer() {
    await this.trySpawnCustomer();
  }

  public getCheckInSeconds(desk: ReceptionDesk): number {
    return BASE_CHECK_IN_SECONDS / (desk.currentTier.checkInMultiplier * this.getCashierMultiplier(desk));
  }

  private advanceQueue(desk: ReceptionDesk): void {
    const queue = this.deskQueues.get(desk.id) ?? [];
    queue.forEach((customer, index) => {
      if (!customer.waitingForPc) customer.moveTo(desk.getCustomerQueuePosition(index), 'WALKING_TO_RECEPTION');
    });
    this.serviceTimers.delete(desk.id);
  }

  public update(deltaTime: number): void {
    this.player.update(deltaTime, this.collisionSystem);
    const counter = this.activeDesk;
    this.playerCheckingIn = false;
    this.counterProgress.clear();
    const layoutChanged = this.observedLayout !== this.placementSystem.layoutRevision;
    this.observedLayout = this.placementSystem.layoutRevision;
    for (const desk of this.placementSystem.receptionDesks.values()) {
      const layout = `${desk.gridX}:${desk.gridZ}:${desk.rotationIndex}:${desk.group.visible}`;
      if (layoutChanged && desk.group.visible) {
        if (this.deskLayouts.get(desk.id) !== layout) {
          this.advanceQueue(desk);
          for (const [index, guest] of (this.deskQueues.get(desk.id) ?? []).entries()) {
            if (guest.waitingForPc) guest.moveTo(desk.getCustomerQueuePosition(index), 'WALKING_TO_RECEPTION');
          }
        }
        else (this.deskQueues.get(desk.id) ?? []).forEach((customer, index) => {
          if (customer.state === 'WALKING_TO_RECEPTION') customer.moveTo(desk.getCustomerQueuePosition(index), 'WALKING_TO_RECEPTION');
        });
      }
      this.deskLayouts.set(desk.id, layout);
    }
    this.spawnTimer += deltaTime;
    if (this.isOpen && this.spawnTimer >= this.getSpawnInterval()) {
      this.spawnTimer = 0; void this.trySpawnCustomer();
    }
    for (const customer of this.customers.values()) {
      const queued = customer.state === 'WALKING_TO_RECEPTION' || customer.state === 'WAITING_CHECKIN';
      if (queued && customer.targetDesk && !customer.targetDesk.group.visible) continue;
      customer.onlineRate = this.onlineSessionRate;
      customer.update(deltaTime);
      if (customer.state === 'WAITING_CHECKIN' || customer.waitingForReception || customer.waitingForPc) {
        const waited = (this.waitTimers.get(customer.id) ?? 0) + deltaTime * (this.workforce?.patienceRate(customer.group.position) ?? 1);
        this.waitTimers.set(customer.id, waited);
        this.waitTotals.set(customer.id, (this.waitTotals.get(customer.id) ?? 0) + deltaTime);
        if (waited > 60) {
          this.operations.shift.lost++;
          this.economySystem.lostCustomer();
          this.pending = this.pending.filter(c => c !== customer);
          this.recordWait(customer);
          customer.leave();
        }
      }
    }
    this.admissionTimer += deltaTime;
    if (this.admissionTimer >= .5) {
      this.admissionTimer = 0;
      this.inviteWaitingGuests(counter);
      this.admitArrivals();
    }
    for (const desk of this.placementSystem.receptionDesks.values()) {
      const old = this.deskQueues.get(desk.id) ?? [];
      const queue = old.filter((customer) => ['WALKING_TO_RECEPTION', 'WAITING_CHECKIN', 'WAITING_PC'].includes(customer.state));
      this.deskQueues.set(desk.id, queue);
      if (!desk.group.visible) continue;
      if (queue.length !== old.length) this.advanceQueue(desk);
      const head = queue[0];
      if (!head || head.state !== 'WAITING_CHECKIN' || desk.isUpgrading) { this.serviceTimers.delete(desk.id); continue; }
      let timer = this.serviceTimers.get(desk.id);
      if (!timer || timer.customerId !== head.id) { timer = { customerId: head.id, elapsed: 0 }; this.serviceTimers.set(desk.id, timer); }
      const receptionist = this.receptionHasPower(desk.id) ? this.workforce?.receptionistAt(desk) : undefined;
      if (counter !== desk && !receptionist) continue;
      if (counter === desk && !receptionist) {
        this.playerCheckingIn = true;
        this.player.group.rotation.y = desk.group.rotation.y;
      }
      timer.elapsed += deltaTime * (this.receptionOnline && receptionist ? this.getCashierMultiplier(desk) : 1);
      const progress = timer.elapsed * desk.currentTier.checkInMultiplier / BASE_CHECK_IN_SECONDS;
      this.counterProgress.set(desk.id, Math.min(1,progress));
      if (progress < 1) continue;
      this.workforce?.checkedIn(desk);
      head.waitingForPc = true;
      head.state = 'WAITING_PC';
      this.pending.push(head);
      this.serviceTimers.delete(desk.id);
      this.onFloatingText?.('Checked in', desk.group.position, '#50f2cf');
    }
    for (const guest of [...this.pending]) {
      if (!this.receptionOnline || !guest.targetDesk || !this.receptionHasPower(guest.targetDesk.id) || !this.workforce?.receptionistAt(guest.targetDesk)) continue;
      const stations = [...this.placementSystem.stations.values()].filter(station => this.available(station));
      if (!stations.length) break;
      if (guest.wantsPerformance) stations.sort((a,b) => Number(this.hasPerformancePart(b.id))-Number(this.hasPerformancePart(a.id)));
      stations.some(station => this.dispatchGuest(guest, station));
    }
    const openPc = [...this.placementSystem.stations.values()].some(station => this.available(station));
    for (const customer of this.pending) {
      if (customer.state !== 'WAITING_PC' || !customer.targetDesk || (openPc && customer === this.pending[0])) continue;
      const sofa = [...this.placementSystem.facilities.values()].find(f => f.type === 'sofa' && customer.visitFacility(f));
      if (sofa) this.removeFromCounter(customer, customer.targetDesk);
    }
    for (const station of this.placementSystem.stations.values()) station.assignable = !!this.pending.length && this.available(station);
    const manualPosition = this.player.enabled && this.player.onDuty && !this.playerCheckingIn && !this.player.moving
      ? this.player.group.position : undefined;
    const work = this.operations.update(deltaTime, this.placementSystem, manualPosition, this.workforce);
    this.player.animate(deltaTime, this.playerCheckingIn, work);
    this.workforce?.update(deltaTime, this.counterProgress, this.isOpen);
  }

  private inviteWaitingGuests(playerDesk?: ReceptionDesk): void {
    for (const desk of this.placementSystem.receptionDesks.values()) {
      if (!this.receptionHasPower(desk.id) || !this.workforce?.receptionistAt(desk) || this.deskQueues.get(desk.id)?.length) continue;
      for (const other of this.placementSystem.receptionDesks.values()) {
        if (!other.group.visible || other === playerDesk || this.workforce.receptionistAt(other)) continue;
        const guest = this.deskQueues.get(other.id)?.[0];
        if (guest?.state !== 'WAITING_CHECKIN' || this.serviceTimers.get(other.id)?.elapsed) continue;
        const route = guest.pathTo(desk.getCustomerQueuePosition());
        if (!route.length) continue;
        this.removeFromCounter(guest,other);
        guest.targetDesk = desk;
        guest.targetDeskId = desk.id;
        this.deskQueues.set(desk.id,[guest]);
        guest.setWaypoints(route,'WALKING_TO_RECEPTION');
        break;
      }
    }
  }

  private async trySpawnCustomer() {
    if (this.spawning || !this.isOpen) return;
    this.spawning = true;
    try { await this.spawnCustomer(); }
    catch (error) { console.warn('An original customer could not be prepared; arrival will retry.', error); }
    finally { this.spawning = false; }
  }

  private async spawnCustomer(): Promise<void> {
    if (!this.placementSystem.facilities.size && !(this.placementSystem.stations.size && this.placementSystem.receptionDesks.size)) return;
    const x = Math.random() > .5 ? NAVIGATION.spawnLeft : NAVIGATION.spawnRight;
    const epoch = this.admissionEpoch;
    const customer = await this.createCustomer('cust', new THREE.Vector3(x, .04, NAVIGATION.sidewalkZ));
    if (epoch !== this.admissionEpoch) { customer.dispose(); return; }
    this.walkToEntrance(customer);
  }

  public async spawnBusPassenger(index: number): Promise<void> {
    if (!this.isOpen) return;
    const epoch = this.admissionEpoch;
    const curb = new THREE.Vector3(NAVIGATION.busX - 1.55, .04, 19.12);
    const customer = await this.createCustomer('bus', curb);
    if (epoch !== this.admissionEpoch) { customer.dispose(); return; }
    const laneX = NAVIGATION.doorX + (index % 2 === 0 ? -.4 : .4);
    this.walkToEntrance(customer, [
      new THREE.Vector3(laneX, 0, curb.z),
      new THREE.Vector3(laneX, 0, NAVIGATION.sidewalkZ),
    ]);
  }

  private walkToEntrance(customer: Customer, route: THREE.Vector3[] = []): void {
    customer.setWaypoints([
      ...route,
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.sidewalkZ),
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.doorZ),
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.insideZ),
    ], 'WALKING_TO_ENTRANCE');
    customer.onEntranceReached = () => {
      customer.waitingForReception = true;
      this.arrivals.push(customer);
      this.admitArrivals(false);
    };
    this.addCustomer(customer);
  }

  private admitArrivals(moveWaitingGuests = true): void {
    while (this.arrivals.length && !this.arrivals[0].waitingForReception) {
      this.waitingSpots.delete(this.arrivals.shift()!.id);
    }
    const hasReception = this.placementSystem.stations.size > 0 && this.placementSystem.receptionDesks.size > 0;
    while (this.arrivals[0]?.waitingForReception) {
      const guest = this.arrivals[0];
      if (guest.facility) {
        if (this.receptionSlot(guest, guest.facility.getApproachPosition())) guest.standForReception();
        if (guest.facility) break;
      }
      if (!(hasReception ? this.assignVisit(guest) : this.assignAmenity(guest))) break;
      guest.waitingForReception = false;
      this.waitingSpots.delete(guest.id);
      this.arrivals.shift();
      while (this.arrivals.length && !this.arrivals[0].waitingForReception) {
        this.waitingSpots.delete(this.arrivals.shift()!.id);
      }
    }
    if (!moveWaitingGuests) return;
    for (const guest of this.arrivals) {
      if (!guest.waitingForReception || guest.state !== 'WAITING_FOR_RECEPTION' || guest.facility) continue;
      const seated = [...this.placementSystem.facilities.values()].some((facility) => {
        const { x, z } = facility.group.position;
        return facility.type === 'sofa' && (!this.zonedWaitingRoom || (x > 2.55 && x < 8 && z > 2.9 && z < 8)) &&
          guest.visitFacility(facility);
      });
      if (seated) {
        this.waitingSpots.delete(guest.id);
        continue;
      }
      const spot = this.waitingSpots.get(guest.id);
      if (spot && --spot.pause > 0) continue;
      this.roamWaitingRoom(guest);
    }
  }

  private roamWaitingRoom(guest: Customer): void {
    const points = this.zonedWaitingRoom
      ? [3.15, 4.02, 4.89, 5.76, 6.63, 7.50].flatMap(x => [3.45, 4.45, 5.45, 6.45, 7.35].map(z => new THREE.Vector3(x, 0, z)))
      : [1.8, 2.65, 3.5, 4.35].flatMap(x => [4.5, 5.35, 6.2, 7.05].map(z => new THREE.Vector3(x, 0, z)));
    for (const point of points.sort((a, b) => a.distanceToSquared(guest.group.position) - b.distanceToSquared(guest.group.position))) {
      if (point.distanceToSquared(guest.group.position) < .35 ||
        [...this.waitingSpots.values()].some((spot) => spot.point.distanceToSquared(point) < .56)) continue;
      const route = guest.pathTo(point);
      if (!route.length) continue;
      this.waitingSpots.set(guest.id, { point, pause: 5 + Math.floor(Math.random() * 7) });
      guest.setWaypoints(route, 'WALKING_IN_WAITING_ROOM');
      return;
    }
  }

  private async createCustomer(prefix: string, position: THREE.Vector3): Promise<Customer> {
    const customer = new Customer(`${prefix}_${crypto.randomUUID()}`);
    customer.collisionSystem = this.collisionSystem;
    customer.gridSystem = this.placementSystem.gridSystem;
    await customer.build(position);
    return customer;
  }

  private receptionSlot(customer: Customer, start = customer.group.position) {
    let bestDesk: ReceptionDesk | undefined;
    let deskRoute: THREE.Vector3[] = [];
    let shortestQueue = Infinity, shortestWalk = Infinity;
    if (this.placementSystem.stations.size) {
      for (const desk of this.placementSystem.receptionDesks.values()) {
        const length = this.deskQueues.get(desk.id)?.length ?? 0;
        if (!desk.group.visible || desk.isUpgrading || length >= 3) continue;
        if (length > shortestQueue) continue;
        const route = customer.pathTo(desk.getCustomerQueuePosition(length), start);
        if (!route.length) continue;
        const distance = route.reduce((total, point, index) =>
          total + point.distanceTo(route[index - 1] ?? start), 0);
        if (length === shortestQueue && distance >= shortestWalk) continue;
        bestDesk = desk; shortestQueue = length; shortestWalk = distance; deskRoute = route;
      }
    }
    return bestDesk ? { desk: bestDesk, route: deskRoute } : undefined;
  }

  private assignAmenity(customer: Customer, paidOnly = false): boolean {
    const facilities = [...this.placementSystem.facilities.values()].filter(f => !paidOnly || f.type !== 'sofa');
    for (let offset = 0; offset < facilities.length; offset++) {
      const index = (this.nextFacility + offset) % facilities.length;
      const chosen = facilities[index];
      if (chosen.type === 'vending') {
        const alternatives = [chosen, ...facilities.filter(machine => machine !== chosen && machine.type === 'vending' &&
          machine.vendingProduct === chosen.vendingProduct)];
        if (!alternatives.some(machine => customer.visitFacility(machine))) continue;
      } else if (!customer.visitFacility(chosen)) continue;
      this.nextFacility = (index + 1) % facilities.length;
      return true;
    }
    return false;
  }

  private assignVisit(customer: Customer): boolean {
    const slot = this.receptionSlot(customer);
    if (!slot) return false;
    const { desk: bestDesk, route: deskRoute } = slot;
    customer.setWaypoints(deskRoute, 'WALKING_TO_RECEPTION');
    customer.wantsPerformance = ++this.requests % 3 === 0;
    customer.targetDeskId = bestDesk.id;
    customer.targetDesk = bestDesk;
    const queue = this.deskQueues.get(bestDesk.id) ?? [];
    queue.push(customer);
    this.deskQueues.set(bestDesk.id, queue);
    return true;
  }

  private addCustomer(customer: Customer): void {
    this.scene.add(customer.group);
    this.customers.set(customer.id, customer);
    const waste = (kind: Litter['kind'], origin?: THREE.Vector3) => {
      if (!this.workforce || !origin) return;
      const bin = kind === 'spill' ? undefined : this.workforce.nearbyBin(origin);
      if (bin && Math.random()<.78) customer.binStop = bin;
      else this.workforce.drop(kind,origin);
    };
    customer.onPcDeparture = () => {
      if (!this.isOpen) return false;
      this.nextArrivalUsesAmenity = !this.nextArrivalUsesAmenity;
      return this.nextArrivalUsesAmenity && this.assignAmenity(customer, true);
    };
    customer.onSofaFinished = () => {
      waste('wrapper',customer.facility?.getApproachPosition());
      this.operations.shift.served++; this.recordWait(customer);
    };
    const satisfaction = () => Math.max(0, Math.min(100,
      88 - Number(customer.group.userData.waitSeconds ?? 0) * .5 -
      Math.min(20, (this.workforce?.litter.length ?? 0) * 2) -
      (this.economySystem.business.priceMultiplier - 1) * 50 +
      (customer.assignedStation ? Math.min(10, customer.assignedStation.getSatisfactionScore() / 10) : 0)));
    // Revenue callback
    customer.onPayment = (amount, worldPos) => {
      const vip = this.useVIPInvitation();
      amount = this.economySystem.revenue(vip ? amount * 2 : amount, 'pc', satisfaction());
      waste('cup',customer.assignedStation?.getApproachWorldPosition());
      this.operations.shift.pc += amount;
      this.operations.shift.served++;
      this.onCustomerServed?.();
      SoundManager.getInstance().playCash();
      if (this.onFloatingText) {
        this.onFloatingText(`+$${amount} ${vip ? 'VIP' : '💵'}`, worldPos, '#10b981');
      }
    };
    customer.onFacilityPayment = (amount, facility) => {
      const source = facility.type === 'vr' ? 'vr' : facility.type === 'arcade' ? 'arcade' : 'vending';
      const vip = this.useVIPInvitation();
      const snack = source === 'vending' && facility.vendingProduct === 'food';
      amount = this.economySystem.revenue(vip ? amount * 2 : amount, snack ? 'foodVending' : source,
        satisfaction() + (source === 'vr' ? facility.vrSatisfaction : source === 'vending' ? (facility.currentTier.level - 1) * 3 : 0), source === 'vending');
      SoundManager.getInstance().playCash();
      this.operations.shift.served++;
      this.recordWait(customer);
      const arcade = source !== 'vending';
      waste(arcade || snack ? 'wrapper' : Math.random()<.3 ? 'spill' : 'cup',facility.getApproachPosition());
      this.operations.shift[source] = (this.operations.shift[source] ?? 0) + amount;
      this.onFloatingText?.(`+$${amount} ${vip ? 'VIP' : arcade ? 'Game' : snack ? 'Snack' : 'Drink'}`,
        facility.group.position.clone().add(new THREE.Vector3(0, 1.8, 0)), arcade ? '#c084fc' : '#34d399');
    };

    customer.onRouteFailed = (cust) => {
      this.pending = this.pending.filter(c => c !== cust);
      if (cust.waitingForPc || cust.waitingForReception || cust.state === 'WALKING_TO_RECEPTION') {
        this.operations.shift.lost++;
          this.economySystem.lostCustomer();
        this.recordWait(cust);
      }
      cust.leave();
    };

    // Removal callback
    customer.onFinished = (cust) => {
      if (cust.targetDeskId) {
        const q = this.deskQueues.get(cust.targetDeskId);
        if (q) {
          this.deskQueues.set(
            cust.targetDeskId,
            q.filter((c) => c.id !== cust.id)
          );
        }
      }
      this.waitingSpots.delete(cust.id);
      this.waitTimers.delete(cust.id);
      this.waitTotals.delete(cust.id);
      this.pending = this.pending.filter(c => c !== cust);
      this.scene.remove(cust.group);
      this.customers.delete(cust.id);
      cust.dispose();
    };
  }

  public getActiveCustomerCount(): number {
    return this.customers.size;
  }
}
