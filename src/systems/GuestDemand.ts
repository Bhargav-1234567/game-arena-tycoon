import type { Sport } from '../data/Recreation.ts';
import { BUS_SHARE, CUSTOMER_FLOW_MULTIPLIER, customerLimit, MAX_BUS_GROUP, NIGHT_DEMAND_MULTIPLIER } from '../data/CustomerFlowBalance.ts';
export { CUSTOMER_FLOW_MULTIPLIER, NIGHT_DEMAND_MULTIPLIER };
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
  free?: number;
  seconds: number;
  price: number;
}
export interface GuestProfile {
  name: string;
  readonly activity: GuestActivity;
  patience: number;
  sessionSeconds: number;
  budget: number;
  quality: number;
  activities?: readonly [GuestActivity];
}

export function equipmentDemand(offerings: GuestOffering[], receptionRate: number, adTier = 0) {
  const capacity = offerings.reduce((sum, o) => sum + o.capacity, 0);
  const pcRate = offerings.filter(o => o.activity === 'pc').reduce((s, o) => s + o.capacity / o.seconds, 0);
  const otherRate = offerings.filter(o => o.activity !== 'pc').reduce((s, o) => s + o.capacity / o.seconds, 0);
  const throughput = Math.min(pcRate, receptionRate) + otherRate;
  return {
    capacity,
    interval: throughput ? Math.max(.2, 1.5 / (throughput * 1.15)) : 60,
    limit: customerLimit(capacity, adTier),
    bus: capacity ? Math.max(2, Math.min(MAX_BUS_GROUP, Math.ceil(capacity * BUS_SHARE))) : 0,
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
  private readonly choices = new Map<GuestActivity, { capacity: number; free: number; budget: number; weight: number }>();
  private totalWeight = 0;
  private readonly returning: GuestProfile[] = [];

  configure(offerings: GuestOffering[], busSize: number, waiting?: ReadonlyMap<GuestActivity, number>): void {
    this.budgetLimit = Math.max(12, busSize * 2);
    // Only the destination mix changes. Arrival credits and throughput use full capacity.
    this.choices.clear();
    this.totalWeight = 0;
    for (const offer of offerings) {
      const row = this.choices.get(offer.activity) ?? { capacity: 0, free: 0, budget: 0, weight: 0 };
      row.capacity += offer.capacity;
      row.free += offer.free ?? offer.capacity;
      row.budget = Math.max(row.budget, offer.price * 1.25);
      this.choices.set(offer.activity, row);
    }
    for (const [activity, row] of this.choices) {
      const queue = waiting?.get(activity) ?? 0;
      const open = Math.max(0, row.free - queue);
      // Busy seats still attract guests, but a backlog reduces their share.
      row.weight = (open + .25 * (row.capacity - open)) / (1 + Math.max(0, queue - row.free) / row.capacity);
      this.totalWeight += row.weight;
    }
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
    if (this.totalWeight > 0) {
      const returning = !!this.returning.length && random() < .3;
      const remembered = returning ? this.returning.shift() : undefined;
      let target = random() * this.totalWeight;
      let activity: GuestActivity = 'pc';
      for (const [key, row] of this.choices) {
        activity = key;
        if ((target -= row.weight) < 0) break;
      }
      const budget = Math.max(remembered?.budget ?? 0, this.choices.get(activity)!.budget);
      return { returning, profile: {
        name: remembered?.name ?? (activity === 'pc' ? 'Gamer' : activity + ' visitor'),
        activity, activities: [activity], patience: remembered?.patience ?? 65,
        sessionSeconds: remembered?.sessionSeconds ?? 20, quality: remembered?.quality ?? 55,
        budget,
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
