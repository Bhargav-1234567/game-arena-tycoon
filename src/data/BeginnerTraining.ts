import type { LessonId } from './Training.ts';

export const chapters = [
  'Welcome to the lounge', 'Your Gaming Station', 'Cooling', 'Vending',
  'Maintenance', 'Arcade', 'Utilities'
] as const;

export const objectives = [
  'Walk, turn, check in a guest, collect cash and welcome a VIP.',
  'Buy a PC. Equip six parts, install a game and upgrade the rig and processor.',
  'Add an AC and compare cooling capacity before and after upgrading.',
  'Add snacks and drinks. Upgrade the snack machine and check its earnings.',
  'Pick up litter, mop a spill, refill snacks and repair a PC.',
  'Build an arcade cabinet and increase its earnings per play.',
  'Visit the utility room, check alerts and resource meters, then upgrade power.'
];

// Stable step IDs are persisted, so adding a lesson never shifts an existing save.
export const route = [
  ['walk', 'turn', 'desk', 'open', 'guest', 'cash', 'hud', 'vip', 'vipCash'],
  ['pcPad', 'inventory', 'library', 'wallet', 'pc', 'parts', 'install', 'rig', 'pcResult', 'processor'],
  ['acPad', 'ac', 'acResult'],
  ['snackPad', 'drinkPad', 'vending', 'vendingResult'],
  ['clean', 'mop', 'refill', 'repair'],
  ['arcadePad', 'arcade', 'arcadeResult'],
  ['room', 'indicators', 'power', 'water', 'cooling', 'internet', 'server', 'food', 'drinks', 'generator', 'graduate']
] as const;
export type Step = typeof route[number][number];
export const steps = route.flat();
export const chapterOf = (step: Step) => route.findIndex(group => group.some(id => id === step));
export const completedLessons: LessonId[][] = [
  ['move', 'reception', 'collect', 'vip', 'popularity'], ['build', 'upgrades'], [], [],
  ['maintenance'], [], ['utilities']
];

export interface Course {
  step: Step;
  paused?: boolean;
  replay?: boolean;
  target?: string;
  checked?: boolean;
  collected?: boolean;
  paidVIP?: boolean;
  vipCollected?: boolean;
  skipped?: boolean;
  incomplete?: boolean;
}
export function validCourse(c: Course): boolean {
  return !!c && steps.includes(c.step) && (c.target === undefined || typeof c.target === 'string') &&
    [c.paused, c.replay, c.checked, c.collected, c.paidVIP, c.vipCollected, c.skipped, c.incomplete]
      .every(v => v === undefined || typeof v === 'boolean');
}

export const grants = {
  pcResult: 1400, acResult: 1500, vendingResult: 1400, arcadeResult: 1400, graduate: 500
} as const;
export type TrainingGrant = keyof typeof grants;
