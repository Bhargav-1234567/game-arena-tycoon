import { SHOW_PROGRESS_BARS } from '../../data/Presentation.ts';
import { upgradePopularity } from '../../data/EquipmentBalance.ts';
import { arenaElectricalDemand } from '../../data/infrastructure.ts';
import { ARENA_EQUIPMENT, ARENA_PRICES, arenaCapacity, arenaOffer, installedArenaPCs, showIncome, UNLOCK_HALL, upgradeCost, type ArenaState } from '../../data/TournamentArena.ts';
import { escapeHtml } from '../html.ts';

const money = (n: number) => '$' + n.toLocaleString();

// The local forecast uses the same pricing and demand functions as a real booking.
export function arenaUpgradePreview(arena: ArenaState, reputation: number, index?: number) {
  const level = index === undefined ? arena.level : arena.equipment[index];
  const next = { ...arena, equipment: [...arena.equipment] };
  const gain = level < 5 ? upgradePopularity(level + 1) : 0;
  if (level < 5) {
    if (index === undefined) next.level++;
    else next.equipment[index]++;
  }
  const snapshot = (state: ArenaState, stars: number) => {
    const offer = arenaOffer(state, stars);
    const income = showIncome(state, offer.attendance, 0, 1);
    return { ...offer, gross: offer.ticket * offer.attendance + offer.sponsorRevenue + income.sales,
      sales: income.sales, seats: arenaCapacity(state), pcs: installedArenaPCs(state.equipment[0]),
      vip: showIncome(state, offer.attendance, 0, 0).tips,
      peak: arenaElectricalDemand(state.level, state.equipment).peak };
  };
  const after = Math.min(100, reputation + gain);
  return { level, gain, after, current: snapshot(arena, reputation), next: snapshot(next, after) };
}

function equipmentIcon(index: number) {
  const paths = [
    'M3 4h18v13H3zM12 17v4m-5 0h10M6 14h12',
    'M2 8h20v3H2zM4 11v10m16-10v10M7 5h10',
    'M6 12V3h12v9M4 12h16v4H4zM12 16v5m-5 0h10',
    'M2 4h20v16H2zM12 6v12M5 9h3v6H5zm10 0h3v6h-3z',
    'M3 6h7v9H3zm11 0h7v9h-7zM2 18h20M6 18v3m12-3v3',
    'M8 3h8l3 8H5zM12 14v7m-5-7-4 5m14-5 4 5',
    'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0M12 17v5',
    'M3 6h12v12H3zm12 4 6-3v10l-6-3',
    'M8 3h8v8a4 4 0 0 1-8 0zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 3v5m-4 1h8', 'M4 21V3h16v18M9 12h6m-3-3 3 3-3 3',
    'M5 2h14v20H5zM12 5v2m0 4a4 4 0 1 0 .01 0',
    'M3 11a9 6 0 0 1 18 0zM3 14h18m-17 3h16v3H4z',
    'M5 8h14l-2 13H7zM12 8l3-6h4',
    'M3 11h4v4h10v-4h4v9H3zM6 11V5h12v6M6 20v2m12-2v2',
    'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6'
  ];
  return `<svg viewBox="0 0 24 24" fill="none" stroke="#8de6ff" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[index] ?? 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-5h6v5M9 11h6'}"/></svg>`;
}

