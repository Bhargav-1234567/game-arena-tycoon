import * as THREE from 'three';
import { EmployeeAvatar } from '../entities/EmployeeAvatar.ts';
import type { WorkerPose } from '../entities/EmployeeAvatar.ts';
import { makeBin, makeLitter, makeCrate } from '../entities/StaffProps.ts';
import { CLEANER_BAG_CAPACITY, efficiency, JOB_SECONDS, movementMultiplier, ROLE_JOB } from '../data/employees.ts';
import type { Employee, JobType, Litter, SavedWorkforce } from '../data/employees.ts';
import { entranceReachability, findNavigationPath, loungeRoute } from './Navigation.ts';
import type { StaffSystem } from './StaffSystem.ts';
import type { PlacementSystem } from './PlacementSystem.ts';
import type { Activity, LoungeOperations } from './LoungeOperations.ts';
import { PLAYER_SERVICE_OWNER } from './LoungeOperations.ts';
import type { ReceptionDesk } from '../entities/ReceptionDesk.ts';
import type { FacilityEntity } from '../entities/FacilityEntity.ts';
import type { GamingStation } from '../entities/GamingStation.ts';
import { NAVIGATION } from '../data/world-layout.ts';

type Machine = FacilityEntity | GamingStation;
type CashSite = {
  id: string; label: string; point: THREE.Vector3;
  collect: (avatar: EmployeeAvatar) => 'more' | 'done' | 'failed';
};
interface JobSite {
  id: string; label: string; kind: JobType; point: THREE.Vector3; facing: THREE.Vector3;
  machine?: Machine; dirt?: Litter;
  collect?: CashSite['collect'];
  complete?: () => void;
}
interface Worker {
  avatar: EmployeeAvatar; status: string; progress?: number; arrived: boolean; duty: boolean;
  path: THREE.Vector3[]; goal?: THREE.Vector3; revision: number; retry: number; entering: boolean;
  blocked?: string;
}
const point = (x: number,z: number) => new THREE.Vector3(x,0,z);
const stockroom = point(1.22,8.85);

export class Workforce {
  readonly workers = new Map<string,Worker>();
  litter: Litter[] = [];
  private dirtMeshes = new Map<string,THREE.Mesh>();
  private scene: THREE.Scene;
  private placement: PlacementSystem;
  private staff: StaffSystem;
  private ops: LoungeOperations;
  private revision = -1;
  private siteNames = new Map<string,string>();
  private targets: JobSite[] = [];

  public idleRoomPosition?: (index: number) => THREE.Vector3;
  public cashSites?: () => CashSite[];

  constructor(scene: THREE.Scene, placement: PlacementSystem, staff: StaffSystem, ops: LoungeOperations) {
    this.scene = scene; this.placement = placement; this.staff = staff; this.ops = ops;
    const bin = makeBin(), crate = makeCrate();
    bin.position.set(1.85,0,8.88); crate.position.set(2.32,.02,8.88);
    scene.add(bin,crate);
  }

  snapshot(): SavedWorkforce {
    return { employees: this.staff.employees, litter: this.litter, payrollSeconds: this.staff.payrollSeconds, accruedWages: this.staff.accruedWages, owed: this.staff.owed };
  }

