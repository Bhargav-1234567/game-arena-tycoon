import { pcUpgrades } from './pc-upgrades.ts';
import { chairUpgrades } from './chair-upgrades.ts';
import { monitorUpgrades } from './monitor-upgrades.ts';
import { deskUpgrades } from './desk-upgrades.ts';
import { keyboardUpgrades, mouseUpgrades, speakerUpgrades, headphoneUpgrades } from './peripheral-upgrades.ts';

export const premiumParts = {
  console: ['Console', 'TV', 'Sofa', 'Media stand', 'Controllers'],
  stream: ['Streaming PC', 'Monitors', 'Chair', 'Desk', 'Keyboard', 'Mouse', 'Microphone', 'Headset', 'Camera', 'Lighting']
};
export type PremiumKind = keyof typeof premiumParts;
export const premiumNames = { console: 'Console Bay', stream: 'Streaming Studio' };
export const premiumColumns = [-12, -9, -6, -3];
export const studioColumns = (maxX: number) => premiumColumns.map(x => maxX + x);
export const premiumRows = (maxX: number) => [
  { kind: 'console', columns: premiumColumns, z: -26, stage: 11, icon: '🎮', label: 'CONSOLE' },
  { kind: 'stream', columns: studioColumns(maxX), z: -26, stage: 12, icon: '🎥', label: 'STUDIO' }
] as const;
const catalogs = [pcUpgrades, monitorUpgrades, chairUpgrades, deskUpgrades, keyboardUpgrades,
  mouseUpgrades, speakerUpgrades, headphoneUpgrades, speakerUpgrades, headphoneUpgrades];

export function premiumCost(index: number, level: number): number {
  const tiers = catalogs[index];
  return level === 4 ? tiers[3].price + tiers[2].price : tiers[level].price;
}

export interface PremiumStation {
  kind: PremiumKind;
  levels: number[];
}
