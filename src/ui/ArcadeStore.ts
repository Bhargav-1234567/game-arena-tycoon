import { onlineAccount, mockCheckout, playTesting, checkoutEnabled } from '../services/OnlineAccount.ts';
import { choice, chestChoice } from './GameChoice.ts';
import { EXCHANGE_PACKS, EXCHANGE_BONUS, exchangeCash } from '../data/DiamondEconomy.ts';
import { upgradeIcon, upgradeUrl, type UpgradeIcon } from './UpgradeIcons.ts';
import { TEST_PRODUCTS, chestOdds, type Product, AD_OFFERS, CHESTS, COUPONS, LOGIN, DAY_MS, type StoreCoupon } from '../data/PremiumStore.ts';
export interface UpgradeOffer { id: string; name: string; price: number; buy: () => void | Promise<void> }
interface Context { stations: { id: string; name: string }[]; offers: UpgradeOffer[]; notice: string }
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { passProgress } from '../systems/WorkshopSystem.ts';
import { arcadeIcon, playerPortrait } from './ArcadeArt.ts';
import { getPart } from '../data/parts.ts';
import { escapeHtml } from './html.ts';
import { chestArtwork } from './ChestPreview.ts';

const couponArt: Partial<Record<string, UpgradeIcon>> = {
  flyers: 'advertising_flyers', newspaper: 'advertising_newspaper', web: 'advertising_web', tv: 'advertising_tv',
  international: 'league_international', hall: 'tournament_arena_expansion'
};

export function ticketArtwork(key: StoreCoupon): string {
  const icon = couponArt[key];
  if (icon) return upgradeIcon(icon);
  if (key === 'vip') return '<img class="gzt-ticket-art" src="/assets/store/premium/coupon-vip.webp" alt="">';
  if (key.startsWith('spare')) return '<img class="gzt-ticket-art" src="' + getPart('gpu_t5').image + '" alt="">';
  return arcadeIcon(key.startsWith('game') || key === 'rent' ? 'games' : 'coupons');
}
const sections = [
  ['games', 'Games'], ['chests', 'Chests'], ['coupons', 'Coupons'], ['upgrades', 'Upgrades'],
  ['gem', 'Currency'], ['premium', 'Premium'], ['rewards', 'Free Rewards']
] as const;
export type StoreTab = typeof sections[number][0];

interface PackPreview {
  name: string;
  quantity: number;
  bonus?: number;
}

// Presentation only. Billing and grants must come from a verified purchase flow.
const packs: PackPreview[] = [
  { name: 'Starter', quantity: 100 }, { name: 'Small', quantity: 250 },
  { name: 'Medium', quantity: 600 }, { name: 'Large', quantity: 1800 }
];

export function packLabel({ quantity, bonus = 0 }: Pick<PackPreview, 'quantity' | 'bonus'>): string {
  return quantity.toLocaleString('en-US') + (bonus > 0 ? ' + ' + bonus.toLocaleString('en-US') : '');
}

function art(name: string): string {
  return `<img class="gzt-art" src="/assets/store/premium/${name}.webp" alt="">`;
}

export const premiumPassProduct = { name: 'Premium Game Pass', art: art('premium-pass') };

export function premiumPassButton(system: WorkshopSystem): string {
  const price = '₹' + TEST_PRODUCTS.premium_pass[0];
  if (checkoutEnabled && !system.state.passAccess?.premium) return '<button class="premium-pass-buy" data-test-buy="premium_pass">Google Play</button>';
  return system.sandbox && mockCheckout
    ? `<button class="premium-pass-buy" data-test-buy="premium_pass">Test · ${price}</button>`
    : `<button class="premium-pass-buy" disabled>Purchases unavailable · ${price}</button>`;
}

function banner(title: string, subtitle: string, artwork: string): string {
  return `<div class="gzt-banner">${art(artwork)}<div><h2>${title}</h2><p>${subtitle}</p></div>
    <span class="gzt-rig" aria-hidden="true"><i></i><b></b>${arcadeIcon('games')}</span></div>`;
}