export function upgradeCards(arena: ArenaState, reputation: number, indices: number[], busy: boolean, button: (id: string, text: string, primary: boolean, disabled: boolean, idle: boolean) => string) {
  const slots: string[] = [];
  const cards = indices.map((i, order) => {
    const expansion = i < 0;
    const item = ARENA_EQUIPMENT[i];
    const title = item?.name ?? 'Arena expansion';
    const { level, gain, after, current, next } = arenaUpgradePreview(arena, reputation, expansion ? undefined : i);
    const art = equipmentIcon(i);
    const maxed = level === 5;
    const locked = !level;
    const benefit = locked ? (arena.level < UNLOCK_HALL[i] ? 'Expand to level ' + UNLOCK_HALL[i] : 'Build on the marked floor pad in the hall.') :
      expansion ? 'More seats and higher ticket prices' : item.benefit;
    const cost = maxed ? 0 : expansion ? ARENA_PRICES[level] : upgradeCost(arena, i);
    const action = maxed ? '<button type="button" class="staff-action-btn utility-btn-upgrade" disabled>Max level</button>' :
      locked ? '' : button(expansion ? 'arena-upgrade' : 'arena-component-' + i, (expansion ? 'Expand ' : 'Upgrade ') + money(cost), true, busy, true);
    const pair = (a: string, b: string) => maxed || a === b ? a : a + ' → ' + b;
    const pct = (n: number) => n.toFixed(2) + '%';
    const row = (label: string, value: string) => '<dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd>';
    const forecast = maxed ? 'Arena total ' + money(current.gross) + ' local gross' : '+' + money(next.gross - current.gross) + ' local gross';
    const bonus = maxed ? current.popularity : next.popularity - current.popularity;
    slots.push(`<button type="button" class="utility-equipment-slot" data-slot="${i}" aria-pressed="${!order}">${art}<strong>${title}</strong><small>Lv. ${level}</small></button>`);
    return `<section class="utility-unit-card" data-equipment="${i}" data-selected="${!order}">
      <header class="utility-card-head">
        <div class="utility-card-icon">${art}</div>
        <div class="utility-card-titles"><strong>${title}${SHOW_PROGRESS_BARS ? '' : ' - Lv ' + level}</strong>
          ${SHOW_PROGRESS_BARS ? `<div class="utility-level-bars" aria-label="Level ${level} of 5">${Array.from({length:5}, (_, n) => '<i class="' + (n < level ? 'filled' : '') + '"></i>').join('')}</div>` : ''}
          ${locked ? '' : `<small>${forecast} · +${pct(bonus)} per event</small>
          <small class="${reputation >= 100 ? 'warning' : 'good'}">${reputation >= 100 ? 'Popularity capped at 100%' : maxed ? 'Fully upgraded' : '+' + pct(after - reputation) + ' popularity now'}</small>`}
        </div>
        <div class="utility-card-badges"><span class="utility-tier-pill">Lv. ${level}</span></div>
      </header>
      <div class="utility-card-actions">${action}</div>
      <details class="utility-details"><summary>View details</summary><dl class="utility-specs">
        ${row(maxed ? 'Feature' : 'Upgrade benefit', benefit)}
        ${i === 13 && level ? row('Interior', ['Sapphire club','Emerald suite','Garnet salon','Amethyst skybox','Onyx & gold'][level-1]) : ''}
        ${i === 0 ? row('Installed PCs', pair(String(current.pcs), String(next.pcs))) : ''}
        ${row('Seats', pair(String(current.seats), String(next.seats)))}
        ${row('Local attendance', pair(String(current.attendance), String(next.attendance)))}
        ${row('Ticket', pair(money(current.ticket), money(next.ticket)))}
        ${row('Sponsors', pair(money(current.sponsorRevenue), money(next.sponsorRevenue)))}
        ${row('Vending', pair(money(current.sales), money(next.sales)))}
        ${row('Local gross', pair(money(current.gross), money(next.gross)))}
        ${row('Per local VIP, if present', pair(money(current.vip), money(next.vip)))}
        ${row('Arena popularity per event', pair('+' + pct(current.popularity), '+' + pct(next.popularity)))}
        ${gain ? row('Popularity now', pair(pct(reputation), pct(after))) : ''}
        ${row('Peak power', pair(current.peak.toFixed(3), next.peak.toFixed(3)) + ' kW')}
      </dl></details>
    </section>`;
  });
  return '<div class="utility-equipment-list">' + slots.join('') + '</div><div class="utility-equipment-detail">' + cards.join('') + '</div>';
}
