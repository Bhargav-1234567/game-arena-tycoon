import * as THREE from 'three';
import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { buildAirConditioner } from '../entities/AirConditionerModels.ts';
import { acMount, acCapacity, allocatePcCooling } from './GameZoneCooling.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';

export interface CoolingReadout {
  pcDemand: number;
  pcCapacity: number;
  peopleDemand: number;
  peopleCapacity: number;
  powered: number;
  installed: number;
  projectedKw: number;
}

export class CoolingSystem {
  readonly group = new THREE.Group();
  private modelKey = '';
  private people = new Set<string>();
  private hotPeople = new Set<string>();
  private hotPcs = new Set<string>();

  isPersonHot(id: string): boolean { return this.hotPeople.has(id); }
  isPcHot(id: string): boolean { return this.hotPcs.has(id); }

  private background = false;

  setBackground(background: boolean): void {
    this.background = background;
    this.group.clear();
    this.modelKey = '';
  }

  update(bounds: WorldBounds, providers: InfrastructureProvider[], people: readonly string[],
    pcs: readonly { id: string; tier: number }[], poweredIds: ReadonlySet<string>, employeeX?: number, waterFactor = 1): CoolingReadout {
    const catalog = INFRASTRUCTURE_CATALOG.airConditioner;
    const installed = providers.filter(unit => unit.kind === 'airConditioner').sort((a, b) => a.commissionedOrder - b.commissionedOrder);
    const key = [employeeX, bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ,
      ...installed.map(unit => [unit.id, unit.tier, unit.mount].join(':'))].join('|');
    if (!this.background && key !== this.modelKey) {
      this.rebuild(bounds, installed, employeeX);
      this.modelKey = key;
    }
    let projectedKw = 0, pcCapacity = 0, peopleCapacity = 0, powered = 0;
    for (const unit of installed) {
      if (unit.condition <= 0 || !poweredIds.has(unit.id)) continue;
      const capacity = acCapacity(unit.tier);
      pcCapacity += capacity.pc;
      peopleCapacity += capacity.people;
      projectedKw += catalog.powerKw[unit.tier - 1];
      powered++;
    }
    pcCapacity = +(pcCapacity * waterFactor).toFixed(2);
    peopleCapacity = Math.floor(peopleCapacity * waterFactor);
    this.hotPcs = allocatePcCooling(pcs, pcCapacity);
    const present = new Set(people);
    for (const id of this.people) if (!present.has(id)) this.people.delete(id);
    for (const id of people) this.people.add(id);
    this.hotPeople = new Set([...this.people].slice(peopleCapacity));
    return { pcDemand: +pcs.reduce((sum, pc) => sum + pc.tier, 0).toFixed(2), pcCapacity,
      peopleDemand: people.length, peopleCapacity, powered, installed: installed.length, projectedKw };
  }

  private rebuild(bounds: WorldBounds, units: InfrastructureProvider[], employeeX?: number): void {
    const materials = new Set<THREE.Material>();
    this.group.traverse(item => {
      if (item instanceof THREE.Mesh) { item.geometry.dispose(); materials.add(item.material); }
    });
    for (const material of materials) material.dispose();
    this.group.clear();
    for (const unit of units) {
      const model = buildAirConditioner(unit.tier, unit.mount! >= 8);
      const mount = acMount(bounds, unit.mount!, employeeX);
      model.position.set(mount.x, 0, mount.z);
      model.rotation.y = mount.angle;
      this.group.add(model);
    }
  }
}
