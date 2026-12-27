import { BUILDABLE_ITEMS, BuildableItem } from '../data/assets.ts';
import { PlacementSystem } from '../systems/PlacementSystem.ts';
import { EconomySystem } from '../systems/EconomySystem.ts';

const paths: Record<string, string> = {
  all: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  station: '<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5m-5 0h10"/>',
  facility: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h4"/>',
  decor: '<path d="M5 13h14L15 3H9L5 13zm7 0v8m-5 0h10"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/>',
  sofa: '<path d="M5 12V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M5 18v3m14-3v3M3 12h4v4h10v-4h4v6H3z"/>',
  arcade: '<path d="M5 3h14v18H5zM8 6h8v7H8zM8 17h3m4 0h1"/>',
};
const icon = (name: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.all}</svg>`;

export class BuildMenu {
  private element: HTMLElement;
  private activeCategory = 'all';
  private view: 'grid' | 'list' = 'grid';
  private placing = false;
  private nextPrice = 500;
  private infoTrigger?: HTMLElement;
  public onBuyStation?: (item: BuildableItem) => Promise<void>;
  public onExpandClick?: () => void;

  constructor(parent: HTMLElement, private placementSystem: PlacementSystem, private economySystem: EconomySystem) {
    try { if (localStorage.getItem('build-menu-view') === 'list') this.view = 'list'; } catch { }
    this.element = document.createElement('div');
    this.element.className = 'build-container compact-build';
    this.render();
    const backdrop = document.createElement('div');
    backdrop.className = 'build-menu-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    parent.append(backdrop, this.element);
    this.setupListeners();
    placementSystem.onValidationChanged = (message) => {
      const status = this.get('#placement-status');
      status.textContent = message;
      status.hidden = !message;
    };
  }
  private get(selector: string): HTMLElement { return this.element.querySelector<HTMLElement>(selector)!; }
  private render(): void {
    this.element.innerHTML = `
      <div class="build-controls-bar">
        <button id="btn-toggle-build" class="primary-action-btn" aria-expanded="false">🛠 Build Mode</button>
        <button id="btn-expand-room" class="secondary-btn"><span id="expand-btn-text">⤢ Expand Room ($500)</span></button>
        <button id="btn-rotate-build" class="secondary-btn" hidden>↻ Rotate (R)</button>
        <button id="btn-cancel-build" class="danger-btn" hidden>✕ Cancel</button>
      </div>
      <p id="placement-status" class="placement-status" role="status" hidden></p>
      <div id="build-panel" class="build-panel" role="region" aria-label="Build menu" style="display:none">
        <div class="build-drawer-handle"></div>
        <header class="build-header"><strong>🛠 Build Menu</strong><button type="button" class="build-close game-close-btn" aria-label="Close build menu">✕</button></header>
        <div class="build-toolbar"><div class="build-tabs">${[['all', 'All'], ['station', 'Stations'], ['facility', 'Facilities'], ['decor', 'Decor']].map(([key, label]) => `<button class="tab-btn ${key === 'all' ? 'active' : ''}" data-cat="${key}" aria-pressed="${key === 'all'}">${icon(key)}<span>${label}</span></button>`).join('')}</div>
        <div class="build-view-switch"><button data-view="grid" aria-label="Grid view">${icon('all')}</button><button data-view="list" aria-label="List view">${icon('list')}</button></div></div>
        <p class="build-purchase-error" role="alert" hidden></p>
        <div id="build-items-grid" class="build-items-grid"></div>
        <div class="build-info-overlay" hidden><section class="build-info" role="dialog" aria-label="Item information"><header><strong class="build-info-name"></strong><button type="button" class="build-close build-info-close game-close-btn" aria-label="Close information">✕</button></header><p class="build-info-desc"></p><strong class="build-info-price"></strong></section></div>
      </div>`;
    this.renderItems();
  }
  private itemIcon(item: BuildableItem): string {
    const name = `${item.id} ${item.name}`.toLowerCase();
    return icon(/sofa|couch/.test(name) ? 'sofa' : /arcade/.test(name) ? 'arcade' : item.category);
  }
  private renderItems(): void {
    const grid = this.get('#build-items-grid');
    grid.dataset.view = this.view;
    this.element.querySelectorAll<HTMLElement>('[data-view]').forEach(btn => { if (btn.tagName === 'BUTTON') btn.setAttribute('aria-pressed', String(btn.dataset.view === this.view)); });
    grid.replaceChildren();
    const filtered = BUILDABLE_ITEMS.filter(item => item.category !== 'building' && !['reception_counter', 'vr_room'].includes(item.id) && (this.activeCategory === 'all' || item.category === this.activeCategory));
    for (const item of filtered) {
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `<div class="build-art">${this.itemIcon(item)}</div><div class="build-item-copy"><div class="item-name"></div><span class="item-price"></span></div><button class="build-info-btn" aria-label="Item information">ⓘ</button><button class="buy-btn">Buy</button>`;
      card.querySelector('.item-name')!.textContent = item.name;
      card.querySelector('.item-price')!.textContent = `$${item.price.toLocaleString()}`;
      const buy = card.querySelector<HTMLButtonElement>('.buy-btn')!;
      const update = () => { buy.disabled = !this.economySystem.canAfford(item.price); };
      update();
      if (item.category === 'station') buy.textContent = 'Add PC';
      buy.dataset.price = String(item.price);
      buy.addEventListener('click', () => { if (this.economySystem.canAfford(item.price)) void this.selectItem(item); });
      const info = card.querySelector<HTMLElement>('.build-info-btn')!;
      info.addEventListener('click', () => this.openInfo(item, info));
      grid.append(card);
    }
    if (!filtered.length) grid.textContent = 'No items in this category.';
  }
  private openInfo(item: BuildableItem, trigger: HTMLElement): void {
    this.infoTrigger = trigger;
    this.get('.build-info-name').textContent = item.name;
    this.get('.build-info-desc').textContent = item.description;
    this.get('.build-info-price').textContent = `$${item.price.toLocaleString()}`;
    this.get('.build-info-overlay').hidden = false;
    this.get('.build-info-close').focus();
  }
  private closeInfo(): void { this.get('.build-info-overlay').hidden = true; this.infoTrigger?.focus(); this.infoTrigger = undefined; }
  private setOpen(open: boolean): void {
    this.closeInfo();
    this.get('#build-panel').style.display = open ? 'flex' : 'none';
    this.element.classList.toggle('build-open', open);
    this.get('#btn-toggle-build').setAttribute('aria-expanded', String(open));
    if (open) this.renderItems();
  }
  public hide(): void { this.setOpen(false); this.showBuildControls(false); }
  private async selectItem(item: BuildableItem): Promise<void> {
    if (item.category === 'station') {
      if (this.placementSystem.busy) return;
      const status = this.get('.build-purchase-error');
      try {
        await this.onBuyStation?.(item);
        status.hidden = true;
        this.setOpen(false);
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Could not add the gaming station.';
        status.hidden = false;
      }
      return;
    }
    void this.placementSystem.setBuildItem(item);
    this.showBuildControls(true);
  }
  public updateExpandButton(nextPrice: number): void {
    this.nextPrice = nextPrice;
    this.get('#expand-btn-text').textContent = `⤢ Expand Room ($${nextPrice.toLocaleString()})`;
    this.get('#btn-expand-room').hidden = this.placing || nextPrice <= 0;
  }
  public showBuildControls(inBuildMode: boolean): void {
    this.placing = inBuildMode;
    this.get('#btn-rotate-build').hidden = !inBuildMode;
    this.get('#btn-cancel-build').hidden = !inBuildMode;
    this.get('#btn-toggle-build').hidden = inBuildMode;
    this.get('#btn-expand-room').hidden = inBuildMode || this.nextPrice <= 0;
    if (inBuildMode) this.setOpen(false);
  }
  private setupListeners(): void {
    this.get('#btn-toggle-build').onclick = () => this.setOpen(!this.element.classList.contains('build-open'));
    this.get('.build-header .build-close').onclick = () => this.setOpen(false);
    this.get('.build-info-close').onclick = () => this.closeInfo();
    this.get('.build-info-overlay').onclick = e => { if (e.target === e.currentTarget) this.closeInfo(); };
    this.get('#btn-expand-room').onclick = () => this.onExpandClick?.();
    this.get('#btn-rotate-build').onclick = () => this.placementSystem.rotate();
    const cancel = () => { this.placementSystem.setBuildItem(undefined); this.showBuildControls(false); };
    this.get('#btn-cancel-build').onclick = cancel;
    this.element.querySelectorAll<HTMLElement>('.tab-btn').forEach(btn => btn.onclick = () => {
      this.activeCategory = btn.dataset.cat || 'all';
      this.element.querySelectorAll('.tab-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed', String(b === btn)); });
      this.renderItems();
    });
    this.element.querySelectorAll<HTMLElement>('.build-view-switch button').forEach(btn => btn.onclick = () => {
      this.view = btn.dataset.view === 'list' ? 'list' : 'grid';
      try { localStorage.setItem('build-menu-view', this.view); } catch { }
      this.renderItems();
    });
    window.addEventListener('keydown', e => {
      if (e.target instanceof HTMLElement && (e.target.matches('input,textarea,select') || e.target.isContentEditable)) return;
      if (e.key.toLowerCase() === 'r') this.placementSystem.rotate();
      else if (e.key.toLowerCase() === 'm') this.placementSystem.moveSelectedItem();
      else if (e.key === 'Escape') {
        if (!this.get('.build-info-overlay').hidden) this.closeInfo();
        else if (this.element.classList.contains('build-open')) this.setOpen(false);
        else cancel();
      }
    });
    this.economySystem.subscribe(() => {
      if (!this.element.classList.contains('build-open')) return;
      this.element.querySelectorAll<HTMLButtonElement>('.buy-btn[data-price]').forEach(btn => { btn.disabled = !this.economySystem.canAfford(Number(btn.dataset.price)); });
    });
  }
}
