import { PASS_COUPONS } from '../data/GameLabPass.ts';
import { COUPONS, type StoreCoupon } from '../data/PremiumStore.ts';
import { getPart } from '../data/parts.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { ticketArtwork } from './ArcadeStore.ts';
import { passRewardCard } from './WorkshopCatalogUI.ts';
import { upgradeIcon } from './UpgradeIcons.ts';
import { escapeHtml } from './html.ts';

export function isSelector(key: StoreCoupon): boolean {
  return /^(game|spare)[345]$/.test(key) || key === 'rent' || key === 'spareRent';
}

export function renderRewardWallet(system: WorkshopSystem): string {
  const state = system.state;
  const tickets = Object.keys(COUPONS) as StoreCoupon[];
  const rows: string[] = [];
  const card = (art: string, name: string, count: number, detail: string, action: string) => {
    rows.push(`<article class="wallet-card"><div class="wallet-art">${art}</div>
      <div><h3>${escapeHtml(name)} × ${count}</h3><p>${escapeHtml(detail)}</p></div>${action}</article>`);
  };
  for (const key of tickets) {
    const count = system.storeCount(key);
    if (!count) continue;
    const [title, , detail] = COUPONS[key];
    const pending = key === 'vip' && system.vipPending;
    const action = key === 'international' ? '<b>Applied at booking</b>' :
      `<button data-use-ticket="${key}" ${pending ? 'disabled' : ''}>${pending ? 'Invite pending' : isSelector(key) ? 'Choose item' : 'Use coupon'}</button>`;
    card(ticketArtwork(key), title, count, detail, action);
  }
  for (const coupon of PASS_COUPONS) {
    if (Object.hasOwn(COUPONS, coupon) || !system.couponCount(coupon)) continue;
    const { art, title, description } = passRewardCard({ type: 'coupon', coupon });
    const action = coupon === 'maxUpgrade' ? '<button data-action="inventory-parts">Choose part</button>' :
      '<b>' + (coupon === 'vr' ? 'Use in VR Room' : 'Use at booking') + '</b>';
    card(art, title, system.couponCount(coupon), description, action);
  }
  if (system.repairCredits) {
    card(upgradeIcon('action_repair'), 'Repair credit', system.repairCredits, 'Repair one damaged machine.',
      '<button data-action="wallet-repair">Repair</button>');
  }
  const active: string[] = [];
  const until = (time: number) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (system.hasUnlimitedHealth()) active.push('Unlimited health until ' + until(state.passAccess!.unlimitedUntil!));
  const spare = state.store?.spare;
  if (spare && spare.until > Date.now()) active.push(getPart(spare.id).name + ' rental until ' + until(spare.until));
  const rental = state.gameLicenses?.find(copy => copy.expiresAt && copy.expiresAt > Date.now());
  if (rental?.expiresAt) active.push('Game rental until ' + until(rental.expiresAt));
  if (system.doubleSessions) active.push('Double session earnings until ' + until(state.store!.sandbox!.boostUntil));
  return `<section class="wallet-panel"><h3>Reward Wallet</h3>
    ${active.map(text => '<p class="wallet-active">' + escapeHtml(text) + '</p>').join('')}
    ${rows.join('') || '<p>No unused coupons or repair credits.</p>'}
    <button class="wallet-store" data-action="store-coupons">Browse Store coupons</button></section>`;
}
