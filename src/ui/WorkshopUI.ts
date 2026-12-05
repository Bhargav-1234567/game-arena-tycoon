import { getPart, HARDWARE_PARTS } from '../data/parts.ts';
import type { PartSlot } from '../data/parts.ts';
import { CITY_RUSH_MILESTONES, CityRushEngine } from '../gamelab/cityrush/CityRushEngine.ts';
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
import { rewardChangeCost, WIN_DIAMONDS } from '../systems/WorkshopSystem.ts';
import type { BoosterKind, WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { escapeHtml } from './html.ts';

export class WorkshopUI {
  private system: WorkshopSystem;
  private backdrop: HTMLDivElement;
  private launcher: HTMLDivElement;
  private view: 'hub' | 'puzzle' | 'snake' | 'city' | 'cooking' | 'inventory' | null = null;
  private selected: number | null = null;
  private booster: BoosterKind | null = null;
  private changingReward = false;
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
  private snakeVisualOffsets: Record<string, { dx: number; dy: number; opacity: number }> = {};
  private snakeRewarded: { partName: string; detail: string; diamonds: number; firstClear: boolean; score: number } | null = null;
  private snakeAttemptId = '';
  private snakeSwipe: { snakeId: string; x: number; y: number } | null = null;
  private showOutOfLives = false;
  private livesTimerId: number | null = null;
  private cityEngine: CityRushEngine | null = null;
  private cityRenderer: CityRushRenderer | null = null;
  private cityRafId: number | null = null;
  private cityLastTime = 0;
  private cityAttemptId = '';
  private cityRewarded: { partName: string; detail: string; diamonds: number } | null = null;
  private citySwipe: { x: number; y: number } | null = null;
  private cookingEngine: CookingEngine | null = null;
  private cookingRenderer: CookingSceneRenderer | null = null;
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

  constructor(parent: HTMLElement, system: WorkshopSystem) {
    this.system = system;
    this.launcher = document.createElement('div');
    this.launcher.className = 'workshop-launcher';
    (parent.querySelector('.topbar-actions') ?? parent).prepend(this.launcher);
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'workshop-backdrop';
    this.backdrop.hidden = true;
    parent.append(this.backdrop);
    this.launcher.addEventListener('click', (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>('[data-open]')?.dataset.open;
      if (action === 'gamelab' || action === 'hub') this.open('hub');
      else if (action === 'puzzle' || action === 'inventory') this.open(action);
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
        this.startSnakeLevel(Number((target as HTMLSelectElement).value));
        this.render();
        return;
      }
      if (target.id === 'cooking-level-picker') {
        this.startCookingLevel(Number((target as HTMLSelectElement).value));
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
      if (this.view === 'city' && this.cityEngine?.status === 'playing' && (event.target as HTMLElement).closest('.city-stage')) {
        this.citySwipe = { x: event.clientX, y: event.clientY };
      }
    });
    this.backdrop.addEventListener('pointerup', (event) => {
      const cSwipe = this.citySwipe; this.citySwipe = null;
      if (cSwipe && this.view === 'city' && this.cityEngine?.status === 'playing') {
        const dx = event.clientX - cSwipe.x, dy = event.clientY - cSwipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 20) {
          if (Math.abs(dx) > Math.abs(dy)) {
            if (dx > 0) this.cityEngine.moveRight(); else this.cityEngine.moveLeft();
          } else {
            if (dy < 0) { if (this.cityEngine.jump()) SoundManager.getInstance().playPuzzle('select'); }
            else { if (this.cityEngine.slide()) SoundManager.getInstance().playPuzzle('mouse'); }
          }
          return;
        }
      }
      const sSwipe = this.snakeSwipe; this.snakeSwipe = null;
      if (sSwipe && this.view === 'snake' && this.snakeBoard && !this.snakePaused) {
        const dx = event.clientX - sSwipe.x, dy = event.clientY - sSwipe.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) {
          this.suppressClick = true;
          setTimeout(() => { this.suppressClick = false; }, 0);
          const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          const snake = this.snakeBoard.snakes.find((s) => s.id === sSwipe.snakeId);
          if (snake && snake.direction !== dir) {
            this.snakeSelectedId = snake.id;
            this.snakeBlockedId = snake.id;
            this.message = `This snake only moves ${snake.direction}.`;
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
    // Capture before the tycoon's window shortcuts. Modal input never rotates or moves furniture.
    window.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        if (this.booster && !this.busy) { this.booster = null; this.selected = null; this.message = 'Lifeline cancelled. No charge used.'; this.render(); }
        else if (this.showGuide || this.showMap) { this.showGuide = false; this.showMap = false; this.render(); }
        else if (this.view === 'snake' && this.snakeBoard?.status === 'playing') { this.snakePaused = !this.snakePaused; this.render(); }
        else if (this.view === 'city' && this.cityEngine && this.cityEngine.status !== 'gameover') {
          this.cityEngine.status = this.cityEngine.status === 'paused' ? 'playing' : 'paused';
          this.cityLastTime = performance.now();
          this.render();
        }
        else if (this.view === 'cooking' && this.cookingEngine && (this.cookingEngine.status === 'playing' || this.cookingEngine.status === 'paused')) {
          this.cookingEngine.status = this.cookingEngine.status === 'paused' ? 'playing' : 'paused';
          this.render();
        }
        else if (this.infoGameId) { this.infoGameId = null; this.render(); }
        else if (this.showOutOfLives) { this.showOutOfLives = false; this.view = 'hub'; this.render(); }
        else if (this.changingReward) { this.changingReward = false; this.render(); }
        else this.close();
      } else if (event.key === 'Tab') {
        const elements = [...this.backdrop.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), [tabindex="0"]')];
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && (document.activeElement === first || !this.backdrop.contains(document.activeElement))) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !this.backdrop.contains(document.activeElement))) {
          event.preventDefault(); first?.focus();
        }
      } else if (this.view === 'city' && this.cityEngine?.status === 'playing') {
        const k = event.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { event.preventDefault(); this.cityEngine.moveLeft(); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { event.preventDefault(); this.cityEngine.moveRight(); }
        else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') {
          event.preventDefault(); if (this.cityEngine.jump()) SoundManager.getInstance().playPuzzle('select');
        } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
          event.preventDefault(); if (this.cityEngine.slide()) SoundManager.getInstance().playPuzzle('mouse');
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

  open(view: 'hub' | 'puzzle' | 'inventory' = 'hub'): void {
    if (!this.canOpen()) return;
    this.lastFocus = document.activeElement as HTMLElement;
    this.view = view; this.error = ''; this.message = ''; this.selected = null; this.booster = null;
    this.resetAnimation(); this.showGuide = false; this.showMap = false; this.infoGameId = null; this.showOutOfLives = false;
    this.snakePaused = false; this.snakeBlockedId = null; this.snakeAnimating = false; this.snakeVisualOffsets = {};
    this.changingReward = false; this.hint = [];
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
    this.launcher.innerHTML = `<span class="diamond-pill" aria-label="${state.diamonds} diamonds">💎 <b data-diamonds>${state.diamonds}</b></span>
      <button class="topbar-btn puzzle-launch" data-open="gamelab">🎮 <span>Game Lab</span></button>
      <button class="topbar-btn" data-open="inventory">▣ <span>Inventory</span><b class="inventory-badge">${state.parts.filter((part) => !part.stationId).length}</b></button>`;
  }

  private render(): void {
    const scroll = this.backdrop.querySelector('.workshop-dialog')?.scrollTop ?? 0;
    const focusCell = (document.activeElement as HTMLElement)?.dataset.cell;
    const active = this.backdrop.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    const focusAction = active?.dataset.action;
    const focusBooster = active?.dataset.booster;
    const focusId = active?.id;
    const headerEyebrow = this.view === 'hub'
      ? 'GAMING ZONE TYCOON · ARCADE LAUNCHER'
      : this.view === 'puzzle'
        ? 'GAME #01 · ELECTRONIC CIRCUIT ARCADE'
        : this.view === 'snake'
          ? 'GAME #02 · GRID ESCAPE PUZZLE'
          : this.view === 'city'
            ? 'GAME #03 · 3D ENDLESS RUNNER'
            : this.view === 'cooking'
              ? 'GAME #04 · COUNTER TIME-MANAGEMENT'
              : 'GAME LAB · HARDWARE INVENTORY';
    const headerTitle = this.view === 'hub'
      ? 'Game Lab'
      : this.view === 'puzzle'
        ? 'Game #1 — Puzzle'
        : this.view === 'snake'
          ? 'Game #2 — Snake Escape'
          : this.view === 'city'
            ? 'Game #3 — City Rush'
            : this.view === 'cooking'
              ? 'Game #4 — Cooking Rush'
              : 'Parts Inventory';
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
              : 'arcade-inv-shell';
    this.backdrop.innerHTML = `<section class="workshop-dialog ${shellClass}" role="dialog" aria-modal="true" aria-labelledby="workshop-title">
      <header class="workshop-header arcade-header"><div><span class="workshop-eyebrow">${headerEyebrow}</span>
      <h2 id="workshop-title">${headerTitle}</h2></div>
      <div class="workshop-header-actions">${this.view === 'puzzle' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="map" aria-pressed="${this.showMap}">Build paths</button><button class="workshop-secondary arcade-nav-btn" data-action="help" aria-expanded="${this.showGuide}">How to play</button>` : ''}${this.view === 'snake' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="snake-pause">${this.snakePaused ? 'Resume' : 'Pause'}</button><button class="workshop-secondary arcade-nav-btn" data-action="snake-restart">Restart</button>` : ''}${this.view === 'city' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="city-pause">${this.cityEngine?.status === 'paused' ? 'Resume' : 'Pause'}</button>` : ''}${this.view === 'cooking' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button><button class="workshop-secondary arcade-nav-btn" data-action="cooking-pause">${this.cookingEngine?.status === 'paused' ? 'Resume' : 'Pause'}</button><button class="workshop-secondary arcade-nav-btn" data-action="cooking-restart">Restart</button>` : ''}${this.view === 'hub' ? `<button class="workshop-secondary arcade-nav-btn" data-action="inventory">▣ Parts Inventory <b class="arcade-inv-count">${this.system.state.parts.filter((p) => !p.stationId).length}</b></button>` : ''}${this.view === 'inventory' ? `<button class="workshop-secondary arcade-nav-btn" data-action="hub">← Game Lab</button>` : ''}${this.renderLivesPill()}<span class="diamond-pill arcade-diamond-pill">💎 ${this.system.state.diamonds}</span><button data-action="close" class="workshop-icon-btn arcade-close-btn" aria-label="Close workshop">✕</button></div></header>
      <p class="workshop-error" role="alert" ${this.error ? '' : 'hidden'}>${escapeHtml(this.error)}</p>
      ${this.showGuide && this.view === 'puzzle' ? this.guideContent() : ''}
      ${this.view === 'hub' ? this.hubContent() : this.view === 'puzzle' ? this.puzzleContent() : this.view === 'snake' ? this.snakeContent() : this.view === 'city' ? this.cityContent() : this.view === 'cooking' ? this.cookingContent() : this.inventoryContent()}
      ${this.showOutOfLives ? this.outOfLivesOverlay() : ''}
      <footer class="workshop-footer"><span class="pause-dot"></span> Lounge paused · Progress saves automatically in this browser</footer>
    </section>`;
    if (this.view === 'city') this.mountCityCanvas();
    if (this.view === 'cooking') this.mountCookingCanvas();
    this.updateEquipButton();
    this.backdrop.querySelector('.workshop-dialog')!.scrollTop = scroll;
    if (focusCell !== undefined) this.backdrop.querySelector<HTMLElement>(`[data-cell="${focusCell}"]`)?.focus();
    else if (focusAction) this.backdrop.querySelector<HTMLElement>(`[data-action="${focusAction}"]`)?.focus({ preventScroll: true });
    else if (focusBooster) this.backdrop.querySelector<HTMLElement>(`[data-booster="${focusBooster}"]`)?.focus({ preventScroll: true });
    else if (focusId) this.backdrop.querySelector<HTMLElement>(`#${CSS.escape(focusId)}`)?.focus({ preventScroll: true });
  }

  private hubContent(): string {
    const state = this.system.state;
    const games = getRegisteredGames();
    const infoGame = this.infoGameId ? getRegisteredGame(this.infoGameId) : undefined;
    const infoProgress = infoGame?.getProgress(state);
    return `<div class="arcade-grid-4">${games.map((game) => {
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
          <span class="arcade-icon-num">#${String(game.number).padStart(2, '0')}</span>
          <button type="button" class="arcade-info-btn" data-game-info="${game.id}" aria-label="${escapeHtml(game.name)} details" title="Game details">i</button>
          ${!game.available ? '<span class="arcade-soon-pill">Soon</span>' : ''}
        </div>
        <div class="arcade-icon-footer">
          <h4>${escapeHtml(game.name)}</h4>
          <button class="${game.available ? 'workshop-primary arcade-tile-btn' : 'arcade-soon-btn'}" data-launch-game="${game.id}" ${game.available ? '' : 'disabled'}>${actionText}</button>
        </div>
      </article>`;
    }).join('')}</div>
    ${infoGame && infoProgress ? `<div class="arcade-info-overlay" role="dialog" aria-label="${escapeHtml(infoGame.name)} details">
      <div class="arcade-info-modal theme-${infoGame.gameType}">
        <div class="arcade-info-art">${renderGameArtwork(infoGame.gameType, 'hero')}<div class="arcade-tile-scrim"></div>
          <button type="button" class="arcade-info-close" data-action="close-info" aria-label="Close game details">✕</button>
        </div>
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
    this.livesTimerId = window.setInterval(() => {
      if (!this.isOpen) return;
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
    if (this.cityRafId !== null) {
      cancelAnimationFrame(this.cityRafId);
      this.cityRafId = null;
    }
    if (this.cityRenderer) {
      this.cityRenderer.dispose();
      this.cityRenderer = null;
    }
  }

  private startCityRush(): void {
    this.stopCityRush();
    this.cityEngine = new CityRushEngine();
    this.cityAttemptId = crypto.randomUUID();
    this.cityRewarded = null;
    this.cityLastTime = performance.now();
  }

  private mountCityCanvas(): void {
    const canvas = this.backdrop.querySelector<HTMLCanvasElement>('.city-canvas');
    if (!canvas || !this.cityEngine) return;
    if (!this.cityRenderer) {
      this.cityRenderer = new CityRushRenderer(canvas, this.cityEngine);
    }
    if (this.cityRafId !== null) cancelAnimationFrame(this.cityRafId);
    this.cityLastTime = performance.now();
    const loop = (now: number) => {
      if (!this.isOpen || this.view !== 'city' || !this.cityEngine || !this.cityRenderer) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.cityLastTime) / 1000));
      this.cityLastTime = now;
      if (this.cityEngine.status === 'playing') {
        const ev = this.cityEngine.step(dt);
        if (ev.coinsCollected > 0) SoundManager.getInstance().playPuzzle('mouse');
        if (ev.powerUpCollected) SoundManager.getInstance().playPuzzle('rgb');
        if (ev.shieldUsed) SoundManager.getInstance().playPuzzle('cooling');
        if (ev.gameOver) {
          this.handleCityGameOver();
          return;
        }
        const scoreEl = this.backdrop.querySelector<HTMLElement>('[data-city-score]');
        const distEl = this.backdrop.querySelector<HTMLElement>('[data-city-dist]');
        const coinsEl = this.backdrop.querySelector<HTMLElement>('[data-city-coins]');
        const puEl = this.backdrop.querySelector<HTMLElement>('[data-city-pu]');
        if (scoreEl) scoreEl.textContent = String(this.cityEngine.score);
        if (distEl) distEl.textContent = `${Math.floor(this.cityEngine.distance)}m`;
        if (coinsEl) coinsEl.textContent = String(this.cityEngine.coins);
        if (puEl) {
          const active = (['shield', 'magnet', 'boost', 'multiplier'] as const)
            .filter((k) => this.cityEngine!.activePowerUps[k] > 0)
            .map((k) => `${k.toUpperCase()} ${Math.ceil(this.cityEngine!.activePowerUps[k])}s`);
          puEl.textContent = active.join(' · ');
          puEl.hidden = active.length === 0;
        }
      }
      this.cityRenderer.render(this.cityEngine, dt);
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
      const part = getPart(unlockedMilestone.rewardPartId);
      this.system.recordMiniGameResult('game_03', {
        completedLevel: unlockedMilestone.id,
        score,
        distance: dist,
        rewardPartId: unlockedMilestone.rewardPartId,
        diamonds: unlockedMilestone.diamonds,
        sessionWon: true,
      });
      this.cityRewarded = {
        partName: part.name,
        detail: `${part.detail} · ${unlockedMilestone.distance}m Milestone`,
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
        ? { partName: 'Distance Run Bonus', detail: `${dist}m survived`, diamonds: bonusDiamonds }
        : null;
    }
    this.stopCityRush();
    this.render();
  }

  private cityContent(): string {
    if (!this.cityEngine) this.startCityRush();
    const eng = this.cityEngine!;
    const bestScore = Math.max(eng.score, this.system.state.miniGames?.game_03?.bestScore ?? 0);
    return `<div class="city-stage">
      <canvas class="city-canvas"></canvas>
      <div class="city-hud">
        ${renderGameHUD([
          { label: 'Score', value: eng.score, accent: 'cyan', dataAttr: 'data-city-score' },
          { label: 'Distance', value: `${Math.floor(eng.distance)}m`, accent: 'green', dataAttr: 'data-city-dist' },
          { label: 'Coins', value: eng.coins, accent: 'gold', dataAttr: 'data-city-coins' },
        ])}
        <span class="city-pu-badge" data-city-pu hidden></span>
      </div>
      <div class="city-controls-hint">Swipe or use Arrow Keys / WASD · Space to Jump</div>
      ${eng.status === 'paused' ? `<div class="snake-overlay" role="dialog" aria-label="Game paused">
        <div class="snake-overlay-card"><h3>Run Paused</h3><p>${Math.floor(eng.distance)}m · ${eng.coins} coins</p>
        <div class="snake-overlay-actions">
          <button type="button" class="workshop-primary arcade-tile-btn" data-action="city-pause">Resume</button>
          <button type="button" class="workshop-secondary" data-action="city-restart">Restart Run</button>
          <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
        </div></div></div>` : ''}
      ${eng.status === 'gameover' ? `<div class="snake-overlay" role="status">
        <div class="snake-overlay-card">
          <span class="workshop-eyebrow">RUN COMPLETE</span>
          <h3>Game Over</h3>
          <div class="arcade-info-meta">
            <div><span>Final Score</span><strong>${eng.score}</strong></div>
            <div><span>Distance</span><strong>${Math.floor(eng.distance)}m</strong></div>
            <div><span>Coins</span><strong>${eng.coins}</strong></div>
            <div><span>Best Score</span><strong>${bestScore}</strong></div>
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
  }

  private mountCookingCanvas(): void {
    const canvas = this.backdrop.querySelector<HTMLCanvasElement>('.cook-3d-canvas');
    if (!canvas || !this.cookingEngine) return;
    if (!this.cookingRenderer) {
      this.cookingRenderer = new CookingSceneRenderer(canvas, this.cookingEngine);
      this.cookingRenderer.onInteract = (action) => this.handleCookingInteract(action);
    }
  }

  private handleCookingInteract(action: CookingInteraction): void {
    if (!this.cookingEngine || this.cookingEngine.status !== 'playing') return;
    const eng = this.cookingEngine;
    if (action.type === 'ingredient') {
      eng.toggleIngredient(action.id);
      this.message = `Board: ${eng.selectedIngredients.length ? eng.selectedIngredients.join(', ') : 'empty'}`;
      SoundManager.getInstance().playPuzzle('select');
    } else if (action.type === 'trash') {
      eng.clearIngredients();
      this.message = 'Chopping board cleared.';
      SoundManager.getInstance().playPuzzle('mouse');
    } else if (action.type === 'stove' || action.type === 'board') {
      const res = eng.startCooking();
      this.message = res.message;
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
        this.message = cust ? `Selected ${cust.name}'s order.` : this.message;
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
    if (ordEl) ordEl.textContent = `${eng.completed} / ${eng.level.targetOrders}`;
    if (scoreEl) scoreEl.textContent = String(eng.score);
    if (msgEl) msgEl.textContent = this.message;
  }

  private startCookingLevel(levelNumber: number): void {
    this.stopCookingTimer();
    const level = getCookingLevel(levelNumber);
    this.cookingEngine = new CookingEngine(level);
    this.cookingAttemptId = crypto.randomUUID();
    this.cookingRewarded = null;
    this.message = 'Tap ingredients → Tap Stove to Cook → Tap Serve!';
    this.cookingTimerId = window.setInterval(() => {
      if (!this.isOpen || this.view !== 'cooking' || !this.cookingEngine) return;
      if (this.cookingEngine.status !== 'playing') return;
      const ev = this.cookingEngine.step(0.1);
      if (ev.readyIds.length) {
        this.message = 'Order ready! Tap Serve or the glowing customer!';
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
    this.stopCookingTimer();
    const eng = this.cookingEngine;
    const level = eng.level;
    if (eng.status === 'won') {
      const completed = this.system.state.miniGames?.game_04?.completedLevels ?? [];
      const firstClear = !completed.includes(level.number);
      const part = getPart(level.rewardPartId);
      const diamonds = firstClear ? level.rewardDiamonds : 1;
      this.system.recordMiniGameResult('game_04', {
        completedLevel: level.number,
        score: eng.score,
        rewardPartId: firstClear ? level.rewardPartId : undefined,
        diamonds,
        sessionWon: true,
      });
      this.cookingRewarded = {
        partName: firstClear ? part.name : 'Shift Replay Bonus',
        detail: firstClear ? `${part.detail} · Tier ${part.tier}` : 'Already cleared — replay bonus awarded',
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
    return `<div class="cook-3d-stage">
      <canvas class="cook-3d-canvas"></canvas>
      <div class="cook-edge-hud">
        ${renderGameHUD([
          { label: 'Shift', value: `${level.number} · ${level.name}`, accent: 'gold' },
          { label: 'Orders', value: `${eng.completed} / ${level.targetOrders}`, accent: 'green', dataAttr: 'data-cook-orders' },
          { label: 'Score', value: eng.score, accent: 'cyan', dataAttr: 'data-cook-score' },
        ])}
      </div>
      <div class="cook-status-toast" data-cook-status role="status">${escapeHtml(this.message)}</div>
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
    this.snakeVisualOffsets = {};
    this.snakeRewarded = null;
    this.message = 'Click or tap any snake to move it in its arrow direction.';
  }

  private async executeSnakeMove(snakeId: string): Promise<void> {
    if (!this.snakeBoard || this.snakePaused || this.snakeAnimating || this.snakeBoard.status !== 'playing') return;
    const snake = this.snakeBoard.snakes.find((s) => s.id === snakeId);
    if (!snake) return;
    const preview = this.snakeBoard.previewMove(snakeId);
    if (!preview.valid) {
      this.snakeSelectedId = snakeId;
      this.snakeBlockedId = snakeId;
      SoundManager.getInstance().playPuzzle('invalid');
      const res = this.snakeBoard.move(snakeId);
      this.message = res.message;
      if (res.status === 'lost') {
        this.system.consumeLife('game_02', 'collisions', this.snakeAttemptId);
      }
      this.render();
      return;
    }

    this.snakeBlockedId = null;
    this.snakeSelectedId = snakeId;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dirVec: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const [vx, vy] = dirVec[snake.direction];
    const totalSteps = preview.steps + (preview.escapes ? 1.1 : 0);

    if (!reduced) {
      this.snakeAnimating = true;
      const duration = Math.min(340, 130 + preview.steps * 50);
      const start = performance.now();
      SoundManager.getInstance().playPuzzle(preview.escapes ? 'line' : 'select');
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          if (!this.isOpen || this.view !== 'snake') { resolve(); return; }
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          const dist = totalSteps * eased;
          this.snakeVisualOffsets = {
            [snakeId]: {
              dx: vx * dist * 100,
              dy: vy * dist * 100,
              opacity: preview.escapes ? Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45) : 1,
            },
          };
          const svg = this.backdrop.querySelector<SVGGElement>(`[data-snake-svg="${snakeId}"]`);
          if (svg) {
            svg.setAttribute('transform', `translate(${vx * dist * 100}, ${vy * dist * 100})`);
            svg.style.opacity = String(this.snakeVisualOffsets[snakeId].opacity);
          }
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
    } else {
      SoundManager.getInstance().playPuzzle(preview.escapes ? 'line' : 'select');
    }

    this.snakeAnimating = false;
    this.snakeVisualOffsets = {};
    const prevCompleted = this.system.state.miniGames?.game_02?.completedLevels ?? [];
    const res = this.snakeBoard.move(snakeId);
    this.snakeSelectedId = res.escaped ? null : snakeId;
    this.message = res.message;

    if (res.status === 'won') {
      const level = this.snakeBoard.level;
      const firstClear = !prevCompleted.includes(level.number);
      const score = Math.max(100, (level.maxMoves - this.snakeBoard.movesUsed + 1) * 150 + level.number * 50);
      const rewardPart = getPart(level.rewardPartId);
      const diamonds = firstClear ? level.rewardDiamonds : 1;
      this.system.recordMiniGameResult('game_02', {
        completedLevel: level.number,
        score,
        rewardPartId: firstClear ? level.rewardPartId : undefined,
        diamonds,
        sessionWon: true,
      });
      this.snakeRewarded = {
        partName: firstClear ? rewardPart.name : 'Level Replay Bonus',
        detail: firstClear ? `${rewardPart.detail} · Tier ${rewardPart.tier}` : 'Already cleared — replay bonus awarded',
        diamonds,
        firstClear,
        score,
      };
      SoundManager.getInstance().playPuzzle('reward');
    } else if (res.status === 'lost') {
      this.system.consumeLife('game_02', 'moves', this.snakeAttemptId);
      SoundManager.getInstance().playPuzzle('invalid');
    }
    this.render();
  }

  private snakeContent(): string {
    const state = this.system.state;
    const progress = state.miniGames?.game_02;
    const unlockedMax = Math.min(SNAKE_LEVELS.length, progress?.currentLevel ?? 1);
    if (!this.snakeBoard) this.startSnakeLevel(unlockedMax);
    const board = this.snakeBoard!;
    const level = board.level;
    const arrows: Record<string, string> = { up: '▲', down: '▼', left: '◄', right: '►' };

    const cellMap = new Map<string, { snakeId: string; dir: string }>();
    for (const snake of board.snakes) {
      snake.cells.forEach(([r, c]) => {
        cellMap.set(`${r},${c}`, { snakeId: snake.id, dir: snake.direction });
      });
    }
    const wallSet = new Set(level.walls.map(([r, c]) => `${r},${c}`));
    const exitMap = new Map(level.exits.map((e) => [`${e.row},${e.col}`, e]));

    const cellsHtml: string[] = [];
    for (let r = 0; r < level.height; r++) {
      for (let c = 0; c < level.width; c++) {
        const k = `${r},${c}`;
        const occ = cellMap.get(k);
        const exit = exitMap.get(k);
        const isWall = wallSet.has(k);
        if (occ) {
          cellsHtml.push(`<button type="button" class="snake-cell snake-hit" data-snake-id="${occ.snakeId}" aria-label="Move snake ${occ.snakeId} ${occ.dir}" ${board.status !== 'playing' || this.snakePaused ? 'disabled' : ''}></button>`);
        } else if (isWall) {
          cellsHtml.push('<div class="snake-cell snake-wall" aria-hidden="true"></div>');
        } else if (exit) {
          cellsHtml.push(`<div class="snake-cell snake-exit" aria-label="Exit">${exit.direction ? arrows[exit.direction] : '◎'}</div>`);
        } else {
          cellsHtml.push('<div class="snake-cell snake-empty" aria-hidden="true"></div>');
        }
      }
    }

    const palette: Record<string, { body: string; stripe: string; eye: string }> = {
      emerald: { body: '#10b981', stripe: '#6ee7b7', eye: '#022c22' },
      cyan: { body: '#06b6d4', stripe: '#67e8f9', eye: '#083344' },
      amber: { body: '#f59e0b', stripe: '#fde68a', eye: '#451a03' },
      violet: { body: '#a855f7', stripe: '#e9d5ff', eye: '#2e1065' },
      rose: { body: '#f43f5e', stripe: '#fecdd3', eye: '#4c0519' },
      sky: { body: '#3b82f6', stripe: '#bfdbfe', eye: '#172554' },
    };
    const rotDeg: Record<string, number> = { right: 0, down: 90, left: 180, up: 270 };
    const snakesSvg = board.snakes.map((snake) => {
      const col = palette[snake.color] ?? palette.emerald;
      const pts = [...snake.cells].reverse().map(([r, c]) => `${c * 100 + 50},${r * 100 + 50}`).join(' ');
      const [hr, hc] = snake.cells[0];
      const hx = hc * 100 + 50, hy = hr * 100 + 50;
      const deg = rotDeg[snake.direction] ?? 0;
      const off = this.snakeVisualOffsets[snake.id];
      const tr = off ? `translate(${off.dx}, ${off.dy})` : '';
      const blockedCls = this.snakeBlockedId === snake.id ? 'snake-svg-blocked' : '';
      return `<g class="snake-svg-group ${blockedCls}" data-snake-svg="${snake.id}" ${tr ? `transform="${tr}"` : ''}>
        <polyline points="${pts}" fill="none" stroke="${col.body}" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="${pts}" fill="none" stroke="${col.stripe}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity="0.5"/>
        <g transform="translate(${hx},${hy}) rotate(${deg})">
          <circle r="33" fill="${col.body}" stroke="${col.stripe}" stroke-width="4"/>
          <circle cx="8" cy="-12" r="5" fill="#fff"/><circle cx="10" cy="-12" r="2.5" fill="${col.eye}"/>
          <circle cx="8" cy="12" r="5" fill="#fff"/><circle cx="10" cy="12" r="2.5" fill="${col.eye}"/>
          <path d="M18 -8 L29 0 L18 8" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>`;
    }).join('');

    return `<div class="snake-topbar">
      <div class="snake-level-meta">
        <span class="snake-diff-badge diff-${level.difficulty}">${level.difficulty.toUpperCase()}</span>
        <strong>Level ${level.number}: ${escapeHtml(level.name)}</strong>
      </div>
      ${renderGameHUD([
        { label: 'Moves', value: `${board.movesUsed} / ${level.maxMoves}`, accent: board.movesUsed >= level.maxMoves - 1 ? 'gold' : 'cyan' },
        { label: 'Collisions', value: `${board.collisions} / ${MAX_SNAKE_COLLISIONS}`, accent: board.collisions >= MAX_SNAKE_COLLISIONS ? 'purple' : 'cyan' },
        { label: 'Escaped', value: `${board.escapedIds.length} / ${level.snakes.length}`, accent: 'green' },
      ])}
      <label class="snake-level-select">Level <select id="snake-level-picker" aria-label="Select Snake Escape level">
        ${SNAKE_LEVELS.filter((l) => l.number <= unlockedMax).map((l) => `<option value="${l.number}" ${l.number === level.number ? 'selected' : ''}>${l.number} · ${l.name}</option>`).join('')}
      </select></label>
    </div>
    <div class="snake-stage">
      <div class="snake-board-wrap">
        <div class="snake-board" style="grid-template-columns:repeat(${level.width}, minmax(0, 1fr))" role="grid" aria-label="Snake Escape board">
          ${cellsHtml.join('')}
        </div>
        <svg class="snake-svg-layer" viewBox="0 0 ${level.width * 100} ${level.height * 100}" aria-hidden="true">
          ${snakesSvg}
        </svg>
      </div>
      <p class="puzzle-status" role="status">${escapeHtml(this.message)}</p>
      ${this.snakePaused ? `<div class="snake-overlay" role="dialog" aria-label="Game paused">
        <div class="snake-overlay-card"><h3>Game Paused</h3><p>Level ${level.number} · ${escapeHtml(level.name)}</p>
        <div class="snake-overlay-actions">
          <button type="button" class="workshop-primary arcade-tile-btn" data-action="snake-pause">Resume</button>
          <button type="button" class="workshop-secondary" data-action="snake-restart">Restart Level</button>
          <button type="button" class="workshop-secondary" data-action="hub">Return to Game Lab</button>
        </div></div></div>` : ''}
      ${board.status !== 'playing' ? `<div class="snake-overlay" role="status">
        <div class="snake-overlay-card">
          <span class="workshop-eyebrow">${board.status === 'won' ? 'GRID CLEARED' : board.collisions > MAX_SNAKE_COLLISIONS ? 'TOO MANY COLLISIONS' : 'OUT OF MOVES'}</span>
          <h3>${board.status === 'won' ? 'All Snakes Escaped!' : board.collisions > MAX_SNAKE_COLLISIONS ? 'Too Many Collisions!' : 'Path Still Blocked'}</h3>
          ${this.snakeRewarded ? renderRewardReveal(this.snakeRewarded.partName, `${this.snakeRewarded.detail} · +💎${this.snakeRewarded.diamonds}`, `SCORE ${this.snakeRewarded.score}`) : `<p>${board.collisions > MAX_SNAKE_COLLISIONS ? 'More than 3 collisions fails the level. Watch the arrow directions and try again.' : 'Try a different escape order to free every snake within the move limit.'}</p>`}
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
      <h3>Your next upgrade starts here.</h3><p>Match three hardware tiles. Finish the objective before moves run out to earn a PC part and ${WIN_DIAMONDS} diamonds.</p>
      <div class="puzzle-feature-row"><span>7 × 7 circuits</span><span>100 levels</span><span>24 hardware parts</span></div>
      <button class="workshop-primary" data-action="start">Start Puzzle 1 →</button>
      <p class="workshop-muted">100 welcome diamonds · Reward changes cost 5, 10, 20, then 25 each.</p></div>`;
    const level = getLevel(session.level), reward = getPart(session.rewardPartId), cost = rewardChangeCost(session.changeCount);
    const playing = session.status === 'playing';
    const remaining = session.board.cells.filter((cell) => cell.obstacle !== 'none').length;
    const hazard = session.board.hazardKind ?? session.board.cells.find((cell) => cell.obstacle !== 'none')?.obstacle ?? level.obstacle;
    const pool = HARDWARE_PARTS.filter((part) => part.tier === level.rewardTier && part.id !== reward.id);
    return `<div class="puzzle-reward"><div class="part-chip chip-${reward.slot}">${partIcon(reward.slot === 'psu' ? 'power' : reward.slot === 'cooling' ? 'fan' : reward.slot)}</div>
      <div class="reward-copy"><span class="workshop-eyebrow">${session.status === 'won' ? 'ADDED TO INVENTORY' : 'COMPLETE TO EARN · ×1'}</span><h3 data-reward-name>${reward.name}</h3><p>${reward.detail} · Tier ${reward.tier}</p></div>
      <button class="workshop-secondary" data-action="reward-picker" ${!playing ? 'disabled' : ''}>Change reward · 💎${cost}</button></div>
      ${this.changingReward && playing ? `<div class="reward-picker"><label for="reward-choice">Choose a different Tier ${reward.tier} part</label>
      <div><select id="reward-choice">${pool.map((part) => `<option value="${part.id}">${part.name} · ${part.detail}</option>`).join('')}</select>
      <button class="workshop-primary" data-action="change-reward" ${state.diamonds < cost ? 'disabled' : ''}>Confirm · 💎${cost}</button>
      <button class="workshop-secondary" data-action="cancel-reward">Cancel</button></div>
      <p>${state.diamonds < cost ? 'Not enough diamonds. Complete a puzzle to earn 5 more.' : 'Choose your replacement. The puzzle and objectives stay the same.'} Changes made: ${session.changeCount}.</p></div>` : ''}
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
      ${this.boardContent(playing)}<p class="puzzle-status" role="status">${escapeHtml(this.message || 'Tap two neighbors or swipe. Match 4 for a blaster; 5 for an RGB core.')}</p></div>
      ${this.lifelinesContent(playing)}</div>
      ${session.status !== 'playing' && !this.busy ? `<div class="puzzle-result ${session.status === 'won' ? 'result-win' : 'result-loss'}" role="status">
      <div><span class="workshop-eyebrow">${session.status === 'won' ? 'CIRCUIT COMPLETE' : 'OUT OF MOVES'}</span><h3>${session.status === 'won' ? `${reward.name} earned!` : 'One more route. You can do this.'}</h3>
      <p>${session.status === 'won' ? `×1 part added to inventory · +${WIN_DIAMONDS} diamonds. This reward is already saved.` : 'No part awarded. Retry keeps your reward and change-price progress.'}</p><p class="puzzle-completion-tip">${session.status === 'won' ? level.tip : ''}</p></div>
      ${session.status === 'won' ? `<div class="result-actions"><button class="workshop-primary" data-action="next">${session.level === 100 ? 'Play Again' : 'Next Puzzle →'}</button>
      <button class="workshop-secondary" data-action="inventory">Open Inventory</button>
      <label class="replay-label">Replay level <select id="replay-level" aria-label="Replay level">${PUZZLE_LEVELS.filter((entry) => entry.number <= state.highestUnlocked).map((entry) => `<option value="${entry.number}">${entry.number}</option>`).join('')}</select></label><button class="workshop-secondary" data-action="replay">Play</button></div>`
      : '<button class="workshop-primary" data-action="retry">Retry puzzle</button>'}</div>` : ''}`;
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
    return `<section class="puzzle-guide" aria-label="Puzzle guide"><h3>Match. Build. Power on.</h3><div class="tile-legend">${PIECES.map((piece) => `<span>${partIcon(piece)}<b>${PIECE_LABELS[piece]}</b></span>`).join('')}</div>
      <p>Swap neighboring parts to match three, or swipe one in any direction. An invalid swap costs no move. Collect the target <strong>and clear every hazard</strong> to earn the displayed inventory part.</p>
      <div class="puzzle-guide-rules"><p><b>Match 4 → Line blaster</b>Match it again to clear its entire row and column. It can trigger other specials.</p><p><b>Match 5 → RGB core</b>Match it again to clear every tile of its own part type. Cascades can create and activate more specials.</p>
      <p><b>Dust & heat</b>Match directly over them. Cooling Wave removes all heat.</p><p><b>Cable & virus</b>Match on or beside them. Cable tiles cannot swap. Virus spreads every third normal move; Cooling pauses it for three moves.</p></div>
      <p>All four lifelines spend their own charges and <strong>zero moves</strong>. Each normal match adds 1 charge, or 2–3 for cascades. At 6, earn Free Move → CPU → Cooling → GPU in order. A level's first clear also earns its listed booster. Click a selected lifeline again, Cancel, or Escape to cancel it without spending a charge.</p><button class="workshop-secondary" data-action="help">Back to puzzle</button></section>`;
  }

  private campaignContent(): string {
    const state = this.system.state, session = state.session;
    return `<section class="puzzle-campaign"><h3>Motherboard paths</h3><p>${state.completed.length}/100 circuits complete · Ten builds, ten parts each. Your lounge inventory rewards are shown before every puzzle.</p>
      ${session && session.status !== 'won' ? '<p>Finish or retry your current circuit before starting another. Its reward offer is preserved.</p>' : ''}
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

  private inventoryContent(): string {
    const state = this.system.state, stations = this.getStations();
    const available = state.parts.filter((part) => !part.stationId).length;
    return `<div class="inventory-summary"><div class="inv-stat-total"><strong>${state.parts.length}</strong><span>Total owned</span></div><div class="inv-stat-avail"><strong>${available}</strong><span>Available</span></div><div class="inv-stat-equipped"><strong>${state.parts.length - available}</strong><span>Installed</span></div></div>
      <p class="workshop-muted">Earn parts in Game Lab, then socket them into any PC. View equipped parts in the Rig Inspector, or detach them anytime.</p>
      ${!state.parts.length ? '<div class="inventory-empty"><span>▣</span><h3>Your next upgrade is waiting.</h3><p>Play a mini-game in Game Lab to collect a part.</p><button class="workshop-primary" data-action="hub">Open Game Lab →</button></div>' : `<div class="inventory-grid">${HARDWARE_PARTS.filter((definition) => state.parts.some((part) => part.partId === definition.id)).map((definition) => {
        const copies = state.parts.filter((part) => part.partId === definition.id);
        const free = copies.filter((part) => !part.stationId);
        return `<article class="inventory-card tier-${definition.tier}"><div class="inv-card-top"><div class="part-chip chip-${definition.slot}">${definition.slot.toUpperCase()}</div><span class="inv-tier-pill">TIER ${definition.tier}</span></div><span class="workshop-eyebrow">${definition.detail}</span><h3>${definition.name}</h3>
        <p class="inv-stock-line"><b>${free.length}</b> available · ${copies.length - free.length} installed · ${copies.length} owned</p>
        ${free.length && stations.length ? `<label>Attach to PC<select data-equip-station="${definition.id}">${stations.map((station) => `<option value="${escapeHtml(station.id)}">${escapeHtml(station.name)}</option>`).join('')}</select></label>
        <button class="workshop-primary" data-attach="${escapeHtml(free[0].id)}" data-part="${definition.id}" data-slot="${definition.slot}">Attach part</button><small class="equip-note" data-note="${definition.id}"></small>` : `<p class="workshop-muted">${!stations.length ? 'Build a PC to install this part.' : 'All copies are installed.'}</p>`}
        ${copies.filter((part) => part.stationId).map((part) => `<div class="installed-copy"><span>🖥 ${escapeHtml(stations.find((station) => station.id === part.stationId)?.name ?? 'PC')}</span>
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
    try { action(); } catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; }
    this.render();
  }

  private click(event: MouseEvent): void {
    if (this.suppressClick) { this.suppressClick = false; return; }
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled || this.busy) return;
    const action = button.dataset.action;
    if (action === 'close') { this.close(); return; }
    if (button.dataset.cell !== undefined) { this.selectCell(Number(button.dataset.cell)); return; }
    if (button.dataset.snakeId) {
      void this.executeSnakeMove(button.dataset.snakeId);
      return;
    }
    if (button.dataset.cookIng && this.cookingEngine) {
      this.cookingEngine.toggleIngredient(button.dataset.cookIng as IngredientId);
      SoundManager.getInstance().playPuzzle('select');
      this.render();
      return;
    }
    if (button.dataset.cookServe && this.cookingEngine) {
      const res = this.cookingEngine.serve(Number(button.dataset.cookServe));
      this.message = res.message;
      SoundManager.getInstance().playPuzzle(res.valid ? 'match' : 'invalid');
      if (this.cookingEngine.status === 'won') this.finishCookingSession();
      else this.render();
      return;
    }
    const custCard = (event.target as HTMLElement).closest<HTMLElement>('[data-cook-customer]');
    if (custCard && this.cookingEngine && !button.dataset.cookServe) {
      this.cookingEngine.selectCustomer(Number(custCard.dataset.cookCustomer));
      this.render();
      return;
    }
    this.run(() => {
      if (action === 'start' || action === 'next' || action === 'replay') {
        if (!this.requireLife()) return;
        const level = action === 'replay' ? Number(this.backdrop.querySelector<HTMLSelectElement>('#replay-level')?.value)
          : action === 'next' ? Math.min(100, (this.system.state.session?.level ?? 0) + 1) : 1;
        this.system.start(level); this.selected = null; this.booster = null; this.hint = []; this.message = ''; this.changingReward = false;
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
      else if (action === 'reward-picker') this.changingReward = !this.changingReward;
      else if (action === 'cancel-reward') this.changingReward = false;
      else if (action === 'change-reward') {
        const choice = this.backdrop.querySelector<HTMLSelectElement>('#reward-choice')!.value;
        this.system.changeReward(choice); this.changingReward = false; this.message = 'Reward updated and saved. Finish the puzzle to earn it.';
      } else if (action === 'inventory' || action === 'puzzle' || action === 'hub') {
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
      } else if (action === 'cook-start' && this.cookingEngine) {
        const res = this.cookingEngine.startCooking();
        this.message = res.message;
        SoundManager.getInstance().playPuzzle(res.valid ? 'cpu' : 'invalid');
      } else if (action === 'cook-clear' && this.cookingEngine) {
        this.cookingEngine.clearIngredients();
        this.message = 'Ingredients cleared.';
      } else if (action === 'city-pause') {
        if (this.cityEngine && this.cityEngine.status !== 'gameover') {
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
      } else if (button.dataset.attach) {
        const station = this.backdrop.querySelector<HTMLSelectElement>(`[data-equip-station="${button.dataset.part}"]`)!.value;
        this.system.attach(button.dataset.attach, station, button.dataset.slot as PartSlot);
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
