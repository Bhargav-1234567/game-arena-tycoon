import type { PassReward, PassTrack } from '../data/GameLabPass.ts';
import { COUPON_LABELS, PASS_FIRST_CLEAR, PASS_LEVELS, PASS_REPLAY } from '../data/GameLabPass.ts';
import { premiumPassButton } from './ArcadeStore.ts';
import { LIBRARY_GAMES, STORE_GAMES } from '../data/GameStore.ts';
import { getPart, HARDWARE_PARTS, PART_SLOTS, SLOT_LABELS } from '../data/parts.ts';
import type { HardwarePart } from '../data/parts.ts';
import { passProgress } from '../systems/WorkshopSystem.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { escapeHtml } from './html.ts';
import { arcadeIcon } from './ArcadeArt.ts';

export function partArtwork(part: HardwarePart): string {
  return `<img class="workshop-part-art" src="${escapeHtml(part.image)}" alt="" loading="lazy" width="96" height="96">`;
}

function passIcon(icon: string): string {
  return `<img class="pass-reward-art" src="/assets/icons/game-icons/${icon}.svg" alt="" width="48" height="48">`;
}

export function passRewardCard(reward: PassReward): { art: string; title: string; description: string } {
  if (reward.type === 'cash' || reward.type === 'diamonds') {
    const cash = reward.type === 'cash';
    return { art: `<span class="pass-reward-art pass-currency-art">${arcadeIcon(cash ? 'cash' : 'gem')}</span>`, title: cash ? '$' + reward.amount.toLocaleString() : reward.amount + ' Diamonds',
      description: cash ? 'Lounge cash' : 'Game Lab currency' };
  }
  if (reward.type === 'part') {
    const part = getPart(reward.id);
    return { art: partArtwork(part), title: part.name, description: `Tier ${part.tier} · ${SLOT_LABELS[part.slot]}` };
  }
  if (reward.type === 'game') {
    const game = LIBRARY_GAMES.find((entry) => entry.id === reward.id)!;
    return { art: `<img class="pass-reward-art pass-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy" width="48" height="64">`,
      title: game.name, description: `Build ${game.tier} · permanent license` };
  }
  if (reward.type === 'coupon') {
    const [title, description, icon] = COUPON_LABELS[reward.coupon];
    return { art: passIcon(icon), title, description };
  }
  throw new Error('Unknown pass reward.');
}

export function renderPass(system: WorkshopSystem): string {
  const state = system.state;
  const progress = passProgress(state);
  const access = state.passAccess;
  const canClaim = progress.level > (access?.claimedFree.length ?? 0) ||
    (progress.premium && progress.level > (access?.claimedPremium.length ?? 0));
  const card = (reward: PassReward, track: PassTrack, level: number) => {
    const claimed = (track === 'free' ? access?.claimedFree : access?.claimedPremium)?.includes(level);
    const status = claimed ? 'Claimed' : level > progress.level ? 'Reach level ' + level
      : track === 'premium' && !progress.premium ? 'Premium required' : 'Claim';
    const ready = status === 'Claim';
    const { art, title, description } = passRewardCard(reward);
    return `<article class="pass-tile pass-${track} ${claimed ? 'pass-tile-claimed' : ready ? 'pass-tile-ready' : 'pass-tile-locked'}">
      ${art}<div class="pass-tile-copy"><h4>${escapeHtml(title)}</h4><small>${escapeHtml(description)}</small>
        ${ready ? '' : `<span class="pass-tile-status">${status}</span>`}</div>
      ${ready ? `<button class="workshop-secondary pass-claim-button" data-claim-track="${track}" data-claim-level="${level}" aria-label="Claim ${track} level ${level} reward">Claim</button>` : ''}</article>`;
  };
  return `<div class="pass-layout">
    <aside class="pass-side">
      <div class="pass-hero"><img src="/assets/training/alex-excited.png" alt=""><strong>Game Lab <em>Pass</em></strong></div>
      <div class="pass-summary">
        <div class="pass-summary-header"><h3>Pass Progress</h3><span>Lv. ${progress.level} / 50</span></div>
        <p>${PASS_FIRST_CLEAR} XP per first clear · ${PASS_REPLAY} XP per successful replay</p>
        ${progress.next ? `<progress aria-label="Pass XP" value="${progress.points}" max="${progress.next.xp}"></progress>
        <p>${progress.points} / ${progress.next.xp} XP · Level ${progress.next.level}</p>` : '<p>All 50 levels reached</p>'}
      </div>
      <div class="pass-membership">${arcadeIcon('premium')}<div><h3>${progress.premium ? 'Premium active' : 'Premium Pass'}</h3>
        <p>Claim Premium rewards for every level you reach, including earlier levels.</p></div>
        ${progress.premium ? '' : premiumPassButton(system)}</div>
      <button class="workshop-secondary pass-wallet-link" data-action="inventory-wallet">${arcadeIcon('rewards')} Reward Wallet</button>
    </aside>
    <div class="pass-main">
      <div class="pass-lanes"><span>Lvl</span><strong>${arcadeIcon('rewards')} Free Rewards</strong><strong>${arcadeIcon('premium')} Premium Rewards</strong></div>
      <div class="pass-timeline" tabindex="0" aria-label="Pass rewards by level">
        ${PASS_LEVELS.map(({ level, xp, free, premium }) => `<div class="pass-row ${level <= progress.level ? 'pass-row-reached' : ''}"
          data-pass-level="${level}" ${level === Math.max(1, progress.level) ? 'aria-current="step"' : ''}>
          <div class="pass-level-marker" title="${xp} Pass XP" aria-label="Level ${level}, ${xp} Pass XP"><b>${level}</b></div>
          ${card(free, 'free', level)}${card(premium, 'premium', level)}</div>`).join('')}
      </div>
      <div class="pass-footer"><button class="workshop-secondary" data-action="pass-current">${arcadeIcon('star')}Current Level</button>
        <button class="workshop-primary" data-action="pass-claim-all" ${canClaim ? '' : 'disabled'}>${arcadeIcon('rewards')}Claim All</button></div>
    </div>
  </div>`;
}

