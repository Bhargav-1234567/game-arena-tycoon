import type { DiamondPayment } from '../data/DiamondEconomy.ts';
import type { WorkshopState } from './WorkshopSystem.ts';
import { BASE_WAGES, COLLECTOR_PROMOTION_COSTS, COLLECTOR_UNLOCK_LEVEL, MAX_HIRED_RECEPTIONISTS, MAX_RAISES, efficiency, wage } from '../data/employees.ts';
import type { Employee, StaffRole, SavedWorkforce } from '../data/employees.ts';
import { SECONDS_PER_GAME_HOUR } from '../data/simulation.ts';
import { EconomySystem } from './EconomySystem.ts';

export interface EmployeeRole {
  id: StaffRole;
  name: string;
  title: string;
  wagePerHour: number;
  hiredCount: number;
  maxCount: number;
  hiringCost: number;
  unlockLevel?: number;
  perkDescription: string;
  icon: string;
}

export class StaffSystem {
  private economy: EconomySystem;
  public roles: EmployeeRole[] = [
    {
      id: 'receptionist',
      name: 'Receptionist',
      title: 'Reception Staff',
      wagePerHour: BASE_WAGES.receptionist,
      hiredCount: 1, // Start with 1 receptionist
      maxCount: MAX_HIRED_RECEPTIONISTS + 1,
      hiringCost: 150,
      perkDescription: 'Assign a counter to check in guests and send them to available PCs.',
      icon: '🎫'
    },
    {
      id: 'technician',
      name: 'Technician',
      title: 'Hardware Tech',
      wagePerHour: BASE_WAGES.technician,
      hiredCount: 0,
      maxCount: 2,
      hiringCost: 350,
      perkDescription: 'Repairs worn PCs and arcade machines. +25% station satisfaction per technician.',
      icon: '🔧'
    },
    {
      id: 'janitor',
      name: 'Cleaner',
      title: 'Hygiene & Cleanliness',
      wagePerHour: BASE_WAGES.janitor,
      hiredCount: 0,
      maxCount: 2,
      hiringCost: 100,
      perkDescription: 'Collects litter and mops spills to restore guest patience.',
      icon: '🧹'
    },
    {
      id: 'attendant', name: 'Vending Attendant', title: 'Stockroom',
      wagePerHour: BASE_WAGES.attendant, hiredCount: 0, maxCount: 2, hiringCost: 180,
      perkDescription: 'Collects crates and refills low-stock vending machines.', icon: '📦'
    },
    {
      id: 'collector', name: 'Cash Collector', title: 'Cash Collection',
      wagePerHour: BASE_WAGES.collector, hiredCount: 0, maxCount: 1, hiringCost: 500,
      unlockLevel: COLLECTOR_UNLOCK_LEVEL,
      perkDescription: 'Collects cash piles across the Game Zone, including VIP tips and tournament payouts.', icon: '💵'
    }
  ];

  public employees: Employee[] = [];
  public payrollSeconds = 0;
  public owed = 0;
  public accruedWages = 0;
  public onWages?: (paid: number) => void;
  public onChange?: () => void;

