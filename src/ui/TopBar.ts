import { arcadeIcon, coachPortrait } from './ArcadeArt.ts';
import '../styles/ResourceAlerts.css';
import { lightPeriod } from '../data/world-layout.ts';
import type { FrameMonitor } from './FrameMonitor.ts';
import { characterStyle, type CharacterStyle } from '../characters/CharacterStyle.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { LOUNGE_STATUS_CONTENT } from './lounge-status/LoungeStatusDialog.ts';
import { sideChanges, touchControls } from '../services/TouchControls.ts';
import { EconomySystem } from '../systems/EconomySystem.ts';
import { avatarUrl } from '../data/TycoonJourney.ts';
import { meterState, VISIBLE_RESOURCES, RESOURCE_METERS, ResourceMeters, type ResourceKey, type ResourceReadings } from './ResourceMeters.ts';

export class TopBar {
  private element: HTMLElement;
  private economy: EconomySystem;
  private cashDisplay!: HTMLElement;
  private timeDisplay!: HTMLElement;
  private repDisplay!: HTMLElement;
  private gamersDisplay!: HTMLElement;
  private readonly statusDialog = document.createElement('dialog');
  public onProfile?: () => void;
  public onSettings?: () => void;
  public onHome?: () => void;

  setAvatar(id?: string): void {
    const image = this.element.querySelector<HTMLImageElement>('.level-pill img');
    if (image && image.getAttribute('src') !== avatarUrl(id)) image.src = avatarUrl(id);
  }

  public onTogglePurchases?: () => boolean;
  public onQuickTip?: (id: 'cash' | 'popularity' | 'level') => void;
  public onRestartTraining?: () => void;
  public onTraining?: () => void;
  public onVip?: () => void;
  public onExpand?: () => void;
  public onOpenStats?: () => void;
  public onToggleLounge?: () => void;
  public onOpenUtilities?: (resource?: ResourceKey) => void;
  private readonly resources = new ResourceMeters(key => {
    this.setAlerts(false);
    this.onOpenUtilities?.(key);
  }, true);
  private readonly alertSummary = document.createElement('span');

  private setAlerts(open: boolean): void {
    this.resources.element.hidden = !open;
    this.systemsPill.setAttribute('aria-expanded', String(open));
    if (open) this.resources.element.scrollTop = 0;
  }
  private readonly systemsPill = document.createElement('button');
  private readonly loungeButton = document.createElement('button');
  public onCharacterStyle?: (style: CharacterStyle) => void;
  public onCrowd?: (count: 20 | 50 | 100) => Promise<void>;
  public onDevStatsPreset?: (preset: 'max' | 'starting' | 'zone') => void;

