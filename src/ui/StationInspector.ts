import type { DiamondPayments } from './DiamondPayments.ts';
import type { DiamondPayment } from './../data/DiamondEconomy.ts';
import { upgradeBoard, upgradeShell } from './UpgradeModel.ts';
import { upgradeIcon, upgradeUrl, STATION_ART, SPORT_ART, VR_ART, type UpgradeIcon } from './UpgradeIcons.ts';
import { WAITING_SOFA } from '../data/world-layout.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { BALANCE, stationStats, upgradePopularity } from '../data/EquipmentBalance.ts';
import { NETWORK_ENABLED } from '../data/NetworkPolicy.ts';
import { premiumCost, premiumNames, premiumParts } from '../data/PremiumStation.ts';
import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { electricalDemand, serverUnitsFor } from '../data/infrastructure.ts';
import { FOOD_SUPPLY_UNIT_PRICE, foodUnitsPerSale, vendingTier } from '../data/vending.ts';
import { facilityDemand, stationDemand } from '../systems/GameZonePower.ts';
import { drinkWaterPerSale, equipmentWater, facilityWaterKind } from '../systems/GameZoneWater.ts';
import { partArtwork } from './WorkshopCatalogUI.ts';
import { LIBRARY_GAMES } from '../data/GameStore.ts';
import { VR_EQUIPMENT, VR_MAX_SYSTEMS, VR_UNLOCK_LEVEL, VR_UNLOCK_REPUTATION,
  VR_UNLOCK_WING, vrWingUnlocked, type VRWingStatus } from '../data/VRRoom.ts';
import type { Workforce } from '../systems/Workforce.ts';
import { GamingStation } from '../entities/GamingStation.ts';
import { ReceptionDesk, RECEPTION_TIERS } from '../entities/ReceptionDesk.ts';
import { FacilityEntity } from '../entities/FacilityEntity.ts';
import { EconomySystem } from '../systems/EconomySystem.ts';
import { ParticleSystem } from '../services/ParticleSystem.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { pcUpgrades } from '../data/pc-upgrades.ts';
import { chairUpgrades } from '../data/chair-upgrades.ts';
import { monitorUpgrades } from '../data/monitor-upgrades.ts';
import { deskUpgrades } from '../data/desk-upgrades.ts';
import { getPart, PART_SLOTS, SLOT_LABELS } from '../data/parts.ts';
import type { PartSlot } from '../data/parts.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { escapeHtml } from './html.ts';
import { MAX_RECEPTION_COUNTERS } from '../data/world-layout.ts';
import {
  keyboardUpgrades,
  mouseUpgrades,
  speakerUpgrades,
  headphoneUpgrades
} from '../data/peripheral-upgrades.ts';

export class StationInspector {
  payments?: DiamondPayments;
  private workshop?: WorkshopSystem;
  private hardwareError = '';
  private upgradeError = '';
  private pcTab: 'parts' | 'games' | 'upgrades' = 'upgrades';
  private rentalExpiry = 0;

  public setWorkshop(workshop: WorkshopSystem): void {
    this.workshop = workshop;
    workshop.subscribe(() => { if (this.currentStation && !this.isUpgrading) this.renderStation(); });
  }
  private readonly element = document.createElement('dialog');
  private selectedUpgrade = 0;
  private receptionTab: 'counter' | 'staff' | 'vr' = 'counter';
  private facilityDialogTab: 'system' | 'equipment' = 'system';
  private selectedVRComponent = 0;
  private currentStation: GamingStation | null = null;
  private currentReception: ReceptionDesk | null = null;
  private currentFacility: FacilityEntity | null = null;
  private currentObject: THREE.Object3D | null = null;
  public get inspectingObject(): THREE.Object3D | null {
    return this.currentObject;
  }
  private economySystem: EconomySystem;
  private particleSystem?: ParticleSystem;
  private isUpgrading: boolean = false;

  public useVRRoomCoupon?: (facilityId: string, componentIndex: number) => boolean;
  get trainingId() { return this.element.open ? this.currentStation?.id ?? this.currentFacility?.id : undefined; }
  public onEquipmentUpgraded?: () => void;
  public onUpgradeComplete?: (draft?: import('../systems/WorkshopSystem.ts').WorkshopState) => boolean | void;
  public getReceptionCount = () => 1;
  waterWarning = (_extra: number) => '';

  private warnWater(scope: HTMLElement, extra: number) {
    const text = this.waterWarning(extra);
    if (!text) return;
    for (const card of scope.querySelectorAll('.um-card')) {
      if (!card.querySelector('.um-actions button')) continue;
      const warning = document.createElement('p');
      warning.className = 'water-caution';
      warning.textContent = text;
      card.querySelector('.um-benefit-title')?.after(warning);
    }
  }
  public getVRWing: () => VRWingStatus = () => ({ count: 0, expansion: 0, experience: 0, reputation: 0 });
  public onViewVRWing?: () => void;
  public onMoveRequested?: (target:
    { type: 'station'; entity: GamingStation } |
    { type: 'facility'; entity: FacilityEntity } | { type: 'object'; entity: THREE.Object3D }
  ) => void;

  constructor(parent: HTMLElement, economySystem: EconomySystem, particleSystem?: ParticleSystem) {
    this.economySystem = economySystem;
    this.particleSystem = particleSystem;
    this.element.className = 'utility-panel stats-modal-card';
    parent.append(this.element);
    this.element.addEventListener('cancel', event => {
      event.preventDefault();
      this.closeAll();
    });
    dismissOnBackdrop(this.element, () => this.closeAll(),
      event => isOutsideDialog(event, this.element));

    this.economySystem.subscribe(() => {
      if (this.isUpgrading) return;
      if (this.currentStation) this.renderStation();
      else if (this.currentReception) this.renderReception();
      else if (this.currentFacility) this.renderFacility();
    });
  }

  public setParticleSystem(particleSystem: ParticleSystem) {
    this.particleSystem = particleSystem;
  }

  public inspect(station: GamingStation | null) {
    this.inspectStation(station);
  }

  public inspectStation(station: GamingStation | null) {
    this.hardwareError = '';
    this.upgradeError = '';
    this.currentReception = null;
    this.currentFacility = null;
    this.currentObject = null;
    if (this.currentStation !== station) {
      this.pcTab = 'upgrades';
      this.selectedUpgrade = 0;
      this.element.replaceChildren();
    }
    this.currentStation = station;
    if (!station) {
      this.element.close();
      return;
    }

    this.element.classList.remove('reception-counter-dialog', 'vr-system-dialog', 'arcade-cabinet-dialog', 'vending-machine-dialog', 'sofa-dialog', 'placed-item-dialog');
    this.element.classList.add('gaming-station-dialog');
    this.element.setAttribute('aria-label', this.currentStation?.premium ? premiumNames[this.currentStation.premium.kind] : 'Gaming Station');
    this.renderStation();
    if (!this.element.open) this.element.showModal();
  }

  public inspectReception(reception: ReceptionDesk | null) {
    if (this.currentReception !== reception) {
      this.receptionTab = 'counter';
      this.upgradeError = '';
      this.element.replaceChildren();
    }
    this.currentStation = null;
    this.currentFacility = null;
    this.currentObject = null;
    this.currentReception = reception;
    if (!reception) {
      this.element.close();
      return;
    }

    this.element.classList.remove('gaming-station-dialog', 'vr-system-dialog', 'arcade-cabinet-dialog', 'vending-machine-dialog', 'sofa-dialog', 'placed-item-dialog');
    this.element.classList.add('reception-counter-dialog');
    this.element.setAttribute('aria-label', 'Reception Counter');
    this.renderReception();
    if (!this.element.open) this.element.showModal();
  }

  public inspectFacility(facility: FacilityEntity | null) {
    if (this.currentFacility !== facility) {
      this.facilityDialogTab = 'system';
      this.selectedVRComponent = 0;
      this.upgradeError = '';
      this.element.replaceChildren();
    }
    this.currentStation = null;
    this.currentReception = null;
    this.currentObject = null;
    this.currentFacility = facility;
    if (!facility) {
      this.element.close();
      return;
    }
    this.element.classList.remove('reception-counter-dialog', 'gaming-station-dialog', 'placed-item-dialog');
    this.element.classList.toggle('vr-system-dialog', facility.type === 'vr');
    this.element.classList.toggle('arcade-cabinet-dialog', facility.type === 'arcade');
    this.element.classList.toggle('vending-machine-dialog', facility.type === 'vending');
    this.element.classList.toggle('sofa-dialog', facility.type === 'sofa');
    this.renderFacility();
    if (!this.element.open) this.element.showModal();
  }

