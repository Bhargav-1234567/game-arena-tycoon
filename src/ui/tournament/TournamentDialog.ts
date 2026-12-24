import type { NeighborhoodSystem } from '../../systems/NeighborhoodSystem.ts';
import { upgradeCards } from './TournamentUpgrades.ts';
import { arenaElectricalDemand } from '../../data/infrastructure.ts';
import { ARENA_EQUIPMENT, ARENA_PRICES, ARENA_UNLOCK_LEVEL, arenaCapacity, arenaOffer, installedArenaPCs } from '../../data/TournamentArena.ts';
import type { ArenaState } from '../../data/TournamentArena.ts';
import { EVENT_GOAL } from '../../systems/NeighborhoodSystem.ts';
import { escapeHtml } from '../html.ts';

const TABS = { arena: 'Match', upgrades: 'Upgrades', cup: 'Cup' } as const;
export type TournamentTab = keyof typeof TABS;

const ICON_PATHS = {
  arena: 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-5h6v5M9 11h6',
  upgrades: 'M12 21V4m-6 6 6-6 6 6M5 21h14',
  cup: 'M8 3h8v8a4 4 0 0 1-8 0zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 3v5m-4 1h8',
};

function icon(tab: TournamentTab): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON_PATHS[tab]}"/></svg>`;
}

function money(amount: number): string { return '$' + amount.toLocaleString(); }

function button(id: string, label: string, primary = false, disabled = false, idleOnly = false): string {
  return `<button type="button" class="staff-action-btn ${primary ? 'utility-btn-upgrade' : 'utility-btn-repair'}" data-world-action="${id}" ${idleOnly ? 'data-idle-arena-action' : ''} ${disabled ? 'disabled' : ''}>${label}</button>`;
}

export function arenaPowerStatus(arena: ArenaState): string {
  const demand = arenaElectricalDemand(arena.level, arena.equipment);
  const next = arena.level < 5 ? ` · ${arenaElectricalDemand(arena.level + 1, arena.equipment).peak.toFixed(2)} kW after expansion` : '';
  return `Electricity · ${(arena.active ? demand.peak : demand.idle).toFixed(2)} kW now · ${demand.peak.toFixed(2)} kW peak${next}`;
}

