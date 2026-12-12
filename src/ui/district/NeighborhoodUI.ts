import { arenaElectricalDemand } from '../../data/infrastructure.ts';
import { BUS_MIN_REPUTATION } from '../../systems/NeighborhoodSystem.ts';
import { LOUNGE_FINISHES, LOUNGE_FINISH_KEYS } from '../../data/LoungeDesign.ts';
import { ARENA_EQUIPMENT, ARENA_ROUND_SECONDS, ARENA_PRICES, arenaTeams, ARENA_UNLOCK_LEVEL, arenaCapacity, arenaOffer, arenaScore } from '../../data/TournamentArena.ts';
import type { ArenaState } from '../../data/TournamentArena.ts';
import * as THREE from 'three';
import { DISTRICT_PLACES, MAX_LOUNGE_EXPANSIONS } from '../../data/world-layout.ts';
import type { WorldLocation } from '../../data/world-layout.ts';
import { CAFE_PRICE, EVENT_GOAL, FRONTAGE_NAMES, FRONTAGE_PRICES } from '../../systems/NeighborhoodSystem.ts';
import type { NeighborhoodSystem, WorldLighting, WorldView } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';
import { VR_MAX_SYSTEMS, VR_UNLOCK_LEVEL, VR_UNLOCK_REPUTATION, VR_UNLOCK_WING } from '../../data/VRRoom.ts';

