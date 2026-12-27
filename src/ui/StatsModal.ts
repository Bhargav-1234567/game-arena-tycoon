import { STAFF_ART, upgradeIcon, type UpgradeIcon } from './UpgradeIcons.ts';
import { arcadeIcon } from './ArcadeArt.ts';
import { mobileSettings } from './MobileSettings.ts';
import { dismissOnBackdrop } from './BackdropDismissal.ts';
import { EMPLOYEE_ROOM_LEVEL } from '../data/world-layout.ts';
import type { Workforce } from '../systems/Workforce.ts';
import { JOB_SECONDS, MAX_RAISES, ROLE_JOB, efficiency, movementMultiplier, wage } from '../data/employees.ts';
import type { Employee } from '../data/employees.ts';
import { escapeHtml } from './html.ts';
import type { LoungeOperations, ShiftResult } from '../systems/LoungeOperations.ts';
import { EconomySystem } from '../systems/EconomySystem.ts';
import { StaffSystem } from '../systems/StaffSystem.ts';
import { PlacementSystem } from '../systems/PlacementSystem.ts';
import { SaveManager } from '../services/SaveManager.ts';
import { SoundManager } from '../services/SoundManager.ts';
import '../styles/ManagementDashboard.css';

export class StatsModal {
  public operations?: LoungeOperations;
  public workforce?: Workforce;
  public onLocate?: (id: string) => void;
  private refreshTime = 0;
  private activeTab: 'overview' | 'finances' | 'staff' | 'settings' = 'overview';
  private staffTab: 'roster' | 'hiring' = 'roster';

  public update(dt: number) {
    if (!this.isOpen) return;
    this.refreshTime += dt;
    if (this.refreshTime < .4) return;
    this.refreshTime = 0;
    for (const e of this.staff.employees) {
      const text = this.element.querySelector<HTMLElement>(`[data-staff-status="${e.id}"]`);
      if (text) text.textContent = this.employeeStatus(e);
    }
    const finance = this.element.querySelector('[data-finances]');
    if (finance) this.refreshContent(finance, this.finances());
    const current = this.element.querySelector('[data-current-shift]');
    if (current && this.operations) this.refreshContent(current, this.report(this.operations.shift, 'Live Shift'));
  }

  private refreshContent(node: Element, html: string) {
    const summaries = [...node.querySelectorAll('summary')];
    const focusedSummary = summaries.findIndex(summary => summary === document.activeElement);
    const open = new Map(Array.from(node.querySelectorAll<HTMLDetailsElement>('details[data-report-key]'), d => [d.dataset.reportKey, d.open]));
    node.innerHTML = html;
    node.querySelectorAll<HTMLDetailsElement>('details[data-report-key]').forEach(details => {
      details.open = open.get(details.dataset.reportKey) ?? details.open;
    });
    if (focusedSummary >= 0) node.querySelectorAll('summary')[focusedSummary]?.focus({ preventScroll: true });
  }

