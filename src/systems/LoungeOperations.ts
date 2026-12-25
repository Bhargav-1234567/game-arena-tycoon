import { Vector3 } from 'three';
import { ActionCircles } from './ActionCircles.ts';
import type { Scene } from 'three';
import { JOB_SECONDS } from '../data/employees.ts';
import type { WorkerPose } from '../entities/EmployeeAvatar.ts';
import type { Workforce } from './Workforce.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import type { PlacementSystem } from './PlacementSystem.ts';

export interface ShiftResult {
  wages?: number;
  jobs?: number;
  downtime?: number;
  day: number;
  served: number;
  lost: number;
  waitSeconds: number;
  waitSamples: number;
  pc: number;
  vending: number;
  arcade: number;
  vr?: number;
  visits?: ShiftVisits;
  peakPowerPercent?: number;
  stockoutSeconds?: number;
}
export interface ShiftVisits {
  arrivals: number;
  admitted: number;
  completed: number;
  turnedAway: number;
  returning: number;
  happy: number;
  neutral: number;
  angry: number;
  satisfaction: number;
  lossReasons: Record<string, number>;
}

export function shiftVisits(shift: ShiftResult): ShiftVisits {
  return shift.visits ??= { arrivals: 0, admitted: 0, completed: 0, turnedAway: 0, returning: 0,
    happy: 0, neutral: 0, angry: 0, satisfaction: 0, lossReasons: {} };
}
export function newShift(day: number): ShiftResult {
  return { day, served: 0, lost: 0, waitSeconds: 0, waitSamples: 0, pc: 0, vending: 0, arcade: 0 };
}
export interface Activity {
  id: string;
  position: Vector3;
  label: string;
  progress?: number;
  patience?: number;
  employee?: boolean;
  waiting?: boolean;
  icon?: string;
  detail?: string;
  customer?: { name: string; mood: string; satisfaction: number; hunger: number; thirst: number };
}
export interface UtilityRepair {
  kind?: 'refill';
  id: string;
  label: string;
  point: Vector3;
  facing: Vector3;
  complete: () => void;
}
export interface ManualWork {
  pose: WorkerPose;
  progress: number;
  facing: Vector3;
  machine?: FacilityEntity;
}

interface ManualSite {
  id: string;
  point: Vector3;
  facing: Vector3;
  pose: WorkerPose;
  duration: number;
  radius: number;
  facility?: FacilityEntity;
  machine?: GamingStation | FacilityEntity;
  complete: () => void;
}

const MANUAL_RADIUS = .60;
export const PLAYER_SERVICE_OWNER = 'player';

export class LoungeOperations {
  public utilityRepairs: UtilityRepair[] = [];
  public payForRestock: (amount: number) => boolean = () => false;
  public restockCash: () => number = () => 0;
  shift = newShift(1);
  previous?: ShiftResult;
  manualTarget?: string;
  get waterPanelProgress(): number | undefined {
    return this.manualTarget === 'water-refill' ? (this.elapsed.get('water-refill') ?? 0) / JOB_SECONDS.refill : undefined;
  }
  private elapsed = new Map<string, number>();
  readonly circles: ActionCircles;
  private revision = -1;

  beginFrame(delta: number, placement: PlacementSystem) {
    if (this.revision !== placement.layoutRevision) {
      this.revision = placement.layoutRevision;
      const collision = placement.collisionSystem;
      const blocked = collision.createNavigationQuery(.25);
      // Do not move an interaction through a partition when avoiding a pad.
      this.circles.blocked = (p, origin) => blocked(p,p) || (
        (p.x !== origin.x || p.z !== origin.z) && !blocked(origin,origin) && blocked(origin,p));
    }
    this.circles.begin(delta);
  }

  readonly maintenanceActivities: Activity[] = [];

  constructor(scene?: Scene) {
    this.circles = new ActionCircles(scene);
  }

  rollover(day: number) {
    if (this.shift.day === day) return false;
    this.previous = this.shift;
    this.shift = newShift(day);
    return true;
  }

