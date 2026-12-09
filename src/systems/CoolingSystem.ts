import * as THREE from 'three';
import { INFRASTRUCTURE_CATALOG } from '../data/infrastructure.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { buildAirConditioner } from '../entities/AirConditionerModels.ts';
import { acMount, approachTemperature, coolingTarget } from './GameZoneCooling.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';

interface HeatSource {
  id: string;
  x: number;
  z: number;
  active: boolean;
  tier: number;
  internalCooling: number;
}

export interface CoolingReadout {
  ambient: number;
  hottest: number;
  powered: number;
  installed: number;
  projectedKw: number;
}

export class CoolingSystem {
  readonly group = new THREE.Group();
  private modelKey = '';
  private ambient = [24, 24, 24, 24];
  private equipment = new Map<string, number>();

  get backLeftTemperature(): number { return this.ambient[0]; }

  temperatureAt(bounds: WorldBounds, x: number, z: number): number {
    return this.ambient[Number(x >= (bounds.minX + bounds.maxX) / 2) +
      2 * Number(z >= (bounds.minZ + bounds.maxZ) / 2)];
  }

  equipmentTemperature(id: string): number { return this.equipment.get(id) ?? 0; }

  update(bounds: WorldBounds, providers: InfrastructureProvider[], outdoor: number, headroom: number,
    people: readonly { x: number; z: number }[], equipment: readonly HeatSource[], seconds: number,
    poweredIds?: ReadonlySet<string>): CoolingReadout {
    const catalog = INFRASTRUCTURE_CATALOG.airConditioner;
    const installed = providers.filter(unit => unit.kind === 'airConditioner').sort((a, b) => a.commissionedOrder - b.commissionedOrder);
    const key = [bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ,
      ...installed.map(unit => [unit.id, unit.tier, unit.mount].join(':'))].join('|');
    if (key !== this.modelKey) {
      this.rebuild(bounds, installed);
      this.modelKey = key;
    }
    let projectedKw = 0;
    const units = installed.map(unit => {
      const kw = catalog.powerKw[unit.tier - 1];
      const powered = unit.condition > 0 && (poweredIds ? poweredIds.has(unit.id) : kw <= headroom - projectedKw + 1e-8);
      if (powered) projectedKw += kw;
      return { ...acMount(bounds, unit.mount!), tier: unit.tier, condition: unit.condition, powered };
    });
    const midX = (bounds.minX + bounds.maxX) / 2, midZ = (bounds.minZ + bounds.maxZ) / 2;
    const zone = (point: { x: number; z: number }) => Number(point.x >= midX) + 2 * Number(point.z >= midZ);
    const occupants = [0, 0, 0, 0], load = [0, 0, 0, 0];
    for (const person of people) if (person.x >= bounds.minX && person.x <= bounds.maxX &&
      person.z >= bounds.minZ && person.z <= bounds.maxZ) occupants[zone(person)]++;
    for (const item of equipment) load[zone(item)] += item.active ? .35 * item.tier : .08;
    const zoneWidth = (bounds.maxX - bounds.minX) / 2, zoneDepth = (bounds.maxZ - bounds.minZ) / 2;
    for (let index = 0; index < 4; index++) {
      const center = { x: bounds.minX + zoneWidth * ((index % 2) + .5),
        z: bounds.minZ + zoneDepth * (Math.floor(index / 2) + .5) };
      this.ambient[index] = approachTemperature(this.ambient[index],
        coolingTarget(outdoor, zoneWidth * zoneDepth, occupants[index], load[index], units, center), seconds, 28);
    }
    const next = new Map<string, number>();
    for (const item of equipment) {
      const air = this.ambient[zone(item)];
      const target = Math.max(air, air + (item.active ? 34 + item.tier * 6 : 12) - item.internalCooling * 3);
      next.set(item.id, approachTemperature(this.equipment.get(item.id) ?? air, target, seconds, 18));
    }
    this.equipment = next;
    return { ambient: this.ambient.reduce((sum, temperature) => sum + temperature, 0) / 4,
      hottest: Math.max(0, ...next.values()), powered: units.filter(unit => unit.powered).length,
      installed: units.length, projectedKw };
  }

  private rebuild(bounds: WorldBounds, units: InfrastructureProvider[]): void {
    const materials = new Set<THREE.Material>();
    this.group.traverse(item => {
      if (item instanceof THREE.Mesh) { item.geometry.dispose(); materials.add(item.material); }
    });
    for (const material of materials) material.dispose();
    this.group.clear();
    for (const unit of units) {
      const model = buildAirConditioner(unit.tier);
      const mount = acMount(bounds, unit.mount!);
      model.position.set(mount.x, 0, mount.z);
      model.rotation.y = mount.angle;
      this.group.add(model);
    }
  }
}
