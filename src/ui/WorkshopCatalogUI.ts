import type { PassReward, PassTrack } from '../data/GameLabPass.ts';
import { COUPON_LABELS, PASS_COUPONS, PASS_FIRST_CLEAR, PASS_LEVELS, PASS_REPLAY, PREMIUM_PASS_PRICE } from '../data/GameLabPass.ts';
import { STORE_GAMES } from '../data/GameStore.ts';
import { getPart, HARDWARE_PARTS, PART_SLOTS, SLOT_LABELS } from '../data/parts.ts';
import type { HardwarePart } from '../data/parts.ts';
import { passProgress } from '../systems/WorkshopSystem.ts';
import type { WorkshopSystem } from '../systems/WorkshopSystem.ts';
import { escapeHtml } from './html.ts';

export function partArtwork(part: HardwarePart): string {
  return `<img class="workshop-part-art" src="${escapeHtml(part.image)}" alt="" loading="lazy" width="96" height="96">`;
}

function passIcon(icon: string, className = 'pass-reward-art'): string {
  return `<img class="${className}" src="/assets/icons/game-icons/${icon}.svg" alt="" width="48" height="48">`;
}

function passRewardCard(reward: PassReward): { art: string; title: string; description: string } {
  if (reward.type === 'cash' || reward.type === 'diamonds') {
    const cash = reward.type === 'cash';
    return { art: passIcon(cash ? 'cash' : 'diamond'), title: cash ? '$' + reward.amount.toLocaleString() : reward.amount + ' Diamonds',
      description: cash ? 'Lounge cash' : 'Game Lab currency' };
  }
  if (reward.type === 'part') {
    const part = getPart(reward.id);
    return { art: partArtwork(part), title: part.name, description: `Tier ${part.tier} · ${SLOT_LABELS[part.slot]}` };
  }
  if (reward.type === 'game') {
    const game = STORE_GAMES.find((entry) => entry.id === reward.id)!;
    return { art: `<img class="pass-reward-art pass-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy" width="48" height="64">`,
      title: game.name, description: `Build ${game.tier} · permanent license` };
  }
  if (reward.type === 'coupon') {
    const [title, description, icon] = COUPON_LABELS[reward.coupon];
    return { art: passIcon(icon), title, description };
  }
  throw new Error('Unknown pass reward.');
}

