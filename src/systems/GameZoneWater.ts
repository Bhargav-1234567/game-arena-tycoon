export type WaterLevel = 'normal' | 'warning' | 'critical' | 'empty';

export interface WaterStep {
  remainingLitres: number;
  deliveredLitres: number;
  unmetLitres: number;
  level: WaterLevel;
}

/** Evaluate a water draw without mutating tanks, equipment, or the ledger. */
export function drawWater(capacity: number, stored: number, demand: number, flowBudget: number): WaterStep {
  if (![capacity, stored, demand, flowBudget].every(value => Number.isFinite(value) && value >= 0) || stored > capacity) {
    throw new Error('Invalid water capacity, storage or demand.');
  }
  const deliveredLitres = Math.min(stored, demand, flowBudget);
  const remainingLitres = stored - deliveredLitres;
  const fraction = capacity > 0 ? remainingLitres / capacity : 0;
  const level = fraction === 0 ? 'empty' : fraction <= .15 ? 'critical' : fraction <= .30 ? 'warning' : 'normal';
  return { remainingLitres, deliveredLitres, unmetLitres: demand - deliveredLitres, level };
}
import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';
import type { PlacementSystem } from './PlacementSystem.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';

export const WATER_PRICE_PER_LITRE = .05;
export const WATER_TANK_PRICES = [500, 900, 1700, 3200, 6000] as const;
// L/second. One starter pump delivers 90 L/game hour at normal speed.
const WATER_PUMP_RATES = [6, 12, 24, 36, 50] as const;
const DRINK_WATER_BY_TIER = [2, 2.75, 3.75, 5, 7] as const;
const SERVER_WATER_BY_TIER = [26, 39, 58, 87, 130] as const;

// Routine lounge use, separate from individual drink sales and server cooling.
export function loungeWaterPerHour(open: boolean, guests: number): number {
  return open ? 5 + Math.max(0, guests) * 2 : 0;
}

// Idle and active L/game hour for equipment cleaning and cooling.
const rates = {
  pc: [.5, 2], console: [.5, 2], stream: [1, 3], arcade: [.5, 1.5],
  vr: [1, 4], sport: [.5, 2], ac: [2, 5], reception: [.5, 1], snack: [.5, 1]
} as const;
export type WaterEquipment = keyof typeof rates;
export function equipmentWater(kind: WaterEquipment, tier: number, active: boolean) {
  return rates[kind][active ? 1 : 0] * (1 + .15 * (tier - 1));
}

export function facilityWaterKind(machine: FacilityEntity) {
  if (machine.type === 'vending') return machine.vendingProduct === 'food' ? 'snack' : 'drink';
  if (machine.type === 'sofa') return undefined;
  return machine.sport ? 'sport' : machine.type;
}

export function loungeWaterDemand(layout: Pick<PlacementSystem, 'stations' | 'facilities' | 'receptionDesks'>,
  providers: InfrastructureProvider[], powered: ReadonlySet<string>, gaming: ReadonlySet<string>,
  serving: (id: string) => boolean, open: boolean, guests: number, staff: number) {
  const use = { people: 0, stations: 0, recreation: 0, cooling: 0, snacks: 0, operations: 0, total: 0 };
  if (!open) return use;
  use.people = 2 * guests + staff;
  use.operations = loungeWaterPerHour(true, 0);
  for (const station of layout.stations.values()) {
    if (!station.group.visible || !powered.has(station.id)) continue;
    const levels = station.componentLevels();
    const tier = levels.reduce((sum, n) => sum + n, 0) / levels.length;
    use.stations += equipmentWater(station.premium?.kind ?? 'pc', tier, gaming.has(station.id));
  }
  for (const machine of layout.facilities.values()) {
    if (!machine.group.visible || !powered.has(machine.id)) continue;
    const kind = facilityWaterKind(machine);
    if (!kind || kind === 'drink') continue;
    const tier = kind === 'vr'
      ? (machine.currentTier.level + machine.vrEquipment.reduce((sum, n) => sum + n, 0)) / (1 + machine.vrEquipment.length)
      : machine.currentTier.level;
    const rate = equipmentWater(kind, tier, machine.inUse);
    if (kind === 'snack') use.snacks += rate;
    else use.recreation += rate;
  }
  for (const desk of layout.receptionDesks.values()) {
    if (desk.group.visible && powered.has(desk.id)) use.operations += equipmentWater('reception', desk.currentTier.level, serving(desk.id));
  }
  for (const unit of providers) {
    if (unit.kind === 'airConditioner' && unit.condition > 0 && powered.has(unit.id)) {
      use.cooling += equipmentWater('ac', unit.tier, guests > 0 || gaming.size > 0);
    }
  }
  use.total = use.people + use.stations + use.recreation + use.cooling + use.snacks + use.operations;
  return use;
}
export type WaterDemand = ReturnType<typeof loungeWaterDemand>;

export function waterEffects(level: WaterLevel) {
  return { satisfactionPenalty: level === 'empty' ? 15 : level === 'critical' ? 5 : 0,
    coolingFactor: level === 'empty' ? .75 : 1, refill: level !== 'normal' };
}

export function waterDuration(litres: number, rate: number) {
  if (rate <= 0) return 'No current use';
  const minutes = Math.floor(litres * 60 / rate);
  return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm';
}

export function waterForecast(litres: number, demand: number, flow: number) {
  const delivery = Math.min(demand, flow);
  return {
    delivery,
    remaining: !flow && demand > 0 ? 'Pump offline' : waterDuration(litres, delivery),
    recommended: Math.ceil(demand * 24),
    overloaded: demand > flow && flow > 0
  };
}

export function reserveWarning(litres: number, capacity: number, rate: number, additional: number) {
  const projected = rate + additional;
  if (additional <= 0 || litres >= projected * 6) return '';
  return 'Water · ' + waterDuration(litres, projected) + ' left at projected use. ' +
    (capacity < projected * 24 ? 'Upgrade or add a tank.' : 'Refill tanks.');
}

export const drinkWaterPerSale = (tier: number): number => DRINK_WATER_BY_TIER[tier - 1];
export const serverWaterPerHour = (tier: number): number => SERVER_WATER_BY_TIER[tier - 1];
export const tankPumpRate = (tier: number): number => WATER_PUMP_RATES[tier - 1];


export function tankCapacity(tier: number): number {
  return INFRASTRUCTURE_CATALOG.waterTank.capacities[tier - 1];
}

export function tankSlot(index: number): { x: number; z: number } {
  return { x: 4.82, z: 1.5 + index };
}

export function waterStock(providers: InfrastructureProvider[]) {
  const tanks = providers.filter(provider => provider.kind === 'waterTank');
  const litres = tanks.reduce((sum, tank) => sum + (tank.waterLitres ?? 0), 0);
  const capacity = tanks.reduce((sum, tank) => sum + tankCapacity(tank.tier), 0);
  return { tanks, litres, capacity, level: drawWater(capacity, litres, 0, 0).level };
}
