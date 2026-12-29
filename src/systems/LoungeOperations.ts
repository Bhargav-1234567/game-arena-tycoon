import { Vector3 } from 'three';
import { ActionCircles, actionDistanceSquared } from './ActionCircles.ts';
import type { Scene } from 'three';
import { JOB_SECONDS } from '../data/employees.ts';
import type { WorkerPose } from '../entities/EmployeeAvatar.ts';
import type { Workforce } from './Workforce.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import type { PlacementSystem } from './PlacementSystem.ts';
import type { GuestActivity } from './GuestDemand.ts';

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
  requested?: GuestActivity | 'food' | 'drink';
  playingGameId?: string;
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
  alternate?: Vector3;
  marker?: Vector3;
  facing: Vector3;
  pose: WorkerPose;
  duration: number;
  radius: number;
  occupied?: boolean;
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
  practice?: { id: string; pose: 'Restock' | 'Repair' };
  onManualComplete?: (id: string, pose: WorkerPose) => void;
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
      const blocked = collision.createNavigationQuery(.23, undefined, undefined, true, true);
      const lineBlocked = collision.createNavigationQuery(.04, undefined, undefined, true, true);
      this.circles.blocked = (p, origin) => blocked(p, p) || (
        // Work locations can lie beside a chair with insufficient standing clearance.
        // A narrow probe still prevents the fallback from crossing a partition.
        actionDistanceSquared(p, origin) > 0 && !lineBlocked(origin, origin) && lineBlocked(origin, p));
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

  update(delta: number, placement: PlacementSystem, player?: Vector3, workforce?: Workforce,
    frameStarted = false, operationSpeed = 1): ManualWork | undefined {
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
      sites.push({ ...job, pose: job.id === 'water-refill' ? 'FillWater' : job.kind ? 'Restock' : 'Repair', duration, radius: MANUAL_RADIUS });
    }
    const machines = [...placement.stations.values(), ...placement.facilities.values()];
    for (const machine of machines) {
      if (machine.serviceOwner === PLAYER_SERVICE_OWNER) machine.serviceOwner = undefined;
      const facility = 'type' in machine ? machine : undefined;
      const refill = facility?.type === 'vending' && !facility.needsService && facility.needsRestock && this.restockCash() >= facility.supplyPrice;
      // Practice uses the same circle, duration and hands without draining stock or breaking a PC.
      const practice = this.practice?.id === machine.id && !machine.needsService && !refill ? this.practice : undefined;
      if ((!practice && !refill && !machine.needsService) || !machine.group.visible || machine.isUpgrading) continue;
      if (machine.needsService || (refill && facility.servingsAvailable === 0)) this.shift.downtime = (this.shift.downtime ?? 0) + delta;
      const occupied = 'isOccupied' in machine ? machine.isOccupied : !!machine.reservedBy;

      const point = facility?.getApproachPosition() ??
        ('getApproachWorldPosition' in machine ? machine.getApproachWorldPosition() : undefined);
      if (!point) continue;
      const alternate = 'getTechnicianPosition' in machine ? machine.getTechnicianPosition() : undefined;
      sites.push({
        id: machine.id, point, alternate, facing: machine.group.position, pose: practice?.pose ?? (refill ? 'Restock' : 'Repair'),
        duration: refill || practice?.pose === 'Restock' ? JOB_SECONDS.refill : JOB_SECONDS.repair,
        radius: MANUAL_RADIUS, occupied, facility, machine,
        complete: () => {
          if (practice) return;
          if ('sessionsSinceService' in machine) machine.sessionsSinceService = 0;
          else if (refill) machine.restock(this.restockCash(), this.payForRestock);
          else machine.playsSinceService = 0;
        },
      });
    }

    if (workforce) for (const dirt of workforce.litter) {
      if (dirt.delay > 0) continue;
      const facing = new Vector3(dirt.x, 0, dirt.z);
      const spill = dirt.kind === 'spill';
      sites.push({
        id: dirt.id, point: facing, facing, pose: spill ? 'Mop' : 'PickUp', duration: spill ? 4 : JOB_SECONDS.clean,
        radius: .40,
        complete: () => workforce.removeLitter(dirt.id),
      });
    }

    // Reserve litter first. A marker can move to reachable floor while the dirt stays in place.
    if (!this.circles.hidden) {
      sites.sort((a, b) => Number(a.point !== a.facing) - Number(b.point !== b.facing));
      for (const site of sites) {
        const limit = site.point === site.facing ? .95 : 2.15;
        site.marker = this.circles.place(site.id, site.point, 0, site.alternate ? .7 : limit) ??
          (site.alternate ? this.circles.place(site.id, site.alternate, 0, limit) ??
            this.circles.place(site.id, site.point, 0, limit) : undefined);
      }
    }
    // A marker is an additional way to find and start the job. Placement never disables its original approach.
    let active: ManualSite | undefined;
    if (player && !this.circles.pads.some(pad =>
      Math.max(Math.abs(player.x - pad.x), Math.abs(player.z - pad.z)) < pad.size * .46)) {
      let closest = Infinity;
      for (const site of sites) {
        if (site.occupied) continue;
        const originalDistance = site.point.distanceToSquared(player);
        const distance = site.marker ? Math.min(originalDistance, actionDistanceSquared(site.marker, player)) : originalDistance;
        if (distance > site.radius ** 2 || distance >= closest) continue;
        active = site;
        closest = distance;
      }
    }

    // Keep paused progress while an employee is handling the same target; clear it if the job is gone.
    const outstanding = new Set([
      ...(this.practice ? [this.practice.id] : []),
      ...machines.filter(machine => machine.needsService || ('stock' in machine && machine.needsRestock)).map(machine => machine.id),
      ...(workforce?.litter.map(dirt => dirt.id) ?? []),
      ...this.utilityRepairs.map(job => job.id),
    ]);
    for (const id of this.elapsed.keys()) if (!outstanding.has(id)) this.elapsed.delete(id);
    let work: ManualWork | undefined;
    for (const site of sites) {
      const doingWork = site === active;
      if (!doingWork) continue;
      // Workforce omits the active manual target from its next job update.
      // Carry over the employee's completed work before handing off ownership.
      this.manualTarget = site.id;
      const elapsed = Math.max(this.elapsed.get(site.id) ?? 0,
        (workforce?.serviceProgress(site.id) ?? 0) * site.duration) + delta * operationSpeed;
      if (elapsed >= site.duration) {
        site.complete();
        this.onManualComplete?.(site.id, site.pose);
        this.shift.jobs = (this.shift.jobs ?? 0) + 1;
        this.elapsed.delete(site.id);
        this.circles.mark(site.id, true);
        continue;
      }
      const progress = elapsed / site.duration;
      this.elapsed.set(site.id, elapsed);
      this.circles.mark(site.id);
      if (site.machine) site.machine.serviceOwner = PLAYER_SERVICE_OWNER;
      work = { pose: site.pose, progress, facing: site.facing, machine: site.facility };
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