  private finances(): string {
    const state = this.economy.business;
    const money = (amount: number) => (amount < 0 ? '-$' : '$') + Math.abs(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const row = (label: string, value: string, icon?: UpgradeIcon, tone = '') =>
      `<div class="finance-row"><span>${icon ? upgradeIcon(icon) : ''}${label}</span><strong class="${tone}">${value}</strong></div>`;
    const report = (day: typeof state.today, label: string, previous = false) => {
      const revenue = EconomySystem.revenueTotal(day);
      const profit = revenue - EconomySystem.costs(day);
      const cashFlow = EconomySystem.cashFlow(day);
      const income = [
        ['PC sessions', day.pc, 'pc_monitor'],
        ['Arcade & recreation', day.arcade, 'tab_games'],
        ['VR sessions', day.vr ?? 0, 'tab_vr_wing'],
        ['Arena tickets', day.arenaTickets ?? 0, 'stat_ticket_revenue'],
        ['Arena sponsors', day.arenaSponsors ?? 0, 'stat_sponsor_income'],
        ['Drink vending', day.vending, 'tab_drinks'],
        ['Food vending', day.foodVending ?? 0, 'tab_snacks'],
        ['Other income', day.otherIncome, 'stat_revenue'],
      ] as const;
      const costs = [
        ['Wages paid', day.wages, 'tab_staff'],
        ['Supplies', day.supplies, 'stat_stock'],
        ['Electricity', day.electricity, 'stat_power_consumption'],
        ['Water refills', day.water ?? 0, 'tab_water'],
        ['Team prizes', day.arenaPrizes ?? 0, 'stat_prize_money'],
      ] as const;
      const body = `<div class="finance-report-content">
        <div class="finance-summary">
          <div>${arcadeIcon('cash')}<small>Sales</small><strong class="text-teal">${money(revenue)}</strong></div>
          <div>${arcadeIcon('upgrades')}<small>Operating profit</small><strong class="${profit < 0 ? 'text-red' : 'text-teal'}">${money(profit)}</strong></div>
        </div>
        <details class="management-details finance-breakdown" data-report-key="costs-${day.day}">
          <summary>${upgradeIcon('tab_history')}Income &amp; costs</summary>
          <div class="finance-columns">
            <div><h5>Income</h5>${income.map(([name, amount, icon]) => row(name, money(amount), icon)).join('')}</div>
            <div><h5>Costs</h5>${costs.map(([name, amount, icon]) => row(name, money(amount), icon)).join('')}</div>
          </div>
          <div class="finance-foot">
            ${row('Purchases', money(day.purchases), 'tab_equipment')}
            ${row('Bills paid', money(day.billPayments), 'tab_history')}
            ${row('Cash flow', money(cashFlow), 'stat_revenue', cashFlow < 0 ? 'text-red' : 'text-teal')}
          </div>
        </details>
      </div>`;
      const dayBadge = `<span class="shift-day-pill">Day ${day.day}</span>`;
      return previous
        ? `<details class="management-details finance-previous" data-report-key="report-${day.day}"><summary>${upgradeIcon('tab_history')}${label}${dayBadge}</summary>${body}</details>`
        : `<section class="finance-report"><header><h4>${upgradeIcon('tab_history')}${label}</h4>${dayBadge}</header>${body}</section>`;
    };
    const progression = this.economy.fixedLevel === undefined ? `${state.xp} / ${this.economy.nextLevelXp} XP` : 'Fixed development level';
    return `<div class="business-hero">
      <div>${arcadeIcon('games')}<span>Your lounge</span><strong>Level ${this.economy.level}</strong><small>${progression}</small>
        ${this.economy.fixedLevel === undefined ? `<progress class="management-xp" aria-label="XP toward next business level" max="${this.economy.nextLevelXp}" value="${state.xp}"></progress>` : ''}</div>
      <div>${arcadeIcon('cash')}<span>Lifetime sales</span><strong class="text-teal">${money(state.lifetimeRevenue)}</strong><small>${this.economy.nextUnlock}</small></div>
    </div>
    <section class="management-power">
      ${upgradeIcon('stat_power_consumption')}
      <div><h4>Power &amp; bills</h4><p>${this.economy.powerKw.toFixed(2)} kW now · ${state.today.kwh.toFixed(2)} kWh today</p><small>$0.25/kWh · Billed at midnight</small></div>
      <div class="management-unpaid"><strong>${money(state.electricityDue)}</strong><small>Unpaid</small></div>
    </section>
    <section class="management-payroll">
      <div><h4>${upgradeIcon('tab_staff')}Payroll</h4>
        ${row('Crew rate while open', money(this.staff.getTotalHourlyWages()) + '/hr')}
        ${row('Wages accrued', money(this.staff.accruedWages))}
        ${row('Wages unpaid', money(this.staff.owed))}
      </div>
      <p class="finance-note">${upgradeIcon('action_information')}<span>Crew earn wages while open and while finishing jobs after closing. Operating profit uses wages paid.</span></p>
    </section>
    ${report(state.today, 'Today')}${state.previous ? report(state.previous, 'Previous day', true) : ''}
    <p class="finance-note">Vending stock costs 30% of sales. Sales totals begin when financial tracking is enabled. Unpaid bills carry forward.</p>`;
  }

  private employeeStatus(e: Employee) {
    const w = this.workforce?.workers.get(e.id);
    const progress = w?.progress === undefined ? '' : ' ' + Math.round(w.progress * 100) + '%';
    return (w?.status ?? 'Arriving') + progress + ' · ' + e.jobs + (e.jobs === 1 ? ' job completed' : ' jobs completed');
  }

  private employeeCard(e: Employee) {
    const next = { ...e, raises: e.raises + 1 };
    const role = this.staff.roles.find(r => r.id === e.role)!;
    const promotionCost = this.staff.promotionCost(e);
    const seconds = (entry: Employee) => (e.role === 'receptionist' ? 2 / (1 + .35 * efficiency(entry)) :
      JOB_SECONDS[ROLE_JOB[e.role]] / efficiency(entry)).toFixed(1);
    const movement = (entry: Employee) => Math.round(movementMultiplier(entry) * 100);
    const canPromote = e.raises < MAX_RAISES;
    const speedPreview = `<p>Movement speed ${movement(e)}%${canPromote ? ' → ' + movement(next) + '%' : ''}</p>
      <p>Work time ${seconds(e)}s${canPromote ? ' → ' + seconds(next) + 's' : ''}${e.role === 'collector' ? ' per stack' : ''}</p>`;
    const options = this.workforce?.priorityOptions(e) ?? [];
    const stars = Array.from({ length: MAX_RAISES + 1 }, (_, i) => `<i class="${i <= e.raises ? 'filled' : ''}"></i>`).join('');
    return `<article class="employee-card">
      <div class="employee-main"><div class="employee-card-top">
        <div class="employee-avatar">${upgradeIcon(STAFF_ART[role.id])}</div>
        <div class="employee-meta">
          <div class="employee-name-row">
            <button class="employee-locate" data-locate="${e.id}" title="Find employee in lounge">${escapeHtml(e.name)} ↗</button>
          </div>
          <span class="employee-role-badge">${role.name} · <b>$${wage(e)}/hr</b></span>
        </div>
      </div>
      <p class="employee-status-line" data-staff-status="${e.id}">${escapeHtml(this.employeeStatus(e))}</p>
      </div><div class="management-rank-track" role="img" aria-label="Skill rank ${e.raises + 1} of ${MAX_RAISES + 1}"><span class="employee-stars">${stars}</span></div>
      <div class="employee-controls"><div class="staff-actions-row">
      ${e.raises < MAX_RAISES ? `<button class="staff-action-btn promote-btn" data-raise="${e.id}" ${promotionCost && !this.economy.canAfford(promotionCost) ? 'disabled' : ''}>Promote${promotionCost ? ` · $${promotionCost}` : ''}</button>` : '<span class="max-rank-pill">MAX RANK</span>'}
      <button class="staff-action-btn fire-btn" data-dismiss="${e.id}">Dismiss</button></div></div><details class="management-details employee-details"><summary>Details</summary><p>${canPromote ? `Pay after promotion $${wage(next)}/hr` : 'Max rank'}</p>${speedPreview}${e.role === 'receptionist' ? '<p>Counter assigned automatically</p>' : e.role === 'collector' ? '<p>Collects the nearest reachable cash pile first.</p>' : `<label class="employee-select-label"><span>Priority</span> <select data-priority="${e.id}">${options.map(([id, name]) => `<option value="${escapeHtml(id)}" ${id === e.priority ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label>`}
      </details></article>`;
  }
  private notice?: HTMLButtonElement;

  public showShiftResult() {
    this.notice?.remove();
    const day = this.operations?.previous?.day;
    if (!day) return;
    const notice = document.createElement('button');
    notice.className = 'shift-notice';
    notice.textContent = '🏆 Day ' + day + ' complete · View results';
    notice.onclick = () => this.open();
    this.element.parentElement?.append(notice);
    this.notice = notice;
    if (this.isOpen) this.render();
  }

  private report(shift: ShiftResult, title: string) {
    const average = shift.waitSamples ? (shift.waitSeconds / shift.waitSamples).toFixed(1) + ' s' : '—';
    const gross = shift.pc + shift.vending + shift.arcade + (shift.vr ?? 0);
    const business = [this.economy.business.today, this.economy.business.previous].find(day => day?.day === shift.day);
    const utility = (business?.gameZoneElectricity ?? business?.electricity ?? 0) + (business?.water ?? 0);
    const net = gross - (business ? business.wages + business.supplies + utility : shift.wages ?? 0);
    const visits = shift.visits;
    const rated = visits ? visits.happy + visits.neutral + visits.angry : 0;
    const causes = Object.entries(visits?.lossReasons ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const advice = (shift.peakPowerPercent ?? 0) > 100 ? 'Increase generator capacity to cover peak demand.'
      : (shift.stockoutSeconds ?? 0) > 10 ? 'Refill vending machines sooner.'
        : causes[0]?.[0] === 'PC wait' ? 'Add a playable station or clear offline equipment.'
          : causes[0]?.[0] === 'Reception wait' ? 'Add counter coverage to reduce check-in waits.' : '';
    const detailRow = (icon: UpgradeIcon, label: string, value: string) =>
      `<div class="shift-detail-row">${upgradeIcon(icon)}<strong>${label}</strong><span>${value}</span></div>`;
    const result = business ? 'Game Zone operating profit' : 'Sales less payroll';
    return `<section class="shift-report">
      <div class="shift-report-head">
        <h4>${title}${title === 'Live Shift' ? '<span class="management-live-dot" aria-hidden="true"></span>' : ''}</h4>
        <span class="shift-day-pill">DAY ${shift.day}</span>
      </div>
      <div class="shift-score-grid">
        <div class="shift-score-tile">${upgradeIcon('stat_audience')}<span>Guests</span><b>${visits ? visits.completed + ' completed' : shift.served + ' served'} · ${shift.lost} lost</b></div>
        <div class="shift-score-tile">${arcadeIcon('cash')}<span>Revenue</span><b class="text-teal">$${gross.toLocaleString()}</b></div>
        <div class="shift-score-tile">${arcadeIcon('upgrades')}<span>${result}</span><b class="${net >= 0 ? 'text-amber' : 'text-red'}">${net >= 0 ? '+' : '-'}$${Math.abs(net).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></div>
        <div class="shift-score-tile">${upgradeIcon('stat_maintenance')}<span>Operations</span><b>${shift.jobs ?? 0} jobs</b></div>
        ${visits ? `<div class="shift-score-tile">${upgradeIcon('stat_satisfaction')}<span>Guest mood</span><b>${rated ? Math.round(visits.satisfaction / rated) + '%' : '—'} satisfaction</b></div>` : ''}
      </div>
      <details class="management-details shift-breakdown" data-report-key="shift-${shift.day}">
        <summary>${upgradeIcon('tab_history')}Shift details</summary>
        <div class="shift-detail-list">
          ${detailRow('stat_audience', 'Guests', `Avg wait ${average}${visits ? ` · ${visits.arrivals} arrivals · ${visits.admitted} admitted · ${visits.turnedAway} turned away · ${visits.returning} returning` : ''}`)}
          ${detailRow('stat_revenue', 'Revenue', `PC $${shift.pc} · Arcade &amp; recreation $${shift.arcade} · VR $${shift.vr ?? 0} · ${business?.foodVending === undefined ? `Vending $${shift.vending}` : `Food $${business.foodVending} · Drinks $${business.vending}`}`)}
          ${detailRow('stat_prize_money', result, `Wages $${(business?.wages ?? shift.wages ?? 0).toFixed(2)}${business ? ` · Supplies $${business.supplies.toFixed(2)} · Utilities $${utility.toFixed(2)}` : ''}`)}
          ${detailRow('stat_maintenance', 'Operations', `${Math.round(shift.downtime ?? 0)}s downtime · ${Math.round(shift.stockoutSeconds ?? 0)}s with empty vending${shift.peakPowerPercent === undefined ? '' : ` · ${Math.round(shift.peakPowerPercent)}% peak power demand`}`)}
          ${visits ? detailRow('stat_satisfaction', 'Guest mood', `${visits.happy} happy · ${visits.neutral} neutral · ${visits.angry} angry`) : ''}
          ${causes.length ? detailRow('action_information', 'Why visits were lost', causes.map(([reason, count]) => `${escapeHtml(reason)} · ${count}`).join(' / ')) : ''}
          ${advice ? `<p>${advice}</p>` : ''}
        </div>
      </details>
    </section>`;
  }
  public onSave?: () => boolean;
  private element: HTMLElement;
  private economy: EconomySystem;
  private staff: StaffSystem;
  private placement: PlacementSystem;
  private isOpen: boolean = false;

  constructor(
    parent: HTMLElement,
    economy: EconomySystem,
    staff: StaffSystem,
    placement: PlacementSystem
  ) {
    this.economy = economy;
    this.staff = staff;
    this.placement = placement;

    this.element = document.createElement('div');
    this.element.className = 'modal-backdrop management-backdrop management-dashboard-backdrop';
    this.element.hidden = true;
    parent.appendChild(this.element);

    this.setupListeners();
  }

  onView?: (crew: boolean) => void;

  public open(crewRoom = false) {
    this.onView?.(crewRoom);
    if (crewRoom) {
      this.activeTab = 'staff';
      this.staffTab = 'roster';
    }
    else {
      this.activeTab = 'overview';
      this.notice?.remove();
    }
    this.isOpen = true;
    this.element.hidden = false;
    this.render();
    this.element.querySelector('.management-body')!.scrollTop = 0;
    SoundManager.getInstance().playClick();
  }

  public openEmployeeRoom() { this.open(true); }

  public close() {
    this.isOpen = false;
    this.element.hidden = true;
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  private getLoungeTier(): { name: string; badge: string; color: string } {
    const stations = this.placement.stations.size;
    const rep = this.economy.reputation;

    if (stations >= 8 && rep >= 90) {
      return { name: 'VIP Cyberplex Arena', badge: 'DIAMOND', color: '#38bdf8' };
    } else if (stations >= 5 && rep >= 80) {
      return { name: 'Esports Championship Centre', badge: 'GOLD', color: '#f59e0b' };
    } else if (stations >= 3 && rep >= 70) {
      return { name: 'Pro Gaming Lounge', badge: 'SILVER', color: '#c084fc' };
    }
    return { name: 'Local Gaming Corner', badge: 'BRONZE', color: '#94a3b8' };
  }

  private render() {
    const scrollTop = this.element.querySelector('.management-body')?.scrollTop ?? 0;
    const tier = this.getLoungeTier();
    let totalStationRev = 0;
    this.placement.stations.forEach((s) => {
      totalStationRev += s.getHourlyRevenue();
    });

    const wages = this.staff.getTotalHourlyWages();
    const netHourly = totalStationRev - wages;
    const valuation = Math.round(this.economy.cash + this.placement.stations.size * 1200 + this.economy.reputation * 30);

    const locked = this.economy.level < EMPLOYEE_ROOM_LEVEL;
    const previousShift = this.operations?.previous;
    const completedShift = previousShift
      ? `<details class="management-details completed-shift"><summary>${upgradeIcon('tab_history')}Completed shift · Day ${previousShift.day}</summary>${this.report(previousShift, 'Completed Shift')}</details>`
      : '';
    this.element.innerHTML = `
      <div class="stats-modal-card management-panel management-dashboard" role="dialog" aria-modal="true" aria-label="Lounge management">
        <header class="modal-header">
          <div class="management-header-art" aria-hidden="true">
            ${upgradeIcon('pc_rig')}${upgradeIcon('pc_monitor')}${upgradeIcon('pc_headphones')}
          </div>
          <div class="modal-title-wrap">
            <span class="hq-emblem">${upgradeIcon('tab_overview')}</span>
            <div>
              
              <h3>Management</h3><span class="hq-subtitle">${tier.name} <b>${tier.badge}</b></span>
            </div>
          </div>
          <button id="close-stats-btn" class="close-btn game-close-btn" aria-label="Close dialog">✕</button>
        </header>

        <nav class="management-rail" aria-label="Management sections">${([
          ['overview', 'Overview', upgradeIcon('tab_overview')], ['finances', 'Finances', arcadeIcon('cash')],
          ['staff', 'Staff', upgradeIcon('tab_staff')], ['settings', 'Settings', upgradeIcon('tab_system')],
        ] as const).map(([id, label, icon]) => `<button type="button" data-management-tab="${id}" aria-pressed="${this.activeTab === id}">${icon}<span>${label}</span></button>`).join('')}
          <div class="management-rail-art" aria-hidden="true">${arcadeIcon('games')}</div>
        </nav>
        <div class="management-body">${locked ? `<section class="finance-report management-section" data-section="staff"><header><h4>Unlock requirements</h4><span>LOCKED</span></header><p>Reach business level <strong>${EMPLOYEE_ROOM_LEVEL}</strong> to recruit and manage crew.</p><p>Current business level <strong>${this.economy.level}</strong></p></section>` : ''}
        <div class="management-section" data-section="staff"><nav class="management-links" aria-label="Staff management">
          <button type="button" data-staff-tab="roster" aria-pressed="${this.staffTab === 'roster'}">${upgradeIcon('tab_staff')}Crew Roster</button>
          <button type="button" data-staff-tab="hiring" aria-pressed="${this.staffTab === 'hiring'}">${upgradeIcon('stat_audience')}Recruit Staff</button>
        </nav></div>
        <div class="management-section" data-section="overview">
        <div data-current-shift>${this.operations ? this.report(this.operations.shift, 'Live Shift') : ''}</div>
        ${completedShift}
        </div><section class="management-section" data-section="finances" aria-label="Business finances">
          <div data-finances>${this.finances()}</div>
          ${completedShift}
          <label class="pricing-control"><span><strong>Session pricing</strong><small>Adjust customer prices</small></span><select id="business-pricing">
            ${[.8, 1, 1.2].map(rate => '<option value="' + rate + '" ' + (rate === this.economy.business.priceMultiplier ? 'selected' : '') + (rate > 1 && this.economy.level < 2 ? ' disabled' : '') + '>' + Math.round(rate * 100) + '%' + (rate > 1 ? ' - Level 2' : '') + '</option>').join('')}
          </select></label>
        </section>
        <div class="management-section" data-section="overview"><div class="dashboard-grid">
          <div class="dash-card dash-accent-teal">
            ${upgradeIcon('pc_monitor')}<span class="dash-label">Potential PC margin</span>
            <span class="dash-val ${netHourly >= 0 ? 'text-teal' : 'text-red'}">
              ${netHourly >= 0 ? '+' : '−'}$${Math.abs(netHourly).toLocaleString()}/hr
            </span>
          </div>

          <div class="dash-card dash-accent-amber">
            ${upgradeIcon('tab_cup')}<span class="dash-label">Arena Valuation</span>
            <span class="dash-val text-amber">$${valuation.toLocaleString()}</span>
          </div>

          <div class="dash-card dash-accent-purple">
            ${upgradeIcon('pc_rig')}<span class="dash-label">Active Rigs</span>
            <span class="dash-val">${this.placement.stations.size} Units</span>
          </div>

          <div class="dash-card dash-accent-slate">
            ${upgradeIcon('tab_staff')}<span class="dash-label">Staff Payroll</span>
            <span class="dash-val text-red">−$${wages.toLocaleString()}/hr</span>
          </div>
        </div>

        </div><div class="management-section" data-section="staff"><section data-staff-panel="roster" ${this.staffTab !== 'roster' ? 'hidden' : ''}>
        <h4 class="section-title">Active Shift Crew</h4>
        <div class="employee-roster">
          <div class="player-crew-banner">
            <span class="employee-avatar">${arcadeIcon('games')}</span>
            <div><strong>Isha · Player Receptionist</strong><small>Lead Operator · Owner</small></div>
            <span class="player-crew-tag">YOU</span>
          </div>
          ${this.staff.employees.map(e => this.employeeCard(e)).join('')}
          ${this.staff.owed ? `<p class="owed-payroll-alert">⚠️ Outstanding payroll: $${this.staff.owed}</p>` : ''}
        </div></section>
        <section data-staff-panel="hiring" ${this.staffTab !== 'hiring' ? 'hidden' : ''}>
        <h4 class="section-title">Recruit Crew</h4>
        <div class="staff-list">
          ${this.staff.roles
        .map((role) => {
          const player = Number(role.id === 'receptionist');
          const locked = role.unlockLevel !== undefined && this.economy.level < role.unlockLevel;
          const canHire = !locked && this.economy.canAfford(role.hiringCost) && role.hiredCount < role.maxCount;

          return `
              <div class="staff-card">
                <div class="staff-header-row">
                  <span class="staff-icon-badge">${upgradeIcon(STAFF_ART[role.id])}</span>
                  <div class="staff-info-col">
                    <div class="staff-name-row">
                      <span class="staff-name">${role.name}</span>
                      <span class="staff-count-pill">${role.hiredCount - player}/${role.maxCount - player}</span>
                    </div>
                    <span class="staff-desc">${role.perkDescription}</span>
                  </div>
                  <span class="staff-wage">$${role.wagePerHour}/hr</span>
                </div>
                <div class="staff-actions-row">
                  <button class="staff-action-btn hire-btn" data-role="${role.id}" ${!canHire ? 'disabled' : ''}>
                    ${locked ? `Unlocks at level ${role.unlockLevel}` : `Hire ${role.name} · $${role.hiringCost}`}
                  </button>

                </div>
              </div>
            `;
        })
        .join('')}
        </div></section>

        </div><div class="management-section" data-section="settings"><p class="icon-credits">Icons by Delapouite and Lorc, <a href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a>, licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>. Colors and backgrounds modified.</p><p id="save-toast" class="save-toast" role="status" hidden></p>
        <div class="manage-actions-row">
          <div class="management-settings-art" aria-hidden="true">${arcadeIcon('games')}</div>
          <button id="save-game-btn" class="modal-action-btn primary-action-btn">
            ${upgradeIcon('action_confirm')} Save Progress
          </button>
          <button id="reset-game-btn" class="modal-action-btn danger-btn">
            ${upgradeIcon('action_cancel')} Reset Lounge
          </button>
        </div>
        </div>
      </div></div>
    `;

    this.element.querySelector('[data-section="settings"]')!.prepend(mobileSettings('segmented'));
    this.element.querySelectorAll<HTMLElement>('[data-section]').forEach(section => {
      if (locked && section.dataset.section === 'staff' && !section.classList.contains('finance-report')) section.remove();
      else section.hidden = section.dataset.section !== this.activeTab;
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-management-tab]').forEach(button => {
      button.onclick = () => {
        this.activeTab = button.dataset.managementTab as typeof this.activeTab;
        this.element.querySelectorAll<HTMLElement>('[data-section]').forEach(section => {
          section.hidden = section.dataset.section !== this.activeTab;
        });
        this.element.querySelectorAll<HTMLButtonElement>('[data-management-tab]').forEach(tab => {
          tab.setAttribute('aria-pressed', String(tab.dataset.managementTab === this.activeTab));
        });
        this.element.querySelector('.management-body')!.scrollTop = 0;
      };
    });
    this.element.querySelector('.management-body')!.scrollTop = scrollTop;
    this.element.querySelector('#close-stats-btn')?.addEventListener('click', () => this.close());

    this.element.querySelectorAll<HTMLButtonElement>('[data-staff-tab]').forEach(button => {
      button.onclick = () => {
        this.staffTab = button.dataset.staffTab === 'hiring' ? 'hiring' : 'roster';
        this.element.querySelectorAll<HTMLElement>('[data-staff-panel]').forEach(panel => {
          panel.hidden = panel.dataset.staffPanel !== this.staffTab;
        });
        this.element.querySelectorAll<HTMLButtonElement>('[data-staff-tab]').forEach(tab => {
          tab.setAttribute('aria-pressed', String(tab.dataset.staffTab === this.staffTab));
        });
      };
    });

    this.element.querySelector('#business-pricing')?.addEventListener('change', (event) => {
      const previous = this.economy.business.priceMultiplier;
      if (this.economy.setPricing(Number((event.target as HTMLSelectElement).value)) && !this.onSave?.()) {
        this.economy.setPricing(previous);
      }
      this.render();
    });

    // Staff Hire & Dismiss event listeners
    this.element.querySelectorAll('.hire-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const target = e.currentTarget as HTMLElement;
        const roleId = target.dataset.role;
        if (roleId && this.staff.hire(roleId)) {
          SoundManager.getInstance().playCash();
          this.render();
          if (roleId === 'receptionist') {
            const employee = this.staff.employees[this.staff.employees.length - 1];
            const select = this.element.querySelector<HTMLSelectElement>(`[data-priority="${employee.id}"]`);
            select?.scrollIntoView({ block: 'center' });
            select?.focus({ preventScroll: true });
          }
        }
      });
    });

    for (const e of this.staff.employees) {
      const button = (attr: string) => this.element.querySelector<HTMLButtonElement>(`[data-${attr}="${e.id}"]`);
      button('locate')?.addEventListener('click', () => { this.close(); this.onLocate?.(e.id); });
      button('raise')?.addEventListener('click', () => { if (this.staff.raise(e.id, this.onSave)) this.render(); });
      button('dismiss')?.addEventListener('click', () => { if (this.staff.fire(e.role, e.id)) this.render(); });
      const priority = this.element.querySelector<HTMLSelectElement>(`[data-priority="${e.id}"]`);
      priority?.addEventListener('change', () => {
        this.workforce?.setPriority(e, priority.value);
        if (e.role === 'receptionist') this.render();
      });
    }

    // Save Game Progress
    this.element.querySelector('#save-game-btn')?.addEventListener('click', () => {
      const toast = this.element.querySelector<HTMLElement>('#save-toast');
      if (this.onSave?.()) {
        SoundManager.getInstance().playUpgrade();
        if (toast) {
          toast.textContent = '✅ Lounge, parts, diamonds and Game Lab progress saved!';
          toast.className = 'save-toast success';
          toast.hidden = false;
        }
      } else if (toast) {
        toast.textContent = '⚠️ Could not save. Finish placing or moving your item and try again.';
        toast.className = 'save-toast error';
        toast.hidden = false;
      }
    });

    // Reset Game Progress
    this.element.querySelector('#reset-game-btn')?.addEventListener('click', () => {
      if (confirm('Are you sure you want to reset your gaming lounge? All progress will be wiped.')) {
        SaveManager.getInstance().clear();
        window.location.reload();
      }
    });
  }

  private setupListeners() {
    let startY = 0;
    this.element.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch' && (event.target as HTMLElement).closest('.modal-title-wrap')) {
        startY = event.clientY;
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
      } else startY = 0;
    });
    this.element.addEventListener("pointerup", e => { if (startY && e.clientY - startY > 60) this.close(); startY = 0; });
    dismissOnBackdrop(this.element, () => this.close(), event => event.target === this.element);
  }
}
