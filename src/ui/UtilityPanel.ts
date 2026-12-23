import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { NETWORK_ENABLED, utilityEnabled } from '../data/NetworkPolicy.ts';
import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { electricalDemand, INFRASTRUCTURE_CATALOG, type ElectricalConsumer } from '../data/infrastructure.ts';
import type { PowerForecast } from '../systems/GameZonePower.ts';
import type { InfrastructureProvider } from '../systems/InfrastructureSystem.ts';
import { serverWaterPerHour, tankCapacity, tankPumpRate, WATER_PRICE_PER_LITRE, WATER_TANK_PRICES, waterStock } from '../systems/GameZoneWater.ts';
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

const EQUIPMENT_ART: Record<string, string> = {
  "generator": "<rect x=\"8\" y=\"12\" width=\"84\" height=\"51\" rx=\"7\" fill=\"#e4b64e\"/><rect x=\"16\" y=\"20\" width=\"42\" height=\"34\" rx=\"3\" fill=\"#364453\"/><path d=\"M21 24H53 M21 30H53 M21 36H53 M21 42H53 M21 48H53\" stroke=\"#7b8998\" stroke-width=\"2\"/><rect x=\"65\" y=\"21\" width=\"20\" height=\"15\" rx=\"3\" fill=\"#29394a\"/><circle cx=\"75\" cy=\"45\" r=\"4\" fill=\"#65df94\"/><rect x=\"12\" y=\"63\" width=\"76\" height=\"5\" rx=\"2\" fill=\"#121c2a\"/>",
  "ac": "<rect x=\"3\" y=\"12\" width=\"94\" height=\"43\" rx=\"8\" fill=\"#9db4c9\"/><rect x=\"5\" y=\"13\" width=\"90\" height=\"30\" rx=\"7\" fill=\"#e4edf5\"/><path d=\"M11 19H89\" stroke=\"#fff\" stroke-width=\"2\"/><rect x=\"12\" y=\"46\" width=\"76\" height=\"6\" rx=\"2\" fill=\"#34475d\"/><circle cx=\"84\" cy=\"37\" r=\"2.5\" fill=\"#49d58c\"/><path d=\"M28 60q-5 6 0 11 M50 60q-5 6 0 11 M72 60q-5 6 0 11\" stroke=\"#83ddff\" stroke-width=\"2.5\" fill=\"none\" stroke-linecap=\"round\"/>",
  "tank": "<rect x=\"21\" y=\"10\" width=\"58\" height=\"56\" rx=\"12\" fill=\"#538cb8\"/><ellipse cx=\"50\" cy=\"13\" rx=\"28\" ry=\"8\" fill=\"#a3cde8\"/><rect x=\"25\" y=\"35\" width=\"50\" height=\"22\" rx=\"4\" fill=\"#6fc6ef\"/><rect x=\"43\" y=\"2\" width=\"14\" height=\"6\" rx=\"2\" fill=\"#d4e6f4\"/>",
  "router": "<path d=\"M20 40V10 M80 40V10\" stroke=\"#c5d6e9\" stroke-width=\"5\" stroke-linecap=\"round\"/><rect x=\"8\" y=\"35\" width=\"84\" height=\"26\" rx=\"7\" fill=\"#c5d6e9\"/><rect x=\"12\" y=\"52\" width=\"76\" height=\"7\" rx=\"3\" fill=\"#526a83\"/><g fill=\"#49d58c\"><circle cx=\"25\" cy=\"47\" r=\"2.5\"/><circle cx=\"35\" cy=\"47\" r=\"2.5\"/><circle cx=\"45\" cy=\"47\" r=\"2.5\"/></g>",
  "server": "<rect x=\"27\" y=\"3\" width=\"46\" height=\"70\" rx=\"4\" fill=\"#8096af\"/><rect x=\"32\" y=\"10\" width=\"36\" height=\"17\" rx=\"3\" fill=\"#26394c\"/><circle cx=\"61\" cy=\"18\" r=\"2.5\" fill=\"#49d58c\"/><path d=\"M36 16H50 M36 20H50\" stroke=\"#8da3b9\" stroke-width=\"2\"/><rect x=\"32\" y=\"30\" width=\"36\" height=\"17\" rx=\"3\" fill=\"#26394c\"/><circle cx=\"61\" cy=\"38\" r=\"2.5\" fill=\"#49d58c\"/><path d=\"M36 36H50 M36 40H50\" stroke=\"#8da3b9\" stroke-width=\"2\"/><rect x=\"32\" y=\"50\" width=\"36\" height=\"17\" rx=\"3\" fill=\"#26394c\"/><circle cx=\"61\" cy=\"58\" r=\"2.5\" fill=\"#49d58c\"/><path d=\"M36 56H50 M36 60H50\" stroke=\"#8da3b9\" stroke-width=\"2\"/>",
  "pump": "<rect x=\"10\" y=\"60\" width=\"80\" height=\"6\" rx=\"3\" fill=\"#8196ad\"/><rect x=\"12\" y=\"28\" width=\"47\" height=\"30\" rx=\"7\" fill=\"#538cb8\"/><path d=\"M22 33V53 M29 33V53 M36 33V53 M43 33V53\" stroke=\"#a3cde8\" stroke-width=\"3\"/><circle cx=\"70\" cy=\"42\" r=\"19\" fill=\"#9db4c9\"/><circle cx=\"70\" cy=\"42\" r=\"11\" fill=\"#538cb8\"/><path d=\"M70 24V10H88\" stroke=\"#9db4c9\" stroke-width=\"10\" fill=\"none\" stroke-linejoin=\"round\"/>",
  "lighting": "<path d=\"M50 3V14\" stroke=\"#9db4c9\" stroke-width=\"5\"/><path d=\"M30 14H70L86 42H14Z\" fill=\"#8096af\"/><ellipse cx=\"50\" cy=\"42\" rx=\"36\" ry=\"7\" fill=\"#ffe09a\"/><path d=\"M25 53L17 67 M50 54V72 M75 53L83 67\" stroke=\"#ffd166\" stroke-width=\"3\" stroke-linecap=\"round\"/>"
};

