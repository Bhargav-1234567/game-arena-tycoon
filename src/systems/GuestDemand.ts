import type { Sport } from '../data/Recreation.ts';
export const CUSTOMER_FLOW_MULTIPLIER = .8;
export const NIGHT_DEMAND_MULTIPLIER = .1;
export function customerFlowMultiplier(night: boolean): number {
  return CUSTOMER_FLOW_MULTIPLIER * (night ? NIGHT_DEMAND_MULTIPLIER : 1);
}

/** Carry fractional passengers forward, so small buses also average the requested rate. */
export class BusArrivalScale {
  private dayRemainder = 0;
  private nightRemainder = 0;
  next(basePassengers: number, night: boolean): number {
    const total = basePassengers * customerFlowMultiplier(night) + (night ? this.nightRemainder : this.dayRemainder);
    const count = Math.floor(total + 1e-9);
    if (night) this.nightRemainder = Math.max(0, total - count);
    else this.dayRemainder = Math.max(0, total - count);
    return count;
  }
}
export type GuestActivity = 'pc' | 'vr' | 'arcade' | 'sofa' | 'console' | 'stream' | Sport;
export interface GuestOffering {
  activity: GuestActivity;
  capacity: number;
  seconds: number;
  price: number;
}
export interface GuestProfile {
  name: string;
  activity: GuestActivity;
  patience: number;
  sessionSeconds: number;
  budget: number;
  quality: number;
  activities?: GuestActivity[];
}

export function equipmentDemand(offerings: GuestOffering[], receptionRate: number) {
  const capacity = offerings.reduce((sum, o) => sum + o.capacity, 0);
  const pcRate = offerings.filter(o => o.activity === 'pc').reduce((s, o) => s + o.capacity / o.seconds, 0);
  const otherRate = offerings.filter(o => o.activity !== 'pc').reduce((s, o) => s + o.capacity / o.seconds, 0);
  const throughput = Math.min(pcRate, receptionRate) + otherRate;
  return {
    capacity,
    interval: throughput ? Math.max(.2, 1.5 / (throughput * 1.15)) : 60,
    limit: Math.max(12, Math.ceil(capacity * 1.6 + receptionRate * 8)),
    bus: Math.max(2, Math.min(40, Math.ceil(capacity * .18))),
  };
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
  private budgetLimit = 12;
  private offerings?: GuestOffering[];
  private firstPc = false;
  private readonly returning: GuestProfile[] = [];

  configure(offerings: GuestOffering[], busSize: number): void {
    this.offerings = offerings;
    this.budgetLimit = Math.max(12, busSize * 2);
  }

  tick(seconds: number, interval: number): void {
    this.credits = Math.min(this.budgetLimit, this.credits + seconds / Math.max(.2, interval));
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
    if (this.offerings?.length) {
      const returning = !!this.returning.length && random() < .3;
      const remembered = returning ? this.returning.shift() : undefined;
      const pc = this.offerings.filter(o => o.activity === 'pc');
      const other = this.offerings.filter(o => o.activity !== 'pc');
      this.firstPc = !this.firstPc;
      const choices = pc.length && other.length ? this.firstPc ? pc : other : this.offerings;
      const pick = (rows: GuestOffering[]) => {
        let target = random() * rows.reduce((s, o) => s + o.capacity / o.seconds, 0);
        return rows.find(o => (target -= o.capacity / o.seconds) < 0) ?? rows[rows.length - 1];
      };
      const first = choices.find(o => o.activity === remembered?.activity) ?? pick(choices);
      const activities: GuestActivity[] = [first.activity];
      const roll = random(), count = roll < .6 ? 1 : roll < .9 ? 2 : 3;
      while (activities.length < count) {
        const remaining = this.offerings.filter(o => !activities.includes(o.activity));
        if (!remaining.length) break;
        activities.push(pick(remaining).activity);
      }
      return { returning, profile: {
        name: remembered?.name ?? (first.activity === 'pc' ? 'Gamer' : first.activity + ' visitor'),
        activity: first.activity, activities, patience: remembered?.patience ?? 65,
        sessionSeconds: remembered?.sessionSeconds ?? 20, quality: remembered?.quality ?? 55,
        budget: Math.max(remembered?.budget ?? 0, ...this.offerings.filter(o => activities.includes(o.activity)).map(o => o.price * 1.25)),
      } };
    }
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
