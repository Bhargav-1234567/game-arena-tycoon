import { ARENA_BOUNDS } from './TournamentArena.ts';

export interface WorldBounds { minX: number; maxX: number; minZ: number; maxZ: number; }
export type WorldLocation = 'lounge' | 'workshop' | 'cafe' | 'plaza' | 'bus' | 'parking' | 'expansion';

export const ROOM_FOOTPRINTS: WorldBounds[] = [
  { minX: -6, maxX: 6, minZ: -2, maxZ: 8 },
  { minX: -6, maxX: 6, minZ: -6, maxZ: 8 },
  { minX: -6, maxX: 10, minZ: -6, maxZ: 8 },
  { minX: -6, maxX: 10, minZ: -10, maxZ: 8 },
  { minX: -6, maxX: 14, minZ: -10, maxZ: 8 },
  { minX: -10, maxX: 14, minZ: -10, maxZ: 8 },
  { minX: -10, maxX: 14, minZ: -14, maxZ: 8 },
  { minX: -10, maxX: 14, minZ: -20, maxZ: 8 },
  { minX: -12, maxX: 14, minZ: -20, maxZ: 8 },
  { minX: -12, maxX: 14, minZ: -22, maxZ: 8 },
  { minX: -12, maxX: 16, minZ: -22, maxZ: 8 },
  { minX: -12, maxX: 16, minZ: -28, maxZ: 8 },
  { minX: -12, maxX: 16, minZ: -36, maxZ: 8 }
];
export const EMPLOYEE_ROOM_LEVEL = 5;
export const EMPLOYEE_ROOM_X = 8;
export const EMPLOYEE_ROOM_WIDTH = 5;
export const SERVICE_ROOM_LOW_WALL_HEIGHT = .92;
export const SERVICE_ROOM_ENTRY_WALL_HEIGHT = 2.18;
export const RECEPTION_WALL_Z = 2.1;
export const EMPLOYEE_ENTRY_WALL_Z = RECEPTION_WALL_Z;

// Anchor service rooms to the staff room, independently of eastward PC expansions.
export function serviceWing(employeeX = EMPLOYEE_ROOM_X) {
  const start = employeeX + EMPLOYEE_ROOM_WIDTH;
  const office = { minX: start, maxX: start + 6, minZ: EMPLOYEE_ENTRY_WALL_Z, maxZ: 8 };
  const power = { ...office, minX: office.maxX, maxX: office.maxX + 8 };
  return { office, power, doors: [employeeX + EMPLOYEE_ROOM_WIDTH / 2, start + 3, power.minX + 1.68] as const };
}

export const MAX_LOUNGE_EXPANSIONS = ROOM_FOOTPRINTS.length - 1;
export const RESERVED_PROPERTY = ROOM_FOOTPRINTS[MAX_LOUNGE_EXPANSIONS];
export const ZONED_ROOM_FOOTPRINTS = ROOM_FOOTPRINTS.map((bounds) => ({
  ...bounds,
  maxX: Math.max(bounds.maxX, 8),
  minZ: Math.min(bounds.minZ, -4)
}));
export const DISTRICT_BOUNDS: WorldBounds = { minX: -40, maxX: 40, minZ: -48, maxZ: 36 };
export const CITY_BOUNDS: WorldBounds = { minX: -112, maxX: 112, minZ: -112, maxZ: 112 };
export const PIXEL_BITES_LOT = { x: -34, z: 25 } as const;

export function districtLayout(room: WorldBounds) {
  const workshopX = room.minX - 7.5;
  const cafeX = PIXEL_BITES_LOT.x;
  const parkingX = workshopX - 7.5;
  return {
    workshopX, cafeX, parkingX,
    rearZ: room.minZ - 8,
    bounds: {
      minX: Math.min(cafeX - 7, parkingX - 6),
      maxX: Math.max(29, room.maxX + 14),
      minZ: room.minZ - 12,
      maxZ: 34
    }
  };
}
export const BUS_PASSENGERS = 12;
export const NAVIGATION = {
  doorX: 0, doorZ: 8, insideZ: 7, sidewalkZ: 10.5,
  spawnLeft: -13, spawnRight: 13, exitLeft: -15, exitRight: 15,
  busX: -5, busStopZ: 20, roadCenterZ: 15.75, busLaneZ: 16.9
} as const;

