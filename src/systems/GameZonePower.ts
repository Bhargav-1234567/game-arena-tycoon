import { generatorSlot } from '../entities/GeneratorModels.ts';
import { INFRASTRUCTURE_CATALOG, INFRASTRUCTURE_DEMAND, INFRASTRUCTURE_TIER_DEMAND } from '../data/infrastructure.ts';
import { allocateResource } from './InfrastructureSystem.ts';
import type { InfrastructureState, ResourceAllocation, ResourceRequest } from './InfrastructureSystem.ts';
import type { PlacementSystem } from './PlacementSystem.ts';

export interface PowerLoad extends Omit<ResourceRequest, 'demand'> {
  currentKw: number;
  peakKw: number;
}

export interface PowerForecast {
  installedKw: number;
  availableKw: number;
  peakKw: number;
  allocation: ResourceAllocation;
}

export function forecastGameZonePower(state: InfrastructureState, loads: readonly PowerLoad[]): PowerForecast {
  const capacities: readonly number[] = INFRASTRUCTURE_CATALOG.generator.capacities;
  let installedKw = 0;
  let availableKw = 0;
  for (const provider of state.providers) {
    if (provider.kind !== 'generator') continue;
    const capacity = capacities[provider.tier - 1];
    installedKw += capacity;
    const condition = provider.condition;
    availableKw += capacity * (condition >= 80 ? 1 : condition >= 40 ? .9 : condition > 0 ? .7 : 0);
  }
  let peakKw = 0;
  const requests = loads.map(({ currentKw, peakKw: peak, ...request }) => {
    if (!Number.isFinite(peak) || peak < currentKw) throw new Error('Invalid peak power demand.');
    peakKw += peak;
    return { ...request, demand: currentKw };
  });
  if (!Number.isFinite(peakKw)) throw new Error('Invalid total peak power demand.');
  return { installedKw, availableKw, peakKw, allocation: allocateResource(availableKw, requests) };
}

export function gameZoneLoads(placement: PlacementSystem): PowerLoad[] {
  const loads: PowerLoad[] = [];
  const add = (id: string, currentKw: number, peakKw: number, priority: number) =>
    loads.push({ id, currentKw, peakKw, priority, commissionedOrder: loads.length });
  add('lounge-lighting', .15, .15, 0);
  for (const desk of placement.receptionDesks.values()) if (desk.group.visible) {
    add(desk.id, .15, .15, 0);
  }
  for (const station of placement.stations.values()) if (station.group.visible) {
    const peak = INFRASTRUCTURE_DEMAND.pc.activeKw * INFRASTRUCTURE_TIER_DEMAND[station.currentPC.level - 1];
    add(station.id, station.isOccupied ? peak : INFRASTRUCTURE_DEMAND.pc.idleKw, peak, station.isOccupied ? 1 : 3);
  }
  for (const facility of placement.facilities.values()) if (facility.group.visible && facility.type !== 'sofa') {
    const demand = INFRASTRUCTURE_DEMAND[facility.type === 'vending' ? (facility.vendingProduct === 'food' ? 'foodVending' : 'drinkVending') : facility.type];
    const peak = demand.activeKw * INFRASTRUCTURE_TIER_DEMAND[facility.currentTier.level - 1];
    const idle = 'idleKw' in demand ? demand.idleKw : peak * .4;
    add(facility.id, facility.inUse ? peak : idle, peak, facility.reservedBy ? 1 : 3);
  }
  return loads;
}

export function initialGenerators(peakKw: number): InfrastructureState['providers'] {
  const { capacities, maxUnits } = INFRASTRUCTURE_CATALOG.generator;
  const providers: InfrastructureState['providers'] = [];
  let needed = Math.max(capacities[0], peakKw);
  while (needed > 0 && providers.length < maxUnits) {
    const tier = capacities.findIndex(capacity => capacity >= needed) + 1 || capacities.length;
    const index = providers.length;
    providers.push({
      id: 'generator-' + (index + 1), kind: 'generator', tier, condition: 100,
      commissionedOrder: index, position: generatorSlot(index),
    });
    needed -= capacities[tier - 1];
  }
  return providers;
}
