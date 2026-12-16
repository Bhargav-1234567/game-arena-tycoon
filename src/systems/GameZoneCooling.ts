import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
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

export function acCapacity(tier: number) {
  const capacity = INFRASTRUCTURE_CATALOG.airConditioner.capacities[tier - 1];
  return { pc: capacity * 2, people: capacity * 10 };
}

export function allocatePcCooling(pcs: readonly { id: string; tier: number }[], capacity: number): Set<string> {
  const shortage = new Set<string>();
  for (const pc of pcs) {
    if (pc.tier <= capacity) capacity -= pc.tier;
    else shortage.add(pc.id);
  }
  return shortage;
}