export function renderTournamentDialog(
  tab: TournamentTab, arena: ArenaState | undefined, playerLevel: number, reputation: number,
  hasPass: boolean, titlesWon: number, error: string, arenaStatus: string,
  publishers: ReturnType<NeighborhoodSystem['publisherOffers']> = [], selected?: number,
): string {
  const item = tab==='upgrades' && selected!==undefined && selected>=0 ? ARENA_EQUIPMENT[selected] : undefined;
  const station = !!item && selected !== undefined && selected <= 2;
  const title = station ? 'Competition station' : item?.name ?? 'Tournament controls';
  let content: string;
  let telemetry = '';
  if (tab === 'cup') {
    content = `<section class="utility-unit-card tournament-overview">
      <h4>Neighborhood Cup</h4>
      <strong data-event-status></strong>
      <p>District titles won · ${titlesWon}</p>
      <div class="utility-card-actions">${button('tournament', 'Start Neighborhood Cup', true)}</div>
      <details class="inspector-card-details"><summary>Details</summary><p>Serve ${EVENT_GOAL} paying gaming customers within 120 seconds to earn $500 and +5 reputation. Entry is free. Time pauses while you play puzzles or manage your parts.</p></details>
    </section>`;
  } else if (!arena) {
    const locked = playerLevel < ARENA_UNLOCK_LEVEL;
    content = `<section class="utility-unit-card tournament-overview">
      <h4>Tournament Arena</h4>
      <p>Cross the road and use the build pad at Tournament Plaza.</p>
      <div class="utility-card-actions">${button('arena-build', locked ? `Unlocks at level ${ARENA_UNLOCK_LEVEL}` : `Use arena pad · ${money(ARENA_PRICES[0])}`, true, true)}</div>
    </section>`;
  } else {
    const busy = !!arena.active || !!arena.postMatchRemaining;
    if (tab === 'upgrades') {
      content = '<p class="tournament-lock" data-arena-lock' + (busy ? '' : ' hidden') + '>Upgrades unlock after the guests leave.</p>';
      const indices = station ? [0, 1, 2] : [item ? selected! : -1];
      const forecast = arenaOffer(arena, reputation);
      const summary = station ? installedArenaPCs(arena.equipment[0]) + ' installed PCs' :
        arenaCapacity(arena) + ' seats';
      telemetry = `<div class="utility-telemetry-bar">
        <div class="utility-summary"><strong>${summary}</strong><span>+${money(forecast.sponsorRevenue)} sponsors &middot; +${forecast.popularity.toFixed(2)}% per event</span></div>
        <details class="utility-details"><summary>More information</summary>
          <p data-arena-power>${escapeHtml(arenaPowerStatus(arena))}</p>
          <p>Local gross includes tickets, equipment sponsors and vending before costs. VIP tips and league rewards vary. Collect earnings after the event at the entrance.</p>
          ${item ? '' : '<p>Tap equipment inside the hall to upgrade it.</p>'}
        </details></div>`;
      content += upgradeCards(arena, reputation, indices, busy, button);
    } else {
      const offer = arenaOffer(arena, reputation);
      const report = arena.active ?? arena.last;
      const gross = offer.attendance * offer.ticket + offer.sponsorRevenue;
      content = `<section class="utility-unit-card tournament-overview">
        <h4>Level ${arena.level} · ${arenaCapacity(arena)} seats · Best of three · 8 min</h4>
        <strong data-arena-status>${escapeHtml(arenaStatus)}</strong>
        ${report?.publisherGameId ? `<p>Publisher collaboration · ${escapeHtml(publishers.find(entry => entry.game.id === report.publisherGameId)?.game.name ?? report.publisherGameId)}</p>` : ''}
        ${report ? `<p>${report.attendance} tickets · ${money(report.ticketRevenue)} ticket sales · ${money(report.sponsorRevenue - (report.show?.tips ?? 0) - (report.show?.sales ?? 0))} sponsors</p>` : ''}
        ${report?.show ? `<p>${report.show.vips} VIPs · ${money(report.show.tips)} contributions · ${money(report.show.sales)} vending</p>
          <p>Costs ${money(report.show.cost)} · ${arena.active ? 'Projected net' : 'Net'} ${money(report.ticketRevenue + report.sponsorRevenue - report.show.cost)}</p>` : ''}
        <div class="tournament-metrics">
          <div>${arena.active ? 'Booked crowd' : 'Local forecast'}<strong>${arena.active?.attendance ?? offer.attendance} / ${arenaCapacity(arena)}</strong></div>
          <div>Ticket price<strong>${money(offer.ticket)}</strong></div>
          <div>Pass prize<strong>${money(offer.prize)}</strong></div>
        </div>
        <details class="tournament-match-details"><summary>Match details</summary>
          <p>Choose your prize and league in the office. With a pass, expected proceeds of ${money(gross)} include ${money(offer.sponsorRevenue)} from sponsors. Collect the cash just inside the tournament entrance after the match.</p>
        </details>
        <div class="utility-card-actions">
          ${button('arena-start', 'Plan tournament', true, busy, true)}
          ${hasPass ? button('arena-pass', 'Use Tournament Pass', false, busy, true) : ''}
          ${button('arena-enter', busy ? 'Watch match' : 'View arena')}
        </div>
      </section>`;
      content += '<section class="utility-unit-card"><h4>Publisher collaborations</h4><p>Completed game sessions attract publishers. Each collaboration requires a cash investment.</p>' +
        (publishers.map(({ game, sessions, required, ready, investment, reward }) =>
          `<p><strong>${escapeHtml(game.name)}</strong> · ${sessions}/${required} sessions</p><p>Investment ${money(investment)} + event costs · 4 inventory copies · Publisher payout ${money(reward)} · +8 popularity</p>${button('publisher-' + game.id, 'Host ' + game.name, false, busy || !ready, true)}`
        ).join('') || '<p>Install store games and complete customer sessions to build publisher interest.</p>') + '</section>';
    }
  }
  return `<div class="utility-drawer-handle" aria-hidden="true"></div>
    <header class="modal-header">
      <div class="modal-title-wrap"><div class="hq-emblem">${icon('cup')}</div><h3 id="tournament-dialog-title">${escapeHtml(title)}</h3></div>
      <button type="button" class="close-btn" data-world-action="close" aria-label="Close tournament controls">×</button>
    </header>
    <nav class="utility-tabs" aria-label="Tournament sections">${(Object.keys(TABS) as TournamentTab[]).filter(key => key !== 'upgrades' || arena).map(key =>
      `<button type="button" data-tournament-tab="${key}" aria-pressed="${key === tab}">${icon(key)}<span>${TABS[key]}</span></button>`).join('')}</nav>
    ${telemetry}
    <div class="utility-body">
      <p class="utility-error" role="alert" ${error ? '' : 'hidden'}>${escapeHtml(error)}</p>
      <div class="utility-units">${content}</div>
    </div>`;
}
