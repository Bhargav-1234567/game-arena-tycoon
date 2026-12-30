import { chillSeatName, isChillMachine } from '../data/ChillLayout.ts';
import { slotByItem } from '../data/Recreation.ts';
import { FACILITY_LAYOUTS, type FacilityType } from '../data/facility-layout.ts';
import { CHAIR_DIMS, DESK_SURFACES } from '../entities/GamingStation.ts';
import type { BuildableItem } from '../data/assets.ts';
import { RECEPTION_COUNTER_SPACING, RECEPTION_GUEST_Z, RECEPTION_HALF_DEPTH, RECEPTION_QUEUE_SPACING,
  RECEPTION_STAFF_Z, type WorldBounds } from '../data/world-layout.ts';
import { NAVIGATION_RADIUS, CHAIR_ENTRY_SIDE, CHAIR_ENTRY_FORWARD } from '../data/simulation.ts';

export interface LayoutPoint { x: number; z: number; }
export interface LayoutObstacle extends WorldBounds { id: string; type: 'desk' | 'chair' | 'reception' | 'facility' | 'decor' | 'wall'; }
export interface PlacementGeometry {
  id: string;
  item: BuildableItem;
  reserved: WorldBounds;
  solids: LayoutObstacle[];
  access: LayoutPoint[];
  alternativeAccess?: boolean;
  seat?: LayoutPoint;
  entryPoints?: LayoutPoint[];
  center: LayoutPoint;
}
export const overlaps = (a: WorldBounds, b: WorldBounds) => a.minX < b.maxX - .001 && a.maxX > b.minX + .001 && a.minZ < b.maxZ - .001 && a.maxZ > b.minZ + .001;
export function circleOverlaps(point: LayoutPoint, radius: number, box: WorldBounds): boolean {
  const dx = point.x - Math.max(box.minX, Math.min(box.maxX, point.x));
  const dz = point.z - Math.max(box.minZ, Math.min(box.maxZ, point.z));
  return dx * dx + dz * dz < radius * radius - .000001;
}
export function rotatedPoint(center: LayoutPoint, x: number, z: number, rotation: number): LayoutPoint {
  return { x: center.x + [x, z, -x, -z][rotation % 4], z: center.z + [z, -x, -z, x][rotation % 4] };
}
function rotatedBox(center: LayoutPoint, bounds: WorldBounds, rotation: number): WorldBounds {
  const a = rotatedPoint(center, bounds.minX, bounds.minZ, rotation), b = rotatedPoint(center, bounds.maxX, bounds.maxZ, rotation);
  return { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
}
export function wallOffset(item: BuildableItem, rotation: number): LayoutPoint {
  const wall = item.category === 'building' && ['wall_', 'door_', 'barricade_', 'border_'].some((prefix) => item.id.startsWith(prefix)) &&
    !item.id.includes('corner') && !item.id.includes('column');
  return wall ? { x: [.4, 0, -.4, 0][rotation % 4], z: [0, .4, 0, -.4][rotation % 4] } : { x: 0, z: 0 };
}
export function geometryFor(item: BuildableItem, gridX: number, gridZ: number, rotation: number, id = 'candidate', chairLevel = 1, deskLevel = 1, facilityLevel = 1): PlacementGeometry {
  const w = rotation % 2 ? item.height : item.width, h = rotation % 2 ? item.width : item.height;
  const anchor = { x: gridX + w / 2, z: gridZ + h / 2 };
  const center = item.id === 'reception_counter' ? rotatedPoint(anchor, .5, 0, rotation) : anchor;
  const result: PlacementGeometry = { id, item, center, reserved: { minX: gridX, maxX: gridX + w, minZ: gridZ, maxZ: gridZ + h }, solids: [], access: [] };
  const box = (bounds: WorldBounds, type: LayoutObstacle['type'], suffix = '') => result.solids.push({ ...rotatedBox(center, bounds, rotation), id: id + suffix, type });
  if (item.category === 'station') {
    const chair = CHAIR_DIMS[chairLevel], surface = DESK_SURFACES[deskLevel];
    const consoleBay = id.startsWith('console_');
    const studio = id.startsWith('stream_');
    const chairZ = consoleBay ? 1.08 : studio ? .84 : surface.frontZ + .03 + chair.d / 2;
    const halfWidth = consoleBay ? .69 : studio ? .31 : chair.w / 2 + .02;
    const halfDepth = consoleBay || studio ? .32 : chair.d / 2;
    // Reserve the desk and chair tiles. The approach can share an open aisle.
    result.reserved = rotatedBox(center, { minX: -1, maxX: 1, minZ: -.5, maxZ: 1.5 }, rotation);
    box({ minX: -.8, maxX: .8, minZ: -.45, maxZ: .45 }, 'desk', '_desk');
    box({ minX: -halfWidth, maxX: halfWidth, minZ: chairZ - halfDepth - .02, maxZ: chairZ + halfDepth + .02 }, 'chair', '_chair');
    result.seat = rotatedPoint(center, 0, chairZ - .08, rotation);
    result.entryPoints = [-1, 1].map((side) => rotatedPoint(center, side * CHAIR_ENTRY_SIDE, chairZ + CHAIR_ENTRY_FORWARD, rotation));
    result.access = [rotatedPoint(center, 0, chairZ + halfDepth + NAVIGATION_RADIUS + .10, rotation)];
  } else if (item.id.startsWith('reception')) {
    const half = RECEPTION_COUNTER_SPACING / 2;
    result.reserved = rotatedBox(center, { minX: -half, maxX: half, minZ: -2.5, maxZ: 1.5 }, rotation);
    box({ minX: -half, maxX: half, minZ: -RECEPTION_HALF_DEPTH, maxZ: RECEPTION_HALF_DEPTH }, 'reception');
    result.access = [0, 1, 2].map((index) => rotatedPoint(center, 0, RECEPTION_GUEST_Z + index * RECEPTION_QUEUE_SPACING, rotation));
    result.access.push(rotatedPoint(center, 0, RECEPTION_STAFF_Z, rotation));
  } else if (item.category === 'facility') {
    const type = item.id.split('_')[0] as FacilityType;
    const sport = slotByItem.get(item.id);
    const layout = sport?.layout ?? FACILITY_LAYOUTS[type][facilityLevel - 1];
    // Keep the back flush as the deeper racing cabinets replace upright models.
    if (isChillMachine(item.id, gridX, gridZ, rotation)) {
      const offset = layout.halfDepth + .13 - .5;
      if (rotation === 1) center.x += offset;
      else center.z += offset;
    }
    const { halfWidth, halfDepth } = layout;
    if (type === 'sofa' && chillSeatName(gridX, gridZ)) {
      // ChillSeat builds a shallow bench and a separate table. Keep the
      // aisle behind its backrest clear, including under the canopy edge.
      const z = layout.seat![2];
      box({ minX: -halfWidth, maxX: halfWidth, minZ: z - .325, maxZ: z + .23 }, 'facility');
      if (facilityLevel >= 3) {
        const x = facilityLevel === 4 ? -halfWidth + .18 : halfWidth - .18;
        box({ minX: x - .25, maxX: x + .25, minZ: halfDepth - .455, maxZ: halfDepth - .005 }, 'facility', '_table');
      }
    } else if (type === 'sofa' && facilityLevel === 4) {
      // Local extents measured from sofa_lvl4.glb. Only the ottoman reaches
      // the full depth, leaving room to walk around either side.
      box({ minX: -halfWidth, maxX: halfWidth, minZ: -halfDepth, maxZ: .05 }, 'facility');
      box({ minX: -1.01, maxX: -.30, minZ: .05, maxZ: .53 }, 'facility', '_chaise');
      box({ minX: -.06, maxX: .62, minZ: .05, maxZ: halfDepth }, 'facility', '_ottoman');
    } else {
      box({ minX: -halfWidth, maxX: halfWidth, minZ: -halfDepth, maxZ: halfDepth }, 'facility');
    }
    result.access = [rotatedPoint(center, layout.entry[0], layout.entry[1], rotation)];
    if (sport?.paired) result.access.push(rotatedPoint(center, 0, -layout.entry[1], rotation));
    if (layout.oppositeEntry) {
      result.access.push(rotatedPoint(center, -layout.entry[0], layout.entry[1], rotation));
      result.alternativeAccess = true;
    }
  } else if (item.id === 'waste_bin') {
    box({ minX: -.24, maxX: .24, minZ: -.21, maxZ: .21 }, 'decor');
    result.access = [rotatedPoint(center,0,.94,rotation)];
  } else if (item.category === 'building') {
    if (!item.id.startsWith('floor_') && !item.id.includes('doorway')) {
      const offset = wallOffset(item, rotation), wall = offset.x !== 0 || offset.z !== 0 || item.id.startsWith('wall_') || item.id.startsWith('door_');
      const halfW = wall ? (rotation % 2 ? w * .48 : .15) : w * .48;
      const halfD = wall ? (rotation % 2 ? .15 : h * .48) : h * .48;
      result.solids.push({ id, type: 'wall', minX: center.x + offset.x - halfW, maxX: center.x + offset.x + halfW,
        minZ: center.z + offset.z - halfD, maxZ: center.z + offset.z + halfD });
    }
  } else box({ minX: -.5, maxX: .5, minZ: -.5, maxZ: .5 }, 'decor');
  return result;
}