  private route(start: THREE.Vector3, end: THREE.Vector3): THREE.Vector3[] {
    const nearSide = point(NAVIGATION.doorX, NAVIGATION.sidewalkZ);
    const farSide = point(NAVIGATION.doorX, NAVIGATION.roadCenterZ + 3.05);
    if (end.z >= farSide.z) {
      const approach = start.z >= farSide.z ? [] : this.route(start, nearSide);
      if (start.z < farSide.z && !approach.length) return [];
      return [...approach, ...(start.z < farSide.z ? [farSide] : []), end.clone()];
    }
    if (start.z >= farSide.z && end.z < NAVIGATION.sidewalkZ) {
      const approach = this.route(nearSide, end);
      return approach.length ? [farSide, nearSide, ...approach] : [];
    }
    const collision = this.placement.collisionSystem, annex = collision.utilityEntrance;
    if (annex && (start.x >= annex.minX || end.x >= annex.minX)) {
      const room = collision.roomBounds;
      const inside = point(0, 7);
      const fromStreet = start.z > 8, toStreet = end.z > 8;
      const route = findNavigationPath(fromStreet ? inside : start, toStreet ? inside : end,
        { ...room, maxX: annex.maxX, maxZ: Math.max(room.maxZ, annex.maxZ),
          minZ: Math.min(room.minZ, annex.minZ) }, collision.createNavigationQuery());
      if (!route.length) return [];
      const entry = fromStreet ? loungeRoute(start, inside, this.placement.gridSystem, collision) : [];
      const exit = toStreet ? loungeRoute(inside, end, this.placement.gridSystem, collision) : [];
      if (fromStreet && !entry.length || toStreet && !exit.length) return [];
      return [...entry, ...route, ...exit];
    }
    return loungeRoute(start,end,this.placement.gridSystem,this.placement.collisionSystem);
  }

  private background = false;

  unloadVisuals() {
    this.background = true;
    for (const worker of this.workers.values()) worker.avatar.unloadVisual();
    for (const mesh of this.dirtMeshes.values()) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    this.dirtMeshes.clear();
  }

  async restoreVisuals() {
    this.background = false;
    await Promise.all(this.staff.employees.map(e => this.workers.get(e.id)?.avatar.restoreVisual(e)));
    this.dirtUpdate(0);
  }

  sync() {
    for (const [id,w] of this.workers) if (!this.staff.employees.some(e => e.id === id)) {
      w.avatar.dispose(); this.workers.delete(id);
    }
    for (const e of this.staff.employees) if (!this.workers.has(e.id)) {
      const avatar = new EmployeeAvatar();
      if (this.background) avatar.unloadVisual();
      if (this.placement.collisionSystem.isPointBlocked(e.x,e.z,.32)) { e.x=0; e.z=8.85; }
      avatar.group.position.set(e.x,0,e.z);
      this.scene.add(avatar.group);
      if (e.job?.kind==='repair' || e.job?.kind==='refill') {
        const machine=this.placement.stations.get(e.job.target) ?? this.placement.facilities.get(e.job.target);
        if (machine) machine.serviceOwner=e.id;
      }
      const w: Worker = { avatar, status:'Arriving', arrived:false, duty:false, path:[], revision:-1, retry:0,
        entering:e.z>8 && !e.job };
      this.workers.set(e.id,w);
      void avatar.build(e).catch(() => {
        if (this.workers.get(e.id) === w) { w.status='Loading employee'; w.retry=4; }
      });
    }
  }

  activities(): Activity[] {
    return this.staff.employees.flatMap(e => {
      const w=this.workers.get(e.id);
      return w?.avatar.ready ? [{ id:e.id, position:w.avatar.group.position, employee: true, label:e.name+' · '+w.status, progress:w.progress }] : [];
    });
  }

  get receptionists(): Employee[] {
    return this.staff.employees.filter(e => e.role === 'receptionist');
  }

  restoreCounterAssignments(): void {
    const occupied = new Set<string>();
    const roster = this.receptionists.sort((a,b) => Number(a.priority==='auto') - Number(b.priority==='auto'));
    for (const employee of roster) {
      // Older rosters recorded a preferred counter or the current automatic assignment.
      const deskId = employee.priority === 'auto' ? employee.job?.target : employee.priority;
      employee.priority = deskId && this.placement.receptionDesks.has(deskId) && !occupied.has(deskId) ? deskId : 'unassigned';
      if (employee.priority !== 'unassigned') occupied.add(employee.priority);
      if (employee.job?.target !== employee.priority) employee.job = undefined;
    }
  }

