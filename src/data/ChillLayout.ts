import { ZONED_ROOM_FOOTPRINTS } from './world-layout.ts';

// Fixed grid anchors keep paid slots stable as the west and north walls move.
const items = {
  snacks: ['vending_food_lvl1', 'SNACKS', '🍔'],
  drinks: ['vending_lvl1', 'DRINKS', '🥤'],
  arcade: ['arcade_lvl1', 'ARCADE', '🕹'],
  sofa: ['sofa_lvl1', 'SOFA', '🛋'],
  bin: ['waste_bin', 'BIN', '🗑'],
  plant: ['plant_indoor', 'PLANT', '🌱'],
  neon: ['neon_sign_game', 'NEON', '✦'],
} as const;

type Slot = [kind: keyof typeof items, stage: number, x: number, z: number, rotation: number];

const refreshments: Slot[] = [
  ['snacks', 0, -6, 2, 1], ['drinks', 0, -6, 3, 1],
  ['snacks', 2, -6, 1, 1], ['drinks', 2, -6, 4, 1],
  ['snacks', 5, -10, 0, 1], ['drinks', 6, -10, 5, 1],
  ['bin', 0, -6, 6, 1],
];

const arcade: Slot[] = [
  ['arcade', 0, -5, -1, 1], ['arcade', 1, -5, -3, 1],
  ['arcade', 5, -9, -1, 1], ['arcade', 6, -9, -3, 1],
  ['neon', 8, -12, -3, 1],
];

const seating: Slot[] = [
  ['sofa', 1, -4, -5, 0],
  ['sofa', 5, -9, 1, 1], ['sofa', 8, -9, 4, 1],
  ['sofa', 8, -10, -2, 0], ['sofa', 9, -7, -2, 0],
  ['plant', 5, -8, 7, 2], ['plant', 8, -12, 6, 1],
];

// Original anchors are payment identities, independent of the current wall position.
const slots = [...refreshments, ...arcade, ...seating];

export function chillSeatName(x: number, z: number) {
  if (z !== -2) return;
  if (x === -10 || x === -9) return 'Reading Nook';
  if (x === -7 || x === -6) return 'Stereo Booth';
}

export function chillSlots(stage: number) {
  const west = ZONED_ROOM_FOOTPRINTS[Math.max(0, stage)].minX;
  return slots.filter(([, unlock]) => stage >= unlock).map(([kind, , x, z, rotation]) => {
    const [item, label, icon] = items[kind];
    const key = [item, x, z].join('_');
    let gx = x, gz = z, turn = rotation;
    // Keep the original purchase keys while clearing both arcade approaches.
    if (kind === 'sofa' && z === -2) gx += 1;
    if (kind === 'sofa' && z === -5 && stage >= 5) gz += 1;
    if (kind === 'snacks' || kind === 'drinks') gx = west;
    if (kind === 'arcade') {
      if (x === -9) {
        gx = z === -1 ? -8 : -6;
        gz = stage < 7 ? ZONED_ROOM_FOOTPRINTS[stage].minZ : -6;
        turn = 0;
      } else gx = west;
    }
    if (kind === 'sofa' && x === -9) {
      gx = -7;
      turn = 3;
    }
    if (kind === 'neon') {
      gx = -10;
      gz = 6;
      turn = 2;
    }
    const name = chillSeatName(gx, gz);
    return [item, name ? (gx === -10 ? 'READING' : 'STEREO') : label, icon, gx, gz, turn, key] as const;
  });
}

// Build the anchor index once. Geometry queries also run during pathfinding.
const wallMachines = new Set<string>();
for (const stage of ZONED_ROOM_FOOTPRINTS.keys()) {
  for (const [item, , , x, z, rotation] of chillSlots(stage)) {
    if (item.startsWith('arcade') || item.startsWith('vending')) {
      wallMachines.add([item, x, z, rotation].join('/'));
    }
  }
}

export function isChillMachine(item: string, x: number, z: number, rotation: number) {
  return x < 0 && wallMachines.has([item, x, z, rotation].join('/'));
}

// The west aisle opens one expansion after VR. Keep payments tied to the original bays.
export function vrRefreshments(stage: number) {
  const west = ZONED_ROOM_FOOTPRINTS[stage].minX;
  return [items.snacks, items.drinks].map(([item, label, icon], i) => {
    const key = [item, -4 + i, -7].join('_');
    return west < -10
      ? [item, label, icon, west, -12 - i * 2, 1, key] as const
      : [item, label, icon, -4 + i, -7, 2, key] as const;
  });
}