  public inspectObject(obj: THREE.Object3D | null) {
    this.currentStation = null;
    this.currentReception = null;
    this.currentFacility = null;
    this.currentObject = obj;
    if (!obj) {
      this.element.close();
      return;
    }

    this.element.className = 'utility-panel stats-modal-card placed-item-dialog';
    this.element.setAttribute('aria-label', 'Placed Item Details');
    this.renderGenericItem(obj);
    if (!this.element.open) this.element.showModal();
  }

  public closeAll() {
    this.element.close();
    this.currentStation = null;
    this.currentReception = null;
    this.currentFacility = null;
    this.currentObject = null;
  }

  private celebrateUpgrade(pos: THREE.Vector3, colorHex: number = 0x0d9488) {
    if (this.currentStation || this.currentFacility) this.onEquipmentUpgraded?.();
    SoundManager.getInstance().playUpgrade();
    if (this.particleSystem) {
      this.particleSystem.spawnBurst(pos, colorHex, 45);
    }
  }

  public powerHeadroom = () => 0;
  public actualPower = (_id: string) => 0;
  public actualServerUnits = (_id: string) => 0;
  public serverHeadroom = () => 0;

  private serverDetails(id: string, current: number, next?: number, online = false): string {
    if (!NETWORK_ENABLED) return '';
    if (!current && !next) return '';
    const increase = next === undefined ? 0 : next - current;
    const headroom = this.serverHeadroom();
    const needed = (next ?? current) - this.actualServerUnits(id);
    return `<div class="inspector-status-card"><div><strong>Server capacity</strong>
      <div data-current-server="${id}">${this.actualServerUnits(id)} units requested now</div>
      <small>${current} units ${online ? 'per online session' : 'per powered counter'}${next === undefined ? '' :
        ` → ${next} after upgrade (+${increase})`}</small>
      ${next !== undefined && needed > headroom ? `<div class="upgrade-error">${Math.ceil(needed - headroom)} more server units needed to run at the next tier</div>` : ''}
      </div></div>`;
  }

  private rewardPreview(level: number, before: number, after: number, current: number, next: number, unit: string) {
    return '<small class="upgrade-benefits">' +
      (after ? upgradeIcon('stat_revenue') + '$' + before + ' → $' + after + '/' + unit + ' (+$' + (after - before) + ')<br>' : '') +
      upgradeIcon('stat_popularity') + 'Popularity ' + current + ' → ' + next + '%/' + (unit === 'hr' ? 'session' : unit) +
      ' · +' + upgradePopularity(level) + '% now</small>';
  }

  private facilityPreview(f: FacilityEntity, tier: FacilityEntity['currentTier'], component?: number) {
    const equipment = f.vrEquipment.slice();
    const level = component === undefined ? tier.level : ++equipment[component];
    const before = f.rewards(), after = f.rewards(tier, equipment);
    const vending = f.type === 'vending';
    let detail = '';
    if (vending) {
      const amount = f.vendingProduct === 'food' ? foodUnitsPerSale : drinkWaterPerSale;
      detail = 'Stock ' + f.vendingSpec.stock + ' → ' + vendingTier(level).stock + ' · ' +
        amount(level - 1) + ' → ' + amount(level) + (f.vendingProduct === 'food' ? ' units' : ' L') + '/sale';
    } else if (f.type === 'sofa') detail = '+' + BALANCE.extraPatience + 's patience · +' + BALANCE.comfort + ' comfort';
    if (after.heat) detail += ' Cooling ' + before.heat + ' → ' + after.heat + ' units';
    return this.rewardPreview(level, before.payment, after.payment, before.popularity, after.popularity,
      vending ? 'sale' : f.sport?.paired ? 'player' : 'session') + (detail ? '<small>' + detail + '</small>' : '');
  }

  private powerPreview(current: { idle: number; peak: number }, next: { idle: number; peak: number }): string {
    const increase = next.peak - current.peak;
    const shortfall = increase - this.powerHeadroom();
    return `<span class="component-name power-preview">${upgradeIcon('stat_power_consumption')}Peak ${current.peak.toFixed(3)} → ${next.peak.toFixed(3)} kW · +${increase.toFixed(3)} kW</span>` +
      (shortfall > .001 ? `<span class="upgrade-error power-preview">Peak shortfall ${shortfall.toFixed(2)} kW</span>` : '');
  }

  private powerDetails(id: string, demand: { idle: number; peak: number }): string {
    return `<div class="inspector-status-card"><span data-current-power="${id}">${this.actualPower(id).toFixed(3)} kW now</span> ·
      ${demand.idle.toFixed(3)} kW idle · ${demand.peak.toFixed(3)} kW peak</div>`;
  }

  public updateStatus(): void {
    if (!this.element.open) return;
    const server = this.element.querySelector<HTMLElement>('[data-current-server]');
    if (server?.dataset.currentServer) {
      const text = this.actualServerUnits(server.dataset.currentServer) + ' units requested now';
      if (server.textContent !== text) server.textContent = text;
    }
    const power = this.element.querySelector<HTMLElement>('[data-current-power]');
    if (power?.dataset.currentPower) {
      const text = this.actualPower(power.dataset.currentPower).toFixed(3) + ' kW now';
      if (power.textContent !== text) power.textContent = text;
    }
    const facility = this.currentFacility;
    if (facility && !this.isUpgrading) {
      const label = this.element.querySelector('.status-text');
      const activity = facility.type === 'sofa' ? 'Visitor resting' : facility.type === 'arcade' ? 'Game in progress' : 'Visitor purchasing';
      const status = facility.serviceOwner ? 'Employee assigned' : facility.needsService ? 'Repair at the machine' : facility.type === 'vending' && facility.servingsAvailable === 0 ? 'Refill needed · no full servings' : facility.isCleaningVR && !facility.reservedBy ? 'Sanitizing equipment' : facility.inUse ? activity : facility.reservedBy ? 'Reserved for a visitor' : 'Available';
      const vendingStatus = this.element.querySelector('[data-vending-status]');
      if (vendingStatus && vendingStatus.textContent !== status) vendingStatus.textContent = status;
      const stock = facility.type === 'vending' ? ` · Stock ${facility.stock}/${facility.capacity} · ${facility.vendingSpec.quality} · Condition ${100 - facility.playsSinceService}%` : '';
      const text = `${facility.currentTier.name} · ${status}${stock}`;
      if (label && label.textContent !== text) label.textContent = text;
      const snackStock = this.element.querySelector('[data-snack-stock]');
      if (snackStock) {
        const remaining = facility.stock + ' units in stock · ' + facility.servingsAvailable + ' full servings';
        if (snackStock.textContent !== remaining) snackStock.textContent = remaining;
      }
      const condition = this.element.querySelector('[data-vending-condition]');
      const conditionValue = `${100 - facility.playsSinceService}%`;
      if (condition && condition.textContent !== conditionValue) condition.textContent = conditionValue;
      if (SHOW_PROGRESS_BARS) {
        const meter = this.element.querySelector<HTMLProgressElement>('.vending-stock-meter');
        if (meter && meter.value !== facility.stock) meter.value = facility.stock;
      }
      const busy = !!facility.serviceOwner || facility.isUpgrading || !!(facility.sport && facility.reservedBy);
      this.element.querySelectorAll<HTMLButtonElement>('[data-vr-coupon]').forEach(button => { button.disabled = busy; });
      const move = this.element.querySelector<HTMLButtonElement>('#move-item-btn');
      if (move) move.disabled = busy || !!facility.reservedBy;
      const upgrade = this.element.querySelector<HTMLButtonElement>('#upgrade-facility-btn');
      this.element.querySelectorAll<HTMLButtonElement>('[data-vr-upgrade]').forEach(button => {
        button.disabled = busy;
      });
      const next = facility.getTiers()[facility.currentTier.level];
      if (upgrade && next) upgrade.disabled = busy;
      return;
    }
    const station = this.currentStation;
    if (!station || this.isUpgrading) return;
    if (this.pcTab === 'games' && this.rentalExpiry && Date.now() >= this.rentalExpiry) this.renderStation();
    const status = this.element.querySelector('.status-text');
    if (status) status.textContent = !station.powerAvailable ? 'Offline: insufficient power' : station.accessIssue ? `Unavailable: ${station.accessIssue}` : station.serviceOwner ? 'Technician assigned' : station.needsService ? 'Repair at the PC' : station.tournamentReserved ? 'Tournament reservation 🏆' : station.isOccupied ? 'Reserved for customer 🎮' : 'Available for customers';
    this.element.querySelector('.inspector-status-card')?.classList.toggle('occupied', station.isOccupied);
    const move = this.element.querySelector<HTMLButtonElement>('#move-item-btn');
    if (move) move.disabled = station.tournamentReserved || !!station.serviceOwner || station.isOccupied || !!station.currentGamerId || station.isUpgrading;
    for (const [selector, next] of [['#upgrade-chair-btn', chairUpgrades.find((tier) => tier.level === station.currentChair.level + 1)],
      ['#upgrade-desk-btn', deskUpgrades.find((tier) => tier.level === station.currentDesk.level + 1)]] as const) {
      const button = this.element.querySelector<HTMLButtonElement>(selector);
      if (button && next) button.disabled = !!station.serviceOwner || station.isUpgrading;
    }
  }

