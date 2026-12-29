import type { DiamondPayments } from './DiamondPayments.ts';
import type { DiamondPayment } from './../data/DiamondEconomy.ts';
import { upgradeBoard, upgradeShell } from './UpgradeModel.ts';
import { upgradeIcon, UTILITY_ART } from './UpgradeIcons.ts';
import { bindDrawerHandle, bindMobileDetails } from './UtilityDrawer.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { NETWORK_ENABLED, utilityEnabled } from '../data/NetworkPolicy.ts';
import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { electricalDemand, INFRASTRUCTURE_CATALOG, type ElectricalConsumer } from '../data/infrastructure.ts';
import type { PowerForecast } from '../systems/GameZonePower.ts';
import type { InfrastructureProvider } from '../systems/InfrastructureSystem.ts';
import './WaterSupply.css';
import { waterForecast, type WaterDemand, serverWaterPerHour, tankCapacity, tankPumpRate, WATER_PRICE_PER_LITRE, WATER_TANK_PRICES, waterStock } from '../systems/GameZoneWater.ts';
import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { upgradePopularity } from '../data/EquipmentBalance.ts';
import { AC_NAMES, AC_PRICES, acCapacity } from '../systems/GameZoneCooling.ts';
import type { CoolingReadout } from '../systems/CoolingSystem.ts';
import { ISP_PLANS, ISP_UPGRADE_PRICES, NETWORK_NAMES, NETWORK_PRICES } from '../systems/GameZoneNetwork.ts';
import type { networkForecast } from '../systems/GameZoneNetwork.ts';
import type { Activity } from '../systems/LoungeOperations.ts';
import { ResourceMeters, type ResourceKey, type ResourceReadings } from './ResourceMeters.ts';

export const GENERATOR_PRICES = [800, 1400, 2800, 5600, 10000] as const;
export type UtilityAction = 'buy' | 'buy-tank' | 'buy-ac' | 'move-ac' | 'upgrade' | 'repair' | 'upgrade-isp' | 'buy-router' | 'buy-server' | 'request-water-refill';

interface CardSpec {
  label: string;
  value: string | HTMLElement;
  accent?: boolean;
}

interface UnitCardOptions {
  icon: string;
  art: keyof typeof UTILITY_ART;
  title: string;
  subtitle?: string;
  tier?: number;
  badge?: string;
  condition?: number;
  specs: CardSpec[];
  actions?: HTMLButtonElement[];
}

export class UtilityPanel {
  payments?: DiamondPayments;
  private readonly dialog = document.createElement('dialog');
  private readonly status = document.createElement('output');
  private readonly waterStatus = document.createElement('output');
  private readonly coolingStatus = document.createElement('output');
  private readonly networkStatus = document.createElement('output');
  private readonly overview = document.createElement('output');
  private readonly issuesWrap = document.createElement('details');
  private readonly alertCount = document.createElement('summary');
  private readonly body = document.createElement('div');
  private readonly equipmentDetail = document.createElement('section');
  private readonly equipmentList = document.createElement('div');
  private activeEquipment = 0;
  private expandedCards = new Set<string>();
  private equipmentKey = '';
  private readonly issues = document.createElement('div');
  private readonly summary = document.createElement('output');
  private readonly telemetryDetails = document.createElement('details');
  private readonly tabs = document.createElement('nav');
  private readonly meters = new ResourceMeters(key => this.onSection?.(key));
  private readonly telemetry = document.createElement('section');
  private readonly detail = document.createElement('p');
  private selected?: ResourceKey;
  private issueKey = '';
  private readonly units = document.createElement('div');
  private readonly error = document.createElement('p');
  onAction?: (action: UtilityAction, id?: string, payment?: DiamondPayment) => void;
  onLocate?: (issue: Activity) => void;
  onLeaveResource?: (key: ResourceKey) => void;
  onSection?: (key: ResourceKey) => void;
  waterWarning = (_extra: number) => '';
  actualPower = (_id: string) => 0;
  lightingLevel = () => 1;

