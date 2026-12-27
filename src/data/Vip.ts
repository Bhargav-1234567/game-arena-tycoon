export const VIP_RULES = {
  minFree: 1, maxFree: 2, adLimit: 2, firstDelay: 18, interval: 78,
  recovery: true, cooldownDays: 2, receptionTimeout: 18, sessionSeconds: 8, premium: 3
} as const;

export interface VipVisit {
  id: string;
  source: 'coupon' | 'free' | 'ad' | 'recovery';
  phase: 'arrival' | 'tour' | 'payment' | 'departing';
  cash: number;
  stars: number;
  used: string[];
  counter?: string;
}

export interface VipState {
  day: number;
  utcDay?: boolean;
  free: number;
  ads: string[];
  next: number;
  recoveryDay: number;
  completed: string[];
  active?: VipVisit;
}

export function validVip(s: VipState): boolean {
  const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const id = (v: string) => typeof v === 'string' && /^[\w-]{1,110}$/.test(v);
  const ids = (v: string[], max: number) => Array.isArray(v) && v.length <= max && v.every(id) && new Set(v).size === v.length;
  if (!s || !integer(s.day) || (s.utcDay !== undefined && typeof s.utcDay !== 'boolean') ||
    !integer(s.free) || s.free > VIP_RULES.maxFree ||
    !ids(s.ads, 5) /* accept prior saves with five ads */ || !Number.isFinite(s.next) || s.next < 0 ||
    !integer(s.recoveryDay) || !ids(s.completed, 32)) return false;
  const a = s.active;
  return a === undefined || !!a && id(a.id) && ['coupon','free','ad','recovery'].includes(a.source) &&
    ['arrival','tour','payment','departing'].includes(a.phase) && integer(a.cash) && integer(a.stars) &&
    ids(a.used, 15) && (a.counter === undefined || id(a.counter)) &&
    (a.phase === 'departing') === s.completed.includes(a.id);
}
