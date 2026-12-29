import { tournamentDisplay } from './SettingsDialog.ts';
import type { DiamondPayments } from './DiamondPayments.ts';
import type { DiamondPayment } from './../data/DiamondEconomy.ts';
import { upgradeBoard, upgradeShell } from './UpgradeModel.ts';
import { bindDrawerHandle, bindMobileDetails } from './UtilityDrawer.ts';
import { BUS_MIN_REPUTATION, FRONTAGE_PRICES } from '../systems/NeighborhoodSystem.ts';
import { LOUNGE_FINISHES, LOUNGE_FINISH_KEYS } from '../data/LoungeDesign.ts';
import { ARENA_PRICES, ARENA_EQUIPMENT, upgradeCost, showPhase, showTime, SHOW_SECONDS, arenaCommentary, ARENA_ROUND_SECONDS, arenaPhase, arenaRound, arenaTeams, arenaScore } from '../data/TournamentArena.ts';
import type { ArenaState } from '../data/TournamentArena.ts';
import * as THREE from 'three';
import { DISTRICT_PLACES } from '../data/world-layout.ts';
import type { WorldLocation } from '../data/world-layout.ts';
import { EVENT_GOAL } from '../systems/NeighborhoodSystem.ts';
import type { NeighborhoodSystem, WorldView } from '../systems/NeighborhoodSystem.ts';
import { escapeHtml } from './html.ts';
import { dismissOnBackdrop, isOutsideDialog } from './BackdropDismissal.ts';
import { renderPropertyDialog } from './property/PropertyDialog.ts';
import type { PropertyTab } from './property/PropertyDialog.ts';
import { arenaPowerStatus, renderTournamentDialog } from './tournament/TournamentDialog.ts';
import type { TournamentTab } from './tournament/TournamentDialog.ts';
import { renderCafeDialog } from './cafe/CafeDialog.ts';
import { renderVisitorAccessDialog } from './visitor-access/VisitorAccessDialog.ts';

export class NeighborhoodUI {
  payments?: DiamondPayments;
  private root: HTMLDivElement;
  private labels: HTMLDivElement;
  private dialog: HTMLDivElement;
  private facilityDialog = document.createElement('dialog');
  private propertyTab: PropertyTab = 'property';
  private arenaItem?: number;
  private tournamentTab: TournamentTab = 'arena';
  private expanding = false;
  private get activeDialog(): HTMLElement {
    return this.usesFacilityDialog ? this.facilityDialog : this.dialog;
  }
  private get usesFacilityDialog(): boolean {
    return this.selected === 'expansion' || this.selected === 'plaza' || this.selected === 'cafe'
      || this.selected === 'bus' || this.selected === 'parking';
  }
  private system: NeighborhoodSystem;
  private selected: WorldLocation | 'guide' | null = null;
  private error = '';
  private lastFocus: HTMLElement | null = null;
  private arenaViewing = false;
  private arenaBar: HTMLDivElement;
  public hasTournamentPass: () => boolean = () => false;
  public canReachArena?: () => boolean;
  public onPlanMatch?: (game?: string) => void;
  public onArenaView?: () => void;
  public onExitArena?: () => void;
  public onView?: (view: WorldView) => void;
  public onPuzzle?: () => void;
  public onExpand?: () => Promise<boolean>;
  public onOpenVRReception?: () => void;
  public onOpenCooling?: () => void;
  public onViewVRWing?: () => void;
  public getVRWing = () => ({ count: 0, unlocked: false });
  public onZoom?: (factor: number) => void;
  public onModalChange?: (open: boolean) => void;
  public canOpen: () => boolean = () => true;
  public getLocationPoint?: (id: WorldLocation) => THREE.Vector3 | null;
  public getExpansion: () => { stage: number; price: number; name: string } = () => ({ stage: 0, price: 500, name: 'North VIP Wing' });

