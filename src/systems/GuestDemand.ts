export type GuestActivity = 'pc' | 'vr' | 'arcade' | 'sofa';
export interface GuestProfile {
  name: string;
  activity: GuestActivity;
  patience: number;
  sessionSeconds: number;
  budget: number;
  quality: number;
}

const PROFILES: GuestProfile[] = [
  { name: 'Casual gamer', activity: 'pc', patience: 60, sessionSeconds: 20, budget: 55, quality: 55 },
  { name: 'Arcade visitor', activity: 'arcade', patience: 52, sessionSeconds: 20, budget: 110, quality: 60 },
  { name: 'Social visitor', activity: 'sofa', patience: 65, sessionSeconds: 20, budget: 32, quality: 45 },
  { name: 'VR enthusiast', activity: 'vr', patience: 68, sessionSeconds: 22, budget: 190, quality: 70 },
  { name: 'Hardcore gamer', activity: 'pc', patience: 65, sessionSeconds: 25, budget: 90, quality: 75 },
  { name: 'Competitive gamer', activity: 'pc', patience: 54, sessionSeconds: 24, budget: 95, quality: 85 },
  { name: 'VIP', activity: 'pc', patience: 52, sessionSeconds: 26, budget: 140, quality: 90 },
];

export function reputationDemand(reputation: number): number {
  const anchors = [[0, .4], [20, .7], [40, 1], [60, 1.5], [80, 2], [95, 2.5]];
  for (let index = 1; index < anchors.length; index++) {
    const [high, demand] = anchors[index];
    if (reputation > high) continue;
    const [low, previous] = anchors[index - 1];
    return previous + (demand - previous) * (Math.max(0, reputation - low) / (high - low));
  }
  return 2.5;
}

export function repeatChance(score: number): number {
  return score < 20 ? 0 : score < 40 ? .1 : score < 60 ? .3 : score < 75 ? .5 : score < 90 ? .75 : .9;
}

export class GuestDemand {
  private credits = 6;
  private readonly returning: GuestProfile[] = [];

  tick(seconds: number, interval: number): void {
    this.credits = Math.min(12, this.credits + seconds / Math.max(1, interval));
  }

  take(requested = 1): number {
    const count = Math.min(requested, Math.floor(this.credits));
    this.credits -= count;
    return count;
  }

  arrive(reputation: number, random = Math.random): GuestProfile {
    return this.arriveVisit(reputation, random).profile;
  }

  arriveVisit(reputation: number, random = Math.random): { profile: GuestProfile; returning: boolean } {
    if (this.returning.length && random() < .3) return { profile: this.returning.shift()!, returning: true };
    const available = reputation >= 95 ? 7 : reputation >= 60 ? 6 : reputation >= 40 ? 5 : 3;
    return { profile: PROFILES[Math.floor(random() * available)], returning: false };
  }

  remember(profile: GuestProfile, satisfaction: number, random = Math.random): void {
    if (random() >= repeatChance(satisfaction)) return;
    if (this.returning.length >= 32) this.returning.shift();
    this.returning.push(profile);
  }
}
