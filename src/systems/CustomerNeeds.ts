import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import type { VendingProduct } from '../data/vending.ts';

type Mood = 'Angry' | 'Neutral' | 'Happy';
const clamp = (score: number) => Math.max(0, Math.min(100, score));

export interface GuestConditions {
  baseline: number;
  temperature: number;
  crowd: number;
  disruption: number;
  serviceBonus: number;
}

export class CustomerNeeds {
  hunger: number;
  thirst: number;
  satisfaction = 88;
  mood: Mood = 'Happy';
  private disruption = 0;
  private pendingMood: Mood = 'Happy';
  private moodSeconds = 0;
  private premiumBonus = 0;
  private readonly purchaseRoll: number;
  private readonly productRoll: number;

  constructor(random: () => number = Math.random) {
    this.hunger = 12 + random() * 44;
    this.thirst = 12 + random() * 44;
    this.purchaseRoll = random();
    this.productRoll = random();
  }

  need(product: VendingProduct): number {
    return product === 'food' ? this.hunger : this.thirst;
  }

  preferredProduct(minimum: number): VendingProduct | undefined {
    if (Math.max(this.hunger, this.thirst) < minimum) return;
    return this.hunger > this.thirst ? 'food' : 'drink';
  }

  refreshmentChoices(): VendingProduct[] {
    const food = Math.max(0, this.hunger - 39), drink = Math.max(0, this.thirst - 39);
    const chance = Math.max(this.hunger, this.thirst) >= 70 ? .8 : .38;
    if (!food && !drink || this.purchaseRoll >= chance) return [];
    const first = this.productRoll * (food + drink) < food ? 'food' : 'drink';
    const second = first === 'food' ? 'drink' : 'food';
    return this.need(second) >= 40 ? [first, second] : [first];
  }

  serve(product: VendingProduct, tier: number): void {
    if (product === 'food') this.hunger = Math.max(0, this.hunger - 65);
    else this.thirst = Math.max(0, this.thirst - 75);
    this.premiumBonus = Math.max(this.premiumBonus, tier >= 4 ? 5 : 0);
  }

  update(seconds: number, conditions: GuestConditions): void {
    const { baseline, temperature, crowd, disruption, serviceBonus } = conditions;
    const hours = seconds / SECONDS_PER_GAME_HOUR;
    this.hunger = clamp(this.hunger + hours * 9);
    this.thirst = clamp(this.thirst + hours * (12 + Math.max(0, temperature - 25) * 1.6));
    this.disruption += (disruption - this.disruption) * (1 - Math.exp(-seconds / (disruption > this.disruption ? 3 : 16)));
    const heat = temperature >= 35 ? 20 : temperature >= 30 ? 12 : temperature >= 26 ? 5 : temperature >= 20 ? -5 : 0;
    const penalty = (need: number, cap: number) => need < 70 ? 0 : need < 90 ? (need - 70) * .5 : 10 + (need - 90) * (cap - 10) / 10;
    const target = clamp(baseline - heat - Math.min(15, Math.max(0, crowd - 2) * 3) -
      penalty(this.hunger, 20) - penalty(this.thirst, 25) - this.disruption + serviceBonus + this.premiumBonus);
    this.satisfaction += (target - this.satisfaction) * (1 - Math.exp(-seconds / (target < this.satisfaction ? 3 : 8)));
    const next = this.satisfaction < 40 ? 'Angry' : this.satisfaction < 75 ? 'Neutral' : 'Happy';
    if (next !== this.pendingMood) {
      this.pendingMood = next;
      this.moodSeconds = 0;
    }
    this.moodSeconds += seconds;
    if (this.moodSeconds >= 2.5) this.mood = this.pendingMood;
  }
}
