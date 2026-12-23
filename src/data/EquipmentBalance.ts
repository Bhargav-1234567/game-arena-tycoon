import { pcUpgrades } from './pc-upgrades.ts';
import { sessionPrice } from './CustomerFlowBalance.ts';
import { PART_SLOTS, type PartSlot } from './parts.ts';
import type { PremiumKind } from './PremiumStation.ts';

export const COMPONENTS = ['currentPC', 'currentMonitor', 'currentChair', 'currentDesk',
  'currentKeyboard', 'currentMouse', 'currentSpeaker', 'currentHeadphones'] as const;
export const BALANCE = {
  upgradePopularity: [0, .05, .10, .15, .25],
  sessionPopularity: [.005, .010, .015, .020, .030],
  // Component order follows COMPONENTS, then the studio camera and lighting.
  ratePercent: [0, 6, 5, 3, 4, 3, 3, 4, 5, 4],
  componentKw: [0, .025, .008, .012, .008, .005, .018, .006, .018, .025],
  partKw: [.008, .014, .003, .002, -.005, .003],
  partPercent: [3, 4, 2, 2, 1, 1],
  vrDollars: [10, 6, 8, 3, 4, 5, 3],
  coolingPerStep: .02,
  arenaStep: { sponsors: 5, popularity: .05, kw: .025 },
  comfort: 2,
  extraPatience: 4,
  maxGeneratorKw: 36,
  minHourlyStep: 3,
  maxAcUnits: 12,
  heatPerTier: { racing: .20, dance: .10, vr: .15 },
  vrHeatPerStep: .01,
} as const;

export function upgradePopularity(level: number): number {
  return BALANCE.upgradePopularity[level - 1] ?? 0;
}

export function sessionPopularity(levels: readonly number[], multiplier = 1) {
  const total = levels.reduce((sum, level) => sum + BALANCE.sessionPopularity[level - 1], 0);
  return Math.round(total * multiplier * 100000 / levels.length) / 100000;
}

export type InstalledParts = Partial<Record<PartSlot, number>>;
export const STOCK: InstalledParts = {};
export function stationStats(levels: readonly number[], parts: InstalledParts = STOCK, kind?: PremiumKind) {
  const rig = levels[0];
  const base = rig === 5 ? 280 : pcUpgrades[rig - 1].hourlyRevenue + 3;
  let hourly = base, kw = 0, heat = rig, satisfaction = 0, hardware = 0;
  for (let i = 1; i < levels.length; i++) {
    const steps = levels[i] - 1;
    // Whole-dollar floor keeps even a small upgrade visible in a short session.
    hourly += steps * Math.max(BALANCE.minHourlyStep, Math.round(base * BALANCE.ratePercent[i] / 100));
    kw += steps * BALANCE.componentKw[i];
    heat += steps * BALANCE.coolingPerStep;
    satisfaction += steps;
  }
  PART_SLOTS.forEach((slot, i) => {
    const tier = parts[slot] ?? 0;
    hardware += tier;
    hourly += tier * Math.max(BALANCE.minHourlyStep, Math.round(base * BALANCE.partPercent[i] / 100));
    kw += tier * BALANCE.partKw[i];
    heat += tier * (slot === 'cooling' ? -.04 : slot === 'gpu' || slot === 'cpu' ? .02 : 0);
  });
  const popularity = sessionPopularity(levels, kind === 'stream' ? 1.5 : 1) + hardware * .0002;
  return { hourly: sessionPrice(hourly, kind ?? 'pc'), kw, heat: Math.round(heat * 100) / 100, popularity: +popularity.toFixed(5),
    satisfaction: satisfaction + hardware + Math.max(0, rig - 4) };
}

export function facilityPrice(base: number, level: number, food: boolean, vr?: readonly number[]) {
  if (food) return 12 + (level - 1) * 5;
  return base + (vr?.reduce((sum, n, i) => sum + (n - 1) * BALANCE.vrDollars[i], 0) ?? 0);
}

export function facilityHeat(kind: string, level: number, equipment: readonly number[]) {
  if (kind === 'vr') return +(BALANCE.heatPerTier.vr * level +
    equipment.reduce((sum, n) => sum + n - 1, 0) * BALANCE.vrHeatPerStep).toFixed(2);
  return kind === 'racing' || kind === 'dance' ? +(BALANCE.heatPerTier[kind] * level).toFixed(2) : 0;
}

export function arenaSteps(level: number, equipment: readonly number[]) {
  return equipment.reduce((sum, n) => sum + Math.max(0, n - 1), level - 1);
}
