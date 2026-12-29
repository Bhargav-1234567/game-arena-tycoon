import { OVERVIEW_HEIGHT } from './StationOverview.ts';
import { VIP_RULES, type VipVisit } from '../data/Vip.ts';
import { VR_SESSION_SECONDS } from '../data/VRRoom.ts';
import { VIP_STOP } from '../entities/VipModels.ts';
import type { Workforce } from './Workforce.ts';
import type { Litter } from '../data/employees.ts';
import { BALANCE } from '../data/EquipmentBalance.ts';
import { FULL_RECEPTION_RATE, occupancyRate } from '../data/CustomerFlowBalance.ts';
import * as THREE from 'three';
import type { WorldBounds } from '../data/world-layout.ts';
import { BASE_CHECK_IN_SECONDS, CUSTOMER_RADIUS, NAVIGATION_RADIUS, SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { serverUnitsFor } from '../data/infrastructure.ts';
import { NAVIGATION, WAITING_SOFA } from '../data/world-layout.ts';
import { Customer } from '../entities/Customer.ts';
import { PlacementSystem } from './PlacementSystem.ts';
import { EconomySystem } from './EconomySystem.ts';
import { Receptionist } from '../entities/Receptionist.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import { LoungeOperations, shiftVisits } from './LoungeOperations.ts';
import type { Activity } from './LoungeOperations.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { ReceptionDesk } from '../entities/ReceptionDesk.ts';
import type { VendingProduct } from '../data/vending.ts';
import { equipmentDemand, GuestDemand, type GuestProfile, type GuestActivity, type GuestOffering } from './GuestDemand.ts';

interface Visit {
  profile?: GuestProfile;
  refreshment?: VendingProduct;
  paid: number;
  completed: boolean;
  cause?: string;
  secondary?: string;
  settled: boolean;
  admitted?: boolean;
}

export class CustomerSystem {
  public getSpawnInterval: () => number = () => 5;
  public demand?: GuestDemand;
  public campaignTier = () => 0;
  private reservedPassengers = 0;
  private receptionFactor = 1;
  private loadingGuests = 0;
  private demandInterval = 5;
  private demandRefresh = 0;
  private readonly visits = new WeakMap<Customer, Visit>();
  readonly recentVisits: { profile: string; paid: number; satisfaction: number; cause?: string; secondary?: string }[] = [];
  public onArrival?: () => void;
  public onCustomerServed?: () => void;
  private admissionTimer = 0;
  private spawning = false;
  private admissionEpoch = 0;
  private recordAdmission(customer: Customer): void {
    const visit = this.visits.get(customer);
    if (visit?.admitted) return;
    shiftVisits(this.operations.shift).admitted++;
    if (visit) visit.admitted = true;
  }
  private demandCapacity = equipmentDemand([], 0);
  private plantComfort = 0;

  refreshDemandCapacity(): void {
    this.plantComfort = this.placementSystem.decorObjects.filter(o => o.visible && o.userData.item?.id === 'plant_indoor').length;
    const offerings: GuestOffering[] = [];
    for (const station of this.placementSystem.stations.values()) {
      if (station.tournamentReserved || !station.group.visible || !station.powerAvailable || station.isUpgrading || station.needsService || station.serviceOwner || station.accessIssue) continue;
      if (station.premium?.kind === 'stream' && this.onlineSessionRate <= 0) continue;
      offerings.push({ activity: station.premium?.kind ?? 'pc', capacity: 1, free: station.isOccupied ? 0 : 1,
        seconds: station.premium?.kind === 'stream' ? 20 / Math.max(.1, this.onlineSessionRate) : 20,
        price: station.getHourlyRevenue() * 20 / SECONDS_PER_GAME_HOUR * this.economySystem.business.priceMultiplier });
    }
    for (const facility of this.placementSystem.facilities.values()) {
      if (facility.type === 'sofa' && facility.gridX === WAITING_SOFA.gridX && facility.gridZ === WAITING_SOFA.gridZ) continue;
      if (facility.type === 'vending' || !facility.group.visible || !facility.powerAvailable ||
          facility.isUpgrading || facility.needsService || facility.serviceOwner) continue;
      if (facility.type !== 'sofa' && this.facilityServerRate <= 0) continue;
      const capacity = facility.sport?.paired ? 2 : 1;
      offerings.push({ activity: facility.sport?.kind ?? facility.type, capacity,
        free: facility.inUse ? 0 : capacity - Number(!!facility.reservedBy) - Number(!!facility.partner),
        seconds: (facility.type === 'sofa' ? 6 : facility.type === 'vr' ? VR_SESSION_SECONDS : facility.sport?.seconds ?? 8) /
          (facility.type === 'sofa' ? 1 : Math.max(.1, this.facilityServerRate)),
        price: facility.payment * this.economySystem.business.priceMultiplier });
    }
    let receptionRate = 0;
    let manualRate = 0;
    let counters = 0, full = 0;
    for (const desk of this.placementSystem.receptionDesks.values()) {
      if (!desk.group.visible || desk.isUpgrading || !this.receptionHasPower(desk.id)) continue;
      counters++;
      if ((this.deskQueues.get(desk.id)?.length ?? 0) >= 3) full++;
      manualRate = Math.max(manualRate, desk.currentTier.checkInMultiplier / BASE_CHECK_IN_SECONDS);
      const staffed = this.workforce?.receptionistAt(desk) || this.activeDesk === desk;
      if (staffed) receptionRate += 1 / this.getCheckInSeconds(desk);
    }
    // Keep demand for owned PCs while the player is away from reception.
    if (!receptionRate) receptionRate = manualRate;
    this.receptionFactor = counters && full === counters ? FULL_RECEPTION_RATE : 1;
    this.demandCapacity = equipmentDemand(offerings, receptionRate, this.campaignTier());
    this.reservedPassengers = Math.min(this.reservedPassengers, Math.max(0, this.customerLimit - this.customers.size - this.loadingGuests));
    if (this.demand) {
      const waiting = new Map<GuestActivity, number>();
      for (const guest of this.customers.values()) {
        if (!guest.waitingForReception && !guest.waitingForPc && guest.state !== 'WAITING_CHECKIN') continue;
        const activity = this.visits.get(guest)?.profile?.activity;
        if (activity) waiting.set(activity, (waiting.get(activity) ?? 0) + 1);
      }
      this.demand.configure(offerings, this.demandCapacity.bus, waiting);
    }
  }

  get capacityArrivalInterval(): number { return this.demandCapacity.interval; }
  get customerLimit(): number { return this.demandCapacity.limit; }
  private get occupied(): number { return this.customers.size + this.loadingGuests + this.reservedPassengers; }
  get arrivalRate(): number {
    return this.demand ? occupancyRate(this.occupied, this.customerLimit) * this.receptionFactor : 1;
  }
  get busGroupSize(): number { return this.demandCapacity.capacity ? this.demandCapacity.bus : 0; }

  reserveBusDemand(requested: number): number {
    if (!this.demand) return requested;
    if (!this.isOpen || this.reservedPassengers) return 0;
    const seats = Math.max(0, Math.min(Math.floor(requested), this.customerLimit - this.occupied));
    this.reservedPassengers = this.demand.take(seats);
    return this.reservedPassengers;
  }

  cancelBusReservations(): void {
    this.reservedPassengers = 0;
  }

  private readonly vipAttempts = new Set<string>();
  private vipGuest?: Customer;
  private vipVisit?: VipVisit;
  private vipDeparted?: () => void;

  get vipStatus(): string | undefined {
    return this.vipGuest?.state.toLowerCase().replaceAll('_', ' ');
  }

  async welcomeVip(visit: VipVisit, finished: () => void): Promise<void> {
    if (!this.admitPhysicalGuest()) { finished(); return; }
    const guest = await this.createCustomer('royal', VIP_STOP.clone());
    if (!this.isOpen || this.vipGuest || !this.admitPhysicalGuest()) { guest.dispose(); finished(); return; }
    this.vipAttempts.clear();
    // Restored guests check in again and skip the services already on their bill.
    visit.phase = 'arrival';
    this.vipGuest = guest;
    this.vipVisit = visit;
    this.vipDeparted = finished;
    guest.gamingDuration = VIP_RULES.sessionSeconds;
    guest.group.rotation.y = -Math.PI / 4;
    this.walkToEntrance(guest);
    guest.onPcDeparture = guest.onVipNext = () => this.nextVipActivity(guest, visit);
    guest.onVendingFailure = () => false;
    guest.onVipExit = () => {
      if (visit.phase === 'tour') visit.phase = 'payment';
    };
    guest.onPayment = amount => {
      const key = guest.assignedStation?.premium?.kind ?? 'pc';
      if (guest.sessionDeliveredFully && guest.assignedStation) this.economySystem.addReputation(guest.assignedStation.balance.popularity);
      this.recordVipActivity(visit, key, amount);
    };
    guest.onFacilityPayment = (amount, facility) => {
      const key = facility.type === 'vending' ? facility.vendingProduct : facility.sport?.kind ?? facility.type;
      this.economySystem.addReputation(facility.rewards().popularity);
      this.recordVipActivity(visit, key, amount);
      if (facility.type === 'vending') guest.needs.serve(facility.vendingProduct, facility.currentTier.level);
    };
    guest.onSofaFinished = () => {
      if (visit.phase === 'tour') this.recordVipActivity(visit, 'sofa', 0);
    };
    this.onFloatingText?.('♛ VIP arriving', VIP_STOP.clone().setY(2.6), '#ffda65');
  }

  private recordVipActivity(visit: VipVisit, key: string, amount: number): void {
    if (visit.used.includes(key)) return;
    visit.used.push(key);
    visit.cash += Math.round(amount * this.economySystem.business.priceMultiplier);
  }

  private nextVipActivity(guest: Customer, visit: VipVisit): boolean {
    if (!this.isOpen || visit.phase !== 'tour') return false;
    for (const station of this.placementSystem.stations.values()) {
      const key = station.premium?.kind ?? 'pc';
      if (visit.used.includes(key) || this.vipAttempts.has(key) || !this.available(station)) continue;
      if (this.dispatchGuest(guest, station)) {
        this.vipAttempts.add(key);
        return true;
      }
    }
    for (const facility of this.placementSystem.facilities.values()) {
      const key = facility.type === 'vending' ? facility.vendingProduct : facility.sport?.kind ?? facility.type;
      if (!visit.used.includes(key) && !this.vipAttempts.has(key) && guest.visitFacility(facility)) {
        this.vipAttempts.add(key);
        return true;
      }
    }
    return false;
  }

  private settleVisit(customer: Customer): void {
    if (customer.isVip) return;
    const visit = this.visits.get(customer);
    if (!visit || visit.settled) return;
    visit.settled = true;
    const satisfaction = customer.needs.satisfaction;
    const totals = shiftVisits(this.operations.shift);
    totals[customer.needs.mood === 'Happy' ? 'happy' : customer.needs.mood === 'Angry' ? 'angry' : 'neutral']++;
    totals.satisfaction += satisfaction;
    if (visit.completed) {
      totals.completed++;
      this.economySystem.applyVisitSatisfaction(satisfaction);
      if (visit.profile) this.demand?.remember(visit.profile, satisfaction);
    } else {
      this.operations.shift.lost++;
      this.economySystem.lostCustomer();
      const reason = visit.cause ?? 'Visit ended without service';
      totals.lossReasons[reason] = (totals.lossReasons[reason] ?? 0) + 1;
    }
    this.recentVisits.push({ profile: visit.profile?.name ?? 'Casual gamer', paid: visit.paid, satisfaction,
      cause: visit.cause ?? (visit.completed ? undefined : 'Visit ended without service'), secondary: visit.secondary });
    if (this.recentVisits.length > 64) this.recentVisits.shift();
  }

  private admitPhysicalGuest(): boolean {
    // Paused demand isn't a rejected customer. Only real visits can incur losses.
    return !this.demand || this.occupied < this.customerLimit;
  }

  private recordTurnaway(cause: string): void {
    const totals = shiftVisits(this.operations.shift);
    totals.arrivals++;
    totals.turnedAway++;
    totals.lossReasons[cause] = (totals.lossReasons[cause] ?? 0) + 1;
    this.operations.shift.lost++;
    this.economySystem.lostCustomer();
    this.recentVisits.push({ profile: 'Turnaway', paid: 0, satisfaction: 0, cause });
    if (this.recentVisits.length > 64) this.recentVisits.shift();
  }
  private acceptingGuests = true;

  get isOpen(): boolean { return this.acceptingGuests; }

  setOpen(open: boolean): void {
    if (open === this.isOpen) return;
    this.acceptingGuests = open;
    this.admissionEpoch++;
    this.cancelBusReservations();
    this.spawnTimer = 0;
    if (open) {
      if (this.demand) this.refreshDemandCapacity();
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
      const visit = this.visits.get(guest);
      if (visit) visit.cause = 'Lounge closed';
      this.recordWait(guest);
      guest.leave();
    }
  }
  private readonly arrivals: Customer[] = [];
  private readonly zonedPoints = [3.15, 4.02, 4.89, 5.76, 6.63, 7.50]
    .flatMap(x => [3.45, 4.45, 5.45, 6.45, 7.35].map(z => new THREE.Vector3(x, 0, z)));
  private readonly lobbyPoints = [1.8, 2.65, 3.5, 4.35]
    .flatMap(x => [4.5, 5.35, 6.2, 7.05].map(z => new THREE.Vector3(x, 0, z)));
  private readonly waitingSpots = new Map<string, { point: THREE.Vector3; pause: number }>();
  public zonedWaitingRoom = false;
  private nextArrivalUsesAmenity = false;
  private nextFacility = 0;
  public getCrossingCount(): number {
    let count = 0;
    for (const guest of this.customers.values()) {
      const z = guest.group.position.z;
      if (z > 12.8 && z < 18.8) count++;
    }
    return count;
  }
  public getStreetCount(): number {
    let count = 0;
    for (const guest of this.customers.values()) if (guest.group.position.z > NAVIGATION.doorZ) count++;
    return count;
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

  public getCoolingOccupants(areas: readonly WorldBounds[]): string[] {
    const inside = ({ x, z }: THREE.Vector3) => areas.some(bounds => x >= bounds.minX && x <= bounds.maxX &&
      z >= bounds.minZ && z <= bounds.maxZ);
    const people: string[] = [];
    if (this.player.enabled && inside(this.player.group.position)) people.push('player');
    for (const [id, worker] of this.workforce?.workers ?? []) {
      if (worker.avatar.ready && inside(worker.avatar.group.position)) people.push(id);
    }
    for (const customer of this.customers.values()) {
      if (customer.state !== 'DESPAWNED' && inside(customer.group.position)) people.push(customer.id);
    }
    return people;
  }

  private readonly playerCheckIns = new WeakSet<Customer>();
  private customers: Map<string, Customer> = new Map();
  private background = false;
  private readonly building = new Set<Customer>();

  unloadVisuals(): void {
    this.background = true;
    this.operations.circles.clear();
    this.operations.circles.hidden = true;
    this.deskSpots.clear();
    Customer.cancelPreload();
    for (const guest of this.building) guest.unloadVisual();
    for (const guest of this.customers.values()) guest.unloadVisual();
  }

  async restoreVisuals(): Promise<void> {
    this.background = false;
    this.operations.circles.hidden = false;
    const guests = [...this.customers.values()];
    // Bound the burst of rig construction when returning to a busy lounge.
    for (let i = 0; i < guests.length; i += 12) {
      await Promise.all(guests.slice(i, i + 12).map(guest => guest.restoreVisual()));
      if (i + 12 < guests.length && typeof requestAnimationFrame !== 'undefined') await new Promise(requestAnimationFrame);
    }
  }

  get guestModels(): Iterable<Customer> { return this.customers.values(); }
  // Multi-desk queues (keyed by deskId)
  private deskQueues: Map<string, Customer[]> = new Map();
  public useVIPInvitation: () => boolean = () => false;
  public getCashierMultiplier: (desk: ReceptionDesk) => number = () => 1;
  public receptionHasPower: (id: string) => boolean = () => true;
  public receptionOnline = true;
  public onlineSessionRate = 1;
  public facilityServerRate = 1;
  public isPersonHot: (id: string) => boolean = () => false;
  public isPcHot: (id: string) => boolean = () => false;

  get averageSatisfaction(): number | undefined {
    const guests = [...this.customers.values()].filter(guest => !['SPAWNING', 'WALKING_TO_ENTRANCE', 'LEAVING', 'DESPAWNED'].includes(guest.state));
    return guests.length ? guests.reduce((sum, guest) => sum + guest.needs.satisfaction, 0) / guests.length : undefined;
  }
  public onGameCompleted?: (gameId: string, popularity: number) => void;
  public selectStationGame?: (stationId: string) => { id?: string; name: string; requiresOnline: boolean; libraryBonus?: number; popularity?: number } | undefined;

  onlineStationIds(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const guest of this.customers.values()) {
      if (guest.state === 'GAMING' && guest.onlineGame && guest.assignedStation?.powerAvailable) ids.add(guest.assignedStation.id);
    }
    return ids;
  }

  activeStationIds(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const guest of this.customers.values()) {
      if (guest.state === 'GAMING' && guest.assignedStation) ids.add(guest.assignedStation.id);
    }
    return ids;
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
  handProgress?: number;
  handScreen?: THREE.Object3D;
  isCheckingIn(id: string) { return this.counterProgress.has(id); }
  waterComfortPenalty = 0;
  private readonly counterProgress = new Map<string, number>();

  public onCheckedIn?: (playerServes: boolean) => void;
  public onFloatingText?: (text: string, worldPos: THREE.Vector3, color?: string) => void;

  constructor(scene: THREE.Scene, placementSystem: PlacementSystem, economySystem: EconomySystem) {
    this.scene = scene;
    this.operations = new LoungeOperations(scene);
    this.operations.payForRestock = amount => this.economySystem.charge(amount, 'supplies');
    this.operations.restockCash = () => Number.MAX_SAFE_INTEGER;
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

  private readonly deskSpots = new Map<string, THREE.Vector3>();
  public get activeDesk() {
    if (!this.player.enabled || !this.player.onDuty) return undefined;
    return [...this.placementSystem.receptionDesks.values()].find(desk => {
      if (!desk.group.visible || desk.isUpgrading) return false;
      const player = this.player.group.position;
      const marker = this.deskSpots.get(desk.id);
      return player.distanceToSquared(desk.getStaffPosition()) <= .51 ** 2 ||
        (marker !== undefined && player.distanceToSquared(marker) <= .51 ** 2);
    });
  }

  private available(station: GamingStation) {
    return !station.tournamentReserved && station.powerAvailable && station.group.visible && !station.serviceOwner && !station.isUpgrading && !station.isOccupied && !station.needsService && !station.accessIssue;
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
    head.gameId = game?.id;
    head.libraryBonus = game?.libraryBonus ?? 1;
    head.gamePopularity = game?.popularity ?? 0;
    const pendingIndex = this.pending.indexOf(head);
    if (pendingIndex >= 0) this.pending.splice(pendingIndex, 1);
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
      if (c.isVip) continue;
      if (['LEAVING','DESPAWNED','UNSEATING','WALKING_TO_ENTRANCE'].includes(c.state)) continue;
      const type = c.facility?.type;
      const labels = { sofa: 'Sofa', vending: c.facility?.vendingProduct === 'food' ? 'Snack' : 'Drink', arcade: c.facility?.sport?.item.name ?? 'Arcade', vr: 'VR session' };
      const title = c.assignedStation ? c.gameTitle : undefined;
      let label = c.waitingForPc ? 'Waiting for a PC' : type ? labels[type] : title ?? (c.wantsPerformance ? 'Performance PC' : 'PC');
      let progress = c.operationProgress;
      if (c.state === 'WALKING_TO_BIN' || c.state === 'USING_BIN') label='Using bin';
      if (c.state === 'GAMING') label = c.assignedStation?.premium
        ? (c.assignedStation.premium.kind === 'stream' ? 'Streaming' : 'Console gaming') : c.gameTitle ?? (c.performanceBonus ? 'Gaming +25%' : 'Gaming');
      if (c.waitingForReception) label = 'Waiting for reception';
      let waiting = c.waitingForReception || c.waitingForPc || c.state === 'WAITING_CHECKIN' || c.state === 'WAITING_REFRESHMENT';
      if (c.state === 'WAITING_CHECKIN') label = 'Awaiting check-in';
      if (c.state === 'WAITING_CHECKIN' && c.targetDesk) {
        const timer = this.serviceTimers.get(c.targetDesk.id);
        if (timer?.customerId === c.id) {
          waiting = !this.counterProgress.has(c.targetDesk.id);
          label = waiting ? (timer.elapsed ? 'Check-in paused' : 'Awaiting check-in') : 'Check-in';
          if (!waiting) progress = timer.elapsed * c.targetDesk.currentTier.checkInMultiplier / BASE_CHECK_IN_SECONDS;
        }
      }
      const visit = this.visits.get(c);
      const refreshment = c.state === 'WAITING_REFRESHMENT'
        ? visit?.refreshment ?? c.needs.preferredProduct(70) ?? 'drink' : undefined;
      if (refreshment) label = refreshment === 'food' ? 'Waiting for snacks' : 'Waiting for a drink';
      if (c.waitingForPartner) { waiting = true; label = 'Waiting for partner'; }
      if (!waiting && progress === undefined) continue;
      if (c.needs.mood === 'Angry') label += ' · Upset';
      const waited = this.waitTimers.get(c.id);
      const icon = c.state === 'GAMING' || c.facility?.sport || title ? 'gamepad' : undefined;
      const requested = refreshment ?? (c.waitingForPartner ? c.facility?.sport?.kind
        : waiting ? visit?.profile?.activity ?? (c.waitingForPc ? 'pc' : undefined) : undefined);
      rows.push({ id: c.id, position: c.group.position, label, progress, icon, waiting, requested,
        playingGameId: c.state === 'GAMING' ? c.gameId : undefined,
        customer: { name: c.displayName, mood: c.needs.mood, satisfaction: c.needs.satisfaction, hunger: c.needs.hunger, thirst: c.needs.thirst },
        patience: c.waitingForPartner ? 1 - c.partnerWait / 35 : c.state === 'WAITING_REFRESHMENT' ? Math.max(0, 1 - c.refreshmentWait / 8)
          : waited === undefined ? undefined : Math.max(0, 1 - waited / this.patienceLimit(c)) });
    }
    return rows;
  }

  public async spawnInitialCustomer() {
    if (this.demand && this.isOpen) this.refreshDemandCapacity();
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

  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), 2.5);

  public update(deltaTime: number, camera?: THREE.Camera, reduced = false,
    afterMovement?: (delta: number) => void, freezeGuestPoses = false, optimizePerspective = true): void {
    this.player.update(deltaTime, this.collisionSystem);
    afterMovement?.(deltaTime);
    if (camera) {
      camera.updateMatrixWorld();
      this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    const overview = camera instanceof THREE.OrthographicCamera &&
      (camera.top - camera.bottom) / camera.zoom >= OVERVIEW_HEIGHT;
    // Only the ordinary walking probe shares this snapshot. Chair and route queries stay independent.
    let probe: ReturnType<CollisionSystem['createNavigationQuery']> | undefined;
    const blocked = (a: THREE.Vector3, b: THREE.Vector3) =>
      (probe ??= this.collisionSystem.createNavigationQuery(CUSTOMER_RADIUS))(a, b);
    const circles = this.operations.circles;
    this.operations.beginFrame(deltaTime, this.placementSystem);
    if (!this.background) for (const desk of this.placementSystem.receptionDesks.values()) {
      this.deskSpots.delete(desk.id);
      if (!desk.group.visible || desk.isUpgrading) continue;
      const head = this.deskQueues.get(desk.id)?.[0];
      if (!head || head.state !== 'WAITING_CHECKIN') continue;
      const point = circles.place('desk-' + desk.id, desk.getStaffPosition(), 0, 1.5);
      if (point) this.deskSpots.set(desk.id, point);
    }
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
    this.demandRefresh -= deltaTime;
    if (this.demand && this.demandRefresh <= 0) {
      this.refreshDemandCapacity();
      this.demandInterval = this.getSpawnInterval();
      this.demandRefresh = 1;
    }
    const interval = this.demand ? this.demandInterval : this.getSpawnInterval();
    const arrivalTime = this.isOpen ? deltaTime * this.arrivalRate : 0;
    this.spawnTimer += arrivalTime;
    if (this.isOpen) this.demand?.tick(arrivalTime, interval);
    if (this.isOpen && this.spawnTimer >= interval * (this.demand ? 1.6 : 1)) {
      this.spawnTimer = 0; void this.trySpawnCustomer();
    }
    const crowd = new Map<string, number>();
    const area = (customer: Customer) => {
      const { x, z } = customer.group.position;
      return Math.floor(x / 3) + ',' + Math.floor(z / 3);
    };
    for (const guest of this.customers.values()) {
      const key = area(guest);
      crowd.set(key, (crowd.get(key) ?? 0) + 1);
    }
    for (const customer of this.customers.values()) {
      const queued = customer.state === 'WALKING_TO_RECEPTION' || customer.state === 'WAITING_CHECKIN';
      if (queued && customer.targetDesk && !customer.targetDesk.group.visible) {
        if (customer.isVip) {
          this.removeFromCounter(customer, customer.targetDesk);
          customer.targetDesk = undefined;
          customer.waitingForReception = true;
          customer.state = 'WAITING_FOR_RECEPTION';
          this.arrivals.unshift(customer);
        }
        continue;
      }
      this.updateNeeds(customer, deltaTime, (crowd.get(area(customer)) ?? 1) - 1);
      customer.onlineRate = this.onlineSessionRate;
      customer.facilityServerRate = this.facilityServerRate;
      if (this.background) {
        customer.update(deltaTime, blocked, 0, true);
      } else {
        this.bounds.center.copy(customer.group.position).y += 1;
        const visible = !camera || this.view.intersectsSphere(this.bounds);
        customer.group.visible = visible;
        // Only sample small distant poses less frequently. Movement, queues,
        // service timers and seat transitions still advance on every frame.
        const stationary = customer.state === 'GAMING' || customer.state === 'WAITING_CHECKIN' ||
          customer.state === 'WAITING_PC' || customer.state === 'WAITING_FOR_RECEPTION' ||
          customer.state === 'WAITING_REFRESHMENT';
        const distant = optimizePerspective && visible && camera instanceof THREE.PerspectiveCamera &&
          camera.position.distanceToSquared(this.bounds.center) > 144;
        const interval = (overview || distant) && stationary ? 1 / 15 : reduced || distant ? 1 / 30 : 0;
        customer.update(deltaTime, blocked, visible ? interval : .2, freezeGuestPoses);
      }
      if (customer.state === 'WAITING_CHECKIN' || customer.waitingForReception || customer.waitingForPc) {
        const waited = (this.waitTimers.get(customer.id) ?? 0) + deltaTime * (this.workforce?.patienceRate(customer.group.position) ?? 1);
        this.waitTimers.set(customer.id, waited);
        this.waitTotals.set(customer.id, (this.waitTotals.get(customer.id) ?? 0) + deltaTime);
        if (customer.isVip && waited > VIP_RULES.receptionTimeout && this.vipVisit && !customer.facility) {
          // A full or unstaffed queue can still accept a sponsorship at the lobby.
          const desk = customer.targetDesk ?? this.placementSystem.receptionDesk;
          if (desk) {
            if (customer.targetDesk) this.removeFromCounter(customer, desk);
            customer.waitingForReception = false;
            this.vipVisit.counter = desk.id;
            this.vipVisit.phase = 'tour';
            this.recordWait(customer);
            if (!this.nextVipActivity(customer, this.vipVisit)) customer.leave();
          }
        } else if (!customer.isVip && waited > this.patienceLimit(customer)) {
          const visit = this.visits.get(customer);
          if (visit) visit.cause = customer.waitingForPc ? 'PC wait' : 'Reception wait';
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
    let manualDeskId: string | undefined;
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
      const marker = this.deskSpots.get(desk.id);
      const playerServes = counter === desk && (!receptionist || (
        !!marker && !this.player.moving && this.player.group.position.distanceToSquared(marker) <= .51 ** 2));
      if (!playerServes && !receptionist) continue;
      if (playerServes) {
        manualDeskId = desk.id;
        this.playerCheckingIn = true;
        this.player.group.rotation.y = desk.group.rotation.y;
      }
      const cashierSpeed = this.receptionOnline && receptionist ? this.getCashierMultiplier(desk) : 1;
      timer.elapsed += deltaTime * cashierSpeed * (playerServes ? this.player.operationSpeed : 1);
      const progress = timer.elapsed * desk.currentTier.checkInMultiplier / BASE_CHECK_IN_SECONDS;
      this.counterProgress.set(desk.id, Math.min(1,progress));
      if (playerServes) circles.mark('desk-' + desk.id, progress >= 1);
      if (progress < 1) continue;
      if (!playerServes) this.workforce?.checkedIn(desk);
      head.serviceBonus = (desk.currentTier.level - 1) + (receptionist || counter === desk ? 5 : 0) +
        ((this.waitTotals.get(head.id) ?? 0) <= 8 ? 5 : 0);
      if (head === this.vipGuest && this.vipVisit) {
        const visit = this.vipVisit;
        visit.phase = 'tour';
        visit.counter = desk.id;
        this.recordWait(head);
        this.removeFromCounter(head, desk);
        if (!this.nextVipActivity(head, visit)) head.leave();
        continue;
      }
      head.waitingForPc = true;
      head.state = 'WAITING_PC';
      this.onCheckedIn?.(!!playerServes);
      if (playerServes) this.playerCheckIns.add(head);
      this.pending.push(head);
      this.serviceTimers.delete(desk.id);
      this.onFloatingText?.('Checked in', desk.group.position, '#50f2cf');
    }
    for (const guest of [...this.pending]) {
      const desk = guest.targetDesk;
      const staffed = desk && this.receptionOnline && this.receptionHasPower(desk.id) && this.workforce?.receptionistAt(desk);
      if (!this.playerCheckIns.has(guest) && !staffed) continue;
      const stations = [...this.placementSystem.stations.values()].filter(station => !station.premium && this.available(station));
      if (!stations.length) break;
      this.rotateChoices('pc', stations);
      if (guest.wantsPerformance) stations.sort((a,b) => Number(this.hasPerformancePart(b.id))-Number(this.hasPerformancePart(a.id)));
      const assigned = stations.find(station => this.dispatchGuest(guest, station));
      if (assigned) this.lastAssigned.set('pc', assigned.id);
    }
    const openPc = [...this.placementSystem.stations.values()].some(station => !station.premium && this.available(station));
    for (const customer of this.pending) {
      if (customer.state !== 'WAITING_PC' || !customer.targetDesk || (openPc && customer === this.pending[0])) continue;
      const sofa = [...this.placementSystem.facilities.values()].find(f => f.type === 'sofa' && customer.visitFacility(f));
      if (sofa) this.removeFromCounter(customer, customer.targetDesk);
    }
    const manualPosition = this.player.enabled && this.player.onDuty && !this.playerCheckingIn && !this.player.moving
      ? this.player.group.position : undefined;
    const work = this.operations.update(deltaTime, this.placementSystem, manualPosition, this.workforce, true, this.player.operationSpeed);
    this.handProgress = this.playerCheckingIn && manualDeskId ? this.counterProgress.get(manualDeskId) : work?.progress;
    this.handScreen = manualDeskId ? this.placementSystem.receptionDesks.get(manualDeskId)?.checkInScreen : undefined;
    if (this.player.enabled) this.player.animate(deltaTime, this.playerCheckingIn, work);
    if (this.workforce) {
      const staffProgress = manualDeskId ? new Map(this.counterProgress) : this.counterProgress;
      if (manualDeskId) staffProgress.delete(manualDeskId);
      this.workforce.update(deltaTime, staffProgress, this.isOpen);
    }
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
    if (this.spawning || !this.isOpen || !this.admitPhysicalGuest() || (this.demand && !this.demand.take())) return;
    this.spawning = true;
    try { await this.spawnCustomer(); }
    catch (error) { console.warn('An original customer could not be prepared; arrival will retry.', error); }
    finally { this.spawning = false; }
  }

  private async spawnCustomer(): Promise<void> {
    if (!this.placementSystem.facilities.size && !(this.placementSystem.stations.size && this.placementSystem.receptionDesks.size)) {
      if (this.demand) this.recordTurnaway('No services available');
      return;
    }
    const x = Math.random() > .5 ? NAVIGATION.spawnLeft : NAVIGATION.spawnRight;
    const epoch = this.admissionEpoch;
    const customer = await this.createCustomer('cust', new THREE.Vector3(x, .04, NAVIGATION.sidewalkZ));
    if (epoch !== this.admissionEpoch || !this.admitPhysicalGuest()) { customer.dispose(); return; }
    this.walkToEntrance(customer);
  }

  // Mode menu only. Stage models off-scene, then release all guests on one simulation frame.
  public async spawnCrowd(count: 20 | 50 | 100): Promise<void> {
    if (!this.isOpen) throw new Error('Open the lounge first.');
    const epoch = this.admissionEpoch;
    const guests: Customer[] = [];
    try {
      for (let i = 0; i < count; i++) {
        if (i && i % 2 === 0) await new Promise(requestAnimationFrame);
        if (epoch !== this.admissionEpoch) throw new Error('Lounge changed. Arrival cancelled.');
        // Three lanes keep the largest wave inside the sidewalk bounds.
        const slot = Math.floor(i / 2);
        const distance = (slot % 17) * .55;
        const lane = [0, -.54, .54][Math.floor(slot / 17)];
        const x = i % 2 ? NAVIGATION.spawnRight + distance : NAVIGATION.spawnLeft - distance;
        guests.push(await this.createCustomer('crowd', new THREE.Vector3(x, .04, NAVIGATION.sidewalkZ + lane)));
      }
      if (epoch !== this.admissionEpoch) throw new Error('Lounge changed. Arrival cancelled.');
    } catch (error) {
      for (const guest of guests) guest.dispose();
      throw error;
    }
    for (const guest of guests) this.walkToEntrance(guest);
  }

  public async spawnBusPassenger(index: number): Promise<void> {
    if (this.demand) {
      if (!this.reservedPassengers) return;
      this.reservedPassengers--;
    }
    if (!this.isOpen || !this.admitPhysicalGuest()) return;
    const epoch = this.admissionEpoch;
    const curb = new THREE.Vector3(NAVIGATION.busX - 1.55, .04, 19.12);
    const customer = await this.createCustomer('bus', curb);
    if (epoch !== this.admissionEpoch || !this.admitPhysicalGuest()) { customer.dispose(); return; }
    const laneX = NAVIGATION.doorX + (index % 2 === 0 ? -.4 : .4);
    this.walkToEntrance(customer, [
      new THREE.Vector3(laneX, 0, curb.z),
      new THREE.Vector3(laneX, 0, NAVIGATION.sidewalkZ),
    ]);
  }

  private walkToEntrance(customer: Customer, route: THREE.Vector3[] = []): void {
    if (customer.id.startsWith('cust') || customer.id.startsWith('bus')) this.onArrival?.();
    customer.setWaypoints([
      ...route,
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.sidewalkZ),
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.doorZ),
      new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.insideZ),
    ], 'WALKING_TO_ENTRANCE');
    customer.onEntranceReached = () => {
      customer.waitingForReception = true;
      if (customer.isVip) this.arrivals.unshift(customer);
      else this.arrivals.push(customer);
      this.admitArrivals(false);
    };
    this.addCustomer(customer);
  }

  private admitArrivals(moveWaitingGuests = true): void {
    // Available activities have independent admission. Walk this list in arrival
    // order so a later visitor cannot take the same service from an earlier one.
    const waitingActivities = new Set<string>();
    for (let index = 0; index < this.arrivals.length;) {
      const guest = this.arrivals[index];
      const profile = this.visits.get(guest)?.profile;
      if (!guest.waitingForReception || !profile || profile.activity === 'pc' ||
          waitingActivities.has(profile.activity)) { index++; continue; }
      if (guest.facility) guest.standForReception();
      if (guest.facility || !this.matchActivity(guest, profile.activity, profile.budget)) {
        waitingActivities.add(profile.activity);
        index++;
        continue;
      }
      this.recordAdmission(guest);
      guest.waitingForReception = false;
      this.waitingSpots.delete(guest.id);
      this.arrivals.splice(index, 1);
    }
    while (this.arrivals.length && !this.arrivals[0].waitingForReception) {
      this.waitingSpots.delete(this.arrivals.shift()!.id);
    }
    const hasReception = this.placementSystem.stations.size > 0 && this.placementSystem.receptionDesks.size > 0;
    while (true) {
      const index = this.arrivals.findIndex(guest => {
        const profile = this.visits.get(guest)?.profile;
        return guest.waitingForReception && (!profile?.activities || (hasReception && profile.activity === 'pc') || guest.isVip);
      });
      if (index < 0) break;
      const guest = this.arrivals[index];
      if (guest.facility) {
        if (this.receptionSlot(guest, guest.facility.getApproachPosition())) guest.standForReception();
        if (guest.facility) break;
      }
      if (!((hasReception || guest.isVip) ? this.assignVisit(guest) : this.assignAmenity(guest))) break;
      this.recordAdmission(guest);
      guest.waitingForReception = false;
      this.waitingSpots.delete(guest.id);
      this.arrivals.splice(index, 1);
      while (this.arrivals.length && !this.arrivals[0].waitingForReception) {
        this.waitingSpots.delete(this.arrivals.shift()!.id);
      }
    }
    if (!moveWaitingGuests || !this.arrivals.length) return;
    // Only static geometry is shared during this synchronous sweep. Seat and spot
    // reservations still change immediately in arrival order.
    let snapshot: ReturnType<CollisionSystem['createNavigationQuery']> | undefined;
    let points: THREE.Vector3[] = [];
    const sofas = [...this.placementSystem.facilities.values()].filter(facility => {
      const { x, z } = facility.group.position;
      return facility.type === 'sofa' && (!this.zonedWaitingRoom || (x > 2.55 && x < 8 && z > 2.9 && z < 8));
    });
    for (const guest of this.arrivals) {
      if (!guest.waitingForReception || guest.state !== 'WAITING_FOR_RECEPTION' || guest.facility) continue;
      const preferred = this.visits.get(guest)?.profile;
      const seated = !guest.isVip && (!preferred?.activities || preferred.activity === 'pc') &&
        sofas.some(facility => guest.visitFacility(facility));
      if (seated) {
        this.waitingSpots.delete(guest.id);
        continue;
      }
      const spot = this.waitingSpots.get(guest.id);
      if (spot && --spot.pause > 0) continue;
      if (!snapshot) {
        const query = this.collisionSystem.createNavigationQuery(NAVIGATION_RADIUS);
        snapshot = query;
        points = (this.zonedWaitingRoom ? this.zonedPoints : this.lobbyPoints).filter(p => !query(p, p));
      }
      this.roamWaitingRoom(guest, points, snapshot);
    }
  }

  private roamWaitingRoom(guest: Customer, points: THREE.Vector3[],
    snapshot: ReturnType<CollisionSystem['createNavigationQuery']>): void {
    const start = guest.group.position;
    const available = points.filter(point => {
      if (point.distanceToSquared(start) < .35) return false;
      for (const spot of this.waitingSpots.values()) {
        if (spot.point.distanceToSquared(point) < .56) return false;
      }
      return true;
    });
    for (const point of available.sort((a, b) => a.distanceToSquared(start) - b.distanceToSquared(start))) {
      const route = guest.pathTo(point, start, snapshot);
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
    this.loadingGuests++;
    this.building.add(customer);
    try { await customer.build(position, undefined, this.background); }
    finally { this.loadingGuests--; this.building.delete(customer); }
    return customer;
  }

  private receptionSlot(customer: Customer, start = customer.group.position) {
    let bestDesk: ReceptionDesk | undefined;
    let deskRoute: THREE.Vector3[] = [];
    let shortestQueue = Infinity, shortestWalk = Infinity;
    if (customer.isVip || this.placementSystem.stations.size) {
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

  private patienceLimit(customer: Customer): number {
    const seating = customer.facility?.type === 'sofa' ? customer.facility.currentTier.level - 1 : 0;
    const limit = (this.visits.get(customer)?.profile?.patience ?? 60) + seating * BALANCE.extraPatience;
    return customer.needs.mood === 'Angry' ? limit * .75 : limit;
  }

  private updateNeeds(customer: Customer, seconds: number, crowd: number): void {
    if (['SPAWNING', 'DESPAWNED', 'LEAVING', 'WALKING_TO_ENTRANCE', 'WALKING_TO_BIN', 'USING_BIN'].includes(customer.state)) return;
    const station = customer.assignedStation, machine = customer.facility;
    const poweredOff = station?.powerAvailable === false || machine?.powerAvailable === false;
    const facilityIssue = machine?.inUse && (machine.type === 'arcade' || machine.type === 'vr') &&
      serverUnitsFor(machine.type, machine.currentTier.level) > 0 && this.facilityServerRate < 1;
    const onlineIssue = customer.state === 'GAMING' && customer.onlineGame && this.onlineSessionRate < 1;
    const pcHot = station ? this.isPcHot(station.id) : !!machine && this.isPcHot(machine.id);
    const disruption = Math.max(poweredOff ? 35 : 0,
      onlineIssue || facilityIssue ? (Math.min(this.onlineSessionRate, this.facilityServerRate) < .7 ? 25 : 5) : 0,
      pcHot ? 10 : 0,
      station?.needsService || machine?.needsService ? 25 : 0,
      machine?.waterAvailable === false ? 10 : 0);
    const visit = this.visits.get(customer);
    if (visit && disruption && (station || machine)) {
      const cause = poweredOff ? 'Power interruption' : facilityIssue ? 'Server interruption' : onlineIssue ? 'Online service interruption'
        : pcHot ? 'PC cooling shortage' : machine?.waterAvailable === false ? 'Water unavailable' : 'Equipment service';
      if (!visit.cause) visit.cause = cause;
      else if (cause !== visit.cause && !visit.secondary) visit.secondary = cause;
    }
    const wait = this.waitTotals.get(customer.id) ?? Number(customer.group.userData.waitSeconds ?? 0);
    const experience = machine && !disruption ? (machine.currentTier.level - 1) * BALANCE.comfort +
      (machine.type === 'vr' ? machine.vrSatisfaction : 0) : 0;
    const baseline = 88 - this.waterComfortPenalty + this.plantComfort + experience - Math.min(20, wait * .5) - Math.min(20, (this.workforce?.litter.length ?? 0) * 2) -
      (this.economySystem.business.priceMultiplier - 1) * 50 +
      (station ? Math.min(10, station.getSatisfactionScore() / 10) : 0);
    customer.needs.update(seconds, { baseline, tooHot: this.isPersonHot(customer.id), crowd, disruption,
      serviceBonus: customer.serviceBonus + (customer.state === 'GAMING' && !disruption ? 5 : machine?.type === 'sofa' ? 5 : 0) });
    if (customer.state !== 'WAITING_REFRESHMENT') return;
    customer.refreshmentWait += seconds;
    if (!this.isOpen || customer.refreshmentWait >= 8) {
      if (this.isOpen) {
        this.onFloatingText?.('Refreshment unavailable', customer.group.position, '#ffbb91');
        if (visit && customer.needs.preferredProduct(90)) {
          if (visit.cause) visit.secondary ??= 'Refreshment unavailable';
          else visit.cause = 'Refreshment unavailable';
        }
      }
      customer.leave();
    } else if (Math.floor(customer.refreshmentWait / 2) !== Math.floor((customer.refreshmentWait - seconds) / 2)) {
      const choices = customer.needs.refreshmentChoices();
      if (visit && choices.length) visit.refreshment = choices[0];
      choices.some(product => this.findRefreshment(customer, product));
    }
  }

  private findRefreshment(customer: Customer, product: VendingProduct): boolean {
    return [...this.placementSystem.facilities.values()].some(machine =>
      machine.type === 'vending' && machine.vendingProduct === product && !customer.failedVendors.has(machine.id) &&
      customer.visitFacility(machine));
  }

  private readonly lastAssigned = new Map<GuestActivity, string>();

  private rotateChoices(activity: GuestActivity, choices: { id: string }[]): void {
    if (choices.length < 2) return;
    const last = this.lastAssigned.get(activity);
    const offset = last ? choices.findIndex(choice => choice.id === last) + 1 : 0;
    if (offset && offset < choices.length) choices.push(...choices.splice(0, offset));
  }

  private matchActivity(guest: Customer, activity: GuestActivity, budget: number) {
    if (activity === 'console' || activity === 'stream') {
      const stations = [...this.placementSystem.stations.values()].filter(station => station.premium?.kind === activity &&
        station.getHourlyRevenue() * guest.gamingDuration / SECONDS_PER_GAME_HOUR * this.economySystem.business.priceMultiplier <= budget);
      this.rotateChoices(activity, stations);
      const assigned = stations.find(station => this.dispatchGuest(guest, station));
      if (assigned) this.lastAssigned.set(activity, assigned.id);
      return !!assigned;
    }
    const choices = [...this.placementSystem.facilities.values()].filter(f => (activity === 'arcade' ? f.type === 'arcade' && !f.sport :
      f.sport?.kind === activity || f.type === activity) &&
      !(f.type === 'sofa' && f.gridX === WAITING_SOFA.gridX && f.gridZ === WAITING_SOFA.gridZ) &&
      f.payment * this.economySystem.business.priceMultiplier <= budget);
    const partner = choices.find(f => f.sport?.paired && f.reservedBy && !f.partner);
    if (partner && guest.visitFacility(partner)) return true;
    this.rotateChoices(activity, choices);
    const assigned = choices.find(machine => guest.visitFacility(machine));
    if (assigned) this.lastAssigned.set(activity, assigned.id);
    return !!assigned;
  }

  private assignAmenity(customer: Customer, paidOnly = false): boolean {
    if (!paidOnly && customer.needs.refreshmentChoices().some(product => this.findRefreshment(customer, product))) return true;
    const facilities = [...this.placementSystem.facilities.values()].filter(f => f.type !== 'vending' && (!paidOnly || f.type !== 'sofa'));
    const partner = facilities.find(f => f.sport?.paired && f.reservedBy && !f.partner);
    if (partner && customer.visitFacility(partner)) return true;
    for (let offset = 0; offset < facilities.length; offset++) {
      const index = (this.nextFacility + offset) % facilities.length;
      const chosen = facilities[index];
      if (!customer.visitFacility(chosen)) continue;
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
    const profile = this.visits.get(customer)?.profile;
    customer.wantsPerformance = profile ? profile.quality >= 75 : ++this.requests % 3 === 0;
    customer.targetDeskId = bestDesk.id;
    customer.targetDesk = bestDesk;
    const queue = this.deskQueues.get(bestDesk.id) ?? [];
    queue.push(customer);
    this.deskQueues.set(bestDesk.id, queue);
    return true;
  }

  private addCustomer(customer: Customer): void {
    if (this.demand && this.demandRefresh <= 0) {
      this.refreshDemandCapacity();
      this.demandRefresh = 1;
    }
    const arrival = customer.isVip ? undefined : this.demand?.arriveVisit(this.economySystem.reputation);
    const profile = arrival?.profile;
    const totals = shiftVisits(this.operations.shift);
    totals.arrivals++;
    if (arrival?.returning) totals.returning++;
    const visit: Visit = { profile, paid: 0, completed: false, settled: false };
    this.visits.set(customer, visit);
    if (profile) customer.gamingDuration = profile.sessionSeconds;
    if (this.background) customer.unloadVisual();
    else if (!customer.group.children.length) void customer.restoreVisual().catch(error => console.warn('Guest model unavailable', error));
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
      const choices = customer.needs.refreshmentChoices();
      if (profile?.activities) return choices.some(product => this.findRefreshment(customer, product));
      if (choices.some(product => this.findRefreshment(customer, product))) return true;
      if (choices.some(product => customer.needs.need(product) >= 70)) {
        visit.refreshment = choices[0];
        customer.waitForRefreshment();
        return true;
      }
      this.nextArrivalUsesAmenity = !this.nextArrivalUsesAmenity;
      return this.nextArrivalUsesAmenity && this.assignAmenity(customer, true);
    };
    // Keep the facility departure hook so seated guests release their seat before exiting.
    if (profile?.activities) customer.onVipNext = () => false;
    customer.onVendingFailure = facility => {
      customer.failedVendors.add(facility.id);
      if (!this.isOpen) return false;
      if (this.findRefreshment(customer, facility.vendingProduct)) return true;
      if (customer.needs.need(facility.vendingProduct) < 70) return false;
      visit.refreshment = facility.vendingProduct;
      customer.waitForRefreshment();
      return true;
    };
    customer.onSofaFinished = () => {
      if (!customer.waitingForPc && !customer.waitingForReception) {
        visit.completed = true;
        if (customer.facility) this.economySystem.addReputation(customer.facility.rewards().popularity);
      }
      waste('wrapper',customer.facility?.getApproachPosition());
      this.operations.shift.served++; this.recordWait(customer);
    };
    // Revenue callback
    customer.onPayment = (amount, worldPos) => {
      const vip = this.useVIPInvitation();
      amount *= customer.libraryBonus;
      amount = this.economySystem.revenue(vip ? amount * 2 : amount, 'pc', customer.needs.satisfaction, false, false,
        customer.targetDeskId ?? this.placementSystem.receptionDesk?.id ?? 'front', customer.assignedStation?.id);
      if (customer.sessionDeliveredFully && customer.assignedStation) {
        this.economySystem.addReputation(customer.assignedStation.balance.popularity);
      }
      if (customer.gameId && customer.sessionDeliveredFully) {
        this.onGameCompleted?.(customer.gameId, customer.needs.satisfaction >= 70 ? customer.gamePopularity : 0);
      }
      visit.paid += amount;
      visit.completed = true;
      this.operations.shift.pc += amount;
      this.operations.shift.served++;
      this.onCustomerServed?.();
      if (this.onFloatingText) {
        this.onFloatingText(`+$${amount} ${vip ? 'VIP' : '💵'}`, worldPos, '#10b981');
      }
    };
    customer.onFacilityPayment = (amount, facility) => {
      const source = facility.type === 'vr' ? 'vr' : facility.type === 'arcade' ? 'arcade' : 'vending';
      const vip = this.useVIPInvitation();
      this.economySystem.addReputation(facility.rewards().popularity);
      const snack = source === 'vending' && facility.vendingProduct === 'food';
      if (source === 'vending') customer.needs.serve(facility.vendingProduct, facility.currentTier.level);
      amount = this.economySystem.revenue(vip ? amount * 2 : amount, snack ? 'foodVending' : source,
        customer.needs.satisfaction + (source === 'vr' ? facility.vrSatisfaction : source === 'vending' && facility.currentTier.level >= 4 ? 5 : 0),
        source === 'vending', false, facility.id, facility.id);
      visit.paid += amount;
      visit.completed = true;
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
        visit.cause = 'Route unavailable';
        this.recordWait(cust);
      }
      if (profile?.activities) cust.releaseStation();
      cust.leave();
    };

    // Removal callback
    customer.onFinished = (cust) => {
      this.settleVisit(cust);
      if (cust === this.vipGuest) {
        this.vipGuest = undefined;
        this.vipVisit = undefined;
        this.vipDeparted?.();
        this.vipDeparted = undefined;
      }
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