  constructor(parent: HTMLElement) {
    this.dialog.className = 'utility-panel stats-modal-card';
    this.dialog.setAttribute('aria-label', 'Game Zone power and utilities');
    this.dialog.innerHTML = `<header class="modal-header">
      <div class="modal-title-wrap">
        <div class="hq-emblem" aria-hidden="true">${upgradeIcon('tab_power')}</div>
        <div>
          <h3>Utilities</h3>
        </div>
      </div>
      <button type="button" class="close-btn game-close-btn" aria-label="Close utilities">✕</button>
    </header>`;
    this.dialog.addEventListener('close', () => {
      if (!this.dialog.open && this.selected) this.onLeaveResource?.(this.selected);
    });
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    dismissOnBackdrop(this.dialog, () => this.close(), event => isOutsideDialog(event, this.dialog));
    this.error.className = 'utility-error';
    this.error.setAttribute('role', 'alert');
    this.overview.className = 'utility-overview-line';
    this.detail.className = 'utility-resource-detail';
    this.telemetry.className = 'utility-telemetry-bar';
    this.summary.className = 'utility-summary';
    this.telemetryDetails.className = 'utility-details';
    const telemetryLabel = document.createElement('summary');
    telemetryLabel.textContent = 'More information';
    this.telemetryDetails.append(telemetryLabel, this.overview, this.detail, this.status, this.waterStatus, this.coolingStatus, this.networkStatus);
    this.telemetry.append(this.summary, this.telemetryDetails);
    this.units.className = 'utility-units';
    this.issuesWrap.className = 'utility-issues-panel';
    this.issuesWrap.hidden = true;
    const issuesHead = this.alertCount;
    issuesHead.className = 'utility-issues-head';
    issuesHead.innerHTML = upgradeIcon('action_repair') + '<strong>Needs attention</strong><small>Tap to locate</small>';
    this.issues.className = 'utility-issues';
    this.issuesWrap.append(issuesHead, this.issues);
    this.body.className = 'utility-body';
    this.body.append(this.units, this.issuesWrap, this.error);
    const handle = document.createElement('div');
    handle.className = 'utility-drawer-handle';
    handle.setAttribute('aria-hidden', 'true');
    bindDrawerHandle(handle, () => this.close());
    this.dialog.prepend(handle);
    this.meters.element.hidden = true;
    this.tabs.className = 'utility-tabs';
    this.tabs.setAttribute('aria-label', 'Utility categories');
    const categories: [ResourceKey, string, string][] = [
      ['power', 'Power', 'electricity'], ['water', 'Water', 'water-bottle'], ['internet', 'Internet', 'network'], ['server', 'Servers', 'computer'], ['cooling', 'Cooling', 'sun'], ['food', 'Snacks', ''], ['drinks', 'Drinks', '']
    ];
    const paths = ['tab_power','tab_water','tab_internet','tab_servers','tab_cooling','tab_snacks','tab_drinks'] as const;
    categories.forEach(([key, label], i) => {
      if (!utilityEnabled(key)) return;
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.resource = key;
      button.innerHTML = `${upgradeIcon(paths[i])}<span>${label}</span>`;
      button.onclick = () => { this.onSection?.(key); };
      this.tabs.append(button);
    });
    this.dialog.append(this.meters.element, this.tabs, this.telemetry, this.body);
    parent.append(this.dialog);
  }

  get isOpen(): boolean { return this.dialog.open; }

  close(): void { this.dialog.close(); }

