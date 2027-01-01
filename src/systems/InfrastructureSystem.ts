import { GAME_ZONE, INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { InfrastructureProviderKind, InfrastructureResource } from '../data/infrastructure.ts';
import { drawWater, tankCapacity, WATER_PRICE_PER_LITRE, waterStock } from './GameZoneWater.ts';

export interface InfrastructureProvider {
  id: string;
  kind: InfrastructureProviderKind;
  tier: number;
  condition: number;
  commissionedOrder: number;
  position: { x: number; z: number };
  waterLitres?: number;
  mount?: number;
}

export interface InfrastructureState {
  version: 1;
  propertyId: typeof GAME_ZONE;
  providers: InfrastructureProvider[];
  commissionedConsumers?: string[];
  utilityFloorExtension?: number;
  waterRefilling?: boolean;
  ispTier?: number;
}

export interface ResourceRequest {
  id: string;
  demand: number;
  /** Lower numbers are served first. */
  priority: number;
  commissionedOrder: number;
}

export interface ResourceAllocation {
  requested: number;
  allocated: number;
  utilization: number | null;
  band: 'healthy' | 'warning' | 'overloaded' | 'critical';
  supplied: ReadonlyMap<string, number>;
}

export function newInfrastructureState(): InfrastructureState {
  return { version: 1, propertyId: GAME_ZONE, providers: [] };
}

export function validateInfrastructure(state: InfrastructureState): void {
  if (!state || state.version !== 1 || state.propertyId !== GAME_ZONE || !Array.isArray(state.providers)) {
    throw new Error('Invalid or unsupported Game Zone infrastructure save.');
  }
  const ids = new Set<string>();
  const mounts = new Set<number>();
  const consumers = state.commissionedConsumers;
  if (state.ispTier !== undefined && (!Number.isInteger(state.ispTier) || state.ispTier < 1 || state.ispTier > 5)) {
    throw new Error('Invalid ISP plan.');
  }
  if (state.waterRefilling !== undefined && typeof state.waterRefilling !== 'boolean') throw new Error('Invalid water refill state.');
  if (state.utilityFloorExtension !== undefined && (!Number.isSafeInteger(state.utilityFloorExtension) ||
    state.utilityFloorExtension < 0 || state.utilityFloorExtension > 6)) throw new Error('Invalid utility floor extension.');
  if (consumers !== undefined && (!Array.isArray(consumers) || consumers.length > 10000 ||
    new Set(consumers).size !== consumers.length || consumers.some(id => typeof id !== 'string' || !/^[\w-]{1,150}$/.test(id)))) {
    throw new Error('Invalid Game Zone power commissioning order.');
  }
  const counts = new Map<InfrastructureProviderKind, number>();
  for (const provider of state.providers) {
    if (!provider || !Object.hasOwn(INFRASTRUCTURE_CATALOG, provider.kind) ||
      typeof provider.id !== 'string' || !/^[\w-]{1,150}$/.test(provider.id) || ids.has(provider.id) ||
      !Number.isSafeInteger(provider.tier) || provider.tier < 1 ||
      provider.tier > INFRASTRUCTURE_CATALOG[provider.kind].capacities.length ||
      !Number.isFinite(provider.condition) || provider.condition < 0 || provider.condition > 100 ||
      !Number.isSafeInteger(provider.commissionedOrder) || provider.commissionedOrder < 0 ||
      !Number.isFinite(provider.position?.x) || !Number.isFinite(provider.position?.z)) {
      throw new Error('Invalid Game Zone infrastructure provider.');
    }
    if (provider.waterLitres !== undefined && (provider.kind !== 'waterTank' ||
      !Number.isFinite(provider.waterLitres) || provider.waterLitres < 0 ||
      provider.waterLitres > tankCapacity(provider.tier))) throw new Error('Invalid stored water.');
    if (provider.kind === 'airConditioner') {
      const mount = provider.mount;
      if (mount === undefined || !Number.isInteger(mount) || mount < 0 ||
        mount >= INFRASTRUCTURE_CATALOG.airConditioner.maxUnits || mounts.has(mount)) throw new Error('Invalid AC mount.');
      mounts.add(mount);
    }
    const count = (counts.get(provider.kind) ?? 0) + 1;
    if (count > INFRASTRUCTURE_CATALOG[provider.kind].maxUnits) {
      throw new Error('Too many Game Zone infrastructure providers of one kind.');
    }
    counts.set(provider.kind, count);
    ids.add(provider.id);
  }
}

export function allocateResource(capacity: number, requests: readonly ResourceRequest[]): ResourceAllocation {
  if (!Number.isFinite(capacity) || capacity < 0) throw new Error('Invalid resource capacity.');
  const supplied = new Map<string, number>();
  let requested = 0;
  let remaining = capacity;
  const ordered = [...requests].sort((a, b) => a.priority - b.priority ||
    a.commissionedOrder - b.commissionedOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const request of ordered) {
    if (!request.id || supplied.has(request.id) || !Number.isFinite(request.demand) || request.demand < 0 ||
      !Number.isSafeInteger(request.priority) || request.priority < 0 ||
      !Number.isSafeInteger(request.commissionedOrder) || request.commissionedOrder < 0) {
      throw new Error('Invalid resource request.');
    }
    requested += request.demand;
    if (!Number.isFinite(requested)) throw new Error('Invalid total resource demand.');
    const demand = request.demand <= remaining || request.demand - remaining <=
      Number.EPSILON * Math.max(capacity, request.demand) * 4 ? Math.min(request.demand, remaining) : 0;
    supplied.set(request.id, demand);
    remaining -= demand;
  }
  const utilization = capacity > 0 ? Math.min(Number.MAX_VALUE, requested / capacity) : requested > 0 ? null : 0;
  const band = utilization === null || utilization >= 1.2 ? 'critical'
    : utilization > 1 + Number.EPSILON * 4 ? 'overloaded' : utilization >= .8 ? 'warning' : 'healthy';
  return { requested, allocated: capacity - remaining, utilization, band, supplied };
}

export class InfrastructureSystem {
  private state: InfrastructureState;

  constructor(state = newInfrastructureState()) {
    validateInfrastructure(state);
    this.state = structuredClone(state);
  }

  snapshot(): InfrastructureState {
    return structuredClone(this.state);
  }

  commit(state: InfrastructureState, persist: (state: InfrastructureState) => boolean): boolean {
    validateInfrastructure(state);
    const draft = structuredClone(state);
    if (!persist(draft)) return false;
    this.state = draft;
    return true;
  }

  wearGenerators(amount: number): void {
    for (const provider of this.state.providers) if (provider.kind === 'generator') {
      provider.condition = Math.max(0, provider.condition - amount);
    }
  }

  wearEquipment(kind: 'network' | 'server' | 'airConditioner', amount: number): void {
    for (const provider of this.state.providers) if (provider.kind === kind) {
      provider.condition = Math.max(0, provider.condition - amount / (1 + (provider.tier - 1) * .18));
    }
  }

  get waterLitres(): number {
    return waterStock(this.state.providers).litres;
  }

  drawLoungeWater(rate: number, gameHours: number, availableFlow: number): number {
    if (rate <= 0 || gameHours <= 0 || availableFlow <= 0) return 0;
    const amount = Math.min(rate * gameHours, availableFlow, this.waterLitres);
    return amount > 0 && this.consumeWater(amount) ? amount : 0;
  }

  consumeWater(amount: number): boolean {
    const { tanks, litres, capacity } = waterStock(this.state.providers);
    if (drawWater(capacity, litres, amount, amount).unmetLitres > 0) return false;
    let remaining = amount;
    for (const tank of tanks) {
      const taken = Math.min(remaining, tank.waterLitres ?? 0);
      tank.waterLitres = (tank.waterLitres ?? 0) - taken;
      remaining -= taken;
      if (remaining <= 0) break;
    }
    return true;
  }

  refillWater(cash: number, charge: (amount: number) => boolean): boolean {
    const { tanks, litres, capacity } = waterStock(this.state.providers);
    const delivered = Math.min(capacity - litres, Math.floor(cash / WATER_PRICE_PER_LITRE));
    if (delivered < 1 || !charge(delivered * WATER_PRICE_PER_LITRE)) return false;
    let remaining = delivered;
    for (const tank of tanks) {
      const amount = Math.min(remaining, tankCapacity(tank.tier) - (tank.waterLitres ?? 0));
      tank.waterLitres = (tank.waterLitres ?? 0) + amount;
      remaining -= amount;
      if (remaining <= 0) break;
    }
    delete this.state.waterRefilling;
    return true;
  }

  orderConsumers(ids: string[]): Map<string, number> {
    const known = new Set(this.state.commissionedConsumers);
    for (const id of ids) known.add(id);
    this.state.commissionedConsumers = [...known];
    return new Map([...known].map((id, index) => [id, index]));
  }

  installedCapacity(resource: InfrastructureResource): number {
    return this.state.providers.reduce((capacity, provider) => {
      const entry = INFRASTRUCTURE_CATALOG[provider.kind];
      return entry.resource === resource ? capacity + entry.capacities[provider.tier - 1] : capacity;
    }, 0);
  }
}
