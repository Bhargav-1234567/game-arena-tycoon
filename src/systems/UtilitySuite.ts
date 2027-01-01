import { NETWORK_ENABLED } from '../data/NetworkPolicy.ts';
import * as THREE from 'three';
import { serviceWing, SERVICE_ROOM_ENTRY_WALL_HEIGHT, SERVICE_ROOM_LOW_WALL_HEIGHT } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import type { InfrastructureProvider } from './InfrastructureSystem.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import { buildGeneratorModel, generatorSlot } from '../entities/GeneratorModels.ts';
import { tankSlot } from './GameZoneWater.ts';
import { buildWaterTank } from '../entities/WaterTankModels.ts';
import { overlaps } from './LayoutGeometry.ts';
import { networkSlot } from './GameZoneNetwork.ts';
import { buildNetworkEquipment } from '../entities/NetworkEquipmentModels.ts';

export const UTILITY_SUITE_ID = 'utility-suite';
export const SERVER_ROOM_ID = 'server-room';
const WIDTH = 6;
const WALL_HEIGHT = SERVICE_ROOM_ENTRY_WALL_HEIGHT;
const WALL_THICKNESS = .16;
export const UTILITY_AISLE_WIDTH = 1;

export function utilityDepth(generators: number): number {
  return Math.max(1, generators) + 2;
}

export function annexRooms(bounds: WorldBounds, count: number, employeeX?: number): { power: WorldBounds; server: WorldBounds } {
  if (!NETWORK_ENABLED) {
    const { power, office } = serviceWing(employeeX);
    return { power, server: office };
  }
  const x = bounds.maxX + UTILITY_AISLE_WIDTH, front = bounds.maxZ;
  const power = { minX: x, maxX: x + utilityDepth(count), minZ: front - WIDTH, maxZ: front };
  return { power, server: { ...power, minZ: power.minZ - WIDTH, maxZ: power.minZ } };
}

// Keep purchase pads on the open end of the equipment rows.
export function utilityPadPosition(bounds: WorldBounds, kind: 'generator' | 'waterTank' | 'network' | 'server', employeeX?: number) {
  if (!NETWORK_ENABLED && (kind === 'generator' || kind === 'waterTank')) {
    const { power } = serviceWing(employeeX);
    return { x: power.minX + 1.1, z: power.minZ + (kind === 'generator' ? 2.25 : 4.54) };
  }
  const row = kind === 'server' || kind === 'network' ? bounds.maxZ - 2 * WIDTH : bounds.maxZ - WIDTH;
  const offset = kind === 'generator' || kind === 'server' ? 1.95 : 4.48;
  return { x: bounds.maxX + .82, z: row + offset };
}

export function cornerRoom(bounds: WorldBounds, room: 'power' | 'server', generators = 1): WorldBounds {
  if (room === 'server') return {
    minX: bounds.minX, maxX: bounds.minX + WIDTH, minZ: bounds.minZ, maxZ: bounds.minZ + utilityDepth(generators),
  };
  return {
    minX: bounds.maxX - WIDTH, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.minZ + utilityDepth(generators),
  };
}

export function canPlaceCornerRoom(area: WorldBounds, bounds: WorldBounds,
  occupied: WorldBounds[], people: WorldBounds[] = []): boolean {
  const center = (area.minX + area.maxX) / 2;
  const approach = { minX: center - .52, maxX: center + .52, minZ: area.maxZ, maxZ: area.maxZ + .75 };
  return area.minX >= bounds.minX && area.maxX <= bounds.maxX && area.minZ >= bounds.minZ &&
    approach.maxZ <= bounds.maxZ && !occupied.some(box => overlaps(area, box) || overlaps(approach, box)) &&
    !people.some(box => overlaps(area, box));
}

export class UtilitySuite {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  private readonly structure = new THREE.Group();
  private readonly machines = new THREE.Group();
  private modelKey = '';

  private readonly room: 'power' | 'server';

  constructor(room: 'power' | 'server' = 'power') {
    this.room = room;
    this.group.name = room === 'power' ? 'Power & Water Room' : 'Internet & Server Room';
    this.group.add(this.structure, this.machines);
  }

  unloadVisual(): void {
    this.structure.clear();
    this.machines.clear();
    this.modelKey = '';
  }