  constructor(parent: HTMLElement, system: NeighborhoodSystem) {
    this.system = system;
    this.root = document.createElement('div'); this.root.className = 'district-ui';
    this.labels = document.createElement('div'); this.labels.className = 'district-labels';
    this.labels.hidden = true;
    this.dialog = document.createElement('div'); this.dialog.className = 'district-backdrop'; this.dialog.hidden = true;
    this.labels.innerHTML = DISTRICT_PLACES.map((place) => `<button class="world-hotspot" data-place="${place.id}"><span>${({ lounge: '⌂', workshop: '🎮', cafe: '☕', plaza: '🏆', bus: '▣', parking: 'P', expansion: '+' })[place.id]}</span>${place.label}</button>`).join('');
    this.arenaBar = document.createElement('div');
    this.arenaBar.className = 'arena-view-controls';
    this.arenaBar.hidden = true;
    this.arenaBar.innerHTML = '<button data-world-action="arena-exit">Back</button><button data-world-action="arena-manage">Tournament controls</button><span data-arena-live></span><span data-commentary aria-live="polite" hidden></span>';
    dismissOnBackdrop(this.facilityDialog, () => this.close(), event => isOutsideDialog(event, this.facilityDialog));
    this.facilityDialog.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
    this.root.append(this.labels, this.arenaBar, this.dialog, this.facilityDialog); parent.append(this.root);
    this.root.addEventListener('click', async (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!button || button.disabled) return;
      if (this.usesFacilityDialog && button.dataset.worldAction === 'close') { this.close(); return; }
      if (!this.canOpen()) return;
      const tab = button.dataset.propertyTab;
      if (tab === 'property' || tab === 'design' || tab === 'vr') {
        this.propertyTab = tab;
        this.renderDialog();
        this.facilityDialog.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
        return;
      }
      const tournamentTab = button.dataset.tournamentTab;
      if (tournamentTab === 'arena' || tournamentTab === 'upgrades' || tournamentTab === 'cup') {
        this.tournamentTab = tournamentTab;
        this.renderDialog();
        this.facilityDialog.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
        return;
      }
      if (button.dataset.place) this.open(button.dataset.place as WorldLocation);
      else if (button.dataset.view) { this.close(); this.onView?.(button.dataset.view as WorldView); }
      else if (button.dataset.zoom) this.onZoom?.(Number(button.dataset.zoom));
      else {
        const payment = await this.payments?.authorize(button);
        if (payment !== false) void this.action(button.dataset.worldAction ?? '', payment);
      }
    });
    window.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') { event.preventDefault(); this.close(); }
      if (event.key === 'Tab' && !this.usesFacilityDialog) {
        const controls = [...this.dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input, select')];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !this.dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !this.dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
      }
    }, true);
    system.subscribe(() => this.updateSummary()); this.updateSummary();
  }

  setArenaViewing(viewing: boolean): void {
    this.arenaViewing = viewing;
    this.arenaBar.hidden = !viewing;
    this.updateSummary();
  }

  get isOpen(): boolean { return this.selected !== null; }
  close(): void {
    this.selected = null;
    this.facilityDialog.close();
    this.dialog.hidden = true;
    this.onModalChange?.(false);
    this.lastFocus?.focus();
  }
  open(place: WorldLocation | 'guide'): void {
    if (!this.canOpen()) return;
    if (place === 'lounge') { this.close(); this.onView?.('lounge'); return; }
    if (place === 'workshop') { this.close(); this.onPuzzle?.(); return; }
    if (!this.isOpen) this.lastFocus = document.activeElement as HTMLElement;
    this.selected = place;
    this.error = '';
    this.dialog.hidden = this.usesFacilityDialog;
    if (place === 'expansion') this.propertyTab = 'property';
    if (place === 'plaza') { this.tournamentTab = 'arena'; this.arenaItem = undefined; }
    if (!this.usesFacilityDialog) this.facilityDialog.close();
    this.onModalChange?.(true);
    this.renderDialog();
    if (this.usesFacilityDialog && !this.facilityDialog.open) this.facilityDialog.showModal();
    this.activeDialog.querySelector<HTMLElement>('[data-world-action="close"]')?.focus();
  }

  openArenaUpgrades(index?: number): void {
    this.open('plaza');
    if (this.selected !== 'plaza') return;
    this.arenaItem = index;
    this.tournamentTab = 'upgrades';
    this.renderDialog();
    this.activeDialog.querySelector<HTMLElement>('[data-world-action="close"]')?.focus({preventScroll:true});
  }
  refresh(): void { this.updateSummary(); if (this.isOpen) this.renderDialog(); }
  private updateSummary(): void {
    const state = this.system.state;
    this.root.dataset.view = state.view;
    const status = this.activeDialog.querySelector('[data-event-status]');
    if (status) status.textContent = state.event?.status === 'active'
      ? `${state.event.served}/${EVENT_GOAL} customers served · ${Math.ceil(state.event.remaining)} seconds remaining`
      : state.event?.status === 'won' ? 'Champion! $500 and +5 reputation have been saved.'
        : state.event?.status === 'expired' ? 'Time is up. Your next attempt is free.' : 'Ready for your first neighborhood title?';
    const start = this.activeDialog.querySelector<HTMLButtonElement>('[data-world-action="tournament"]'); if (start) start.disabled = state.event?.status === 'active';
    const arena = state.arena;
    const arenaButton = this.labels.querySelector<HTMLButtonElement>('[data-place="plaza"]');
    if (arenaButton) arenaButton.lastChild!.textContent = arena ? 'Tournament controls' : 'Tournament Plaza';
    if (arena) {
      const lock = this.activeDialog.querySelector<HTMLElement>('[data-arena-lock]');
      if (lock) lock.hidden = !arena.active && !arena.postMatchRemaining;
      const watch = this.activeDialog.querySelector('[data-world-action="arena-enter"]');
      if (watch) watch.textContent = arena.active || arena.postMatchRemaining ? 'Watch match' : 'View arena';
      const current = this.activeDialog.querySelector('[data-arena-status]');
      if (current) current.textContent = this.arenaStatus(arena);
      const indicator = this.arenaBar.querySelector('[data-arena-live]')!;
      indicator.toggleAttribute('hidden', !tournamentDisplay.status);
      indicator.textContent = this.arenaStatus(arena);
      this.updateCommentary(arena);
      this.activeDialog.querySelectorAll<HTMLButtonElement>('[data-idle-arena-action]').forEach(button => {
        button.disabled = !!arena.active || !!arena.postMatchRemaining;
      });
      const power = this.activeDialog.querySelector('[data-arena-power]');
      if (power) power.textContent = arenaPowerStatus(arena);
    }
    const bus = this.activeDialog.querySelector('[data-bus-status]');
    if (bus) bus.textContent = this.system.allowsBusArrivals()
      ? `Next scheduled bus in ${Math.ceil(state.busIn)} seconds.` : `Buses run while the lounge is open and popularity is at least ${BUS_MIN_REPUTATION}%.`;
  }

  private updateCommentary(arena: ArenaState): void {
    const cue = this.arenaViewing ? arenaCommentary(arena) : undefined;
    const caption = this.arenaBar.querySelector<HTMLElement>('[data-commentary]')!;
    const text = cue ? (cue.host ? 'Analyst · ' : 'Anchor · ') + cue.line : '';
    if (caption.textContent !== text) caption.textContent = text;
    caption.hidden = !cue || !tournamentDisplay.commentary;

  }

  private arenaStatus(arena: ArenaState): string {
    const live = arena.active ?? (arena.postMatchRemaining ? arena.last : null);
    if (arena.active?.remaining === 0) return 'Saving match result…';
    if (live?.show) {
      const left = Math.ceil(SHOW_SECONDS - showTime(arena));
      const [a,b] = arenaTeams(live);
      return showPhase(arena) + ' · ' + a.name + ' ' + arenaScore(live).join(' – ') + ' ' + b.name +
        ' · ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }
    if (arena.active) {
      const match = arena.active;
      const playSeconds = match.rounds.length * ARENA_ROUND_SECONDS;
      const checkIn = match.remaining > playSeconds;
      const phase = checkIn ? 'Check-in' : 'Round ' + arenaRound(match);
      const seconds = checkIn ? match.remaining - playSeconds : (match.remaining % ARENA_ROUND_SECONDS || ARENA_ROUND_SECONDS);
      const [scoreA, scoreB] = arenaScore(match);
      const [teamA, teamB] = arenaTeams(match);
      return phase + ' · ' + teamA.name + ' ' + scoreA + ' – ' + scoreB + ' ' + teamB.name + ' · ' + Math.ceil(seconds) + 's remaining';
    }
    if (!arena.last) return 'Ready for the first match';
    const score = arenaScore(arena.last);
    const winner = arenaTeams(arena.last)[score[0] > score[1] ? 0 : 1].name;
    const phase = arenaPhase(arena);
    if (phase === 'exit') return winner + ' won · Guests leaving · ' + Math.ceil(arena.postMatchRemaining!) + 's';
    return winner + ' won ' + score.join(' – ') + ' · $' + arena.last.prize + ' paid to the winners';
  }

  private offerUpgrades(): void {
    const state = this.system.state;
    for (const button of this.facilityDialog.querySelectorAll<HTMLButtonElement>('[data-world-action]')) {
      const action = button.dataset.worldAction!;
      const key = LOUNGE_FINISH_KEYS.find(key => action === 'finish-' + key);
      if (key) this.payments?.offer(button, LOUNGE_FINISHES[key].price * (state.loungeDesign?.[key] ?? 1));
      if (action === 'frontage') this.payments?.offer(button, FRONTAGE_PRICES[state.frontageLevel], 'Frontage');
      const arena = state.arena;
      if (!arena) continue;
      if (action === 'arena-upgrade') this.payments?.offer(button, ARENA_PRICES[arena.level], 'Arena expansion');
      if (action.startsWith('arena-component-')) {
        const index = Number(action.slice('arena-component-'.length));
        this.payments?.offer(button, upgradeCost(arena, index), ARENA_EQUIPMENT[index].name);
      }
    }
  }

  private renderDialog(): void {
    const state = this.system.state;
    if (this.usesFacilityDialog) {
      const variant = this.selected === 'expansion' ? 'property' : this.selected === 'plaza' ? 'tournament'
        : this.selected === 'cafe' ? 'cafe' : 'visitor-access';
      this.facilityDialog.className = `stats-modal-card utility-panel district-facility-dialog ${variant}-dialog`;
      this.facilityDialog.setAttribute('aria-labelledby', `${variant}-dialog-title`);
    }
    if (this.selected === 'expansion') {
      this.facilityDialog.innerHTML = renderPropertyDialog(this.propertyTab, state, this.getExpansion(), this.getVRWing(), this.error, this.expanding);
      upgradeShell(this.facilityDialog, 'property-' + this.propertyTab);
      upgradeBoard(this.facilityDialog, this.facilityDialog.querySelector<HTMLElement>('.utility-units')!,
        this.propertyTab === 'design' ? 'Design Upgrades' : this.propertyTab === 'vr' ? 'VR Wing' : 'Property Upgrades');
      this.offerUpgrades();
      return;
    }
    if (this.selected === 'plaza') {
      const previousSlot = this.facilityDialog.querySelector<HTMLElement>('[data-slot][aria-pressed="true"]')?.dataset.slot;
      const telemetryOpen = this.facilityDialog.querySelector<HTMLDetailsElement>('.utility-telemetry-bar details')?.open;
      const previousBody = this.facilityDialog.querySelector<HTMLElement>('.utility-body');
      const keepScroll = this.facilityDialog.open && this.tournamentTab === 'upgrades' &&
        this.facilityDialog.querySelector('[data-tournament-tab="upgrades"][aria-pressed="true"],[data-arena-lock]');
      const drawerScroll = keepScroll ? this.facilityDialog.scrollTop : 0;
      const scrollTop = keepScroll ? previousBody?.scrollTop ?? 0 : 0;
      const openDetails = keepScroll
        ? Array.from(previousBody?.querySelectorAll('details') ?? [], detail => detail.open) : [];
      const focusAction = keepScroll && previousBody?.contains(document.activeElement) &&
        (document.activeElement as HTMLElement).dataset.worldAction;
      this.facilityDialog.innerHTML = renderTournamentDialog(
        this.tournamentTab, state.arena, this.system.getPlayerLevel(), this.system.getReputation(),
        this.hasTournamentPass(), state.eventsWon, this.error, state.arena ? this.arenaStatus(state.arena) : '', this.system.publisherOffers(), this.arenaItem,
      );
      const handle = this.facilityDialog.querySelector<HTMLElement>('.utility-drawer-handle')!;
      bindDrawerHandle(handle, () => this.close());
      const slots = this.facilityDialog.querySelectorAll<HTMLButtonElement>('[data-slot]');
      const cards = this.facilityDialog.querySelectorAll<HTMLElement>('[data-equipment]');
      const select = (key: string) => {
        slots.forEach(slot => slot.setAttribute('aria-pressed', String(slot.dataset.slot === key)));
        cards.forEach(card => { card.dataset.selected = String(card.dataset.equipment === key); });
      };
      slots.forEach(slot => {
        slot.onclick = event => {
          event.stopPropagation();
          select(slot.dataset.slot!);
        };
      });
      if (keepScroll && previousSlot && Array.from(slots).some(slot => slot.dataset.slot === previousSlot)) {
        select(previousSlot);
      } else if (this.arenaItem !== undefined && cards.length > 1) {
        select(String(this.arenaItem));
      }
      const telemetry = this.facilityDialog.querySelector<HTMLDetailsElement>('.utility-telemetry-bar details');
      if (telemetry && keepScroll) telemetry.open = !!telemetryOpen;
      this.updateSummary();
      if (keepScroll) {
        const body = this.facilityDialog.querySelector<HTMLElement>('.utility-body')!;
        body.querySelectorAll('details').forEach((detail, index) => { detail.open = !!openDetails[index]; });
        if (focusAction) {
          body.querySelector<HTMLElement>('[data-world-action="' + CSS.escape(focusAction) + '"]')
            ?.focus({ preventScroll: true });
        }
      }
      cards.forEach(bindMobileDetails);
      const area = ['station','desk','chair','scoreboard','seating','lighting','broadcast','camera',
        'podium','entrance','sound','vending','vending','vip','security'][this.arenaItem ?? -1] ?? 'arena';
      upgradeShell(this.facilityDialog, 'tournament-' + area);
      if (this.tournamentTab === 'upgrades') {
        upgradeBoard(this.facilityDialog, this.facilityDialog.querySelector<HTMLElement>('.utility-units')!,
          'Tournament Upgrades', '[data-equipment]', 'arena-' + this.arenaItem);
        this.offerUpgrades();
      }
      if (keepScroll && previousBody) {
        this.facilityDialog.querySelector<HTMLElement>('.utility-body')!.scrollTop = scrollTop;
      }
      this.facilityDialog.scrollTop = drawerScroll;
      return;
    }
    if (this.selected === 'cafe') {
      this.facilityDialog.innerHTML = renderCafeDialog(state.cafePartner, this.error);
      upgradeShell(this.facilityDialog, 'cafe');
      upgradeBoard(this.facilityDialog, this.facilityDialog.querySelector<HTMLElement>('.utility-units')!, 'Café Partnership');
      return;
    }
    if (this.selected === 'bus' || this.selected === 'parking') {
      this.facilityDialog.classList.add('upgrade-model', this.selected + '-details-model');
      this.facilityDialog.innerHTML = renderVisitorAccessDialog(this.selected);
      this.updateSummary();
      return;
    }
    const title = 'Welcome to Pixel District';
    const content = `<p>Your lounge is the heart of a compact gaming neighborhood. Pan with right-drag or one finger; zoom with the wheel, pinch or the + / − buttons.</p>
      <div class="district-guide">${DISTRICT_PLACES.map((place) => `<button class="workshop-secondary" data-place="${place.id}">${place.label} →</button>`).join('')}</div>
      <p>Grow from a local gaming corner into the district flagship. Play puzzles at Build & Boot, connect earned hardware to your PCs, partner with the café and compete in the Neighborhood Cup.</p>`;
    this.dialog.innerHTML = `<section class="district-dialog" role="dialog" aria-modal="true" aria-labelledby="district-dialog-title"><header><div><span>PIXEL DISTRICT</span><h2 id="district-dialog-title">${title}</h2></div><button type="button" class="game-close-btn" data-world-action="close" aria-label="Close district panel">✕</button></header>
      <p class="workshop-error" role="alert" ${this.error ? '' : 'hidden'}>${escapeHtml(this.error)}</p>${content}<footer>Your lounge stays open while you explore the district.</footer></section>`;
    this.updateSummary();
  }

  private run(action: () => void): void {
    this.error = '';
    try { action(); } catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; }
    this.updateSummary(); if (this.isOpen) this.renderDialog();
  }

  private async action(action: string, payment?: DiamondPayment): Promise<void> {
    if (action === 'close') { this.close(); return; }
    if (action === 'cooling') { this.close(); this.onOpenCooling?.(); return; }
    if (this.onPlanMatch && (action === 'arena-start' || action.startsWith('publisher-'))) {
      this.close();
      this.onPlanMatch(action.startsWith('publisher-') ? action.slice(10) : undefined);
      return;
    }
    if (action === 'arena-enter') { this.close(); if (!this.arenaViewing) this.onArenaView?.(); return; }
    if (action === 'arena-exit') { this.onExitArena?.(); return; }
    if (action === 'arena-manage') { this.open('plaza'); return; }
    if (action === 'guide') { this.open('guide'); return; }
    if (action === 'vr-view' || action === 'vr-reception') {
      this.close();
        const toggle = this.root.parentElement?.querySelector<HTMLElement>('[data-hud="district"]');
      toggle?.setAttribute('aria-expanded', 'false');
      toggle?.focus();
      if (action === 'vr-view') this.onViewVRWing?.();
      else this.onOpenVRReception?.();
      return;
    }
    if (action === 'expand') {
      if (this.expanding) return;
      this.expanding = true;
      this.error = '';
      this.renderDialog();
      try { if (!await this.onExpand?.()) this.error = 'This wing requires level 3 and enough cash.'; }
      catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; }
      finally { this.expanding = false; }
      if (this.selected === 'expansion') this.renderDialog();
      return;
    }
    this.run(() => {
      if (action === 'rename') this.system.rename(this.facilityDialog.querySelector<HTMLInputElement>('#lounge-name')!.value);
      else if (action === 'frontage') this.system.upgradeFrontage(payment);
      else if (action.startsWith('finish-')) {
        const key = LOUNGE_FINISH_KEYS.find((finish) => action === `finish-${finish}`);
        if (key) this.system.upgradeLoungeFinish(key, payment);
      }
      else if (action === 'cafe') this.system.partnerCafe();
      else if (action === 'tournament') this.system.startEvent();

      else if (action === 'arena-start' || action === 'arena-pass' || action.startsWith('publisher-')) {
        if (this.canReachArena && !this.canReachArena()) {
          throw new Error('Clear a path from the main gate to the tournament entrance before hosting.');
        }
        this.system.startArenaMatch(action === 'arena-pass', action.startsWith('publisher-') ? action.slice(10) : undefined);
        this.close();
        if (!this.arenaViewing) this.onArenaView?.();
      }
      else if (action === 'arena-upgrade') this.system.upgradeArena(undefined, false, payment);
      else if (action.startsWith('arena-component-')) this.system.upgradeArena(Number(action.slice('arena-component-'.length)), false, payment);
    });
  }

  update(_camera: THREE.Camera): void {
    this.labels.hidden = true;
  }
}
