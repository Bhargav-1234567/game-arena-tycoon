import { COMPONENTS, stationStats } from '../data/EquipmentBalance.ts';
import { generatorSlot } from '../entities/GeneratorModels.ts';
import { conditionFactor, electricalDemand, INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import { allocateResource } from './InfrastructureSystem.ts';
import type { InfrastructureState, ResourceAllocation, ResourceRequest } from './InfrastructureSystem.ts';
import type { PlacementSystem } from './PlacementSystem.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';

export function stationDemand(station: GamingStation, upgrade?: typeof COMPONENTS[number] | number) {
  if (upgrade === undefined) return electricalDemand('pc', station.premium?.levels[0] ?? station.currentPC.level, station.balance.kw);
  const levels = station.componentLevels();
  levels[typeof upgrade === 'number' ? upgrade : COMPONENTS.indexOf(upgrade)]++;
  return electricalDemand('pc', levels[0], stationStats(levels, station.installedParts, station.premium?.kind).kw);
}

export function facilityDemand(facility: FacilityEntity, level = facility.currentTier.level, componentUpgrade?: number) {
  const kind = facility.type === 'vending' ? facility.vendingProduct === 'food' ? 'foodVending' : 'drinkVending' : facility.type;
  if (facility.chillSeat === 'Stereo Booth') return { idle: .01 * level, peak: .04 * level };
  if (kind === 'sofa' || (facility.sport?.kind === 'pool' && level < 3)) return { idle: 0, peak: 0 };
  const accessories = kind === 'vr' ? facility.vrEquipment.reduce((sum, tier, index) =>
    sum + (tier - 1 + Number(index === componentUpgrade)) * (index === 3 ? .005 : .025), 0) : 0;
  return electricalDemand(kind, level, accessories);
}

export function infrastructureLoads(state: InfrastructureState): PowerLoad[] {
  return state.providers.flatMap((unit): PowerLoad[] => {
    if (unit.condition <= 0 || unit.kind === 'generator' || unit.kind === 'waterTank') return [];
    const { peak } = electricalDemand(unit.kind, unit.tier);
    return [{ id: unit.id, currentKw: unit.kind === 'airConditioner' ? peak : 0, peakKw: peak,
      priority: unit.kind === 'network' ? 4 : unit.kind === 'server' ? 5 : 6, commissionedOrder: unit.commissionedOrder }];
  });
}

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
    availableKw += capacity * conditionFactor(provider.condition);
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

export function gameZoneLoads(placement: PlacementSystem, lighting = 1, activeStations?: ReadonlySet<string>): PowerLoad[] {
  const loads: PowerLoad[] = [];
  const add = (id: string, currentKw: number, peakKw: number, priority: number) =>
    loads.push({ id, currentKw, peakKw, priority, commissionedOrder: loads.length });
  const lightingDemand = electricalDemand('lighting', lighting);
  add('lounge-lighting', lightingDemand.idle, lightingDemand.peak, 0);
  for (const desk of placement.receptionDesks.values()) if (desk.group.visible) {
    const demand = electricalDemand('reception', desk.currentTier.level);
    add(desk.id, demand.idle, demand.peak, 0);
  }
  for (const station of placement.stations.values()) if (station.group.visible) {
    const { idle, peak } = stationDemand(station);
    const active = activeStations?.has(station.id) ?? station.isOccupied;
    add(station.id, active ? peak : idle, peak, station.isOccupied ? 1 : 3);
  }
  for (const facility of placement.facilities.values()) if (facility.group.visible && (facility.type !== 'sofa' || facility.chillSeat === 'Stereo Booth')) {
    const { idle, peak } = facilityDemand(facility);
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
