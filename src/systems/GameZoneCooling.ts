import { conditionFactor, INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { WorldBounds } from '../data/world-layout.ts';

export const AC_PRICES = [500, 750, 1500, 2800, 4600] as const;
export const AC_NAMES = ['Wall split', 'Twin-fan split', 'Ceiling cassette', 'Exposed duct', 'Industrial duct'] as const;

export function acMount(bounds: WorldBounds, mount: number) {
  if (mount < 6) {
    return { x: bounds.minX + 1.8 + mount * (bounds.maxX - bounds.minX - 3.6) / 5, z: bounds.minZ + .27, angle: 0 };
  }
  const west = mount < 8;
  return {
    x: west ? bounds.minX + .27 : bounds.maxX - .27,
    z: bounds.minZ + (bounds.maxZ - bounds.minZ) * (mount % 2 === 0 ? .41 : .73),
    angle: west ? Math.PI / 2 : -Math.PI / 2,
  };
}

export interface CoolingUnit {
  x: number;
  z: number;
  tier: number;
  condition: number;
  powered: boolean;
}

export function coolingTarget(outdoor: number, area: number, people: number, equipmentKw: number,
  units: readonly CoolingUnit[], center: { x: number; z: number }): number {
  const tons = units.reduce((sum, unit) => {
    if (!unit.powered) return sum;
    const distance = Math.hypot(unit.x - center.x, unit.z - center.z);
    return sum + INFRASTRUCTURE_CATALOG.airConditioner.capacities[unit.tier - 1] *
      conditionFactor(unit.condition) * Math.max(0, 1 - distance / (11 + unit.tier));
  }, 0);
  const heat = (people * .8 + equipmentKw * 5) / Math.max(1, area) * 7;
  return Math.max(20, Math.min(44, outdoor + heat - tons * 520 / Math.max(24, area)));
}

export function approachTemperature(current: number, target: number, seconds: number, responseSeconds: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, seconds) / responseSeconds));
}
