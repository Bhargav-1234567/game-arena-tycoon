import { PART_SLOTS, SLOT_LABELS } from '../../data/parts.ts';
import { passIcon } from '../gamelab/WorkshopCatalogUI.ts';
import { STORE_GAMES } from '../../data/GameStore.ts';
import type { WorkshopSystem } from '../../systems/WorkshopSystem.ts';
import { escapeHtml } from '../html.ts';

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