export const LOBBY_PARTITIONS = [
  { axis: 'x', fixed: -4.05, start: RECEPTION_WALL_Z, end: 8 },
  { axis: 'z', fixed: RECEPTION_WALL_Z, start: -4.05, end: -1.05 },
  { axis: 'z', fixed: RECEPTION_WALL_Z, start: 1.05, end: 2.55 },
  { axis: 'z', fixed: RECEPTION_WALL_Z, start: 2.55, end: 8 },
  { axis: 'x', fixed: 2.55, start: RECEPTION_WALL_Z, end: 5.6 },
  { axis: 'x', fixed: 2.55, start: 7.2, end: 8 },
  { axis: 'x', fixed: 8, start: RECEPTION_WALL_Z, end: 8 },
] as const;

export const LOBBY_PORTALS = [
  { x: 0, z: RECEPTION_WALL_Z, axis: 'z', width: 2.1, label: 'GAME ZONE' },
  { x: 2.55, z: 6.4, axis: 'x', width: 1.6, label: 'WAITING LOUNGE' },
] as const;

export const CHILL_PORTAL = { x: -1.1, z: -1.5, width: 1.7, axis: 'x', label: 'CHILL AREA' } as const;
export const VR_REGION = { minX: -10, maxX: 2, minZ: -16, maxZ: -6 } as const;
export const PREMIUM_WING = { front: -23, back: -28, rearFront: -31, rearBack: -36 } as const;

// Both pairs share the same door axes, even on wider legacy footprints.
export function premiumWingLayout({ minX, maxX }: WorldBounds) {
  const center = (minX + maxX) / 2;
  const left = center - 1.5, right = center + 1.5;
  return { center, left, right, leftDoor: (minX + left) / 2, rightDoor: (right + maxX) / 2 };
}

export function employeeRoomAnchor(items: readonly { gridX: number; gridZ: number }[]) {
  return items.reduce((right, item) => item.gridZ >= 0 && item.gridX >= EMPLOYEE_ROOM_X - 2
    ? Math.max(right, Math.min(17, item.gridX + 2)) : right, EMPLOYEE_ROOM_X);
}
export const PLAZA_ENTRY = { x: ARENA_BOUNDS.maxX - 2.5, z: ARENA_BOUNDS.minZ + 1 } as const;
// The public facade leads through a short vestibule beyond the bus shelter.
// Reserve the full hall and queue footprint at one world unit per metre.
export const PLAZA_HALL = {
  minX: PLAZA_ENTRY.x + 7 - 38, maxX: PLAZA_ENTRY.x + 7,
  minZ: PLAZA_ENTRY.z + 2, maxZ: PLAZA_ENTRY.z + 32
} as const;
export const SOUTH_STREET_Z = PLAZA_HALL.maxZ + 11;
export const PLAZA_PAVEMENT = { top: -.012, depth: .15, lampX: PLAZA_HALL.maxX + .75 } as const;
export const PLAZA_RETURN = { x: PLAZA_ENTRY.x, z: PLAZA_ENTRY.z - 1.4 };

export function loungeRooms(bounds: WorldBounds, separateVR = true) {
  type Panel = { axis: 'x' | 'z'; fixed: number; start: number; end: number };
  const panels: Panel[] = [];
  const portals: { x: number; z: number; width: number; axis: Panel['axis']; label: string }[] = [];
  function doorway(portal: typeof portals[number], start: number, end: number) {
    const { x, z, axis, width } = portal;
    const [fixed, center] = axis === 'x' ? [x, z] : [z, x];
    panels.push({ axis, fixed, start, end: center - width / 2 },
      { axis, fixed, start: center + width / 2, end });
    portals.push(portal);
  }

  const vr = VR_REGION;
  const hasVR = separateVR && bounds.minZ <= vr.minZ && bounds.minX <= vr.minX;
  doorway(CHILL_PORTAL, hasVR ? vr.maxZ : bounds.minZ, RECEPTION_WALL_Z);
  if (hasVR) {
    // The front wall also closes the back of Chill. Exterior walls supply the other edges until expansion.
    doorway({ x: .45, z: vr.maxZ, axis: 'z', width: 1.9, label: 'VR WING' }, bounds.minX, vr.maxX);
    panels.push({ axis: 'x', fixed: vr.maxX, start: vr.minZ, end: vr.maxZ });
    if (bounds.minZ < vr.minZ) panels.push({ axis: 'z', fixed: vr.minZ, start: bounds.minX, end: vr.maxX });
  }
  const { front, back, rearFront, rearBack } = PREMIUM_WING;
  const { left, right, leftDoor, rightDoor } = premiumWingLayout(bounds);
  function room(side: 'left' | 'right', z: number, rear: number, label: string) {
    const [start, end, fixed, x] = side === 'left'
      ? [bounds.minX, left, left, leftDoor] : [right, bounds.maxX, right, rightDoor];
    doorway({ x, z, axis: 'z', width: 2.2, label }, start, end);
    panels.push({ axis: 'x', fixed, start: rear, end: z });
    if (rear > bounds.minZ) panels.push({ axis: 'z', fixed: rear, start, end });
  }
  if (bounds.minZ <= back) room('left', front, back, 'CONSOLE');
  if (bounds.minZ <= rearBack) {
    room('right', front, back, 'STREAMING');
    room('left', rearFront, bounds.minZ, 'ROOM 1');
    room('right', rearFront, bounds.minZ, 'ROOM 2');
  }
  return { panels, portals };
}