  open(providers: InfrastructureProvider[], ispTier = 1, network = false, selected?: ResourceKey): void {
    const next = selected && utilityEnabled(selected) ? selected : NETWORK_ENABLED && network ? 'internet' : 'power';
    if (this.dialog.open && this.selected && next !== this.selected) this.onLeaveResource?.(this.selected);
    if (next !== this.selected) { this.activeEquipment = 0; this.equipmentKey = ''; }
    this.selected = next;
    this.meters.setSelected(this.selected);
    this.tabs.querySelectorAll<HTMLButtonElement>('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.resource === this.selected)));
    this.summary.textContent = '';
    this.telemetryDetails.open = false;
    this.error.textContent = '';
    this.renderUnits(providers, ispTier, network);
    // Native modal must be connected before entering the top layer.
    if (!this.dialog.isConnected) document.body.append(this.dialog);
    if (!this.dialog.open) this.dialog.showModal();
  }

  updateResources(readings: ResourceReadings, details: Record<ResourceKey, string>): void {
    if (!this.isOpen) return;
    this.meters.update(readings);
    if (this.selected === 'food' || this.selected === 'drinks') this.summary.textContent = details[this.selected];
    this.detail.textContent = this.selected ? details[this.selected] : 'Select a resource to view its supply and equipment.';
  }

  update(power: PowerForecast, actualKw: number, unpowered: number): void {
    if (!this.isOpen) return;
    if (this.selected === 'power') this.setSummary(`${actualKw.toFixed(1)} / ${power.availableKw.toFixed(1)} kW`, unpowered ? `${unpowered} offline` : 'No devices offline', !unpowered);
    this.status.textContent = `${actualKw.toFixed(2)} kW in use · ${power.peakKw.toFixed(2)} kW peak · ${power.availableKw.toFixed(2)} / ${power.installedKw} kW available · ${unpowered} offline`;
    for (const value of this.units.querySelectorAll<HTMLElement>('[data-power-id]')) {
      const actual = this.actualPower(value.dataset.powerId!).toFixed(3) + ' kW now';
      if (value.textContent !== actual) value.textContent = actual;
    }
  }

  private powerSpecs(id: string, kind: ElectricalConsumer, tier: number, canUpgrade = true): CardSpec[] {
    const now = document.createElement('span');
    now.dataset.powerId = id;
    now.textContent = '0.000 kW now';
    const { idle, peak } = electricalDemand(kind, tier);
    const next = canUpgrade && tier < 5 ? electricalDemand(kind, tier + 1).peak : undefined;
    const specs: CardSpec[] = [
      { label: 'Live draw', value: now },
      { label: 'Load range', value: `${idle.toFixed(3)} kW idle · ${peak.toFixed(3)} kW peak` },
    ];
    if (next !== undefined) {
      specs.push({ label: 'Next tier peak', value: `${next.toFixed(3)} kW (+${(next - peak).toFixed(3)} kW)`, accent: true });
    }
    return specs;
  }

  updateWater(providers: InfrastructureProvider[], powered: boolean, refilling: boolean,
    use: WaterDemand | undefined, serverDemand: number, drinkDemand: number, pumpRate: number): void {
    if (!this.isOpen) return;
    const { litres, capacity, level } = waterStock(providers);
    const demand = (use?.total ?? 0) + serverDemand + drinkDemand;
    const flow = powered ? pumpRate * SECONDS_PER_GAME_HOUR : 0;
    const state = !powered ? 'Pump offline' : refilling ? 'Refilling' : level;
    const request = this.units.querySelector<HTMLButtonElement>('[data-request-water]');
    const stock = litres.toFixed(1) + ' / ' + capacity.toLocaleString() + ' L';
    const { remaining, delivery, recommended, overloaded } = waterForecast(litres, demand, flow);
    if (this.selected === 'water') this.setSummary(stock, state + ' · ' + remaining, powered && level === 'normal');
    this.waterStatus.textContent = stock + ' · ' + state + ' · ' + demand.toFixed(1) + ' L/game hr · ' + remaining;
    if (!request) return;
    request.disabled = capacity - litres < 1 || refilling;
    const cost = ((capacity - litres) * WATER_PRICE_PER_LITRE).toFixed(2);
    const caption = refilling ? 'Refilling' : capacity - litres < 1 ? 'Full' : 'Refill · $' + cost;
    if (request.lastChild?.nodeType === Node.TEXT_NODE) request.lastChild.textContent = caption;
    const pane = request.closest('.um-card')?.querySelector('.um-benefits');
    if (!pane) return;
    let stats = pane.querySelector<HTMLDListElement>('.water-breakdown');
    if (!stats) {
      stats = document.createElement('dl');
      stats.className = 'water-breakdown';
      pane.querySelector('.um-benefit-title')?.after(stats);
    }
    const rate = (value = 0) => value.toFixed(1) + ' L/h';
    const rows = [
      ['Water supply', stock], ['Demand', rate(demand)], ['Supply remaining', remaining],
      ['Guests & staff', rate(use?.people)], ['Gaming stations', rate(use?.stations)],
      ['Arcade, sports & VR', rate(use?.recreation)], ['AC cooling', rate(use?.cooling)],
      ['Snack vending', rate(use?.snacks)], ['Drink sales (last game hour)', rate(drinkDemand)],
      ['Lounge & reception', rate(use?.operations)], ['Server cooling', rate(serverDemand)],
      ['Pump capacity', rate(flow)], ['Recommended for 24h', recommended.toLocaleString() + ' L']
    ];
    const message = level === 'empty' ? 'Empty · Drinks stopped, cooling −25%, comfort −15'
      : level === 'critical' ? 'Critical · Comfort −5. Refill now.'
      : level === 'warning' ? 'Low · Refill available at the blue circle.' : '';
    if (message) rows.unshift([message, '']);
    if (overloaded) rows.unshift(['Pump limited to ' + rate(delivery) + ' · Add or upgrade a tank.', '']);
    else if (recommended > capacity) rows.splice(3, 0, ['Upgrade or add a tank for 24h of supply.', '']);
    const signature = JSON.stringify(rows);
    if (stats.dataset.reading !== signature) {
      stats.dataset.reading = signature;
      stats.replaceChildren();
      for (const [label, value] of rows) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        if (!value) dt.className = 'water-caution';
        stats.append(dt, dd);
      }
    }
  }