function products(system: WorkshopSystem, tab: Exclude<StoreTab, 'games'>, spare: boolean, context: Context): string {
  const store = system.store;
  const kind = spare ? 'spare' : 'game';
  const claimed = store.loginDay >= Math.floor(Date.now() / DAY_MS);
  const ledger = store.sandbox;
  const test = import.meta.env?.VITE_ADS_MODE === 'disabled' ? undefined : system.sandbox;
  const purchase = (id: Product, owned = false) => {
    const price = '₹' + TEST_PRODUCTS[id][0];
    if (owned) return '<button disabled>Owned</button>';
    if (checkoutEnabled) return '<button data-test-buy="' + id + '">Google Play</button>';
    if (!system.sandbox || !mockCheckout) return '<button disabled>' + price + ' · Coming soon</button>';
    return '<button data-test-buy="' + id + '">Test · ' + price + '</button>';
  };
  const state = system.state;
  const owned = passProgress(state).premium;
  const active = store.spare;
  const until = (time: number) => new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const rental = state.gameLicenses?.find(g => g.expiresAt && g.expiresAt > Date.now());
  const pass = `<article class="gzt-card" data-tone="gold"><h3>${premiumPassProduct.name}</h3>${premiumPassProduct.art}
    <p>${owned ? 'Premium unlocked' : 'Unlock premium rewards'}</p>${owned ? '' : premiumPassButton(system)}<button data-action="pass">${owned ? 'View rewards' : 'View pass'}</button></article>`;
  const bundle = `<article class="gzt-card"><h3>Starter Bundle</h3>${art('gift-bundle')}<p>200 diamonds · Epic game chest · VIP arrival<br>${chestOdds(1)}</p>${purchase('starter_bundle', ledger?.starter)}</article>`;
  switch (tab) {
    case 'gem':
      return (playTesting ? '<button data-restore-play>Restore Google Play purchases</button>' : '') + banner('Get <em>Diamonds</em>', 'Diamond packs · Earned ' + system.state.diamonds + ' · Purchased ' + onlineAccount.purchased + (store.upgradeCredit ? ' · Upgrade credit ' + store.upgradeCredit : ''), 'diamonds-large') +
        `<div class="gzt-grid">${packs.map(pack => `<article class="gzt-card" data-tone="${pack.name.toLowerCase()}">
          <h3>${pack.name} Pack</h3>${art('diamonds-' + pack.name.toLowerCase())}
          <strong>${arcadeIcon('gem')}${packLabel(pack)}</strong>${purchase(('diamonds_' + pack.quantity) as Product)}</article>`).join('')}</div>
          <h3>Exchange diamonds for cash · +${EXCHANGE_BONUS}% included</h3>
          <div class="gzt-grid">${EXCHANGE_PACKS.map(quantity => `<article class="gzt-card">
            <h3><span class="diamond-line">${arcadeIcon('cash')}$${exchangeCash(quantity).toLocaleString()}</span></h3>
            <button data-exchange="${quantity}"><span class="diamond-line">Exchange${arcadeIcon('gem')}${quantity.toLocaleString()}</span></button></article>`).join('')}</div>
          <div class="gzt-grid gzt-offers">${bundle}${pass}</div>`;
    case 'premium':
      return `<div class="gzt-grid gzt-three">${pass}${bundle}
        ${system.sandbox ? `<article class="gzt-card"><h3>No Ads</h3>${art('no-ads')}<p>Removes automatic ads. Optional rewards remain available.</p>${purchase('no_ads', ledger?.noAds)}</article>` : ''}</div>`;
    case 'chests':
      return `<div class="gzt-filter">${['Game', 'Spare'].map((label, i) =>
        `<button data-chest="${i}" aria-pressed="${spare === Boolean(i)}">${label} chests</button>`).join('')}</div>
        <div class="gzt-grid gzt-three">${CHESTS.map(({ name }, index) =>
          `<article class="gzt-card" data-tone="${name.toLowerCase()}"><h3>${name} ${spare ? 'Spare' : 'Game'} Chest</h3>
          <div class="gzt-chest" data-kind="${kind}" data-rarity="${name.toLowerCase()}">${chestArtwork(kind, index)}</div><p>One Tier 1–5 item · odds in order<br>
          ${index === 2 && onlineAccount.misses(system, kind, 2) === 4 ? 'Guaranteed Tier 5 · 100%' : CHESTS[index].odds.join('% / ') + '%'}
          <br>Cash $${CHESTS[index].cash.join('–')} + ${CHESTS[index].gems.join('–')} diamonds</p>
          <button data-open-box="${index}">Open · ${CHESTS[index][kind]} 💎</button></article>`).join('')}</div>
          <p>Separate earned and paid counters · Tier 5 guaranteed within five Legendary ${kind} chests · ${onlineAccount.misses(system, kind, 2)}/4 misses</p>`;
    case 'coupons':
      return `<div class="gzt-filter"><h2>Coupons</h2><button data-action="inventory-wallet">Reward Wallet</button></div>
        ${active && active.until > Date.now() ? '<p>Borrowed ' + escapeHtml(getPart(active.id).name) + ' · ' +
          escapeHtml(context.stations.find(pc => pc.id === active.station)?.name ?? 'PC') + ' until ' + until(active.until) + '</p>' : ''}
        ${rental?.expiresAt ? '<p>Game rental until ' + until(rental.expiresAt) + ' · Install from Game Inventory</p>' : ''}
        ${system.hasUnlimitedHealth() ? '<p>Unlimited health until ' + until(state.passAccess!.unlimitedUntil!) + '</p>' : ''}
        <div class="gzt-grid gzt-three">${(Object.keys(COUPONS) as StoreCoupon[]).map(key => {
          const [title, price, detail] = COUPONS[key];
          const count = system.storeCount(key);
          const select = /[345]$/.test(key);
          const icon = ticketArtwork(key);
          return `<article class="gzt-card" data-tone="${key.endsWith('5') ? 'legendary' : key.endsWith('4') ? 'epic' : key.endsWith('3') ? 'rare' : ''}"><h3>${icon} ${title} × ${count}</h3><p>${detail}</p>
            <button data-buy-ticket="${key}">Buy · ${price} 💎</button>
            ${!count ? '' : key === 'international' ? '<p>Applied at booking if the league is locked.</p>' :
              `<button data-use-ticket="${key}" ${key === 'vip' && system.vipPending ? 'disabled' : ''}>${key === 'vip' && system.vipPending ? 'Invite pending' : select || key === 'rent' || key === 'spareRent' ? 'Choose item' : 'Use coupon'}</button>`}
            </article>`;
        }).join('')}</div>`;
    case 'upgrades':
      return `<div class="gzt-filter"><h2>Max-level upgrades</h2></div>
        <p>Prices reflect the remaining cash cost. Full station includes all eight station components, excluding Game Lab parts.</p>
        ${context.offers.length ? `<div class="gzt-filter">${choice('items', 'Owned equipment', 'data-max-target',
          context.offers.map(o => ({ value: o.id, label: o.name + ' · ' + o.price + ' 💎', price: o.price, image: upgradeUrl('tab_upgrades') })))}
        <button data-max-item>Upgrade to max</button></div>` : '<p>No eligible equipment available.</p>'}
        <div class="gzt-grid gzt-pair">
          <article class="gzt-card" data-tone="rare"><h3>PC inventory</h3>
            <img class="gzt-device" src="${getPart('cpu_t3').image}" alt="">
            <p>Attach spare parts to improve a PC’s build.</p><button data-action="inventory-parts">Open inventory</button></article>
          <article class="gzt-card"><h3>Hardware Exchange</h3>
            <img class="gzt-device" src="${getPart('gpu_t5').image}" alt="">
            <p>Trade credits for unlocked components.</p><button data-action="exchange">View hardware</button></article>
        </div><p>Select equipment in the lounge to upgrade it.</p>`;
    case 'rewards':
      return `<div class="gzt-grid gzt-pair"><article class="gzt-card"><h3>Daily diamonds</h3>
        <p>${LOGIN.map((n,i) => i === store.loginCount % 7 ? '<b>[' + n + ']</b>' : n).join(' · ')}</p>
        <button data-claim-login ${claimed ? 'disabled' : ''}>${claimed ? 'Claimed today' : 'Claim ' + LOGIN[store.loginCount % 7] + ' 💎'}</button></article>
        <article class="gzt-card"><h3>Game Lab wins</h3><p>5 diamonds per first clear. Replays pay 1 diamond up to five times daily. Resets at midnight UTC.</p></article></div><div class="gzt-grid gzt-pair">
        <article class="gzt-card" data-tone="gold"><h3>Free pass rewards</h3>${art('gift-bundle')}
          <p>Check your progress and claim earned rewards.</p><button data-action="pass">View rewards</button></article>
        <article class="gzt-card"><h3>Game Lab</h3>${arcadeIcon('games')}
          <p>Play minigames to earn rewards.</p><button data-action="hub">Play in Game Lab</button></article>
      </div><h3>Rewarded ads · ${test === 'android' ? (import.meta.env?.VITE_ADS_MODE === 'live' ? 'Google ads' : 'Google test ads') : test ? 'Browser simulation' : 'Unavailable'}</h3>
      ${test ? '<p>Daily limits reset at midnight UTC.</p>' : ''}
      <div class="gzt-grid gzt-three">
      ${AD_OFFERS.map(([label,n],i) => {
        if (test && system.adRemaining(i) === 0 && !(i === 5 && ledger?.repairs)) return '';
        const reason = system.adBlock(i);
        return `<article class="gzt-card"><h3>${label}</h3>
          ${test && i === 1 ? chestChoice() + '<p>Tier 1–5 odds · 35 / 35 / 22 / 7 / 1%</p>' : ''}
          ${test && i === 3 && system.offlineBonus ? '<p>Already received $' + system.offlineBonus.toLocaleString('en-US') + ' · Watch for the same amount again.</p>' : ''}
          ${test && i === 5 && ledger?.repairs ? '<button data-test-repair>Use repair · ' + ledger.repairs + '</button>' : ''}
          ${test && i === 6 && system.doubleSessions ? '<p>Active until ' + until(ledger!.boostUntil) + '</p>' : ''}
          ${test ? system.adRemaining(i) ? `<button data-watch="${i}" ${reason ? 'disabled' : ''}>${reason || 'Watch · ' + system.adRemaining(i) + '/' + n}</button>` : '' :
            `<button disabled>Up to ${n} per day</button>`}
          </article>`;
      }).join('')}</div>`;
  }
}

