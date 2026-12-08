import { GAME_ZONE, INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { InfrastructureProviderKind, InfrastructureResource } from '../data/infrastructure.ts';

export interface InfrastructureProvider {
  id: string;
  kind: InfrastructureProviderKind;
  tier: number;
  condition: number;
  commissionedOrder: number;
  position: { x: number; z: number };
}

export interface InfrastructureState {
  version: 1;
  propertyId: typeof GAME_ZONE;
  providers: InfrastructureProvider[];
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
  private readonly state: InfrastructureState;

  constructor(state = newInfrastructureState()) {
    validateInfrastructure(state);
    this.state = structuredClone(state);
  }

  snapshot(): InfrastructureState {
    return structuredClone(this.state);
  }

  installedCapacity(resource: InfrastructureResource): number {
    return this.state.providers.reduce((capacity, provider) => {
      const entry = INFRASTRUCTURE_CATALOG[provider.kind];
      return entry.resource === resource ? capacity + entry.capacities[provider.tier - 1] : capacity;
    }, 0);
  }
}