export function passPreview(system: WorkshopSystem): string {
  const { points, level, next, premium } = passProgress(system.state);
  const access = system.state.passAccess;
  const ready = level - (access?.claimedFree.length ?? 0) + (premium ? level - (access?.claimedPremium.length ?? 0) : 0);
  const previous = PASS_LEVELS[level - 1]?.xp ?? 0;
  const reward = passRewardCard((next ?? PASS_LEVELS[49]).free);
  return `<button class="game-pass-launch" data-action="pass" aria-label="View Pass">
    <span class="game-pass-emblem">${passIcon('trophy')}<b>${level}</b></span>
    <span class="game-pass-progress"><strong>Game Lab Pass</strong>
      <span>Level ${level} / 50 ${ready ? `· ${ready} ready to claim` : ''}</span>
      ${next ? `<progress aria-label="XP to the next level" value="${points - previous}" max="${next.xp - previous}"></progress>`
        : '<span>All levels reached</span>'}
    </span>
    <span class="game-pass-reward">${reward.art}<span><small>${next ? 'NEXT FREE REWARD' : 'LEVEL 50 REWARD'}</small><b>${escapeHtml(reward.title)}</b></span></span>
    <span class="game-pass-arrow" aria-hidden="true">›</span>
    </button>`;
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
        ${ready ? `<button class="workshop-secondary" data-claim-track="${track}" data-claim-level="${level}" aria-label="Claim ${track} level ${level} reward">Claim</button>`
          : `<span class="pass-tile-status">${status}</span>`}</div></article>`;
  };
  return `<div class="pass-layout">
    <aside class="pass-side">
      <div class="pass-summary">
        <span class="workshop-eyebrow">LEVEL ${progress.level} / 50</span>
        <h3>Pass progress</h3>
        <p>${PASS_FIRST_CLEAR} XP per first clear · ${PASS_REPLAY} XP per successful replay</p>
        ${progress.next ? `<progress aria-label="Pass XP" value="${progress.points}" max="${progress.next.xp}"></progress>
        <p>${progress.points} / ${progress.next.xp} XP · Level ${progress.next.level}</p>` : '<p>All 50 levels reached</p>'}
      </div>
      <div class="pass-membership">${passIcon('trophy')}<div><h3>${progress.premium ? 'Premium active' : 'Premium Pass'}</h3>
        <p>Claim Premium rewards for every level you reach, including earlier levels.</p></div>
        ${progress.premium ? '' : `<button class="workshop-primary" data-action="pass-premium" ${state.diamonds < PREMIUM_PASS_PRICE ? 'disabled' : ''}>
          Unlock Premium · ${PREMIUM_PASS_PRICE} diamonds</button>`}</div>
      <details class="pass-vault"><summary>Reward wallet</summary>
        ${PASS_COUPONS.filter((coupon) => system.couponCount(coupon)).map((coupon) => {
          const [label, info, icon] = COUPON_LABELS[coupon];
          return `<div class="pass-wallet-item">${passIcon(icon)}<div><b>${label} ×${system.couponCount(coupon)}</b><p>${info}</p></div>
            ${coupon === 'refill' || coupon === 'unlimited' ? `<button class="workshop-secondary" data-health-coupon="${coupon}">Use</button>` : coupon === 'vip' ?
              `<button class="workshop-secondary" data-action="pass-invite" ${access?.vipArmed ? 'disabled' : ''}>${access?.vipArmed ? 'Invited' : 'Invite'}</button>` : ''}</div>`;
        }).join('') || '<p>No unused coupons.</p>'}
        ${system.hasUnlimitedHealth() ? '<p>Unlimited health is active.</p>' : ''}
        ${system.couponCount('maxUpgrade') ? '<button class="workshop-secondary" data-action="inventory">Choose a component</button>' : ''}
        ${system.couponCount('rent') ? '<button class="workshop-secondary" data-action="store">Open Game Store</button>' : ''}
      </details>
    </aside>
    <div class="pass-main">
      <div class="pass-lanes"><span>Lvl</span><strong>Free</strong><strong>${passIcon('trophy', 'pass-lane-icon')} Premium</strong></div>
      <div class="pass-timeline" tabindex="0" aria-label="Pass rewards by level">
        ${PASS_LEVELS.map(({ level, xp, free, premium }) => `<div class="pass-row ${level <= progress.level ? 'pass-row-reached' : ''}"
          data-pass-level="${level}" ${level === Math.max(1, progress.level) ? 'aria-current="step"' : ''}>
          <div class="pass-level-marker" title="${xp} Pass XP" aria-label="Level ${level}, ${xp} Pass XP"><b>${level}</b></div>
          ${card(free, 'free', level)}${card(premium, 'premium', level)}</div>`).join('')}
      </div>
      <div class="pass-footer"><button class="workshop-secondary" data-action="pass-current">Current level</button>
        <button class="workshop-primary" data-action="pass-claim-all" ${canClaim ? '' : 'disabled'}>Claim all</button></div>
    </div>
  </div>`;
}

export function renderHardwareExchange(system: WorkshopSystem): string {
  const credits = system.state.pass?.spares ?? 0;
  return `<section class="workshop-catalog"><div class="workshop-track-banner"><div class="track-summary">
    <h3>${credits} spare credits</h3>
    <p>Earn 3 credits per first clear and 1 per successful replay. Exchange credits for the parts your PCs need.</p>
    <p>Tiers 2–5 open at pass levels 10, 20, 34, and 46. Tiers 4 and 5 also require one and two expert clears, respectively.</p>
    <p>Expert clears: Puzzle 60, Snake Escape 12, City Rush 2,500 m, and Cooking Rush 8.</p>
    </div></div>${[1, 2, 3, 4, 5].map((tier) => `<section class="workshop-catalog-section"><h3>Tier ${tier}</h3>
      <div class="pass-reward-grid">${HARDWARE_PARTS.filter((part) => part.tier === tier).map((part) => {
        const offer = system.hardwareOffer(part.id);
        return `<article class="inventory-card pass-reward">${partArtwork(part)}<h4>${part.name}</h4>
          <button class="workshop-secondary" data-exchange-part="${part.id}" ${offer.unlocked && credits >= offer.cost ? '' : 'disabled'}>
          ${offer.unlocked ? 'Exchange' : 'Locked'} · ${offer.cost} credits</button></article>`;
      }).join('')}</div></section>`).join('')}</section>`;
}

export function renderGameStore(system: WorkshopSystem, stations: { id: string; name: string }[],
  selectedId: string, tierFilter: number): string {
  const copies = system.gameLicenses();
  const cash = system.getCash();
  const canRent = system.couponCount('rent') > 0 && !copies.some((copy) => copy.expiresAt !== undefined);
  const selected = stations.find((station) => station.id === selectedId) ?? stations[0];
  const selectedTiers = selected ? system.stationTiers(selected.id) : null;
  const builds = stations.map((station) => system.stationBuild(station.id));
  const titles = STORE_GAMES.filter((game) => !tierFilter || game.tier === tierFilter);
  const groups = [...new Set(titles.map((game) => game.group))];
  return `<div class="workshop-catalog">
    <div class="workshop-store-controls">
      <div class="workshop-store-tabs"><strong class="store-category">${passIcon('gamepad', 'pass-lane-icon')} Games</strong>
      <button class="workshop-secondary" data-action="inventory-games">Game Inventory</button></div>
      <b>$${Math.floor(cash).toLocaleString()} available</b>
      <label>Build tier <select id="store-tier"><option value="0">All builds</option>${[1, 2, 3, 4, 5].map((tier) => `<option value="${tier}" ${tierFilter === tier ? 'selected' : ''}>Build ${tier}</option>`).join('')}</select></label>
      ${selected ? `<label>Check a PC <select id="store-station">${stations.map(({ id, name }, index) =>
        `<option value="${escapeHtml(id)}" ${selected.id === id ? 'selected' : ''}>${escapeHtml(name)} · Build ${builds[index]}</option>`).join('')}</select></label>` : '<p>Build a PC to unlock the store catalog.</p>'}
    </div>
    ${groups.map((group) => `<section class="workshop-catalog-section"><h3>${group}</h3>
      <div class="store-game-grid">${titles.filter((game) => game.group === group).map((game) => {
        const compatible = builds.filter((tier) => tier >= game.tier).length;
        const missing = selectedTiers ? PART_SLOTS.filter((slot) => selectedTiers[slot] < game.tier) : [];
        return `<article class="inventory-card store-game-card"><img class="store-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy">
          <div class="store-game-info"><span class="workshop-eyebrow">BUILD ${game.tier}</span><h4>${escapeHtml(game.name)}</h4>
          <p>Runs on ${compatible} of ${stations.length} PCs</p>
          ${selectedTiers ? `<small>${missing.length ? `Selected PC needs Tier ${game.tier}: ${missing.map((slot) => SLOT_LABELS[slot]).join(', ')}` : 'Compatible with selected PC'}</small>` : ''}
          <p>${copies.filter((copy) => copy.gameId === game.id && copy.expiresAt === undefined).length} copies owned · One PC per copy</p>
          <button class="workshop-primary" data-buy-game="${game.id}" ${!compatible || cash < game.price ? 'disabled' : ''}>${compatible ? 'Buy copy' : 'Locked'} · $${game.price.toLocaleString()}</button>
          ${canRent && compatible ? `<button class="workshop-secondary" data-rent-game="${game.id}">Rent one copy</button>` : ''}
          </div></article>`;
      }).join('')}</div></section>`).join('') || '<p class="workshop-muted">No games match this build filter.</p>'}
    </div>`;
}