export function renderArcadeStore(system: WorkshopSystem, tab: StoreTab, spare: boolean, games: () => string,
  status: { avatar?: string; level: number; xp: number; target: number; popularity: number }, error: string, context: Context = { stations: [], offers: [], notice: '' }): string {
  const previous = (status.level - 1) ** 2 * 100;
  const percent = Math.min(100, Math.max(0, (status.xp - previous) * 100 / (status.target - previous)));
  return `<section class="workshop-dialog gzt-store" role="dialog" aria-modal="true" aria-labelledby="workshop-title" data-tab="${tab}">
    <header class="gzt-bar">
      <button type="button" class="game-close-btn" data-action="close" aria-label="Close store">✕</button>
      <h2 id="workshop-title">${arcadeIcon('cart')}STORE</h2>
      <div class="gzt-rank">${playerPortrait(status.avatar)}<div>Lv. ${status.level}　${status.xp}/${status.target} XP<span class="gzt-xp"><i style="width:${percent}%"></i></span></div></div>
      <span class="gzt-balance">${arcadeIcon('cash')}$${Math.floor(system.getCash()).toLocaleString()}</span>
      <span class="gzt-rating">${arcadeIcon('star')}${status.popularity.toFixed(1)}%</span>
      <button class="gzt-gems" data-section="gem" aria-label="${system.state.diamonds + onlineAccount.purchased} diamonds">${arcadeIcon('gem')}${system.state.diamonds + onlineAccount.purchased}<b>+</b></button>
      <button data-action="hub" aria-label="Game Lab" title="Game Lab">${arcadeIcon('games')}</button>
    </header>
    <nav class="gzt-rail" aria-label="Store sections">${sections.map(([key,label]) =>
      `<button data-section="${key}" aria-pressed="${tab === key}">${arcadeIcon(key)}${label}</button>`).join('')}</nav>
    <div class="gzt-content">${error ? `<p class="workshop-error" role="alert">${escapeHtml(error)}</p>` : ''}
      ${mockCheckout && system.sandbox && ['gem','premium'].includes(tab) ? '<p class="gzt-sandbox">TEST STORE · Simulated payments · No real charges</p>' : ''}
      ${!error && context.notice ? '<p class="gzt-notice" role="status">' + escapeHtml(context.notice) + '</p>' : ''}
      ${tab === 'games' ? games() : products(system, tab, spare, context)}
    </div></section>`;
}