  private setSummary(value: string, status: string, good: boolean): void {
    const primary = document.createElement('strong'); primary.textContent = value;
    const secondary = document.createElement('span'); secondary.textContent = `${good ? '✓ ' : ''}${status}`;
    secondary.className = good ? 'good' : 'warning';
    this.summary.replaceChildren(primary, secondary);
  }

  updateCooling(readout: CoolingReadout): void {
    if (!this.isOpen) return;
    const pcs = `Equipment ${readout.pcDemand} / ${readout.pcCapacity}`;
    const people = `People ${readout.peopleDemand} / ${readout.peopleCapacity}`;
    if (this.selected === 'cooling') this.setSummary(`${pcs} · ${people}`,
      `${readout.powered}/${readout.installed} ACs powered`,
      readout.pcDemand <= readout.pcCapacity && readout.peopleDemand <= readout.peopleCapacity);
    this.coolingStatus.textContent = `${pcs} cooling units · ${people} occupants · ${readout.projectedKw.toFixed(1)} kW draw`;
  }

  updateNetwork(readout: ReturnType<typeof networkForecast>): void {
    if (!NETWORK_ENABLED) return;
    if (!this.isOpen) return;
    if (this.selected === 'internet') this.setSummary(`${readout.bandwidthDemand}/${readout.bandwidth.toFixed(0)} Mbps`, String(readout.connectivity), readout.bandwidthLimited === 0);
    if (this.selected === 'server') this.setSummary(`${readout.serverDemand}/${readout.serverCapacity.toFixed(0)} units`, String(readout.serverStatus), readout.serverLimited === 0);
    this.networkStatus.textContent = `Internet · ${readout.bandwidthDemand}/${readout.bandwidth.toFixed(0)} Mbps · ${readout.connectivity} · Server ${readout.serverDemand}/${readout.serverCapacity.toFixed(0)} units (${readout.serverStatus}) · Affected: ${readout.bandwidthLimited} internet / ${readout.serverLimited} server · ${readout.power.toFixed(2)} kW · ${readout.waterPerHour.toFixed(1)} L/hr`;
  }

  updateOverview(summary: string, issues: Activity[]): void {
    if (!this.isOpen) return;
    this.overview.textContent = summary;
    const key = issues.map(issue => issue.id + issue.label).join('|');
    if (key === this.issueKey) return;
    this.issueKey = key;
    this.issues.replaceChildren();
    this.issuesWrap.hidden = issues.length === 0;
    this.alertCount.textContent = `⚠ ${issues.length} alerts`;
    if (!issues.length) this.issuesWrap.open = false;
    for (const issue of issues.slice(0, 12)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'staff-action-btn utility-issue-chip';
      button.textContent = issue.label;
      button.title = issue.detail ?? '';
      button.onclick = () => { this.dialog.close(); this.onLocate?.(issue); };
      this.issues.append(button);
    }
  }

