import { electricalDemand, INFRASTRUCTURE_CATALOG, type ElectricalConsumer } from '../data/infrastructure.ts';
import type { PowerForecast } from '../systems/GameZonePower.ts';
import type { InfrastructureProvider } from '../systems/InfrastructureSystem.ts';
import { serverWaterPerHour, tankCapacity, tankPumpRate, WATER_PRICE_PER_LITRE, WATER_TANK_PRICES, waterStock } from '../systems/GameZoneWater.ts';
import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { AC_NAMES, AC_PRICES } from '../systems/GameZoneCooling.ts';
import type { CoolingReadout } from '../systems/CoolingSystem.ts';
import { ISP_PLANS, ISP_UPGRADE_PRICES, NETWORK_NAMES, NETWORK_PRICES } from '../systems/GameZoneNetwork.ts';
import type { networkForecast } from '../systems/GameZoneNetwork.ts';
import type { Activity } from '../systems/LoungeOperations.ts';
import { RESOURCE_METERS, ResourceMeters, type ResourceKey, type ResourceReadings } from './ResourceMeters.ts';

export const GENERATOR_PRICES = [800, 1400, 2800, 5600, 10000] as const;
export type UtilityAction = 'buy' | 'buy-tank' | 'buy-ac' | 'move-ac' | 'upgrade' | 'repair' | 'upgrade-isp' | 'buy-router' | 'buy-server' | 'request-water-refill';