  move(area: WorldBounds | undefined, count = 1, tanks = 0, annex = false): void {
    this.group.visible = !!area;
    this.obstacles.length = 0;
    if (!area) return;
    this.group.position.set(annex ? area.maxX : area.minX, 0, area.minZ);
    this.group.rotation.y = annex ? -Math.PI / 2 : 0;
    this.disposeMeshes(this.structure);
    const depth = annex ? area.maxX - area.minX : area.maxZ - area.minZ;
    const width = annex ? area.maxZ - area.minZ : area.maxX - area.minX;
    const center = width / 2;
    const wall = new THREE.MeshStandardMaterial({ color: 0x3b3e50 });
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const trim = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
    const box = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      this.structure.add(mesh);
    };
    const solid = (x: number, z: number, w: number, d: number) => this.obstacles.push({
      id: (this.room === 'power' ? UTILITY_SUITE_ID : SERVER_ROOM_ID) + '-' + this.obstacles.length, type: 'wall',
      minX: annex ? area.maxX - z - d / 2 : area.minX + x - w / 2,
      maxX: annex ? area.maxX - z + d / 2 : area.minX + x + w / 2,
      minZ: annex ? area.minZ + x - w / 2 : area.minZ + z - d / 2,
      maxZ: annex ? area.minZ + x + w / 2 : area.minZ + z + d / 2,
    });
    const partition = (x: number, z: number, w: number, d: number, height = WALL_HEIGHT) => {
      const alongX = w > d;
      const faceWidth = alongX ? w - .024 : w + .02, faceDepth = alongX ? d + .02 : d - .024;
      box(wall, x, height / 2, z, w, height, d);
      box(cladding, x, height * .49, z, faceWidth, height * .29, faceDepth);
      box(trim, x, height - .1, z, faceWidth, .024, faceDepth);
      solid(x, z, w, d);
    };
    const sideLength = depth - WALL_THICKNESS * 2;
    if (!annex) partition(.08, depth / 2, WALL_THICKNESS, sideLength);
    if (!annex || this.room === 'server') partition(width - .08, depth / 2, WALL_THICKNESS, sideLength,
      annex ? SERVICE_ROOM_LOW_WALL_HEIGHT : WALL_HEIGHT);
    if (!annex || NETWORK_ENABLED) partition(center, .08, width, WALL_THICKNESS, annex ? SERVICE_ROOM_LOW_WALL_HEIGHT : WALL_HEIGHT);
    if (!annex) {
      const doorZ = depth - .08;
      const opening = 1.72;
      const clearance = 2.1;
      const section = (width - opening) / 2;
      partition(section / 2, doorZ, section, WALL_THICKNESS);
      partition(width - section / 2, doorZ, section, WALL_THICKNESS);
      const lintel = WALL_HEIGHT - clearance;
      box(wall, center, clearance + lintel / 2, doorZ, opening, lintel, WALL_THICKNESS);
      box(trim, center, WALL_HEIGHT - .1, doorZ, opening, .024, WALL_THICKNESS + .02);
      const sign = loungeArtwork(opening, .18, (ctx, aspect) => {
        ctx.fillStyle = '#142737'; ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#a5ffde'; ctx.font = '900 254px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        drawFittedText(ctx, aspect, this.room === 'power' ? 'POWER & WATER' : 'INTERNET & SERVER', 256, 265, 475);
      });
      sign.position.set(center, clearance + .09, doorZ + .095);
      this.structure.add(sign);
    }
    if (this.room === 'power') for (let index = 0; index < count; index++) {
      const slot = generatorSlot(index);
      solid(slot.x, slot.z, 1.66, .96);
    }
    if (this.room === 'power') {
      for (let index = 0; index < tanks; index++) {
        const slot = tankSlot(index);
        solid(slot.x, slot.z, .88, .9);
      }
      const waterOutline = new THREE.MeshBasicMaterial({ color: 0x75c8df });
      const near = .42, far = depth - .56;
      const left = 3.82, right = width - .42;
      for (const x of [left, right]) box(waterOutline, x, .014, (near + far) / 2, .024, .012, far - near);
      for (const z of [near, far]) box(waterOutline, (left + right) / 2, .014, z, right - left, .012, .024);
      const waterLabel = loungeArtwork(.88, .23, (ctx, aspect) => {
        ctx.fillStyle = '#153b4d'; ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#c0f3ff'; ctx.font = '850 246px system-ui';
        ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        drawFittedText(ctx, aspect, 'WATER', 256, 265, 450);
      });
      waterLabel.position.set((left + right) / 2, .021, far - .30);
      waterLabel.rotation.x = -Math.PI / 2;
      this.structure.add(waterLabel);
    } else {
      for (const [kind, total] of [['server', count], ['network', tanks]] as const) {
        for (let index = 0; index < total; index++) {
          const slot = networkSlot(kind, index);
          solid(slot.x, slot.z, 1.2, .8);
        }
      }
    }
    const target = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({ visible: false }));
    target.rotation.x = -Math.PI / 2;
    target.position.set(center, .01, depth / 2);
    this.structure.add(target);
  }

  update(providers: InfrastructureProvider[]): void {
    if (this.room === 'server') {
      const devices = providers.filter(item => item.kind === 'network' || item.kind === 'server');
      const key = devices.map(item => item.id + ':' + item.tier).join('|');
      if (key === this.modelKey) return;
      this.modelKey = key;
      this.disposeMeshes(this.machines);
      const slots = { network: 0, server: 0 };
      for (const device of devices) {
        if (device.kind !== 'network' && device.kind !== 'server') continue;
        const model = buildNetworkEquipment(device.kind, device.tier);
        const slot = networkSlot(device.kind, slots[device.kind]++);
        model.position.set(slot.x, 0, slot.z);
        model.rotation.y = Math.PI;
        this.machines.add(model);
      }
      return;
    }
    const generators = providers.filter(item => item.kind === 'generator');
    const tanks = providers.filter(item => item.kind === 'waterTank');
    const key = [...generators, ...tanks].map(item => item.id + ':' + item.tier + ':' + (item.condition > 0)).join('|');
    if (key === this.modelKey) return;
    this.modelKey = key;
    this.disposeMeshes(this.machines);
    for (const [index, generator] of generators.entries()) {
      const model = buildGeneratorModel(generator.tier, generator.condition > 0);
      const slot = generatorSlot(index);
      model.position.set(slot.x, 0, slot.z);
      model.rotation.y = Math.PI;
      this.machines.add(model);
    }
    for (const [index, tank] of tanks.entries()) {
      const model = buildWaterTank(tank.tier);
      const slot = tankSlot(index);
      model.position.set(slot.x, 0, slot.z);
      model.rotation.y = Math.PI;
      this.machines.add(model);
    }
  }

  private disposeMeshes(group: THREE.Group): void {
    const materials = new Set<THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>();
    group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      materials.add(node.material);
    });
    for (const material of materials) {
      material.map?.dispose();
      material.dispose();
    }
    group.clear();
  }
}