  private createButton(label: string, action: UtilityAction, id?: string, variant: 'upgrade' | 'repair' | 'secondary' = 'secondary', price?: number): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `staff-action-btn utility-btn-${variant}`;
    if (action === 'upgrade' && id) element.dataset.providerUpgrade = id;
    element.textContent = label.replace('Upgrade · ', 'Upgrade ').replace('Upgrade plan · ', 'Upgrade ');
    if (action === 'repair') { element.innerHTML = '<span class="utility-desktop-repair">Repair</span><span class="utility-mobile-repair">Restore</span>'; }
    if (variant !== 'secondary') {
      element.insertAdjacentHTML('afterbegin', upgradeIcon(action === 'repair' ? 'action_repair' :
        action === 'request-water-refill' ? 'action_refill' : 'action_upgrade'));
    }
    if (action === 'move-ac') { element.textContent = '↔'; element.setAttribute('aria-label', 'Move AC'); }
    if (price) this.payments?.offer(element, price);
    element.onclick = async () => {
      this.error.textContent = '';
      const payment = price ? await this.payments?.authorize(element) : undefined;
      if (payment === false) return;
      try { this.onAction?.(action, id, payment); }
      catch (error) { this.error.textContent = error instanceof Error ? error.message : 'Utility action failed.'; }
    };
    return element;
  }

  private createSectionHeader(icon: string, title: string, countText?: string): HTMLElement {
    const header = document.createElement('div');
    header.className = 'utility-section-head';
    const left = document.createElement('div');
    left.className = 'utility-section-title';
    left.innerHTML = `${upgradeIcon(icon === 'electricity' ? 'tab_power' : icon === 'sun' ? 'tab_cooling' : 'tab_water')}<h4></h4>`;
    left.querySelector('h4')!.textContent = title;
    header.append(left);
    if (countText) {
      const pill = document.createElement('span');
      pill.className = 'shift-day-pill';
      pill.textContent = countText;
      header.append(pill);
    }
    return header;
  }

  private createUnitCard(options: UnitCardOptions): HTMLElement {
    const card = document.createElement('section');
    card.className = 'utility-unit-card';

    const head = document.createElement('header');
    head.className = 'utility-card-head';
    const iconBox = document.createElement('div');
    iconBox.className = 'utility-card-icon';
    iconBox.innerHTML = upgradeIcon(UTILITY_ART[options.art]);

    const titleWrap = document.createElement('div');
    titleWrap.className = 'utility-card-titles';
    const title = document.createElement('strong');
    title.textContent = options.title;
    titleWrap.append(title);
    if (options.tier !== undefined) {
      if (SHOW_PROGRESS_BARS) {
        const levels = document.createElement('div');
        levels.className = 'utility-level-bars';
        levels.setAttribute('aria-label', `Level ${options.tier} of 5`);
        for (let i = 1; i <= 5; i++) {
          const segment = document.createElement('i');
          if (i <= options.tier) segment.className = 'filled';
          levels.append(segment);
        }
        titleWrap.append(levels);
      } else {
        title.append(' - Lv ' + options.tier);
      }
    }
    if (options.subtitle) {
      const sub = document.createElement('span');
      sub.textContent = options.subtitle;
      titleWrap.append(sub);
    }

    const badges = document.createElement('div');
    badges.className = 'utility-card-badges';
    if (options.tier !== undefined) {
      const tier = document.createElement('span');
      tier.className = 'utility-tier-pill';
      tier.textContent = `Lv. ${options.tier}`;
      badges.append(tier);
    }
    if (options.badge) {
      const cap = document.createElement('span');
      cap.className = 'utility-cap-pill';
      cap.textContent = options.badge;
      badges.append(cap);
    }
    head.append(iconBox, titleWrap, badges);
    card.append(head);

    if (options.condition !== undefined) {
      const pct = Math.max(0, Math.min(100, Math.floor(options.condition)));
      const cond = document.createElement('div');
      cond.className = 'utility-condition';
      cond.dataset.state = pct <= 30 ? 'shortage' : pct < 75 ? 'warning' : 'good';
      cond.innerHTML = `<span>Condition</span><b>${pct}%</b><div class="utility-condition-track"><i></i></div>`;
      if (SHOW_PROGRESS_BARS) cond.querySelector('i')!.style.width = `${pct}%`;
      titleWrap.append(cond);
    }

    if (options.specs.length) {
      const specs = document.createElement('dl');
      specs.className = 'utility-specs';
      for (const spec of options.specs) {
        const dt = document.createElement('dt');
        dt.textContent = spec.label;
        const dd = document.createElement('dd');
        if (spec.accent) dd.className = 'text-teal';
        dd.append(spec.value);
        specs.append(dt, dd);
      }
      const details = document.createElement('details');
      details.className = 'utility-details';
      const summary = document.createElement('summary');
      summary.textContent = 'View details';
      const detailKey = `${this.selected}:${options.title}`;
      details.open = this.expandedCards.has(detailKey);
      details.addEventListener('toggle', () => { if (details.open) this.expandedCards.add(detailKey); else this.expandedCards.delete(detailKey); });
      details.append(summary, specs);
      card.append(details);
    }

    if (options.actions && options.actions.length) {
      const footer = document.createElement('div');
      footer.className = 'utility-card-actions';
      footer.append(...options.actions);
      card.insertBefore(footer, card.querySelector('.utility-details'));
    }

    bindMobileDetails(card);
    return card;
  }

  private createAddCard(label: string, action: UtilityAction): HTMLButtonElement {
    const btn = this.createButton(label, action, undefined, 'secondary');
    btn.className = 'utility-add-card';
    btn.disabled = true;
    btn.textContent = label.replace('+ Add', 'Floor pad ·');
    return btn;
  }

  private presentEquipment(): void {
    const cards = Array.from(this.units.querySelectorAll<HTMLElement>('.utility-unit-card'));
    const additions = Array.from(this.units.querySelectorAll<HTMLButtonElement>('.utility-add-card'));
    const headings = Array.from(this.units.querySelectorAll<HTMLElement>('.utility-section-head'));
    if (!cards.length && !additions.length) return;
    const key = cards.map(card => card.querySelector('.utility-card-titles strong')?.textContent).join('|');
    if (key !== this.equipmentKey) this.activeEquipment = 0;
    this.equipmentKey = key;
    this.activeEquipment = Math.min(this.activeEquipment, Math.max(0, cards.length - 1));
    const list = this.equipmentList;
    list.className = 'utility-equipment-list';
    list.replaceChildren();
    const detail = this.equipmentDetail;
    detail.className = 'utility-equipment-detail';
    detail.replaceChildren();
    const selectors: HTMLButtonElement[] = [];
    const select = (index: number) => {
      this.activeEquipment = index;
      selectors.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      // Keep all cards mounted so existing live update queries still find their nodes.
      cards.forEach((card, i) => { card.dataset.selected = String(i === index); });
    };
    cards.forEach((card, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'utility-equipment-slot';
      const upgrade = card.querySelector<HTMLElement>('[data-provider-upgrade]');
      if (upgrade) button.dataset.providerSlot = upgrade.dataset.providerUpgrade;
      const icon = card.querySelector('.utility-card-icon img')?.cloneNode(true);
      if (icon) button.append(icon);
      const name = document.createElement('strong');
      name.textContent = card.querySelector('.utility-card-titles strong')?.textContent ?? '';
      const level = document.createElement('small');
      level.textContent = card.querySelector('.utility-tier-pill')?.textContent ?? '';
      button.append(name, level);
      button.onclick = () => select(index);
      selectors.push(button);
      list.append(button);
      detail.append(card);
    });
    const mobileAdd = document.createElement('div');
    mobileAdd.className = 'utility-mobile-add';
    for (const button of additions) {
      const copy = button.cloneNode(true) as HTMLButtonElement;
      copy.onclick = () => button.click();
      mobileAdd.append(copy);
      list.append(button);
    }
    this.units.replaceChildren(...headings, list, detail, mobileAdd);
    if (cards.length) select(this.activeEquipment);
  }

  private networkTab = false;

  renderUnits(providers: InfrastructureProvider[], ispTier = 1, network = this.networkTab): void {
    network = !NETWORK_ENABLED ? false : this.selected ? this.selected === 'internet' || this.selected === 'server' : network;
    this.networkTab = network;
    this.meters.setSelected(this.selected);
    this.tabs.querySelectorAll<HTMLButtonElement>('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.resource === this.selected)));
    const generators = providers.filter(provider => provider.kind === 'generator');
    this.body.before(this.telemetry);
    this.units.replaceChildren();
    // Build the original equipment nodes, then present them as a selector and one detail view.
    try {
      this.dialog.querySelector('h3')!.textContent = 'Utilities';
      this.dialog.setAttribute('aria-label', 'Utilities');
      this.status.hidden = this.selected !== 'power';
      this.waterStatus.hidden = this.selected !== 'water';
      this.coolingStatus.hidden = this.selected !== 'cooling';
      this.networkStatus.hidden = !network;

      if (this.selected === 'food' || this.selected === 'drinks') return;

      if (network) {
        const grid = document.createElement('div');
        grid.className = 'utility-grid';
        if (this.selected !== 'server') {
          const planActions: HTMLButtonElement[] = [];
          if (ispTier < 5) planActions.push(this.createButton(`Upgrade plan · $${ISP_UPGRADE_PRICES[ispTier].toLocaleString()}`, 'upgrade-isp', undefined, 'upgrade', ISP_UPGRADE_PRICES[ispTier]));
          grid.append(this.createUnitCard({
            icon: 'network', art: 'plan',
            title: 'Internet Plan',
            subtitle: 'External uplink capacity',
            tier: ispTier,
            badge: `${ISP_PLANS[ispTier - 1].toLocaleString()} Mbps`,
            specs: ispTier < 5
              ? [{ label: 'Next tier', value: `${ISP_PLANS[ispTier].toLocaleString()} Mbps`, accent: true }]
              : [{ label: 'Status', value: 'Max plan active', accent: true }],
            actions: planActions,
          }));
        }

        const counts = { network: 0, server: 0 };
        for (const unit of providers) {
          const kind = unit.kind;
          if (kind !== 'network' && kind !== 'server') continue;
          if (this.selected === 'server' && kind !== 'server' || this.selected === 'internet' && kind !== 'network') continue;
          const unitLabel = kind === 'network' ? 'Mbps' : 'units';
          const specs = this.powerSpecs(unit.id, kind, unit.tier);
          if (kind === 'server') {
            const now = serverWaterPerHour(unit.tier);
            specs.push({
              label: 'Cooling water',
              value: `${now} L/game hr` + (unit.tier < 5 ? ` → ${serverWaterPerHour(unit.tier + 1)} L/hr` : ''),
            });
            const capacities = INFRASTRUCTURE_CATALOG.server.capacities;
            if (unit.tier < 5) {
              specs.push({
                label: 'Upgraded capacity',
                value: `${capacities[unit.tier]} units (+${capacities[unit.tier] - capacities[unit.tier - 1]})`,
                accent: true,
              });
            }
          }
          const actions: HTMLButtonElement[] = [];
          if (unit.tier < 5) actions.push(this.createButton(`Upgrade · $${NETWORK_PRICES[kind][unit.tier].toLocaleString()}`, 'upgrade', unit.id, 'upgrade', NETWORK_PRICES[kind][unit.tier]));
          if (unit.condition < 100) actions.push(this.createButton('Repair', 'repair', unit.id, 'repair'));

          grid.append(this.createUnitCard({
            icon: kind === 'network' ? 'network' : 'computer', art: kind === 'network' ? 'router' : 'server',
            title: `${kind === 'network' ? 'Router' : 'Server'} ${++counts[kind]}`,
            subtitle: NETWORK_NAMES[kind][unit.tier - 1],
            tier: unit.tier,
            badge: `${INFRASTRUCTURE_CATALOG[kind].capacities[unit.tier - 1]} ${unitLabel}`,
            condition: unit.condition,
            specs,
            actions,
          }));
        }

        for (const kind of ['network', 'server'] as const) {
          if (this.selected === 'server' && kind !== 'server' || this.selected === 'internet' && kind !== 'network') continue;
          const max = INFRASTRUCTURE_CATALOG[kind].maxUnits;
          if (counts[kind] < max) {
            grid.append(this.createAddCard(
              `+ Add ${kind === 'network' ? 'router' : 'server'} · ${counts[kind]}/${max} · $${NETWORK_PRICES[kind][0].toLocaleString()}`,
              kind === 'network' ? 'buy-router' : 'buy-server',
            ));
          }
        }
        this.units.append(grid);
        return;
      }

      if (!this.selected || this.selected === 'power') {
        this.units.append(this.createSectionHeader('electricity', 'Power', `${generators.length}/${INFRASTRUCTURE_CATALOG.generator.maxUnits} generators`));
        const powerGrid = document.createElement('div');
        powerGrid.className = 'utility-grid';
        for (const [index, provider] of generators.entries()) {
          const capacities = INFRASTRUCTURE_CATALOG.generator.capacities;
          const specs: CardSpec[] = [
            { label: 'Output', value: `${capacities[provider.tier - 1]} kW` },
          ];
          if (provider.tier < 5) {
            specs.push({
              label: 'After upgrade',
              value: `${capacities[provider.tier]} kW (+${capacities[provider.tier] - capacities[provider.tier - 1]} kW)`,
              accent: true,
            });
          }
          const actions: HTMLButtonElement[] = [];
          if (provider.tier < 5) actions.push(this.createButton(`Upgrade · $${GENERATOR_PRICES[provider.tier].toLocaleString()}`, 'upgrade', provider.id, 'upgrade', GENERATOR_PRICES[provider.tier]));
          if (provider.condition < 100) actions.push(this.createButton('Repair', 'repair', provider.id, 'repair'));

          powerGrid.append(this.createUnitCard({
            icon: 'electricity', art: 'generator',
            title: `Generator ${index + 1}`,
            subtitle: 'Primary power unit' + (provider.tier < 5 ? ' · +' + upgradePopularity(provider.tier + 1) + '% popularity on upgrade' : ''),
            tier: provider.tier,
            badge: `${capacities[provider.tier - 1]} kW`,
            condition: provider.condition,
            specs,
            actions,
          }));
        }
        if (generators.length < INFRASTRUCTURE_CATALOG.generator.maxUnits) {
          powerGrid.append(this.createAddCard(`+ Add generator · $${GENERATOR_PRICES[0].toLocaleString()}`, 'buy'));
        }
        powerGrid.append(this.createUnitCard({
          icon: 'sun', art: 'lighting',
          title: 'Lounge Lighting',
          subtitle: 'Interior illumination circuit',
          tier: this.lightingLevel(),
          specs: this.powerSpecs('lounge-lighting', 'lighting', this.lightingLevel()),
        }));
        this.units.append(powerGrid);
      }

      if (!this.selected || this.selected === 'water') {
        const tanks = providers.filter(provider => provider.kind === 'waterTank');
        this.units.append(this.createSectionHeader('water-bottle', 'Water', `${tanks.length}/${INFRASTRUCTURE_CATALOG.waterTank.maxUnits} tanks`));
        const waterGrid = document.createElement('div');
        waterGrid.className = 'utility-grid';
        if (tanks.length) {
          const request = this.createButton('Refill', 'request-water-refill', undefined, 'upgrade');
          request.dataset.requestWater = '';
          waterGrid.append(this.createUnitCard({
            icon: 'water-bottle', art: 'pump',
            title: 'Water Supply',
            subtitle: 'Refill at the blue circle. Vending attendants refill at 30%. Cost is based on litres delivered.',
            badge: '$0.05 / L',
            specs: this.powerSpecs('water-pump', 'pump', 1, false),
            actions: [request],
          }));
        }
        for (const [index, tank] of tanks.entries()) {
          const flow = tankPumpRate(tank.tier) * SECONDS_PER_GAME_HOUR;
          const specs: CardSpec[] = [
            { label: 'Storage', value: `${tankCapacity(tank.tier).toLocaleString()} L` },
            { label: 'Pump delivery', value: `${flow} L/game hr` },
          ];
          if (tank.tier < 5) {
            specs.push({
              label: 'Next tier',
              value: `${tankCapacity(tank.tier + 1).toLocaleString()} L · ${tankPumpRate(tank.tier + 1) * SECONDS_PER_GAME_HOUR} L/hr`,
              accent: true,
            });
          }
          const actions: HTMLButtonElement[] = [];
          if (tank.tier < 5) actions.push(this.createButton(`Upgrade · $${WATER_TANK_PRICES[tank.tier].toLocaleString()}`, 'upgrade', tank.id, 'upgrade', WATER_TANK_PRICES[tank.tier]));
          waterGrid.append(this.createUnitCard({
            icon: 'water-bottle', art: 'tank',
            title: `Tank ${index + 1}`,
            subtitle: 'Pressurized water reserve' + (tank.tier < 5 ? ' · +' + upgradePopularity(tank.tier + 1) + '% popularity on upgrade' : ''),
            tier: tank.tier,
            badge: `${tankCapacity(tank.tier).toLocaleString()} L`,
            specs,
            actions,
          }));
        }
        if (tanks.length < INFRASTRUCTURE_CATALOG.waterTank.maxUnits) {
          waterGrid.append(this.createAddCard(`+ Add water tank · $${WATER_TANK_PRICES[0].toLocaleString()}`, 'buy-tank'));
        }
        this.units.append(waterGrid);
      }

      if (this.selected && this.selected !== 'cooling') return;
      const ac = providers.filter(provider => provider.kind === 'airConditioner');
      this.units.append(this.createSectionHeader('sun', 'Air Conditioning', `${ac.length}/${INFRASTRUCTURE_CATALOG.airConditioner.maxUnits} mounted`));
      const acGrid = document.createElement('div');
      acGrid.className = 'utility-grid';
      for (const [index, unit] of ac.entries()) {
        const actions: HTMLButtonElement[] = [];
        if (unit.tier < 5) actions.push(this.createButton(`Upgrade · $${AC_PRICES[unit.tier].toLocaleString()}`, 'upgrade', unit.id, 'upgrade', AC_PRICES[unit.tier]));
        if (unit.condition < 100) actions.push(this.createButton('Repair', 'repair', unit.id, 'repair'));

        acGrid.append(this.createUnitCard({
          icon: 'sun', art: 'ac',
          title: `AC ${index + 1}`,
          subtitle: AC_NAMES[unit.tier - 1],
          tier: unit.tier,
          badge: `Mount ${unit.mount! + 1}`,
          condition: unit.condition,
          specs: [
            { label: 'Equipment cooling units', value: String(acCapacity(unit.tier).pc) },
            { label: 'People capacity', value: String(acCapacity(unit.tier).people) },
            ...(unit.tier < 5 ? [{ label: 'Next tier capacity', value: `${acCapacity(unit.tier + 1).pc} cooling units · ${acCapacity(unit.tier + 1).people} people · +${upgradePopularity(unit.tier + 1)}% popularity` }] : []),
            ...this.powerSpecs(unit.id, 'airConditioner', unit.tier),
          ],
          actions,
        }));
      }
      if (ac.length < INFRASTRUCTURE_CATALOG.airConditioner.maxUnits) {
        acGrid.append(this.createAddCard(`+ Add AC · $${AC_PRICES[0].toLocaleString()}`, 'buy-ac'));
      }
      this.units.append(acGrid);
    } finally {
      this.presentEquipment();
      upgradeShell(this.dialog, 'utility-' + (this.selected ?? 'power'));
      const label = this.tabs.querySelector('[aria-pressed=true] span')?.textContent ?? 'Utility';
      upgradeBoard(this.dialog, this.units, label + ' Upgrades');
      if (this.selected === 'cooling') {
        const warning = this.waterWarning(.75);
        if (warning) for (const button of this.units.querySelectorAll('[data-provider-upgrade]')) {
          const message = document.createElement('p');
          message.className = 'water-caution';
          message.textContent = warning;
          button.closest('.um-card')?.querySelector('.um-benefit-title')?.after(message);
        }
      }
      if (!this.units.querySelector('.um-board')) this.units.prepend(this.telemetry);
    }
  }
}
