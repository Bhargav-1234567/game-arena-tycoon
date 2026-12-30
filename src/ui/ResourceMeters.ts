import { RESOURCE_ART, upgradeIcon } from './UpgradeIcons.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { utilityEnabled } from '../data/NetworkPolicy.ts';
export const RESOURCE_METERS = {
  power: { name: 'Power', unit: 'kW', icon: 'electricity' },
  water: { name: 'Water', unit: 'L', icon: 'water-bottle' },
  internet: { name: 'Internet', unit: 'Mbps', icon: 'network' },
  server: { name: 'Servers', unit: 'units', icon: 'computer' },
  cooling: { name: 'Equipment Cooling', unit: '', icon: 'sun' },
  peopleCooling: { name: 'People Cooling', unit: '', icon: 'sun' },
  food: { name: 'Snacks', unit: '', icon: 'food' },
  drinks: { name: 'Drinks', unit: '', icon: 'coffee' },
} as const;

export type ResourceKey = keyof typeof RESOURCE_METERS;
export const VISIBLE_RESOURCES = (Object.keys(RESOURCE_METERS) as ResourceKey[]).filter(utilityEnabled);
export interface ResourceMeterReading {
  value: number;
  capacity: number;
  mode: 'demand' | 'stock';
  detail: string;
  shortage?: boolean;
  warning?: boolean;
}
export type ResourceReadings = Record<ResourceKey, ResourceMeterReading>;

export function meterState(reading: ResourceMeterReading) {
  const { value, capacity, mode } = reading;
  const fraction = capacity > 0 ? value / capacity : 0;
  if (reading.shortage || (mode === 'demand' ? value > capacity + 1e-8 : capacity > 0 && value <= 0)) return 'shortage';
  if (reading.warning || (mode === 'demand' ? fraction >= .8 : capacity > 0 && fraction <= .3)) return 'warning';
  return capacity > 0 ? 'good' : 'idle';
}

export class ResourceMeters {
  readonly element = document.createElement('div');
  private readonly cards = new Map<ResourceKey, { button: HTMLButtonElement; value: HTMLElement; detail: HTMLElement; fill: HTMLElement }>();

  constructor(onSelect: (key: ResourceKey) => void, compact = false) {
    this.element.className = compact ? 'resource-meters resource-meters-compact' : 'resource-meters';
    this.element.setAttribute('aria-label', 'Game Zone resources');
    for (const key of VISIBLE_RESOURCES) {
      const { name } = RESOURCE_METERS[key];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'resource-meter';
      if (compact) button.dataset.trainingMeter = key;
      const icon = upgradeIcon(RESOURCE_ART[key]);
      button.innerHTML = `${compact ? icon : ''}<span class="resource-meter-label">${compact ? '' : icon}${name}</span>
        <strong>—</strong><span class="resource-meter-track" aria-hidden="true"><i></i></span><small></small>`;
      button.onclick = () => onSelect(key);
      this.element.append(button);
      this.cards.set(key, { button, value: button.querySelector('strong')!, detail: button.querySelector('small')!, fill: button.querySelector('i')! });
    }
  }

  setSelected(selected?: ResourceKey): void {
    for (const [key, card] of this.cards) {
      const active = key === selected;
      card.button.dataset.selected = String(active);
      card.button.setAttribute('aria-pressed', String(active));
    }
  }

  update(readings: ResourceReadings): void {
    const format = (number: number) => number.toLocaleString(undefined, { maximumFractionDigits: 2 });
    for (const [key, card] of this.cards) {
      const reading = readings[key];
      const { name, unit } = RESOURCE_METERS[key];
      const state = meterState(reading);
      const label = reading.mode === 'demand' && reading.value > reading.capacity + 1e-8
        ? `${format(reading.value - reading.capacity)} ${unit} short · ${reading.detail}` : reading.detail;
      const value = `${format(reading.value)} / ${format(reading.capacity)}${unit ? ' ' + unit : ''}`;
      card.button.dataset.state = state;
      if (card.value.textContent !== value) card.value.textContent = value;
      if (card.detail.textContent !== label) card.detail.textContent = label;
      card.button.title = `${name} · ${value} · ${label}`;
      card.button.setAttribute('aria-label', state + ' · ' + card.button.title);
      if (SHOW_PROGRESS_BARS) card.fill.style.width = `${reading.capacity > 0 ? Math.min(100, reading.value / reading.capacity * 100) : state === 'shortage' ? 100 : 0}%`;
    }
  }
}
