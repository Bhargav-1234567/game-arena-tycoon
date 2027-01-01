import { choice, type ChoiceControl } from '../GameChoice.ts';
import type { DiamondPayments } from '../DiamondPayments.ts';
import type { DiamondPayment } from '../../data/DiamondEconomy.ts';
import { upgradeBoard, upgradeShell } from '../UpgradeModel.ts';
import { AD_ART, LEAGUE_ART, OFFICE_ART, OFFICE_TABS, upgradeIcon } from '../UpgradeIcons.ts';
import { upgradePopularity } from '../../data/EquipmentBalance.ts';
import { OFFICE_ITEMS, type ManagerOffice } from '../../systems/ManagerOffice.ts';
import { MAX_PLAYER_POWERUP_LEVEL, PLAYER_POWERUPS, playerSpeedMultiplier, type PlayerPowerup } from '../../data/PlayerPowerups.ts';
import { ADS, BENEFITS, DAY_SECONDS, LEAGUES, OUTCOMES, campaign, perks, quote, scoreboard, trend } from '../../data/OfficeBusiness.ts';
import { arenaOffer, showIncome, showPhase } from '../../data/TournamentArena.ts';
import { STORE_GAMES } from '../../data/GameStore.ts';
import type { NeighborhoodSystem } from '../../systems/NeighborhoodSystem.ts';
import { dismissOnBackdrop, isOutsideDialog } from '../BackdropDismissal.ts';
import { escapeHtml } from '../html.ts';
import './ManagerOfficeDialog.css';

const tabs = ['Overview', 'Advertising', 'Tournaments', 'Game trends', 'Upgrades', 'History'];
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
export class ManagerOfficeDialog {
  payments?: DiamondPayments;
  readonly dialog = document.createElement('dialog');

  constructor() {
    this.dialog.className = 'utility-panel stats-modal-card manager-office';
    this.dialog.setAttribute('aria-label', 'Manager office');
    this.dialog.innerHTML = `<div class="utility-drawer-handle"></div>
      <header class="modal-header"><div class="modal-title-wrap"><h3>Manager’s Office</h3></div>
      <button class="close-btn game-close-btn" aria-label="Close office">✕</button></header>
      <nav class="utility-tabs"></nav><div role="status"></div><div class="utility-body"></div>`;
    this.dialog.querySelector('button')!.onclick = () => this.dialog.close();
    dismissOnBackdrop(this.dialog, () => this.dialog.close(), e => isOutsideDialog(e, this.dialog));
  }