  public workforce?: Workforce;

  public refreshReception(): void {
    if (this.currentReception && !this.isUpgrading) this.renderReception();
  }

  private renderReception() {
    if (!this.currentReception) return;
    const r = this.currentReception;
    const nextTier = RECEPTION_TIERS.find((t) => t.level === r.currentTier.level + 1);
    const counterCount = this.getReceptionCount();
    const vr = this.getVRWing();
    const vrReady = vrWingUnlocked(vr);

    const scroll = this.element.querySelector('.utility-body')?.scrollTop ?? 0;
    const detailsOpen = this.element.querySelector<HTMLDetailsElement>('#reception-details')?.open;
    this.element.innerHTML = `
      <div class="utility-drawer-handle" aria-hidden="true"></div>
      <header class="modal-header">
        <div class="modal-title-wrap">
          <div class="hq-emblem">${upgradeIcon('reception_counter')}</div>
          <h3>Reception Counter</h3>
        </div>
        <button id="close-inspector-btn" class="close-btn game-close-btn" aria-label="Close Reception Counter">✕</button>
      </header>
      <nav class="utility-tabs" aria-label="Reception details">
        ${([['counter', 'Counter', 'tab_counter'], ['staff', 'Staff', 'tab_staff'], ['vr', 'VR Wing', 'tab_vr_wing']] as const)
          .map(([id, label, icon]) => `<button type="button" data-reception-tab="${id}" aria-pressed="${this.receptionTab === id}">
            ${upgradeIcon(icon)}<span>${label}</span></button>`).join('')}
      </nav>
      <div class="utility-body">
        <section class="utility-units" data-reception-section="counter" ${this.receptionTab === 'counter' ? '' : 'hidden'}>
          <div class="utility-telemetry-bar">
            <div class="utility-summary"><strong>${r.currentTier.name}</strong><span>Level ${r.currentTier.level} / ${RECEPTION_TIERS.length}</span></div>
            <details id="reception-details" class="utility-details" ${detailsOpen ? 'open' : ''}>
              <summary>More information</summary>
              <dl class="utility-specs">
                <dt>Check-in speed</dt><dd>×${r.currentTier.checkInMultiplier}</dd>
                <dt>Efficiency</dt><dd>+${r.currentTier.level * 25}% speed</dd>
                <dt>Desktop items</dt><dd>${r.currentTier.desktopItems}</dd>
              </dl>
              ${this.powerDetails(r.id, electricalDemand('reception', r.currentTier.level))}
              ${this.serverDetails(r.id, serverUnitsFor('reception', r.currentTier.level),
                nextTier ? serverUnitsFor('reception', nextTier.level) : undefined)}
            </details>
          </div>
          <article class="utility-unit-card">
            <div class="utility-card-titles"><strong>Front Counter Upgrade</strong>
              <span>${nextTier ? nextTier.name : 'Fully Upgraded Arena Desk'}</span></div>
            ${this.renderTierPips(r.currentTier.level, RECEPTION_TIERS.length)}
            ${nextTier ? '<small class="upgrade-benefits">Check-in ×' + r.currentTier.checkInMultiplier + ' → ×' + nextTier.checkInMultiplier + ' · +' + upgradePopularity(nextTier.level) + '% popularity</small>' : ''}
            ${nextTier ? this.powerPreview(electricalDemand('reception', r.currentTier.level), electricalDemand('reception', nextTier.level)) : ''}
            <div class="utility-card-actions">
              ${nextTier ? `<button id="upgrade-reception-btn" class="staff-action-btn utility-btn-upgrade">Upgrade $${nextTier.price.toLocaleString()}</button>`
                : '<span class="max-badge">MAX</span>'}
            </div>
          </article>
          <article class="utility-unit-card">
            <div class="utility-card-titles"><strong>Reception capacity</strong><span>${counterCount} / ${MAX_RECEPTION_COUNTERS} counters</span></div>
            ${this.renderTierPips(counterCount, MAX_RECEPTION_COUNTERS)}
            <div class="utility-card-actions">
              ${counterCount < MAX_RECEPTION_COUNTERS
                ? '<span>Use the reception floor pad</span>'
                : '<span class="max-badge">MAX</span>'}
            </div>
          </article>
        </section>
        <section class="utility-units" data-reception-section="staff" ${this.receptionTab === 'staff' ? '' : 'hidden'}>
          <article class="utility-unit-card">
            <p class="counter-assignment">Automatically assigned receptionist: ${escapeHtml(this.workforce?.receptionists.find(employee => employee.priority === r.id)?.name ?? 'Waiting for staff')}</p>
            ${this.workforce?.receptionists.length ? '' : '<p class="counter-hire-hint">Hire a receptionist in Management to staff this counter.</p>'}
          </article>
        </section>
        <section class="utility-units" data-reception-section="vr" ${this.receptionTab === 'vr' ? '' : 'hidden'}>
          <article class="utility-unit-card reception-vr-card">
            <div class="reception-vr-header">
              <span class="reception-vr-icon">${upgradeIcon('vr_system')}</span>
              <div class="utility-card-titles"><strong>VR Wing</strong><span>System capacity</span></div>
              <span class="reception-vr-count">${vr.count} / ${VR_MAX_SYSTEMS}</span>
            </div>
            ${this.renderTierPips(vr.count, VR_MAX_SYSTEMS)}
            ${!vrReady ? `<dl class="utility-specs">
              <dt>Expansion</dt><dd>${Math.min(vr.expansion, VR_UNLOCK_WING)} / ${VR_UNLOCK_WING}</dd>
              <dt>Experience</dt><dd>Lv ${vr.experience} / ${VR_UNLOCK_LEVEL}</dd>
              <dt>Reputation</dt><dd>${vr.reputation.toFixed(1)}% / ${VR_UNLOCK_REPUTATION}%</dd>
            </dl>` : vr.count < VR_MAX_SYSTEMS ? `<p>${vr.count ? 'Next bay placed automatically' : 'Includes one starter rig'}</p>`
              : '<span class="max-badge">ALL BAYS BUILT</span>'}
            <div class="utility-card-actions">
              ${vrReady && vr.count < VR_MAX_SYSTEMS ? '<span>Use the VR floor pad</span>' : ''}
              ${vr.count ? '<button id="view-vr-wing" class="staff-action-btn utility-btn-repair">View VR Wing</button>' : ''}
            </div>
          </article>
        </section>
      </div>
    `;

    const body = this.element.querySelector<HTMLElement>('.utility-body')!;
    body.scrollTop = scroll;
    const tabs = this.element.querySelectorAll<HTMLButtonElement>('[data-reception-tab]');
    const sections = this.element.querySelectorAll<HTMLElement>('[data-reception-section]');
    for (const tab of tabs) tab.onclick = () => {
      this.receptionTab = tab.dataset.receptionTab as typeof this.receptionTab;
      for (const button of tabs) button.setAttribute('aria-pressed', String(button === tab));
      for (const section of sections) section.hidden = section.dataset.receptionSection !== this.receptionTab;
      body.scrollTop = 0;
    };
    const handle = this.element.querySelector<HTMLElement>('.utility-drawer-handle')!;
    let startY = 0;
    handle.onpointerdown = event => { startY = event.clientY; handle.setPointerCapture(event.pointerId); };
    handle.onpointerup = event => { if (event.clientY - startY > 45) this.inspectReception(null); };

    upgradeShell(this.element, 'reception');
    this.layoutUpgradeCards('[data-reception-section="counter"] .utility-unit-card', ['reception_counter', 'employee_receptionist']);
    upgradeBoard(this.element, sections[0], 'Counter Upgrades');
    if (nextTier) this.warnWater(sections[0], equipmentWater('reception', 1, true) * .15);
    upgradeBoard(this.element, sections[2], 'VR Wing', '.reception-vr-card');
    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectReception(null);
    });
    this.element.querySelector('#view-vr-wing')?.addEventListener('click', () => {
      this.closeAll();
      this.onViewVRWing?.();
    });
    if (nextTier) this.bindUpgrade('#upgrade-reception-btn', nextTier, async payment => {
      await r.upgrade(nextTier, () => this.commitTier(r, 'currentTier', nextTier, payment));
      this.celebrateUpgrade(r.group.position, 0x38bdf8);
    });
    this.renderUpgradeState();
  }

  private renderFacility() {
    if (!this.currentFacility) return;
    const f = this.currentFacility;
    const tiers = f.getTiers();
    const nextTier = tiers.find((t) => t.level === f.currentTier.level + 1);

    const theme = { vr: 0x43e5d1, vending: 0x10b981, arcade: 0x8b5cf6, sofa: 0xf59e0b };
    this.renderFacilityDialog(f, nextTier);

    this.element.querySelectorAll<HTMLButtonElement>('[data-vr-upgrade]').forEach(button => {
      const index = Number(button.dataset.vrUpgrade);
      this.payments?.offer(button, Number(button.dataset.price), VR_EQUIPMENT[index].name);
      button.onclick = async () => {
        const payment = await this.payments?.authorize(button);
        if (payment === false) return;
        const level = f.vrEquipment[index];
        if (f.upgradeVRComponent(index, price => this.economySystem.purchaseUpgrade(price, upgradePopularity(level + 1), draft => {
          f.vrEquipment[index]++;
          try { return this.onUpgradeComplete?.(draft) === true; }
          finally { f.vrEquipment[index]--; }
        }, payment))) {
          this.celebrateUpgrade(f.group.position, theme[f.type]);
          this.inspectFacility(f);
        } else {
          this.upgradeError = 'Upgrade unavailable or could not be saved.';
          this.renderFacility();
        }
      };
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-vr-coupon]').forEach(button => {
      button.onclick = () => {
        const index = Number(button.dataset.vrCoupon);
        try {
          if (f.upgradeVRComponent(index, () => this.useVRRoomCoupon?.(f.id, index) ?? false)) {
            this.celebrateUpgrade(f.group.position, theme[f.type]);
            this.inspectFacility(f);
          }
        } catch (error) {
          this.upgradeError = error instanceof Error ? error.message : 'Unable to use this coupon.';
          this.renderFacility();
        }
      };
    });
    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectFacility(null);
    });

    this.element.querySelector('#move-item-btn')?.addEventListener('click', () => {
      if (!this.isUpgrading && this.onMoveRequested) {
        this.onMoveRequested({ type: 'facility', entity: f });
      }
    });

    if (nextTier) this.bindUpgrade('#upgrade-facility-btn', nextTier, async payment => {
      if (f.sport && !payment) {
        await f.upgradeRecreation(nextTier, this.economySystem, () => this.onUpgradeComplete?.() === true);
      } else {
        await f.upgrade(nextTier, () => this.commitTier(f, 'currentTier', nextTier, payment));
      }
      this.celebrateUpgrade(f.group.position, theme[f.type]);
    });
    this.renderUpgradeState();
  }

  private renderFacilityDialog(facility: FacilityEntity, nextTier: ReturnType<FacilityEntity['getTiers']>[number] | undefined): void {
    const previous = this.element.querySelector('.utility-body')?.scrollTop ?? 0;
    const detailsOpen = this.element.querySelector<HTMLDetailsElement>('.utility-telemetry-bar details')?.open;
    const tiers = facility.getTiers().length;
    const tier = facility.currentTier;
    const price = (value: number) => '$' + value.toLocaleString();
    const arcade = facility.type === 'arcade';
    const sofa = facility.type === 'sofa';
    const vr = facility.type === 'vr';
    const vending = facility.type === 'vending';
    const snacks = vending && facility.vendingProduct === 'food';
    const title = vending ? (snacks ? 'Snack Vending Machine' : 'Drink Vending Machine')
      : sofa ? (facility.chillSeat ?? 'Lounge Sofa') : arcade ? (facility.sport?.item.name ?? 'Arcade Cabinet') : 'VR System';
    const icon: UpgradeIcon = vending ? (snacks ? 'vending_snacks' : 'vending_drinks')
      : sofa ? facility.chillSeat === 'Reading Nook' ? 'lounge_reading_nook'
        : facility.chillSeat === 'Stereo Booth' ? 'lounge_stereo_booth'
        : facility.gridX === WAITING_SOFA.gridX && facility.gridZ === WAITING_SOFA.gridZ ? 'waiting_sofa' : 'lounge_sofa'
      : arcade ? (facility.sport ? SPORT_ART[facility.sport.kind] : 'arcade_cabinet') : 'vr_system';
    const upgradeTitle = vending ? 'Machine Upgrade' : sofa ? 'Seating Upgrade' : facility.sport ? 'Equipment Upgrade' : arcade ? 'Cabinet Upgrade' : 'System Upgrade';
    this.element.setAttribute('aria-label', title);
    const tabsConfig = [['system', 'System', 'tab_system'], ['equipment', 'Equipment', 'tab_equipment']] as const;
    const upgradeCard = `
          <article class="utility-unit-card">
            <div class="utility-card-titles"><strong>${upgradeTitle}</strong><span>${nextTier ? nextTier.name : 'Maximum tier reached'}</span></div>
            ${this.renderTierPips(tier.level, tiers)}
            ${nextTier ? this.facilityPreview(facility, nextTier) : ''}
            ${nextTier && (!sofa || facility.chillSeat === 'Stereo Booth') ? this.powerPreview(facilityDemand(facility), facilityDemand(facility, nextTier.level)) : ''}
            <div class="utility-card-actions">
              ${nextTier ? `<button id="upgrade-facility-btn" class="staff-action-btn utility-btn-upgrade">Upgrade ${price(nextTier.price)}</button>`
                : '<span class="max-badge">MAX</span>'}
            </div>
          </article>
    `;
    this.element.innerHTML = `
      <div class="utility-drawer-handle" aria-hidden="true"></div>
      <header class="modal-header">
        <div class="modal-title-wrap"><div class="hq-emblem">${upgradeIcon(icon)}</div><h3>${title}</h3></div>
        <div class="facility-dialog-actions">
          <button id="close-inspector-btn" class="close-btn game-close-btn" aria-label="Close ${title}">✕</button>
        </div>
      </header>
      ${vr ? `<nav class="utility-tabs" aria-label="${title} sections">
        ${tabsConfig.map(([key, label, icon]) =>
          `<button type="button" data-vr-tab="${key}" aria-pressed="${this.facilityDialogTab === key}">${upgradeIcon(icon)}<span>${label}</span></button>`).join('')}
      </nav>` : ''}
      <div class="utility-body">
        <section class="utility-units" data-vr-section="system" ${!vr || this.facilityDialogTab === 'system' ? '' : 'hidden'}>
          <div class="utility-telemetry-bar">
            <div class="utility-summary"><strong>${tier.name}</strong><span>Level ${tier.level} / ${tiers}</span></div>
            <details class="utility-details" ${detailsOpen ? 'open' : ''}>
              <summary>More information</summary>
              <dl class="utility-specs">
                ${sofa ? '<dt>Visitor seating</dt><dd>Free</dd>' : `<dt>${vending ? 'Sale income' : facility.sport?.paired ? 'Income per player' : arcade ? 'Completed game' : 'Session income'}</dt>
                <dd>${price(facility.payment)} / ${vending ? 'sale' : arcade ? 'play' : 'session'}</dd>`}
                <dt>Popularity per use</dt><dd>+${facility.rewards().popularity}%</dd>
                <dt>Features and perks</dt><dd>${tier.perkDescription}</dd>
                ${vending ? `<dt>Service time</dt><dd>${facility.vendingSpec.serviceSeconds}s</dd>
                  <dt>Product quality</dt><dd>${facility.vendingSpec.quality}</dd>
                  <dt>Condition</dt><dd data-vending-condition>${100 - facility.playsSinceService}%</dd>` : ''}
                ${snacks ? `<dt>Stock per sale</dt><dd>${facility.stockUnitsPerSale} units</dd>
                  <dt>Restock cost</dt><dd>$${FOOD_SUPPLY_UNIT_PRICE} per unit</dd>
                  ${nextTier ? `<dt>After upgrade</dt><dd>${foodUnitsPerSale(nextTier.level)} units per sale · ${vendingTier(nextTier.level).stock} unit capacity</dd>` : ''}`
                  : vending ? `<dt>Water per sale</dt><dd>${drinkWaterPerSale(tier.level)} L
                    ${nextTier ? ` → ${drinkWaterPerSale(nextTier.level)} L after upgrade` : ''}</dd>` : ''}
              </dl>
              ${sofa ? '' : this.powerDetails(facility.id, facilityDemand(facility))}
              ${vending || sofa ? '' : this.serverDetails(facility.id, serverUnitsFor(arcade ? 'arcade' : 'vr', tier.level),
                nextTier ? serverUnitsFor(arcade ? 'arcade' : 'vr', nextTier.level) : undefined, true)}
            </details>
          </div>
          ${upgradeCard}
          ${vending ? `<article class="utility-unit-card">
            <div class="utility-card-titles"><strong>${snacks ? 'Snack stock' : 'Drink stock'}</strong>
              <span data-vending-status></span></div>
            <p data-snack-stock>${facility.stock} units in stock · ${facility.servingsAvailable} full servings</p>
            <progress class="vending-stock-meter" max="${facility.capacity}" value="${facility.stock}"
              aria-label="Vending stock"></progress>
          </article>` : ''}
        </section>
        ${vr ? `<section class="utility-units" data-vr-section="equipment" ${this.facilityDialogTab === 'equipment' ? '' : 'hidden'}>
          <div class="utility-equipment-list" aria-label="VR equipment">
            ${VR_EQUIPMENT.map((component, index) => `<button type="button" class="utility-equipment-slot"
              data-vr-component="${index}" aria-pressed="${this.selectedVRComponent === index}">
              ${upgradeIcon(VR_ART[index])}<strong>${component.name}</strong><small>Lv. ${facility.vrEquipment[index]}</small></button>`).join('')}
          </div>
          ${VR_EQUIPMENT.map((component, index) => {
            const level = facility.vrEquipment[index], cost = component.price * level;
            return `<article class="utility-unit-card" data-vr-card="${index}" data-selected="${this.selectedVRComponent === index}">
              <div class="utility-card-titles"><strong>${component.name} · Level ${level}/5</strong></div>
              <p>${component.benefit} per upgrade</p>
              ${this.renderTierPips(level, 5)}
              ${level < 5 ? this.facilityPreview(facility, tier, index) : ''}
              ${level < 5 ? this.powerPreview(facilityDemand(facility), facilityDemand(facility, tier.level, index)) : ''}
              <div class="utility-card-actions">
                ${level < 5 ? `<button class="staff-action-btn utility-btn-upgrade" data-vr-upgrade="${index}" data-price="${cost}">Upgrade ${price(cost)}</button>
                  ${this.workshop?.couponCount('vr') ? `<button class="staff-action-btn utility-btn-repair" data-vr-coupon="${index}">Use VR coupon</button>` : ''}`
                  : '<span class="max-badge">MAX</span>'}
              </div>
            </article>`;
          }).join('')}
        </section>` : ''}
      </div>`;

    this.layoutUpgradeCards('[data-vr-section="system"] .utility-unit-card:has(.tier-pips)', [icon]);
    this.layoutUpgradeCards('[data-vr-card]', VR_ART);
    const body = this.element.querySelector<HTMLElement>('.utility-body')!;
    body.scrollTop = previous;
    const tabs = this.element.querySelectorAll<HTMLButtonElement>('[data-vr-tab]');
    const sections = this.element.querySelectorAll<HTMLElement>('[data-vr-section]');
    for (const tab of tabs) tab.onclick = () => {
      this.facilityDialogTab = tab.dataset.vrTab as typeof this.facilityDialogTab;
      for (const button of tabs) button.setAttribute('aria-pressed', String(button === tab));
      for (const section of sections) section.hidden = section.dataset.vrSection !== this.facilityDialogTab;
      body.scrollTop = 0;
    };
    upgradeShell(this.element, vending ? 'vending' : vr ? 'vr' : icon.replaceAll('_','-'));
    upgradeBoard(this.element, sections[0], upgradeTitle, '.inspector-upgrade-card', icon);
    if (vr) upgradeBoard(this.element, sections[1], 'VR Equipment');
    const kind = facilityWaterKind(facility);
    if (kind === 'drink') {
      if (nextTier) this.warnWater(sections[0], drinkWaterPerSale(nextTier.level) - drinkWaterPerSale(tier.level));
    } else if (kind) {
      const extra = equipmentWater(kind, 1, true) * .15 / (vr ? 1 + facility.vrEquipment.length : 1);
      if (nextTier) this.warnWater(sections[0], extra);
      if (vr) this.warnWater(sections[1], extra);
    }
    const components = this.element.querySelectorAll<HTMLButtonElement>('[data-vr-component]');
    const cards = this.element.querySelectorAll<HTMLElement>('[data-vr-card]');
    for (const button of components) button.onclick = () => {
      this.selectedVRComponent = Number(button.dataset.vrComponent);
      for (const option of components) option.setAttribute('aria-pressed', String(option === button));
      for (const card of cards) card.dataset.selected = String(Number(card.dataset.vrCard) === this.selectedVRComponent);
    };
    const handle = this.element.querySelector<HTMLElement>('.utility-drawer-handle')!;
    let startY = 0;
    handle.onpointerdown = event => { startY = event.clientY; handle.setPointerCapture(event.pointerId); };
    handle.onpointerup = event => { if (event.clientY - startY > 45) this.inspectFacility(null); };
  }

  private renderTierPips(level: number, max: number = 4): string {
    return `<span class="tier-pips" data-level="${level}" aria-label="Tier ${level} of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
  }

  private renderStation() {
    if (!this.currentStation) return;
    const s = this.currentStation;

    const premium = s.premium;
    const title = premium ? premiumNames[premium.kind] : 'Gaming Station';
    const nextPC = pcUpgrades.find((u) => u.level === s.currentPC.level + 1);
    const nextChair = chairUpgrades.find((u) => u.level === s.currentChair.level + 1);
    const nextMonitor = monitorUpgrades.find((u) => u.level === s.currentMonitor.level + 1);
    const nextDesk = deskUpgrades.find((u) => u.level === s.currentDesk.level + 1);
    const nextKB = keyboardUpgrades.find((u) => u.level === s.currentKeyboard.level + 1);
    const nextMouse = mouseUpgrades.find((u) => u.level === s.currentMouse.level + 1);
    const nextSpeaker = speakerUpgrades.find((u) => u.level === s.currentSpeaker.level + 1);
    const nextHeadphones = headphoneUpgrades.find((u) => u.level === s.currentHeadphones.level + 1);

    const tabScroll = this.element.querySelector('.pc-tab-content')?.scrollTop ?? 0;
    const showDetails = this.element.querySelector<HTMLDetailsElement>('.utility-telemetry-bar details')?.open;
    const showLibraryLayout = this.pcTab !== 'upgrades';
    this.element.innerHTML = `
      <div class="utility-drawer-handle" aria-hidden="true"></div>
      <header class="modal-header">
        <div class="modal-title-wrap">
          <div class="hq-emblem">${upgradeIcon(STATION_ART[premium?.kind ?? 'pc'][0])}</div>
          <h3>${title} #${s.id.slice(-4).toUpperCase()}</h3>
        </div>
        <div class="station-dialog-actions">
          <button id="close-inspector-btn" class="close-btn game-close-btn" aria-label="Close ${title}">✕</button>
        </div>
      </header>

      <nav class="utility-tabs" aria-label="${title} details">
        ${([['parts', 'Parts', 'tab_parts'], ['games', 'Games', 'tab_games'], ['upgrades', 'Upgrades', 'tab_upgrades']] as const)
          .map(([key, label, icon]) => `<button type="button" data-pc-tab="${key}" aria-pressed="${this.pcTab === key}">
            ${upgradeIcon(icon)}<span>${label}</span></button>`).join('')}
      </nav>
      <div class="pc-tab-content utility-body${showLibraryLayout ? ' pc-station-library' : ''}">
        <div class="utility-telemetry-bar">
      <div class="inspector-status-card ${s.isOccupied ? 'occupied' : 'idle'}">
        <span class="status-dot"></span>
        <span class="status-text">${!s.powerAvailable ? 'Offline: insufficient power' : s.accessIssue ? `Unavailable: ${escapeHtml(s.accessIssue)}` : s.tournamentReserved ? 'Tournament reservation 🏆' : s.isOccupied ? 'Reserved for customer 🎮' : 'Available for customers'}</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-item">
          <span class="metric-label">Base hourly revenue</span>
          <span class="metric-val text-teal">+$${s.getHourlyRevenue()}/hr</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Satisfaction</span>
          <span class="metric-val text-purple">${s.getSatisfactionScore()} pts</span>
        </div>
      </div>

      <details class="utility-details" ${showDetails ? 'open' : ''}>
        <summary>${showLibraryLayout ? upgradeIcon('action_information') : ''}More information</summary>
        <p>Popularity +${s.balance.popularity}% per completed session · Cooling ${s.balance.heat} units</p>
        ${this.powerDetails(s.id, stationDemand(s))}
        ${this.serverDetails(s.id, serverUnitsFor('pc', s.currentPC.level),
          this.pcTab === 'upgrades' && nextPC ? serverUnitsFor('pc', nextPC.level) : undefined, true)}
      </details>
      </div>
      ${this.pcTab === 'parts' ? this.renderHardware(s.id) : this.pcTab === 'games' ? this.renderGames(s.id) : premium ? `
      <h4 class="section-title">${title} upgrades</h4>
      <div class="upgrade-list">${premiumParts[premium.kind].map((name, index) => {
        const level = premium.levels[index];
        const cost = level < 5 ? premiumCost(index, level) : 0;
        return `<div class="upgrade-row"><div class="upgrade-info"><strong>${name}</strong>
          ${this.renderTierPips(level, 5)}</div>
          ${cost ? `<button class="upgrade-action-btn" data-premium="${index}" ${s.serviceOwner ? 'disabled' : ''}>Upgrade $${cost}</button>`
            : '<span class="max-badge">MAX</span>'}</div>`;
      }).join('')}</div>` : `
      <h4 class="section-title">Station upgrades</h4>
      <div class="upgrade-list">
        <!-- 1. PC Rig -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">PC Rig</span>${this.renderTierPips(s.currentPC.level)}</div>
            <span class="component-name">${s.currentPC.name}</span>
            ${nextPC ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentPC')) : ''}
          </div>
          ${
            nextPC
              ? `<button id="upgrade-pc-btn" class="upgrade-action-btn">
                  ⬆ $${nextPC.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 2. Display / Monitor -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Display</span>${this.renderTierPips(s.currentMonitor.level)}</div>
            <span class="component-name">${s.currentMonitor.name}</span>
            ${nextMonitor ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentMonitor')) : ''}
          </div>
          ${
            nextMonitor
              ? `<button id="upgrade-monitor-btn" class="upgrade-action-btn">
                  ⬆ $${nextMonitor.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 3. Gaming Chair -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Chair</span>${this.renderTierPips(s.currentChair.level)}</div>
            <span class="component-name">${s.currentChair.name}</span>
            ${nextChair ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentChair')) : ''}
          </div>
          ${
            nextChair
              ? `<button id="upgrade-chair-btn" class="upgrade-action-btn">
                  ⬆ $${nextChair.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 4. Gaming Desk -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Desk</span>${this.renderTierPips(s.currentDesk.level)}</div>
            <span class="component-name">${s.currentDesk.name}</span>
            ${nextDesk ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentDesk')) : ''}
          </div>
          ${
            nextDesk
              ? `<button id="upgrade-desk-btn" class="upgrade-action-btn">
                  ⬆ $${nextDesk.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 5. Keyboard -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Keyboard</span>${this.renderTierPips(s.currentKeyboard.level)}</div>
            <span class="component-name">${s.currentKeyboard.name}</span>
            ${nextKB ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentKeyboard')) : ''}
          </div>
          ${
            nextKB
              ? `<button id="upgrade-kb-btn" class="upgrade-action-btn">
                  ⬆ $${nextKB.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 6. Mouse -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Mouse</span>${this.renderTierPips(s.currentMouse.level)}</div>
            <span class="component-name">${s.currentMouse.name}</span>
            ${nextMouse ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentMouse')) : ''}
          </div>
          ${
            nextMouse
              ? `<button id="upgrade-mouse-btn" class="upgrade-action-btn">
                  ⬆ $${nextMouse.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 7. Speakers -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Sound</span>${this.renderTierPips(s.currentSpeaker.level)}</div>
            <span class="component-name">${s.currentSpeaker.name}</span>
            ${nextSpeaker ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentSpeaker')) : ''}
          </div>
          ${
            nextSpeaker
              ? `<button id="upgrade-speaker-btn" class="upgrade-action-btn">
                  ⬆ $${nextSpeaker.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">Headphones</span>${this.renderTierPips(s.currentHeadphones.level)}</div>
            <span class="component-name">${s.currentHeadphones.name}</span>
            ${nextHeadphones ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentHeadphones')) : ''}
          </div>
          ${nextHeadphones
            ? `<button id="upgrade-headphones-btn" class="upgrade-action-btn">
                Upgrade $${nextHeadphones.price}
              </button>`
            : '<span class="max-badge">MAX</span>'}
        </div>
      </div>
      `}
      </div>
    `;
    const handle = this.element.querySelector<HTMLElement>('.utility-drawer-handle')!;
    let startY = 0;
    handle.onpointerdown = event => { startY = event.clientY; handle.setPointerCapture(event.pointerId); };
    handle.onpointerup = event => { if (event.clientY - startY > 45) this.inspectStation(null); };
    upgradeShell(this.element, premium ? (premium.kind === 'stream' ? 'streaming' : 'console') : 'battlestation');
    if (this.pcTab === 'upgrades') {
      this.presentStationUpgrades();
      this.layoutUpgradeCards('.upgrade-row', STATION_ART[premium?.kind ?? 'pc']);
      upgradeBoard(this.element, this.element.querySelector<HTMLElement>('.pc-tab-content')!,
        premium ? title + ' Upgrades' : 'Station Upgrades', '.upgrade-row', s.id);
      this.warnWater(this.element, equipmentWater(premium?.kind ?? 'pc', 1, true) * .15 / s.componentLevels().length);
    }
    this.element.querySelector<HTMLElement>('.pc-tab-content')!.scrollTop = tabScroll;
    this.element.querySelectorAll<HTMLButtonElement>('[data-pc-tab]').forEach((button) => {
      button.onclick = () => {
        this.pcTab = button.dataset.pcTab as typeof this.pcTab;
        this.hardwareError = '';
        this.element.querySelector<HTMLElement>('.pc-tab-content')!.scrollTop = 0;
        this.renderStation();
        this.element.querySelector<HTMLButtonElement>('[data-pc-tab][aria-pressed="true"]')?.focus();
      };
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-pc-install], [data-pc-uninstall]').forEach((button) => {
      button.onclick = () => {
        this.hardwareError = '';
        try {
          if (button.dataset.pcInstall) this.workshop?.installGame(button.dataset.pcInstall, s.id);
          else this.workshop?.uninstallGame(button.dataset.pcUninstall!, s.id);
          SoundManager.getInstance().playEvent('install');
        } catch (error) { this.hardwareError = error instanceof Error ? error.message : 'Unable to change this game.'; }
        this.renderStation();
      };
    });

    this.element.querySelectorAll<HTMLButtonElement>('[data-hardware-attach], [data-hardware-detach]').forEach((button) => {
      button.addEventListener('click', () => {
        this.hardwareError = '';
        try {
          if (button.dataset.hardwareDetach) this.workshop?.detach(button.dataset.hardwareDetach, s.id);
          else {
            const slot = button.dataset.hardwareAttach as PartSlot;
            const select = this.element.querySelector<HTMLSelectElement>(`[data-hardware-select="${slot}"]`);
            if (select?.value) this.workshop?.attach(select.value, s.id, slot);
          }
          SoundManager.getInstance().playEvent('install');
        } catch (error) { this.hardwareError = error instanceof Error ? error.message : 'Unable to update this part.'; }
        this.renderStation();
      });
    });

    // Button event listeners
    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectStation(null);
    });

    if (premium) {
      for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-premium]')) {
        const index = Number(button.dataset.premium);
        const level = premium.levels[index];
        this.payments?.offer(button, premiumCost(index, level), premiumParts[premium.kind][index] + ' · Lv. ' + (level + 1));
        button.onclick = async () => {
          const payment = await this.payments?.authorize(button);
          if (payment === false) return;
          if (s.serviceOwner || s.isUpgrading || premium.levels[index] !== level || level >= 5) return;
          const price = premiumCost(index, level);
          const economy = this.economySystem;
          if (!payment && !economy.canAfford(price)) return;
          premium.levels[index]++;
          s.refreshPremium();
          this.upgradeError = '';
          if (!economy.purchaseUpgrade(price, upgradePopularity(level + 1), draft => this.onUpgradeComplete?.(draft) === true, payment)) {
            premium.levels[index]--;
            s.refreshPremium();
            this.upgradeError = 'Upgrade could not be saved. No cash was taken.';
          } else this.celebrateUpgrade(s.group.position);
          this.renderStation();
        };
      }
    }
    if (nextPC) this.bindUpgrade('#upgrade-pc-btn', nextPC, async payment => {
      await s.upgradePC(nextPC, () => this.commitTier(s, 'currentPC', nextPC, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextMonitor) this.bindUpgrade('#upgrade-monitor-btn', nextMonitor, async payment => {
      await s.upgradeMonitor(nextMonitor, () => this.commitTier(s, 'currentMonitor', nextMonitor, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextChair) this.bindUpgrade('#upgrade-chair-btn', nextChair, async payment => {
      await s.upgradeChair(nextChair, () => this.commitTier(s, 'currentChair', nextChair, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextDesk) this.bindUpgrade('#upgrade-desk-btn', nextDesk, async payment => {
      await s.upgradeDesk(nextDesk, () => this.commitTier(s, 'currentDesk', nextDesk, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextKB) this.bindUpgrade('#upgrade-kb-btn', nextKB, async payment => {
      await s.upgradeKeyboard(nextKB, () => this.commitTier(s, 'currentKeyboard', nextKB, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextMouse) this.bindUpgrade('#upgrade-mouse-btn', nextMouse, async payment => {
      await s.upgradeMouse(nextMouse, () => this.commitTier(s, 'currentMouse', nextMouse, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextSpeaker) this.bindUpgrade('#upgrade-speaker-btn', nextSpeaker, async payment => {
      await s.upgradeSpeaker(nextSpeaker, () => this.commitTier(s, 'currentSpeaker', nextSpeaker, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextHeadphones) this.bindUpgrade('#upgrade-headphones-btn', nextHeadphones, async payment => {
      await s.upgradeHeadphones(nextHeadphones, () => this.commitTier(s, 'currentHeadphones', nextHeadphones, payment));
      this.celebrateUpgrade(s.group.position);
    });
    if (s.accessIssue) {
      const warning = document.createElement('p'); warning.className = 'upgrade-error'; warning.textContent = s.accessIssue;
      this.element.querySelector('.utility-telemetry-bar')?.append(warning);
    }
    this.renderUpgradeState();
  }

  private layoutUpgradeCards(selector: string, icons: readonly UpgradeIcon[]): void {
    this.element.querySelectorAll<HTMLElement>(selector).forEach((card, index) => {
      const levelBar = card.querySelector<HTMLElement>('.tier-pips');
      if (!levelBar) return;
      const actions = card.querySelector<HTMLElement>('.utility-card-actions') ?? document.createElement('div');
      actions.className = 'utility-card-actions';
      for (const button of card.querySelectorAll<HTMLButtonElement>('.upgrade-action-btn')) {
        button.className = 'staff-action-btn utility-btn-upgrade';
        actions.append(button);
      }
      for (const max of card.querySelectorAll<HTMLElement>('.max-badge')) actions.append(max);

      for (const control of actions.querySelectorAll('.utility-btn-upgrade, .max-badge')) {
        control.insertAdjacentHTML('afterbegin', upgradeIcon(control.matches('.max-badge') ? 'action_max_level' : 'action_upgrade'));
      }
      const title = card.querySelector<HTMLElement>('.utility-card-titles, .upgrade-info');
      const info = document.createElement('div');
      info.className = 'inspector-card-info';
      if (title) info.append(title);
      info.append(levelBar);

      const art = document.createElement('img');
      art.className = 'inspector-card-art';
      art.src = upgradeUrl(icons[index]);
      art.alt = '';

      const level = document.createElement('span');
      level.className = 'inspector-card-level';
      level.textContent = `Lv. ${levelBar.dataset.level}`;

      const details = document.createElement('details');
      details.className = 'inspector-card-details';
      details.innerHTML = '<summary>Details</summary>';
      for (const child of [...card.children]) {
        if (child !== actions && child !== levelBar) details.append(child);
      }
      const benefit = details.querySelector('.upgrade-benefits') ?? title?.querySelector('.upgrade-benefits');
      if (benefit) info.append(benefit);
      for (const metric of title?.querySelectorAll('.power-preview') ?? []) details.append(metric);

      card.classList.add('inspector-upgrade-card');
      card.append(art, info, level, actions);
      if (details.children.length > 1) card.append(details);
    });
  }

  private presentStationUpgrades(): void {
    const cards = [...this.element.querySelectorAll<HTMLElement>('.upgrade-row')];
    const selector = document.createElement('div');
    selector.className = 'utility-equipment-list';
    const icons = STATION_ART[this.currentStation?.premium?.kind ?? 'pc'];
    const premium = this.currentStation?.premium;
    const labels = premium ? premiumParts[premium.kind] : ['PC Rig', 'Display', 'Chair', 'Desk', 'Keyboard', 'Mouse', 'Speakers', 'Headphones'];
    const select = (index: number) => {
      this.selectedUpgrade = index;
      cards.forEach((card, i) => {
        card.dataset.selected = String(i === index);
        selector.children[i]?.setAttribute('aria-pressed', String(i === index));
      });
    };
    cards.forEach((card, index) => {
      card.classList.add('utility-unit-card');
      const station = this.currentStation!;
      const levels = station.componentLevels();
      if (levels[index] < (premium ? 5 : 4)) {
        const level = ++levels[index];
        const current = station.balance;
        const next = stationStats(levels, station.installedParts, premium?.kind);
        card.querySelector('.upgrade-info')!.insertAdjacentHTML('beforeend',
          this.rewardPreview(level, current.hourly, next.hourly, current.popularity, next.popularity, 'hr') +
          '<small class="power-preview">' + upgradeIcon('stat_satisfaction') + 'Satisfaction ' + station.getSatisfactionScore() + ' → ' +
          station.getSatisfactionScore(levels) + ' pts</small>' +
          '<small class="power-preview">' + upgradeIcon('stat_cooling') + 'Cooling ' + current.heat + ' → ' + next.heat + ' units</small>' +
          (premium ? this.powerPreview(stationDemand(station), stationDemand(station, index)) : ''));
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'utility-equipment-slot';
      button.innerHTML = `${upgradeIcon(icons[index])}<strong>${labels[index]}</strong>`;
      button.onclick = () => select(index);
      selector.append(button);
    });
    cards[0]?.parentElement?.before(selector);
    select(Math.min(this.selectedUpgrade, cards.length - 1));
  }

  private renderUpgradeState(): void {
    if (this.upgradeError) {
      const error = document.createElement('p'); error.className = 'upgrade-error'; error.setAttribute('role', 'alert');
      error.textContent = this.upgradeError;
      (this.element.querySelector('.utility-body') ?? this.element).append(error);
    }
    if (this.isUpgrading) this.element.querySelectorAll<HTMLButtonElement>('button:not(#close-inspector-btn)').forEach((button) => { button.disabled = true; });
  }

  private commitTier<T, K extends keyof T>(owner: T, field: K, tier: T[K] & { price: number; level: number }, payment?: DiamondPayment) {
    // Serialize the proposed tier while the loaded model is still staged.
    const previous = owner[field];
    const ok = this.economySystem.purchaseUpgrade(tier.price, upgradePopularity(tier.level), draft => {
      owner[field] = tier;
      try { return this.onUpgradeComplete?.(draft) === true; }
      finally { owner[field] = previous; }
    }, payment);
    if (!ok) throw new Error('Upgrade could not be saved. Check your cash and storage.');
    return true;
  }

  private bindUpgrade(selector: string, tier: { name: string; price: number; level: number },
    action: (payment?: DiamondPayment) => Promise<void>): void {
    const button = this.element.querySelector<HTMLButtonElement>(selector);
    if (!button) return;
    this.payments?.offer(button, tier.price, tier.name + ' · Lv. ' + tier.level);
    button.addEventListener('click', async () => {
      if (this.isUpgrading) return;
      const payment = await this.payments?.authorize(button);
      if (payment === false || this.isUpgrading || !button.isConnected || button.disabled) return;
      this.isUpgrading = true; this.upgradeError = '';
      this.renderUpgradeState();
      try {
        await action(payment);
      }
      catch (error) { this.upgradeError = error instanceof Error ? error.message : 'The upgrade could not be loaded. Please try again.'; }
      finally {
        this.isUpgrading = false;
        if (this.currentStation) this.renderStation();
        else if (this.currentReception) this.renderReception();
        else if (this.currentFacility) this.renderFacility();
      }
    });
  }

  private renderGenericItem(obj: THREE.Object3D) {
    const item = obj.userData?.item;
    const name = item?.name || obj.name || 'Placed Item';
    const category = item?.category ? item.category.toUpperCase() : 'ITEM';

    this.element.innerHTML = `
      <div class="utility-drawer-handle" aria-hidden="true"></div>
      <header class="modal-header">
        <div class="modal-title-wrap">
          <div class="hq-emblem">${upgradeIcon('tab_equipment')}</div>
          <h3>${escapeHtml(name)}</h3>
        </div>
        <button id="close-inspector-btn" class="close-btn game-close-btn" aria-label="Close item details">✕</button>
      </header>
      <div class="utility-body">
        <article class="utility-unit-card">
          <div class="utility-card-titles"><strong>${escapeHtml(category)}</strong></div>
          <p>${escapeHtml(item?.description || 'Placed in your gaming lounge.')}</p>
          ${item ? `<div class="utility-card-actions">
          </div>` : ''}
        </article>
      </div>
    `;
    const handle = this.element.querySelector<HTMLElement>('.utility-drawer-handle')!;
    let startY = 0;
    handle.onpointerdown = event => { startY = event.clientY; handle.setPointerCapture(event.pointerId); };
    handle.onpointerup = event => { if (event.clientY - startY > 45) this.inspectObject(null); };

    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectObject(null);
    });

    this.element.querySelector('#move-item-btn')?.addEventListener('click', () => {
      if (!this.isUpgrading && this.onMoveRequested) {
        this.onMoveRequested({ type: 'object', entity: obj });
      }
    });
  }

  private partPreview(slot: PartSlot, tier: number) {
    const pc = this.currentStation!;
    const next = stationStats(pc.componentLevels(), { ...pc.installedParts, [slot]: tier }, pc.premium?.kind);
    return '$' + next.hourly + '/hr · ' + next.popularity + '%/session · ' +
      electricalDemand('pc', pc.premium?.levels[0] ?? pc.currentPC.level, next.kw).peak.toFixed(3) + ' kW · ' + next.heat + ' cooling';
  }

  private renderHardware(stationId: string): string {
    if (!this.workshop) return '';
    const { parts } = this.workshop.state;
    const build = this.workshop.stationBuild(stationId);
    return `<section class="hardware-slots"><div class="hardware-slots-head"><h4>${upgradeIcon('tab_parts')}Rig Loadout</h4><span class="hardware-hint">Build ${build}</span></div>
      ${PART_SLOTS.map((slot) => {
        const installed = parts.find((part) => part.stationId === stationId && getPart(part.partId).slot === slot);
        const free = parts.filter((part) => !part.stationId && getPart(part.partId).slot === slot);
        const installedDef = installed ? getPart(installed.partId) : null;
        return `<div class="hardware-slot ${installed ? 'equipped' : 'empty'}" data-hardware-slot="${slot}">
          <div class="hardware-slot-top">
            ${installedDef ? partArtwork(installedDef) : `<span class="slot-badge chip-${slot}">${upgradeIcon(`hardware_${slot}`)}</span>`}
            <div class="slot-title-col">
              <strong>${SLOT_LABELS[slot]}</strong>
              <p class="slot-installed-name">${installedDef ? `${installedDef.name} · T${installedDef.tier}` : 'Stock · Tier 1'}</p>
            </div>
            <small class="slot-avail-pill ${free.length ? 'has-free' : ''}">${free.length} free</small>
          </div>
          ${installed || free.length ? `<div class="hardware-slot-actions">
            ${free.length ? `<select data-hardware-select="${slot}" aria-label="${SLOT_LABELS[slot]} part">${free.map((part) => `<option value="${escapeHtml(part.id)}">${getPart(part.partId).name} · ${this.partPreview(slot, getPart(part.partId).tier)}</option>`).join('')}</select>
            <button class="slot-attach-btn" data-hardware-attach="${slot}">${upgradeIcon('action_install')}${installed ? 'Replace' : 'Equip'}</button>` : ''}
            ${installed ? `<button class="slot-detach-btn" data-hardware-detach="${escapeHtml(installed.id)}">${upgradeIcon('action_remove')}Detach</button>` : ''}
          </div>` : ''}</div>`;
      }).join('')}
      <p class="hardware-error" role="alert">${escapeHtml(this.hardwareError)}</p></section>`;
  }

  private renderGames(stationId: string): string {
    if (!this.workshop) return '';
    const copies = this.workshop.gameLicenses();
    const build = this.workshop.stationBuild(stationId);
    const installed = copies.filter((copy) => copy.stationId === stationId);
    const installedIds = new Set(installed.map((copy) => copy.gameId));
    const free = copies.filter((copy) => copy.stationId === null && !installedIds.has(copy.gameId))
      .sort((a, b) => Number(!!a.expiresAt) - Number(!!b.expiresAt));
    this.rentalExpiry = copies.find((copy) => copy.expiresAt !== undefined)?.expiresAt ?? 0;
    const row = (game: (typeof LIBRARY_GAMES)[number], copyId: string, equipped: boolean, rental: boolean) =>
      `<article class="pc-game-row"><img src="${escapeHtml(game.poster)}" alt="" loading="lazy">
        <div><strong>${escapeHtml(game.name)}</strong><small>${game.tier > build ? `Requires Build ${game.tier}` : equipped ? 'Ready to play' : 'Available copy'}${rental ? ' · Rental' : ''}</small></div>
        ${equipped ? `<button class="slot-detach-btn" data-pc-uninstall="${escapeHtml(copyId)}">${upgradeIcon('action_remove')}Uninstall</button>`
          : `<button class="slot-attach-btn" data-pc-install="${escapeHtml(copyId)}" ${game.tier > build ? 'disabled' : ''}>${upgradeIcon(game.tier > build ? 'action_locked' : 'action_install')}Install</button>`}</article>`;
    return `<section class="pc-game-list"><header><h4>${upgradeIcon('tab_games')}Installed games</h4><span class="hardware-hint">Build ${build}</span></header>
      <p>Each session plays one compatible game. Tiers 1–5 add 5%, 10%, 20%, 35% or 50% to earnings. Library variety adds up to 25%. Completed sessions build publisher interest.</p>
      ${installed.map((copy) => row(LIBRARY_GAMES.find((game) => game.id === copy.gameId)!, copy.id, true, !!copy.expiresAt)).join('') || '<p>No games installed on this PC.</p>'}
      <h4 class="pc-library-subheading">Available in Inventory</h4>
      ${LIBRARY_GAMES.map((game) => {
        const copy = free.find((entry) => entry.gameId === game.id);
        return copy ? row(game, copy.id, false, !!copy.expiresAt) : '';
      }).join('') || '<p>No unassigned copies for this PC.</p>'}
      <p class="hardware-error" role="alert">${escapeHtml(this.hardwareError)}</p></section>`;
  }
}
