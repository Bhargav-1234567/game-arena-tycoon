import { validVip, type VipState } from '../data/Vip.ts';
import { premiumParts } from '../data/PremiumStation.ts';
import type { PremiumStation } from '../data/PremiumStation.ts';
import { vendingTier, type VendingProduct } from '../data/vending.ts';
import { validateInfrastructure } from '../systems/InfrastructureSystem.ts';
import type { InfrastructureState } from '../systems/InfrastructureSystem.ts';
import { PC_SESSIONS_BEFORE_SERVICE } from '../data/simulation.ts';
import { MAX_HIRED_RECEPTIONISTS } from '../data/employees.ts';
import { recreationSlots } from '../data/Recreation.ts';
import { VR_EQUIPMENT, VR_MAX_SYSTEMS, vrBaySlot } from '../data/VRRoom.ts';
import { MAX_LOUNGE_EXPANSIONS, MAX_RECEPTION_COUNTERS } from '../data/world-layout.ts';
import { validateBusiness } from '../systems/EconomySystem.ts';
import type { BusinessState } from '../systems/EconomySystem.ts';
import { STAFF_ROLES, validateWorkforce } from '../data/employees.ts';
import type { SavedWorkforce } from '../data/employees.ts';
import type { ShiftResult } from '../systems/LoungeOperations.ts';
import { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import type { WorkshopState } from '../systems/WorkshopSystem.ts';
import { NeighborhoodSystem } from '../systems/NeighborhoodSystem.ts';
import type { NeighborhoodState } from '../systems/NeighborhoodSystem.ts';
import { MAX_PLAYER_POWERUP_LEVEL, type PlayerPowerupLevels } from '../data/PlayerPowerups.ts';

export interface SavedStationData {
  id: string;
  gridX: number;
  gridZ: number;
  rotationIndex: number;
  sessionsSinceService?: number;
  pcLevel: number;
  chairLevel: number;
  monitorLevel: number;
  deskLevel: number;
  keyboardLevel: number;
  mouseLevel: number;
  speakerLevel: number;
  headphoneLevel?: number;
  premium?: PremiumStation;
}

export interface SavedFacilityData {
  vrWing?: boolean;
  vrEquipment?: number[];
  salesSinceRefill?: number;
  vendingStock?: number;
  vendingProduct?: VendingProduct;
  playsSinceService?: number;
  id: string;
  itemId: string;
  gridX: number;
  gridZ: number;
  rotationIndex: number;
  level?: number;
}

export interface SavedStaffRoleData {
  id: string;
  hiredCount: number;
}

export interface SavedReceptionData {
  id: string;
  gridX: number;
  gridZ: number;
  rotationIndex: number;
  level: number;
}

export interface SavedObjectData {
  id: string;
  itemId: string;
  gridX: number;
  gridZ: number;
  rotationIndex: number;
}

export interface GameSaveState {
  purchaseUnlocks?: string[];
  infrastructure?: InfrastructureState;
  lobbyLayout?: 'zoned';
  loungeOpen?: boolean;
  offlineHourlyRate?: number;
  employeeRoomX?: number;
  studioLayout?: 'east';
  vip?: VipState;
  officeLevels?: number[];
  playerPowerups?: PlayerPowerupLevels;
  receptionWingSize?: number;
  business?: BusinessState;
  workforce?: SavedWorkforce;
  receptionist?: { x: number; z: number };
  shift?: ShiftResult;
  previousShift?: ShiftResult;
  version: number;
  timestamp: number;
  economy: {
    piles?: Record<string, number>;
    deposits?: Record<string, number>;
    cash: number;
    reputation: number;
    day: number;
    timeMinutes: number;
  };
  receptionLevel?: number;
  stations: SavedStationData[];
  facilities: SavedFacilityData[];
  staff: SavedStaffRoleData[];
  expansionCount?: number;
  receptions?: SavedReceptionData[];
  objects?: SavedObjectData[];
  workshop: WorkshopState;
  neighborhood?: NeighborhoodState;
}

const SAVE_KEY = 'gzt:' + (import.meta.env?.MODE ?? 'test') + (import.meta.env?.VITE_SAVE_NAMESPACE ? ':' + import.meta.env.VITE_SAVE_NAMESPACE : '') + ':save:2';

export class SaveManager {
  private static instance: SaveManager;

  private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  readonly key: string;
  private valid = true;
  private knownRaw: string | null | undefined;

  constructor(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage, key = SAVE_KEY) {
    this.storage = storage;
    this.key = key;
  }

  static switchProfile(profile?: string): void {
    const guest = localStorage.getItem(SAVE_KEY + ':guest');
    if (!guest || (profile && !/^account-[0-9a-f]{24}$/.test(profile))) throw new Error('Invalid profile.');
    localStorage.setItem(SAVE_KEY + ':active', profile ?? guest);
    location.reload();
  }

  public static getInstance(): SaveManager {
    if (!SaveManager.instance) {
      const preview = import.meta.env?.DEV && new URLSearchParams(location.search).get('layout-preview') === '1';
      const identity = SAVE_KEY + ':active';
      let id = localStorage.getItem(identity);
      if (!id) {
        id = 'GZ-' + crypto.randomUUID();
        localStorage.setItem(SAVE_KEY + ':guest', id);
        localStorage.setItem(identity, id);
      }
      SaveManager.instance = new SaveManager(localStorage, SAVE_KEY + ':' + id + (preview ? ':preview' : ''));
    }
    return SaveManager.instance;
  }

  public save(state: GameSaveState): boolean {
    try {
      validateSave(state);
      const previous = this.storage.getItem(this.key);
      if ((this.knownRaw !== undefined && previous !== this.knownRaw) || (this.knownRaw === undefined && previous !== null)) {
        throw new Error('Progress changed in another tab. Reload before saving.');
      }
      const serialized = JSON.stringify(state);
      if (previous && previous !== serialized) {
        if (!this.valid) throw new Error('Restore or explicitly reset this save.');
        this.storage.setItem(this.key + ':backup', previous);
      }
      this.storage.setItem(this.key, serialized);
      this.knownRaw = serialized;
      return true;
    } catch (e) {
      console.error('[SaveManager] Failed to save state:', e);
      return false;
    }
  }

  public load(): GameSaveState | null {
    const raw = this.storage.getItem(this.key);
    this.knownRaw = raw;
    this.valid = raw === null;
    if (raw === null) return null;
    const decoded = this.decode(raw);
    this.valid = true;
    return decoded;
  }

  private decode(raw: string): GameSaveState {
    const parsed = JSON.parse(raw) as GameSaveState;
    if (parsed?.version !== 2) throw new Error('Unsupported save version. Your existing save has been kept.');
    validateSave(parsed);
    return parsed;
  }

  exportSnapshot(): string {
    const raw = this.storage.getItem(this.key);
    if (!raw || raw !== this.knownRaw || !this.valid) throw new Error('Save current progress first.');
    if (this.decode(raw).workshop.store?.pendingOrder) throw new Error('Recover the pending order first.');
    return raw;
  }

  importSnapshot(snapshot: string, expected: string | null): void {
    const next = this.decode(snapshot);
    if (next.workshop.store?.pendingOrder) throw new Error('Incomplete payment in backup.');
    const current = this.storage.getItem(this.key);
    if (current !== expected || this.knownRaw !== expected) throw new Error('Progress changed. Compare saves again.');
    if (current && this.valid && this.decode(current).workshop.store?.pendingOrder) throw new Error('Resolve pending purchase first.');
    if (current) this.storage.setItem(this.key + ':recovery', current);
    this.storage.setItem(this.key, snapshot);
    this.storage.removeItem(this.key + ':backup');
    this.knownRaw = snapshot;
    this.valid = true;
  }

  restoreBackup(): void {
    const backup = this.storage.getItem(this.key + ':backup');
    if (!backup) throw new Error('No previous save available.');
    this.decode(backup);
    if (this.storage.getItem(this.key) !== this.knownRaw) throw new Error('Progress changed. Reload first.');
    if (this.knownRaw) this.storage.setItem(this.key + ':recovery', this.knownRaw);
    this.storage.setItem(this.key, backup);
    this.knownRaw = backup;
    this.valid = true;
  }

  public clear(): void {
    this.storage.removeItem(this.key + ':backup');
    this.storage.removeItem(this.key);
    this.knownRaw = null;
    this.valid = true;
  }

  public hasSave(): boolean {
    return this.storage.getItem(this.key) !== null;
  }
}

export function validateSave(state: GameSaveState): void {
  const whole = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
  const finite = (value: unknown, min: number, max: number): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,150}$/.test(value);
  const array = (value: unknown): value is unknown[] => Array.isArray(value) && value.length <= 10000;
  if (!state || state.version !== 2 || (state.lobbyLayout !== undefined && state.lobbyLayout !== 'zoned') ||
    (state.purchaseUnlocks !== undefined && (!array(state.purchaseUnlocks) || !state.purchaseUnlocks.every(identifier))) ||
    (state.loungeOpen !== undefined && typeof state.loungeOpen !== 'boolean') ||
    (state.offlineHourlyRate !== undefined && !finite(state.offlineHourlyRate, 0, Number.MAX_SAFE_INTEGER / 8)) ||
    (state.vip !== undefined && !validVip(state.vip)) ||
    (state.playerPowerups !== undefined && (!state.playerPowerups ||
      !whole(state.playerPowerups.operation, 1, MAX_PLAYER_POWERUP_LEVEL) ||
      !whole(state.playerPowerups.movement, 1, MAX_PLAYER_POWERUP_LEVEL))) ||
    (state.officeLevels !== undefined && (!Array.isArray(state.officeLevels) || state.officeLevels.length !== 7 ||
      state.officeLevels.some(level => !Number.isInteger(level) || level < 1 || level > 5))) ||
    (state.studioLayout !== undefined && state.studioLayout !== 'east') ||
    (state.employeeRoomX !== undefined && (!Number.isSafeInteger(state.employeeRoomX) || state.employeeRoomX < 8 || state.employeeRoomX > 17)) ||
    (state.receptionWingSize !== undefined && !whole(state.receptionWingSize, 1, MAX_RECEPTION_COUNTERS)) ||
    !finite(state.timestamp, 0, Number.MAX_SAFE_INTEGER) || !state.economy ||
    !finite(state.economy.cash, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER) || !finite(state.economy.reputation, 0, 100) ||
    !whole(state.economy.day, 1, Number.MAX_SAFE_INTEGER) || !finite(state.economy.timeMinutes, 0, 1440) ||
    !array(state.stations) || !array(state.facilities) || !array(state.staff) ||
    (state.receptions !== undefined && !array(state.receptions)) || (state.objects !== undefined && !array(state.objects)) ||
    (state.expansionCount !== undefined && !whole(state.expansionCount, 0, MAX_LOUNGE_EXPANSIONS))) {
    throw new Error('Invalid game save. Your existing save has been kept.');
  }
  for (const result of [state.shift, state.previousShift]) {
    if (result !== undefined && (!result || !whole(result.day, 1, state.economy.day) ||
      !finite(result.waitSeconds, 0, Number.MAX_SAFE_INTEGER) ||
      !finite(result.downtime ?? 0, 0, Number.MAX_SAFE_INTEGER) ||
      !finite(result.stockoutSeconds ?? 0, 0, Number.MAX_SAFE_INTEGER) ||
      !finite(result.peakPowerPercent ?? 0, 0, Number.MAX_SAFE_INTEGER) ||
      [result.wages ?? 0,result.jobs ?? 0,result.served,result.lost,result.waitSamples,result.pc,result.vending,result.arcade,result.vr ?? 0].some(v => !whole(v,0,Number.MAX_SAFE_INTEGER)))) throw new Error('Invalid shift totals.');
    const visits = result?.visits;
    if (visits !== undefined && (!visits ||
      [visits.arrivals, visits.admitted, visits.completed, visits.turnedAway, visits.returning, visits.happy, visits.neutral, visits.angry]
        .some(value => !whole(value, 0, Number.MAX_SAFE_INTEGER)) ||
      !finite(visits.satisfaction, 0, (visits.happy + visits.neutral + visits.angry) * 100) ||
      !visits.lossReasons || typeof visits.lossReasons !== 'object' || Array.isArray(visits.lossReasons) ||
      Object.keys(visits.lossReasons).length > 32 || Object.entries(visits.lossReasons).some(([reason, count]) =>
        !/^[A-Za-z ]{1,60}$/.test(reason) || !whole(count, 0, Number.MAX_SAFE_INTEGER)))) throw new Error('Invalid visit report.');
  }
  if (state.receptionist !== undefined && (!state.receptionist || !finite(state.receptionist.x,-100,100) ||
    !finite(state.receptionist.z,-100,100))) throw new Error('Invalid receptionist position.');
  const ids = new Set<string>();
  const placement = (entry: { id: string; gridX: number; gridZ: number; rotationIndex: number }) => {
    if (!entry || !identifier(entry.id) || ids.has(entry.id) || !finite(entry.gridX, -100, 100) ||
      !finite(entry.gridZ, -100, 100) || !whole(entry.rotationIndex, 0, 3)) throw new Error('Invalid saved placement.');
    ids.add(entry.id);
  };
  for (const station of state.stations) {
    placement(station);
    const premium = station.premium;
    if (premium !== undefined && (!premium || !['console', 'stream'].includes(premium.kind) ||
      !Array.isArray(premium.levels) || premium.levels.length !== premiumParts[premium.kind].length ||
      premium.levels.some(level => !whole(level, 1, 5)))) throw new Error('Invalid premium station equipment.');
    if (!whole(station.sessionsSinceService ?? 0,0,PC_SESSIONS_BEFORE_SERVICE)) throw new Error('Invalid PC condition.');
    if ([station.pcLevel, station.chairLevel, station.monitorLevel, station.deskLevel,
      station.keyboardLevel, station.mouseLevel, station.speakerLevel].some((level) => !whole(level, 1, 4)) ||
      (station.headphoneLevel !== undefined && !whole(station.headphoneLevel, 1, 4))) throw new Error('Invalid saved PC tier.');
  }
  for (const facility of state.facilities) {
    placement(facility);
    if (facility.vrEquipment !== undefined && (facility.itemId !== "vr" || !Array.isArray(facility.vrEquipment) ||
      facility.vrEquipment.length !== VR_EQUIPMENT.length || Array.from(facility.vrEquipment).some(level => !whole(level, 1, 5)))) throw new Error("Invalid VR equipment.");
    if (!whole(facility.salesSinceRefill ?? 0,0,2+2*(facility.level ?? 1)) ||
      !whole(facility.playsSinceService ?? 0,0,facility.itemId === 'vending' ? 100 : 3) ||
      (facility.vendingStock !== undefined && (facility.itemId !== 'vending' || !whole(facility.vendingStock, 0, vendingTier(facility.level ?? 1)?.stock ?? -1))) ||
      (facility.vendingProduct !== undefined && (facility.itemId !== 'vending' || !['drink', 'food'].includes(facility.vendingProduct)))) throw new Error('Invalid facility condition.');
    const slot = recreationSlots.get(facility.id);
    if (facility.id.startsWith('arcade_') && (!slot || facility.itemId !== 'arcade' ||
      (state.expansionCount ?? 0) < slot.stage || facility.gridX !== slot.x || facility.gridZ !== slot.z || facility.rotationIndex !== 0 ||
      state.economy.deposits?.[facility.id])) throw new Error('Invalid recreation slot.');
    if (!['sofa', 'vending', 'arcade', 'vr'].includes(facility.itemId) || !whole(facility.level ?? 1, 1, facility.itemId === 'sofa' ? 4 : 5) ||
      (facility.vrWing !== undefined && (typeof facility.vrWing !== 'boolean' || facility.itemId !== 'vr'))) throw new Error('Invalid saved facility.');
  }
  for (const ledger of [state.economy.piles, state.economy.deposits]) {
    if (ledger !== undefined && (!ledger || typeof ledger !== 'object' || Array.isArray(ledger) ||
      Object.entries(ledger).some(([key, value]) => !identifier(key) || !finite(value, 0, Number.MAX_SAFE_INTEGER)))) {
      throw new Error('Invalid physical cash ledger.');
    }
  }
  const vrSystems = state.facilities.filter((facility) => facility.vrWing);
  const matchesWing = (legacy: boolean | 'corner') => vrSystems.every((system, index) => {
    const { gridX, gridZ } = vrBaySlot(index, legacy);
    return system.gridX === gridX && system.gridZ === gridZ && system.rotationIndex === 0;
  });
  if (vrSystems.length > VR_MAX_SYSTEMS || (!matchesWing(false) && !matchesWing('corner') && !matchesWing(true))) throw new Error('Invalid VR Wing layout.');
  for (const desk of state.receptions ?? []) { placement(desk); if (!whole(desk.level, 1, 4)) throw new Error('Invalid saved reception tier.'); }
  for (const object of state.objects ?? []) { placement(object); if (!identifier(object.itemId)) throw new Error('Invalid saved object.'); }
  const roleIds = new Set<string>();
  for (const role of state.staff) {
    if (!role || roleIds.has(role.id) || !STAFF_ROLES.some(id => id === role.id) ||
      !whole(role.hiredCount, role.id === 'receptionist' ? 1 : 0,
        role.id === 'receptionist' ? MAX_HIRED_RECEPTIONISTS + 1 : role.id === 'collector' ? 1 : 2)) throw new Error('Invalid saved staff.');
    roleIds.add(role.id);
  }
  if (state.workforce !== undefined) validateWorkforce(state.workforce, state.staff);
  if (state.infrastructure !== undefined) validateInfrastructure(state.infrastructure);
  if (state.business !== undefined) {
    validateBusiness(state.business);
    if (state.business.today.day !== state.economy.day) throw new Error('Financial day mismatch.');
  }
  WorkshopSystem.validate(state.workshop);
  if (state.neighborhood !== undefined) NeighborhoodSystem.validate(state.neighborhood);
  const stationIds = new Set(state.stations.map((station) => station.id));
  if (state.workshop.parts.some((part) => part.stationId !== null && !stationIds.has(part.stationId))) throw new Error('A saved part refers to a missing PC.');
  if (state.workshop.gameLicenses?.some((copy) => copy.stationId !== null && !stationIds.has(copy.stationId))) {
    throw new Error('An installed game refers to a missing PC.');
  }
}
