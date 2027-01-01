import { VIP_RULES as rules, type VipState, type VipVisit } from '../data/Vip.ts';
import { EconomySystem } from './EconomySystem.ts';
import { pcUpgrades } from '../data/pc-upgrades.ts';
import { DAY_MS } from '../data/PremiumStore.ts';

export class VipVisits {
  state: VipState;

  static restore(saved?: VipState, savedAt = Date.now()): VipVisits {
    const day = Math.floor(Date.now() / DAY_MS);
    if (saved && !saved.utcDay) {
      const previous = Math.floor(savedAt / DAY_MS);
      const remaining = Math.max(0, saved.recoveryDay - saved.day);
      saved = { ...saved, day: previous, recoveryDay: previous + remaining };
    }
    const visits = new VipVisits(day, saved);
    visits.state.utcDay = true;
    return visits;
  }

  constructor(day: number, saved?: VipState) {
    this.state = saved ? structuredClone(saved) : {
      day: 0, next: 0, free: 0, ads: [], completed: [], recoveryDay: 0
    };
    this.roll(day);
    if (this.state.active?.phase === 'departing') delete this.state.active;
  }

  roll(day: number): void {
    if (day <= this.state.day) return;
    this.state.day = day;
    this.state.ads = [];
    this.state.free = rules.minFree + Math.floor(Math.random() * (rules.maxFree - rules.minFree + 1));
    this.state.next = rules.firstDelay;
  }

  estimate(e: EconomySystem, hourly: number, emergency = false) {
    const base = Math.max(pcUpgrades[0].hourlyRevenue, hourly);
    const expenses = EconomySystem.costs(e.business.today) + e.business.electricityDue;
    const low = e.cash < base || e.reputation < 25;
    const premium = base * (rules.premium + Number(low)) + Math.min(base, expenses / 4);
    return { cash: Math.ceil(emergency ? Math.max(premium, base - e.cash + expenses) : premium), stars: low ? 5 : 2 };
  }

  due(seconds: number, e: EconomySystem, canEarn: boolean): 'free' | 'recovery' | undefined {
    const s = this.state;
    s.next = Math.max(0, s.next - seconds);
    if (s.active) return;
    if (rules.recovery && !canEarn && s.day >= s.recoveryDay &&
      e.cash + Object.values(e.piles).reduce((sum, n) => sum + n, 0) < Math.max(pcUpgrades[0].hourlyRevenue, e.business.electricityDue)) return 'recovery';
    if (s.free && !s.next) return 'free';
  }

  start(source: VipVisit['source'], id: string, reward: { cash: number; stars: number }, save: () => boolean): boolean {
    const s = this.state;
    if (s.active || s.completed.includes(id) || s.ads.includes(id) || (source === 'ad' && s.ads.length >= rules.adLimit) ||
      (source === 'free' && !s.free) || (source === 'recovery' && s.day < s.recoveryDay)) return false;
    const before = structuredClone(s);
    if (source === 'ad') s.ads.push(id);
    if (source === 'free') { s.free--; s.next = rules.interval; }
    if (source === 'recovery') s.recoveryDay = s.day + rules.cooldownDays;
    s.active = { id, source, phase: 'arrival', used: [], ...reward };
    if (save()) return true;
    this.state = before;
    return false;
  }

  pay(e: EconomySystem, save: () => boolean): boolean {
    const s = this.state, a = s.active;
    if (!a || a.phase !== 'payment' || s.completed.includes(a.id)) return false;
    const before = structuredClone(s);
    const key = 'vip-' + (a.counter ?? 'front');
    const piles = e.piles, rep = e.reputation, business = structuredClone(e.business);
    e.piles = { ...piles, [key]: (piles[key] ?? 0) + a.cash };
    e.business.today.otherIncome += a.cash;
    e.business.lifetimeRevenue += a.cash;
    e.business.today.served++;
    e.reputation = Math.min(100, rep + a.stars);
    a.phase = 'departing';
    s.completed = [...s.completed, a.id].slice(-32);
    if (save()) { e.addReputation(0); return true; }
    this.state = before;
    e.piles = piles;
    e.business = business;
    e.reputation = rep;
    return false;
  }
}
