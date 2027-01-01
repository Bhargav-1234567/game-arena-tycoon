import { onlineAccount } from '../services/OnlineAccount.ts';
import { pcChoice, type ChoiceControl } from './GameChoice.ts';
import { CHESTS, COUPONS, type StoreCoupon } from '../data/PremiumStore.ts';
import { LIBRARY_GAMES, STORE_GAMES } from '../data/GameStore.ts';
import { HARDWARE_PARTS } from '../data/parts.ts';
import type { GrantItem, RewardGrant } from '../data/RewardGrant.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import { playChestOpening } from './ChestPreview.ts';
import { ticketArtwork } from './ArcadeStore.ts';
import { passRewardCard } from './WorkshopCatalogUI.ts';
import { upgradeIcon, upgradeUrl } from './UpgradeIcons.ts';
import { isSelector } from './RewardWallet.ts';
import { escapeHtml } from './html.ts';
import './RewardDialog.css';

export type InventoryTab = 'games' | 'parts' | 'wallet';
const rarity = (tier: number) => ['basic', 'basic', 'basic', 'rare', 'epic', 'legendary'][tier];
const titleCase = (text: string) => text[0].toUpperCase() + text.slice(1);

export function describe(item: GrantItem, system?: WorkshopSystem) {
  if (item.type === 'active') return { art: arcadeIcon(item.icon), title: item.name, description: item.detail };
  if (item.type === 'repair') return { art: upgradeIcon('action_repair'), title: 'Repair credit', description: 'Reward Wallet' };
  if (item.type === 'ticket') {
    const [title, , description] = COUPONS[item.coupon];
    return { art: ticketArtwork(item.coupon), title, description: 'Reward Wallet · ' + description };
  }
  const card = passRewardCard(item);
  if (system && item.type === 'cash') card.description = 'Balance $' + Math.floor(system.getCash()).toLocaleString();
  if (system && item.type === 'diamonds') card.description = 'Earned ' + system.state.diamonds.toLocaleString() + (onlineAccount.purchased ? ' · Purchased ' + onlineAccount.purchased.toLocaleString() : '');
  if (item.type === 'game' && item.rental) card.description = '30-minute rental';
  if (item.type === 'part' || item.type === 'game') card.description += ' · Inventory';
  if (item.type === 'coupon') card.description = 'Reward Wallet · ' + card.description;
  return card;
}

export class RewardDialog {
  private readonly dialog = document.createElement('dialog');
  private animation?: number;
  private stopOpening?: () => void;
  get open(): boolean { return this.dialog.open; }

  constructor(private readonly system: WorkshopSystem,
    private readonly inventory: (tab: InventoryTab, name?: string) => void,
    private readonly stations: () => { id: string; name: string }[],
    private readonly refresh: () => void) {
    this.dialog.className = 'reward-dialog';
    this.dialog.setAttribute('aria-labelledby', 'reward-heading');
    this.dialog.addEventListener('close', () => this.clearAnimation());
    document.body.append(this.dialog);
  }

  private clearAnimation(): void {
    window.clearTimeout(this.animation);
    this.stopOpening?.();
    this.stopOpening = undefined;
  }

  private show(title: string, contents: string, actions: string, wide: boolean): void {
    this.clearAnimation();
    this.dialog.classList.toggle('reward-wide', wide);
    this.dialog.innerHTML = `<header><h2 id="reward-heading">${escapeHtml(title)}</h2>
      <button class="game-close-btn" aria-label="Close dialog">✕</button></header>
      <section class="reward-body">${contents}</section>
      <footer>${actions}</footer>`;
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    if (!this.dialog.open) this.dialog.showModal();
    else this.dialog.querySelector('button')!.focus();
  }