export class UtilityPanel {
  private readonly dialog = document.createElement('dialog');
  private readonly status = document.createElement('output');
  private readonly waterStatus = document.createElement('output');
  private readonly coolingStatus = document.createElement('output');
  private readonly networkStatus = document.createElement('output');
  private readonly overview = document.createElement('output');
  private readonly issues = document.createElement('div');
  private readonly navigation = document.createElement('nav');
  private readonly meters = new ResourceMeters(key => this.onSection?.(key));
  private readonly detail = document.createElement('p');
  private selected?: ResourceKey;
  private issueKey = '';
  private readonly units = document.createElement('div');
  private readonly error = document.createElement('p');
  onAction?: (action: UtilityAction, id?: string) => void;
  onLocate?: (issue: Activity) => void;
  onSection?: (key: ResourceKey) => void;
  actualPower = (_id: string) => 0;
  lightingLevel = () => 1;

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
    this.detail.className = 'utility-resource-detail';
    this.issues.className = 'utility-issues';
    this.navigation.className = 'utility-navigation';
    this.dialog.append(this.meters.element, this.overview, this.navigation, this.detail, this.status, this.waterStatus,
      this.coolingStatus, this.networkStatus, this.units, this.issues, this.error);
    parent.append(this.dialog);
  }

  get isOpen(): boolean { return this.dialog.open; }

  close(): void { this.dialog.close(); }

  open(providers: InfrastructureProvider[], ispTier = 1, network = false, selected?: ResourceKey): void {
    this.selected = selected;
    this.error.textContent = '';
    this.renderUnits(providers, ispTier, network);
    if (!this.dialog.open) this.dialog.showModal();
  }

  updateResources(readings: ResourceReadings, details: Record<ResourceKey, string>): void {
    if (!this.isOpen) return;
    this.meters.update(readings);
    this.detail.textContent = this.selected ? details[this.selected] : 'Select a resource to view its supply and equipment.';
  }

  update(power: PowerForecast, actualKw: number, unpowered: number): void {
    if (!this.isOpen) return;
    this.status.textContent = `${actualKw.toFixed(2)} kW in use · ${power.peakKw.toFixed(2)} kW peak · ${power.availableKw.toFixed(2)} / ${power.installedKw} kW available · ${unpowered} offline`;
    for (const value of this.units.querySelectorAll<HTMLElement>('[data-power-id]')) {
      const actual = this.actualPower(value.dataset.powerId!).toFixed(3) + ' kW now';
      if (value.textContent !== actual) value.textContent = actual;
    }
  }

  private powerRow(id: string, kind: ElectricalConsumer, tier: number, canUpgrade = true): HTMLElement {
    const line = document.createElement('small');
    const now = document.createElement('span');
    now.dataset.powerId = id;
    const { idle, peak } = electricalDemand(kind, tier);
    const next = canUpgrade && tier < 5 ? electricalDemand(kind, tier + 1).peak : undefined;
    line.append(now, ` · ${idle.toFixed(3)} kW idle · ${peak.toFixed(3)} kW peak` +
      (next === undefined ? '' : ` → ${next.toFixed(3)} kW next tier (+${(next - peak).toFixed(3)} kW)`));
    return line;
  }

  updateWater(providers: InfrastructureProvider[], powered: boolean, refilling: boolean,
    serverDemand: number, drinkDemand: number, pumpRate: number): void {
    if (!this.isOpen) return;
    const { litres, capacity, level } = waterStock(providers);
    const state = !powered ? 'Pump offline' : refilling ? 'Refill in progress' : level;
    const request = this.units.querySelector<HTMLButtonElement>('[data-request-water]');
    if (request) request.disabled = capacity - litres < 1;
    this.waterStatus.textContent = `${litres.toFixed(1)} / ${capacity.toLocaleString()} L stocked · ${state} · $${WATER_PRICE_PER_LITRE.toFixed(2)}/L.
      Per game hour · ${(serverDemand + drinkDemand).toFixed(1)} L demand (${serverDemand.toFixed(1)} server cooling + ${drinkDemand.toFixed(1)} active drinks)
      · ${powered ? pumpRate : 0} L pump delivery.`;
  }

  updateCooling(readout: CoolingReadout): void {
    if (!this.isOpen) return;
    this.coolingStatus.textContent = `Cooling · ${readout.ambient.toFixed(1)}°C average · ${readout.hottest.toFixed(1)}°C equipment peak · ${readout.powered}/${readout.installed} AC supplied · ${readout.projectedKw.toFixed(1)} kW draw`;
  }

  updateNetwork(readout: ReturnType<typeof networkForecast>): void {
    if (!this.isOpen) return;
    this.networkStatus.textContent = `Internet · ${readout.bandwidthDemand}/${readout.bandwidth.toFixed(0)} Mbps · ${readout.connectivity}. Server · ${readout.serverDemand}/${readout.serverCapacity.toFixed(0)} units · ${readout.serverStatus}. Affected · ${readout.bandwidthLimited} internet / ${readout.serverLimited} server sessions. Draw · ${readout.power.toFixed(2)} kW · ${readout.waterPerHour.toFixed(1)} L/game hour.`;
  }

  updateOverview(summary: string, issues: Activity[]): void {
    if (!this.isOpen) return;
    this.overview.textContent = summary;
    const key = issues.map(issue => issue.id + issue.label).join('|');
    if (key === this.issueKey) return;
    this.issueKey = key;
    this.issues.replaceChildren();
    for (const issue of issues.slice(0, 12)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'staff-action-btn';
      button.textContent = issue.label;
      button.title = issue.detail ?? '';
      button.onclick = () => { this.dialog.close(); this.onLocate?.(issue); };
      this.issues.append(button);
    }
  }

  private networkTab = false;

  renderUnits(providers: InfrastructureProvider[], ispTier = 1, network = this.networkTab): void {
    this.networkTab = network;
    const generators = providers.filter(provider => provider.kind === 'generator');
    const button = (label: string, action: UtilityAction, id?: string) => {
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
    this.dialog.querySelector('h3')!.textContent = 'Game Zone Infrastructure';
    this.dialog.setAttribute('aria-label', 'Game Zone Infrastructure');
    this.navigation.replaceChildren();
    const detailHeading = document.createElement('h4');
    detailHeading.textContent = this.selected ? RESOURCE_METERS[this.selected].name : 'Infrastructure equipment';
    this.navigation.append(detailHeading);
    this.status.hidden = this.selected !== 'power';
    this.waterStatus.hidden = this.selected !== 'water';
    this.coolingStatus.hidden = this.selected !== 'cooling';
    this.networkStatus.hidden = !network;
    for (const [label, selected] of [['Power & utilities', false], ['Network equipment', true]] as const) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'staff-action-btn';
      tab.textContent = label;
      tab.setAttribute('aria-pressed', String(network === selected));
      tab.onclick = () => this.onSection?.(selected ? 'internet' : 'power');
      this.navigation.append(tab);
    }
    if (this.selected === 'food' || this.selected === 'drinks') return;
    if (network) {
      const plan = document.createElement('section');
      plan.className = 'finance-report utility-generator';
      plan.append(`ISP plan · ${ISP_PLANS[ispTier - 1].toLocaleString()} Mbps`);
      if (ispTier < 5) plan.append(button(`Upgrade plan · $${ISP_UPGRADE_PRICES[ispTier].toLocaleString()}`, 'upgrade-isp'));
      if (this.selected !== 'server') this.units.append(plan);
      const counts = { network: 0, server: 0 };
      for (const unit of providers) {
        const kind = unit.kind;
        if (kind !== 'network' && kind !== 'server') continue;
        if (this.selected === 'server' && kind !== 'server' || this.selected === 'internet' && kind !== 'network') continue;
        const row = document.createElement('section');
        row.className = 'finance-report utility-generator';
        const units = kind === 'network' ? 'Mbps' : 'units';
        row.append(`${kind === 'network' ? 'Router' : 'Server'} ${++counts[kind]} · ${NETWORK_NAMES[kind][unit.tier - 1]} · Tier ${unit.tier} · ${INFRASTRUCTURE_CATALOG[kind].capacities[unit.tier - 1]} ${units} · Condition ${Math.floor(unit.condition)}%`);
        row.append(this.powerRow(unit.id, kind, unit.tier));
        if (kind === 'server') {
          const now = serverWaterPerHour(unit.tier);
          row.append(`Cooling water · ${now} L/game hour` + (unit.tier < 5
            ? ` → ${serverWaterPerHour(unit.tier + 1)} L/game hour after upgrade` : ''));
          const capacities = INFRASTRUCTURE_CATALOG.server.capacities;
          if (unit.tier < 5) row.append(`Server capacity after upgrade · ${capacities[unit.tier]} units (+${capacities[unit.tier] - capacities[unit.tier - 1]})`);
        }
        if (unit.tier < 5) row.append(button(`Upgrade · $${NETWORK_PRICES[kind][unit.tier].toLocaleString()}`, 'upgrade', unit.id));
        if (unit.condition < 100) row.append(button('Restore condition', 'repair', unit.id));
        this.units.append(row);
      }
      for (const kind of ['network', 'server'] as const) {
        if (this.selected === 'server' && kind !== 'server' || this.selected === 'internet' && kind !== 'network') continue;
        const max = INFRASTRUCTURE_CATALOG[kind].maxUnits;
        if (counts[kind] < max) this.units.append(button(
          `Add ${kind === 'network' ? 'router' : 'server'} · ${counts[kind]}/${max} · $${NETWORK_PRICES[kind][0].toLocaleString()}`,
          kind === 'network' ? 'buy-router' : 'buy-server'));
      }
      return;
    }
    if (!this.selected || this.selected === 'power') {
    for (const [index, provider] of generators.entries()) {
      const row = document.createElement('section');
      row.className = 'finance-report utility-generator';
      const title = document.createElement('strong');
      title.textContent = `Generator ${index + 1} · Tier ${provider.tier} · ${INFRASTRUCTURE_CATALOG.generator.capacities[provider.tier - 1]} kW`;
      const condition = document.createElement('span');
      condition.textContent = `Condition ${Math.floor(provider.condition)}%`;
      row.append(title, condition);
      if (provider.tier < 5) {
        const capacities = INFRASTRUCTURE_CATALOG.generator.capacities;
        row.append(`Output after upgrade ${capacities[provider.tier]} kW (+${capacities[provider.tier] - capacities[provider.tier - 1]} kW)`);
      }
      if (provider.tier < 5) row.append(button(`Upgrade · $${GENERATOR_PRICES[provider.tier].toLocaleString()}`, 'upgrade', provider.id));
      if (provider.condition < 100) row.append(button('Restore condition', 'repair', provider.id));
      this.units.append(row);
    }
    if (generators.length < INFRASTRUCTURE_CATALOG.generator.maxUnits) {
      this.units.append(button(`Add generator · $${GENERATOR_PRICES[0].toLocaleString()}`, 'buy'));
    }
    const lighting = document.createElement('section');
    lighting.className = 'finance-report utility-generator';
    lighting.append('Lounge lighting ', this.powerRow('lounge-lighting', 'lighting', this.lightingLevel()));
    this.units.append(lighting);
    }
    if (!this.selected || this.selected === 'water') {
    const tanks = providers.filter(provider => provider.kind === 'waterTank');
    const waterHeading = document.createElement('h4');
    waterHeading.textContent = 'Water tanks';
    this.units.append(waterHeading);
    if (tanks.length) this.units.append('Water pump ', this.powerRow('water-pump', 'pump', 1, false));
    if (tanks.length) {
      const request = button('Request water refill', 'request-water-refill');
      request.dataset.requestWater = '';
      this.units.append(request, 'Stand on the refill marker or let a stock refiller complete the job. $0.05 per litre added.');
    }
    for (const [index, tank] of tanks.entries()) {
      const row = document.createElement('section');
      row.className = 'finance-report utility-generator';
      const title = document.createElement('strong');
      title.textContent = `Tank ${index + 1} · Tier ${tank.tier} · ${tankCapacity(tank.tier).toLocaleString()} L`;
      const flow = tankPumpRate(tank.tier) * SECONDS_PER_GAME_HOUR;
      row.append(title, `Pump delivery ${flow} L/game hour`);
      if (tank.tier < 5) row.append(`Next tier · ${tankCapacity(tank.tier + 1).toLocaleString()} L storage
        · ${tankPumpRate(tank.tier + 1) * SECONDS_PER_GAME_HOUR} L/game hour delivery`);
      if (tank.tier < 5) row.append(button(`Upgrade · $${WATER_TANK_PRICES[tank.tier].toLocaleString()}`, 'upgrade', tank.id));
      this.units.append(row);
    }
    if (tanks.length < INFRASTRUCTURE_CATALOG.waterTank.maxUnits) {
      this.units.append(button(`Add water tank · $${WATER_TANK_PRICES[0].toLocaleString()}`, 'buy-tank'));
    }
    }
    if (this.selected && this.selected !== 'cooling') return;
    const ac = providers.filter(provider => provider.kind === 'airConditioner');
    const coolingHeading = document.createElement('h4');
    coolingHeading.textContent = 'Air conditioning';
    this.units.append(coolingHeading);
    for (const [index, unit] of ac.entries()) {
      const row = document.createElement('section');
      row.className = 'finance-report utility-generator';
      const title = document.createElement('strong');
      title.textContent = `AC ${index + 1} · ${AC_NAMES[unit.tier - 1]} · Tier ${unit.tier} · Mount ${unit.mount! + 1}`;
      row.append(title);
      row.append(this.powerRow(unit.id, 'airConditioner', unit.tier));
      if (unit.tier < 5) row.append(button(`Upgrade · $${AC_PRICES[unit.tier].toLocaleString()}`, 'upgrade', unit.id));
      if (unit.condition < 100) row.append(button('Restore condition', 'repair', unit.id));
      if (ac.length < INFRASTRUCTURE_CATALOG.airConditioner.maxUnits) row.append(button('Move to next free mount', 'move-ac', unit.id));
      this.units.append(row);
    }
    if (ac.length < INFRASTRUCTURE_CATALOG.airConditioner.maxUnits) {
      this.units.append(button(`Add AC · $${AC_PRICES[0].toLocaleString()}`, 'buy-ac'));
    }
  }
}