  private autoAssignReceptionists(): void {
    const occupied = new Set<string>();
    for (const employee of this.receptionists) {
      if (this.placement.receptionDesks.has(employee.priority) && !occupied.has(employee.priority)) {
        occupied.add(employee.priority);
        continue;
      }
      const desk = [...this.placement.receptionDesks.values()].find(counter => counter.group.visible && !occupied.has(counter.id));
      const target = desk?.id ?? 'unassigned';
      if (employee.priority !== target) this.postReceptionist(employee, target);
      if (desk) occupied.add(desk.id);
    }
  }

  private postReceptionist(employee: Employee, deskId: string): void {
    employee.priority = deskId;
    employee.job = undefined;
    const worker = this.workers.get(employee.id);
    if (worker) {
      worker.arrived = false;
      worker.duty = false;
      worker.progress = undefined;
      worker.goal = undefined;
      worker.retry = 0;
      worker.status = deskId === 'unassigned' ? 'Waiting for an available counter' : 'Heading to counter';
    }
  }

  assignReceptionist(deskId: string, employeeId?: string): boolean {
    if (!this.placement.receptionDesks.has(deskId)) return false;
    const roster = this.receptionists;
    const next = roster.find(e => e.id === employeeId);
    if (employeeId && !next) return false;
    const previous = roster.find(e => e.priority === deskId);
    if (previous === next) return true;
    if (previous) this.postReceptionist(previous, 'unassigned');
    if (next) this.postReceptionist(next, deskId);
    this.staff.onChange?.();
    return true;
  }

  priorityOptions(e: Employee): [string,string][] {
    if (e.role === 'receptionist') {
      const counters: [string,string][] = [['unassigned','Unassigned']];
      for (const [index, desk] of [...this.placement.receptionDesks.values()].entries()) {
        const other = this.receptionists.find(worker => worker !== e && worker.priority === desk.id);
        counters.push([desk.id, 'Counter '+(index+1)+(other ? ' · replace '+other.name : '')]);
      }
      return counters;
    }
    const options: [string,string][] = [['auto','Next available job']];
    if (e.role === 'collector') return options;
    if (e.role === 'janitor') return [...options,['entrance','Entrance first'],['sofas','Sofas first']];
    const entities = e.role === 'technician' ? [...this.placement.stations.values(), ...this.placement.facilities.values()].filter(m => !('type' in m) || m.type==='arcade') :
        [...this.placement.facilities.values()].filter(m => m.type==='vending');
    return [...options,...entities.map(m => [m.id,this.siteNames.get(m.id) ?? 'Workstation'] as [string,string])];
  }

  setPriority(e: Employee, id: string) {
    if (!this.priorityOptions(e).some(option => option[0] === id)) return;
    if (e.role === 'receptionist') {
      if (id !== 'unassigned') this.assignReceptionist(id, e.id);
      else if (e.priority !== 'unassigned') this.assignReceptionist(e.priority);
      return;
    }
    e.priority=id;
    const w=this.workers.get(e.id);
    if (w && !w.duty && e.job?.stage !== 'dispose') { e.job=undefined; w.retry=0; w.goal=undefined; }
    this.staff.onChange?.();
  }

  private binStops() {
    return this.placement.decorObjects.filter(o => o.visible && o.userData.item?.id==='waste_bin')
      .flatMap(o => [point(0, .94), point(.94, 0), point(-.94, 0), point(0, -.94)]
        .map(stop => ({ center: o.position, stop: o.localToWorld(stop) })));
  }

  nearbyBin(origin: THREE.Vector3) {
    return this.binStops().filter(b => b.center.distanceTo(origin)<2.8 && this.route(origin,b.stop).length)
      .sort((a,b)=>a.stop.distanceToSquared(origin)-b.stop.distanceToSquared(origin))[0];
  }

