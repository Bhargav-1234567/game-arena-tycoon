import { electricalDemand, serverUnitsFor } from '../data/infrastructure.ts';
import { drinkWaterPerSale } from '../systems/GameZoneWater.ts';
import { FOOD_SUPPLY_UNIT_PRICE, foodUnitsPerSale, vendingTier } from '../data/vending.ts';
import { facilityDemand, stationDemand } from '../systems/GameZonePower.ts';
import { partArtwork } from './WorkshopCatalogUI.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { VR_ADDITIONAL_SYSTEM_PRICE, VR_EQUIPMENT, VR_MAX_SYSTEMS, VR_UNLOCK_LEVEL, VR_UNLOCK_REPUTATION,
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
  private workshop?: WorkshopSystem;
  private hardwareError = '';
  private upgradeError = '';
  private pcTab: 'parts' | 'games' | 'upgrades' = 'parts';
  private rentalExpiry = 0;

  public setWorkshop(workshop: WorkshopSystem): void {
    this.workshop = workshop;
    workshop.subscribe(() => { if (this.currentStation && !this.isUpgrading) this.renderStation(); });
  }
  private element: HTMLElement;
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
  public onUpgradeComplete?: () => void;
  public getReceptionCount = () => 1;
  public onAddReceptionCounter?: () => void;
  public getVRWing: () => VRWingStatus = () => ({ count: 0, expansion: 0, experience: 0, reputation: 0 });
  public onAddVRSystem?: () => Promise<void>;
  public onViewVRWing?: () => void;
  public onMoveRequested?: (target:
    { type: 'station'; entity: GamingStation } |
    { type: 'facility'; entity: FacilityEntity } | { type: 'object'; entity: THREE.Object3D }
  ) => void;

  constructor(parent: HTMLElement, economySystem: EconomySystem, particleSystem?: ParticleSystem) {
    this.economySystem = economySystem;
    this.particleSystem = particleSystem;
    this.element = document.createElement('div');
    this.element.className = 'station-inspector';
    this.element.style.display = 'none';
    parent.appendChild(this.element);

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
    if (this.currentStation !== station) this.pcTab = 'parts';
    this.currentStation = station;
    if (!station) {
      this.element.style.display = 'none';
      return;
    }

    this.element.style.display = 'block';
    this.renderStation();
  }

  public inspectReception(reception: ReceptionDesk | null) {
    this.element.classList.remove('pc-details');
    this.currentStation = null;
    this.currentFacility = null;
    this.currentObject = null;
    this.currentReception = reception;
    if (!reception) {
      this.element.style.display = 'none';
      return;
    }

    this.element.style.display = 'block';
    this.renderReception();
  }

  public inspectFacility(facility: FacilityEntity | null) {
    this.element.classList.remove('pc-details');
    this.currentStation = null;
    this.currentReception = null;
    this.currentObject = null;
    this.currentFacility = facility;
    if (!facility) {
      this.element.style.display = 'none';
      return;
    }

    this.element.style.display = 'block';
    this.renderFacility();
  }

  public inspectObject(obj: THREE.Object3D | null) {
    this.element.classList.remove('pc-details');
    this.currentStation = null;
    this.currentReception = null;
    this.currentFacility = null;
    this.currentObject = obj;
    if (!obj) {
      this.element.style.display = 'none';
      return;
    }

    this.element.style.display = 'block';
    this.renderGenericItem(obj);
  }

  public closeAll() {
    this.currentStation = null;
    this.currentReception = null;
    this.currentFacility = null;
    this.currentObject = null;
    this.element.style.display = 'none';
  }

  private celebrateUpgrade(pos: THREE.Vector3, colorHex: number = 0x0d9488) {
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

  private powerPreview(current: { idle: number; peak: number }, next: { idle: number; peak: number }): string {
    const increase = next.peak - current.peak;
    const shortfall = increase - this.powerHeadroom();
    return `<span class="component-name">Peak ${current.peak.toFixed(3)} → ${next.peak.toFixed(3)} kW · +${increase.toFixed(3)} kW</span>` +
      (shortfall > .001 ? `<span class="upgrade-error">Peak shortfall ${shortfall.toFixed(2)} kW</span>` : '');
  }

  private powerDetails(id: string, demand: { idle: number; peak: number }): string {
    return `<div class="inspector-status-card"><span data-current-power="${id}">${this.actualPower(id).toFixed(3)} kW now</span> ·
      ${demand.idle.toFixed(3)} kW idle · ${demand.peak.toFixed(3)} kW peak</div>`;
  }

  public updateStatus(): void {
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
      const stock = facility.type === 'vending' ? ` · Stock ${facility.stock}/${facility.capacity} · ${facility.vendingSpec.quality} · Condition ${100 - facility.playsSinceService}%` : '';
      const text = `${facility.currentTier.name} · ${status}${stock}`;
      if (label && label.textContent !== text) label.textContent = text;
      const snackStock = this.element.querySelector('[data-snack-stock]');
      if (snackStock) {
        const remaining = facility.stock + ' units in stock · ' + facility.servingsAvailable + ' full servings';
        if (snackStock.textContent !== remaining) snackStock.textContent = remaining;
      }
      const busy = !!facility.serviceOwner || facility.isUpgrading;
      this.element.querySelectorAll<HTMLButtonElement>('[data-vr-coupon]').forEach(button => { button.disabled = busy; });
      const move = this.element.querySelector<HTMLButtonElement>('#move-item-btn');
      if (move) move.disabled = busy || !!facility.reservedBy;
      const upgrade = this.element.querySelector<HTMLButtonElement>('#upgrade-facility-btn');
      this.element.querySelectorAll<HTMLButtonElement>('[data-vr-upgrade]').forEach(button => {
        button.disabled = busy || !this.economySystem.canAfford(Number(button.dataset.price));
      });
      const next = facility.getTiers()[facility.currentTier.level];
      if (upgrade && next) upgrade.disabled = busy || !this.economySystem.canAfford(next.price);
      return;
    }
    const station = this.currentStation;
    if (!station || this.isUpgrading) return;
    if (this.pcTab === 'games' && this.rentalExpiry && Date.now() >= this.rentalExpiry) this.renderStation();
    const status = this.element.querySelector('.status-text');
    if (status) status.textContent = !station.powerAvailable ? 'Offline: insufficient power' : station.accessIssue ? `Unavailable: ${station.accessIssue}` : station.serviceOwner ? 'Technician assigned' : station.needsService ? 'Repair at the PC' : station.isOccupied ? 'Reserved for customer 🎮' : 'Available for customers';
    this.element.querySelector('.inspector-status-card')?.classList.toggle('occupied', station.isOccupied);
    const move = this.element.querySelector<HTMLButtonElement>('#move-item-btn');
    if (move) move.disabled = !!station.serviceOwner || station.isOccupied || !!station.currentGamerId || station.isUpgrading;
    for (const [selector, next] of [['#upgrade-chair-btn', chairUpgrades.find((tier) => tier.level === station.currentChair.level + 1)],
      ['#upgrade-desk-btn', deskUpgrades.find((tier) => tier.level === station.currentDesk.level + 1)]] as const) {
      const button = this.element.querySelector<HTMLButtonElement>(selector);
      if (button && next) button.disabled = !!station.serviceOwner || station.isUpgrading || !this.economySystem.canAfford(next.price);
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

    this.element.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-title">
          <span class="inspector-badge" style="background: #0284c7;">RECEPTION</span>
          <h3>LEVEL ${r.currentTier.level}/4</h3>
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <button id="close-inspector-btn" class="close-btn">✕</button>
        </div>
      </div>

      <div class="inspector-status-card" style="background: rgba(14, 165, 233, 0.15); color: #38bdf8;">
        <span class="status-dot"></span>
        <span class="status-text">${r.currentTier.name} 🎫</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-item">
          <span class="metric-label">Reputation Bonus</span>
          <span class="metric-val text-teal">+${r.currentTier.reputationBonus} pts ⭐</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Efficiency</span>
          <span class="metric-val text-purple">+${r.currentTier.level * 25}% Speed</span>
        </div>
      </div>

      <div class="prop-info-card" style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px;">
        <span class="component-tag" style="color: #38bdf8; font-weight: 700;">Desktop Items (Lvl ${r.currentTier.level}):</span>
        <p style="font-size: 12px; margin-top: 4px; line-height: 1.4; color: #cbd5e1;">${r.currentTier.desktopItems}</p>
      </div>

      <label class="counter-assignment">Assigned receptionist
        <select id="counter-employee">
          <option value="">Unassigned</option>
          ${(this.workforce?.receptionists ?? []).map(e => `<option value="${escapeHtml(e.id)}" ${e.priority===r.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`).join('')}
        </select>
      </label>
      ${this.workforce?.receptionists.length ? '' : '<p class="counter-hire-hint">Hire a receptionist in Management to staff this counter.</p>'}

      ${this.powerDetails(r.id, electricalDemand('reception', r.currentTier.level))}
      ${this.serverDetails(r.id, serverUnitsFor('reception', r.currentTier.level),
        nextTier ? serverUnitsFor('reception', nextTier.level) : undefined)}
      <h4 class="section-title">Front Counter Upgrade</h4>

      <div class="upgrade-list">
        <div class="upgrade-row">
          <div class="upgrade-info">
            <span class="component-tag">${nextTier ? `Upgrade to Tier ${nextTier.level}/4` : 'Maximum Tier'}</span>
            <span class="component-name">${nextTier ? nextTier.name : 'Fully Upgraded Arena Desk'}</span>
            ${nextTier ? this.powerPreview(electricalDemand('reception', r.currentTier.level), electricalDemand('reception', nextTier.level)) : ''}
          </div>
          ${
            nextTier
              ? `<button id="upgrade-reception-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextTier.price) ? 'disabled' : ''}>
                  Upgrade ($${nextTier.price})
                </button>`
              : `<span class="max-badge">MAX</span>`
          }
        </div>
      </div>
      <h4 class="section-title">VR Wing · ${vr.count}/${VR_MAX_SYSTEMS} systems</h4>
      <div class="upgrade-list">
        ${!vrReady ? `<div class="upgrade-row"><div class="upgrade-info">
          <span class="component-name">Expansion ${Math.min(vr.expansion, VR_UNLOCK_WING)} / ${VR_UNLOCK_WING}</span>
          <span class="component-name">Experience Lv ${vr.experience} · requires Lv ${VR_UNLOCK_LEVEL}</span>
          <span class="component-name">Reputation ${vr.reputation.toFixed(1)}% · requires ${VR_UNLOCK_REPUTATION}%</span>
        </div></div>` : vr.count < VR_MAX_SYSTEMS ? `<div class="upgrade-row"><div class="upgrade-info">
          <span class="component-name">${vr.count ? 'Next bay placed automatically' : 'Includes one starter rig'}</span></div>
          <button id="add-vr-system" class="upgrade-action-btn">${vr.count ? 'Add VR System' : 'Open VR Wing'} ($${VR_ADDITIONAL_SYSTEM_PRICE.toLocaleString()})</button>
        </div>` : '<div class="upgrade-row"><span class="max-badge">ALL BAYS BUILT</span></div>'}
        ${vr.count ? '<button id="view-vr-wing" class="workshop-secondary">View VR Wing</button>' : ''}
      </div>
      <div class="upgrade-list">
        <div class="upgrade-row">
          <div class="upgrade-info">
            <span class="component-tag">Reception capacity</span>
            <span class="component-name">${counterCount} / ${MAX_RECEPTION_COUNTERS} counters</span>
          </div>
          ${counterCount < MAX_RECEPTION_COUNTERS
            ? `<button id="add-reception-counter" class="upgrade-action-btn">Add Counter ($${RECEPTION_TIERS[0].price})</button>`
            : '<span class="max-badge">MAX</span>'}
        </div>
      </div>
    `;

    const assignment = this.element.querySelector<HTMLSelectElement>('#counter-employee')!;
    assignment.disabled = !this.workforce?.receptionists.length;
    assignment.addEventListener('change', () => this.workforce?.assignReceptionist(r.id, assignment.value || undefined));
    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectReception(null);
    });
    this.element.querySelector('#view-vr-wing')?.addEventListener('click', () => {
      this.closeAll();
      this.onViewVRWing?.();
    });
    this.element.querySelector('#add-vr-system')?.addEventListener('click', async () => {
      if (this.isUpgrading) return;
      this.isUpgrading = true;
      this.upgradeError = '';
      this.renderUpgradeState();
      try { await this.onAddVRSystem?.(); }
      catch (error) { this.upgradeError = error instanceof Error ? error.message : 'Could not add the VR system.'; }
      finally {
        this.isUpgrading = false;
        if (this.currentReception === r) this.renderReception();
      }
    });

    this.element.querySelector('#add-reception-counter')?.addEventListener('click', () => {
      if (this.isUpgrading) return;
      this.upgradeError = '';
      try { this.onAddReceptionCounter?.(); }
      catch (error) { this.upgradeError = error instanceof Error ? error.message : 'Could not add the counter.'; }
      this.renderReception();
    });

    if (nextTier) this.bindUpgrade('#upgrade-reception-btn', async (commit) => {
      const oldRep = r.currentTier.reputationBonus;
      await r.upgrade(nextTier, () => commit(nextTier.price));
      this.economySystem.addReputation(nextTier.reputationBonus - oldRep);
      this.celebrateUpgrade(r.group.position, 0x38bdf8);
    });
    this.renderUpgradeState();
  }

  private renderFacility() {
    if (!this.currentFacility) return;
    const f = this.currentFacility;
    const tiers = f.getTiers();
    const nextTier = tiers.find((t) => t.level === f.currentTier.level + 1);

    const typeConfig = {
      vr: { badgeText: 'VR ROOM', badgeBg: '#149c93', themeHex: 0x43e5d1, icon: '', title: 'VR Room',
        metric2Label: 'Session income', metric2Val: `$${f.payment} / session` },
      arcade: {
        badgeText: 'ARCADE',
        badgeBg: '#8b5cf6',
        themeHex: 0x8b5cf6,
        icon: '🕹️',
        title: 'Retro Arcade Cabinet',
        metric2Label: 'Completed game',
        metric2Val: `$${f.currentTier.pricePerUse} / play`
      },
      vending: {
        badgeText: 'VENDING',
        badgeBg: '#10b981',
        themeHex: 0x10b981,
        icon: '🥤',
        title: f.vendingProduct === 'food' ? 'Snack Vending' : 'Drink Vending',
        metric2Label: 'Completed purchase',
        metric2Val: `$${f.payment} / sale · ${f.vendingSpec.serviceSeconds}s`
      },
      sofa: {
        badgeText: 'LOUNGE',
        badgeBg: '#f59e0b',
        themeHex: 0xf59e0b,
        icon: '🛋️',
        title: 'Lounge Seating',
        metric2Label: 'Visitor seating',
        metric2Val: 'Free'
      }
    }[f.type];

    this.element.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-title">
          <span class="inspector-badge" style="background: ${typeConfig.badgeBg};">${typeConfig.badgeText}</span>
          <h3>LEVEL ${f.currentTier.level}/${tiers.length}</h3>
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          ${!f.vrWing ? `<button id="move-item-btn" class="move-item-btn" title="Reposition this facility (M)">
            <span>📦 Move (M)</span>
          </button>` : ''}
          <button id="close-inspector-btn" class="close-btn">✕</button>
        </div>
      </div>

      <div class="inspector-status-card" style="background: rgba(15, 23, 42, 0.7); color: #f8fafc; border: 1px solid var(--border-color);">
        <span class="status-dot" style="background: ${typeConfig.badgeBg};"></span>
        <span class="status-text">${f.currentTier.name} ${typeConfig.icon}</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-item">
          <span class="metric-label">Reputation Bonus</span>
          <span class="metric-val text-teal">+${f.currentTier.reputationBonus} pts ⭐</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">${typeConfig.metric2Label}</span>
          <span class="metric-val text-purple">${typeConfig.metric2Val}</span>
        </div>
      </div>

      <div class="prop-info-card" style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-color); border-radius: 10px; padding: 10px 12px; margin-bottom: 14px;">
        <span class="component-tag" style="color: ${typeConfig.badgeBg}; font-weight: 700;">Features & Perks:</span>
        <p style="font-size: 12px; margin-top: 4px; line-height: 1.4; color: #cbd5e1;">${f.currentTier.perkDescription}</p>
      </div>

      ${f.type === 'sofa' ? '' : this.powerDetails(f.id, facilityDemand(f))}
      ${f.type === 'vr' || f.type === 'arcade' ? this.serverDetails(f.id, serverUnitsFor(f.type, f.currentTier.level),
        nextTier ? serverUnitsFor(f.type, nextTier.level) : undefined, true) : ''}
      ${f.type === 'vending' && f.vendingProduct === 'drink' ? `<div class="inspector-status-card">
        Water · ${drinkWaterPerSale(f.currentTier.level)} L per completed drink
        ${nextTier ? ' → ' + drinkWaterPerSale(nextTier.level) + ' L after upgrade' : ''}
      </div>` : ''}
      ${f.type === 'vending' && f.vendingProduct === 'food' ? `<div class="inspector-status-card">
        <div><strong>Snack supplies</strong><div data-snack-stock></div>
        <small>${f.stockUnitsPerSale} units per sale · ${f.capacity} unit capacity · $${FOOD_SUPPLY_UNIT_PRICE} per unit to restock</small>
        ${nextTier ? `<div><small>After upgrade · ${foodUnitsPerSale(nextTier.level)} units per sale · ${vendingTier(nextTier.level).stock} unit capacity</small></div>` : ''}</div>
      </div>` : ''}
      <h4 class="section-title">${typeConfig.title} Upgrade</h4>

      <div class="upgrade-list">
        <div class="upgrade-row">
          <div class="upgrade-info">
            <span class="component-tag">${nextTier ? `Upgrade to Tier ${nextTier.level}/${tiers.length}` : 'Maximum Tier Reached'}</span>
            <span class="component-name">${nextTier ? nextTier.name : 'Fully Maxed Out ' + typeConfig.icon}</span>
            ${nextTier && f.type !== 'sofa' ? this.powerPreview(facilityDemand(f), facilityDemand(f, nextTier.level)) : ''}
          </div>
          ${
            nextTier
              ? `<button id="upgrade-facility-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextTier.price) ? 'disabled' : ''}>
                  Upgrade ($${nextTier.price})
                </button>`
              : `<span class="max-badge">MAX</span>`
          }
        </div>
      </div>
      ${f.type === 'vr' ? `<h4 class="section-title">VR Equipment</h4><div class="upgrade-list">
        ${VR_EQUIPMENT.map((component, index) => {
          const level = f.vrEquipment[index];
          const price = component.price * level;
          return `<div class="upgrade-row"><div class="upgrade-info">
            <span class="component-tag">${component.name} &middot; Level ${level}/5</span>
            <span class="component-name">${component.benefit} per upgrade</span>
            ${level < 5 ? this.powerPreview(facilityDemand(f), facilityDemand(f, f.currentTier.level, index)) : ''}</div>
            ${level < 5 ? `<button class="upgrade-action-btn" data-vr-upgrade="${index}" data-price="${price}">Upgrade ($${price})</button>
              ${this.workshop?.couponCount('vr') ? `<button class="upgrade-action-btn" data-vr-coupon="${index}">Use VR coupon</button>` : ''}` : '<span class="max-badge">MAX</span>'}</div>`;
        }).join('')}</div>` : ''}
    `;

    this.element.querySelectorAll<HTMLButtonElement>('[data-vr-upgrade]').forEach(button => {
      button.onclick = () => {
        if (f.upgradeVRComponent(Number(button.dataset.vrUpgrade), price => this.economySystem.spend(price))) {
          this.celebrateUpgrade(f.group.position, typeConfig.themeHex);
          this.onUpgradeComplete?.();
          this.inspectFacility(f);
        }
      };
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-vr-coupon]').forEach(button => {
      button.onclick = () => {
        const index = Number(button.dataset.vrCoupon);
        try {
          if (f.upgradeVRComponent(index, () => this.useVRRoomCoupon?.(f.id, index) ?? false)) {
            this.celebrateUpgrade(f.group.position, typeConfig.themeHex);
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

    if (nextTier) this.bindUpgrade('#upgrade-facility-btn', async (commit) => {
      const oldRep = f.currentTier.reputationBonus;
      await f.upgrade(nextTier, () => commit(nextTier.price));
      this.economySystem.addReputation(nextTier.reputationBonus - oldRep);
      this.celebrateUpgrade(f.group.position, typeConfig.themeHex);
    });
    this.renderUpgradeState();
  }

  private renderTierPips(level: number, max: number = 4): string {
    return `<span class="tier-pips" aria-label="Tier ${level} of ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
  }

  private renderStation() {
    if (!this.currentStation) return;
    const s = this.currentStation;

    const nextPC = pcUpgrades.find((u) => u.level === s.currentPC.level + 1);
    const nextChair = chairUpgrades.find((u) => u.level === s.currentChair.level + 1);
    const nextMonitor = monitorUpgrades.find((u) => u.level === s.currentMonitor.level + 1);
    const nextDesk = deskUpgrades.find((u) => u.level === s.currentDesk.level + 1);
    const nextKB = keyboardUpgrades.find((u) => u.level === s.currentKeyboard.level + 1);
    const nextMouse = mouseUpgrades.find((u) => u.level === s.currentMouse.level + 1);
    const nextSpeaker = speakerUpgrades.find((u) => u.level === s.currentSpeaker.level + 1);
    const nextHeadphones = headphoneUpgrades.find((u) => u.level === s.currentHeadphones.level + 1);

    this.element.classList.add('pc-details');
    const tabScroll = this.element.querySelector('.pc-tab-content')?.scrollTop ?? 0;
    this.element.innerHTML = `
      <div class="inspector-header">
        <div class="inspector-title">
          <span class="inspector-badge">STATION</span>
          <h3>#${s.id.slice(-4).toUpperCase()}</h3>
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <button id="move-item-btn" class="move-item-btn" title="Reposition this gaming station (M)">
            <span>📦 Move (M)</span>
          </button>
          <button id="close-inspector-btn" class="close-btn">✕</button>
        </div>
      </div>

      <div class="inspector-status-card ${s.isOccupied ? 'occupied' : 'idle'}">
        <span class="status-dot"></span>
        <span class="status-text">${!s.powerAvailable ? 'Offline: insufficient power' : s.accessIssue ? `Unavailable: ${escapeHtml(s.accessIssue)}` : s.isOccupied ? 'Reserved for customer 🎮' : 'Available for customers'}</span>
      </div>

      <div class="metrics-grid">
        <div class="metric-item">
          <span class="metric-label">Hourly Revenue</span>
          <span class="metric-val text-teal">+$${s.getHourlyRevenue()}/hr</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Satisfaction</span>
          <span class="metric-val text-purple">${s.getSatisfactionScore()} pts</span>
        </div>
      </div>

      ${this.powerDetails(s.id, stationDemand(s))}
      ${this.serverDetails(s.id, serverUnitsFor('pc', s.currentPC.level),
        this.pcTab === 'upgrades' && nextPC ? serverUnitsFor('pc', nextPC.level) : undefined, true)}
      <nav class="pc-tabs" aria-label="PC details">
        ${(['Parts', 'Games', 'Upgrades'] as const).map((label) => `<button type="button" data-pc-tab="${label.toLowerCase()}"
          aria-pressed="${this.pcTab === label.toLowerCase()}">${label}</button>`).join('')}
      </nav>
      <div class="pc-tab-content">
      ${this.pcTab === 'parts' ? this.renderHardware(s.id) : this.pcTab === 'games' ? this.renderGames(s.id) : `
      <h4 class="section-title">Station upgrades</h4>
      <div class="upgrade-list">
        <!-- 1. PC Rig -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">🖥️ PC Rig</span>${this.renderTierPips(s.currentPC.level)}</div>
            <span class="component-name">${s.currentPC.name}</span>
            ${nextPC ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentPC')) : ''}
          </div>
          ${
            nextPC
              ? `<button id="upgrade-pc-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextPC.price) ? 'disabled' : ''}>
                  ⬆ $${nextPC.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 2. Display / Monitor -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">📺 Display</span>${this.renderTierPips(s.currentMonitor.level)}</div>
            <span class="component-name">${s.currentMonitor.name}</span>
            ${nextMonitor ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentMonitor')) : ''}
          </div>
          ${
            nextMonitor
              ? `<button id="upgrade-monitor-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextMonitor.price) ? 'disabled' : ''}>
                  ⬆ $${nextMonitor.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 3. Gaming Chair -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">💺 Chair</span>${this.renderTierPips(s.currentChair.level)}</div>
            <span class="component-name">${s.currentChair.name}</span>
            ${nextChair ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentChair')) : ''}
          </div>
          ${
            nextChair
              ? `<button id="upgrade-chair-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextChair.price) ? 'disabled' : ''}>
                  ⬆ $${nextChair.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 4. Gaming Desk -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">🪵 Desk</span>${this.renderTierPips(s.currentDesk.level)}</div>
            <span class="component-name">${s.currentDesk.name}</span>
            ${nextDesk ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentDesk')) : ''}
          </div>
          ${
            nextDesk
              ? `<button id="upgrade-desk-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextDesk.price) ? 'disabled' : ''}>
                  ⬆ $${nextDesk.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 5. Keyboard -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">⌨️ Keyboard</span>${this.renderTierPips(s.currentKeyboard.level)}</div>
            <span class="component-name">${s.currentKeyboard.name}</span>
            ${nextKB ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentKeyboard')) : ''}
          </div>
          ${
            nextKB
              ? `<button id="upgrade-kb-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextKB.price) ? 'disabled' : ''}>
                  ⬆ $${nextKB.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 6. Mouse -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">🖱️ Mouse</span>${this.renderTierPips(s.currentMouse.level)}</div>
            <span class="component-name">${s.currentMouse.name}</span>
            ${nextMouse ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentMouse')) : ''}
          </div>
          ${
            nextMouse
              ? `<button id="upgrade-mouse-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextMouse.price) ? 'disabled' : ''}>
                  ⬆ $${nextMouse.price}
                </button>`
              : `<span class="max-badge">★ MAX</span>`
          }
        </div>

        <!-- 7. Speakers -->
        <div class="upgrade-row">
          <div class="upgrade-info">
            <div class="upgrade-tag-row"><span class="component-tag">🔊 Sound</span>${this.renderTierPips(s.currentSpeaker.level)}</div>
            <span class="component-name">${s.currentSpeaker.name}</span>
            ${nextSpeaker ? this.powerPreview(stationDemand(s), stationDemand(s, 'currentSpeaker')) : ''}
          </div>
          ${
            nextSpeaker
              ? `<button id="upgrade-speaker-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextSpeaker.price) ? 'disabled' : ''}>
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
            ? `<button id="upgrade-headphones-btn" class="upgrade-action-btn" ${!this.economySystem.canAfford(nextHeadphones.price) ? 'disabled' : ''}>
                Upgrade $${nextHeadphones.price}
              </button>`
            : '<span class="max-badge">MAX</span>'}
        </div>
      </div>
      `}
      </div>
    `;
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
        } catch (error) { this.hardwareError = error instanceof Error ? error.message : 'Unable to update this part.'; }
        this.renderStation();
      });
    });

    // Button event listeners
    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectStation(null);
    });

    this.element.querySelector('#move-item-btn')?.addEventListener('click', () => {
      if (!this.isUpgrading && this.onMoveRequested) {
        this.onMoveRequested({ type: 'station', entity: s });
      }
    });

    if (nextPC) this.bindUpgrade('#upgrade-pc-btn', async (commit) => {
      await s.upgradePC(nextPC, () => commit(nextPC.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextMonitor) this.bindUpgrade('#upgrade-monitor-btn', async (commit) => {
      await s.upgradeMonitor(nextMonitor, () => commit(nextMonitor.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextChair) this.bindUpgrade('#upgrade-chair-btn', async (commit) => {
      await s.upgradeChair(nextChair, () => commit(nextChair.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextDesk) this.bindUpgrade('#upgrade-desk-btn', async (commit) => {
      await s.upgradeDesk(nextDesk, () => commit(nextDesk.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextKB) this.bindUpgrade('#upgrade-kb-btn', async (commit) => {
      await s.upgradeKeyboard(nextKB, () => commit(nextKB.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextMouse) this.bindUpgrade('#upgrade-mouse-btn', async (commit) => {
      await s.upgradeMouse(nextMouse, () => commit(nextMouse.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextSpeaker) this.bindUpgrade('#upgrade-speaker-btn', async (commit) => {
      await s.upgradeSpeaker(nextSpeaker, () => commit(nextSpeaker.price));
      this.celebrateUpgrade(s.group.position);
    });
    if (nextHeadphones) this.bindUpgrade('#upgrade-headphones-btn', async (commit) => {
      await s.upgradeHeadphones(nextHeadphones, () => commit(nextHeadphones.price));
      this.celebrateUpgrade(s.group.position);
    });
    const move = this.element.querySelector<HTMLButtonElement>('#move-item-btn')!;
    move.disabled = !!s.serviceOwner || s.isOccupied || !!s.currentGamerId || s.isUpgrading;
    if (move.disabled) move.title = 'Wait for the customer or upgrade to finish before moving this PC.';
    if (s.accessIssue) {
      const warning = document.createElement('p'); warning.className = 'upgrade-error'; warning.textContent = s.accessIssue;
      this.element.prepend(warning);
    }
    this.renderUpgradeState();
  }

  private renderUpgradeState(): void {
    if (this.upgradeError) {
      const error = document.createElement('p'); error.className = 'upgrade-error'; error.setAttribute('role', 'alert');
      error.textContent = this.upgradeError; this.element.append(error);
    }
    if (this.isUpgrading) this.element.querySelectorAll<HTMLButtonElement>('button:not(#close-inspector-btn)').forEach((button) => { button.disabled = true; });
  }

  private bindUpgrade(selector: string, action: (commit: (price: number) => boolean) => Promise<void>): void {
    this.element.querySelector(selector)?.addEventListener('click', async () => {
      if (this.isUpgrading) return;
      this.isUpgrading = true; this.upgradeError = '';
      this.renderUpgradeState();
      try {
        await action((price) => this.economySystem.spend(price));
        this.onUpgradeComplete?.();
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
      <div class="inspector-header">
        <div class="inspector-title">
          <span class="inspector-badge" style="background: #475569;">${category}</span>
          <h3 style="font-size: 15px;">${name}</h3>
        </div>
        <div style="display: flex; gap: 8px; align-items: center;">
          <button id="move-item-btn" class="move-item-btn" title="Reposition this item (M)">
            <span>📦 Move (M)</span>
          </button>
          <button id="close-inspector-btn" class="close-btn">✕</button>
        </div>
      </div>

      <div class="inspector-status-card" style="background: rgba(15, 23, 42, 0.7); color: #f8fafc; border: 1px solid var(--border-color);">
        <span class="status-dot" style="background: #38bdf8;"></span>
        <span class="status-text">${item?.description || 'Placed in your gaming lounge.'}</span>
      </div>

      <div class="prop-info-card" style="background: rgba(15, 23, 42, 0.6); border: 1px solid var(--border-color); border-radius: 10px; padding: 12px; margin-top: 14px;">
        <p style="font-size: 13px; color: #cbd5e1; line-height: 1.5;">Press <b>M</b> or click <b>📦 Move</b> to pick up this item, rotate with <b>R</b>, and place it in any open floor spot.</p>
      </div>
    `;

    this.element.querySelector('#close-inspector-btn')?.addEventListener('click', () => {
      this.inspectObject(null);
    });

    this.element.querySelector('#move-item-btn')?.addEventListener('click', () => {
      if (!this.isUpgrading && this.onMoveRequested) {
        this.onMoveRequested({ type: 'object', entity: obj });
      }
    });
  }

  private renderHardware(stationId: string): string {
    if (!this.workshop) return '';
    const { parts } = this.workshop.state;
    const build = this.workshop.stationBuild(stationId);
    return `<section class="hardware-slots"><div class="hardware-slots-head"><h4>Rig Loadout</h4><span class="hardware-hint">Build ${build}</span></div>
      ${PART_SLOTS.map((slot) => {
        const installed = parts.find((part) => part.stationId === stationId && getPart(part.partId).slot === slot);
        const free = parts.filter((part) => !part.stationId && getPart(part.partId).slot === slot);
        const installedDef = installed ? getPart(installed.partId) : null;
        return `<div class="hardware-slot ${installed ? 'equipped' : 'empty'}" data-hardware-slot="${slot}">
          <div class="hardware-slot-top">
            ${installedDef ? partArtwork(installedDef) : `<span class="slot-badge chip-${slot}">${slot.toUpperCase()}</span>`}
            <div class="slot-title-col">
              <strong>${SLOT_LABELS[slot]}</strong>
              <p class="slot-installed-name">${installedDef ? `${installedDef.name} · T${installedDef.tier}` : 'Stock · Tier 1'}</p>
            </div>
            <small class="slot-avail-pill ${free.length ? 'has-free' : ''}">${free.length} free</small>
          </div>
          ${installed || free.length ? `<div class="hardware-slot-actions">
            ${free.length ? `<select data-hardware-select="${slot}" aria-label="${SLOT_LABELS[slot]} part">${free.map((part) => `<option value="${escapeHtml(part.id)}">${getPart(part.partId).name}</option>`).join('')}</select>
            <button class="slot-attach-btn" data-hardware-attach="${slot}">${installed ? 'Replace' : 'Equip'}</button>` : ''}
            ${installed ? `<button class="slot-detach-btn" data-hardware-detach="${escapeHtml(installed.id)}">Detach</button>` : ''}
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
    const row = (game: (typeof STORE_GAMES)[number], copyId: string, equipped: boolean, rental: boolean) =>
      `<article class="pc-game-row"><img src="${escapeHtml(game.poster)}" alt="" loading="lazy">
        <div><strong>${escapeHtml(game.name)}</strong><small>${game.tier > build ? `Requires Build ${game.tier}` : equipped ? 'Ready to play' : 'Available copy'}${rental ? ' · Rental' : ''}</small></div>
        ${equipped ? `<button class="slot-detach-btn" data-pc-uninstall="${escapeHtml(copyId)}">Uninstall</button>`
          : `<button class="slot-attach-btn" data-pc-install="${escapeHtml(copyId)}" ${game.tier > build ? 'disabled' : ''}>Install</button>`}</article>`;
    return `<section class="pc-game-list"><header><h4>Installed games</h4><span class="hardware-hint">Build ${build}</span></header>
      ${installed.map((copy) => row(STORE_GAMES.find((game) => game.id === copy.gameId)!, copy.id, true, !!copy.expiresAt)).join('') || '<p>No games installed on this PC.</p>'}
      <h4>Available in Inventory</h4>
      ${STORE_GAMES.map((game) => {
        const copy = free.find((entry) => entry.gameId === game.id);
        return copy ? row(game, copy.id, false, !!copy.expiresAt) : '';
      }).join('') || '<p>No unassigned copies for this PC.</p>'}
      <p class="hardware-error" role="alert">${escapeHtml(this.hardwareError)}</p></section>`;
  }
}
