import { EMPLOYEE_ROOM_LEVEL } from '../../data/world-layout.ts';
import type { Workforce } from '../../systems/Workforce.ts';
import { JOB_SECONDS, MAX_RAISES, ROLE_JOB, efficiency, wage } from '../../data/employees.ts';
import type { Employee } from '../../data/employees.ts';
import { escapeHtml } from '../html.ts';
import type { LoungeOperations, ShiftResult } from '../../systems/LoungeOperations.ts';
import { EconomySystem } from '../../systems/EconomySystem.ts';
import { StaffSystem } from '../../systems/StaffSystem.ts';
import { PlacementSystem } from '../../systems/PlacementSystem.ts';
import { SaveManager } from '../../services/SaveManager.ts';
import { SoundManager } from '../../services/SoundManager.ts';

export class StatsModal {
  public operations?: LoungeOperations;
  public workforce?: Workforce;
  public onLocate?: (id: string) => void;
  private refreshTime = 0;
  private crewRoom = false;
  private activeTab: 'overview' | 'finances' | 'staff' | 'settings' = 'overview';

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

  private managementIcon(kind: string) {
    const paths: Record<string, string> = {
      gamepad: '<rect x="3" y="7" width="26" height="18" rx="7" fill="#8096af"/><path d="M8 16h8m-4-4v8" stroke="#26394c" stroke-width="2.5"/><circle cx="23" cy="13" r="2" fill="#83e59a"/><circle cx="25" cy="19" r="2" fill="#ffd166"/>',
      cash: '<rect x="3" y="7" width="26" height="18" rx="3" fill="#83e59a"/><rect x="7" y="10" width="18" height="12" rx="2" fill="#278947"/><circle cx="16" cy="16" r="4" fill="#b9f3c5"/>',
      wrench: '<path d="M21 3a8 8 0 0 0-9 11L3 23a4 4 0 0 0 6 6l9-9a8 8 0 0 0 11-9l-6 5-5-5z" fill="#9db4c9"/>',
      group: '<circle cx="16" cy="9" r="5" fill="#e4b64e"/><circle cx="6" cy="13" r="4" fill="#8096af"/><circle cx="26" cy="13" r="4" fill="#8096af"/><path d="M1 27v-5q5-8 10 0v5M21 27v-5q5-8 10 0v5" fill="#8096af"/><path d="M8 29v-8q8-10 16 0v8" fill="#538cb8"/>'
    };
    return `<svg viewBox="0 0 32 32" aria-hidden="true">${paths[kind] ?? paths.gamepad}</svg>`;
  }

  private refreshContent(node: Element, html: string) {
    const open = Array.from(node.querySelectorAll("details"), d => d.open);
    node.innerHTML = html;
    node.querySelectorAll("details").forEach((d, i) => { d.open = open[i] ?? false; });
  }