  update(delta: number, placement: PlacementSystem, player?: Vector3, workforce?: Workforce, frameStarted = false): ManualWork | undefined {
    this.manualTarget = undefined;
    this.maintenanceActivities.length = 0;
    if (!frameStarted) this.beginFrame(delta, placement);
    const sites: ManualSite[] = [];
    for (const job of this.utilityRepairs) {
      const crew = workforce?.serviceProgress(job.id);
      const duration = JOB_SECONDS[job.kind ?? 'repair'];
      const progress = crew ?? (this.elapsed.get(job.id) ?? 0) / duration;
      if (progress > 0 || crew !== undefined) this.maintenanceActivities.push({ id: 'utility-repair-' + job.id, position: job.facing,
        label: (job.kind ? 'Refilling · ' : 'Repairing · ') + job.label, icon: job.kind ? 'water-bottle' : 'wrench', progress });
      if (!workforce?.hasAssignedJob(job.id)) sites.push({ ...job, pose: job.id === 'water-refill' ? 'FillWater' : job.kind ? 'Restock' : 'Repair', duration, radius: MANUAL_RADIUS });
    }
    const machines = [...placement.stations.values(), ...placement.facilities.values()];
    for (const machine of machines) {
      if (machine.serviceOwner === PLAYER_SERVICE_OWNER) machine.serviceOwner = undefined;
      const facility = 'type' in machine ? machine : undefined;
      const refill = facility?.type === 'vending' && !facility.needsService && facility.needsRestock && this.restockCash() >= facility.supplyPrice;
      if ((!refill && !machine.needsService) || !machine.group.visible || machine.isUpgrading) continue;
      if (machine.needsService || (refill && facility.servingsAvailable === 0)) this.shift.downtime = (this.shift.downtime ?? 0) + delta;
      const occupied = 'isOccupied' in machine ? machine.isOccupied : !!machine.reservedBy;
      if (occupied || machine.serviceOwner || workforce?.hasAssignedJob(machine.id)) continue;

      const point = facility?.getApproachPosition() ?? ('getApproachWorldPosition' in machine ? machine.getApproachWorldPosition() : undefined);
      if (!point) continue;
      sites.push({
        id: machine.id, point, facing: machine.group.position, pose: refill ? 'Restock' : 'Repair',
        duration: refill ? JOB_SECONDS.refill : JOB_SECONDS.repair,
        radius: MANUAL_RADIUS, facility, machine,
        complete: () => {
          if ('sessionsSinceService' in machine) machine.sessionsSinceService = 0;
          else if (refill) machine.restock(this.restockCash(), this.payForRestock);
          else machine.playsSinceService = 0;
        },
      });
    }

    if (workforce) for (const dirt of workforce.litter) {
      if (dirt.delay > 0 || workforce.hasAssignedJob(dirt.id)) continue;
      const facing = new Vector3(dirt.x, 0, dirt.z);
      const spill = dirt.kind === 'spill';
      sites.push({
        id: dirt.id, point: facing, facing, pose: spill ? 'Mop' : 'PickUp', duration: spill ? 4 : JOB_SECONDS.clean,
        radius: .40,
        complete: () => workforce.removeLitter(dirt.id),
      });
    }

    // Keep litter fixed. Other work may move to a free approach point.
    if (!this.circles.hidden) {
      sites.sort((a, b) => Number(a.point !== a.facing) - Number(b.point !== b.facing));
      for (const site of sites) {
        const point = this.circles.place(site.id, site.point);
        if (point) site.point = point;
      }
    }
    const active = player && !this.circles.pads.some(pad =>
      Math.max(Math.abs(player.x-pad.x), Math.abs(player.z-pad.z)) < pad.size*.46) ? sites.reduce<ManualSite | undefined>((nearest, site) =>
      site.point.distanceToSquared(player) <= site.radius ** 2 &&
      (!nearest || site.point.distanceToSquared(player) < nearest.point.distanceToSquared(player)) ? site : nearest, undefined) : undefined;

    // Keep paused progress while an employee is handling the same target; clear it if the job is gone.
    const outstanding = new Set([
      ...machines.filter(machine => machine.needsService || ('stock' in machine && machine.needsRestock)).map(machine => machine.id),
      ...(workforce?.litter.map(dirt => dirt.id) ?? []),
      ...this.utilityRepairs.map(job => job.id),
    ]);
    for (const id of this.elapsed.keys()) if (!outstanding.has(id)) this.elapsed.delete(id);
    let work: ManualWork | undefined;
    for (const site of sites) {
      const doingWork = site === active;
      const elapsed = (this.elapsed.get(site.id) ?? 0) + (doingWork ? delta : 0);
      if (doingWork && elapsed >= site.duration) {
        site.complete();
        this.shift.jobs = (this.shift.jobs ?? 0) + 1;
        this.elapsed.delete(site.id);
        this.circles.mark(site.id, true);
        continue;
      }
      const progress = elapsed / site.duration;
      if (doingWork) {
        this.elapsed.set(site.id, elapsed);
        this.manualTarget = site.id;
        this.circles.mark(site.id);
        if (site.machine) site.machine.serviceOwner = PLAYER_SERVICE_OWNER;
        work = { pose: site.pose, progress, facing: site.facing, machine: site.facility };
      }
    }
    if (!frameStarted) this.circles.finish();
    this.updateMachineBadges(machines, workforce);
    return work;
  }

  private updateMachineBadges(machines: (GamingStation | FacilityEntity)[], workforce?: Workforce): void {
    for (const machine of machines) {
      if (!machine.group.visible) continue;
      const facility = 'type' in machine ? machine : undefined;
      const needsRefill = facility?.type === 'vending' && facility.needsRestock;
      if (!needsRefill && !machine.needsService) continue;
      const active = machine.id === this.manualTarget;
      const duration = needsRefill ? JOB_SECONDS.refill : JOB_SECONDS.repair;
      const crewProgress = workforce?.serviceProgress(machine.id);
      const working = active || crewProgress !== undefined;
      const progress = crewProgress ?? (this.elapsed.get(machine.id) ?? 0) / duration;
      if (!working && progress <= 0) continue;
      this.maintenanceActivities.push({
        id: 'maintenance-' + machine.id,
        position: machine.group.position,
        label: needsRefill ? (working ? 'Refilling' : 'Refill paused') : (working ? 'Repairing' : 'Repair paused'),
        progress,
      });
    }
  }

}
