import { GAME_MINUTES_PER_SECOND } from '../data/simulation.ts';
export interface BusinessDay {
  day: number;
  pc: number;
  arcade: number;
  vr?: number;
  arenaTickets?: number;
  arenaSponsors?: number;
  arenaPrizes?: number;
  vending: number;
  wages: number;
  rent: number;
  electricity: number;
  supplies: number;
  purchases: number;
  billPayments: number;
  otherIncome: number;
  kwh: number;
  served: number;
  lost: number;
}
export interface BusinessState {
  xp: number;
  lifetimeRevenue: number;
  priceMultiplier: number;
  electricityDue: number;
  rentDue: number;
  today: BusinessDay;
  previous?: BusinessDay;
}
export function businessDay(day: number): BusinessDay {
  return { day, pc: 0, arcade: 0, vending: 0, wages: 0, rent: 0, electricity: 0,
    supplies: 0, purchases: 0, billPayments: 0, otherIncome: 0, kwh: 0, served: 0, lost: 0 };
}
export function validateBusiness(value: BusinessState): void {
  if (!value || !Number.isSafeInteger(value.xp) || value.xp < 0 ||
    !Number.isFinite(value.lifetimeRevenue) || value.lifetimeRevenue < 0 ||
    ![.8, 1, 1.2].includes(value.priceMultiplier) ||
    !Number.isFinite(value.electricityDue) || value.electricityDue < 0 ||
    !Number.isFinite(value.rentDue) || value.rentDue < 0) throw new Error('Invalid business progress.');
  for (const day of [value.today, value.previous]) {
    if (day === undefined && day !== value.today) continue;
    if (!day || [day.arenaTickets ?? 0, day.arenaSponsors ?? 0, day.arenaPrizes ?? 0].some(amount => !Number.isFinite(amount) || amount < 0) || (day.vr !== undefined && (!Number.isFinite(day.vr) || day.vr < 0)) || !Number.isSafeInteger(day.day) || day.day < 1 ||
      Object.keys(businessDay(1)).some(key => !Number.isFinite(day[key as keyof BusinessDay]) || day[key as keyof BusinessDay]! < 0)) throw new Error('Invalid financial report.');
  }
}
export class EconomySystem {
  public cash: number = 1800000; // Starting capital
  public reputation: number = 75; // 0 - 100
  public day: number = 1;
  public timeMinutes: number = 9 * 60; // Starts at 09:00 AM

  public business: BusinessState = { xp: 0, lifetimeRevenue: 0, priceMultiplier: 1,
    electricityDue: 0, rentDue: 0, today: businessDay(1) };
  public powerKw = 0;
  public get level(): number { return this.fixedLevel ?? Math.floor(Math.sqrt(this.business.xp / 100)) + 1; }
  public get nextLevelXp(): number { return this.level * this.level * 100; }
  public get nextUnlock(): string {
    return this.level < 2 ? 'Level 2 - premium pricing' : this.level < 3 ? 'Level 3 - property expansion' : 'All business controls unlocked';
  }
  public setPricing(multiplier: number): boolean {
    if (![.8, 1, 1.2].includes(multiplier) || (multiplier > 1 && this.level < 2)) return false;
    this.business.priceMultiplier = multiplier;
    this.notify();
    return true;
  }
  public revenue(amount: number, source: 'pc' | 'arcade' | 'vending' | 'vr', satisfaction: number): number {
    const paid = Math.max(0, Math.round(amount * this.business.priceMultiplier));
    this.earn(paid);
    this.business.today[source] = (this.business.today[source] ?? 0) + paid;
    this.business.lifetimeRevenue += paid;
    this.business.today.served++;
    this.business.xp += source === 'pc' ? 20 : 8;
    this.addReputation((Math.max(0, Math.min(100, satisfaction)) - this.reputation) * .025);
    if (source === 'vending') this.charge(Math.round(paid * .3), 'supplies');
    return paid;
  }
  public lostCustomer(): void {
    this.business.today.lost++;
    this.addReputation(-.35);
  }
  public charge(amount: number, category: 'wages' | 'supplies'): boolean {
    return this.spend(amount, category);
  }
  public static revenueTotal(day: BusinessDay): number { return day.pc + day.arcade + day.vending + (day.vr ?? 0) + (day.arenaTickets ?? 0) + (day.arenaSponsors ?? 0); }
  public static costs(day: BusinessDay): number { return day.wages + day.rent + day.electricity + day.supplies + (day.arenaPrizes ?? 0); }
  private settleBills(): void {
    for (const category of ['electricity', 'rent'] as const) {
      const key = category === 'electricity' ? 'electricityDue' : 'rentDue';
      const paid = Math.min(this.cash, this.business[key]);
      if (paid > 0) {
        this.cash -= paid;
        this.business[key] -= paid;
        this.business.today.billPayments += paid;
      }
    }
  }

  private listeners: (() => void)[] = [];

  public readonly fixedLevel?: number;

  constructor(fixedLevel?: number) {
    this.fixedLevel = fixedLevel;
  }

  public subscribe(fn: () => void) {
    this.listeners.push(fn);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  public canAfford(amount: number): boolean {
    return this.cash >= amount;
  }

  public spend(amount: number, category: 'purchases' | 'wages' | 'supplies' = 'purchases'): boolean {
    if (!Number.isFinite(amount) || amount < 0) return false;
    if (this.canAfford(amount)) {
      this.cash -= amount;
      this.business.today[category] += amount;
      this.notify();
      return true;
    }
    return false;
  }

  public earn(amount: number) {
    if (!Number.isFinite(amount) || amount < 0) return;
    this.cash += amount;
    this.notify();
  }

  public addReputation(points: number) {
    this.reputation = Math.min(100, Math.max(0, this.reputation + points));
    this.notify();
  }

  public update(deltaTime: number) {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
    let minutes = deltaTime * GAME_MINUTES_PER_SECOND;
    while (minutes > 0) {
      const step = Math.min(minutes, 1440 - this.timeMinutes);
      const kwh = this.powerKw * step / 60;
      this.business.today.kwh += kwh;
      this.business.today.rent += 100 * step / 1440;
      this.business.today.electricity += kwh * .25;
      this.timeMinutes += step;
      minutes -= step;
      if (this.timeMinutes >= 1440) {

        this.business.electricityDue += this.business.today.electricity;
        this.business.rentDue += this.business.today.rent;
        this.business.previous = structuredClone(this.business.today);
        if (this.business.today.served > 0) this.business.xp += 50;
        this.day++;
        this.timeMinutes = 0;
        this.business.today = businessDay(this.day);
      }
    }
    this.settleBills();
  }

  public getFormattedTime(): string {
    const hours = Math.floor(this.timeMinutes / 60);
    const mins = Math.floor(this.timeMinutes % 60);
    const hStr = hours < 10 ? `0${hours}` : `${hours}`;
    const mStr = mins < 10 ? `0${mins}` : `${mins}`;
    return `Day ${this.day} · ${hStr}:${mStr}`;
  }
}