  constructor(parent: HTMLElement, economy: EconomySystem) {
    this.economy = economy;
    this.element = document.createElement('header');
    this.element.className = 'topbar gzt-hud';
    this.render();
    this.loungeButton.type = 'button';
    this.loungeButton.className = 'lounge-hours-button';
    this.loungeButton.hidden = true;
    this.loungeButton.onclick = () => this.onToggleLounge?.();
    const alerts = this.resources.element;
    alerts.id = 'resource-alerts';
    alerts.setAttribute('role', 'region');
    const heading = document.createElement('div');
    heading.className = 'resource-alerts-heading';
    heading.innerHTML = `<strong>${arcadeIcon('bell')}System Alerts</strong>
      <button type="button" class="game-close-btn" aria-label="Close system alerts">✕</button>`;
    this.alertSummary.className = 'resource-alerts-summary';
    const closeAlerts = () => {
      this.setAlerts(false);
      this.systemsPill.focus({ preventScroll: true });
    };
    const closeButton = heading.querySelector('button')!;
    closeButton.before(this.alertSummary);
    closeButton.onclick = closeAlerts;
    alerts.prepend(heading);
    this.setAlerts(false);
    this.systemsPill.type = 'button';
    this.systemsPill.className = 'systems-pill';
    this.systemsPill.dataset.state = 'good';
    this.systemsPill.setAttribute('aria-controls', alerts.id);
    this.systemsPill.innerHTML = arcadeIcon('bell') + '<span class="systems-text">All Systems OK</span><b hidden></b>';
    this.systemsPill.onclick = () => this.setAlerts(alerts.hidden);
    const resourceHud = document.createElement('div');
    resourceHud.className = 'resource-hud';
    const resourceControls = document.createElement('div');
    resourceControls.className = 'resource-hud-bar';
    resourceControls.append(this.loungeButton);
    const menu = document.createElement('button');
    menu.type = 'button';
    menu.className = 'gzt-menu';
    menu.setAttribute('aria-label', 'Game menu');
    menu.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-controls', 'gzt-actions');
    menu.innerHTML = arcadeIcon('menu');
    this.element.append(this.systemsPill, menu);
    resourceHud.append(resourceControls, this.resources.element);
    this.element.append(resourceHud);
    parent.appendChild(this.element);
    document.addEventListener('pointerdown', (event) => {
      if (!this.resources.element.hidden && !resourceHud.contains(event.target as Node) && !this.systemsPill.contains(event.target as Node)) {
        this.setAlerts(false);
      }
    });
    const actions = document.createElement('nav');
    actions.id = 'gzt-actions';
    actions.className = 'gzt-actions';
    actions.hidden = true;
    actions.setAttribute('aria-label', 'Game controls');
    actions.innerHTML = `
      <button type="button" data-hud="management" aria-label="Management"><span class="hud-icon" aria-hidden="true">📊</span>Manage</button>
      <button type="button" data-hud="utilities" aria-label="Infrastructure"><img class="hud-icon" src="/assets/icons/game-icons/wrench.svg" alt="">Utilities</button>
      <button type="button" data-hud="gamelab">${arcadeIcon('games')}Game Lab</button>
      <button type="button" data-hud="store">${arcadeIcon('cart')}Store</button>
      <button type="button" data-hud="pass">${arcadeIcon('premium')}Game Lab Pass</button>
      <button type="button" data-hud="status" aria-label="Lounge status" aria-expanded="false"><span class="hud-icon" aria-hidden="true">☀️</span>Status</button>
      <button type="button" data-hud="inventory"><span class="hud-icon" aria-hidden="true">📦</span>Inventory</button>
      <button type="button" data-hud="vip" aria-label="VIP invitations">${arcadeIcon('premium')}VIP</button>
      <button type="button" data-hud="training">${coachPortrait}Training Center</button>
      <button type="button" data-hud="purchases" aria-pressed="false">${arcadeIcon('upgrades')}<span>Show optional purchases</span></button>
      <button type="button" data-hud="settings"><img class="hud-icon" src="/assets/startup/icons/settings.svg" alt="">Settings</button>
      <button type="button" data-hud="home" title="Save and return to the main menu">${arcadeIcon('home')}Home</button>`;
    this.element.append(actions);
    const setMenu = (open: boolean) => {
      actions.hidden = !open;
      menu.setAttribute('aria-expanded', String(open));
      if (open) {
        this.setAlerts(false);
        actions.scrollTop = 0;
      }
    };
    menu.onclick = () => setMenu(actions.hidden);
    document.addEventListener('pointerdown', event => {
      const target = event.target as Node;
      if (!actions.hidden && !actions.contains(target) && !menu.contains(target)) setMenu(false);
    });
    document.addEventListener('keydown', event => {
      if (!alerts.hidden && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeAlerts();
        return;
      }
      if (actions.hidden || event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(false);
      menu.focus({ preventScroll: true });
    }, true);
    document.addEventListener('focusin', event => {
      if (!actions.hidden && event.target !== menu && !actions.contains(event.target as Node)) setMenu(false);
    });
    this.statusDialog.className = 'stats-modal-card utility-panel lounge-status-dialog upgrade-model status-details-model';
    this.statusDialog.setAttribute('aria-labelledby', 'lounge-status-title');
    this.statusDialog.innerHTML = LOUNGE_STATUS_CONTENT;
    parent.append(this.statusDialog);
    this.statusDialog.querySelector('button')!.onclick = () => this.statusDialog.close();
    dismissOnBackdrop(this.statusDialog, () => this.statusDialog.close(), event => isOutsideDialog(event, this.statusDialog));
    this.statusDialog.addEventListener('close', () => actions.querySelector('[data-hud="status"]')?.setAttribute('aria-expanded', 'false'));
    actions.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-hud]');
      if (!button) return;
      setMenu(false);
      menu.focus({ preventScroll: true });
      const action = button.dataset.hud;
      if (action === 'purchases') {
        const shown = this.onTogglePurchases?.() ?? false;
        button.setAttribute('aria-pressed', String(shown));
        button.querySelector('span')!.textContent = shown ? 'Hide optional purchases' : 'Show optional purchases';
      }
      if (action === 'training') this.onTraining?.();
      if (action === 'vip') this.onVip?.();
      if (action === 'expand') this.onExpand?.();
      if (action === 'utilities') this.onOpenUtilities?.();
      if (action === 'status' && !this.statusDialog.open) {
        this.statusDialog.showModal();
        button.setAttribute('aria-expanded', 'true');
      }
      if (action === 'settings') this.onSettings?.();
      if (action === 'home') this.onHome?.();
      const selectors: Record<string, string> = {
        gamelab: '[data-open="gamelab"]', store: '[data-open="store"]', inventory: '[data-open="inventory"]',
        pass: '[data-open="pass"]',
        management: '#btn-stats-modal'
      };
      if (action && selectors[action]) parent.querySelector<HTMLButtonElement>(selectors[action])?.click();
    });
    this.economy.subscribe(() => this.updateValues());
    this.mountFloatingModeMenu(parent);
  }

  private readonly fpsButton = document.createElement('button');
  private readonly rearButton = document.createElement('button');

  bindRearSection(setHidden: (hidden: boolean) => void): void {
    const key = 'lounge-hide-rear';
    let hidden = false;
    try { hidden = localStorage.getItem(key) === 'on'; } catch { /* In memory only. */ }
    const apply = () => {
      this.rearButton.textContent = hidden ? 'Show rear half' : 'Hide rear half';
      this.rearButton.setAttribute('aria-checked', String(hidden));
      setHidden(hidden);
    };
    this.rearButton.onclick = () => {
      hidden = !hidden;
      try { localStorage.setItem(key, hidden ? 'on' : 'off'); } catch { /* In memory only. */ }
      apply();
    };
    apply();
  }

  showBadges = SHOW_PROGRESS_BARS;
  onToggleFirstPerson?: () => boolean;
  private readonly preview = document.createElement('button');

  enterFirstPerson() {
    if (this.preview.getAttribute('aria-checked') !== 'true') this.toggleFirstPerson();
  }

  private toggleFirstPerson() {
    const preview = this.preview;
    const enabled = !!this.onToggleFirstPerson?.();
    preview.setAttribute('aria-checked', String(enabled));
    this.element.querySelectorAll<HTMLElement>('[data-quick]').forEach(pill => {
      if (enabled || pill.dataset.quick === 'level') {
        pill.setAttribute('role', 'button');
        pill.tabIndex = 0;
      } else {
        pill.removeAttribute('role');
        pill.removeAttribute('tabindex');
      }
    });
    preview.textContent = enabled ? 'First person: On' : 'First person: Off';
  }
  onTimePreset?: (minutes: number) => void;
  onPerformanceDebug?: () => void;

  bindFrameMonitor(monitor: FrameMonitor): void {
    const refresh = () => {
      this.fpsButton.textContent = monitor.enabled ? 'FPS counter: On' : 'FPS counter: Off';
      this.fpsButton.setAttribute('aria-checked', String(monitor.enabled));
    };
    this.fpsButton.onclick = () => { monitor.enable(!monitor.enabled); refresh(); };
    refresh();
  }

  private mountFloatingModeMenu(parent: HTMLElement): void {
    const positionKey = () => 'gaming_zone_tycoon_mode_pos_v1' + (touchControls.side === 'left' ? '_left' : '');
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
        <button type="button" role="menuitem" data-restart-training title="Replay the training lessons and keep your lounge">Restart Training</button>
        <button type="button" role="menuitemcheckbox" data-character-style aria-checked="${characterStyle === 'square'}">Characters: ${characterStyle === 'square' ? 'Square' : 'Original'}</button>
        <div class="mode-time" role="group" aria-label="Time of day">
          <button type="button" role="menuitem" data-hour="9">Day</button>
          <button type="button" role="menuitem" data-hour="14">Afternoon</button>
          <button type="button" role="menuitem" data-hour="19">Evening</button>
          <button type="button" role="menuitem" data-hour="23">Night</button>
        </div>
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
      const above = rect.top, below = window.innerHeight - rect.bottom;
      popover.dataset.vertical = above > below ? 'up' : 'down';
      popover.style.maxHeight = Math.max(60, Math.max(above, below) - 32) + 'px';
      popover.dataset.horizontal = rect.left > window.innerWidth / 2 ? 'left' : 'right';
    };

    const positionMode = () => {
      try {
        const saved = JSON.parse(localStorage.getItem(positionKey()) ?? 'null');
        if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return applyPosition(saved.x, saved.y);
      } catch { /* Fall back to the side opposite the stick. */ }
      const compact = window.innerWidth <= 750;
      return applyPosition(touchControls.side === 'left' ? window.innerWidth - root.offsetWidth - 12 : compact ? 10 : 16,
        Math.max(120, window.innerHeight - (compact ? 122 : 64)));
    };
    positionMode();
    sideChanges.addEventListener('change', positionMode);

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
        try { localStorage.setItem(positionKey(), JSON.stringify({ x: rect.left, y: rect.top })); } catch { /* ignore */ }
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

    popover.querySelector<HTMLButtonElement>('[data-restart-training]')!.onclick = () => {
      popover.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      this.onRestartTraining?.();
    };

    const styleButton = popover.querySelector<HTMLButtonElement>('[data-character-style]')!;
    this.fpsButton.type = 'button';
    this.fpsButton.setAttribute('role', 'menuitemcheckbox');
    styleButton.after(this.fpsButton);
    const debug = document.createElement('button');
    debug.type = 'button';
    debug.setAttribute('role', 'menuitem');
    debug.textContent = 'Performance debug';
    debug.onclick = () => {
      popover.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      this.onPerformanceDebug?.();
    };
    this.rearButton.type = 'button';
    this.rearButton.setAttribute('role', 'menuitemcheckbox');
    const preview = this.preview;
    preview.type = 'button';
    preview.setAttribute('role', 'menuitemcheckbox');
    preview.setAttribute('aria-checked', 'false');
    preview.textContent = 'First person: Off';
    preview.onclick = () => {
      this.toggleFirstPerson();
      popover.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    };
    this.fpsButton.after(preview, this.rearButton, debug);
    if (SHOW_PROGRESS_BARS) {
      const badges = document.createElement('button');
      badges.type = 'button';
      badges.setAttribute('role', 'menuitemcheckbox');
      try { this.showBadges = localStorage.getItem('lounge.badges') !== 'off'; } catch { /* Device storage unavailable. */ }
      const display = () => {
        badges.textContent = 'Activity badges · ' + (this.showBadges ? 'On' : 'Off');
        badges.setAttribute('aria-checked', String(this.showBadges));
      };
      badges.onclick = () => {
        this.showBadges = !this.showBadges;
        try { localStorage.setItem('lounge.badges', this.showBadges ? 'on' : 'off'); } catch { /* Session only. */ }
        display();
      };
      display();
      debug.before(badges);
    }
    styleButton.onclick = () => {
      const next = characterStyle === 'square' ? 'original' : 'square';
      this.onCharacterStyle?.(next);
      styleButton.setAttribute('aria-checked', String(characterStyle === 'square'));
      styleButton.textContent = characterStyle === 'square' ? 'Characters: Square' : 'Characters: Original';
    };

    for (const button of popover.querySelectorAll<HTMLButtonElement>('[data-hour]')) {
      button.onclick = () => {
        this.onTimePreset?.(Number(button.dataset.hour) * 60);
        popover.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
      };
    }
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
      if (!dragState) positionMode();
      if (!popover.hidden) updatePopoverPlacement();
    });
  }

  public updateLoungeHours(open: boolean, night: boolean, visible: boolean): void {
    const label = open ? 'Close lounge' : night ? 'Open the lounge' : 'Open the lounge to start the day';
    if (this.loungeButton.textContent !== label) this.loungeButton.textContent = label;
    if (this.loungeButton.hidden === visible) this.loungeButton.hidden = !visible;
    if (this.loungeButton.disabled) this.loungeButton.disabled = false;
    this.loungeButton.classList.toggle('lounge-hours-prompt', !open);
  }

  public updateResources(readings: ResourceReadings): void {
    this.resources.update(readings);
    const shortages: string[] = [];
    const warnings: string[] = [];
    for (const key of VISIBLE_RESOURCES) {
      const state = meterState(readings[key]);
      if (state === 'shortage') shortages.push(RESOURCE_METERS[key].name);
      else if (state === 'warning') warnings.push(RESOURCE_METERS[key].name);
    }
    const status = shortages.length ? 'shortage' : warnings.length ? 'warning' : 'good';
    const text = shortages.length
      ? `${shortages.length} Alert${shortages.length > 1 ? 's' : ''} · ${shortages.slice(0, 2).join(' · ')}`
      : warnings.length
        ? `${warnings.length} Warning${warnings.length > 1 ? 's' : ''} · ${warnings.slice(0, 2).join(' · ')}`
        : 'All Systems OK';
    this.systemsPill.dataset.state = status;
    const badge = this.systemsPill.querySelector('b')!;
    const count = shortages.length + warnings.length;
    const summary = count ? [shortages.length && `${shortages.length} critical`,
      warnings.length && `${warnings.length} warning${warnings.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ') : text;
    if (this.alertSummary.textContent !== summary) this.alertSummary.textContent = summary;
    this.alertSummary.dataset.state = status;
    badge.hidden = !count;
    if (badge.textContent !== String(count)) badge.textContent = String(count);
    this.systemsPill.title = text;
    this.systemsPill.setAttribute('aria-label', 'Utilities · ' + text);
    const textEl = this.systemsPill.querySelector<HTMLElement>('.systems-text');
    if (textEl && textEl.textContent !== text) textEl.textContent = text;
  }

  private render() {
    this.element.innerHTML = `
      <div class="brand" hidden>
        <span class="brand-badge">ZONE</span>
        <span class="brand-title">Gaming Zone Tycoon</span>
      </div>
      <div class="stats-group">
        <div class="stat-pill cash-pill">
          ${arcadeIcon('cash')}
          <span id="cash-value" class="stat-val">$${this.economy.cash.toLocaleString()}</span>
        </div>
        <div class="stat-pill">
          ${arcadeIcon('star')}
          <span id="rep-value" class="stat-val">${this.economy.reputation.toFixed(1)}%</span>
        </div>
        <div class="stat-pill visitors-stat">
          <span class="stat-icon">🎮</span>
          <span id="gamers-value" class="stat-val">0 Gamers</span>
        </div>
        <div class="stat-pill level-pill" title="Profile and Tycoon Journey">${coachPortrait}<span class="gzt-level"><span id="level-value" class="stat-val"></span><span class="gzt-xp"><span id="xp-fill"></span></span></span></div>
        <div class="stat-pill time-pill">
          <span class="stat-icon">🕒</span>
          <span id="time-value" class="stat-val">${this.economy.getFormattedTime()}</span>
        </div>
      </div>
      <div class="topbar-actions">
        <button id="btn-stats-modal" class="topbar-btn" title="Business Financials & Management">
          <span>📊 Management</span>
        </button>
      </div>
    `;

    this.cashDisplay = this.element.querySelector('#cash-value')!;
    this.repDisplay = this.element.querySelector('#rep-value')!;
    for (const [id, selector] of [['cash', '#cash-value'], ['popularity', '#rep-value'], ['level', '#level-value']] as const) {
      const pill = this.element.querySelector(selector)!.closest<HTMLElement>('.stat-pill')!;
      pill.tabIndex = 0;
      pill.setAttribute('role', 'button');
      pill.dataset.quick = id;
      pill.onclick = () => id === 'level' ? this.onProfile?.() : this.onQuickTip?.(id);
      pill.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        if (!event.repeat) pill.click();
      };
    }
    this.gamersDisplay = this.element.querySelector('#gamers-value')!;
    this.timeDisplay = this.element.querySelector('#time-value')!;

    const statsBtn = this.element.querySelector('#btn-stats-modal');
    statsBtn?.addEventListener('click', () => {
      if (this.onOpenStats) this.onOpenStats();
    });

  }

  public updateValues(gamersCount: number = 0) {
    const lighting = lightPeriod(this.economy.timeMinutes);
    const period = lighting === 'day' ? (this.economy.timeMinutes < 720 ? 'morning' : 'afternoon') : lighting;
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
    const compact = typeof window !== 'undefined' && window.innerWidth <= 750;
    const fixedLevel = this.economy.fixedLevel !== undefined;
    const xp = this.economy.business.xp;
    const target = this.economy.nextLevelXp;
    const previous = (this.economy.level - 1) ** 2 * 100;
    this.element.querySelector('#level-value')!.textContent =
      `Lv. ${this.economy.level}   ${fixedLevel ? 'Dev' : xp + '/' + target + ' XP'}`;
    this.element.querySelector<HTMLElement>('.gzt-xp')!.hidden = fixedLevel;
    this.element.querySelector<HTMLElement>('#xp-fill')!.style.width =
      Math.min(100, Math.max(0, (xp - previous) / (target - previous) * 100)) + '%';
    const cash = this.economy.cash;
    const absCash = Math.abs(Math.floor(cash));
    const compactCash = absCash >= 1_000_000 ? `${(absCash / 1_000_000).toFixed(1)}M`
      : absCash >= 10_000 ? `${(absCash / 1_000).toFixed(0)}K`
      : absCash.toLocaleString();
    this.cashDisplay.textContent = (cash < 0 ? '-$' : '$') + (compact ? compactCash : absCash.toLocaleString());
    const pending = Object.values(this.economy.piles).reduce((sum, value) => sum + value, 0);
    this.cashDisplay.title = (cash < 0 ? 'Business debt' : 'Carried cash') + ' · Uncollected $' + pending.toLocaleString();
    this.repDisplay.textContent = `${this.economy.reputation.toFixed(1)}%`;
    this.gamersDisplay.textContent = `${gamersCount} Gamers`;
    this.timeDisplay.textContent = this.economy.getFormattedTime();
  }
}
