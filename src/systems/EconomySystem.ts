import type { DiamondPayment } from '../data/DiamondEconomy.ts';
import type { WorkshopState } from './WorkshopSystem.ts';
import { DAWN_MINUTE, EVENING_MINUTE, NIGHT_MINUTE } from '../data/world-layout.ts';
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
  foodVending?: number;
  wages: number;
  electricity: number;
  gameZoneElectricity?: number;
  water?: number;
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
  trainingXp?: number;
  devUseEarnedLevel?: true;
  lifetimeRevenue: number;
  priceMultiplier: number;
  electricityDue: number;
  today: BusinessDay;
  previous?: BusinessDay;
}
export function businessDay(day: number): BusinessDay {
  return { day, pc: 0, arcade: 0, vending: 0, wages: 0, electricity: 0,
    supplies: 0, purchases: 0, billPayments: 0, otherIncome: 0, kwh: 0, served: 0, lost: 0 };
}
export function validateBusiness(value: BusinessState): void {
  if (!value || !Number.isSafeInteger(value.xp) || value.xp < 0 ||
    (value.trainingXp !== undefined && (!Number.isSafeInteger(value.trainingXp) || value.trainingXp < 0 ||
      !Number.isSafeInteger(value.xp + value.trainingXp))) ||
    (value.devUseEarnedLevel !== undefined && value.devUseEarnedLevel !== true) ||
    !Number.isFinite(value.lifetimeRevenue) || value.lifetimeRevenue < 0 ||
    ![.8, 1, 1.2].includes(value.priceMultiplier) ||
    !Number.isFinite(value.electricityDue) || value.electricityDue < 0) throw new Error('Invalid business progress.');
  for (const day of [value.today, value.previous]) {
    if (day === undefined && day !== value.today) continue;
    if (!day || [day.arenaTickets ?? 0, day.arenaSponsors ?? 0, day.arenaPrizes ?? 0, day.water ?? 0, day.foodVending ?? 0, day.gameZoneElectricity ?? 0].some(amount => !Number.isFinite(amount) || amount < 0) || (day.vr !== undefined && (!Number.isFinite(day.vr) || day.vr < 0)) || !Number.isSafeInteger(day.day) || day.day < 1 ||
      Object.keys(businessDay(1)).some(key => !Number.isFinite(day[key as keyof BusinessDay]) || day[key as keyof BusinessDay]! < 0)) throw new Error('Invalid financial report.');
  }
}
export const STARTING_CASH = 3_000;
export const STARTING_REPUTATION = 50;
export const STARTING_BUSINESS_XP = 0;

export class EconomySystem {
  public cash = STARTING_CASH;
  public piles: Record<string, number> = {};
  public deposits: Record<string, number> = {};

  public collect(id: string, persist: () => boolean, maximum = Infinity): number {
    const balance = this.piles[id];
    const amount = Math.min(balance ?? 0, maximum);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const before = this.cash;
    if (amount === balance) delete this.piles[id];
    else this.piles[id] = balance - amount;
    this.cash += amount;
    let saved = false;
    try { saved = persist(); } catch { /* A failed collection leaves both balances untouched. */ }
    if (!saved) {
      this.cash = before;
      this.piles[id] = balance;
      return 0;
    }
    this.notify();
    return amount;
  }

  public deposit(id: string, price: number, step: number, persist: () => boolean): number {
    const paid = this.deposits[id] ?? 0;
    const amount = Math.min(this.cash, step, price - paid);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const before = this.cash, purchases = this.business.today.purchases;
    this.cash -= amount;
    this.deposits[id] = paid + amount;
    this.business.today.purchases += amount;
    if (!persist()) {
      this.cash = before;
      this.business.today.purchases = purchases;
      if (paid) this.deposits[id] = paid;
      else delete this.deposits[id];
      return 0;
    }
    this.notify();
    return amount;
  }

  private operatingCost(amount: number): void {
    const carried = Math.min(Math.max(0, this.cash), amount);
    this.cash -= carried;
    let outstanding = amount - carried;
    if (outstanding <= 0) return;
    for (const id of Object.keys(this.piles)) {
      const used = Math.min(outstanding, this.piles[id]);
      outstanding -= used;
      this.piles[id] -= used;
      if (!this.piles[id]) delete this.piles[id];
      if (outstanding <= 0) break;
    }
    this.cash -= outstanding;
  }

  public reputation = STARTING_REPUTATION;
  public day: number = 1;
  public timeMinutes: number = 9 * 60; // Starts at 09:00 AM

  public business: BusinessState = { xp: STARTING_BUSINESS_XP, lifetimeRevenue: 0, priceMultiplier: 1,
    electricityDue: 0, today: businessDay(1) };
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
  // Keep the first two levels together during guided play. Never discard earned XP.
  private trainingActive = false;

  setTrainingActive(active: boolean) {
    this.trainingActive = active && this.level < 3;
    if (!this.trainingActive && this.business.trainingXp !== undefined) {
      this.business.xp += this.business.trainingXp;
      delete this.business.trainingXp;
      this.notify();
    }
  }

  private addXp(amount: number) {
    const bank = this.trainingActive ? Math.max(0, this.business.xp + amount - 399) : 0;
    this.business.xp += amount - bank;
    if (bank) this.business.trainingXp = (this.business.trainingXp ?? 0) + bank;
  }

  public sessionBoost = () => false;