export const WAITING_ROOM_BOUNDS = { minX: 2.55, maxX: 8, minZ: RECEPTION_WALL_Z, maxZ: 8 } as const;
// Face into the room from the rear wall, leaving the entrance at z=6.4 clear.
export const WAITING_SOFA = { gridX: 4, gridZ: 3, rotationIndex: 0 } as const;
export const WAITING_FIXTURES = {
  table: { minX: 6.2, maxX: 7.65, minZ: 5, maxZ: 5.72 },
  lamp: { minX: 6.81, maxX: 7.21, minZ: 3.55, maxZ: 3.95 },
  planters: [
    { minX: 2.74, maxX: 3.2, minZ: 3.22, maxZ: 3.68 },
    { minX: 7.25, maxX: 7.71, minZ: 7.22, maxZ: 7.68 },
    { minX: -2.05, maxX: -1.59, minZ: 7.3, maxZ: 7.76 },
  ]
} as const;

export const STARTER_PC_ROW = { firstX: 2, z: -2, rotation: 0 } as const;
export const ZONED_STARTER_RECEPTION = { gridX: -3, gridZ: 5, rotationIndex: 1 } as const;
export const MAX_RECEPTION_COUNTERS = 4;
export const RECEPTION_COUNTER_SPACING = 1;
export const RECEPTION_HALF_DEPTH = .56;
export const RECEPTION_STAFF_Z = -.94;
export const RECEPTION_GUEST_Z = .94;
export const RECEPTION_QUEUE_SPACING = .68;

export interface DistrictPlace {
  id: WorldLocation;
  label: string;
  x: number;
  z: number;
  y: number;
  footprint?: WorldBounds;
}

export const DISTRICT_PLACES: DistrictPlace[] = [
  { id: 'lounge', label: 'Your Gaming Lounge', x: 0, z: 8.3, y: 4.6 },
  { id: 'workshop', label: 'Build & Boot Workshop', x: -18, z: 2, y: 5.3,
    footprint: { minX: -22, maxX: -14, minZ: -2, maxZ: 6 } },
  { id: 'cafe', label: 'Pixel Bites Café', ...PIXEL_BITES_LOT, y: 5.6,
    footprint: { minX: PIXEL_BITES_LOT.x - 4.35, maxX: PIXEL_BITES_LOT.x + 4.35, minZ: 19.5, maxZ: 30 } },
  { id: 'plaza', label: 'Tournament Plaza', x: 12, z: 25, y: 3,
    footprint: ARENA_BOUNDS },
  { id: 'bus', label: 'Circuit Line Bus Stop', x: -5, z: 20.5, y: 3 },
  { id: 'parking', label: 'Visitor Parking', x: -25, z: 4, y: 1.8 },
  { id: 'expansion', label: 'Future Lounge Wings', x: 2, z: -11, y: .8 }
];

export function overlaps(a: WorldBounds, b: WorldBounds): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export const DAWN_MINUTE = 6 * 60;
export const EVENING_MINUTE = 19 * 60;
export const NIGHT_MINUTE = 23 * 60;

export function lightPeriod(minutes: number): 'day' | 'evening' | 'night' {
  const time = ((minutes % 1440) + 1440) % 1440;
  return time >= DAWN_MINUTE && time < EVENING_MINUTE ? 'day' : time >= EVENING_MINUTE && time < NIGHT_MINUTE ? 'evening' : 'night';
}