  private litterRoutes?: ReturnType<typeof entranceReachability>;
  private litterGeometry?: ReturnType<PlacementSystem['collisionSystem']['createNavigationQuery']>;

  drop(kind: Litter['kind'], origin: THREE.Vector3) {
    if (this.litter.length>=24 || this.litter.filter(l => Math.hypot(l.x-origin.x,l.z-origin.z)<2).length>=2) return;
    const collision = this.placement.collisionSystem;
    // Reuse a lazy flood fill until the collider snapshot changes. Round the
    // grid outwards so the entrance sits on an exact half-metre grid vertex.
    const geometry = collision.createNavigationQuery(.23);
    if (!this.litterRoutes || geometry !== this.litterGeometry) {
      const b = collision.roomBounds;
      const blocked = collision.createNavigationQuery(.23, undefined, undefined, true, true);
      this.litterRoutes = entranceReachability({
        minX: Math.floor(b.minX), minZ: Math.floor(b.minZ),
        maxX: Math.ceil(b.maxX), maxZ: Math.ceil(b.maxZ)
      }, (a,b) => geometry(a,b) || blocked(a,b));
      this.litterGeometry = geometry;
    }
    for (let attempt = 0; attempt < 14; attempt++) {
      const angle = Math.random() * Math.PI * 2, distance = .45 + Math.random() * 1.3;
      const x = origin.x + Math.cos(angle) * distance, z = origin.z + Math.sin(angle) * distance;
      if (!this.ops.circles.available(x,z) || collision.isPointBlocked(x,z,.32) ||
        this.litter.some(item => Math.hypot(item.x - x, item.z - z) < .65)) continue;
      // Empty space behind a divider or in a closed room is not a valid drop.
      if (!this.litterRoutes({ x, z })) continue;
      this.litter.push({id:'litter_'+crypto.randomUUID(),kind,x,z,delay:1.5+Math.random()*1.5});
      return;
    }
  }

  patienceRate(position: THREE.Vector3) {
    return this.litter.some(l => this.dirtMeshes.get(l.id)?.visible && Math.hypot(l.x-position.x,l.z-position.z)<2.25) ? 1.35 : 1;
  }

  hasAssignedJob(target: string): boolean {
    return this.staff.employees.some(employee => employee.job?.target === target);
  }

  serviceProgress(target: string): number | undefined {
    const employee = this.staff.employees.find(entry => entry.job?.target === target && entry.job.stage === 'work');
    return employee ? this.workers.get(employee.id)?.progress : undefined;
  }

  removeLitter(id: string): void {
    this.litter = this.litter.filter(item => item.id !== id);
  }

  private dirtUpdate(dt: number) {
    const carried = new Set(this.staff.employees.filter(e=>e.job?.stage==='dispose').map(e=>e.job!.target));
    for (const l of this.litter) {
      l.delay=Math.max(0,l.delay-dt);
      if (this.background || l.delay>0) continue;
      let mesh=this.dirtMeshes.get(l.id);
      if (!mesh) {
        mesh=makeLitter(l.kind); mesh.name='Litter_'+l.kind;
        mesh.position.x=l.x; mesh.position.z=l.z;
        this.scene.add(mesh); this.dirtMeshes.set(l.id,mesh);
      }
      mesh.visible=!carried.has(l.id);
    }
    for (const [id,mesh] of this.dirtMeshes) if (!this.litter.some(l=>l.id===id)) {
      mesh.removeFromParent(); mesh.geometry.dispose(); this.dirtMeshes.delete(id);
    }
  }

