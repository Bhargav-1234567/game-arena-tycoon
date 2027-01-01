import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import { EMPLOYEE_ROOM_X, serviceWing, WAITING_ROOM_BOUNDS, type WorldBounds } from '../data/world-layout.ts';

export const AC_PRICES = [500, 750, 1500, 2800, 4600] as const;
export const AC_NAMES = ['Wall split', 'Twin-fan split', 'Dual-outlet split', 'Exposed duct', 'Industrial duct'] as const;

export function acMount(bounds: WorldBounds, mount: number, employeeX = EMPLOYEE_ROOM_X) {
  if (mount < 6) {
    return { x: bounds.minX + 1.8 + mount * (bounds.maxX - bounds.minX - 3.6) / 5, z: bounds.minZ + .27, angle: 0 };
  }
  if (mount < 8) {
    return {
      x: bounds.minX + .27,
      z: bounds.minZ + (bounds.maxZ - bounds.minZ) * (mount === 6 ? .41 : .73),
      angle: Math.PI / 2,
    };
  }
  // The east edge is a cutaway. Use the interior faces of the full-height walls.
  const room = mount === 8 ? WAITING_ROOM_BOUNDS : serviceWing(employeeX).office;
  return {
    x: room.maxX - (mount === 8 ? 1.7 : 1.05),
    z: room.minZ + .08 + .15,
    angle: 0,
  };
}

export function acCapacity(tier: number) {
  const capacity = INFRASTRUCTURE_CATALOG.airConditioner.capacities[tier - 1];
  return { pc: capacity * 2, people: capacity * 10 };
}

export function allocatePcCooling(pcs: readonly { id: string; tier: number }[], capacity: number): Set<string> {
  const shortage = new Set<string>();
  for (const pc of pcs) {
    if (pc.tier <= capacity + 1e-8) capacity -= pc.tier;
    else shortage.add(pc.id);
  }
  return shortage;
}
