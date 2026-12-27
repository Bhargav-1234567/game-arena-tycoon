import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { VR_SESSION_SECONDS } from '../data/VRRoom.ts';
import type { PlacementSystem } from './PlacementSystem.ts';

const HOUR_MS = 3_600_000;
const MAX_HOURS = 8;

// One real hour away earns a quarter of one in-game hour of working equipment.
export function offlineHourlyRate(placement: PlacementSystem, priceMultiplier: number): number {
  let hourly = 0;
  for (const pc of placement.stations.values()) {
    if (pc.group.visible && pc.powerAvailable && !pc.needsService && !pc.accessIssue && !pc.tournamentReserved) {
      hourly += pc.getHourlyRevenue();
    }
  }
  for (const facility of placement.facilities.values()) {
    if (!facility.group.visible || !facility.powerAvailable || facility.needsService) continue;
    if (facility.type !== 'arcade' && facility.type !== 'vr') continue;
    const seconds = facility.type === 'vr' ? VR_SESSION_SECONDS : facility.sport?.seconds ?? 8;
    hourly += facility.payment * SECONDS_PER_GAME_HOUR / seconds;
  }
  return hourly * priceMultiplier * .25;
}

export function offlineEarnings(rate: number, savedAt: number, now: number): number {
  const away = now - savedAt;
  if (away < 60_000 || !Number.isFinite(rate) || rate <= 0) return 0;
  return Math.floor(rate * Math.min(MAX_HOURS, away / HOUR_MS));
}
