import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { LOUNGE_STATUS_CONTENT } from './lounge-status/LoungeStatusDialog.ts';
import { EconomySystem } from '../systems/EconomySystem.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { ResourceMeters, type ResourceKey, type ResourceReadings } from './ResourceMeters.ts';

export class TopBar {
  private element: HTMLElement;
  private economy: EconomySystem;
  private cashDisplay!: HTMLElement;
  private timeDisplay!: HTMLElement;
  private repDisplay!: HTMLElement;
  private gamersDisplay!: HTMLElement;
  private readonly statusDialog = document.createElement('dialog');
  private soundBtn!: HTMLButtonElement;

  public onVip?: () => void;
  public onExpand?: () => void;
  public onOpenStats?: () => void;
  public onToggleLounge?: () => void;
  public onOpenUtilities?: (resource?: ResourceKey) => void;
  private readonly resources = new ResourceMeters(key => this.onOpenUtilities?.(key), true);
  private readonly loungeButton = document.createElement('button');
  public onCrowd?: (count: 20 | 50 | 100) => Promise<void>;
  public onDevStatsPreset?: (preset: 'max' | 'starting' | 'zone') => void;

  constructor(parent: HTMLElement, economy: EconomySystem) {
    this.economy = economy;
    this.element = document.createElement('header');
    this.element.className = 'topbar';
    this.render();
    this.loungeButton.type = 'button';
    this.loungeButton.className = 'lounge-hours-button';
    this.loungeButton.hidden = true;
    this.loungeButton.onclick = () => this.onToggleLounge?.();
    const resourceHud = document.createElement('div');
    resourceHud.className = 'resource-hud';
    resourceHud.append(this.resources.element, this.loungeButton);
    this.element.append(resourceHud);
    parent.appendChild(this.element);
    const rail = document.createElement('nav');
    rail.className = 'hud-rail';
    rail.setAttribute('aria-label', 'Game controls');
    rail.innerHTML = `<button type="button" data-hud="district" aria-label="District and camera" title="District and camera" aria-expanded="false"><span class="hud-icon" aria-hidden="true">🗺️</span></button>
      <button type="button" data-hud="status" aria-label="Lounge status" title="Lounge status" aria-expanded="false"><span class="hud-icon" aria-hidden="true">☀️</span></button>
      <button type="button" data-hud="expand" aria-label="Expand room" title="Expand room"><span class="hud-icon" aria-hidden="true">🏗️</span></button>
      <button type="button" data-hud="gamelab" aria-label="Game Lab" title="Game Lab"><span class="hud-icon" aria-hidden="true">🎮</span></button>
      <button type="button" data-hud="store" aria-label="Store" title="Store"><img class="hud-icon" src="/assets/icons/game-icons/store.svg" alt="" width="26" height="26"></button>
      <button type="button" data-hud="inventory" aria-label="Inventory" title="Inventory"><span class="hud-icon" aria-hidden="true">📦</span></button>
      <button type="button" data-hud="management" aria-label="Management" title="Management"><span class="hud-icon" aria-hidden="true">📊</span></button>
      <button type="button" data-hud="utilities" aria-label="Infrastructure" title="Infrastructure"><img class="hud-icon" src="/assets/icons/game-icons/wrench.svg" width="26" height="26" alt=""></button>
      <button type="button" data-hud="vip" aria-label="VIP invitations" title="VIP invitations"><span class="hud-icon" aria-hidden="true">👑</span></button>
      <button type="button" data-hud="sound" aria-label="Toggle sound" title="Toggle sound"><span class="hud-icon" aria-hidden="true">🔊</span></button>`;
    parent.appendChild(rail);
    this.statusDialog.className = 'stats-modal-card utility-panel lounge-status-dialog';
    this.statusDialog.setAttribute('aria-labelledby', 'lounge-status-title');
    this.statusDialog.innerHTML = LOUNGE_STATUS_CONTENT;
    parent.append(this.statusDialog);
    this.statusDialog.querySelector('button')!.onclick = () => this.statusDialog.close();
    dismissOnBackdrop(this.statusDialog, () => this.statusDialog.close(), event => isOutsideDialog(event, this.statusDialog));
    this.statusDialog.addEventListener('close', () => rail.querySelector('[data-hud="status"]')?.setAttribute('aria-expanded', 'false'));
    rail.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-hud]');
      if (!button) return;
      const action = button.dataset.hud;
      if (action === 'vip') this.onVip?.();
      if (action === 'expand') this.onExpand?.();
      if (action === 'utilities') this.onOpenUtilities?.();
      if (action === 'district') {
        const district = parent.querySelector<HTMLDialogElement>('#district-controls');
        if (district && !district.open) {
          district.showModal();
          button.setAttribute('aria-expanded', 'true');
        }
      }
      if (action === 'status' && !this.statusDialog.open) {
        this.statusDialog.showModal();
        button.setAttribute('aria-expanded', 'true');
      }
      const selectors: Record<string, string> = {
        gamelab: '[data-open="gamelab"]', store: '[data-open="store"]', inventory: '[data-open="inventory"]',
        management: '#btn-stats-modal', sound: '#btn-sound-toggle'
      };
      if (action && selectors[action]) parent.querySelector<HTMLButtonElement>(selectors[action])?.click();
    });
    this.economy.subscribe(() => this.updateValues());
    this.mountFloatingModeMenu(parent);
  }

  private mountFloatingModeMenu(parent: HTMLElement): void {
    const STORAGE_KEY = 'gaming_zone_tycoon_mode_pos_v1';
    const root = document.createElement('div');
    root.className = 'floating-mode-menu';
    root.innerHTML = `
      <button type="button" class="floating-mode-trigger" aria-expanded="false" aria-haspopup="menu" title="Drag to move · Click for Mode presets">
        <span aria-hidden="true">⚡</span><span>Mode</span>
      </button>
      <div class="floating-mode-popover" role="menu" aria-label="Mode presets" hidden>
        <button type="button" role="menuitem" data-dev-preset="max">Max Stats</button>
        <button type="button" role="menuitem" data-dev-preset="zone" title="Fully expand, equip, upgrade, save and reload this lounge">Max Zone</button>
        <button type="button" role="menuitem" data-dev-preset="starting">Starting Stats</button>
        <div class="mode-crowd">Send customers
          <div>${[20, 50, 100].map(n => `<button type="button" role="menuitem" data-crowd="${n}">+${n}</button>`).join('')}</div>
        </div>
        <output class="dev-preset-error" role="status" hidden></output>
      </div>
    `;
    parent.appendChild(root);

    const trigger = root.querySelector<HTMLButtonElement>('.floating-mode-trigger')!;
    const popover = root.querySelector<HTMLElement>('.floating-mode-popover')!;
    const status = root.querySelector<HTMLOutputElement>('.dev-preset-error')!;

    const clampPosition = (x: number, y: number) => {
      const margin = 8;
      const maxX = Math.max(margin, window.innerWidth - root.offsetWidth - margin);
      const maxY = Math.max(margin, window.innerHeight - root.offsetHeight - margin);
      return {
        x: Math.min(maxX, Math.max(margin, x)),
        y: Math.min(maxY, Math.max(margin, y)),
      };
    };

    const applyPosition = (x: number, y: number) => {
      const pos = clampPosition(x, y);
      root.style.left = `${pos.x}px`;
      root.style.top = `${pos.y}px`;
      return pos;
    };

    const updatePopoverPlacement = () => {
      const rect = root.getBoundingClientRect();
      popover.dataset.vertical = rect.top > window.innerHeight / 2 ? 'up' : 'down';
      popover.dataset.horizontal = rect.left > window.innerWidth / 2 ? 'left' : 'right';
    };

    let saved: { x: number; y: number } | undefined;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { x?: unknown; y?: unknown };
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          saved = { x: parsed.x, y: parsed.y };
        }
      }
    } catch { /* ignore storage errors */ }

    const defaultPos = () => ({
      x: 74,
      y: Math.max(150, window.innerHeight - 68),
    });

    const initial = saved ?? defaultPos();
    applyPosition(initial.x, initial.y);

    let dragState: { pointerId: number; startX: number; startY: number; originX: number; originY: number; moved: boolean } | undefined;
    let suppressNextClick = false;

    trigger.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const rect = root.getBoundingClientRect();
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: rect.left,
        originY: rect.top,
        moved: false,
      };
      trigger.setPointerCapture(event.pointerId);
    });

    trigger.addEventListener('pointermove', (event) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) > 6) {
        dragState.moved = true;
        root.classList.add('is-dragging');
      }
      if (dragState.moved) {
        applyPosition(dragState.originX + dx, dragState.originY + dy);
        if (!popover.hidden) updatePopoverPlacement();
      }
    });

    const finishDrag = (event: PointerEvent) => {
      if (!dragState || dragState.pointerId !== event.pointerId) return;
      const wasMoved = dragState.moved;
      dragState = undefined;
      root.classList.remove('is-dragging');
      if (trigger.hasPointerCapture(event.pointerId)) {
        trigger.releasePointerCapture(event.pointerId);
      }
      if (wasMoved) {
        suppressNextClick = true;
        const rect = root.getBoundingClientRect();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ x: rect.left, y: rect.top })); } catch { /* ignore */ }
      }
    };

    trigger.addEventListener('pointerup', finishDrag);
    trigger.addEventListener('pointercancel', finishDrag);

    trigger.addEventListener('click', () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      const nextOpen = popover.hidden;
      if (nextOpen) updatePopoverPlacement();
      popover.hidden = !nextOpen;
      trigger.setAttribute('aria-expanded', String(nextOpen));
    });

    const crowdButtons = popover.querySelectorAll<HTMLButtonElement>('[data-crowd]');
    crowdButtons.forEach(button => {
      button.onclick = async () => {
        const count = Number(button.dataset.crowd);
        if (!this.onCrowd || (count !== 20 && count !== 50 && count !== 100)) return;
        crowdButtons.forEach(b => b.disabled = true);
        status.hidden = false;
        status.textContent = 'Preparing guests…';
        try {
          await this.onCrowd(count);
          status.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
          popover.hidden = true;
        } catch (error) {
          status.textContent = error instanceof Error ? error.message : 'Arrival failed.';
        } finally {
          crowdButtons.forEach(b => b.disabled = false);
        }
      };
    });
    popover.querySelectorAll<HTMLButtonElement>('[data-dev-preset]').forEach(button => {
      button.addEventListener('click', () => {
        status.hidden = true;
        try {
          const preset = button.dataset.devPreset;
          if (preset === 'max' || preset === 'zone' || preset === 'starting') this.onDevStatsPreset?.(preset);
          popover.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
        } catch (error) {
          status.textContent = error instanceof Error ? error.message : 'Could not apply stats.';
          status.hidden = false;
        }
      });
    });

    document.addEventListener('pointerdown', (event) => {
      if (popover.hidden) return;
      if (!root.contains(event.target as Node)) {
        popover.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
      }
    });

    window.addEventListener('resize', () => {
      const rect = root.getBoundingClientRect();
      applyPosition(rect.left, rect.top);
      if (!popover.hidden) updatePopoverPlacement();
    });
  }

  public updateLoungeHours(open: boolean, night: boolean, visible: boolean): void {
    const label = open ? 'Close lounge' : night ? 'Closed for the night' : 'Open the lounge to start the day';
    if (this.loungeButton.textContent !== label) this.loungeButton.textContent = label;
    this.loungeButton.hidden = !visible;
    this.loungeButton.disabled = night;
    this.loungeButton.classList.toggle('lounge-hours-prompt', !open && !night);
  }

  public updateResources(readings: ResourceReadings): void {
    this.resources.update(readings);
  }

  private render() {
    this.element.innerHTML = `
      <div class="brand" hidden>
        <span class="brand-badge">ZONE</span>
        <span class="brand-title">Gaming Zone Tycoon</span>
      </div>
      <div class="stats-group">
        <div class="stat-pill cash-pill">
          <span class="stat-icon">💵</span>
          <span id="cash-value" class="stat-val">$${this.economy.cash.toLocaleString()}</span>
        </div>
        <div class="stat-pill">
          <span class="stat-icon">⭐</span>
          <span id="rep-value" class="stat-val">${this.economy.reputation.toFixed(1)}%</span>
        </div>
        <div class="stat-pill visitors-stat">
          <span class="stat-icon">🎮</span>
          <span id="gamers-value" class="stat-val">0 Gamers</span>
        </div>
        <div class="stat-pill level-pill" title="Experience toward your next level"><span id="level-value" class="stat-val"></span><span class="xp-track"><span id="xp-fill"></span></span></div>
        <div class="stat-pill time-pill">
          <span class="stat-icon">🕒</span>
          <span id="time-value" class="stat-val">${this.economy.getFormattedTime()}</span>
        </div>
      </div>
      <div class="topbar-actions">
        <button id="btn-stats-modal" class="topbar-btn" title="Business Financials & Management">
          <span>📊 Management</span>
        </button>
        <button id="btn-sound-toggle" class="topbar-btn icon-btn" title="Toggle Sound">
          <span id="sound-icon">🔊</span>
        </button>
      </div>
    `;

    this.cashDisplay = this.element.querySelector('#cash-value')!;
    this.repDisplay = this.element.querySelector('#rep-value')!;
    this.gamersDisplay = this.element.querySelector('#gamers-value')!;
    this.timeDisplay = this.element.querySelector('#time-value')!;
    this.soundBtn = this.element.querySelector('#btn-sound-toggle')!;

    const statsBtn = this.element.querySelector('#btn-stats-modal');
    statsBtn?.addEventListener('click', () => {
      if (this.onOpenStats) this.onOpenStats();
    });

    this.soundBtn.addEventListener('click', () => {
      const isMuted = SoundManager.getInstance().toggleMute();
      const railIcon = document.querySelector<HTMLElement>('[data-hud="sound"] .hud-icon');
      if (railIcon) railIcon.textContent = isMuted ? '\u{1F507}' : '\u{1F50A}';
      const icon = this.element.querySelector('#sound-icon');
      if (icon) {
        icon.textContent = isMuted ? '🔇' : '🔊';
      }
    });
  }

  public updateValues(gamersCount: number = 0) {
    const hour = this.economy.timeMinutes / 60;
    const period = hour < 6 || hour >= 21 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    const scene = this.statusDialog.querySelector<HTMLElement>('.time-scene');
    if (scene) scene.dataset.period = period;
    const periodName = period[0].toUpperCase() + period.slice(1);
    const statusButton = document.querySelector<HTMLButtonElement>('[data-hud="status"]');
    if (statusButton) {
      statusButton.dataset.period = period;
      statusButton.setAttribute('aria-label', periodName + ' - lounge status');
      statusButton.title = periodName + ' - lounge status';
      const icon = statusButton.querySelector<HTMLElement>('.hud-icon');
      if (icon && icon.dataset.period !== period) {
        icon.dataset.period = period;
        if (icon) icon.textContent = period === 'night' ? '\u263e' : period === 'evening' ? '\u25d2' : '\u2600';
      }
    }
    const periodLabel = this.statusDialog.querySelector<HTMLElement>('.hud-period');
    if (periodLabel) periodLabel.textContent = periodName;
    this.statusDialog.querySelector<HTMLElement>('.hud-details-clock')?.replaceChildren(document.createTextNode(this.economy.getFormattedTime()));
    this.statusDialog.querySelector<HTMLElement>('.hud-details-guests')?.replaceChildren(document.createTextNode(gamersCount + ' guests'));
    const fixedLevel = this.economy.fixedLevel !== undefined;
    this.element.querySelector('#level-value')!.textContent = fixedLevel ? `Lv ${this.economy.level} · Dev`
      : `Lv ${this.economy.level} - ${this.economy.business.xp}/${this.economy.nextLevelXp} XP`;
    this.element.querySelector<HTMLElement>('.xp-track')!.hidden = fixedLevel;
    const previousLevelXp = (this.economy.level - 1) ** 2 * 100;
    this.element.querySelector<HTMLElement>('#xp-fill')!.style.width = ((this.economy.business.xp - previousLevelXp) / (this.economy.nextLevelXp - previousLevelXp) * 100) + '%';
    const cash = this.economy.cash;
    this.cashDisplay.textContent = (cash < 0 ? '-$' : '$') + Math.abs(Math.floor(cash)).toLocaleString();
    const pending = Object.values(this.economy.piles).reduce((sum, value) => sum + value, 0);
    this.cashDisplay.title = (cash < 0 ? 'Business debt' : 'Carried cash') + ' · Uncollected $' + pending.toLocaleString();
    this.repDisplay.textContent = `${this.economy.reputation.toFixed(1)}%`;
    this.gamersDisplay.textContent = `${gamersCount} Gamers`;
    this.timeDisplay.textContent = this.economy.getFormattedTime();
  }
}
