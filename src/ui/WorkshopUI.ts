import { TEST_PRODUCTS, type Product } from '../data/PremiumStore.ts';
import { RewardDialog, type InventoryTab } from './RewardDialog.ts';
import { internet } from '../services/InternetConnection.ts';
import { chestArtwork } from './ChestPreview.ts';
import { isSelector, renderRewardWallet } from './RewardWallet.ts';
import './RewardWallet.css';
import { CAMPAIGN_KEYS, CHESTS, COUPONS, DAY_MS, type StoreCoupon } from '../data/PremiumStore.ts';
import type { UpgradeOffer } from './ArcadeStore.ts';
import { renderArcadeStore, ticketArtwork, type StoreTab } from './ArcadeStore.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import type { EconomySystem } from '../systems/EconomySystem.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { renderCookingCounter } from '../gamelab/cooking/CookingCounter.ts';
import { createSnakeMotion, renderSnake } from '../gamelab/snake/SnakeVisual.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { partArtwork, passRewardCard, renderPass, renderGameStore, renderHardwareExchange } from './WorkshopCatalogUI.ts';
import '../styles/GameLabPass.css';
import { getPart, HARDWARE_PARTS } from '../data/parts.ts';
import type { PartSlot } from '../data/parts.ts';
import { CITY_RUSH_MILESTONES, CITY_RUSH_CONFIG, DISTRICTS, POWER_ICONS, CityRushEngine, districtIndex, hazardAction, type PowerUpKind } from '../gamelab/cityrush/CityRushEngine.ts';
import { CityRushRenderer } from '../gamelab/cityrush/CityRushRenderer.ts';
import { COOKING_LEVELS, getCookingLevel } from '../gamelab/cooking/catalog.ts';
import type { IngredientId } from '../gamelab/cooking/catalog.ts';
import { CookingEngine } from '../gamelab/cooking/CookingEngine.ts';
import type { CookingInteraction } from '../gamelab/cooking/CookingSceneRenderer.ts';
import { CookingSceneRenderer } from '../gamelab/cooking/CookingSceneRenderer.ts';
import { getRegisteredGame, getRegisteredGames } from '../gamelab/registry.ts';
import { getSnakeLevel, SNAKE_LEVELS } from '../gamelab/snake/levels.ts';
import { MAX_SNAKE_COLLISIONS, SnakeBoard } from '../gamelab/snake/SnakeBoard.ts';
import { renderGameArtwork, renderGameHUD, renderRewardReveal } from '../gamelab/ui.ts';
import { BOARD_SIZE, MatchBoard } from '../puzzle/MatchBoard.ts';
import type { PuzzleCell, ResolutionStep } from '../puzzle/MatchBoard.ts';
import { BUILD_PATHS, getLevel, PIECES, PIECE_LABELS, PUZZLE_LEVELS } from '../puzzle/catalog.ts';
import { LIFELINES, lifelineIcon, partIcon } from '../puzzle/presentation.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { passProgress, WIN_DIAMONDS } from '../systems/WorkshopSystem.ts';
import type { BoosterKind, WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { escapeHtml } from './html.ts';

const GAME_LAB_OVERLAYS = '.arcade-info-overlay, .snake-overlay, .game-lab-guide-overlay, .game-lab-result-overlay';
const WORKSHOP_FOCUS_TARGETS = 'button:not(:disabled), select:not(:disabled), summary, [tabindex="0"]';

export class WorkshopUI {
  private system: WorkshopSystem;
  private backdrop: HTMLDivElement;
  private launcher: HTMLDivElement;
  private view: 'hub' | 'puzzle' | 'snake' | 'city' | 'cooking' | 'inventory' | 'pass' | 'store' | 'exchange' | null = null;
  private selected: number | null = null;
  private booster: BoosterKind | null = null;
  private storeTab: StoreTab = 'games';
  private spareChests = false;
  private readonly storeStatus: () => { level: number; xp: number; target: number; popularity: number };
  private storeTier = 0;
  private storeGroup = '';
  public onCampaign!: (index: number) => void;
  public watchAd!: () => Promise<boolean>;
  public repairOne!: () => string;
  public onRentHall!: () => void;
  public getOffers: () => UpgradeOffer[] = () => [];
  private storeStation = '';
  private inventorySelection = { parts: '', games: '' };
  private inventoryTab: InventoryTab = 'parts';
  private readonly rewards: RewardDialog;
  private message = '';
  private error = '';
  private hint: number[] = [];
  private busy = false;
  private showGuide = false;
  private showMap = false;
  private infoGameId: string | null = null;
  private snakeBoard: SnakeBoard | null = null;
  private snakeSelectedId: string | null = null;
  private snakePaused = false;
  private snakeBlockedId: string | null = null;
  private snakeAnimating = false;
  private snakeRewarded: { partName: string; detail: string; diamonds: number; firstClear: boolean; score: number } | null = null;
  private snakeAttemptId = '';
  private snakeSwipe: { snakeId: string; x: number; y: number } | null = null;
  private showOutOfLives = false;
  private livesTimerId: number | null = null;
  private cityEngine: CityRushEngine | null = null;
  private cityRenderer: CityRushRenderer | null = null;
  private cityCanvas: HTMLCanvasElement | null = null;
  private cityStarted = false;
  private cityHints?: Set<string>;
  private cityRafId: number | null = null;
  private cityLastTime = 0;
  private cityAttemptId = '';
  private cityRewarded: { partName: string; detail: string; diamonds: number } | null = null;
  private citySwipe: { x: number; y: number; pointerId: number; threshold: number } | null = null;
  private cityHaptics = false;
  private cookingEngine: CookingEngine | null = null;
  private cookingRenderer: CookingSceneRenderer | null = null;
  private cookingCanvas: HTMLCanvasElement | null = null;
  private cookingCameraOpen = false;
  private cookingCounterSignature = '';
  private cookingTimerId: number | null = null;
  private cookingAttemptId = '';
  private cookingRewarded: { partName: string; detail: string; diamonds: number } | null = null;
  private visualCells: PuzzleCell[] | null = null;
  private animationStep: ResolutionStep | null = null;
  private phase = '';
  private effect: BoosterKind | null = null;
  private effectTargets: number[] = [];
  private swapPair: number[] = [];
  private animationId = 0;
  private lastFocus: HTMLElement | null = null;
  private gesture: { index: number; x: number; y: number } | null = null;
  private suppressClick = false;
  public onModalChange?: (open: boolean) => void;
  public canOpen: () => boolean = () => true;
  public getStations: () => { id: string; name: string }[] = () => [];

  constructor(parent: HTMLElement, system: WorkshopSystem, economy: EconomySystem) {
    this.storeStatus = () => ({ level: economy.level, xp: economy.business.xp, target: economy.nextLevelXp, popularity: economy.reputation });
    this.system = system;
    this.rewards = new RewardDialog(system, (tab, name) => {
      this.inventoryTab = tab;
      if (tab !== 'wallet' && name) this.inventorySelection[tab] = name;
      if (this.isOpen) {
        this.view = 'inventory';
        this.message = this.error = '';
        this.render();
      } else {
        document.querySelector<HTMLDialogElement>('.ad-reward-dialog[open]')?.close();
        this.open('inventory');
      }
    }, () => this.getStations(), () => this.render());
    system.onGrant = grant => {
      void internet.wait().then(() => this.rewards.present(grant));
    };
    this.launcher = document.createElement('div');
    this.launcher.className = 'workshop-launcher';
    (parent.querySelector('.topbar-actions') ?? parent).prepend(this.launcher);
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'workshop-backdrop';
    this.backdrop.hidden = true;
    parent.append(this.backdrop);
    this.launcher.addEventListener('click', (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>('[data-open]')?.dataset.open;
      if (action === 'diamonds') this.open('store', 'gem');
      else if (action === 'gamelab' || action === 'hub') this.open('hub');
      else if (action === 'puzzle' || action === 'inventory' || action === 'store' || action === 'pass') this.open(action);
    });
    this.backdrop.addEventListener('click', (event) => this.click(event));
    this.backdrop.addEventListener('dragstart', (event) => {
      const ingBtn = (event.target as HTMLElement).closest<HTMLElement>('[data-cook-ing]');
      if (ingBtn && event.dataTransfer) {
        event.dataTransfer.setData('text/plain', ingBtn.dataset.cookIng!);
      }
    });
    this.backdrop.addEventListener('dragover', (event) => {
      if ((event.target as HTMLElement).closest('[data-cook-drop]')) event.preventDefault();
    });
    this.backdrop.addEventListener('drop', (event) => {
      const drop = (event.target as HTMLElement).closest('[data-cook-drop]');
      if (!drop || !this.cookingEngine) return;
      event.preventDefault();
      const ingId = event.dataTransfer?.getData('text/plain') as IngredientId | undefined;
      if (ingId) {
        if (!this.cookingEngine.selectedIngredients.includes(ingId)) {
          this.cookingEngine.toggleIngredient(ingId);
          SoundManager.getInstance().playPuzzle('select');
          this.render();
        }
      }
    });
    this.backdrop.addEventListener('change', (event) => {
      const target = event.target as HTMLElement;
      if (target.id === 'snake-level-picker') {
        if (!this.snakeAnimating && this.requireLife()) this.startSnakeLevel(Number((target as HTMLSelectElement).value));
        this.render();
        return;
      }
      if (target.id === 'cooking-level-picker') {
        this.startCookingLevel(Number((target as HTMLSelectElement).value));
        this.render();
        return;
      }
      if (target instanceof HTMLSelectElement && ['store-tier', 'store-group', 'store-station'].includes(target.id)) {
        if (target.id === 'store-tier') this.storeTier = Number(target.value);
        else if (target.id === 'store-group') this.storeGroup = target.value;
        else this.storeStation = target.value;
        this.render();
        return;
      }
      this.updateEquipButton();
    });
    this.backdrop.addEventListener('pointermove', (event) => {
      const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]');
      this.previewTarget(cell ? Number(cell.dataset.cell) : null);
    });
    this.backdrop.addEventListener('pointerleave', () => this.previewTarget(null));
    this.backdrop.addEventListener('pointerdown', (event) => {
      const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]');
      if (cell) this.gesture = { index: Number(cell.dataset.cell), x: event.clientX, y: event.clientY };
      const snakeCell = (event.target as HTMLElement).closest<HTMLElement>('[data-snake-id]');
      if (snakeCell) this.snakeSwipe = { snakeId: snakeCell.dataset.snakeId!, x: event.clientX, y: event.clientY };
      const cityStage = (event.target as HTMLElement).closest<HTMLElement>('.city-stage');
      if (this.view === 'city' && this.cityEngine?.status === 'playing' && cityStage && !this.citySwipe &&
        !(event.target as HTMLElement).closest('button, .city-hud')) {
        const threshold = Math.max(16, Math.min(42, cityStage.clientHeight * .07));
        this.citySwipe = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, threshold };
        cityStage.setPointerCapture(event.pointerId);
      }
    });
    this.backdrop.addEventListener('pointerup', (event) => {
      const cSwipe = this.citySwipe;
      if (cSwipe && event.pointerId !== cSwipe.pointerId) return;
      this.citySwipe = null;
      if (cSwipe && this.view === 'city' && this.cityEngine?.status === 'playing') {
        const dx = event.clientX - cSwipe.x, dy = event.clientY - cSwipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= cSwipe.threshold) {
          this.controlCity(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy < 0 ? 'jump' : 'slide'));
          return;
        }
      }
      const sSwipe = this.snakeSwipe; this.snakeSwipe = null;
      if (sSwipe && this.view === 'snake' && this.snakeBoard && !this.snakePaused && !this.snakeAnimating) {
        const dx = event.clientX - sSwipe.x, dy = event.clientY - sSwipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) {
          this.suppressClick = true;
          setTimeout(() => { this.suppressClick = false; }, 0);
          const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          const snake = this.snakeBoard.snakes.find((s) => s.id === sSwipe.snakeId);
          if (snake && snake.direction !== dir) {
            this.snakeSelectedId = snake.id;
            this.snakeBlockedId = snake.id;
            this.message = `This snake faces ${snake.direction}.`;
            SoundManager.getInstance().playPuzzle('invalid');
            this.render();
          } else {
            this.executeSnakeMove(sSwipe.snakeId);
          }
          return;
        }
      }
      const gesture = this.gesture; this.gesture = null;
      if (!gesture) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
      this.suppressClick = true;
      setTimeout(() => { this.suppressClick = false; }, 0);
      const offset = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : (dy > 0 ? BOARD_SIZE : -BOARD_SIZE);
      const target = gesture.index + offset;
      if (target >= 0 && target < 49 && (Math.abs(offset) === 7 || Math.floor(target / 7) === Math.floor(gesture.index / 7))) {
        this.selected = gesture.index; this.selectCell(target);
      }
    });
    this.backdrop.addEventListener('pointercancel', () => { this.gesture = null; this.snakeSwipe = null; this.citySwipe = null; });
    internet.addEventListener('change', () => {
      this.gesture = null;
      this.snakeSwipe = null;
      this.citySwipe = null;
      this.cityLastTime = performance.now();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseCityRun();
    });
    // Capture before the tycoon's window shortcuts. Modal input never rotates or moves furniture.
    window.addEventListener('keydown', (event) => {
      if (document.querySelector('.reward-dialog[open]')) {
        event.stopImmediatePropagation();
        return;
      }
      if (!this.isOpen) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        const infoClose = this.backdrop.querySelector<HTMLButtonElement>('.catalog-info-close');
        if (infoClose) { infoClose.click(); return; }
        if (this.showOutOfLives) { this.showOutOfLives = false; this.view = 'hub'; this.render(); }
        else if (this.showGuide) { this.showGuide = false; this.render(); }
        else if (this.booster && !this.busy) { this.booster = null; this.selected = null; this.message = 'Lifeline cancelled. No charge used.'; this.render(); }
        else if (this.showGuide || this.showMap) { this.showGuide = false; this.showMap = false; this.render(); }
        else if (this.view === 'snake' && this.snakeBoard?.status === 'playing') {
          if (!this.snakeAnimating) { this.snakePaused = !this.snakePaused; this.render(); }
        }
        else if (this.view === 'city' && this.cityStarted && this.cityEngine && this.cityEngine.status !== 'gameover') {
          this.cityEngine.status = this.cityEngine.status === 'paused' ? 'playing' : 'paused';
          this.cityLastTime = performance.now();
          this.render();
        }
        else if (this.view === 'cooking' && this.cookingEngine && (this.cookingEngine.status === 'playing' || this.cookingEngine.status === 'paused')) {
          this.cookingEngine.status = this.cookingEngine.status === 'paused' ? 'playing' : 'paused';
          this.render();
        }
        else if (this.infoGameId) { this.infoGameId = null; this.render(); }
        else this.close();
      } else if (event.key === 'Tab') {
        const scope = this.activeGameLabOverlay() ?? this.backdrop;
        const elements = [...scope.querySelectorAll<HTMLElement>(WORKSHOP_FOCUS_TARGETS)].filter(element => element.getClientRects().length);
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && (document.activeElement === first || !scope.contains(document.activeElement))) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !scope.contains(document.activeElement))) {
          event.preventDefault(); first?.focus();
        }
      } else if (this.view === 'city' && this.cityEngine?.status === 'playing') {
        const k = event.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { event.preventDefault(); this.controlCity('left'); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { event.preventDefault(); this.controlCity('right'); }
        else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') {
          event.preventDefault(); this.controlCity('jump');
        } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
          event.preventDefault(); this.controlCity('slide');
        }
      } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        const current = (document.activeElement as HTMLElement)?.dataset.cell;
        if (current === undefined) return;
        event.preventDefault();
        const index = Number(current);
        const target = index + ({ ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0);
        if (target >= 0 && target < 49 && (Math.abs(target - index) === 7 || Math.floor(target / 7) === Math.floor(index / 7))) {
          this.backdrop.querySelector<HTMLElement>(`[data-cell="${target}"]`)?.focus();
        }
      }
    }, true);
    system.subscribe(() => { this.renderLauncher(); if (this.isOpen && !this.busy) this.render(); });
    this.renderLauncher();
  }

  get isOpen(): boolean { return this.view !== null; }
  get rewardOpen(): boolean { return this.rewards.open; }

  get isGameLab() { return this.view === 'hub' || this.view === 'puzzle'; }

  open(view: 'hub' | 'puzzle' | 'inventory' | 'store' | 'pass' = 'hub', tab: StoreTab = 'games'): void {
    if (!this.canOpen()) return;
    this.storeTab = tab;
    this.lastFocus = document.activeElement as HTMLElement;
    this.view = view; this.error = ''; this.message = ''; this.selected = null; this.booster = null;
    this.resetAnimation(); this.showGuide = false; this.showMap = false; this.infoGameId = null; this.showOutOfLives = false;
    this.snakePaused = false; this.snakeBlockedId = null; this.snakeAnimating = false;
    this.hint = [];
    this.system.refreshLives();
    this.startLivesTicker();
    this.backdrop.hidden = false;
    this.onModalChange?.(true);
    this.render();
    this.backdrop.querySelector<HTMLElement>('[data-action="close"]')?.focus();
  }

  private close(): void {
    const view = this.view;
    this.view = null; this.backdrop.hidden = true; this.gesture = null; this.showOutOfLives = false;
    this.stopLivesTicker();
    this.stopCityRush();
    this.stopCookingTimer();
    this.resetAnimation();
    this.onModalChange?.(false);
    if (this.lastFocus?.isConnected) this.lastFocus.focus();
    else {
      const launcherKey = view === 'hub' || view === 'puzzle' ? 'gamelab' : view;
      this.launcher.querySelector<HTMLElement>(`[data-open="${launcherKey}"]`)?.focus();
    }
  }

  private renderLauncher(): void {
    const state = this.system.state;
    this.launcher.innerHTML = `<button class="diamond-pill" data-open="diamonds" aria-label="${state.diamonds} diamonds · Open diamond packs">${arcadeIcon('gem')}<b data-diamonds>${state.diamonds}</b><span>+</span></button>
      <button class="topbar-btn puzzle-launch" data-open="gamelab">🎮 <span>Game Lab</span></button>
      <button class="topbar-btn" data-open="store" hidden>Store</button>
      <button class="topbar-btn" data-open="pass" hidden>Game Lab Pass</button>
      <button class="topbar-btn" data-open="inventory">▣ <span>Inventory</span><b class="inventory-badge">${state.parts.filter((part) => !part.stationId).length + this.system.gameLicenses().filter((copy) => !copy.stationId).length}</b></button>`;
  }

  private activeGameLabOverlay(): HTMLElement | undefined {
    if (this.view === 'city' && !this.showOutOfLives) return this.backdrop.querySelector<HTMLElement>('.city-stage > .snake-overlay') ?? undefined;
    const overlays = this.backdrop.querySelector('.game-lab-workspace')?.children;
    if (!overlays) return;
    for (let i = overlays.length - 1; i >= 0; i--) {
      const child = overlays[i];
      if (child instanceof HTMLElement && child.matches(GAME_LAB_OVERLAYS)) return child;
    }
  }

  private render(): void {
    const contentScroll = this.backdrop.querySelector('.game-lab-content')?.scrollTop;
    const sameView = this.backdrop.dataset.view === this.view;
    this.backdrop.dataset.view = this.view ?? '';
    SoundManager.getInstance().setContext('main', 'quiet');
    const passScroll = this.backdrop.querySelector('.pass-timeline')?.scrollTop;
    const scroll = this.backdrop.querySelector('.workshop-dialog')?.scrollTop ?? 0;
    const focusCell = (document.activeElement as HTMLElement)?.dataset.cell;
    const active = this.backdrop.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const focusAction = active?.dataset.action;
    const focusBooster = active?.dataset.booster;
    const focusId = active?.id;
    if (this.view === 'store') {
      const previous = this.backdrop.querySelector<HTMLElement>('.gzt-store');
      const sameTab = previous?.dataset.tab === this.storeTab;
      const contentY = sameTab ? previous?.querySelector('.gzt-content')?.scrollTop : 0;
      const rail = previous?.querySelector('.gzt-rail');
      const left = rail?.scrollLeft ?? 0, top = rail?.scrollTop ?? 0;
      const focus = active?.closest<HTMLButtonElement>('button');
      this.backdrop.innerHTML = renderArcadeStore(this.system, this.storeTab, this.spareChests,
        () => renderGameStore(this.system, this.getStations(), this.storeStation, this.storeTier, this.storeGroup),
        this.storeStatus(), this.error, {
          stations: this.getStations(), offers: this.storeTab === 'upgrades' ? this.getOffers() : [], notice: this.message
        });
      if (this.storeTab === 'games') this.compactCatalog();
      const nav = this.backdrop.querySelector<HTMLElement>('.gzt-rail')!;
      nav.scrollTo(left, top);
      this.backdrop.querySelector('.gzt-content')!.scrollTop = this.error ? 0 : contentY ?? 0;
      const selected = nav.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;
      if (!sameTab) selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const selector = focusId ? '#' + CSS.escape(focusId)
        : focus?.dataset.buyGame ? '[data-buy-game="' + CSS.escape(focus.dataset.buyGame) + '"]'
        : focus?.dataset.chest ? '[data-chest="' + focus.dataset.chest + '"]'
        : focusAction ? '[data-action="' + focusAction + '"]' : '';
      const target = selector && this.backdrop.querySelector<HTMLElement>(selector);
      (target && !target.matches(':disabled') ? target : selected).focus({ preventScroll: true });
      return;
    }
    const headerEyebrow = this.view === 'hub'
      ? 'GAMING ZONE TYCOON · ARCADE LAUNCHER'
      : this.view === 'puzzle'
        ? 'GAME #01 · ELECTRONIC CIRCUIT ARCADE'
        : this.view === 'snake'
          ? 'GAME #02 · SNAKE UNTANGLING'
          : this.view === 'city'
            ? 'GAME #03 · 3D ENDLESS RUNNER'
            : this.view === 'cooking'
              ? 'GAME #04 · COUNTER TIME-MANAGEMENT'
              : 'GAME LAB · HARDWARE';
    const headerTitle = this.view === 'hub'
      ? 'Game Lab'
      : this.view === 'puzzle'
        ? 'Puzzle'
        : this.view === 'snake'
          ? 'Snake Escape'
          : this.view === 'city'
            ? 'City Rush'
            : this.view === 'cooking'
              ? 'Cooking Rush'
              : this.view === 'pass' ? 'Game Lab Pass' : this.view === 'exchange' ? 'Hardware Exchange' : 'Inventory';
    const shellClass = this.view === 'puzzle'
      ? 'puzzle-dialog arcade-puzzle-shell'
      : this.view === 'snake'
        ? 'arcade-snake-shell'
        : this.view === 'city'
          ? 'arcade-city-shell'
          : this.view === 'cooking'
            ? 'arcade-cooking-shell'
            : this.view === 'hub'
              ? 'gamelab-dialog arcade-hub-shell'
              : this.view === 'pass' ? 'arcade-inv-shell arcade-pass-shell' : 'arcade-inv-shell';
    const isGameLab = this.view !== 'inventory' && this.view !== 'exchange';
    this.backdrop.innerHTML = `<section class="workshop-dialog ${shellClass} ${this.view}-details-model${isGameLab ? ' game-lab-workspace' : ''}" role="dialog" aria-modal="true" aria-labelledby="workshop-title">
      ${this.view === 'pass' ? this.passHeader() : `<header class="workshop-header arcade-header"><div><span class="workshop-eyebrow">${headerEyebrow}</span>
      <h2 id="workshop-title">${headerTitle}</h2></div>
      <div class="workshop-header-actions">${this.view === 'puzzle' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="map" aria-pressed="${this.showMap}">Build paths</button><button class="workshop-secondary arcade-nav-btn" data-action="help" aria-expanded="${this.showGuide}">How to play</button>` : ''}${this.view === 'snake' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="snake-pause">${this.snakePaused ? 'Resume' : 'Pause'}</button><button class="workshop-secondary arcade-nav-btn" data-action="snake-restart">Restart</button>` : ''}${this.view === 'city' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="city-pause" ${!this.cityStarted || this.cityEngine?.status === 'gameover' ? 'hidden' : ''}>${this.cityEngine?.status === 'paused' ? 'Resume' : 'Pause'}</button>` : ''}${this.view === 'cooking' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="cooking-pause">${this.cookingEngine?.status === 'paused' ? 'Resume' : 'Pause'}</button><button class="workshop-secondary arcade-nav-btn" data-action="cooking-restart">Restart</button>` : ''}${this.view === 'hub' ? `<button class="workshop-secondary arcade-nav-btn" data-action="inventory">▣ Inventory <b class="arcade-inv-count">${this.system.state.parts.filter((p) => !p.stationId).length + this.system.gameLicenses().filter((copy) => !copy.stationId).length}</b></button>` : ''}${['inventory', 'exchange'].includes(this.view ?? '') ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button>` : ''}${this.renderLivesPill()}<span class="diamond-pill arcade-diamond-pill">💎 ${this.system.state.diamonds}</span><button data-action="close" class="workshop-icon-btn arcade-close-btn game-close-btn" aria-label="Close workshop">✕</button></div></header>`}
      <p class="workshop-error" role="alert" ${this.error ? '' : 'hidden'}>${escapeHtml(this.error)}</p>
      ${isGameLab && this.view !== 'pass' ? '<div class="game-lab-content">' : ''}
      ${this.view === 'hub' ? this.hubContent() : this.view === 'puzzle' ? this.puzzleContent() : this.view === 'snake' ? this.snakeContent() : this.view === 'city' ? this.cityContent() : this.view === 'cooking' ? this.cookingContent() : this.view === 'pass' ? renderPass(this.system) : this.view === 'exchange' ? renderHardwareExchange(this.system) : this.inventoryContent()}
      ${isGameLab && this.view !== 'pass' ? '</div>' : ''}
      ${this.showGuide && this.view === 'puzzle' ? this.guideContent() : ''}
      ${this.showOutOfLives ? this.outOfLivesOverlay() : ''}
      <footer class="workshop-footer"><span class="pause-dot"></span> Lounge paused · Progress saves automatically in this browser</footer>
    </section>`;
    const content = this.backdrop.querySelector<HTMLElement>('.game-lab-content');
    if (content && this.view !== 'city') {
      // Keep modal actions within the workspace viewport when the play area scrolls.
      const afterContent = content.nextSibling;
      for (const overlay of content.querySelectorAll(GAME_LAB_OVERLAYS)) {
        content.parentElement!.insertBefore(overlay, afterContent);
      }
      if (sameView) content.scrollTop = contentScroll ?? 0;
    }
    this.compactCatalog();
    if (this.view === 'pass') {
      const timeline = this.backdrop.querySelector<HTMLElement>('.pass-timeline')!;
      if (passScroll !== undefined) timeline.scrollTop = passScroll;
      else if (passProgress(this.system.state).level > 1) {
        const current = timeline.querySelector<HTMLElement>('[aria-current="step"]')!;
        timeline.scrollTop = current.offsetTop - timeline.clientHeight / 3;
      }
    }
    if (this.view === 'city') this.mountCityCanvas();
    if (this.view === 'cooking') this.mountCookingCanvas();
    this.updateEquipButton();
    this.backdrop.querySelector('.workshop-dialog')!.scrollTop = scroll;
    if (focusCell !== undefined) this.backdrop.querySelector<HTMLElement>(`[data-cell="${focusCell}"]`)?.focus();
    else if (focusAction) this.backdrop.querySelector<HTMLElement>(`[data-action="${focusAction}"]`)?.focus({ preventScroll: true });
    else if (focusBooster) this.backdrop.querySelector<HTMLElement>(`[data-booster="${focusBooster}"]`)?.focus({ preventScroll: true });
    else if (focusId) this.backdrop.querySelector<HTMLElement>(`#${CSS.escape(focusId)}`)?.focus({ preventScroll: true });
    const overlay = this.activeGameLabOverlay();
    if (overlay && !overlay.contains(document.activeElement)) {
      overlay.querySelector<HTMLElement>(WORKSHOP_FOCUS_TARGETS)?.focus({ preventScroll: true });
    }
  }

  private passHeader(): string {
    const diamonds = this.system.state.diamonds;
    return `<header class="pass-screen-header">
      <div class="pass-title-badge">
        ${arcadeIcon('games')}
        <h2 id="workshop-title">Game Lab <em>Pass</em></h2>
      </div>
      <div class="pass-header-actions">
        <button type="button" class="pass-lab-button" data-action="hub">${arcadeIcon('games')}<span>Game Lab</span></button>
        ${this.renderLivesPill()}
        <span class="diamond-pill pass-diamond-pill" aria-label="${diamonds} diamonds">${arcadeIcon('gem')}<b>${diamonds.toLocaleString()}</b></span>
        <button type="button" class="pass-close-button game-close-btn" data-action="close" aria-label="Close Game Lab Pass">✕</button>
      </div>
    </header>`;
  }

  private hubContent(): string {
    const state = this.system.state;
    const games = getRegisteredGames();
    const pass = passProgress(state);
    const infoGame = this.infoGameId ? getRegisteredGame(this.infoGameId) : undefined;
    const infoProgress = infoGame?.getProgress(state);
    return `<div class="arcade-launch-layout">
    <aside class="arcade-launch-coach"><img src="/assets/training/alex-happy.png" alt=""><p><strong>Alex</strong>Play minigames to earn Game Lab Pass XP and rewards.</p></aside>
    <div class="arcade-grid-4">${games.map((game) => {
      const progress = game.getProgress(state);
      const actionText = !game.available
        ? 'Coming Soon'
        : progress.statusLabel === 'In Progress'
          ? 'Continue'
          : 'Play';
      return `<article class="arcade-icon-card theme-${game.gameType} ${game.available ? 'arcade-tile-live' : 'arcade-tile-soon'}" data-game-id="${game.id}">
        <div class="arcade-icon-box">
          ${renderGameArtwork(game.gameType, 'card')}
          <div class="arcade-tile-scrim"></div>
          <button type="button" class="arcade-info-btn" data-game-info="${game.id}" aria-label="${escapeHtml(game.name)} details" title="Game details">i</button>
          ${!game.available ? '<span class="arcade-soon-pill">Soon</span>' : ''}
        </div>
        <div class="arcade-icon-footer">
          <h4>${escapeHtml(game.name)}</h4>
          <p class="arcade-card-progress">${escapeHtml(progress.progressLabel)}</p>
          <button class="${game.available ? 'workshop-primary arcade-tile-btn' : 'arcade-soon-btn'}" data-launch-game="${game.id}" ${game.available ? '' : 'disabled'}>${actionText}</button>
        </div>
      </article>`;
    }).join('')}</div>
    <div class="arcade-launch-footer"><button class="workshop-secondary arcade-pass-shortcut" data-action="pass">
      ${arcadeIcon('premium')}<span>Game Lab Pass <small>Level ${pass.level}</small></span><b>Rewards ›</b></button></div>
    </div>
    ${infoGame && infoProgress ? `<div class="arcade-info-overlay" role="dialog" aria-label="${escapeHtml(infoGame.name)} details">
      <div class="arcade-info-modal theme-${infoGame.gameType}">
        <div class="arcade-info-art">${renderGameArtwork(infoGame.gameType, 'hero')}<div class="arcade-tile-scrim"></div></div>
        <button type="button" class="arcade-info-close game-close-btn" data-action="close-info" aria-label="Close game details">✕</button>
        <div class="arcade-info-body">
          <span class="workshop-eyebrow">GAME #${String(infoGame.number).padStart(2, '0')} · ${escapeHtml(infoProgress.statusLabel)}</span>
          <h3>${escapeHtml(infoGame.name)}</h3>
          <p>${escapeHtml(infoGame.description)}</p>
          <div class="arcade-info-meta">
            <div><span>Progress</span><strong>${escapeHtml(infoProgress.progressLabel)}</strong></div>
            ${infoProgress.bestScoreLabel ? `<div><span>Record</span><strong>${escapeHtml(infoProgress.bestScoreLabel)}</strong></div>` : ''}
            <div><span>Rewards</span><strong>${escapeHtml(infoGame.rewardSummary)}</strong></div>
          </div>
          <div class="arcade-info-actions">
            ${infoGame.available ? `<button class="workshop-primary arcade-tile-btn" data-launch-game="${infoGame.id}">${escapeHtml(infoProgress.actionLabel)}</button>` : '<button class="arcade-soon-btn" disabled>Coming Soon</button>'}
            <button type="button" class="workshop-secondary" data-action="close-info">Close</button>
          </div>
        </div>
      </div>
    </div>` : ''}`;
  }

  private formatCountdown(ms: number): string {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  private renderLivesPill(): string {
    const lives = this.system.getLives();
    if (this.system.hasUnlimitedHealth()) {
      return '<div class="lives-pill"><b>Unlimited health</b><small data-unlimited-timer></small></div>';
    }
    const hearts = Array.from({ length: lives.max }, (_, i) =>
      `<span class="life-heart ${i < lives.current ? 'heart-full' : 'heart-empty'}" aria-hidden="true">${i < lives.current ? '♥' : '♡'}</span>`
    ).join('');
    const timer = lives.current < lives.max
      ? `<small class="lives-timer" data-lives-timer>${this.formatCountdown(lives.msUntilNext)}</small>`
      : '';
    return `<div class="lives-pill ${lives.current === 0 ? 'lives-zero' : ''}" aria-label="${lives.current} of ${lives.max} lives">
      <span class="lives-hearts">${hearts}</span>
      <b data-lives-count>${lives.current}/${lives.max}</b>
      ${timer}
    </div>`;
  }

  private outOfLivesOverlay(): string {
    const lives = this.system.getLives();
    return `<div class="snake-overlay arcade-lives-overlay" role="dialog" aria-label="Out of lives">
      <div class="snake-overlay-card arcade-lives-modal">
        <div class="lives-modal-hearts">♡♡♡♡♡</div>
        <h3>OUT OF LIVES!</h3>
        <p>You've used all your energy across Game Lab. Your next life will be ready in:</p>
        <div class="lives-modal-countdown" data-lives-timer>${this.formatCountdown(lives.msUntilNext)}</div>
        <button type="button" class="workshop-primary arcade-tile-btn" data-action="close-lives-modal">Return to Game Lab</button>
      </div>
    </div>`;
  }

  private startLivesTicker(): void {
    this.stopLivesTicker();
    let rewardDay = Math.floor(Date.now() / DAY_MS);
    this.livesTimerId = window.setInterval(() => {
      if (!internet.online || !this.isOpen) return;
      if (this.view === 'store' && this.storeTab === 'rewards' && !this.busy) {
        const day = Math.floor(Date.now() / DAY_MS);
        if (rewardDay !== day) {
          rewardDay = day;
          this.render();
        }
      }
      const pass = this.system.state.passAccess;
      const now = Date.now();
      const rentalTimer = this.backdrop.querySelector<HTMLElement>('[data-rental-countdown]');
      if (rentalTimer) {
        const rentalLeft = Number(rentalTimer.dataset.rentalCountdown) - now;
        if (rentalLeft <= 0) this.render();
        else rentalTimer.textContent = String(Math.ceil(rentalLeft / 60000));
      }
      const remaining = (pass?.unlimitedUntil ?? 0) - now;
      const unlimited = this.backdrop.querySelector<HTMLElement>('[data-unlimited-timer]');
      if (unlimited) {
        if (remaining > 0) unlimited.textContent = this.formatCountdown(remaining);
        else if (!this.busy && !this.snakeAnimating) this.render();
        return;
      }
      const before = this.system.getLives();
      if (before.current < before.max && before.msUntilNext <= 0) {
        this.system.refreshLives();
        if (!this.busy && !this.snakeAnimating) this.render();
        return;
      }
      const formatted = this.formatCountdown(before.msUntilNext);
      for (const el of this.backdrop.querySelectorAll<HTMLElement>('[data-lives-timer]')) {
        el.textContent = formatted;
      }
    }, 1000);
  }

  private stopLivesTicker(): void {
    if (this.livesTimerId !== null) {
      clearInterval(this.livesTimerId);
      this.livesTimerId = null;
    }
  }

  private requireLife(): boolean {
    this.system.refreshLives();
    if (this.system.canPlayMiniGame()) return true;
    this.showOutOfLives = true;
    return false;
  }

  private stopCityRush(): void {
    this.citySwipe = null;
    if (this.cityRafId !== null) {
      cancelAnimationFrame(this.cityRafId);
      this.cityRafId = null;
    }
    if (this.cityRenderer) {
      this.cityRenderer.dispose();
      this.cityRenderer = null;
    }
    this.cityCanvas = null;
  }

  private pauseCityRun(): void {
    if (this.view !== 'city' || this.cityEngine?.status !== 'playing') return;
    this.citySwipe = null;
    this.cityEngine.status = 'paused';
    this.render();
  }

  private startCityRush(): void {
    this.stopCityRush();
    this.cityHints = undefined;
    this.cityEngine = new CityRushEngine();
    this.cityEngine.status = 'paused';
    this.cityStarted = false;
    this.cityAttemptId = crypto.randomUUID();
    this.cityRewarded = null;
    this.cityLastTime = performance.now();
  }

  private controlCity(action: string): void {
    const engine = this.cityEngine;
    if (!engine || engine.status !== 'playing') return;
    if (action === 'left') engine.moveLeft();
    else if (action === 'right') engine.moveRight();
    else if (action === 'jump' && engine.jump()) SoundManager.getInstance().playPuzzle('select');
    else if (action === 'slide' && engine.slide()) SoundManager.getInstance().playPuzzle('mouse');
    const stage = this.backdrop.querySelector<HTMLElement>('.city-stage');
    if (stage) stage.dataset.lane = String(engine.lane);
  }

  private mountCityCanvas(): void {
    const canvas = this.backdrop.querySelector<HTMLCanvasElement>('.city-canvas');
    const engine = this.cityEngine;
    if (!canvas || !engine) return;
    if (this.cityRenderer && this.cityCanvas) {
      canvas.replaceWith(this.cityCanvas);
      this.cityRenderer.resize();
    } else {
      try {
        this.cityRenderer = new CityRushRenderer(canvas, engine);
        this.cityCanvas = canvas;
        canvas.addEventListener('webglcontextlost', event => {
          event.preventDefault();
          if (this.cityCanvas === canvas) this.pauseCityRun();
        });
        canvas.addEventListener('webglcontextrestored', () => {
          if (this.cityCanvas === canvas) this.cityRenderer?.resize();
        });
      } catch {
        this.backdrop.querySelector<HTMLElement>('.city-stage')!.dataset.renderError = 'true';
        return;
      }
    }
    const renderer = this.cityRenderer;
    if (this.cityRafId !== null) cancelAnimationFrame(this.cityRafId);
    const hud = {
      score: this.backdrop.querySelector<HTMLElement>('[data-city-score]'),
      distance: this.backdrop.querySelector<HTMLElement>('[data-city-dist]'),
      coins: this.backdrop.querySelector<HTMLElement>('[data-city-coins]'),
      powers: this.backdrop.querySelectorAll<HTMLElement>('[data-city-power]'),
      district: this.backdrop.querySelector<HTMLElement>('[data-city-district]')!,
      combo: this.backdrop.querySelector<HTMLElement>('[data-city-combo]')!,
      alert: this.backdrop.querySelector<HTMLElement>('[data-city-alert]'),
      milestone: this.backdrop.querySelector<HTMLProgressElement>('[data-city-progress]'),
      milestoneLabel: this.backdrop.querySelector<HTMLElement>('[data-city-target]'),
    };
    let lastHud = -Infinity;
    let lastDistrict = -1;
    let lastCombo = 0;
    let comboUntil = 0;
    this.cityLastTime = performance.now();
    const loop = (now: number) => {
      if (this.view !== 'city' || this.cityEngine !== engine || this.cityRenderer !== renderer) return;
      const dt = Math.min(.05, Math.max(0, (now - this.cityLastTime) / 1000));
      this.cityLastTime = now;
      if (internet.online && !document.hidden && engine.status === 'playing') {
        const ev = engine.step(dt);
        if (ev.coinsCollected > 0) SoundManager.getInstance().playPuzzle('mouse');
        if (ev.powerUpCollected) SoundManager.getInstance().playPuzzle('rgb');
        if (ev.shieldUsed) SoundManager.getInstance().playPuzzle('cooling');
        if (this.cityHaptics && (ev.shieldUsed || ev.gameOver)) navigator.vibrate?.(45);
        if (ev.gameOver) {
          renderer.render(engine, 0);
          this.handleCityGameOver();
          return;
        }
        if (now - lastHud >= 90) {
          lastHud = now;
          if (hud.score) hud.score.textContent = String(engine.score);
          if (hud.distance) hud.distance.textContent = `${Math.floor(engine.distance)}m`;
          if (hud.coins) hud.coins.textContent = String(engine.coins);
          const district = districtIndex(engine.distance);
          const next = CITY_RUSH_MILESTONES.find(m => m.distance > engine.distance);
          if (hud.milestone && hud.milestoneLabel) {
            hud.milestone.hidden = !next;
            if (next) {
              hud.milestone.max = next.distance;
              hud.milestone.value = engine.distance;
            }
            const label = next ? next.distance + ' m' : 'Endless Run';
            if (hud.milestoneLabel.textContent !== label) hud.milestoneLabel.textContent = label;
          }
          if (district !== lastDistrict) {
            hud.district.textContent = DISTRICTS[district].name;
            if (lastDistrict >= 0) SoundManager.getInstance().playPuzzle('reward');
            lastDistrict = district;
          }
          if (engine.combo !== lastCombo) {
            lastCombo = engine.combo;
            comboUntil = now + 900;
            hud.combo.textContent = 'Combo ×' + lastCombo;
          }
          hud.combo.hidden = !engine.combo || now >= comboUntil;
          for (const badge of hud.powers) {
            const remaining = engine.activePowerUps[badge.dataset.cityPower as PowerUpKind];
            badge.hidden = !remaining;
            if (remaining) {
              badge.querySelector('progress')!.value = remaining;
              badge.querySelector('b')!.textContent = Math.ceil(remaining) + 's';
            }
          }
          if (hud.alert && this.cityHints) {
            const hazard = engine.obstacles.find((entry) => entry.active && entry.lane === engine.lane && entry.z < -.9 && entry.z > -Math.max(16, engine.speed * 1.1));
            if (!hazard || hud.alert.dataset.hazard !== String(hazard.id)) {
              hud.alert.hidden = true;
              delete hud.alert.dataset.hazard;
            }
            if (hazard && this.cityHints.delete(hazardAction(hazard.kind))) {
              const icon = hazardAction(hazard.kind);
              hud.alert.dataset.hazard = String(hazard.id);
              hud.alert.innerHTML = this.cityIcon(icon) + icon.replace('-', ' ');
              hud.alert.hidden = false;
            }
          }
        }
        renderer.render(engine, dt);
      } else if (!document.hidden && renderer.needsRender) {
        renderer.render(engine, 0);
      }
      this.cityRafId = requestAnimationFrame(loop);
    };
    this.cityRafId = requestAnimationFrame(loop);
  }

  private handleCityGameOver(): void {
    if (!this.cityEngine) return;
    SoundManager.getInstance().playPuzzle('invalid');
    this.system.consumeLife('game_03', 'collision', this.cityAttemptId);
    const dist = Math.floor(this.cityEngine.distance);
    const score = this.cityEngine.score;
    const completed = this.system.state.miniGames?.game_03?.completedLevels ?? [];
    const unlockedMilestone = [...CITY_RUSH_MILESTONES].reverse().find(
      (m) => dist >= m.distance && !completed.includes(m.id)
    );
    const bonusDiamonds = dist >= 100 ? 1 : 0;
    if (unlockedMilestone) {
      this.system.recordMiniGameResult('game_03', {
        completedLevel: unlockedMilestone.id,
        score,
        distance: dist,
        diamonds: unlockedMilestone.diamonds,
        sessionWon: true,
      });
      this.cityRewarded = {
        partName: '+10 Game Lab Pass XP',
        detail: `${unlockedMilestone.distance}m milestone cleared`,
        diamonds: unlockedMilestone.diamonds,
      };
      SoundManager.getInstance().playPuzzle('reward');
    } else {
      this.system.recordMiniGameResult('game_03', {
        score,
        distance: dist,
        diamonds: bonusDiamonds || undefined,
        sessionWon: dist >= 100,
      });
      this.cityRewarded = bonusDiamonds
        ? { partName: dist >= 150 ? '+1 Game Lab Pass XP' : 'Distance Run Bonus', detail: `${dist}m survived`, diamonds: bonusDiamonds }
        : null;
    }
    this.render();
  }

  private cityIcon(name: string): string {
    return `<img src="/assets/city-rush/icons/${name}.png" alt="" draggable="false">`;
  }

  private cityContent(): string {
    if (!this.cityEngine) this.startCityRush();
    const eng = this.cityEngine!;
    const bestScore = Math.max(eng.score, this.system.state.miniGames?.game_03?.bestScore ?? 0);
    const completed = this.system.state.miniGames?.game_03?.completedLevels ?? [];
    const target = CITY_RUSH_MILESTONES.find(m => !completed.includes(m.id));
    const checkpoint = CITY_RUSH_MILESTONES.find(m => m.distance > eng.distance);
    return `<div class="city-stage" data-lane="${eng.lane}">
      <canvas class="city-canvas" aria-label="City Rush street"></canvas>
      <div class="city-hud">
        ${renderGameHUD([
      { label: 'Score', value: eng.score, accent: 'cyan', dataAttr: 'data-city-score' },
      { label: 'Distance', value: `${Math.floor(eng.distance)}m`, accent: 'green', dataAttr: 'data-city-dist' },
      { label: 'Coins', value: eng.coins, accent: 'gold', dataAttr: 'data-city-coins' },
    ])}
        <div class="city-powers">${(Object.keys(eng.activePowerUps) as PowerUpKind[]).map(kind =>
          `<span class="city-pu-badge" data-city-power="${kind}" title="${POWER_ICONS[kind]}" hidden>
          ${this.cityIcon(POWER_ICONS[kind])}<b></b><progress max="${CITY_RUSH_CONFIG.powerUpDurations[kind]}"></progress></span>`).join('')}</div>
        <div class="city-progress"><b data-city-district>${DISTRICTS[districtIndex(eng.distance)].name}</b>
        <label class="city-milestone">${this.cityIcon('checkpoint')}<span data-city-target>${checkpoint ? checkpoint.distance + ' m' : 'Endless Run'}</span>
          <progress data-city-progress value="${Math.floor(eng.distance)}" max="${checkpoint?.distance ?? 2500}" ${checkpoint ? '' : 'hidden'}></progress></label></div>
        ${eng.status === 'playing' ? `<button class="city-pause-button" data-action="city-pause" aria-label="Pause">${this.cityIcon('pause')}</button>` : ''}
      </div>
      <span class="city-combo" data-city-combo hidden></span>
      <span class="city-warning" data-city-alert hidden></span>
      ${eng.status === 'playing' ? `<div class="city-control-pad" aria-label="Runner controls">
        <button type="button" data-city-control="left" aria-label="Move left">${this.cityIcon('move-left')}</button>
        <button type="button" data-city-control="right" aria-label="Move right">${this.cityIcon('move-right')}</button>
        <button type="button" data-city-control="jump" aria-label="Jump">${this.cityIcon('jump')}</button>
        <button type="button" data-city-control="slide" aria-label="Slide">${this.cityIcon('slide')}</button>
      </div>` : ''}
      <div class="city-render-error">City Rush needs WebGL to show the street.</div>
      ${eng.status === 'paused' ? `<div class="snake-overlay" role="dialog" aria-label="Game paused">
        <div class="snake-overlay-card"><h3>${this.cityStarted ? 'Run Paused' : 'Ready to Run?'}</h3>
        ${this.cityStarted ? '' : `<p>Best score ${bestScore.toLocaleString()} · ${completed.length}/7 milestones cleared</p>`}
        <div class="city-resources">${this.renderLivesPill()}${arcadeIcon('gem')}${this.system.state.diamonds}</div>
        ${this.cityStarted ? '' : `<div class="city-districts">${DISTRICTS.map((d, i) =>
          `<figure><img src="/assets/city-rush/art/${d.id}.png" alt=""><figcaption>${d.name} · ${i ? CITY_RUSH_MILESTONES[i - 1].distance : 0} m</figcaption></figure>`).join('')}</div>`}
        <p>${this.cityStarted ? `${Math.floor(eng.distance)}m · ${eng.coins} coins` : 'Swipe or use the arrow keys. Jump over barriers, slide under signs, and change lanes to dodge cars.'}</p>
        <p class="city-render-error">City Rush needs WebGL to show the street.</p>
        <div class="snake-overlay-actions">
          <button type="button" class="workshop-primary arcade-tile-btn city-run-button" data-action="${this.cityStarted ? 'city-pause' : 'city-start'}">${this.cityStarted ? 'Resume' : 'Start Run'}</button>
          ${this.cityStarted ? '<button type="button" class="workshop-secondary" data-action="city-restart">Restart Run</button>' : ''}
          <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
          <button type="button" class="workshop-secondary" data-action="city-mute">${SoundManager.getInstance().isMuted ? 'Unmute' : 'Mute'}</button>
          <button type="button" class="workshop-secondary" data-action="city-haptics" aria-pressed="${this.cityHaptics}">Haptics</button>
        </div></div></div>` : ''}
      ${eng.status === 'gameover' ? `<div class="snake-overlay" role="status">
        <div class="snake-overlay-card">
          <img class="city-result-art" src="/assets/city-rush/art/run-complete-art.png" alt="">
          <span class="workshop-eyebrow">${this.cityIcon('trophy')} RUN COMPLETE</span>
          <h3>Game Over</h3>
          <div class="arcade-info-meta">
            <div><span>Final Score</span><strong>${eng.score}</strong></div>
            <div><span>Distance</span><strong>${Math.floor(eng.distance)}m</strong></div>
            <div><span>Coins</span><strong>${eng.coins}</strong></div>
            <div><span>Best Score</span><strong>${bestScore}</strong></div>
            <div><span>Best Combo</span><strong>×${eng.bestCombo}</strong></div>
            <div><span>Next Milestone</span><strong>${target ? target.distance + ' m' : 'All cleared'}</strong></div>
          </div>
          ${this.cityRewarded ? renderRewardReveal(this.cityRewarded.partName, `${this.cityRewarded.detail} · +💎${this.cityRewarded.diamonds}`, 'REWARD') : ''}
          <div class="snake-overlay-actions">
            <button type="button" class="workshop-primary arcade-tile-btn" data-action="city-restart">Play Again</button>
            ${this.cityRewarded ? `<button type="button" class="workshop-secondary" data-action="inventory">Open Inventory</button>` : ''}
            <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
          </div>
        </div>
      </div>` : ''}
    </div>`;
  }

  private stopCookingTimer(): void {
    if (this.cookingTimerId !== null) {
      clearInterval(this.cookingTimerId);
      this.cookingTimerId = null;
    }
    if (this.cookingRenderer) {
      this.cookingRenderer.dispose();
      this.cookingRenderer = null;
    }
    this.cookingCanvas = null;
  }

  private mountCookingCanvas(): void {
    const canvas = this.backdrop.querySelector<HTMLCanvasElement>('.cook-3d-canvas');
    if (!this.cookingEngine) return;
    this.cookingCounterSignature = '';
    this.updateCookingHud();
    if (!canvas) return;
    if (this.cookingCanvas && this.cookingRenderer) {
      canvas.replaceWith(this.cookingCanvas);
      this.cookingRenderer.resize();
      return;
    }
    if (this.cookingEngine.status === 'won' || this.cookingEngine.status === 'lost') return;
    if (!this.cookingCanvas) {
      this.cookingCanvas = canvas;
      try {
        this.cookingRenderer = new CookingSceneRenderer(canvas, this.cookingEngine);
        this.cookingRenderer.onInteract = (action) => this.handleCookingInteract(action);
      } catch {
        canvas.hidden = true;
        this.backdrop.querySelector<HTMLElement>('.cook-scene-fallback')!.hidden = false;
      }
    } else {
      canvas.hidden = true;
      this.backdrop.querySelector<HTMLElement>('.cook-scene-fallback')!.hidden = false;
    }
  }

  private handleCookingInteract(action: CookingInteraction): void {
    if (!this.cookingEngine || this.cookingEngine.status !== 'playing') return;
    const eng = this.cookingEngine;
    if (action.type === 'ingredient') {
      eng.toggleIngredient(action.id);
      this.message = '';
      SoundManager.getInstance().playPuzzle('select');
    } else if (action.type === 'trash') {
      eng.clearIngredients();
      this.message = '';
      SoundManager.getInstance().playPuzzle('mouse');
    } else if (action.type === 'stove' || action.type === 'board') {
      const res = eng.startCooking();
      this.message = res.valid ? '' : res.message;
      SoundManager.getInstance().playPuzzle(res.valid ? 'cpu' : 'invalid');
    } else if (action.type === 'customer') {
      const cust = eng.customers.find((c) => c.id === action.customerId);
      if (cust?.state === 'ready') {
        const res = eng.serve(cust.id);
        this.message = res.message;
        SoundManager.getInstance().playPuzzle(res.valid ? 'match' : 'invalid');
        if ((eng.status as string) === 'won') { this.finishCookingSession(); return; }
      } else {
        eng.selectCustomer(action.customerId);
        if (cust) this.message = '';
        SoundManager.getInstance().playPuzzle('select');
      }
    } else if (action.type === 'serve') {
      const ready = eng.customers.find((c) => c.state === 'ready');
      if (!ready) {
        this.message = 'No dish ready to serve yet!';
        SoundManager.getInstance().playPuzzle('invalid');
      } else {
        const res = eng.serve(ready.id);
        this.message = res.message;
        SoundManager.getInstance().playPuzzle(res.valid ? 'match' : 'invalid');
        if ((eng.status as string) === 'won') { this.finishCookingSession(); return; }
      }
    }
    this.updateCookingHud();
  }

  private updateCookingHud(): void {
    if (!this.cookingEngine) return;
    const eng = this.cookingEngine;
    const ordEl = this.backdrop.querySelector<HTMLElement>('[data-cook-orders]');
    const scoreEl = this.backdrop.querySelector<HTMLElement>('[data-cook-score]');
    const msgEl = this.backdrop.querySelector<HTMLElement>('[data-cook-status]');
    const counter = this.backdrop.querySelector<HTMLElement>('[data-cook-counter]');
    const signature = `${eng.status}:${eng.selectedCustomerId}:${eng.selectedIngredients.join(',')}:${eng.customers.map((order) => `${order.id}:${order.state}`).join('|')}`;
    if (counter && signature !== this.cookingCounterSignature) {
      const focus = document.activeElement instanceof HTMLButtonElement && counter.contains(document.activeElement)
        ? Array.from(document.activeElement.attributes).find((attr) => attr.name.startsWith('data-')) : undefined;
      this.cookingCounterSignature = signature;
      counter.innerHTML = renderCookingCounter(eng);
      if (focus) counter.querySelector<HTMLElement>(`[${focus.name}="${CSS.escape(focus.value)}"]`)?.focus({ preventScroll: true });
    }
    if (SHOW_PROGRESS_BARS) {
      for (const order of eng.customers) {
        const patience = counter?.querySelector<HTMLProgressElement>(`[data-cook-patience="${order.id}"]`);
        if (patience) {
          patience.value = order.patience;
          patience.classList.toggle('cook-patience-low', order.patience < order.maxPatience * .35);
        }
        const prep = counter?.querySelector<HTMLProgressElement>(`[data-cook-prep="${order.id}"]`);
        if (prep) prep.value = order.prepTotal - order.prepRemaining;
      }
    }
    if (ordEl) ordEl.textContent = `${eng.completed} / ${eng.level.targetOrders}`;
    if (scoreEl) scoreEl.textContent = String(eng.score);
    const missed = this.backdrop.querySelector<HTMLElement>('[data-cook-missed]');
    if (missed) missed.textContent = `${eng.missed} / ${eng.level.maxMissed}`;
    if (msgEl && msgEl.textContent !== this.message) msgEl.textContent = this.message;
  }

  private startCookingLevel(levelNumber: number): void {
    this.stopCookingTimer();
    const level = getCookingLevel(levelNumber);
    this.cookingEngine = new CookingEngine(level);
    this.cookingAttemptId = crypto.randomUUID();
    this.cookingRewarded = null;
    this.cookingCameraOpen = false;
    this.message = '';
    this.cookingTimerId = window.setInterval(() => {
      if (!internet.online || document.hidden || !this.isOpen || this.view !== 'cooking' || !this.cookingEngine) return;
      if (this.cookingEngine.status !== 'playing') return;
      const ev = this.cookingEngine.step(0.1);
      if (ev.readyIds.length) {
        this.message = '';
        SoundManager.getInstance().playPuzzle('match');
      }
      if (ev.missedIds.length) {
        this.message = 'A customer left! Serve faster!';
        SoundManager.getInstance().playPuzzle('invalid');
      }
      if (ev.statusChanged && this.cookingEngine.missed > this.cookingEngine.level.maxMissed) {
        this.finishCookingSession();
        return;
      }
      this.updateCookingHud();
    }, 100);
  }

  private finishCookingSession(): void {
    if (!this.cookingEngine) return;
    this.cookingCameraOpen = false;
    this.stopCookingTimer();
    const eng = this.cookingEngine;
    const level = eng.level;
    if (eng.status === 'won') {
      const completed = this.system.state.miniGames?.game_04?.completedLevels ?? [];
      const firstClear = !completed.includes(level.number);
      const diamonds = firstClear ? level.rewardDiamonds : 1;
      this.system.recordMiniGameResult('game_04', {
        completedLevel: level.number,
        score: eng.score,
        diamonds,
        sessionWon: true,
      });
      this.cookingRewarded = {
        partName: firstClear ? '+10 Game Lab Pass XP' : '+1 Game Lab Pass XP',
        detail: firstClear ? 'First clear' : 'Replay clear',
        diamonds,
      };
      SoundManager.getInstance().playPuzzle('reward');
    } else if (eng.status === 'lost') {
      this.system.consumeLife('game_04', 'missed_orders', this.cookingAttemptId);
      this.system.recordMiniGameResult('game_04', { score: eng.score, sessionWon: false });
      SoundManager.getInstance().playPuzzle('invalid');
    }
    this.render();
  }

  private cookingContent(): string {
    const state = this.system.state;
    const unlockedMax = Math.min(COOKING_LEVELS.length, state.miniGames?.game_04?.currentLevel ?? 1);
    if (!this.cookingEngine) this.startCookingLevel(unlockedMax);
    const eng = this.cookingEngine!;
    const level = eng.level;
    const bestScore = Math.max(eng.score, state.miniGames?.game_04?.bestScore ?? 0);
    return `<div class="cook-service">
      <div class="cook-kitchen-metrics">
        ${renderGameHUD([
      { label: 'Shift', value: `${level.number} · ${level.name}`, accent: 'gold' },
      { label: 'Orders', value: `${eng.completed} / ${level.targetOrders}`, accent: 'green', dataAttr: 'data-cook-orders' },
      { label: 'Score', value: eng.score, accent: 'cyan', dataAttr: 'data-cook-score' },
      { label: 'Missed', value: `${eng.missed} / ${level.maxMissed}`, accent: 'purple', dataAttr: 'data-cook-missed' },
    ])}
      </div>
      <div class="cook-counter-panel" data-cook-counter></div>
      ${eng.status === 'playing' || eng.status === 'paused' ? `<button class="workshop-secondary cook-camera-toggle" data-action="cook-camera" aria-expanded="${this.cookingCameraOpen}">Kitchen camera</button>` : ''}
      ${this.cookingCameraOpen ? `<div class="cook-3d-stage"><canvas class="cook-3d-canvas" aria-label="Interactive kitchen"></canvas>
        <p class="cook-scene-fallback" hidden>Use the order tickets and prep board to cook.</p></div>` : ''}
      <div class="cook-counter-feedback" data-cook-status role="status">${escapeHtml(this.message)}</div>
      ${eng.status === 'paused' ? `<div class="snake-overlay" role="dialog" aria-label="Game paused">
        <div class="snake-overlay-card"><h3>Kitchen Paused</h3><p>Shift ${level.number} · ${escapeHtml(level.name)}</p>
        <div class="snake-overlay-actions">
          <button type="button" class="workshop-primary arcade-tile-btn" data-action="cooking-pause">Resume</button>
          <button type="button" class="workshop-secondary" data-action="cooking-restart">Restart Shift</button>
          <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
        </div></div></div>` : ''}
      ${eng.status === 'won' || eng.status === 'lost' ? `<div class="snake-overlay" role="status">
        <div class="snake-overlay-card">
          <span class="workshop-eyebrow">${eng.status === 'won' ? 'SHIFT COMPLETE' : 'TOO MANY MISSED ORDERS'}</span>
          <h3>${eng.status === 'won' ? 'Kitchen Mastered!' : 'Customers Left!'}</h3>
          <div class="arcade-info-meta">
            <div><span>Completed</span><strong>${eng.completed} / ${level.targetOrders}</strong></div>
            <div><span>Missed</span><strong>${eng.missed}</strong></div>
            <div><span>Satisfaction</span><strong>${eng.satisfaction}%</strong></div>
            <div><span>Score</span><strong>${eng.score} (Best: ${bestScore})</strong></div>
          </div>
          ${this.cookingRewarded ? renderRewardReveal(this.cookingRewarded.partName, `${this.cookingRewarded.detail} · +💎${this.cookingRewarded.diamonds}`, 'REWARD') : ''}
          <div class="snake-overlay-actions">
            ${eng.status === 'won' && level.number < COOKING_LEVELS.length ? `<button type="button" class="workshop-primary arcade-tile-btn" data-action="cooking-next">Next Shift →</button>` : ''}
            <button type="button" class="${eng.status === 'lost' ? 'workshop-primary arcade-tile-btn' : 'workshop-secondary'}" data-action="cooking-restart">${eng.status === 'lost' ? 'Retry Shift' : 'Play Again'}</button>
            ${eng.status === 'won' ? `<button type="button" class="workshop-secondary" data-action="inventory">Open Inventory</button>` : ''}
            <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
          </div>
        </div>
      </div>` : ''}
    </div>`;
  }

  private startSnakeLevel(levelNumber: number): void {
    const level = getSnakeLevel(levelNumber);
    this.snakeBoard = new SnakeBoard(level);
    this.snakeAttemptId = crypto.randomUUID();
    this.snakeSelectedId = null;
    this.snakePaused = false;
    this.snakeBlockedId = null;
    this.snakeAnimating = false;
    this.snakeRewarded = null;
    this.message = 'Tap a snake to send it in the direction it faces.';
  }

  private async executeSnakeMove(snakeId: string): Promise<void> {
    const board = this.snakeBoard;
    if (!board || this.snakePaused || this.snakeAnimating || board.status !== 'playing') return;
    const snake = board.snakes.find((entry) => entry.id === snakeId);
    if (!snake) return;
    const preview = board.previewMove(snakeId);
    this.snakeSelectedId = snakeId;
    this.snakeBlockedId = preview.valid ? null : snakeId;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const figure = this.backdrop.querySelector<SVGGElement>(`[data-snake-svg="${snakeId}"]`);
    SoundManager.getInstance().playPuzzle(preview.escapes ? 'line' : preview.valid ? 'select' : 'invalid');

    if (!reduced && figure) {
      this.snakeAnimating = true;
      const paths = figure.querySelectorAll<SVGPathElement>('[data-snake-body]');
      const head = figure.querySelector<SVGGElement>('[data-snake-head]')!;
      const travel = preview.valid ? preview.steps + (preview.escapes ? snake.cells.length - .35 : 0) : preview.steps + .18;
      const duration = preview.valid ? Math.min(480, 110 + travel * 27) : Math.min(420, 145 + travel * 52);
      const motion = createSnakeMotion(snake, travel);
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          if (this.view !== 'snake' || this.snakeBoard !== board || !figure.isConnected) { resolve(); return; }
          const t = Math.max(0, Math.min(1, (now - start) / duration));
          const advance = preview.valid ? t * t * (3 - 2 * t) : Math.sin(Math.PI * t);
          const pose = motion(travel * advance);
          for (const path of paths) path.setAttribute('d', pose.path);
          head.setAttribute('transform', pose.head);
          if (preview.escapes) figure.style.opacity = String(Math.min(1, (1 - t) * 5));
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      if (this.view !== 'snake' || this.snakeBoard !== board) return;
      this.snakeAnimating = false;
      if (!figure.isConnected) return;
    }

    if (!internet.online) await internet.wait();
    if (this.view !== 'snake' || this.snakeBoard !== board) return;
    const prevCompleted = this.system.state.miniGames?.game_02?.completedLevels ?? [];
    const res = board.move(snakeId);
    this.snakeSelectedId = res.escaped ? null : snakeId;
    this.message = res.message;

    if (res.status === 'won') {
      const level = board.level;
      const firstClear = !prevCompleted.includes(level.number);
      const score = Math.max(100, (MAX_SNAKE_COLLISIONS - board.collisions + 1) * 150 + level.number * 50);
      const diamonds = firstClear ? level.rewardDiamonds : 1;
      this.system.recordMiniGameResult('game_02', {
        completedLevel: level.number,
        score,
        diamonds,
        sessionWon: true,
      });
      this.snakeRewarded = {
        partName: firstClear ? '+10 Game Lab Pass XP' : '+1 Game Lab Pass XP',
        detail: firstClear ? 'First clear' : 'Replay clear',
        diamonds,
        firstClear,
        score,
      };
      SoundManager.getInstance().playPuzzle('reward');
    } else if (res.status === 'lost') {
      this.system.consumeLife('game_02', preview.valid ? 'moves' : 'collisions', this.snakeAttemptId);
      SoundManager.getInstance().playPuzzle('invalid');
    }
    const restoreFocus = document.activeElement instanceof HTMLElement && !!document.activeElement.dataset.snakeId;
    this.render();
    if (restoreFocus && board.status === 'playing') {
      const next = this.backdrop.querySelector<HTMLElement>(`[data-snake-id="${snakeId}"][tabindex="0"]`) ??
        this.backdrop.querySelector<HTMLElement>('[data-snake-id][tabindex="0"]');
      next?.focus({ preventScroll: true });
    }
  }

  private snakeContent(): string {
    const state = this.system.state;
    const progress = state.miniGames?.game_02;
    const unlockedMax = Math.min(SNAKE_LEVELS.length, progress?.currentLevel ?? 1);
    if (!this.snakeBoard) this.startSnakeLevel(unlockedMax);
    const board = this.snakeBoard!;
    const level = board.level;

    const cellMap = new Map<string, { snakeId: string; dir: string; head: boolean }>();
    for (const snake of board.snakes) {
      snake.cells.forEach(([r, c], index) => {
        cellMap.set(`${r},${c}`, { snakeId: snake.id, dir: snake.direction, head: index === 0 });
      });
    }

    const cellsHtml: string[] = [];
    for (let r = 0; r < level.height; r++) {
      for (let c = 0; c < level.width; c++) {
        const k = `${r},${c}`;
        const occ = cellMap.get(k);
        if (occ) {
          cellsHtml.push(`<button type="button" class="snake-cell snake-hit" tabindex="${occ.head ? 0 : -1}" data-snake-id="${occ.snakeId}" aria-label="Move snake ${occ.snakeId} ${occ.dir}" ${board.status !== 'playing' || this.snakePaused ? 'disabled' : ''}></button>`);
        } else {
          cellsHtml.push('<div class="snake-cell snake-empty" aria-hidden="true"></div>');
        }
      }
    }

    const snakesSvg = board.snakes.map((snake) => renderSnake(snake, this.snakeBlockedId === snake.id)).join('');

    return `<div class="snake-topbar">
      <div class="snake-level-meta">
        <span class="snake-diff-badge diff-${level.difficulty}">${level.difficulty.toUpperCase()}</span>
        <strong>Level ${level.number}: ${escapeHtml(level.name)}</strong>
      </div>
      ${renderGameHUD([
      { label: 'Collisions', value: `${board.collisions} / ${MAX_SNAKE_COLLISIONS}`, accent: board.collisions >= MAX_SNAKE_COLLISIONS ? 'purple' : 'cyan' },
      { label: 'Escaped', value: `${board.escapedIds.length} / ${level.snakes.length}`, accent: 'green' },
    ])}
      <label class="snake-level-select">Level <select id="snake-level-picker" aria-label="Select Snake Escape level">
        ${SNAKE_LEVELS.filter((l) => l.number <= unlockedMax).map((l) => `<option value="${l.number}" ${l.number === level.number ? 'selected' : ''}>${l.number} · ${l.name}</option>`).join('')}
      </select></label>
    </div>
    <div class="snake-stage">
      <div class="snake-board-viewport"><div class="snake-board-wrap">
        <div class="snake-board" style="grid-template-columns:repeat(${level.width}, minmax(0, 1fr))" role="grid" aria-label="Snake Escape board">
          ${cellsHtml.join('')}
        </div>
        <svg class="snake-svg-layer" viewBox="0 0 ${level.width * 100} ${level.height * 100}" width="${level.width * 100}" height="${level.height * 100}" aria-hidden="true">
          ${snakesSvg}
        </svg>
      </div></div>
      <p class="puzzle-status snake-feedback" role="status">${escapeHtml(this.message)}</p>
      ${this.snakePaused ? `<div class="snake-overlay" role="dialog" aria-label="Game paused">
        <div class="snake-overlay-card"><h3>Game Paused</h3><p>Level ${level.number} · ${escapeHtml(level.name)}</p>
        <div class="snake-overlay-actions">
          <button type="button" class="workshop-primary arcade-tile-btn" data-action="snake-pause">Resume</button>
          <button type="button" class="workshop-secondary" data-action="snake-restart">Restart Level</button>
          <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
        </div></div></div>` : ''}
      ${board.status !== 'playing' ? `<div class="snake-overlay" role="status">
        <div class="snake-overlay-card">
          <span class="workshop-eyebrow">${board.status === 'won' ? 'CLUSTER CLEARED' : 'TOO MANY COLLISIONS'}</span>
          <h3>${board.status === 'won' ? 'All Snakes Escaped!' : 'Too Many Collisions!'}</h3>
          ${this.snakeRewarded ? renderRewardReveal(this.snakeRewarded.partName, `${this.snakeRewarded.detail} · +💎${this.snakeRewarded.diamonds}`, `SCORE ${this.snakeRewarded.score}`) : `<p>Free the snakes with open lanes first, then come back to the blocked ones.</p>`}
          <div class="snake-overlay-actions">
            ${board.status === 'won' && level.number < SNAKE_LEVELS.length ? `<button type="button" class="workshop-primary arcade-tile-btn" data-action="snake-next">Next Level →</button>` : ''}
            <button type="button" class="${board.status === 'lost' ? 'workshop-primary arcade-tile-btn' : 'workshop-secondary'}" data-action="snake-restart">${board.status === 'lost' ? 'Retry Level' : 'Replay'}</button>
            ${board.status === 'won' ? `<button type="button" class="workshop-secondary" data-action="inventory">Open Inventory</button>` : ''}
            <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
          </div>
        </div>
      </div>` : ''}
    </div>`;
  }

  private puzzleContent(): string {
    const state = this.system.state, session = state.session;
    if (this.showMap) return this.campaignContent();
    if (!session) return `<div class="puzzle-welcome"><div class="workshop-hero-chip">CPU</div><span class="workshop-eyebrow">MATCH. COLLECT. CONNECT.</span>
      <h3>Your next upgrade starts here.</h3><p>Your first five Game Lab wins each award a random PC part. Higher tiers unlock with progression. Parts are saved in Inventory.</p><p>Match three hardware tiles. Finish the objective before moves run out to earn Pass XP and ${WIN_DIAMONDS} diamonds on first clear. Replays pay 1 diamond up to five times daily.</p>
      <div class="puzzle-feature-row"><span>7 × 7 circuits</span><span>100 levels</span><span>30 hardware parts</span></div>
      <button class="workshop-primary" data-action="start">Start Puzzle 1 →</button>
      <p class="workshop-muted">First clears earn 10 Pass XP. Replays earn 1 Pass XP.</p></div>`;
    const level = getLevel(session.level);
    const playing = session.status === 'playing';
    const unlocked = session.passRewardPartId ? getPart(session.passRewardPartId) : null;
    const remaining = session.board.cells.filter((cell) => cell.obstacle !== 'none').length;
    const hazard = session.board.hazardKind ?? session.board.cells.find((cell) => cell.obstacle !== 'none')?.obstacle ?? level.obstacle;
    return `
      <div class="puzzle-build-heading"><span>BUILD ${Math.ceil(level.number / 10).toString().padStart(2, '0')} · ${BUILD_PATHS[Math.floor((level.number - 1) / 10)].name}</span><b>${level.buildPart}</b></div>
      <div class="puzzle-layout"><aside class="puzzle-objectives"><span class="workshop-eyebrow">LEVEL ${level.number} / 100</span><h3>${level.name}</h3>
      <div class="objective-card"><span>Collect ${PIECE_LABELS[level.target]} tiles</span><strong data-objective>${Math.min(session.collected, level.targetCount)} <small>/ ${level.targetCount}</small></strong>
      <progress value="${Math.min(session.collected, level.targetCount)}" max="${level.targetCount}"></progress></div>
      <div class="puzzle-metrics"><div><span>Moves left</span><strong data-moves>${session.movesLeft}</strong></div><div><span>Score</span><strong>${session.score.toLocaleString()}</strong></div></div>
      <div class="hazard-info"><b>${hazard === 'none' ? 'No hazards' : `${remaining} ${hazard} tiles left`}</b><p>${{
        none: 'Collect the target tiles to finish.', dust: 'Clear a match on dusty tiles to clean them.', heat: 'Match over hot tiles, or use Cooling Wave.',
        cable: 'Locked tiles cannot swap. Match beside them to clear cables.', virus: 'Match on or beside viruses. They spread every third move.'
      }[hazard]}</p>${session.board.virusPauseTurns ? `<strong class="hazard-pause">❄ Hazards paused · ${session.board.virusPauseTurns} moves</strong>` : ''}</div>
      <details class="puzzle-tip"><summary>Build tip</summary><p>${level.tip}</p><small>First clear: +1 ${LIFELINES[level.rewardBooster].name}</small></details>
      <button class="workshop-secondary hint-btn" data-action="hint" ${!playing ? 'disabled' : ''}>Show a possible move</button></aside>
      <div class="puzzle-board-wrap">${this.booster ? `<div class="lifeline-selected-banner" data-selected-lifeline="${this.booster}"><strong>${LIFELINES[this.booster].name} selected</strong><span>${this.booster === 'mouse' && this.selected !== null ? 'Choose the destination tile.' : LIFELINES[this.booster].instruction}</span><button data-action="cancel-booster" aria-label="Cancel lifeline">✕</button></div>` : ''}
      <div class="puzzle-board-viewport">${this.boardContent(playing)}</div><p class="puzzle-status" role="status">${escapeHtml(this.message || 'Tap two neighbors or swipe. Match 4 for a blaster; 5 for an RGB core.')}</p></div>
      ${this.lifelinesContent(playing)}</div>
      ${session.status !== 'playing' && !this.busy ? `<div class="game-lab-result-overlay" role="dialog" aria-label="Puzzle results"><div class="puzzle-result ${session.status === 'won' ? 'result-win' : 'result-loss'}" role="status">
      ${unlocked ? partArtwork(unlocked) : ''}<div><span class="workshop-eyebrow">${session.status === 'won' ? 'CIRCUIT COMPLETE' : 'OUT OF MOVES'}</span><h3>${session.status === 'won' ? unlocked ? `${unlocked.name} unlocked!` : 'Pass progress saved!' : 'One more route. You can do this.'}</h3>
      <p>${session.status === 'won' ? `Game Lab Pass advanced · +${session.diamondReward ?? WIN_DIAMONDS} diamonds. This reward is already saved.` : 'No Pass XP awarded. Retry this level to keep progressing.'}</p><p class="puzzle-completion-tip">${session.status === 'won' ? level.tip : ''}</p></div>
      ${session.status === 'won' ? `<div class="result-actions"><button class="workshop-primary" data-action="next">${session.level === 100 ? 'Play Again' : 'Next Puzzle →'}</button>
      <button class="workshop-secondary" data-action="inventory">Open Inventory</button>
      <label class="replay-label">Replay level <select id="replay-level" aria-label="Replay level">${PUZZLE_LEVELS.filter((entry) => entry.number <= state.highestUnlocked).map((entry) => `<option value="${entry.number}">${entry.number}</option>`).join('')}</select></label><button class="workshop-secondary" data-action="replay">Play</button></div>`
          : '<button class="workshop-primary" data-action="retry">Retry puzzle</button>'}</div></div>` : ''}`;
  }

  private lifelinesContent(playing: boolean): string {
    const state = this.system.state;
    return `<aside class="puzzle-lifelines" aria-label="Lifeline bay"><div class="lifeline-heading"><span class="workshop-eyebrow">LIFELINE BAY</span><strong>Power systems</strong></div>
      <div class="lifeline-charge" role="meter" aria-label="Lifeline charge" aria-valuenow="${state.charge}" aria-valuemin="0" aria-valuemax="6"><span>Match charge <b data-charge>${state.charge}/6</b></span><i><b style="width:${state.charge / 6 * 100}%"></b></i><small>Combos charge faster · next: ${LIFELINES[(['mouse', 'cpu', 'cooling', 'gpu'] as const)[(state.lifelinesEarned ?? 0) % 4]].name}</small></div>
      <div class="lifeline-buttons">${(['gpu', 'cpu', 'mouse', 'cooling'] as const).map((kind) => `<button class="workshop-secondary lifeline-card ${this.booster === kind ? 'lifeline-active' : ''}" data-booster="${kind}" aria-pressed="${this.booster === kind}" ${!playing || this.busy || state.boosters[kind] <= 0 ? 'disabled' : ''} title="${LIFELINES[kind].instruction}">
      <span class="lifeline-device">${lifelineIcon(kind)}</span><span><strong>${LIFELINES[kind].name}</strong><small>${LIFELINES[kind].detail}</small></span><b data-booster-count="${kind}">×${state.boosters[kind]}</b></button>`).join('')}</div><small class="lifeline-note">No moves spent. Earn charges from matches and first clears.</small></aside>`;
  }

  private boardContent(playing: boolean): string {
    const cells = this.visualCells ?? this.system.state.session!.board.cells;
    return `<div class="puzzle-board ${this.busy ? 'board-resolving' : ''} ${this.booster ? `targeting-${this.booster}` : ''} phase-${this.phase} effect-${this.effect ?? 'none'}" data-animation-phase="${this.phase}" role="grid" aria-label="Hardware match-three board" aria-busy="${this.busy}">
      ${cells.map((cell, index) => {
      const falling = this.phase === 'drop' ? this.animationStep?.falling.find((item) => item.toRow * 7 + item.column === index) : undefined;
      const moving = falling && falling.toRow !== falling.fromRow;
      const pairIndex = this.swapPair.indexOf(index), other = this.swapPair[1 - pairIndex];
      const swap = this.phase === 'swap' && pairIndex >= 0 ? `--swap-x:${other % 7 - index % 7};--swap-y:${Math.floor(other / 7) - Math.floor(index / 7)};` : '';
      return `<button role="gridcell" class="puzzle-tile tile-${cell.piece} hazard-${cell.obstacle} special-${cell.special} ${this.selected === index ? 'tile-selected' : ''} ${this.hint.includes(index) ? 'tile-hint' : ''} ${this.effectTargets.includes(index) ? 'effect-target' : ''} ${this.animationStep?.cleared.includes(index) ? 'match-target' : ''} ${moving ? 'falling-tile' : ''} ${swap ? 'swapping-tile' : ''}"
        data-cell="${index}" data-piece="${cell.piece}" style="grid-row:${Math.floor(index / 7) + 1};grid-column:${index % 7 + 1};--hit-order:${Math.max(0, this.effectTargets.indexOf(index))};${swap}${moving ? `--fall-rows:${falling.toRow - falling.fromRow};--fall-delay:${falling.column * 8}ms;` : ''}" aria-label="Row ${Math.floor(index / 7) + 1} column ${index % 7 + 1} ${PIECE_LABELS[cell.piece]}${cell.special !== 'none' ? ` ${cell.special === 'line' ? 'line blaster' : 'RGB core'} special` : ''}${cell.obstacle !== 'none' ? ` ${cell.obstacle}` : ''}" aria-selected="${this.selected === index}" ${!playing || this.busy ? 'disabled' : ''}>
        ${partIcon(cell.piece)}${cell.special !== 'none' ? `<span class="tile-special">${cell.special === 'rgb' ? 'RGB' : '✛'}</span>` : ''}
        ${cell.obstacle !== 'none' ? '<span class="tile-hazard" aria-hidden="true"><i></i></span>' : ''}</button>`;
    }).join('')}
      ${this.phase === 'special' ? (this.animationStep?.activations ?? []).map((activation) => activation.kind === 'line'
      ? `<span class="power-beam beam-row" aria-hidden="true" style="grid-row:${Math.floor(activation.origin / 7) + 1};grid-column:1/-1"></span><span class="power-beam beam-column" aria-hidden="true" style="grid-column:${activation.origin % 7 + 1};grid-row:1/-1"></span>`
      : `<span class="rgb-burst" aria-hidden="true" style="grid-row:${Math.floor(activation.origin / 7) + 1};grid-column:${activation.origin % 7 + 1}">RGB</span>${activation.affected.map((index) => `<span class="rgb-hit" aria-hidden="true" style="grid-row:${Math.floor(index / 7) + 1};grid-column:${index % 7 + 1}"></span>`).join('')}`).join('') : ''}
      ${this.phase === 'charge' || this.phase === 'cooling' ? `<span class="booster-effect-label" data-booster-effect="${this.effect}">${this.effect ? LIFELINES[this.effect].name : ''}</span>` : ''}
      ${this.animationStep && this.phase === 'match' ? `<span class="cascade-badge">${this.animationStep.cascade > 1 ? `CASCADE ×${this.animationStep.cascade}` : this.animationStep.cascade === 1 ? 'CIRCUIT MATCH' : 'SYSTEM ACTIVATED'}</span>` : ''}</div>`;
  }

  private guideContent(): string {
    return `<div class="game-lab-guide-overlay"><section class="puzzle-guide" role="dialog" aria-label="Puzzle guide"><header class="game-lab-guide-header"><h3>How to play</h3><button type="button" class="game-close-btn" data-action="help" aria-label="Close puzzle guide">✕</button></header><div class="tile-legend">${PIECES.map((piece) => `<span>${partIcon(piece)}<b>${PIECE_LABELS[piece]}</b></span>`).join('')}</div>
      <p>Swap neighboring parts to match three, or swipe one in any direction. An invalid swap costs no move. Collect the target <strong>and clear every hazard</strong> to progress the Game Lab Pass.</p>
      <div class="puzzle-guide-rules"><p><b>Match 4 → Line blaster</b>Match it again to clear its entire row and column. It can trigger other specials.</p><p><b>Match 5 → RGB core</b>Match it again to clear every tile of its own part type. Cascades can create and activate more specials.</p>
      <p><b>Dust & heat</b>Match directly over them. Cooling Wave removes all heat.</p><p><b>Cable & virus</b>Match on or beside them. Cable tiles cannot swap. Virus spreads every third normal move; Cooling pauses it for three moves.</p></div>
      <p>All four lifelines spend their own charges and <strong>zero moves</strong>. Each normal match adds 1 charge, or 2–3 for cascades. At 6, earn Free Move → CPU → Cooling → GPU in order. A level's first clear also earns its listed booster. Click a selected lifeline again, Cancel, or Escape to cancel it without spending a charge.</p><button class="workshop-primary" data-action="help">Back to puzzle</button></section></div>`;
  }

  private campaignContent(): string {
    const state = this.system.state, session = state.session;
    return `<section class="puzzle-campaign"><h3>Motherboard paths</h3><p>${state.completed.length}/100 circuits complete · Ten builds, ten parts each. Every clear advances your Game Lab Pass.</p>
      ${session && session.status !== 'won' ? '<p>Finish or retry your current circuit before starting another.</p>' : ''}
      <div class="build-paths">${BUILD_PATHS.map((build) => `<article><span class="workshop-eyebrow">BUILD ${build.number.toString().padStart(2, '0')} · ${build.tier}</span><h4>${build.name}</h4><p>${build.description}</p><div class="build-nodes">${PUZZLE_LEVELS.filter((level) => Math.ceil(level.number / 10) === build.number).map((level) => `<button data-level="${level.number}" class="${state.completed.includes(level.number) ? 'node-complete' : ''}" title="${level.buildPart}" ${level.number > state.highestUnlocked || (session && session.status !== 'won' && session.level !== level.number) ? 'disabled' : ''}>${state.completed.includes(level.number) ? '✓' : level.number}<small>${level.buildPartShort}</small></button>`).join('')}</div></article>`).join('')}</div><button class="workshop-primary" data-action="map">${session ? 'Resume current puzzle' : 'Back to workshop'}</button></section>`;
  }

  private previewTarget(index: number | null): void {
    if (!this.booster || this.busy) return;
    const cells = this.system.state.session?.board.cells;
    if (!cells) return;
    for (const tile of this.backdrop.querySelectorAll<HTMLElement>('[data-cell]')) {
      const candidate = Number(tile.dataset.cell);
      const included = index !== null && (this.booster === 'gpu'
        ? Math.abs(Math.floor(candidate / 7) - Math.floor(index / 7)) <= 1 && Math.abs(candidate % 7 - index % 7) <= 1
        : this.booster === 'cpu' ? cells[candidate].piece === cells[index].piece : candidate === index || candidate === this.selected);
      tile.classList.toggle('target-preview', included);
    }
  }

  private layoutInventory(shell: HTMLElement, toolbar: HTMLElement): void {
    const category = this.inventoryTab;
    if (category === 'wallet') return;
    const collection = document.createElement('section');
    collection.className = 'inventory-collection';
    const details = document.createElement('aside');
    details.className = 'inventory-details';
    const heading = document.createElement('h3');
    heading.textContent = 'Details';
    details.append(heading);
    const cards = [...shell.querySelectorAll<HTMLElement>('.inventory-grid > .inventory-card')];
    const grid = shell.querySelector<HTMLElement>('.inventory-grid');
    const buttons: HTMLButtonElement[] = [];
    const select = (index: number) => {
      this.inventorySelection[category] = buttons[index].textContent ?? '';
      cards.forEach((card, i) => {
        card.hidden = i !== index;
        buttons[i].setAttribute('aria-pressed', String(i === index));
      });
      details.scrollTop = 0;
    };
    for (const [i, card] of cards.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'inventory-choice';
      const art = card.querySelector('img');
      if (art) button.append(art.cloneNode(true));
      button.append(card.querySelector('h3')!.textContent ?? '');
      button.onclick = event => { event.stopPropagation(); select(i); };
      buttons.push(button);
      grid!.append(button);
      details.append(card);
    }
    for (const el of [...shell.children]) {
      if (el === toolbar || el.matches('header, footer, .workshop-error, .arcade-info-overlay, .arcade-lives-overlay')) continue;
      collection.append(el);
    }
    shell.append(collection);
    if (cards.length) {
      shell.append(details);
      const selected = Math.max(0, buttons.findIndex(b => b.textContent === this.inventorySelection[category]));
      select(selected);
      buttons[selected].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  private compactCatalog(): void {
    if (this.view !== 'store' && this.view !== 'inventory') return;
    const shell = this.backdrop.querySelector<HTMLElement>('.workshop-dialog')!;
    const key = 'tycoon.catalog.view.' + (this.view === 'store' ? 'store' : this.inventoryTab);
    let mode = 'grid';
    try { mode = localStorage.getItem(key) === 'list' ? 'list' : 'grid'; } catch { }

    shell.dataset.catalogMode = mode;
    const tabs = shell.querySelector('.store-inventory-tabs, .gzt-library');
    const toolbar = document.createElement('div');
    toolbar.className = 'catalog-view-toolbar';
    if (tabs) { tabs.before(toolbar); toolbar.append(tabs); }
    else shell.querySelector('header')?.after(toolbar);
    if (this.view === 'inventory' && this.inventoryTab === 'wallet') return;
    const toggle = document.createElement('div');
    toggle.className = 'catalog-view-toggle';
    for (const value of ['grid', 'list']) {
      const button = document.createElement('button');
      button.type = 'button'; button.setAttribute('aria-label', value + ' view');
      button.innerHTML = value === 'grid' ? '<svg viewBox="0 0 24 24"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M4 5h16M4 12h16M4 19h16"/></svg>';
      button.dataset.layout = value;
      button.setAttribute('aria-pressed', String(mode === value));
      button.addEventListener('click', (event) => {
        event.stopPropagation(); shell.dataset.catalogMode = value;
        try { localStorage.setItem(key, value); } catch { }
        for (const b of toggle.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.layout === value));
      });
      toggle.append(button);
    }
    toolbar.append(toggle);
    if (this.view === 'inventory') {
      this.layoutInventory(shell, toolbar);
      return;
    }
    if (this.view === 'store') shell.querySelector('.gzt-bar')!.insertAdjacentHTML('beforeend', this.renderLivesPill());
    for (const card of shell.querySelectorAll<HTMLElement>('.inventory-card, .store-game-card')) {
      const source = card.querySelector<HTMLElement>('.license-copy, .store-game-info') ?? card;
      const art = card.querySelector<HTMLElement>('.inv-card-top, .store-poster');
      const title = source.querySelector<HTMLElement>('h3,h4');
      if (!art || !title) continue;
      const main = document.createElement('div'); main.className = 'catalog-card-main';
      const meta = document.createElement('div'); meta.className = 'catalog-card-meta';
      const actions = document.createElement('div'); actions.className = 'catalog-card-actions';
      const summary = document.createElement('button'); summary.type = 'button'; summary.className = 'catalog-info-trigger'; summary.textContent = 'ⓘ'; summary.setAttribute('aria-label', 'Item information'); summary.setAttribute('aria-haspopup', 'dialog');
      const content = document.createElement('div'); content.className = 'catalog-detail-content';
      const itemName = title.textContent ?? 'Item information';
      summary.addEventListener('click', event => {
        event.stopPropagation();
        this.backdrop.querySelector<HTMLButtonElement>('.catalog-info-close')?.click();
        const overlay = document.createElement('div'); overlay.className = 'catalog-info-overlay';
        const panel = document.createElement('section'); panel.className = 'catalog-info-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-label', itemName);
        const head = document.createElement('div'); head.className = 'catalog-info-head';
        const heading = document.createElement('strong'); heading.textContent = itemName;
        const close = document.createElement('button'); close.type = 'button'; close.className = 'catalog-info-close game-close-btn'; close.textContent = '✕'; close.setAttribute('aria-label', 'Close item information');
        const dismiss = () => { content.hidden = true; card.append(content); overlay.remove(); shell.inert = false; summary.focus({ preventScroll: true }); };
        close.addEventListener('click', e => { e.stopPropagation(); dismiss(); });
        overlay.addEventListener('click', e => { if (e.target === overlay) { e.stopPropagation(); dismiss(); } });
        content.hidden = false; head.append(heading, close); panel.append(head, content); overlay.append(panel); this.backdrop.append(overlay); shell.inert = true; close.focus();
      });
      const children = Array.from(source.children) as HTMLElement[];
      meta.append(title);
      for (const node of children) {
        if (node === art || node === title) continue;
        if (node.matches('.inv-stock-line')) {
          const stock = document.createElement('span'); stock.className = 'catalog-stock'; stock.textContent = node.textContent?.split('·')[0].trim() ?? ''; meta.append(stock); content.append(node);
        } else if (node.matches('label:has([data-equip-station]), label:has([data-copy-target]), button[data-attach], button[data-install-license], button[data-buy-game]')) actions.append(node);
        else if (this.view === 'store' && (node.matches('button, select, label') || node.querySelector('button,select'))) actions.append(node);
        else if (this.view === 'store' && /[$₹]/.test(node.textContent ?? '') && !node.querySelector('button')) meta.append(node);
        else content.append(node);
      }
      main.append(art, meta, actions); content.hidden = true; card.replaceChildren(main, summary, content);
    }
  }

  private gameInventory(): string {
    const copies = this.system.gameLicenses();
    const stations = this.getStations();
    return `<div class="inventory-grid">${STORE_GAMES.filter((game) => copies.some((copy) => copy.gameId === game.id)).map((game) => {
      const matching = copies.filter((copy) => copy.gameId === game.id);
      const available = matching.filter((copy) => copy.stationId === null);
      const usable = stations.filter((station) => this.system.stationBuild(station.id) >= game.tier &&
        !matching.some((copy) => copy.stationId === station.id));
      const nextCopy = available.find((copy) => copy.expiresAt === undefined) ?? available[0];
      return `<article class="inventory-card license-card"><img class="store-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy">
        <div class="license-copy"><span class="workshop-eyebrow">BUILD ${game.tier}</span><h3>${escapeHtml(game.name)}</h3>
        <p class="inv-stock-line">${available.length} available · ${matching.length - available.length} installed ·
        ${matching.filter((copy) => copy.expiresAt === undefined).length} owned</p>
        ${matching.filter((copy) => copy.expiresAt !== undefined).map((copy) =>
        `<small>Rental · <span data-rental-countdown="${copy.expiresAt}">${Math.ceil((copy.expiresAt! - Date.now()) / 60000)}</span> min left</small>`).join('')}
        ${nextCopy && usable.length ? `<label>Install on PC<select data-copy-target="${game.id}">${usable.map((station) =>
          `<option value="${escapeHtml(station.id)}">${escapeHtml(station.name)}</option>`).join('')}</select></label>
          <button class="workshop-primary" data-install-license="${escapeHtml(nextCopy.id)}" data-copy-game="${game.id}">Install copy</button>`
          : nextCopy ? '<small>No compatible PC without this title.</small>' : ''}
        ${matching.filter((copy) => copy.stationId !== null).map((copy) =>
            `<div class="installed-copy"><span>${escapeHtml(stations.find((station) => station.id === copy.stationId)?.name ?? 'PC')}${copy.expiresAt ? ' · Rental' : ''}</span>
          <button class="workshop-secondary" data-uninstall-license="${escapeHtml(copy.id)}" data-station="${escapeHtml(copy.stationId!)}">Uninstall</button></div>`).join('')}
        </div></article>`;
    }).join('') || '<div class="inventory-empty"><h3>No game copies yet</h3><button class="workshop-primary" data-action="store">Open Store</button></div>'}</div>`;
  }

  private inventoryContent(): string {
    const tabs = `<nav class="store-inventory-tabs" aria-label="Inventory categories">
      <button class="workshop-secondary" data-action="inventory-parts" aria-pressed="${this.inventoryTab === 'parts'}">Parts</button>
      <button class="workshop-secondary" data-action="inventory-games" aria-pressed="${this.inventoryTab === 'games'}">Games</button>
      <button class="workshop-secondary" data-action="inventory-wallet" aria-pressed="${this.inventoryTab === 'wallet'}">Reward Wallet</button></nav>`;
    if (this.inventoryTab === 'wallet') return tabs + renderRewardWallet(this.system);
    if (this.inventoryTab === 'games') return tabs + this.gameInventory();
    const state = this.system.state, stations = this.getStations();
    const available = state.parts.filter((part) => !part.stationId).length;
    return `${tabs}<div class="workshop-track-banner"><div class="track-summary"><strong>Spare credits · ${state.pass?.spares ?? 0}</strong></div>
      <button class="workshop-secondary" data-action="exchange">Hardware Exchange</button></div><div class="inventory-summary"><div class="inv-stat-total"><strong>${state.parts.length}</strong><span>Total owned</span></div><div class="inv-stat-avail"><strong>${available}</strong><span>Available</span></div><div class="inv-stat-equipped"><strong>${state.parts.length - available}</strong><span>Installed</span></div></div>
      <p class="workshop-muted">Earn parts in Game Lab, then socket them into any PC. View equipped parts in the Rig Inspector, or detach them anytime.</p>
      ${!state.parts.length ? '<div class="inventory-empty"><span>▣</span><h3>Your next upgrade is waiting.</h3><p>Clear Game Lab levels to unlock parts on the pass.</p><button class="workshop-primary" data-action="hub">Open Game Lab →</button></div>' : `<div class="inventory-grid">${HARDWARE_PARTS.filter((definition) => state.parts.some((part) => part.partId === definition.id)).map((definition) => {
      const copies = state.parts.filter((part) => part.partId === definition.id);
      const free = copies.filter((part) => !part.stationId);
      return `<article class="inventory-card tier-${definition.tier}"><div class="inv-card-top">${partArtwork(definition)}<span class="inv-tier-pill">TIER ${definition.tier}</span></div><span class="workshop-eyebrow">${definition.detail}</span><h3>${definition.name}</h3>
        <p class="inv-stock-line"><b>${free.length}</b> available · ${copies.length - free.length} installed · ${copies.length} owned</p>
        ${free.length && stations.length ? `<label>Attach to PC<select data-equip-station="${definition.id}">${stations.map((station) => `<option value="${escapeHtml(station.id)}">${escapeHtml(station.name)}</option>`).join('')}</select></label>
        <button class="workshop-primary" data-attach="${escapeHtml(free[0].id)}" data-part="${definition.id}" data-slot="${definition.slot}">Attach part</button><small class="equip-note" data-note="${definition.id}"></small>` : `<p class="workshop-muted">${!stations.length ? 'Build a PC to install this part.' : 'All copies are installed.'}</p>`}
        ${this.system.couponCount('maxUpgrade') && definition.tier < 5 ? `<label>Max Upgrade target
          <select data-max-target="${definition.id}">${copies.map((part, index) => `<option value="${escapeHtml(part.id)}">${part.stationId
        ? escapeHtml(stations.find((station) => station.id === part.stationId)?.name ?? 'Installed PC')
        : 'Available copy ' + (index + 1)}</option>`).join('')}</select></label>
          <button class="workshop-secondary" data-max-model="${definition.id}">Upgrade selected copy to Tier 5</button>` : ''}
        ${copies.filter((part) => part.stationId).map((part) => `<div class="installed-copy"><span>${escapeHtml(stations.find((station) => station.id === part.stationId)?.name ?? 'PC')}</span>
        <button class="workshop-secondary" data-detach="${escapeHtml(part.id)}" data-station="${escapeHtml(part.stationId!)}">Detach</button></div>`).join('')}</article>`;
    }).join('')}</div>`}`;
  }

  private updateEquipButton(): void {
    for (const select of this.backdrop.querySelectorAll<HTMLSelectElement>('[data-equip-station]')) {
      const partId = select.dataset.equipStation!, slot = getPart(partId).slot;
      const installed = this.system.state.parts.find((part) => part.stationId === select.value && getPart(part.partId).slot === slot);
      const button = this.backdrop.querySelector<HTMLElement>(`[data-part="${partId}"]`);
      const note = this.backdrop.querySelector<HTMLElement>(`[data-note="${partId}"]`);
      if (button) button.textContent = installed ? 'Replace installed part' : 'Attach part';
      if (note) note.textContent = installed ? `${getPart(installed.partId).name} will return to inventory.` : '';
    }
  }

  private run(action: () => void): void {
    if (this.busy) return;
    this.error = '';
    try { action(); } catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; SoundManager.getInstance().playError(); }
    this.render();
  }

  private async purchase(button: HTMLButtonElement): Promise<void> {
    const d = button.dataset;
    this.busy = true;
    this.error = this.message = '';
    try {
      if (d.testBuy) {
        const id = d.testBuy as Product;
        const article = button.closest('article')!;
        const name = article.querySelector('h3')!.textContent! +
          (id.startsWith('diamonds_') ? ' · ' + TEST_PRODUCTS[id][1].toLocaleString() + ' diamonds' : '');
        const result = await this.rewards.confirmPurchase(name, '₹' + TEST_PRODUCTS[id][0],
          article.querySelector('img')!.outerHTML, true);
        if (result !== 'cancelled') this.message = this.system.simulatePurchase(id, crypto.randomUUID(), result);
      } else if (d.buyGame) {
        const game = STORE_GAMES.find(game => game.id === d.buyGame)!;
        const art = passRewardCard({ type: 'game', id: game.id }).art;
        if (await this.rewards.confirmPurchase(game.name + ' · 1 copy', '$' + game.price.toLocaleString(), art) !== 'approved') return;
        this.system.buyGame(game.id);
        SoundManager.getInstance().playEvent('install');
      } else if (d.openBox !== undefined) {
        const index = Number(d.openBox), kind = this.spareChests ? 'spare' : 'game';
        const chest = CHESTS[index];
        const art = chestArtwork(kind, index);
        if (await this.rewards.confirmPurchase(chest.name + ' ' + kind + ' chest', chest[kind] + ' diamonds', art) !== 'approved') return;
        this.system.purchaseChest(kind, index);
      } else if (d.buyTicket) {
        const key = d.buyTicket as StoreCoupon;
        const [name, price] = COUPONS[key];
        if (await this.rewards.confirmPurchase(name + ' coupon', price + ' diamonds', ticketArtwork(key)) !== 'approved') return;
        this.system.buyCoupon(key);
      } else if (d.maxItem !== undefined) {
        const select = this.backdrop.querySelector<HTMLSelectElement>('[data-max-target]')!;
        const offer = this.getOffers().find(o => o.id === select.value);
        if (!offer || !select.selectedOptions[0].text.endsWith(' · ' + offer.price + ' 💎')) throw new Error('Equipment changed. Select again.');
        if (await this.rewards.confirmPurchase(offer.name + ' · Max level', offer.price + ' diamonds', arcadeIcon('upgrades')) !== 'approved') return;
        const current = this.getOffers().find(o => o.id === offer.id);
        if (!current || current.price !== offer.price) throw new Error('Equipment changed. Select again.');
        await current.buy();
        this.rewards.present({ title: 'Upgrade complete', items: [
          { type: 'active', icon: 'upgrades', name: current.name, detail: 'Max level reached' }
        ] });
      } else if (d.rentGame) {
        const game = STORE_GAMES.find(game => game.id === d.rentGame)!;
        const art = passRewardCard({ type: 'game', id: game.id }).art;
        if (await this.rewards.confirmPurchase(game.name + ' · 30 minutes', '1 Game Rent coupon', art) !== 'approved') return;
        this.system.rentGame(game.id);
        this.inventoryTab = 'games';
        this.inventorySelection.games = game.name;
        this.view = 'inventory';
      }
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Purchase failed. Please try again.';
      SoundManager.getInstance().playError();
    } finally {
      this.busy = false;
      if (this.isOpen) this.render();
    }
  }

  private async sandboxAction(button: HTMLButtonElement) {
    const data = button.dataset;
    this.message = this.error = '';
    this.busy = true;
    const receipt = crypto.randomUUID();
    try {
      if (data.watch !== undefined) {
        const i = Number(data.watch);
        const reason = this.system.adBlock(i);
        if (reason) throw new Error(reason);
        const spare = button.closest('article')?.querySelector('select')?.value === 'spare';
        button.disabled = true;
        button.textContent = 'Loading test ad…';
        this.message = this.system.rewardTestAd(i, receipt, await this.watchAd(), spare);
      } else if (data.memberClaim !== undefined) {
        this.system.claimMembership();
        this.message = 'Membership · +15 diamonds';
      } else if (data.testRepair !== undefined) {
        this.message = 'Repaired · ' + this.repairOne();
      }
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Test unavailable. Please retry.';
    } finally {
      this.busy = false;
      if (this.isOpen) this.render();
    }
  }

  private click(event: MouseEvent): void {
    if (this.suppressClick) { this.suppressClick = false; return; }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled || this.busy) return;
    const action = button.dataset.action;
    if (action === 'close') { this.close(); return; }
    if (this.view === 'store' && button.matches('[data-buy-game],[data-open-box],[data-buy-ticket],[data-max-item],[data-test-buy],[data-rent-game]')) {
      void this.purchase(button);
      return;
    }
    if (this.system.sandbox && this.view === 'store' && button.matches('[data-watch],[data-member-claim],[data-test-repair]')) {
      void this.sandboxAction(button);
      return;
    }
    if (button.dataset.useTicket && isSelector(button.dataset.useTicket as StoreCoupon)) {
      this.rewards.select(button.dataset.useTicket as StoreCoupon);
      return;
    }
    if (button.dataset.useTicket || this.view === 'store' && button.dataset.claimLogin !== undefined) {
      this.message = '';
      this.run(() => {
        const d = button.dataset;
        if (d.claimLogin !== undefined) {
          this.message = '+' + this.system.claimDaily() + ' diamonds';
        } else {
          const key = d.useTicket as StoreCoupon;
          if (key === 'vip') this.system.armVIPInvitation();
          else if (key === 'refill' || key === 'unlimited') this.system.activateHealthCoupon(key);
          else if (key === 'hall') this.onRentHall();
          else this.onCampaign(CAMPAIGN_KEYS.findIndex(k => k === key));
          this.message = COUPONS[key][0] + ' activated';
        }
      });
      return;
    }
    if (this.view === 'store' && (button.dataset.section || button.dataset.chest)) {
      if (button.dataset.section) this.storeTab = button.dataset.section as StoreTab;
      else this.spareChests = button.dataset.chest === '1';
      this.error = '';
      this.render();
      return;
    }
    if (action === 'store') this.storeTab = 'games';
    if (button.dataset.cell !== undefined) { this.selectCell(Number(button.dataset.cell)); return; }
    if (this.view === 'snake' && this.snakeAnimating) return;
    if (button.dataset.snakeId) {
      void this.executeSnakeMove(button.dataset.snakeId);
      return;
    }
    if (this.view === 'city' && button.dataset.cityControl) {
      this.controlCity(button.dataset.cityControl);
      return;
    }
    if (this.view === 'cooking') {
      if (button.dataset.cookIng) {
        this.handleCookingInteract({ type: 'ingredient', id: button.dataset.cookIng as IngredientId });
        return;
      }
      if (button.dataset.cookCustomer || button.dataset.cookServe) {
        this.handleCookingInteract({ type: 'customer', customerId: Number(button.dataset.cookCustomer ?? button.dataset.cookServe) });
        return;
      }
      if (action === 'cook-camera') {
        this.cookingCameraOpen = !this.cookingCameraOpen;
        if (!this.cookingCameraOpen) {
          this.cookingRenderer?.dispose();
          this.cookingRenderer = null;
          this.cookingCanvas = null;
        }
        this.render();
        return;
      }
      if (action === 'cook-start' || action === 'cook-clear' || action === 'cook-pass') {
        this.handleCookingInteract({ type: action === 'cook-start' ? 'stove' : action === 'cook-pass' ? 'serve' : 'trash' });
        return;
      }
    }
    this.run(() => {
      if (action === 'wallet-repair') {
        const name = this.repairOne();
        this.rewards.present({ title: 'Repair complete', items: [{ type: 'active', icon: 'upgrades', name, detail: 'Repair credit used' }] });
      } else if (action === 'store-coupons') {
        this.storeTab = 'coupons';
        this.view = 'store';
        this.message = '';
      }

      else if (action === 'pass-claim-all') this.system.claimPass();
      else if (button.dataset.claimTrack === 'free' || button.dataset.claimTrack === 'premium') {
        this.system.claimPass(button.dataset.claimTrack, Number(button.dataset.claimLevel));
      } else if (action === 'start' || action === 'next' || action === 'replay') {
        if (!this.requireLife()) return;
        const level = action === 'replay' ? Number(this.backdrop.querySelector<HTMLSelectElement>('#replay-level')?.value)
          : action === 'next' ? Math.min(100, (this.system.state.session?.level ?? 0) + 1) : 1;
        this.system.start(level); this.selected = null; this.booster = null; this.hint = []; this.message = '';
      } else if (action === 'close-lives-modal') {
        this.showOutOfLives = false; this.view = 'hub';
      } else if (action === 'map') { this.showMap = !this.showMap; this.showGuide = false; this.booster = null; this.selected = null; }
      else if (action === 'help') { this.showGuide = !this.showGuide; this.showMap = false; }
      else if (action === 'cancel-booster') { this.booster = null; this.selected = null; this.message = 'Lifeline cancelled. No charge used.'; }
      else if (button.dataset.level) {
        if (!this.requireLife()) return;
        const number = Number(button.dataset.level);
        if (this.system.state.session?.level !== number || this.system.state.session.status === 'won') this.system.start(number);
        this.showMap = false; this.selected = null; this.booster = null; this.message = '';
      } else if (action === 'retry') {
        if (!this.requireLife()) return;
        this.system.retry(); this.selected = null; this.booster = null; this.hint = []; this.message = '';
      }
      else if (action === 'inventory-games' || action === 'inventory-parts' || action === 'inventory-wallet') {
        this.inventoryTab = action === 'inventory-games' ? 'games' : action === 'inventory-wallet' ? 'wallet' : 'parts';
        this.view = 'inventory';
      } else if (action === 'inventory' || action === 'puzzle' || action === 'hub' || action === 'pass' || action === 'store' || action === 'exchange') {
        this.stopCityRush();
        this.stopCookingTimer();
        this.view = action; this.selected = null; this.booster = null; this.message = ''; this.showGuide = false; this.showMap = false; this.infoGameId = null;
      } else if (action === 'cooking-pause') {
        if (this.cookingEngine && (this.cookingEngine.status === 'playing' || this.cookingEngine.status === 'paused')) {
          this.cookingEngine.status = this.cookingEngine.status === 'paused' ? 'playing' : 'paused';
        }
      } else if (action === 'cooking-restart') {
        if (!this.requireLife()) return;
        this.startCookingLevel(this.cookingEngine?.level.number ?? 1);
      } else if (action === 'cooking-next') {
        if (!this.requireLife()) return;
        const nextNum = Math.min(COOKING_LEVELS.length, (this.cookingEngine?.level.number ?? 1) + 1);
        this.startCookingLevel(nextNum);
      } else if (action === 'city-mute') {
        SoundManager.getInstance().toggleMute();
      } else if (action === 'city-haptics') {
        this.cityHaptics = !this.cityHaptics;
      } else if (action === 'city-start' && this.cityEngine && this.cityRenderer) {
        if (this.system.beginCityRush()) this.cityHints = new Set(['jump-over', 'slide-under', 'change-lanes']);
        this.cityStarted = true;
        this.cityEngine.status = 'playing';
      } else if (action === 'city-pause') {
        if (this.cityStarted && this.cityEngine && this.cityEngine.status !== 'gameover') {
          this.cityEngine.status = this.cityEngine.status === 'paused' ? 'playing' : 'paused';
          this.cityLastTime = performance.now();
        }
      } else if (action === 'city-restart') {
        if (!this.requireLife()) return;
        this.startCityRush();
      } else if (action === 'close-info') {
        this.infoGameId = null;
      } else if (button.dataset.gameInfo) {
        this.infoGameId = this.infoGameId === button.dataset.gameInfo ? null : button.dataset.gameInfo;
      } else if (action === 'snake-pause') {
        this.snakePaused = !this.snakePaused;
      } else if (action === 'snake-restart') {
        if (!this.requireLife()) return;
        this.startSnakeLevel(this.snakeBoard?.level.number ?? 1);
      } else if (action === 'snake-next') {
        if (!this.requireLife()) return;
        const nextNum = Math.min(SNAKE_LEVELS.length, (this.snakeBoard?.level.number ?? 1) + 1);
        this.startSnakeLevel(nextNum);
      } else if (action === 'snake-move') {
        if (this.snakeSelectedId) void this.executeSnakeMove(this.snakeSelectedId);
      } else if (button.dataset.launchGame || button.dataset.featuredLaunch) {
        const gameId = button.dataset.launchGame ?? button.dataset.featuredLaunch!;
        const game = getRegisteredGame(gameId);
        if (!game || !game.available) throw new Error('This mini-game is coming soon.');
        this.infoGameId = null;
        if (!this.requireLife()) return;
        if (game.gameType === 'puzzle') {
          this.view = 'puzzle'; this.selected = null; this.booster = null; this.message = ''; this.showGuide = false; this.showMap = false;
        } else if (game.gameType === 'snake_escape') {
          this.view = 'snake';
          const cur = Math.min(SNAKE_LEVELS.length, this.system.state.miniGames?.game_02?.currentLevel ?? 1);
          this.startSnakeLevel(cur);
        } else if (game.gameType === 'city_rush') {
          this.view = 'city';
          this.startCityRush();
        } else if (game.gameType === 'cooking_rush') {
          this.view = 'cooking';
          const cur = Math.min(COOKING_LEVELS.length, this.system.state.miniGames?.game_04?.currentLevel ?? 1);
          this.startCookingLevel(cur);
        }
      }
      else if (action === 'hint') {
        const session = this.system.state.session!;
        this.hint = new MatchBoard(getLevel(session.level), 1, session.board).legalMoves()[0] ?? [];
        this.message = 'Try swapping the two highlighted tiles. Hints are free.';
      } else if (button.dataset.booster) {
        const kind = button.dataset.booster as BoosterKind;
        this.selected = null;
        if (kind === 'cooling') { this.booster = kind; void this.resolveMove(() => this.system.useBooster(kind)); }
        else { this.booster = this.booster === kind ? null : kind; this.message = this.booster ? LIFELINES[kind].instruction : 'Lifeline cancelled. No charge used.'; }
      }
      else if (button.dataset.exchangePart) this.system.redeemSpare(button.dataset.exchangePart);
      else if (button.dataset.installLicense) {
        const target = this.backdrop.querySelector<HTMLSelectElement>(`[data-copy-target="${button.dataset.copyGame}"]`);
        if (target?.value) { this.system.installGame(button.dataset.installLicense, target.value); SoundManager.getInstance().playEvent('install'); }
      } else if (button.dataset.uninstallLicense) {
        this.system.uninstallGame(button.dataset.uninstallLicense, button.dataset.station!);
      }
      else if (button.dataset.maxModel) {
        const select = this.backdrop.querySelector<HTMLSelectElement>(`[data-max-target="${button.dataset.maxModel}"]`);
        if (select?.value) this.system.upgradeWithCoupon(select.value);
      }
      else if (button.dataset.attach) {
        const station = this.backdrop.querySelector<HTMLSelectElement>(`[data-equip-station="${button.dataset.part}"]`)!.value;
        this.system.attach(button.dataset.attach, station, button.dataset.slot as PartSlot);
        SoundManager.getInstance().playEvent('install');
      } else if (button.dataset.detach) this.system.detach(button.dataset.detach, button.dataset.station!);
    });
    if (button.dataset.booster && this.booster && event.detail === 0) {
      this.backdrop.querySelector<HTMLElement>('[data-cell="24"]')?.focus({ preventScroll: true });
    }
  }

  private selectCell(index: number): void {
    if (this.busy || this.system.state.session?.status !== 'playing') return;
    if (this.booster === 'cpu' || this.booster === 'gpu') {
      const kind = this.booster;
      void this.resolveMove(() => this.system.useBooster(kind, index), [index]);
    } else if (this.selected === null) { this.selected = index; this.hint = []; this.render(); }
    else if (this.selected === index) { this.selected = null; this.render(); }
    else {
      const first = this.selected, booster = this.booster === 'mouse' ? 'mouse' : undefined;
      void this.resolveMove(() => this.system.play(first, index, booster), [first, index]);
    }
  }

  private resetAnimation(): void {
    this.animationId++; this.busy = false; this.visualCells = null; this.animationStep = null;
    this.phase = ''; this.effect = null; this.effectTargets = []; this.swapPair = [];
  }

  private async resolveMove(action: () => ReturnType<WorkshopSystem['play']>, targets: number[] = []): Promise<void> {
    this.error = '';
    const id = ++this.animationId, before = this.system.state.session!.board.cells, kind = this.booster;
    const wait = async (milliseconds: number) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) milliseconds = 0;
      if (milliseconds) await new Promise((resolve) => setTimeout(resolve, milliseconds));
      if (!internet.online) await internet.wait();
      return id === this.animationId;
    };
    this.busy = true;
    try {
      const result = action();
      this.selected = null; this.booster = null; this.hint = [];
      this.visualCells = before; this.effect = kind;
      this.message = kind ? `${LIFELINES[kind].name} · zero moves used` : 'Routing parts…';
      if (kind && kind !== 'mouse') {
        this.phase = kind === 'cooling' ? 'cooling' : 'charge'; this.effectTargets = result.boosterTargets;
        SoundManager.getInstance().playPuzzle(kind); this.render(); if (!await wait(440)) return;
      } else if (targets.length === 2) {
        this.phase = 'swap'; this.swapPair = targets;
        SoundManager.getInstance().playPuzzle(kind === 'mouse' ? 'mouse' : 'select');
        this.render(); if (!await wait(150)) return; this.swapPair = [];
      }
      for (const step of result.steps) {
        this.animationStep = step; this.visualCells = step.before; this.phase = 'match';
        this.message = step.cascade > 1 ? `Cascade ×${step.cascade} · ${step.cleared.length} parts cleared` : 'Circuit connected';
        SoundManager.getInstance().playPuzzle('match'); this.render(); if (!await wait(140)) return;
        if (step.activations.length) {
          this.phase = 'special'; SoundManager.getInstance().playPuzzle(step.activations.some((activation) => activation.kind === 'rgb') ? 'rgb' : 'line');
          this.render(); if (!await wait(320)) return;
        }
        this.phase = 'clear'; this.render(); if (!await wait(140)) return;
        this.visualCells = step.after; this.phase = 'drop'; this.render(); if (!await wait(340)) return;
      }
      this.message = `${result.message}${result.cascades > 1 ? ` ${result.cascades}× cascade!` : ''}${result.shuffled ? ' Board rerouted; specials preserved.' : ''}`;
      if (result.lifelineReward) this.message += ` Lifeline ready: +1 ${LIFELINES[result.lifelineReward].name}!`;
      else if (result.chargeGained) this.message += ` Match charge +${result.chargeGained}.`;
      if (result.firstClearReward) this.message += ` First clear: +1 ${LIFELINES[result.firstClearReward].name}!`;
      if (result.lifelineReward || result.firstClearReward || this.system.state.session?.status === 'won') SoundManager.getInstance().playPuzzle('reward');
    } catch (error) {
      this.selected = null;
      this.error = error instanceof Error ? error.message : 'Please try again.';
      SoundManager.getInstance().playPuzzle('invalid');
    } finally {
      if (id === this.animationId) {
        this.resetAnimation();
        if (this.isOpen) {
          this.render();
          if (targets.length) this.backdrop.querySelector<HTMLElement>(`[data-cell="${targets.at(-1)}"]`)?.focus({ preventScroll: true });
        }
      }
    }
  }
}