  private sites(receptionOpen: boolean) {
    const sites: JobSite[] = [];
    for (const job of this.ops.utilityRepairs) {
      this.siteNames.set(job.id, job.label);
      if (job.id !== this.ops.manualTarget) sites.push({ ...job, kind: job.kind ?? 'repair' });
    }
    let pc=0,counter=0;
    const counts={sofa:0,arcade:0,vending:0,vr:0};
    for (const m of [...this.placement.stations.values(),...this.placement.facilities.values()]) {
      const facility='type' in m ? m : undefined;
      const label=facility?.sport?.item.name ?? (facility ? facility.type.charAt(0).toUpperCase()+facility.type.slice(1)+' '+(++counts[facility.type]) : 'PC '+(++pc));
      this.siteNames.set(m.id,label);
      if (!m.group.visible || m.isUpgrading || ('isOccupied' in m ? m.isOccupied : m.reservedBy) || m.id===this.ops.manualTarget) continue;
      const refill=facility?.type === 'vending' && !facility.needsService && facility.needsRestock && this.ops.restockCash() >= facility.supplyPrice;
      if (!m.needsService && !refill) continue;
      let approach = 'getApproachPosition' in m ? m.getApproachPosition() : m.getTechnicianPosition();
      if ('getTechnicianPosition' in m && this.placement.collisionSystem.isPointBlocked(approach.x,approach.z,.32)) {
        approach=m.getApproachWorldPosition();
      }
      sites.push({ id:m.id,label,kind:refill?'refill':'repair',machine:m, facing:m.group.position,
        point:approach });
    }
    for (const d of this.placement.receptionDesks.values()) {
      const label='Counter '+(++counter); this.siteNames.set(d.id,label);
      if (!receptionOpen || !d.group.visible || d.isUpgrading || !this.receptionists.some(e => e.priority === d.id)) continue;
      const marker = d.getStaffPosition();
      sites.push({id:d.id,label,kind:'assist',point:marker,facing:d.group.position});
    }
    for (const dirt of this.litter) if (dirt.delay===0 && dirt.id !== this.ops.manualTarget) {
      const facing=point(dirt.x,dirt.z), stop=point(dirt.x,dirt.z-.22);
      sites.push({id:dirt.id,kind:'clean',label:dirt.kind+' ('+Math.round(dirt.x)+', '+Math.round(dirt.z)+')',dirt,
        point:this.placement.collisionSystem.isPointBlocked(stop.x,stop.z,.32) ? facing : stop, facing});
    }
    if (this.staff.employees.some(e => e.role === 'collector')) {
      for (const cash of this.cashSites?.() ?? []) {
        sites.push({ ...cash, id: 'cash-' + cash.id, kind: 'collect', facing: cash.point });
      }
    }
    return sites;
  }

  private routeToJob(at: THREE.Vector3, site: JobSite): { goal: THREE.Vector3; path: THREE.Vector3[] } | undefined {
    const preferred = this.route(at, site.point);
    if (preferred.length) return { goal: site.point, path: preferred };
    if (!site.dirt && !site.collect) return;

    // Workers can reach a floor item from nearby if a fixture does not block it.
    const blocked = this.placement.collisionSystem.createNavigationQuery(.04);
    const alternatives = Array.from({ length: 8 }, (_, index) => {
      const angle = index * Math.PI / 4;
      return point(site.facing.x + .55 * Math.cos(angle), site.facing.z + .55 * Math.sin(angle));
    }).sort((a, b) => a.distanceToSquared(at) - b.distanceToSquared(at));
    for (const goal of alternatives) {
      if (blocked(goal, site.facing)) continue;
      const path = this.route(at, goal);
      if (path.length) return { goal, path };
    }
  }

  private rank(e: Employee, site: JobSite, at: THREE.Vector3) {
    let score=site.point.distanceTo(at);
    if (site.id===e.priority) score-=100;
    if (e.priority==='entrance') score+=site.point.distanceTo(point(0,7))*4;
    if (e.priority==='sofas') {
      const sofas=[...this.placement.facilities.values()].filter(f=>f.type==='sofa' && f.group.visible);
      if (sofas.length) score+=Math.min(...sofas.map(s=>site.point.distanceTo(s.group.position)))*4;
    }
    return score;
  }