  private addEmployee(role: StaffRole) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const names = seed % 5 < 3 ? ['Dev', 'Nikhil', 'Om', 'Ravi', 'Jay', 'Arun', 'Neel', 'Manav'] :
      ['Tara', 'Diya', 'Pia', 'Kavya', 'Ria', 'Mira', 'Nina', 'Avni'];
    const candidates = names.map((_, i) => names[(seed % names.length + i) % names.length]);
    // A full crew can exhaust either eight-name pool.
    const name = candidates.find(n => !this.employees.some(e => e.name === n)) ??
      candidates.map(n => n + ' II').find(n => !this.employees.some(e => e.name === n))!;
    this.employees.push({ id: crypto.randomUUID(), name, role, seed, raises: 0, jobs: 0,
      priority: role === 'receptionist' ? 'unassigned' : 'auto', x: 0, z: 8.85 });
  }

  public restore(counts: { id: string; hiredCount: number }[], saved?: SavedWorkforce) {
    this.employees = saved?.employees ?? [];
    this.payrollSeconds = saved?.payrollSeconds ?? 0;
    this.owed = saved?.owed ?? 0;
    for (const role of this.roles) {
      role.hiredCount = counts.find(c => c.id === role.id)?.hiredCount ?? Number(role.id === 'receptionist');
      if (!saved) for (let i = Number(role.id === 'receptionist'); i < role.hiredCount; i++) this.addEmployee(role.id);
    }
    this.accruedWages = saved?.accruedWages ?? this.payrollSeconds*this.getTotalHourlyWages()/SECONDS_PER_GAME_HOUR;
  }

  public promotionCost(employee: Employee): number {
    return employee.role === 'collector' ? COLLECTOR_PROMOTION_COSTS[employee.raises] ?? 0 : 0;
  }

  public raise(id: string, persist: (draft?: WorkshopState) => boolean = () => true, payment?: DiamondPayment) {
    const e = this.employees.find(e => e.id === id);
    if (!e || e.raises >= MAX_RAISES) return false;
    const cost = this.promotionCost(e);
    e.raises++;
    if (cost && !(payment ? payment(cost, persist) : this.economy.purchaseAndSave(cost, persist))) {
      e.raises--;
      return false;
    }
    this.onChange?.();
    return true;
  }


  constructor(economy: EconomySystem) {
    this.economy = economy;
  }

  public getTechnicianMultiplier(): number {
    return 1 + .25 * (this.roles.find((role) => role.id === 'technician')?.hiredCount ?? 0);
  }

  public getCashierMultiplier(): number {
    return 1 + .35 * this.employees.filter(e => e.role === 'receptionist').reduce((sum,e) => sum + efficiency(e), 0);
  }

  public getTotalHourlyWages(): number {
    return this.employees.reduce((sum, e) => sum + wage(e), 0);
  }

  public hire(roleId: string): boolean {
    const role = this.roles.find((r) => r.id === roleId);
    if (!role || role.hiredCount >= role.maxCount || this.economy.level < (role.unlockLevel ?? 1)) return false;

    if (this.economy.spend(role.hiringCost)) {
      role.hiredCount++;
      this.addEmployee(role.id);
      this.onChange?.();
      return true;
    }
    return false;
  }

  public fire(roleId: string, employeeId?: string): boolean {
    const role = this.roles.find((r) => r.id === roleId);
    if (!role || role.hiredCount <= 0) return false;
    // Keep at least 1 receptionist
    if (role.id === 'receptionist' && role.hiredCount <= 1) return false;

    const index = this.employees.findIndex(e => e.role === roleId && (!employeeId || e.id === employeeId));
    if (index < 0) return false;
    this.employees.splice(index, 1);
    role.hiredCount--;
    this.onChange?.();
    return true;
  }

  public update(deltaTime: number, loungeOpen = true): void {
    if (!Number.isFinite(deltaTime) || deltaTime <= 0) return;
    const hourly = loungeOpen ? this.getTotalHourlyWages() : this.employees.reduce((sum, employee) =>
      sum + (employee.job && employee.job.kind !== 'assist' ? wage(employee) : 0), 0);
    if (!hourly) {
      this.payrollSeconds = 0;
      this.settlePayroll();
      return;
    }

    const seconds = this.payrollSeconds + deltaTime;
    const hours = Math.floor((seconds + 1e-9) / SECONDS_PER_GAME_HOUR);
    this.payrollSeconds = Math.max(0, seconds - hours * SECONDS_PER_GAME_HOUR);
    if (!hours) {
      this.accruedWages += deltaTime * hourly / SECONDS_PER_GAME_HOUR;
      return;
    }

    // Settle the completed portion before accruing the latest partial hour.
    this.accruedWages += (deltaTime - this.payrollSeconds) * hourly / SECONDS_PER_GAME_HOUR;
    this.settlePayroll();
    this.accruedWages += this.payrollSeconds * hourly / SECONDS_PER_GAME_HOUR;
  }

  private settlePayroll(): void {
    const due = Math.floor(this.accruedWages + 1e-8);
    this.owed += due;
    this.accruedWages = Math.max(0, this.accruedWages - due);
    const paid = this.owed;
    if (paid > 0 && this.economy.charge(paid, 'wages')) {
      this.owed -= paid;
      this.onWages?.(paid);
    }
  }
}