  private finances(): string {
    const state = this.economy.business;
    const money = (amount: number) => (amount < 0 ? '-$' : '$') + Math.abs(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const row = (label: string, value: string) => '<div class="finance-row"><span>' + label + '</span><strong>' + value + '</strong></div>';
    const report = (day: typeof state.today, label: string) => {
      const revenue = EconomySystem.revenueTotal(day);
      const profit = revenue - EconomySystem.costs(day);
      const cashFlow = EconomySystem.cashFlow(day);
      return '<section class="finance-report"><header><h4>' + label + '</h4><span>DAY ' + day.day + '</span></header>' +
        '<div class="finance-summary"><div><small>SALES</small><strong>' + money(revenue) + '</strong></div><div><small>OPERATING PROFIT</small><strong class="' + (profit < 0 ? 'negative' : '') + '">' + money(profit) + '</strong></div></div>' +
        '<details class="management-details"><summary>Income &amp; costs</summary><div class="finance-columns"><div><h5>Income</h5>' + row('PC sessions', money(day.pc)) + row('Arcade', money(day.arcade)) + row('VR sessions', money(day.vr ?? 0)) + row('Arena tickets', money(day.arenaTickets ?? 0)) + row('Arena sponsors', money(day.arenaSponsors ?? 0)) + row('Drink vending', money(day.vending)) + row('Food vending', money(day.foodVending ?? 0)) + row('Other income', money(day.otherIncome)) + '</div>' +
        '<div><h5>Costs</h5>' + row('Wages paid', money(day.wages)) + row('Supplies', money(day.supplies)) + row('Electricity', money(day.electricity)) + row('Water refills', money(day.water ?? 0)) + row('Team prizes', money(day.arenaPrizes ?? 0)) + '</div></div>' +
        '<div class="finance-foot">' + row('Purchases', money(day.purchases)) + row('Bills paid', money(day.billPayments)) + row('Cash flow', money(cashFlow)) + '</div></details></section>';
    };
    const progression = this.economy.fixedLevel === undefined ? `${state.xp} / ${this.economy.nextLevelXp} XP` : 'Fixed development level';
    return '<div class="business-hero"><div><span>YOUR LOUNGE</span><strong>Level ' + this.economy.level + '</strong><small>' + progression + '</small></div>' +
      '<div><span>LIFETIME SALES</span><strong>' + money(state.lifetimeRevenue) + '</strong><small>' + this.economy.nextUnlock + '</small></div></div>' +
      '<div class="utility-card"><img src="/assets/icons/game-icons/sun.svg" alt=""><div><strong>Power &amp; bills</strong><span>' + this.economy.powerKw.toFixed(2) + ' kW now &middot; ' + state.today.kwh.toFixed(2) + ' kWh today</span><small>$0.25/kWh &middot; billed at midnight</small></div><b>' + money(state.electricityDue) + '<small>unpaid</small></b></div>' +
      '<section class="finance-report"><header><h4>Payroll</h4></header>' +
      row('Crew rate while open', money(this.staff.getTotalHourlyWages()) + '/hr') +
      row('Wages accrued', money(this.staff.accruedWages)) + row('Wages unpaid', money(this.staff.owed)) +
      '<p class="finance-note">Crew earn wages while open and while finishing jobs after closing. Operating profit uses wages paid.</p></section>' +
      report(state.today, 'Today') + (state.previous ? report(state.previous, 'Previous day') : '') +
      '<p class="finance-note">Vending stock costs 30% of sales. Sales totals begin when financial tracking is enabled. Unpaid bills carry forward.</p>';
  }

  private employeeStatus(e: Employee) {
    const w = this.workforce?.workers.get(e.id);
    const progress = w?.progress === undefined ? '' : ' ' + Math.round(w.progress * 100) + '%';
    return (w?.status ?? 'Arriving') + progress + ' · ' + e.jobs + (e.jobs === 1 ? ' job completed' : ' jobs completed');
  }

  private employeeCard(e: Employee) {
    const next = { ...e, raises: e.raises + 1 };
    const role = this.staff.roles.find(r => r.id === e.role)!;
    const seconds = (entry: Employee) => (e.role === 'receptionist' ? 2 / (1 + .35 * efficiency(entry)) :
      JOB_SECONDS[ROLE_JOB[e.role]] / efficiency(entry)).toFixed(1);
    const options = this.workforce?.priorityOptions(e) ?? [];
    const stars = Array.from({ length: MAX_RAISES + 1 }, (_, i) => `<i class="${i <= e.raises ? 'filled' : ''}"></i>`).join('');
    return `<article class="employee-card">
      <div class="employee-main"><div class="employee-card-top">
        <div class="employee-avatar">${role.icon}</div>
        <div class="employee-meta">
          <div class="employee-name-row">
            <button class="employee-locate" data-locate="${e.id}" title="Find employee in lounge">${escapeHtml(e.name)} ↗</button>
            <span class="employee-stars" title="Skill Rank">${stars}</span>
          </div>
          <span class="employee-role-badge">${role.name} · <b>$${wage(e)}/hr</b></span>
        </div>
      </div>
      <p class="employee-status-line" data-staff-status="${e.id}">${escapeHtml(this.employeeStatus(e))}</p>
      </div><div class="employee-controls"><div class="staff-actions-row">
      ${e.raises < MAX_RAISES ? `<button class="staff-action-btn promote-btn" data-raise="${e.id}">Promote</button>` : '<span class="max-rank-pill">MAX RANK</span>'}
      <button class="staff-action-btn fire-btn" data-dismiss="${e.id}">Dismiss</button></div></div><details class="management-details employee-details"><summary>Details</summary><p>Next promotion: ${e.raises < MAX_RAISES ? `$${wage(next)}/hr · ${seconds(e)}→${seconds(next)}s` : 'Max rank'}</p><label class="employee-select-label"><span>${e.role === 'receptionist' ? 'Assigned counter' : 'Priority'}</span> <select data-priority="${e.id}">${options.map(([id, name]) => `<option value="${escapeHtml(id)}" ${id === e.priority ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select></label>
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
    return `<section class="shift-report">
      <div class="shift-report-head">
        <h4>${title}</h4>
        <span class="shift-day-pill">DAY ${shift.day}</span>
      </div>
      <div class="shift-score-grid">
        <div class="shift-score-tile"><img src="/assets/icons/game-icons/group.svg" alt=""><span>Guests</span><b>${visits ? visits.completed + ' completed' : shift.served + ' served'} · ${shift.lost} lost</b></div>
        <div class="shift-score-tile"><img src="/assets/icons/game-icons/cash.svg" alt=""><span>Revenue</span><b class="text-teal">$${gross}</b></div>
        <div class="shift-score-tile"><img src="/assets/icons/game-icons/chart.svg" alt=""><span>${business ? 'Game Zone operating profit' : 'Sales less payroll'}</span><b class="${net >= 0 ? 'text-amber' : 'text-red'}">${net >= 0 ? '+' : '-'}$${Math.abs(net).toFixed(2)}</b></div>
        <div class="shift-score-tile"><img src="/assets/icons/game-icons/wrench.svg" alt=""><span>Operations</span><b>${shift.jobs ?? 0} jobs</b></div>
        ${visits ? `<div class="shift-score-tile"><span class="mood-icon" aria-hidden="true">☺</span><span>Guest mood</span><b>${rated ? Math.round(visits.satisfaction / rated) + '%' : '—'} satisfaction</b></div>` : ''}
      </div>
      <details class="management-details shift-breakdown"><summary>Shift details</summary><div><strong>Guests</strong><small>Avg wait ${average}${visits ? ' · ' + visits.arrivals + ' arrivals · ' + visits.admitted + ' admitted · ' + visits.turnedAway + ' turned away · ' + visits.returning + ' returning' : ''}</small></div><div><strong>Revenue</strong><small>PC $${shift.pc} · Arcade $${shift.arcade} · VR $${shift.vr ?? 0} · ${business?.foodVending === undefined ? 'Vending $' + shift.vending : 'Food $' + business.foodVending + ' · Drinks $' + business.vending}</small></div><div><strong>${business ? 'Game Zone operating profit' : 'Sales less payroll'}</strong><small>Wages $${(business?.wages ?? shift.wages ?? 0).toFixed(2)}${business ? ' · Supplies $' + business.supplies.toFixed(2) + ' · Utilities $' + utility.toFixed(2) : ''}</small></div><div><strong>Operations</strong><small>${Math.round(shift.downtime ?? 0)}s downtime · ${Math.round(shift.stockoutSeconds ?? 0)}s with empty vending${shift.peakPowerPercent === undefined ? '' : ' · ' + Math.round(shift.peakPowerPercent) + '% peak power demand'}</small></div>${visits ? `<div><strong>Guest mood</strong><small>${visits.happy} happy · ${visits.neutral} neutral · ${visits.angry} angry</small></div>` : ''}${causes.length ? `<div class="shift-score-tile"><span>Why visits were lost</span>${causes.map(([reason, count]) => `<small>${escapeHtml(reason)} · ${count}</small>`).join('')}</div>` : ''}${advice ? `<p>${advice}</p>` : ''}</details>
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
    this.element.className = 'modal-backdrop management-backdrop';
    this.element.style.display = 'none';
    parent.appendChild(this.element);

    this.setupListeners();
  }

  public open(crewRoom = false) {
    this.crewRoom = crewRoom;
    if (crewRoom) this.activeTab = 'staff';
    else {
      if (this.activeTab === 'staff') this.activeTab = 'overview';
      this.notice?.remove();
    }
    this.isOpen = true;
    this.element.style.display = 'flex';
    this.render();
    this.element.querySelector('.management-body')!.scrollTop = 0;
    SoundManager.getInstance().playClick();
  }

  public openEmployeeRoom() { this.open(true); }

  public close() {
    this.isOpen = false;
    this.element.style.display = 'none';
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

    const locked = this.crewRoom && this.economy.level < EMPLOYEE_ROOM_LEVEL;
    this.element.innerHTML = `
      <div class="stats-modal-card management-panel" role="dialog" aria-modal="true" aria-label="${this.crewRoom ? 'Employee Room' : 'Lounge management'}">
        <div class="management-handle" aria-hidden="true"></div><div class="modal-header">
          <div class="modal-title-wrap">
            <span class="hq-emblem">${this.managementIcon(this.crewRoom ? 'group' : 'gamepad')}</span>
            <div>
              
              <h3>${this.crewRoom ? 'Employee Room' : 'Management'}</h3><span class="hq-subtitle">${this.crewRoom ? (locked ? 'Locked' : 'Crew roster & recruitment') : tier.name + ' <b>' + tier.badge + '</b>'}</span>
            </div>
          </div>
          <button id="close-stats-btn" class="close-btn game-close-btn" aria-label="Close dialog">✕</button>
        </div>

        <nav class="management-tabs" aria-label="Management sections" ${this.crewRoom ? 'hidden' : ''}>${([["overview", "Overview", "gamepad"], ["finances", "Finances", "cash"], ["settings", "Settings", "wrench"]] as const).map(([id, label, icon]) => `<button type="button" data-management-tab="${id}" aria-pressed="${this.activeTab === id}">${this.managementIcon(icon)}<span>${label}</span></button>`).join("")}</nav>
        <div class="management-body">${locked ? `<section class="finance-report"><header><h4>Unlock requirements</h4><span>LOCKED</span></header><p>Reach business level <strong>${EMPLOYEE_ROOM_LEVEL}</strong> to recruit and manage crew.</p><p>Current business level <strong>${this.economy.level}</strong></p></section>` : ''}
        <div class="management-section" data-section="staff"><nav class="management-links" aria-label="Staff management">
          <button type="button" class="staff-action-btn jump-pill" data-jump="roster">Crew Roster</button>
          <button type="button" class="staff-action-btn jump-pill" data-jump="hiring">Recruit Staff</button>
        </nav></div>
        <div class="management-section" data-section="overview">
        <div data-current-shift>${this.operations ? this.report(this.operations.shift, 'Live Shift') : ''}</div>
        ${this.operations?.previous ? `<details class="management-details completed-shift"><summary>Completed shift · Day ${this.operations.previous.day}</summary>${this.report(this.operations.previous, 'Completed Shift')}</details>` : ''}
        </div><section class="management-section" data-section="finances" aria-label="Business finances">
          <div data-finances>${this.finances()}</div>
          <label class="pricing-control"><span><strong>Session pricing</strong><small>Adjust customer prices</small></span><select id="business-pricing">
            ${[.8, 1, 1.2].map(rate => '<option value="' + rate + '" ' + (rate === this.economy.business.priceMultiplier ? 'selected' : '') + (rate > 1 && this.economy.level < 2 ? ' disabled' : '') + '>' + Math.round(rate * 100) + '%' + (rate > 1 ? ' - Level 2' : '') + '</option>').join('')}
          </select></label>
        </section>
        <div class="management-section" data-section="overview"><div class="dashboard-grid">
          <div class="dash-card dash-accent-teal">
            <span class="dash-label">⚡ Potential PC margin</span>
            <span class="dash-val ${netHourly >= 0 ? 'text-teal' : 'text-red'}">
              ${netHourly >= 0 ? '+' : ''}$${netHourly}/hr
            </span>
          </div>

          <div class="dash-card dash-accent-amber">
            <span class="dash-label">🏆 Arena Valuation</span>
            <span class="dash-val text-amber">$${valuation.toLocaleString()}</span>
          </div>

          <div class="dash-card dash-accent-purple">
            <span class="dash-label">🖥️ Active Rigs</span>
            <span class="dash-val">${this.placement.stations.size} Units</span>
          </div>

          <div class="dash-card dash-accent-slate">
            <span class="dash-label">💳 Staff Payroll</span>
            <span class="dash-val text-muted">-$${wages}/hr</span>
          </div>
        </div>

        </div><div class="management-section" data-section="staff"><h4 id="roster" class="section-title">Active Shift Crew</h4>
        <div class="employee-roster">
          <div class="player-crew-banner">
            <span class="employee-avatar">🎮</span>
            <div><strong>Isha · Player Receptionist</strong><small>Lead Operator · Owner</small></div>
            <span class="player-crew-tag">YOU</span>
          </div>
          ${this.staff.employees.map(e => this.employeeCard(e)).join('')}
          ${this.staff.owed ? `<p class="owed-payroll-alert">⚠️ Outstanding payroll: $${this.staff.owed}</p>` : ''}
        </div>
        <h4 id="hiring" class="section-title">Recruit Crew</h4>
        <div class="staff-list">
          ${this.staff.roles
        .map((role) => {
          const player = Number(role.id === 'receptionist');
          const canHire = this.economy.canAfford(role.hiringCost) && role.hiredCount < role.maxCount;


          return `
              <div class="staff-card">
                <div class="staff-header-row">
                  <span class="staff-icon-badge">${role.icon}</span>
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
                    Hire ${role.name} · $${role.hiringCost}
                  </button>

                </div>
              </div>
            `;
        })
        .join('')}
        </div>

        </div><div class="management-section" data-section="settings"><p class="icon-credits">Icons by Delapouite and Lorc, <a href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a>, licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>. Colors and backgrounds modified.</p><p id="save-toast" class="save-toast" role="status" hidden></p>
        <div class="manage-actions-row management-actions-spaced">
          <button id="save-game-btn" class="modal-action-btn primary-action-btn">
            💾 Save Progress
          </button>
          <button id="reset-game-btn" class="modal-action-btn danger-btn">
            ⚠️ Reset Lounge
          </button>
        </div>
        </div>
      </div></div>
    `;

    this.element.querySelectorAll<HTMLElement>('[data-section]').forEach(section => {
      if ((section.dataset.section === 'staff') !== this.crewRoom || locked) section.remove();
      else section.hidden = section.dataset.section !== this.activeTab;
    });
    if (this.crewRoom) this.element.querySelector('.management-tabs')?.remove();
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

    this.element.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach(button => {
      button.onclick = () => this.element.querySelector('#' + button.dataset.jump)?.scrollIntoView({ block: 'start' });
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
      button('raise')?.addEventListener('click', () => { if (this.staff.raise(e.id)) this.render(); });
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
    this.element.addEventListener("pointerdown", e => { if ((e.target as HTMLElement).closest(".management-handle")) { startY = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); } else startY = 0; });
    this.element.addEventListener("pointerup", e => { if (startY && e.clientY - startY > 60) this.close(); startY = 0; });
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });
  }
}