  public revenue(amount: number, source: 'pc' | 'arcade' | 'vending' | 'foodVending' | 'vr', satisfaction: number,
    prepaidStock = false, settleReputation = true, point?: string, tipPoint?: string): number {
    const boost = (source === 'pc' || source === 'arcade' || source === 'vr') && this.sessionBoost();
    const paid = Math.max(0, Math.round(amount * this.business.priceMultiplier)) * (boost ? 2 : 1);
    if (point) {
      this.piles[point] = (this.piles[point] ?? 0) + paid;
      if (tipPoint && paid > 0 && Math.random() < .1) {
        const tip = Math.max(1, Math.round(paid * .05));
        this.piles[tipPoint] = (this.piles[tipPoint] ?? 0) + tip;
        this.business.today.otherIncome += tip;
      }
    } else this.earn(paid);
    this.business.today[source] = (this.business.today[source] ?? 0) + paid;
    this.business.lifetimeRevenue += paid;
    this.business.today.served++;
    this.addXp(source === 'pc' ? 20 : 8);
    if (settleReputation) this.applyVisitSatisfaction(satisfaction);
    if (source === 'vending' && !prepaidStock) this.charge(Math.round(paid * .3), 'supplies');
    return paid;
  }
  public applyVisitSatisfaction(satisfaction: number): void {
    const quality = Math.max(0, Math.min(100, satisfaction));
    // Good visits grow the business, ordinary visits hold steady, poor service costs trust.
    this.addReputation(quality >= 70 ? .08 + (quality - 70) * .004 : quality < 45 ? -(45 - quality) * .012 : 0);
  }
  public lostCustomer(): void {
    this.business.today.lost++;
    this.addReputation(-.35);
  }
  public charge(amount: number, category: 'wages' | 'supplies'): boolean {
    return this.spend(amount, category);
  }
  public static revenueTotal(day: BusinessDay): number { return day.pc + day.arcade + day.vending + (day.foodVending ?? 0) + (day.vr ?? 0) + (day.arenaTickets ?? 0) + (day.arenaSponsors ?? 0); }
  public static costs(day: BusinessDay): number { return day.wages + day.electricity + (day.water ?? 0) + day.supplies + (day.arenaPrizes ?? 0); }
  public static cashFlow(day: BusinessDay): number {
    return EconomySystem.revenueTotal(day) + day.otherIncome - day.wages - day.supplies -
      (day.water ?? 0) - (day.arenaPrizes ?? 0) - day.billPayments - day.purchases;
  }
  private settleBills(): void {
    const paid = this.business.electricityDue;
    if (paid <= 0) return;
    this.operatingCost(paid);
    this.business.electricityDue -= paid;
    this.business.today.billPayments += paid;
  }

  private listeners: (() => void)[] = [];

  private readonly defaultFixedLevel?: number;
  public get fixedLevel(): number | undefined {
    return this.business.devUseEarnedLevel ? undefined : this.defaultFixedLevel;
  }

  constructor(fixedLevel?: number) {
    this.defaultFixedLevel = fixedLevel;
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

  public purchaseUpgrade(price: number, popularity: number, persist: (draft?: WorkshopState) => boolean, payment?: DiamondPayment): boolean {
    const previous = this.reputation;
    const commit = (draft?: WorkshopState) => {
      this.reputation = Math.min(100, previous + popularity);
      return persist(draft);
    };
    const saved = payment ? payment(price, commit) : this.purchaseAndSave(price, commit);
    if (!saved) this.reputation = previous;
    return saved;
  }

  public purchaseAndSave(price: number, persist: () => boolean): boolean {
    if (!Number.isFinite(price) || price <= 0 || !this.canAfford(price)) return false;
    const cash = this.cash, purchases = this.business.today.purchases;
    this.cash -= price;
    this.business.today.purchases += price;
    let saved = false;
    try { saved = persist(); }
    catch (error) { console.warn('Could not save equipment purchase', error); }
    if (!saved) {
      this.cash = cash;
      this.business.today.purchases = purchases;
    } else this.notify();
    return saved;
  }

  public spend(amount: number, category: 'purchases' | 'wages' | 'supplies' | 'water' = 'purchases'): boolean {
    if (!Number.isFinite(amount) || amount < 0) return false;
    if (category !== 'purchases' || this.canAfford(amount)) {
      if (category === 'purchases') this.cash -= amount;
      else this.operatingCost(amount);
      this.business.today[category] = (this.business.today[category] ?? 0) + amount;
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

  public update(deltaTime: number, gameZoneKw = this.powerKw) {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
    let remaining = deltaTime;
    while (remaining > 0) {
      const time = this.timeMinutes;
      const phaseEnd = time < DAWN_MINUTE ? DAWN_MINUTE : time < EVENING_MINUTE ? EVENING_MINUTE :
        time < NIGHT_MINUTE ? NIGHT_MINUTE : 1440;
      const rate = GAME_MINUTES_PER_SECOND * (time < DAWN_MINUTE || time >= NIGHT_MINUTE ? 1.25 :
        time < EVENING_MINUTE ? 1 / 3 : 1);
      const secondsToBoundary = (phaseEnd - time) / rate;
      const reachesBoundary = remaining >= secondsToBoundary;
      const step = reachesBoundary ? phaseEnd - time : remaining * rate;
      const kwh = this.powerKw * step / 60;
      const zoneElectricity = this.business.today.gameZoneElectricity ?? this.business.today.electricity;
      this.business.today.kwh += kwh;
      this.business.today.electricity += kwh * .25;
      this.business.today.gameZoneElectricity = zoneElectricity + gameZoneKw * step / 60 * .25;
      this.timeMinutes = reachesBoundary ? phaseEnd : time + step;
      remaining = reachesBoundary ? remaining - secondsToBoundary : 0;
      if (this.timeMinutes >= 1440) {

        this.business.electricityDue += this.business.today.electricity;
        this.business.previous = structuredClone(this.business.today);
        if (this.business.today.served > 0) this.addXp(50);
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