  open(office: ManagerOffice, system: NeighborhoodSystem, upgrade: (index: number, payment?: DiamondPayment) => string,
    upgradePowerup: (kind: PlayerPowerup, payment?: DiamondPayment) => string, host: boolean, publisherGame: string | undefined, watch: () => void): void {
    const access = system.officeAccess!;
    const body = this.dialog.querySelector<HTMLElement>('.utility-body')!;
    const status = this.dialog.querySelector<HTMLElement>('[role=status]')!;
    const nav = this.dialog.querySelector('nav')!;
    let tab = host ? 2 : 0, rank = 0, prize = 200, game = publisherGame ?? '';
    let error = '';
    const button = (action: string, label: string, disabled = false) =>
      `<button data-office="${action}" ${disabled ? 'disabled' : ''}>${action.startsWith('up-') ? upgradeIcon(disabled ? 'action_max_level' : 'action_upgrade') : ''}${label}</button>`;
    const card = (name: string, detail: string, action = '') =>
      `<section class="office-row"><div><strong>${name}</strong><small>${detail}</small></div>${action}</section>`;
    const powerupCard = (kind: PlayerPowerup) => {
      const { label } = PLAYER_POWERUPS[kind];
      const level = office.playerPowerups[kind];
      const max = MAX_PLAYER_POWERUP_LEVEL;
      const bonus = (tier: number) => Math.round((playerSpeedMultiplier(kind, tier) - 1) * 100);
      const scope = kind === 'operation' ? 'Speeds up check-in, repairs, cleaning, refills, cash pickup and floor purchases.'
        : 'Increases walking speed on desktop and mobile, in both venues.';
      return card(upgradeIcon(kind === 'operation' ? 'action_repair' : 'stat_speed') + label + ' · Lv. ' + level + '/' + max,
        scope + '<br>Current bonus +' + bonus(level) + '%' +
        (level < max ? ' · Next level +' + bonus(level + 1) + '%' : '') +
        `<progress value="${level}" max="${max}"></progress>`,
        button('up-' + kind, level === max ? 'Max level' : 'Upgrade · ' + money(office.powerupPrice(kind)), level === max));
    };
    const plan = () => ({ rank, prize, game: game || undefined, publisher: !!publisherGame && game === publisherGame });
    const estimate = () => {
      const q = quote(plan(), office.levels, access.day(), system.office.lastGame);
      const offer = plan().publisher ? system.publisherOffers().find(p => p.game.id === game) : undefined;
      const title = STORE_GAMES.find(g => g.id === game);
      const pcs = access.stations(title?.tier ?? 0);
      const arena = system.arena && arenaOffer(system.arena, system.getReputation(),rank);
      const min = arena && system.arena && showIncome(system.arena,arena.attendance,rank,1);
      const max = arena && system.arena && showIncome(system.arena,arena.attendance,rank,0);
      const extra = (offer?.reward ?? 0) + (arena ? arena.sponsorRevenue + arena.ticket * arena.attendance : 0);
      const cost = q.cost + (offer?.investment ?? 0);
      const copies = game ? access.copies(game).length : 0;
      const warning = !system.arena && access.stations(0).length === 4
        ? '<p class="office-warning">All four PCs will be reserved. Waiting customers may leave.</p>' : '';
      const blocked = system.arena?.active || system.arena?.postMatchRemaining ? 'Finish the current show and cleanup' : system.getPlayerLevel() < 3 ? 'Reach XP level 3' : !system.arena && rank >= 3 ? 'Build the arena'
        : game && copies < 4 ? 'Keep four uninstalled permanent copies in inventory'
        : !system.arena && pcs.length < 4 ? 'Need four compatible working PCs'
        : system.getCash() < cost ? 'Not enough collected cash' : '';
      return card('Prize ' + money(prize) + ' · Hosting ' + money(q.expense),
        (title ? escapeHtml(title.name) + ' · ' + copies + '/4 copies · Tier ' + title.tier + '<br>' : '') +
        (offer ? 'Publisher investment ' + money(offer.investment) + ' · Bonus ' + money(offer.reward) + '<br>' : '') +
        (!system.arena ? pcs.filter(p => !p.busy).length + ' free of ' + pcs.length + ' compatible PCs · Need 4<br>' : '') +
        (arena && min ? '8 minutes · ' + arena.attendance + ' spectators · ' +
          ['10% chance of 1 VIP','30% chance of 1 VIP','1 VIP','2 VIPs','3 VIPs'][rank] +
          ' · Vending ' + money(min.sales) + '<br>' : '') +
        'Estimated gross ' + money(q.basis * .6 + extra + (min ? min.tips+min.sales : 0)) + '–' +
          money(q.basis * 5 + extra + (max ? max.tips+max.sales : 0)) +
        ' · Popularity +' + (q.popularity + (offer ? 8 : 0) + (arena?.popularity ?? 0)).toFixed(2) + '%' +
        (game && game === system.office.lastGame ? ' · Repeat penalty' : '') +
        '<br>' + OUTCOMES.map(([label], i) => label + ' ' + q.odds[i] + '%').join(' · ') + warning +
        (blocked ? '<br>' + blocked : ''), button('host', 'Host · ' + money(cost), !!blocked));
    };
    const render = () => {
      const o = system.office, level = system.getPlayerLevel(), day = access.day();
      const b = o.booking;
      const venue = system.arena ? 'Professional arena' : 'Community · 4 PCs';
      const bonus = perks(office.levels);
      const scroll = body.scrollTop;
      nav.innerHTML = tabs.map((label, i) => `<button data-office="tab-${i}" aria-pressed="${tab === i}">${upgradeIcon(OFFICE_TABS[i])}<span>${label}</span></button>`).join('');
      status.textContent = error || 'Lv. ' + level + '   ·   ' + money(system.getCash()) + '   ·   ' + system.getReputation().toFixed(1) +
        '% popularity   ·   +' + system.trafficBoost.toFixed(1) + '% traffic';
      const running = b ? card(upgradeIcon(LEAGUE_ART[b.rank]) + LEAGUES[b.rank][0] + ' · ' + (b.stations.length ? 'Community' : 'Arena'),
        b.preparation ? access.stations(0).filter(p => b.stations.includes(p.id) && !p.busy).length +
          '/4 PCs ready · Waiting for sessions or players · ' + Math.ceil(b.preparation) + 's to automatic refund'
          : (system.arena?.active?.show ? showPhase(system.arena) + ' · ' : '') + scoreboard(system.arena?.active ?? b.match),
        b.preparation ? button('cancel', 'Cancel · Refund ' + money(b.cost)) : button('watch', 'Watch match')) : '';
      const campaigns = o.campaigns.map(c => card(upgradeIcon(AD_ART[c.index]) + ADS[c.index][0] + ' · +' + c.boost.toFixed(1) + '%',
        (c.left / DAY_SECONDS).toFixed(2) + ' days left · ' + c.arrivals + ' arrivals · ' + money(c.cost) +
        `<progress max="${c.duration}" value="${c.left}"></progress>`)).join('');
      const progress = LEAGUES.map(([name], i) => card(upgradeIcon(LEAGUE_ART[i]) + name, o.completed[i] + ' hosted' +
        (i && o.completed[i - 1] < 10 && !(i === 4 && system.hasCoupon('international')) ? ' · Requires 10 ' + LEAGUES[i - 1][0] : i >= 3 && !system.arena ? ' · Arena required' : '') +
        (i < 4 ? `<progress max="10" value="${Math.min(10, o.completed[i])}"></progress>` : ''))).join('');
      if (tab === 0) body.innerHTML = running + card('Advertising', o.campaigns.length + '/' + bonus.slots +
        ' slots · 70% traffic cap', button('tab-1', 'Campaigns')) + campaigns +
        card(venue, 'Complete 10 events per league to advance', button('tab-2', 'Tournaments')) + progress;
      if (tab === 1) {
        const interval = system.baseInterval();
        body.innerHTML = campaigns + card('Reach more customers', 'Up to +70% demand · Lv. 5 lockers unlock a second slot. Attendance depends on available capacity.') +
        ADS.map(([name, , , , xp], i) => {
          const c = campaign(i, office.levels);
          return card(upgradeIcon(AD_ART[i]) + name, '+' + c.boost.toFixed(1) + '% traffic · ' + (c.duration / DAY_SECONDS).toFixed(2) +
            ' days · Estimated extra arrivals ' + Math.round(c.duration * Math.min(c.boost, 70 - system.trafficBoost) / 100 /
              interval), button('ad-' + i, xp > level ? 'Lv. ' + xp : 'Run · ' + money(c.cost),
              xp > level || o.campaigns.length >= bonus.slots || o.campaigns.some(a => a.index === i)));
        }).join('');
      }
      if (tab === 2) {
        const [, min, max] = LEAGUES[rank];
        body.innerHTML = running || (o.cooldown || access.clearing?.() || system.arena?.active || system.arena?.postMatchRemaining
          ? card('Next tournament', o.cooldown ? 'Cooldown · ' + Math.ceil(o.cooldown) + 's' : 'Wait for players to exit.')
          : card(venue, system.arena ? 'Dedicated equipment · Collect winnings at the arena' :
            'Sessions finish first. Cancel during preparation for a full refund. Collect earnings inside this office.') +
          `<div class="office-options"><label>League${choice('step', 'League', 'data-rank', LEAGUES.map(([name], i) => ({
            value: String(i), disabled: i > 0 && o.completed[i - 1] < 10 && !(i === 4 && system.hasCoupon('international')),
            label: name + ' · ' + o.completed[i] + ' hosted' + (i === 4 && o.completed[3] < 10 && system.hasCoupon('international') ? ' · Uses coupon' : ''),
          })), rank)}</label>
          <label>Game${choice('items', 'Tournament game', 'data-game', [{ value: '', label: 'Open cup' },
            ...STORE_GAMES.map(g => ({ value: g.id, label: g.name, detail: trend(g.id, day).name, image: g.poster }))], game)}</label>
          <label>Prize fund · ${money(min)} – ${money(max)}<input type="range" min="${min}" max="${max}" step="50" value="${prize}"></label></div>
          <div data-quote>${estimate()}</div>`);
      }
      if (tab === 3) body.innerHTML = card('Game trends', 'Refresh in ' + (3 - (day - 1) % 3) + ' game days · Four permanent inventory copies required') +
        STORE_GAMES.flatMap(g => {
          const t = trend(g.id, day);
          return t.cash ? [card(escapeHtml(g.name), t.name + ' · +' + Math.round(t.cash * 100) + '% revenue · +' +
            Math.round(t.popularity * 100) + '% popularity · ' + access.copies(g.id).length + '/4 copies', button('game-' + g.id, 'Plan'))] : [];
        }).join('');
      if (tab === 4) body.innerHTML = powerupCard('operation') + powerupCard('movement') + OFFICE_ITEMS.map(([name], i) => {
        const n = office.levels[i];
        return card(upgradeIcon(OFFICE_ART[i]) + name + ' · Lv. ' + n + '/5', BENEFITS[i] + (i === 3 ? '' : ' · ' +
          ([10, 10, 15, 0, 15, 5, 10][i] * (n - 1) / 4).toFixed(2) + '%') +
          (n < 5 ? ' · +' + upgradePopularity(n + 1) + '% popularity on upgrade' : '') +
          `<progress value="${n}" max="5"></progress>`, button('up-' + i, n === 5 ? 'Max level' : money(office.price(i)), n === 5));
      }).join('');
      if (tab === 5) body.innerHTML = o.history.map(line => card(escapeHtml(line), '')).join('') ||
        card('No reports yet', 'Completed campaigns and tournament results will appear here.');
      upgradeShell(this.dialog, 'manager-office');
      if (tab === 4) upgradeBoard(this.dialog, body, 'Office Upgrades', '.office-row');
      if (tab === 4) for (const button of body.querySelectorAll<HTMLButtonElement>('[data-office^="up-"]:enabled')) {
        const item = button.dataset.office!.slice(3);
        const price = item === 'operation' || item === 'movement' ? office.powerupPrice(item) : office.price(Number(item));
        this.payments?.offer(button, price);
      }
      body.scrollTop = scroll;
    };
    this.dialog.oninput = e => {
      const el = e.target;
      if (el instanceof HTMLInputElement) prize = Number(el.value);
      else if (el instanceof HTMLElement && el.matches('game-choice[data-rank]')) {
        rank = Number((el as ChoiceControl).value); prize = LEAGUES[rank][1]; render(); return;
      } else if (el instanceof HTMLElement && el.matches('game-choice[data-game]')) game = (el as ChoiceControl).value;
      body.querySelector('[data-quote]')!.innerHTML = estimate();
    };
    this.dialog.onclick = async e => {
      const button = (e.target as HTMLElement).closest('button');
      const action = button?.dataset.office;
      if (!action) return;
      error = '';
      try {
        if (action.startsWith('tab-')) { tab = Number(action.slice(4)); body.scrollTop = 0; }
        if (action.startsWith('ad-')) system.advertise(Number(action.slice(3)));
        if (action.startsWith('up-')) {
          const item = action.slice(3);
          const payment = await this.payments?.authorize(button!);
          if (payment === false) return;
          error = item === 'operation' || item === 'movement' ? upgradePowerup(item, payment) : upgrade(Number(item), payment);
        }
        if (action.startsWith('game-')) { game = action.slice(5); tab = 2; }
        if (action === 'cancel') system.cancelBooking();
        if (action === 'host' || action === 'watch') {
          if (action === 'host') system.host(plan());
          this.dialog.close();
          watch();
          return;
        }
      } catch (err) { error = err instanceof Error ? err.message : 'Please try again.'; }
      render();
    };
    render();
    if (!this.dialog.isConnected) document.body.append(this.dialog);
    this.dialog.showModal();
    const unsubscribe = system.subscribe(() => {
      if (!this.dialog.open) return;
      if (tab === 2 && body.querySelector('[data-quote]')) {
        if (!body.contains(document.activeElement)) body.querySelector('[data-quote]')!.innerHTML = estimate();
      } else if (tab < 4) render();
    });
    this.dialog.onclose = unsubscribe;
  }
}
