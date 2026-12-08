import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { PowerForecast } from '../systems/GameZonePower.ts';
import type { InfrastructureProvider } from '../systems/InfrastructureSystem.ts';

export const GENERATOR_PRICES = [800, 1400, 2800, 5600, 10000] as const;

export class UtilityPanel {
  private readonly dialog = document.createElement('dialog');
  private readonly status = document.createElement('output');
  private readonly units = document.createElement('div');
  private readonly error = document.createElement('p');
  onAction?: (action: 'buy' | 'upgrade' | 'repair', id?: string) => void;

  constructor(parent: HTMLElement) {
    this.dialog.className = 'utility-panel stats-modal-card';
    this.dialog.setAttribute('aria-label', 'Game Zone power and utilities');
    this.dialog.innerHTML = '<header class="modal-header"><h3>Power &amp; Utilities</h3><button type="button" class="close-btn" aria-label="Close utilities">×</button></header>';
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    this.dialog.addEventListener('click', event => {
      if (event.target !== this.dialog) return;
      const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
        this.dialog.close();
      }
    });
    this.error.setAttribute('role', 'alert');
    this.dialog.append(this.status, this.units, this.error);
    parent.append(this.dialog);
  }

  get isOpen(): boolean { return this.dialog.open; }

  open(providers: InfrastructureProvider[]): void {
    this.renderUnits(providers);
    if (!this.dialog.open) this.dialog.showModal();
  }

  update(power: PowerForecast, actualKw: number, unpowered: number): void {
    if (!this.isOpen) return;
    this.status.textContent = `${actualKw.toFixed(2)} kW in use · ${power.peakKw.toFixed(2)} kW peak · ${power.availableKw.toFixed(2)} / ${power.installedKw} kW available · ${unpowered} offline`;
  }

  renderUnits(providers: InfrastructureProvider[]): void {
    const generators = providers.filter(provider => provider.kind === 'generator');
    const button = (label: string, action: 'buy' | 'upgrade' | 'repair', id?: string) => {
      const element = document.createElement('button');
      element.type = 'button'; element.className = 'staff-action-btn'; element.textContent = label;
      element.onclick = () => {
        this.error.textContent = '';
        try { this.onAction?.(action, id); }
        catch (error) { this.error.textContent = error instanceof Error ? error.message : 'Utility action failed.'; }
      };
      return element;
    };
    this.units.replaceChildren();
    for (const [index, provider] of generators.entries()) {
      const row = document.createElement('section');
      row.className = 'finance-report utility-generator';
      const title = document.createElement('strong');
      title.textContent = `Generator ${index + 1} · Tier ${provider.tier} · ${INFRASTRUCTURE_CATALOG.generator.capacities[provider.tier - 1]} kW`;
      const condition = document.createElement('span');
      condition.textContent = `Condition ${Math.floor(provider.condition)}%`;
      row.append(title, condition);
      if (provider.tier < 5) row.append(button(`Upgrade · $${GENERATOR_PRICES[provider.tier].toLocaleString()}`, 'upgrade', provider.id));
      if (provider.condition < 100) row.append(button('Restore condition', 'repair', provider.id));
      this.units.append(row);
    }
    if (generators.length < INFRASTRUCTURE_CATALOG.generator.maxUnits) {
      this.units.append(button(`Add generator · $${GENERATOR_PRICES[0].toLocaleString()}`, 'buy'));
    }
  }
}