function equipmentArt(kind: string): string {
  return `<svg viewBox="0 0 100 76" aria-hidden="true" focusable="false">${EQUIPMENT_ART[kind] ?? EQUIPMENT_ART.router}</svg>`;
}

interface CardSpec {
  label: string;
  value: string | HTMLElement;
  accent?: boolean;
}

interface UnitCardOptions {
  icon: string;
  art?: string;
  title: string;
  subtitle?: string;
  tier?: number;
  badge?: string;
  condition?: number;
  specs: CardSpec[];
  actions?: HTMLButtonElement[];
}

export class UtilityPanel {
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
  onAction?: (action: UtilityAction, id?: string) => void;
  onLocate?: (issue: Activity) => void;
  onSection?: (key: ResourceKey) => void;
  actualPower = (_id: string) => 0;
  lightingLevel = () => 1;

  constructor(parent: HTMLElement) {
    this.dialog.className = 'utility-panel stats-modal-card';
    this.dialog.setAttribute('aria-label', 'Game Zone power and utilities');
    this.dialog.innerHTML = `<header class="modal-header">
      <div class="modal-title-wrap">
        <div class="hq-emblem" aria-hidden="true"><img src="/assets/icons/game-icons/electricity.svg" alt=""></div>
        <div>
          <h3>Utilities</h3>
        </div>
      </div>
      <button type="button" class="close-btn" aria-label="Close utilities">×</button>
    </header>`;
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
    issuesHead.innerHTML = '<img src="/assets/icons/game-icons/repair-light.svg" alt=""><strong>Needs attention</strong><small>Tap to locate</small>';
    this.issues.className = 'utility-issues';
    this.issuesWrap.append(issuesHead, this.issues);
    this.body.className = 'utility-body';
    this.body.append(this.units, this.issuesWrap, this.error);
    const handle = document.createElement('div');
    handle.className = 'utility-drawer-handle';
    handle.setAttribute('aria-hidden', 'true');
    let startY = 0;
    handle.addEventListener('pointerdown', event => { startY = event.clientY; handle.setPointerCapture(event.pointerId); });
    handle.addEventListener('pointerup', event => { if (event.clientY - startY > 45) this.close(); });
    this.dialog.prepend(handle);
    this.meters.element.hidden = true;
    this.tabs.className = 'utility-tabs';
    this.tabs.setAttribute('aria-label', 'Utility categories');
    const categories: [ResourceKey, string, string][] = [
      ['power', 'Power', 'electricity'], ['water', 'Water', 'water-bottle'], ['internet', 'Internet', 'network'], ['server', 'Servers', 'computer'], ['cooling', 'Cooling', 'sun'], ['food', 'Snacks', ''], ['drinks', 'Drinks', '']
    ];
    const paths = [
      '<path d="M13 2 3 14h8l-1 8 11-13h-8z"/>',
      '<path d="M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12z"/>',
      '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0M9 17a4 4 0 0 1 6 0M12 21h.01"/>',
      '<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01"/>',
      '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3"/>',
      '<path d="m3 12 9-8 9 8v7H3zM3 12h18M3 16h18"/>',
      '<path d="M5 8h14l-2 13H7zM12 8l3-6h4M4 8h16"/>'
    ];
    categories.forEach(([key, label], i) => {
      if (!utilityEnabled(key)) return;
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.resource = key;
      button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[i]}</svg><span>${label}</span>`;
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
    loungeDemand: number, serverDemand: number, drinkDemand: number, pumpRate: number): void {
    if (!this.isOpen) return;
    const { litres, capacity, level } = waterStock(providers);
    const state = !powered ? 'Pump offline' : refilling ? 'Refill in progress' : level;
    const request = this.units.querySelector<HTMLButtonElement>('[data-request-water]');
    if (request) request.disabled = capacity - litres < 1;
    const stock = `${litres.toFixed(1)} / ${capacity.toLocaleString()} L`;
    if (this.selected === 'water') this.setSummary(stock, state, powered && litres > 0);
    const demand = loungeDemand + serverDemand + drinkDemand;
    this.waterStatus.textContent = `${stock} stocked · ${state} · $${WATER_PRICE_PER_LITRE.toFixed(2)}/L · ${demand.toFixed(1)} L/game hr demand` +
      ` (${loungeDemand.toFixed(1)} lounge + ${drinkDemand.toFixed(1)} drinks${NETWORK_ENABLED ? ` + ${serverDemand.toFixed(1)} server` : ''}) · ${powered ? pumpRate : 0} L/s pump`;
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

  private createButton(label: string, action: UtilityAction, id?: string, variant: 'upgrade' | 'repair' | 'secondary' = 'secondary'): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `staff-action-btn utility-btn-${variant}`;
    element.textContent = label.replace('Upgrade · ', 'Upgrade ').replace('Upgrade plan · ', 'Upgrade ');
    if (action === 'repair') { element.innerHTML = '<span class="utility-desktop-repair">Repair</span><span class="utility-mobile-repair">Restore</span>'; }
    if (action === 'move-ac') { element.textContent = '↔'; element.setAttribute('aria-label', 'Move AC'); }
    element.onclick = () => {
      this.error.textContent = '';
      try { this.onAction?.(action, id); }
      catch (error) { this.error.textContent = error instanceof Error ? error.message : 'Utility action failed.'; }
    };
    return element;
  }

  private createSectionHeader(icon: string, title: string, countText?: string): HTMLElement {
    const header = document.createElement('div');
    header.className = 'utility-section-head';
    const left = document.createElement('div');
    left.className = 'utility-section-title';
    left.innerHTML = `<img src="/assets/icons/game-icons/${icon}.svg" alt=""><h4></h4>`;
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
    iconBox.innerHTML = equipmentArt(options.art ?? "router");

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

    // Mobile uses a separate toggle, but shares the original details and actions.
    const mobileDetails = card.querySelector<HTMLDetailsElement>('.utility-details');
    if (mobileDetails) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'utility-mobile-details-toggle';
      const sync = () => {
        toggle.textContent = mobileDetails.open ? 'Details ⌃' : 'Details ⌄';
        toggle.setAttribute('aria-expanded', String(mobileDetails.open));
      };
      toggle.onclick = () => { mobileDetails.open = !mobileDetails.open; sync(); };
      mobileDetails.addEventListener('toggle', sync);
      sync();
      card.append(toggle);
    }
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
      const icon = card.querySelector('.utility-card-icon svg')?.cloneNode(true);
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
          if (ispTier < 5) planActions.push(this.createButton(`Upgrade plan · $${ISP_UPGRADE_PRICES[ispTier].toLocaleString()}`, 'upgrade-isp', undefined, 'upgrade'));
          grid.append(this.createUnitCard({
            icon: 'network',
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
          if (unit.tier < 5) actions.push(this.createButton(`Upgrade · $${NETWORK_PRICES[kind][unit.tier].toLocaleString()}`, 'upgrade', unit.id, 'upgrade'));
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
          if (provider.tier < 5) actions.push(this.createButton(`Upgrade · $${GENERATOR_PRICES[provider.tier].toLocaleString()}`, 'upgrade', provider.id, 'upgrade'));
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
            subtitle: 'Stand on the refill marker or let a stock refiller complete the job.',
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
          if (tank.tier < 5) actions.push(this.createButton(`Upgrade · $${WATER_TANK_PRICES[tank.tier].toLocaleString()}`, 'upgrade', tank.id, 'upgrade'));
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
        if (unit.tier < 5) actions.push(this.createButton(`Upgrade · $${AC_PRICES[unit.tier].toLocaleString()}`, 'upgrade', unit.id, 'upgrade'));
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
    } finally { this.presentEquipment(); }
  }
}