export class NeighborhoodUI {
  private root: HTMLDivElement;
  private toolbar: HTMLDivElement;
  private labels: HTMLDivElement;
  private dialog: HTMLDivElement;
  private system: NeighborhoodSystem;
  private selected: WorldLocation | 'guide' | null = null;
  private error = '';
  private lastFocus: HTMLElement | null = null;
  private arenaViewing = false;
  private arenaBar: HTMLDivElement;
  public hasTournamentPass: () => boolean = () => false;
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
    this.toolbar = document.createElement('div'); this.toolbar.className = 'district-toolbar'; this.toolbar.hidden = true;
    this.labels = document.createElement('div'); this.labels.className = 'district-labels';
    this.dialog = document.createElement('div'); this.dialog.className = 'district-backdrop'; this.dialog.hidden = true;
    this.labels.innerHTML = DISTRICT_PLACES.map((place) => `<button class="world-hotspot" data-place="${place.id}"><span>${({ lounge: '⌂', workshop: '🎮', cafe: '☕', plaza: '🏆', bus: '▣', parking: 'P', expansion: '+' })[place.id]}</span>${place.label}</button>`).join('');
    this.arenaBar = document.createElement('div');
    this.arenaBar.className = 'arena-view-controls';
    this.arenaBar.hidden = true;
    this.arenaBar.innerHTML = '<button class="workshop-secondary" data-world-action="arena-exit">Back to district</button><button class="workshop-primary" data-world-action="arena-manage">Tournament controls</button><span data-arena-live></span>';
    this.root.append(this.labels, this.toolbar, this.arenaBar, this.dialog); parent.append(this.root);
    this.root.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!button || button.disabled || !this.canOpen()) return;
      if (button.dataset.place === 'plaza' && button.classList.contains('world-hotspot') && this.system.arena) { this.close(); this.onArenaView?.(); }
      else if (button.dataset.place) this.open(button.dataset.place as WorldLocation);
      else if (button.dataset.view) { this.close(); this.onView?.(button.dataset.view as WorldView); }
      else if (button.dataset.zoom) this.onZoom?.(Number(button.dataset.zoom));
      else void this.action(button.dataset.worldAction ?? '');
    });
    this.root.addEventListener('change', (event) => {
      if ((event.target as HTMLElement).id === 'district-lighting') {
        this.run(() => this.system.setLighting((event.target as HTMLSelectElement).value as WorldLighting));
      }
    });
    window.addEventListener('keydown', (event) => {
      if (!this.isOpen) return;
      event.stopImmediatePropagation();
      if (event.key === 'Escape') { event.preventDefault(); this.close(); }
      if (event.key === 'Tab') {
        const controls = [...this.dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input, select')];
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && (document.activeElement === first || !this.dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !this.dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
      }
    }, true);
    system.subscribe(() => this.updateSummary()); this.renderToolbar();
  }

  setArenaViewing(viewing: boolean): void {
    this.arenaViewing = viewing;
    this.arenaBar.hidden = !viewing;
    this.updateSummary();
  }

  get isOpen(): boolean { return this.selected !== null; }
  close(): void { this.selected = null; this.dialog.hidden = true; this.onModalChange?.(false); this.lastFocus?.focus(); }
  open(place: WorldLocation | 'guide'): void {
    if (!this.canOpen()) return;
    if (place === 'lounge') { this.close(); this.onView?.('lounge'); return; }
    if (place === 'workshop') { this.close(); this.onPuzzle?.(); return; }
    this.lastFocus = document.activeElement as HTMLElement; this.selected = place; this.error = ''; this.dialog.hidden = false;
    this.onModalChange?.(true); this.renderDialog(); this.dialog.querySelector<HTMLElement>('[data-world-action="close"]')?.focus();
  }

  refresh(): void { this.renderToolbar(); this.updateSummary(); if (this.isOpen) this.renderDialog(); }
  private renderToolbar(): void {
    const state = this.system.state;
    this.toolbar.innerHTML = `<div class="district-title"><span>PIXEL DISTRICT</span><strong data-shop-name>${escapeHtml(state.shopName)}</strong><small data-district-status></small></div>
      <div class="world-view-switch" role="group" aria-label="Camera view"><button data-view="lounge" aria-pressed="${state.view === 'lounge'}">⌂ Lounge</button><button data-view="neighborhood" aria-pressed="${state.view === 'neighborhood'}">▦ Neighborhood</button></div>
      <details class="district-options"><summary>Camera & district</summary><div class="district-tools"><label>Lighting<select id="district-lighting"><option value="evening">Evening</option><option value="day">Day</option><option value="night">Night</option><option value="auto">Day / night cycle</option></select></label>
      <button data-zoom="0.8" aria-label="Zoom in">+</button><button data-zoom="1.25" aria-label="Zoom out">−</button><button data-world-action="guide">District guide</button><button data-place="expansion">Property</button></div></details>`;
    this.toolbar.querySelector<HTMLSelectElement>('#district-lighting')!.value = state.lighting;
    this.root.dataset.view = state.view; this.updateSummary();
  }

  private updateSummary(): void {
    const state = this.system.state;
    this.root.dataset.view = state.view;
    this.toolbar.querySelector('[data-shop-name]')!.textContent = state.shopName;
    this.toolbar.querySelector('[data-district-status]')!.textContent = state.event?.status === 'active'
      ? `Cup: ${state.event.served}/${EVENT_GOAL} served · ${Math.ceil(state.event.remaining)}s left`
      : this.system.allowsBusArrivals() ? `Next bus in ${Math.ceil(state.busIn)}s · ${FRONTAGE_NAMES[state.frontageLevel]}` : this.system.isLoungeOpen() ? `Bus service requires ${BUS_MIN_REPUTATION}% popularity` : 'Lounge closed · Bus arrivals paused';
    this.toolbar.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === state.view)));
    const status = this.dialog.querySelector('[data-event-status]');
    if (status) status.textContent = state.event?.status === 'active'
      ? `${state.event.served}/${EVENT_GOAL} customers served · ${Math.ceil(state.event.remaining)} seconds remaining`
      : state.event?.status === 'won' ? 'Champion! $500 and +5 reputation have been saved.'
        : state.event?.status === 'expired' ? 'Time is up. Your next attempt is free.' : 'Ready for your first neighborhood title?';
    const start = this.dialog.querySelector<HTMLButtonElement>('[data-world-action="tournament"]'); if (start) start.disabled = state.event?.status === 'active';
    const arena = state.arena;
    const arenaButton = this.labels.querySelector<HTMLButtonElement>('[data-place="plaza"]');
    if (arenaButton) arenaButton.lastChild!.textContent = arena ? 'Enter Tournament Arena' : 'Tournament Plaza';
    if (arena) {
      const current = this.dialog.querySelector('[data-arena-status]');
      if (current) current.textContent = this.arenaStatus(arena);
      const indicator = this.arenaBar.querySelector('[data-arena-live]')!;
      indicator.textContent = this.arenaStatus(arena);
      const host = this.dialog.querySelector<HTMLButtonElement>('[data-world-action="arena-start"]');
      if (host?.disabled && !arena.active && !arena.postMatchRemaining) this.renderDialog();
    }
    const bus = this.dialog.querySelector('[data-bus-status]');
    if (bus) bus.textContent = this.system.allowsBusArrivals()
      ? `Next scheduled bus in ${Math.ceil(state.busIn)} seconds.` : `Buses run while the lounge is open and popularity is at least ${BUS_MIN_REPUTATION}%.`;
  }

  private arenaStatus(arena: ArenaState): string {
    if (arena.active) {
      const match = arena.active;
      const playSeconds = match.rounds.length * ARENA_ROUND_SECONDS;
      const phase = match.remaining > playSeconds ? 'Spectator check-in'
        : 'Round ' + Math.min(match.rounds.length, 1 + Math.floor((playSeconds - match.remaining) / ARENA_ROUND_SECONDS));
      const [scoreA, scoreB] = arenaScore(match);
      const [teamA, teamB] = arenaTeams(match);
      return phase + ' · ' + teamA.name + ' ' + scoreA + ' – ' + scoreB + ' ' + teamB.name + ' · ' + Math.ceil(match.remaining) + 's remaining';
    }
    if (!arena.last) return 'Ready for the first match';
    const score = arenaScore(arena.last);
    const winner = arenaTeams(arena.last)[score[0] > score[1] ? 0 : 1].name;
    return winner + ' won ' + score.join(' – ') + ' · $' + arena.last.prize + ' paid to the winners';
  }

  private arenaContent(arena: ArenaState | undefined): string {
    const money = (amount: number) => '$' + amount.toLocaleString();
    if (!arena) {
      const locked = this.system.getPlayerLevel() < ARENA_UNLOCK_LEVEL;
      return `<div class="district-card"><h3>Tournament Arena</h3><p>Build an indoor esports hall with two team stations, a live scoreboard and a ticketed grandstand.</p>
        <button class="workshop-primary" data-world-action="arena-build" ${locked ? 'disabled' : ''}>${locked ? 'Unlocks at level 6' : 'Build arena · ' + money(ARENA_PRICES[0])}</button></div>`;
    }
    const offer = arenaOffer(arena, this.system.getReputation());
    const active = arena.active || !!arena.postMatchRemaining;
    const report = arena.active ?? arena.last;
    return `<div class="district-card arena-management">
      <h3>Level ${arena.level}/5 · ${arena.level >= 3 ? '4v4' : '2v2'} Arena</h3>
      <p>Best of three · ${arenaCapacity(arena)} spectator seats</p>
      <strong data-arena-status>${this.arenaStatus(arena)}</strong>
      ${report ? `<p>${report.attendance} tickets · ${money(report.ticketRevenue)} ticket sales · ${money(report.sponsorRevenue)} sponsors</p>` : ''}
      <p><strong>Next event</strong> · ${money(offer.ticket)} per seat · ${money(offer.prize)} guaranteed winner prize</p>
      <div class="arena-actions">
        <button class="workshop-primary" data-world-action="arena-start" ${active ? 'disabled' : ''}>Host match</button>
        ${this.hasTournamentPass() ? `<button class="workshop-secondary" data-world-action="arena-pass" ${active ? 'disabled' : ''}>Host with Tournament Pass</button>` : ''}
        <button class="workshop-secondary" data-world-action="arena-enter">Enter arena</button>
      </div>
    </div>
    <div class="district-card">
      <h3>Arena upgrades</h3>
      <p>Electricity · ${(arena.active ? arenaElectricalDemand(arena.level).peak : arenaElectricalDemand(arena.level).idle).toFixed(2)} kW now · ${arenaElectricalDemand(arena.level).peak.toFixed(2)} kW peak
        ${arena.level < 5 ? '→ ' + arenaElectricalDemand(arena.level + 1).peak.toFixed(2) + ' kW after expansion' : ''}</p>

      ${arena.level < 5 ? `<button class="workshop-primary" data-world-action="arena-upgrade" ${active ? 'disabled' : ''}>Expand arena · ${money(ARENA_PRICES[arena.level])}</button>` : '<p>Arena fully upgraded</p>'}
      <div class="arena-equipment">${ARENA_EQUIPMENT.map((component,index) => {
        const level = arena.equipment[index];
        return `<div><strong>${component.name} · ${level}/5</strong><small>${component.benefit}</small>
          ${level === 5 ? '' : `<button class="workshop-secondary" data-world-action="arena-component-${index}" ${active ? 'disabled' : ''}>Upgrade · ${money(component.price * level)}</button>`}</div>`;
      }).join('')}</div>
    </div>`;
  }

  private renderDialog(): void {
    const state = this.system.state, expansion = this.getExpansion();
    const vr = this.getVRWing();
    const title = this.selected === 'guide' ? 'Welcome to Pixel District' : DISTRICT_PLACES.find((place) => place.id === this.selected)?.label ?? 'Your property';
    let content = '';
    const finishes = this.selected === 'expansion' ? LOUNGE_FINISH_KEYS.map((key) => {
      if (key === 'cooling') return '<div class="district-card"><h3>Air conditioning</h3><button class="workshop-secondary" data-world-action="cooling">Manage air conditioning</button></div>';
      const item = LOUNGE_FINISHES[key];
      const tier = state.loungeDesign?.[key] ?? 1;
      return `<div class="district-card"><span>${item.label} · LEVEL ${tier}/5</span><h3>${item.tiers[tier - 1]}</h3>
        ${tier < 5 ? `<button class="workshop-secondary" data-world-action="finish-${key}">Upgrade to ${item.tiers[tier]} · $${(item.price * tier).toLocaleString()}</button>` : '<p>Fully upgraded</p>'}</div>`;
    }).join('') : '';
    if (this.selected === 'expansion') content = `<p>Unlock up to ${MAX_LOUNGE_EXPANSIONS} wings on your reserved lot.</p>
      <label>Lounge name<input id="lounge-name" maxlength="28" value="${escapeHtml(state.shopName)}" autocomplete="off"></label><button data-world-action="rename" class="workshop-secondary">Save lounge name</button>
      <div class="district-card"><span>STOREFRONT · LEVEL ${state.frontageLevel}/3</span><h3>${FRONTAGE_NAMES[state.frontageLevel]}</h3><p>Neon signs, awnings, planters and entrance lights make your lounge a district landmark. Each upgrade adds +2 reputation and attracts visitors faster.</p>
      <button class="workshop-primary" data-world-action="frontage" ${state.frontageLevel >= 3 ? 'disabled' : ''}>${state.frontageLevel >= 3 ? 'Frontage complete' : `Upgrade frontage · $${FRONTAGE_PRICES[state.frontageLevel]}`}</button></div>
      <div class="district-card"><span>BUILDING · ${expansion.stage}/${MAX_LOUNGE_EXPANSIONS} WINGS</span><h3>${escapeHtml(expansion.name)}</h3><p>New floor space, a larger roof and a short construction animation. Existing PCs and attached parts stay in place.</p>
      <button class="workshop-primary" data-world-action="expand" ${expansion.stage >= MAX_LOUNGE_EXPANSIONS ? 'disabled' : ''}>${expansion.stage >= MAX_LOUNGE_EXPANSIONS ? 'All wings complete' : `Build next wing · $${expansion.price.toLocaleString()}`}</button></div>
      <div class="district-card"><span>VR WING · ${vr.count}/${VR_MAX_SYSTEMS} SYSTEMS</span><h3>Virtual Reality</h3>
      ${!vr.unlocked ? `<p>Requires expansion ${VR_UNLOCK_WING}, experience level ${VR_UNLOCK_LEVEL}, and ${VR_UNLOCK_REPUTATION}% reputation.</p>`
        : '<p>Open the wing and buy new systems at Reception.</p>'}
      <button class="workshop-secondary" data-world-action="vr-reception">Open Reception</button>
      ${vr.count ? '<button class="workshop-secondary" data-world-action="vr-view">View VR Wing</button>' : ''}</div><h3>Lounge design</h3>${finishes}`;
    else if (this.selected === 'cafe') content = `<div class="district-hero">☕</div><h3>Good games. Great neighbors.</h3><p>Partner with Pixel Bites to offer snacks to your players. Every gaming customer receives +5 satisfaction while the partnership is active.</p>
      <button class="workshop-primary" data-world-action="cafe" ${state.cafePartner ? 'disabled' : ''}>${state.cafePartner ? 'Café partnership active · +5 satisfaction' : `Partner with the café · $${CAFE_PRICE}`}</button>`;
    else if (this.selected === 'plaza') content = `${this.arenaContent(state.arena)}<div class="district-hero">🏆</div><h3>Neighborhood Cup</h3><p>Serve ${EVENT_GOAL} paying gaming customers within 120 seconds to earn $500 and +5 reputation. Entry is free. Time pauses while you play puzzles or manage your parts.</p>
      <div class="district-card"><strong data-event-status></strong><p>District titles won: ${state.eventsWon}</p></div><button class="workshop-secondary" data-world-action="tournament">Start Neighborhood Cup</button>`;
    else if (this.selected === 'bus') content = `<div class="district-hero">▣</div><h3>Circuit Line arrivals</h3><p>Passenger numbers vary with time, reputation, pricing and lounge capacity. They use the zebra crossing and wait outside until a reception place or lounge facility opens up.</p><p data-bus-status></p>`;
    else if (this.selected === 'parking') content = `<div class="district-hero">P</div><h3>Visitor parking & bicycle racks</h3><p>A small parking area and bicycle stands give the street a welcoming entrance. The pavement and doorway remain clear for customers.</p>`;
    else content = `<p>Your lounge is the heart of a compact gaming neighborhood. Pan with right-drag or one finger; zoom with the wheel, pinch or the + / − buttons.</p>
      <div class="district-guide">${DISTRICT_PLACES.map((place) => `<button class="workshop-secondary" data-place="${place.id}">${place.label} →</button>`).join('')}</div>
      <p>Grow from a local gaming corner into the district flagship. Play puzzles at Build & Boot, connect earned hardware to your PCs, partner with the café and compete in the Neighborhood Cup.</p>`;
    this.dialog.innerHTML = `<section class="district-dialog" role="dialog" aria-modal="true" aria-labelledby="district-dialog-title"><header><div><span>PIXEL DISTRICT</span><h2 id="district-dialog-title">${title}</h2></div><button data-world-action="close" aria-label="Close district panel">✕</button></header>
      <p class="workshop-error" role="alert" ${this.error ? '' : 'hidden'}>${escapeHtml(this.error)}</p>${content}<footer>Your lounge stays open while you explore the district.</footer></section>`;
    this.updateSummary();
  }

  private run(action: () => void): void {
    this.error = '';
    try { action(); } catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; }
    this.renderToolbar(); if (this.isOpen) this.renderDialog();
  }

  private async action(action: string): Promise<void> {
    if (action === 'close') { this.close(); return; }
    if (action === 'cooling') { this.close(); this.onOpenCooling?.(); return; }
    if (action === 'arena-enter') { this.close(); this.onArenaView?.(); return; }
    if (action === 'arena-exit') { this.onExitArena?.(); return; }
    if (action === 'arena-manage') { this.open('plaza'); return; }
    if (action === 'guide') { this.open('guide'); return; }
    if (action === 'vr-view' || action === 'vr-reception') {
      this.close();
      this.toolbar.hidden = true;
      const toggle = this.root.parentElement?.querySelector<HTMLElement>('[data-hud="district"]');
      toggle?.setAttribute('aria-expanded', 'false');
      toggle?.focus();
      if (action === 'vr-view') this.onViewVRWing?.();
      else this.onOpenVRReception?.();
      return;
    }
    if (action === 'expand') {
      const button = this.dialog.querySelector<HTMLButtonElement>('[data-world-action="expand"]'); if (button) button.disabled = true;
      try { if (!await this.onExpand?.()) this.error = 'This wing requires level 3 and enough cash.'; }
      catch (error) { this.error = error instanceof Error ? error.message : 'Please try again.'; }
      this.renderDialog(); return;
    }
    this.run(() => {
      if (action === 'rename') this.system.rename(this.dialog.querySelector<HTMLInputElement>('#lounge-name')!.value);
      else if (action === 'frontage') this.system.upgradeFrontage();
      else if (action.startsWith('finish-')) {
        const key = LOUNGE_FINISH_KEYS.find((finish) => action === `finish-${finish}`);
        if (key) this.system.upgradeLoungeFinish(key);
      }
      else if (action === 'cafe') this.system.partnerCafe();
      else if (action === 'tournament') this.system.startEvent();
      else if (action === 'arena-build') this.system.buildArena();
      else if (action === 'arena-start' || action === 'arena-pass') this.system.startArenaMatch(action === 'arena-pass');
      else if (action === 'arena-upgrade') this.system.upgradeArena();
      else if (action.startsWith('arena-component-')) this.system.upgradeArena(Number(action.slice('arena-component-'.length)));
    });
  }

  update(camera: THREE.Camera): void {
    const state = this.system.state;
    this.labels.hidden = this.arenaViewing || state.view !== 'neighborhood';
    if (this.labels.hidden) return;
    for (const place of DISTRICT_PLACES) {
      const entrance = place.id === 'plaza' && state.arena;
      const point = (entrance ? new THREE.Vector3(place.x, 2.5, 20.1) :
        this.getLocationPoint?.(place.id) ?? new THREE.Vector3(place.x, place.y, place.z)).project(camera);
      const button = this.labels.querySelector<HTMLElement>(`[data-place="${place.id}"]`)!;
      button.hidden = Math.abs(point.x) > .98 || Math.abs(point.y) > .95 || point.z < -1 || point.z > 1;
      button.style.left = `${(point.x + 1) / 2 * window.innerWidth}px`;
      button.style.top = `${(1 - point.y) / 2 * window.innerHeight}px`;
    }
  }
}