  private navigate(e: Employee,w: Worker,to: THREE.Vector3,dt: number,pose: WorkerPose,label: string) {
    const at=w.avatar.group.position;
    if (!w.goal || w.goal.distanceToSquared(to)>.001 || w.revision!==this.placement.layoutRevision) {
      w.path=this.route(at,to); w.goal=to.clone(); w.revision=this.placement.layoutRevision;
    }
    if (at.distanceTo(to)<.065) return true;
    if (!w.path.length) {
      w.status='Blocked · '+label; w.blocked=label; w.avatar.animate('Idle',dt,1,e.role); return false;
    }
    const carrying = pose === 'CarryCrate' || pose === 'CarryBag';
    const pace = carrying ? 1.32 : 1.65;
    const speed = movementMultiplier(e);
    let remaining = Math.min(pace, Math.max(.48, at.distanceTo(to) * 3)) * speed * dt;
    while (remaining > 0 && w.path.length) {
      const target = w.path[0], distance = target.distanceTo(at);
      if (distance > .001) this.face(w, target, dt);
      if (distance <= remaining || distance <= .001) {
        at.copy(target);
        w.path.shift();
        remaining -= distance;
      } else {
        at.lerp(target, remaining / distance);
        remaining = 0;
      }
    }
    e.x=at.x; e.z=at.z; w.status=label;
    w.avatar.animate(pose, dt, Math.max(.55, Math.min(pace, at.distanceTo(to) * 3) / 1.65) * speed, e.role);
    return false;
  }