  confirmPurchase(name: string, price: string, art: string, test = false): Promise<'approved' | 'cancelled' | 'declined' | 'pending'> {
    const options = test ? '<button data-result="pending">Pending</button><button data-result="declined">Decline</button>' : '';
    this.dialog.returnValue = '';
    this.show(test ? 'Test purchase' : 'Confirm purchase', `<div class="reward-checkout">
      <div class="reward-art">${art}</div>
      <div><strong>${escapeHtml(name)}</strong><b>${escapeHtml(price)}</b>
        ${test ? '<span>Simulated payment · No real charge</span>' : ''}</div>
      </div>`, `<button data-result="cancelled" autofocus>Cancel</button>${options}
      <button class="reward-primary" data-result="approved">${test ? 'Approve' : 'Confirm'}</button>`, test);
    return new Promise(resolve => {
      this.dialog.addEventListener('close', () => {
        const result = this.dialog.returnValue;
        resolve(result === 'approved' || result === 'pending' || result === 'declined' ? result : 'cancelled');
      }, { once: true });
      for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-result]')) {
        button.onclick = () => this.dialog.close(button.dataset.result);
      }
    });
  }

  present(grant: RewardGrant): void {
    if (this.dialog.open) {
      this.dialog.addEventListener('close', () => this.present(grant), { once: true });
      return;
    }
    const { chest, items } = grant;
    const grouped = new Map<string, { item: GrantItem; count: number }>();
    for (const item of items) {
      const key = item.type === 'cash' || item.type === 'diamonds' ? item.type : JSON.stringify(item);
      const previous = grouped.get(key);
      if (!previous) grouped.set(key, { item: { ...item }, count: 1 });
      else if ('amount' in item && 'amount' in previous.item) previous.item.amount += item.amount;
      else previous.count++;
    }
    const destinations = new Map<InventoryTab, string>();
    let selector: StoreCoupon | undefined;
    const cards = [...grouped.values()].map(({ item, count }) => {
      const { art, title, description } = describe(item, this.system);
      let tone = 'basic';
      if (item.type === 'game' || item.type === 'part') {
        const entry = (item.type === 'game' ? LIBRARY_GAMES : HARDWARE_PARTS).find(entry => entry.id === item.id)!;
        tone = rarity(entry.tier);
        destinations.set(item.type === 'game' ? 'games' : 'parts', title);
      } else if (item.type === 'ticket' || item.type === 'coupon' || item.type === 'repair') {
        destinations.set('wallet', '');
        if (item.type === 'ticket' && isSelector(item.coupon)) {
          selector = item.coupon;
          tone = rarity(Number(item.coupon.slice(-1))) ?? 'basic';
        }
        if (item.type === 'coupon' && item.coupon === 'rent') selector = 'rent';
      }
      return `<article class="reward-card" data-tone="${tone}" data-reward="${item.type}"><div class="reward-art">${art}</div>
        <strong>${escapeHtml(title)}${count > 1 ? ' × ' + count : ''}</strong><span>${escapeHtml(description)}</span></article>`;
    }).join('');
    const actions = [...destinations.keys()].map(tab =>
      `<button data-destination="${tab}">${tab === 'wallet' ? 'Reward Wallet' : destinations.size === 1 ? 'View in Inventory' : titleCase(tab)}</button>`).join('');
    const reveal = () => {
      this.show(grant.title, '<div class="reward-grid">' + cards + '</div>',
        actions + (selector ? '<button class="reward-primary" data-choose>Choose item</button>' :
          '<button class="reward-primary" data-done>Done</button>'), grouped.size > 1);
      this.dialog.querySelectorAll<HTMLButtonElement>('[data-destination]').forEach(button => {
        button.onclick = () => {
          const tab = button.dataset.destination as InventoryTab;
          this.dialog.close();
          this.inventory(tab, destinations.get(tab));
        };
      });
      this.dialog.querySelector<HTMLButtonElement>('[data-done]')?.addEventListener('click', () => this.dialog.close());
      this.dialog.querySelector<HTMLButtonElement>('[data-choose]')?.addEventListener('click', () => this.select(selector!));
    };
    if (!chest || matchMedia('(prefers-reduced-motion: reduce)').matches) return reveal();
    const name = CHESTS[chest.index].name;
    const prizes = items.filter(item => item.type !== 'coupon' && item.type !== 'ticket').map(item => {
      const { art, title } = describe(item, this.system);
      return `<div class="chest-prize"><div class="reward-art">${art}</div><strong>${escapeHtml(title)}</strong></div>`;
    }).join('');
    this.show(name + ' ' + titleCase(chest.kind) + ' Chest',
      `<div class="reward-chest" data-tone="${name.toLowerCase()}">${prizes}</div>`,
      '<button class="reward-primary" data-skip>Skip animation</button>', true);
    try {
      this.stopOpening = playChestOpening(this.dialog.querySelector('.reward-chest')!, chest.kind, chest.index);
    } catch {
      reveal();
      return;
    }
    this.dialog.querySelector<HTMLButtonElement>('[data-skip]')!.onclick = reveal;
    this.animation = window.setTimeout(() => { if (this.dialog.open) reveal(); }, 2100);
  }

  select(key: StoreCoupon): void {
    const game = key === 'rent' || key.startsWith('game');
    const rental = key === 'rent' || key === 'spareRent';
    const pcs = this.stations();
    const options = (game ? STORE_GAMES : HARDWARE_PARTS).filter(item => {
      if (!rental) return item.tier === Number(key.slice(-1));
      return game ? pcs.some(pc => this.system.stationBuild(pc.id) >= item.tier) : item.tier > 1;
    });
    const cards = options.map(item => {
      const { art, title, description } = passRewardCard({ type: game ? 'game' : 'part', id: item.id });
      return `<button class="reward-card" data-choice="${escapeHtml(item.id)}" data-tone="${rarity(item.tier)}" aria-pressed="false">
        <div class="reward-art">${art}</div><strong>${escapeHtml(title)}</strong>
        <span>${escapeHtml(rental && game ? 'Build ' + item.tier : description)}</span></button>`;
    }).join('');
    const pcSelect = key === 'spareRent' ? pcChoice('Rental PC', 'data-rental-pc', []) : '';
    this.show(COUPONS[key][0] + ' · Choose one',
      '<div class="reward-grid">' + (cards || '<p>Build a compatible PC to rent a game.</p>') + '</div>',
      `<p role="status">${cards ? 'Choose an item to preview it.' : 'No eligible items.'}</p>${pcSelect}
       <button data-later>Later</button><button class="reward-primary" data-confirm disabled>${rental ? 'Rent for 30 min' : 'Confirm choice'}</button>`, true);
    const status = this.dialog.querySelector<HTMLElement>('[role=status]')!;
    const confirm = this.dialog.querySelector<HTMLButtonElement>('[data-confirm]')!;
    const pc = this.dialog.querySelector<ChoiceControl>('[data-rental-pc]');
    const buttons = this.dialog.querySelectorAll<HTMLButtonElement>('[data-choice]');
    let selected = '';
    this.dialog.querySelector<HTMLButtonElement>('[data-later]')!.onclick = () => this.dialog.close();
    buttons.forEach(button => {
      button.onclick = () => {
        selected = button.dataset.choice!;
        buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        status.textContent = button.querySelector('strong')!.textContent;
        if (pc) {
          const part = HARDWARE_PARTS.find(part => part.id === selected)!;
          const eligible = pcs.filter(p => !this.system.reservedPC(p.id) && this.system.stationTiers(p.id)[part.slot] < part.tier);
          pc.setOptions(eligible.map(p => ({ value: p.id, label: p.name, image: upgradeUrl('pc_rig') })));
          if (!eligible.length) status.textContent = 'No eligible PC for this part.';
        }
        confirm.disabled = !!pc?.disabled;
      };
    });
    confirm.onclick = () => {
      if (!selected || confirm.disabled) return;
      confirm.disabled = true;
      try {
        if (key === 'rent') this.system.rentGame(selected);
        else if (key === 'spareRent') this.system.rentPart(selected, pc!.value);
        else this.system.chooseItem(key, selected);
        this.dialog.close();
        this.refresh();
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : 'Please try again.';
        confirm.disabled = false;
      }
    };
  }
}