export function renderHardwareExchange(system: WorkshopSystem, tier = 1): string {
  const state = system.state;
  const credits = state.pass?.spares ?? 0;
  const requirements = ['Available from the start', 'Pass level 10', 'Pass level 20',
    'Pass level 34 and 1 expert clear', 'Pass level 46 and 2 expert clears'];
  return `<nav class="stock-rail exchange-tiers" aria-label="Hardware tiers">
    ${requirements.map((_, i) => `<button data-exchange-tier="${i + 1}" aria-pressed="${tier === i + 1}">
      ${arcadeIcon('upgrades')}Tier ${i + 1}</button>`).join('')}
    </nav><section class="exchange-shelf">
      <div class="exchange-summary"><strong>Tier ${tier} · ${requirements[tier - 1]}</strong>
        <span>Spare credits <b>${credits.toLocaleString()}</b></span></div>
      <details class="exchange-help"><summary>How to earn credits and unlock tiers</summary>
        <p>Earn 3 credits per first clear and 1 per successful replay. Your Game Lab Pass is level ${passProgress(state).level}.</p>
        <p>Expert clears include Puzzle 60, Snake Escape 12, City Rush 2,500 m and Cooking Rush 8.</p>
      </details>
      <div class="exchange-grid">${HARDWARE_PARTS.filter(part => part.tier === tier).map(part => {
        const offer = system.hardwareOffer(part.id);
        const owned = state.parts.filter(copy => copy.partId === part.id).length;
        const available = offer.unlocked && credits >= offer.cost;
        return `<article class="exchange-item">
          <div><span>${SLOT_LABELS[part.slot]}</span><small>${owned} owned</small></div>
          ${partArtwork(part)}
          <h3>${part.name}</h3><p>${part.detail}</p>
          <button class="stock-primary" data-exchange-part="${part.id}" ${available ? '' : 'disabled'}>
            ${offer.unlocked ? 'Exchange' : 'Locked'} · ${offer.cost} credits</button>
        </article>`;
      }).join('')}</div>
    </section>`;
}

export function renderGameStore(system: WorkshopSystem, stations: { id: string; name: string }[],
  selectedId: string, tierFilter: number, category = ''): string {
  const copies = system.gameLicenses();
  const cash = system.getCash();
  const canRent = system.couponCount('rent') > 0 && !copies.some((copy) => copy.expiresAt !== undefined);
  const selected = stations.find((station) => station.id === selectedId) ?? stations[0];
  const selectedTiers = selected ? system.stationTiers(selected.id) : null;
  const builds = stations.map((station) => system.stationBuild(station.id));
  const titles = STORE_GAMES.filter(game => (!tierFilter || game.tier === tierFilter) && (!category || game.group === category));
  const groups = [...new Set(STORE_GAMES.map(game => game.group))];
  return `<div class="workshop-catalog">
    <div class="workshop-store-controls">
      <div class="gzt-library"><button data-action="inventory-games" aria-label="Game Inventory">Inventory</button></div>
      <select id="store-group" aria-label="Game category"><option value="">All categories</option>${groups.map(group =>
        `<option ${group === category ? 'selected' : ''}>${escapeHtml(group)}</option>`).join('')}</select>
      <select aria-label="Build tier" id="store-tier"><option value="0">All builds</option>${[1, 2, 3, 4, 5].map((tier) => `<option value="${tier}" ${tierFilter === tier ? 'selected' : ''}>Build ${tier}</option>`).join('')}</select>
      ${selected ? `<select aria-label="Check a PC" id="store-station">${stations.map(({ id, name }, index) =>
        `<option value="${escapeHtml(id)}" ${selected.id === id ? 'selected' : ''}>${escapeHtml(name)} · Build ${builds[index]}</option>`).join('')}</select>` : '<p>Build a PC to unlock the store catalog.</p>'}
    </div>
    <div class="store-game-grid">${titles.map((game) => {
        const compatible = builds.filter((tier) => tier >= game.tier).length;
        const missing = selectedTiers ? PART_SLOTS.filter((slot) => selectedTiers[slot] < game.tier) : [];
        return `<article class="store-game-card"><img class="store-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy">
          <div class="store-game-info"><span class="workshop-eyebrow">BUILD ${game.tier} · ${escapeHtml(game.group)}</span><h4>${escapeHtml(game.name)}</h4>
          <p>Runs on ${compatible} of ${stations.length} PCs</p>
          ${selectedTiers ? `<small>${missing.length ? `Selected PC needs Tier ${game.tier}: ${missing.map((slot) => SLOT_LABELS[slot]).join(', ')}` : 'Compatible with selected PC'}</small>` : ''}
          <p>${copies.filter((copy) => copy.gameId === game.id && copy.expiresAt === undefined).length} copies owned · One PC per copy</p>
          <button class="workshop-primary" data-buy-game="${game.id}" ${!compatible || cash < game.price ? 'disabled' : ''}>${compatible ? 'Buy copy' : 'Locked'} · $${game.price.toLocaleString()}</button>
          ${canRent && compatible ? `<button class="workshop-secondary" data-rent-game="${game.id}">Rent one copy</button>` : ''}
          </div></article>`;
      }).join('') || '<p class="workshop-muted">No titles match. Try all categories or all builds.</p>'}</div>
    </div>`;
}