  private face(worker: Worker, target: THREE.Vector3, dt: number): void {
    const { position, rotation } = worker.avatar.group;
    const heading = Math.atan2(target.x - position.x, target.z - position.z);
    const turn = THREE.MathUtils.euclideanModulo(heading - rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    rotation.y += THREE.MathUtils.clamp(turn, -dt * 8, dt * 8);
  }

  private choose(e: Employee,w: Worker) {
    const kind = ROLE_JOB[e.role];
    if ((e.bagItems ?? 0) >= CLEANER_BAG_CAPACITY) {
      this.scheduleBagDisposal(e);
      return;
    }
    const occupied=new Set(this.staff.employees.filter(other=>other!==e).map(other=>other.job?.target));
    const at=w.avatar.group.position;
    const options=this.targets.filter(s=>s.kind===kind && !occupied.has(s.id) && (kind!=='assist' || s.id===e.priority))
      .sort((a,b)=>this.rank(e,a,at)-this.rank(e,b,at));
    w.blocked=undefined;
    for (const site of options) {
      const approach = this.routeToJob(at, site);
      if (!approach) { w.blocked=site.label; continue; }
      w.blocked = undefined;
      if (site.dirt || site.collect) {
        w.goal = approach.goal.clone();
        w.path = approach.path;
        w.revision = this.placement.layoutRevision;
      }
      e.job={kind,target:site.id,stage:kind==='refill' ? 'supply' : 'work',elapsed:0};
      return;
    }
    if (e.bagItems) this.scheduleBagDisposal(e);
  }

  private scheduleBagDisposal(employee: Employee): void {
    employee.job = { kind: 'clean', target: 'bag_' + employee.id, stage: 'dispose', elapsed: 0 };
  }

  private finish(e: Employee,w: Worker) {
    this.countJob(e); e.job=undefined; w.goal=undefined; w.retry=.2; w.status='Job complete'; w.duty=false;
    w.progress=undefined; w.arrived=false;
  }

  private countJob(e: Employee) { e.jobs++; this.ops.shift.jobs=(this.ops.shift.jobs??0)+1; }

  receptionistAt(desk: ReceptionDesk): Employee | undefined {
    if (!desk.group.visible || desk.isUpgrading) return;
    return this.staff.employees.find(e => {
      if (e.role !== 'receptionist' || e.priority !== desk.id || e.job?.target !== desk.id) return false;
      const worker = this.workers.get(e.id);
      return worker?.avatar.ready && worker.arrived && worker.revision === this.placement.layoutRevision;
    });
  }

  cashierRate(desk: ReceptionDesk): number {
    const employee = this.receptionistAt(desk);
    return employee ? 1 + .35 * efficiency(employee) : 1;
  }

  checkedIn(desk: ReceptionDesk): void {
    const employee = this.receptionistAt(desk);
    if (employee) this.countJob(employee);
  }

  update(dt: number, counterProgress?: ReadonlyMap<string, number>, receptionOpen = true) {
    this.autoAssignReceptionists();
    this.sync(); this.dirtUpdate(dt);
    const changed=this.revision!==this.placement.layoutRevision;
    this.revision=this.placement.layoutRevision;
    this.targets=this.sites(receptionOpen);
    for (const machine of [...this.placement.stations.values(), ...this.placement.facilities.values()]) {
      if (machine.serviceOwner !== PLAYER_SERVICE_OWNER) machine.serviceOwner = undefined;
    }
    for (const [index,e] of this.staff.employees.entries()) {
      const w=this.workers.get(e.id)!;
      w.retry=Math.max(0,w.retry-dt);
      if (!w.avatar.ready) {
        if (w.status==='Loading employee' && w.retry===0) { w.avatar.dispose(); this.workers.delete(e.id); }
        continue;
      }
      w.progress=undefined; w.duty=false; w.arrived=false;
      if (w.entering) {
        if (!this.navigate(e,w,point(0,7),dt,'Walk','Entering lounge')) continue;
        w.entering=false;
      }
      if (e.job && !(e.job.stage === 'dispose' && e.bagItems) &&
        !this.targets.some(s=>s.id===e.job!.target)) { e.job=undefined; w.goal=undefined; }
      if (!e.job && (w.retry===0 || changed)) { this.choose(e,w); w.retry=.55; }
      const job=e.job;
      if (!job) {
        const home = this.idleRoomPosition?.(index) ?? point((index%2 ? -1 : 1)*(1.6+Math.floor(index/2)*.68),6.35);
        const idle=w.blocked ? 'Blocked · '+w.blocked : e.priority==='unassigned' ? 'Waiting for an available counter' : 'On call';
        if (this.navigate(e,w,home,dt,'Walk',idle)) { w.status=idle; w.avatar.animate('Idle',dt,1,e.role); }
        continue;
      }
      const site = this.targets.find(s => s.id === job.target);
      const machine = site?.machine;
      if (machine) machine.serviceOwner=e.id;
      let destination = site?.point ?? w.avatar.group.position, walk: WorkerPose = e.bagItems ? 'CarryBag' : 'Walk';
      let label = 'Walking to ' + site?.label;
      if (job.target === 'water-refill' && job.stage === 'supply') {
        job.stage = 'work';
        job.elapsed = 0;
      }
      if (job.stage==='supply') { destination=stockroom; label='Collecting crate'; }
      else if (job.stage==='dispose') {
        const stops=[...this.binStops().map(b=>b.stop),stockroom];
        const at=w.avatar.group.position;
        // Retain the chosen bin until it moves or disappears.
        destination=stops.find(p=>w.goal && w.goal.distanceToSquared(p)<.001 && w.path.length>0 && !changed) ??
          stops.sort((a,b)=>a.distanceToSquared(at)-b.distanceToSquared(at)).find(p=>this.route(at,p).length) ?? at.clone();
        // Finish the bag at the current spot for collection if no disposal point can be reached.
        walk='CarryBag'; label = `Taking litter to bin${e.bagItems ? ' · ' + e.bagItems + '/' + CLEANER_BAG_CAPACITY : ''}`;
      } else if (job.kind==='refill' && job.target !== 'water-refill') walk='CarryCrate';
      if ((site?.dirt || site?.collect) && job.stage === 'work') {
        if (!w.goal || w.revision !== this.placement.layoutRevision) {
          const approach = this.routeToJob(w.avatar.group.position, site);
          if (approach) {
            w.goal = approach.goal.clone();
            w.path = approach.path;
            w.revision = this.placement.layoutRevision;
          }
        }
        if (w.revision === this.placement.layoutRevision && w.goal) destination = w.goal;
      }
      if (!this.navigate(e,w,destination,dt,walk,label)) {
        if (w.status.startsWith('Blocked') && job.stage!=='dispose') {
          e.job=undefined; w.goal=undefined; w.retry=1;
          if (machine) machine.serviceOwner=undefined;
        }
        continue;
      }
      w.arrived=true;
      const bin=job.stage==='dispose' ? this.binStops().find(b=>b.stop.distanceToSquared(destination)<.001) : undefined;
      const facing = site && job.stage === 'work' ? site.facing : bin?.center ?? destination.clone().add(point(.5,0));
      this.face(w, facing, dt);
      if (job.kind==='assist' && site) {
        w.progress=counterProgress?.get(site.id);
        w.duty=w.progress !== undefined;
        w.status=(w.duty ? 'Checking in guests · ' : 'Ready · ')+site.label;
        w.avatar.animate(w.duty?'Assist':'Idle',dt,efficiency(e),e.role);
        continue;
      }
      const speed=efficiency(e);
      const duration=job.stage==='work' ? (site?.dirt?.kind==='spill'?4:JOB_SECONDS[job.kind]) : 1.4;
      job.elapsed+=dt*speed; w.progress=Math.min(1,job.elapsed/duration); w.duty=true;
      const pose: WorkerPose=job.stage==='dispose'?'Dispose':job.stage==='supply'?'Collect':
        job.kind==='collect'?'CollectCash':job.kind==='repair'?'Repair':job.target==='water-refill'?'FillWater':job.kind==='refill'?'Restock':site?.dirt?.kind==='spill'?'Mop':'PickUp';
      const action={Dispose:bin || destination.distanceToSquared(stockroom) < .001 ? 'Emptying bag' : 'Bagging litter for collection',Collect:'Loading crate',CollectCash:'Collecting cash',FillWater:'Operating water pump',Repair:'Repairing',Restock:'Refilling',Mop:'Mopping',PickUp:'Vacuuming'}[pose];
      w.status = site ? action + ' · ' + site.label : action;
      const facility=machine && 'type' in machine ? machine : undefined;
      w.avatar.animate(pose, dt, speed, e.role, facility, w.progress);
      if (job.elapsed<duration) continue;
      if (job.stage==='supply') { job.stage='work'; job.elapsed=0; w.goal=undefined; continue; }
      if (job.kind === 'collect') {
        const result = site?.collect?.(w.avatar);
        if (result !== 'done') {
          job.elapsed = 0;
          if (result !== 'more') {
            w.retry = 2;
            e.job = undefined;
            w.goal = undefined;
          }
          continue;
        }
      } else if (job.kind==='clean') {
        if (job.stage === 'dispose' && e.bagItems) {
          e.bagItems = undefined;
          e.job = undefined;
          w.goal = undefined;
          w.retry = 0;
          continue;
        }
        if (site?.dirt) {
          this.removeLitter(site.id);
          if (job.stage === 'work' && site.dirt.kind !== 'spill') e.bagItems = (e.bagItems ?? 0) + 1;
        }
      } else if (machine && 'sessionsSinceService' in machine) machine.sessionsSinceService=0;
      else if (machine && 'salesSinceRefill' in machine) {
        if (job.kind === 'refill') machine.restock(this.ops.restockCash(), this.ops.payForRestock);
        else machine.playsSinceService=0;
      }
      site?.complete?.();
      if (machine) machine.serviceOwner=undefined;
      this.finish(e,w);
      this.targets=this.targets.filter(s=>s.id!==job.target);
      if (e.bagItems) this.choose(e,w);
    }
  }
}
