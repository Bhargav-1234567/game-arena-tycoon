import { ARENA_ART, VIP_ART, upgradeIcon, type UpgradeIcon } from '../UpgradeIcons.ts';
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

const METRICS: Record<string, UpgradeIcon> = {
  'Installed PCs': 'pc_rig', Seats: 'stat_capacity', 'Local attendance': 'stat_audience',
  Ticket: 'stat_ticket_revenue', Sponsors: 'stat_sponsor_income', Vending: 'stat_vending_income',
  'Local gross': 'stat_revenue', 'Per local VIP, if present': 'stat_vip_income',
  'Arena popularity per event': 'stat_popularity', 'Popularity now': 'stat_popularity', 'Peak power': 'stat_power_consumption'
};

export function upgradeCards(arena: ArenaState, reputation: number, indices: number[], busy: boolean, button: (id: string, text: string, primary: boolean, disabled: boolean, idle: boolean) => string) {
  const slots: string[] = [];
  const cards = indices.map((i, order) => {
    const expansion = i < 0;
    const item = ARENA_EQUIPMENT[i];
    const title = item?.name ?? 'Arena expansion';
    const { level, gain, after, current, next } = arenaUpgradePreview(arena, reputation, expansion ? undefined : i);
    const art = upgradeIcon(expansion ? 'tournament_arena_expansion' : ARENA_ART[i]);
    const maxed = level === 5;
    const locked = !level;
    const benefit = locked ? (arena.level < UNLOCK_HALL[i] ? 'Expand to level ' + UNLOCK_HALL[i] : 'Build on the marked floor pad in the hall.') :
      expansion ? 'More seats and higher ticket prices' : item.benefit;
    const cost = maxed ? 0 : expansion ? ARENA_PRICES[level] : upgradeCost(arena, i);
    const action = maxed ? '<button type="button" class="staff-action-btn utility-btn-upgrade" disabled>' + upgradeIcon('action_max_level') + 'Max level</button>' :
      locked ? '' : button(expansion ? 'arena-upgrade' : 'arena-component-' + i, (expansion ? 'Expand ' : 'Upgrade ') + money(cost), true, busy, true);
    const pair = (a: string, b: string) => maxed || a === b ? a : a + ' → ' + b;
    const pct = (n: number) => n.toFixed(2) + '%';
    const row = (label: string, value: string) => '<dt>' + (METRICS[label] ? upgradeIcon(METRICS[label]) : '') + label + '</dt><dd>' + escapeHtml(value) + '</dd>';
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
      </dl>
      ${i === 13 && level ? `<div class="vip-upgrade-gallery">${VIP_ART.map(([icon, label]) =>
        `<span>${upgradeIcon(icon)}${label}</span>`).join('')}</div>` : ''}
      </details>
    </section>`;
  });
  return '<div class="utility-equipment-list">' + slots.join('') + '</div><div class="utility-equipment-detail">' + cards.join('') + '</div>';
}
