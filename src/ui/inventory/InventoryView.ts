import { STORE_GAMES } from '../../data/GameStore.ts';
import { HARDWARE_PARTS } from '../../data/parts.ts';
import type { WorkshopSystem } from '../../systems/WorkshopSystem.ts';
import { escapeHtml } from '../html.ts';
import { partArtwork } from '../gamelab/WorkshopCatalogUI.ts';

export function renderInventory(system: WorkshopSystem, getStations: () => { id: string; name: string }[], inventoryTab: 'parts' | 'games'): string {
  function gameInventory(): string {
    const copies = system.gameLicenses();
    const stations = getStations();
    return `<div class="inventory-grid">${STORE_GAMES.filter((game) => copies.some((copy) => copy.gameId === game.id)).map((game) => {
      const matching = copies.filter((copy) => copy.gameId === game.id);
      const available = matching.filter((copy) => copy.stationId === null);
      const usable = stations.filter((station) => system.stationBuild(station.id) >= game.tier &&
        !matching.some((copy) => copy.stationId === station.id));
      const nextCopy = available.find((copy) => copy.expiresAt === undefined) ?? available[0];
      return `<article class="inventory-card license-card"><img class="store-poster" src="${escapeHtml(game.poster)}" alt="" loading="lazy">
        <div class="license-copy"><span class="workshop-eyebrow">BUILD ${game.tier}</span><h3>${escapeHtml(game.name)}</h3>
        <p class="inv-stock-line">${available.length} available · ${matching.length - available.length} installed ·
        ${matching.filter((copy) => copy.expiresAt === undefined).length} owned</p>
        ${matching.filter((copy) => copy.expiresAt !== undefined).map((copy) =>
        `<small>Rental · <span data-rental-countdown="${copy.expiresAt}">${Math.ceil((copy.expiresAt! - Date.now()) / 60000)}</span> min left</small>`).join('')}
        ${nextCopy && usable.length ? `<label>Install on PC<select data-copy-target="${game.id}">${usable.map((station) =>
          `<option value="${escapeHtml(station.id)}">${escapeHtml(station.name)}</option>`).join('')}</select></label>
          <button class="workshop-primary" data-install-license="${escapeHtml(nextCopy.id)}" data-copy-game="${game.id}">Install copy</button>`
          : nextCopy ? '<small>No compatible PC without this title.</small>' : ''}
        ${matching.filter((copy) => copy.stationId !== null).map((copy) =>
            `<div class="installed-copy"><span>${escapeHtml(stations.find((station) => station.id === copy.stationId)?.name ?? 'PC')}${copy.expiresAt ? ' · Rental' : ''}</span>
          <button class="workshop-secondary" data-uninstall-license="${escapeHtml(copy.id)}" data-station="${escapeHtml(copy.stationId!)}">Uninstall</button></div>`).join('')}
        </div></article>`;
    }).join('') || '<div class="inventory-empty"><h3>No game copies yet</h3><button class="workshop-primary" data-action="store">Open Store</button></div>'}</div>`;
  }

  function inventoryContent(): string {
    const tabs = `<nav class="store-inventory-tabs" aria-label="Inventory categories">
      <button class="workshop-secondary" data-action="inventory-parts" aria-pressed="${inventoryTab === 'parts'}">Parts</button>
      <button class="workshop-secondary" data-action="inventory-games" aria-pressed="${inventoryTab === 'games'}">Games</button></nav>`;
    if (inventoryTab === 'games') return tabs + gameInventory();
    const state = system.state, stations = getStations();
    const available = state.parts.filter((part) => !part.stationId).length;
    return `${tabs}<div class="workshop-track-banner"><div class="track-summary"><strong>Spare credits · ${state.pass?.spares ?? 0}</strong></div>
      <button class="workshop-secondary" data-action="exchange">Hardware Exchange</button></div><div class="inventory-summary"><div class="inv-stat-total"><strong>${state.parts.length}</strong><span>Total owned</span></div><div class="inv-stat-avail"><strong>${available}</strong><span>Available</span></div><div class="inv-stat-equipped"><strong>${state.parts.length - available}</strong><span>Installed</span></div></div>
      <p class="workshop-muted">Earn parts in Game Lab, then socket them into any PC. View equipped parts in the Rig Inspector, or detach them anytime.</p>
      ${!state.parts.length ? '<div class="inventory-empty"><span>▣</span><h3>Your next upgrade is waiting.</h3><p>Clear Game Lab levels to unlock parts on the pass.</p><button class="workshop-primary" data-action="hub">Open Game Lab →</button></div>' : `<div class="inventory-grid">${HARDWARE_PARTS.filter((definition) => state.parts.some((part) => part.partId === definition.id)).map((definition) => {
      const copies = state.parts.filter((part) => part.partId === definition.id);
      const free = copies.filter((part) => !part.stationId);
      return `<article class="inventory-card tier-${definition.tier}"><div class="inv-card-top">${partArtwork(definition)}<span class="inv-tier-pill">TIER ${definition.tier}</span></div><span class="workshop-eyebrow">${definition.detail}</span><h3>${definition.name}</h3>
        <p class="inv-stock-line"><b>${free.length}</b> available · ${copies.length - free.length} installed · ${copies.length} owned</p>
        ${free.length && stations.length ? `<label>Attach to PC<select data-equip-station="${definition.id}">${stations.map((station) => `<option value="${escapeHtml(station.id)}">${escapeHtml(station.name)}</option>`).join('')}</select></label>
        <button class="workshop-primary" data-attach="${escapeHtml(free[0].id)}" data-part="${definition.id}" data-slot="${definition.slot}">Attach part</button><small class="equip-note" data-note="${definition.id}"></small>` : `<p class="workshop-muted">${!stations.length ? 'Build a PC to install this part.' : 'All copies are installed.'}</p>`}
        ${system.couponCount('maxUpgrade') && definition.tier < 5 ? `<label>Max Upgrade target
          <select data-max-target="${definition.id}">${copies.map((part, index) => `<option value="${escapeHtml(part.id)}">${part.stationId
        ? escapeHtml(stations.find((station) => station.id === part.stationId)?.name ?? 'Installed PC')
        : 'Available copy ' + (index + 1)}</option>`).join('')}</select></label>
          <button class="workshop-secondary" data-max-model="${definition.id}">Upgrade selected copy to Tier 5</button>` : ''}
        ${copies.filter((part) => part.stationId).map((part) => `<div class="installed-copy"><span>${escapeHtml(stations.find((station) => station.id === part.stationId)?.name ?? 'PC')}</span>
        <button class="workshop-secondary" data-detach="${escapeHtml(part.id)}" data-station="${escapeHtml(part.stationId!)}">Detach</button></div>`).join('')}</article>`;
    }).join('')}</div>`}`;
  }

  return inventoryContent();
}
