import type { BuildableItem } from './assets.ts';
import type { FacilityLayout } from './facility-layout.ts';

export function racingSteeringAngle(seconds: number): number {
  return Math.sin(seconds * 1.7) * .32 + Math.sin(seconds * .7) * .08;
}
import { VR_REGION } from './world-layout.ts';

// Name, reserved tiles, session seconds, solid half-extents, approach depth and arcade price factor.
export const recreation = {
  racing: ['Racing Simulator', 2, 2, 16, .65, .87, 1.28, 1.5],
  pool: ['Pool Table', 2, 3, 20, .77, 1.29, 1.72, 1],
  hockey: ['Air Hockey', 2, 3, 15, .72, 1.15, 1.55, 1.2],
  hoops: ['Basketball Arcade', 2, 2, 12, .74, .9, 1.31, 1.2],
  dance: ['Dance Machine', 2, 2, 12, .89, .91, 1.32, 1.2],
  claw: ['Claw Machine', 1, 2, 8, .43, .5, .92, 1],
  boxing: ['Boxing Arcade', 1, 2, 8, .44, .58, .96, 1],
} as const;
export type Sport = keyof typeof recreation;
export const recreationItems = new Map<string, BuildableItem>();
export interface RecreationSlot {
  id: string; kind: Sport; x: number; z: number; stage: number; item: BuildableItem;
  layout: FacilityLayout; paired: boolean; seconds: number; multiplier: number;
}
export const recreationSlots = new Map<string, RecreationSlot>();
function row(kind: Sport, xs: number[], z: number, stage: number) {
  const [name, width, height, seconds, halfWidth, halfDepth, entry, multiplier] = recreation[kind];
  const layout: FacilityLayout = { halfWidth, halfDepth, entry: [0, entry] };
  if (kind === 'racing') {
    layout.entry = [.98, .42];
    layout.seat = [0, .44, .42];
    layout.controls = [.94, .38];
  }
  const item: BuildableItem = { id: 'arcade_' + kind, category: 'facility', name, width, height,
    price: Math.round(450 * multiplier), reputationBonus: 12, description: name, modelPath: 'builtin:recreation-' + kind };
  recreationItems.set(item.id, item);
  xs.forEach((x, index) => {
    const id = item.id + '_' + (index + 1);
    recreationSlots.set(id, { id, kind, x, z, stage, item, layout, seconds, multiplier,
      paired: kind === 'pool' || kind === 'hockey' });
  });
}
row('pool', [5, 9], -16, 9);
row('hockey', [12, 15], -16, 9);
row('racing', [5, 7, 9, 11, 13, 15], -20, 9);
// Two cabinet tiles plus two clear approach tiles outside the glass.
export const ARCADE_ROW_Z = VR_REGION.minZ - 4;
row('hoops', [-10, -8], ARCADE_ROW_Z, 7);
row('dance', [-6, -4], ARCADE_ROW_Z, 7);
row('claw', [-2, -1], ARCADE_ROW_Z, 7);
row('boxing', [0], ARCADE_ROW_Z, 7);
export const slotByItem = new Map([...recreationSlots.values()].map(slot => [slot.item.id, slot]));


export function availableRecreation(stage: number, vrOpen: boolean, owned: ReadonlyMap<string, unknown>) {
  const offers = new Map<Sport, RecreationSlot>();
  for (const slot of recreationSlots.values()) {
    if (owned.has(slot.id) || offers.has(slot.kind) || stage < slot.stage || (slot.x < 2 && !vrOpen)) continue;
    offers.set(slot.kind, slot);
  }
  return [...offers.values()];
}
