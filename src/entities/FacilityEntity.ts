import { FOOD_SUPPLY_UNIT_PRICE, foodUnitsPerSale, vendingTier, type VendingProduct } from '../data/vending.ts';
import { drinkWaterPerSale } from '../systems/GameZoneWater.ts';
import * as THREE from 'three';
import { buildVRRoom, VR_BELT_CENTER_Z, VR_EQUIPMENT, VR_ROOM_PRICES, VR_SESSION_PRICES } from '../data/VRRoom.ts';
import { AssetManager } from '../services/AssetManager.ts';
import { loungeArtwork } from '../services/LoungeArtwork.ts';

import { FACILITY_LAYOUTS, type FacilityType } from '../data/facility-layout.ts';
export type { FacilityType } from '../data/facility-layout.ts';

export interface FacilityTier {
  level: number;
  name: string;
  price: number;
  model: string;
  perkDescription: string;
  reputationBonus: number;
  pricePerUse?: number;
  rotationOffset?: number;
  yOffset?: number;
}

export const SOFA_TIERS: FacilityTier[] = [
  {
    level: 1,
    name: 'Compact Lobby Bench',
    price: 180,
    model: '/assets/models/furniture/sofas/sofa_lvl1.glb',
    perkDescription: 'Simple waiting bench for lounge visitors.',
    reputationBonus: 8,
    rotationOffset: 0
  },
  {
    level: 2,
    name: 'Modern 2-Seat Sofa',
    price: 380,
    model: '/assets/models/furniture/sofas/sofa_lvl2.glb',
    perkDescription: 'Plush cushions improve customer patience and comfort.',
    reputationBonus: 18,
    rotationOffset: 0
  },
  {
    level: 3,
    name: 'Executive Leather Couch',
    price: 750,
    model: '/assets/models/furniture/sofas/sofa_lvl3.glb',
    perkDescription: 'Supple leather seating with deep cushions.',
    reputationBonus: 32,
    rotationOffset: 0
  },
  {
    level: 4,
    name: 'VIP Sectional Lounge',
    price: 1500,
    model: '/assets/models/furniture/sofas/sofa_lvl4.glb',
    perkDescription: 'Spacious sectional sofa with built-in USB ports. Maximum comfort!',
    reputationBonus: 55,
    rotationOffset: 0
  }
];

export const VENDING_TIERS: FacilityTier[] = [
  {
    level: 1,
    name: 'Soda Vending Machine',
    price: 350,
    model: 'builtin:facility-vending-1',
    perkDescription: 'Cold sodas and water bottles for thirsty players.',
    pricePerUse: 15,
    reputationBonus: 5,
    rotationOffset: 0
  },
  {
    level: 2,
    name: 'Snack & Energy Drink Vendor',
    price: 750,
    model: 'builtin:facility-vending-2',
    perkDescription: 'Energy drinks and chips fuel late-night gaming sessions.',
    pricePerUse: 35,
    reputationBonus: 15,
    rotationOffset: 0
  },
  {
    level: 3,
    name: 'Hot Coffee & Meal Vendor',
    price: 1500,
    model: 'builtin:facility-vending-3',
    perkDescription: 'Fresh espresso and noodle bowls for marathon gamers.',
    pricePerUse: 70,
    reputationBonus: 30,
    rotationOffset: 0
  },
  {
    level: 4,
    name: 'Gamer Fuel Smart Mart',
    price: 2800,
    model: 'builtin:facility-vending-4',
    perkDescription: 'Robotic automated snack vendor with touch-screen ordering.',
    pricePerUse: 130,
    reputationBonus: 55,
    rotationOffset: 0
  },
  {
    level: 5,
    name: 'Fusion Market Kiosk',
    price: 5200,
    model: 'builtin:facility-vending-5',
    perkDescription: 'A flagship market with chilled drinks, warm food and contactless ordering.',
    pricePerUse: 210,
    reputationBonus: 85
  }
];

export const ARCADE_TIERS: FacilityTier[] = [
  {
    level: 1,
    name: 'Classic Retro Arcade',
    price: 450,
    model: 'builtin:facility-arcade-1',
    perkDescription: '8-bit retro gaming cabinet with joystick controls.',
    pricePerUse: 20,
    reputationBonus: 12,
    rotationOffset: 0
  },
  {
    level: 2,
    name: 'Deluxe Fighting Arcade',
    price: 900,
    model: 'builtin:facility-arcade-2',
    perkDescription: 'Dual-player fighting cabinet with high-def CRT and stereo sound.',
    pricePerUse: 45,
    reputationBonus: 25,
    rotationOffset: 0
  },
  {
    level: 3,
    name: 'Neon Arcade Cabinet',
    price: 1800,
    model: 'builtin:facility-arcade-3',
    perkDescription: 'Low joystick and button deck beneath a neon marquee.',
    pricePerUse: 85,
    reputationBonus: 45,
    rotationOffset: 0
  },
  {
    level: 4,
    name: 'Seated Racing Simulator',
    price: 3600,
    model: 'builtin:facility-arcade-4',
    perkDescription: 'Take the racing seat and steer on the widescreen racing simulator.',
    pricePerUse: 180,
    reputationBonus: 80,
    rotationOffset: 0
  },
  {
    level: 5,
    name: 'Velocity Racing Cockpit',
    price: 6750,
    model: 'builtin:facility-arcade-5',
    perkDescription: 'A premium bucket-seat simulator with a wraparound display and illuminated controls.',
    pricePerUse: 285,
    reputationBonus: 115
  }
];

const VR_TIERS: FacilityTier[] = ['Starter VR Booth', 'VR Studio', 'Immersion Pod', 'Haptic Studio', 'VR Arena']
  .map((name, index) => ({ level: index + 1, name, price: VR_ROOM_PRICES[index], model: 'builtin:vr-room',
    perkDescription: `Premium VR sessions earn $${VR_SESSION_PRICES[index]} before equipment bonuses.`,
    pricePerUse: VR_SESSION_PRICES[index], reputationBonus: 8 + index * 4 }));

export class FacilityEntity {
  public powerAvailable = true;
  public waterAvailable = true;
  public drawDrinkWater?: (litres: number) => boolean;
  public readonly id: string;
  public readonly type: FacilityType;
  public group: THREE.Group = new THREE.Group();
  public gridX: number;
  public gridZ: number;
  public rotationIndex: number = 0;

  private vrCleanupUntil = 0;
  public get isCleaningVR(): boolean { return this.type === 'vr' && performance.now() < this.vrCleanupUntil; }
  public vrEquipment: number[] = VR_EQUIPMENT.map(() => 1);
  public vrWing = false;

  public get vrCleanupSeconds(): number { return 3 - (this.vrEquipment[4] - 1) * .5; }
  public get vrSatisfaction(): number { return (this.vrEquipment[5] - 1) * 3 + (this.vrEquipment[6] - 1) * 2; }
  public get payment(): number {
    const base = this.currentTier.pricePerUse ?? 0;
    if (this.type === 'vending' && this.vendingProduct === 'food') return 12 + (this.currentTier.level - 1) * 5;
    if (this.type !== 'vr') return base;
    const [headset, sensors, controllers] = this.vrEquipment;
    return base + (headset - 1) * 10 + (sensors - 1) * 6 + (controllers - 1) * 8;
  }
  public upgradeVRComponent(index: number, spend: (amount: number) => boolean): boolean {
    const component = VR_EQUIPMENT[index];
    const level = this.vrEquipment[index];
    if (this.type !== 'vr' || !component || level >= 5 || this.isUpgrading || this.serviceOwner || !this.group.visible) return false;
    if (!spend(component.price * level)) return false;
    this.vrEquipment[index]++;
    this.setModel(buildVRRoom(this.currentTier.level, this.vrEquipment), this.currentTier);
    return true;
  }

  public currentTier: FacilityTier;
  private mesh?: THREE.Group;
  private selectionRing?: THREE.Mesh;
  public isSelected: boolean = false;
  public isUpgrading = false;
  public reservedBy?: string;
  public serviceOwner?: string;
  public inUse = false;
  public salesSinceRefill = 0;
  private reservedFood?: { units: number; payment: number };
  public playsSinceService = 0;
  public get vendingSpec() { return vendingTier(this.currentTier.level); }
  public get capacity() { return this.vendingSpec.stock; }
  public get stockUnitsPerSale(): number { return this.vendingProduct === 'food' ? foodUnitsPerSale(this.currentTier.level) : 1; }
  public get servingsAvailable(): number { return Math.floor(this.stock / this.stockUnitsPerSale); }
  public get needsRestock(): boolean { return this.type === 'vending' && this.stock <= this.stockUnitsPerSale; }
  public get supplyPrice(): number {
    return this.vendingProduct === 'food' ? FOOD_SUPPLY_UNIT_PRICE : Math.max(1, Math.floor(this.payment * .24));
  }
  public restock(cash: number, charge: (amount: number) => boolean): boolean {
    const units = Math.min(this.salesSinceRefill, Math.floor(cash / this.supplyPrice));
    if (units <= 0 || !charge(units * this.supplyPrice)) return false;
    this.salesSinceRefill -= units;
    return true;
  }
  public get stock() { return this.capacity - this.salesSinceRefill; }
  public get needsService() { return this.type === 'arcade' ? this.playsSinceService >= 3 : this.type === 'vending' && this.playsSinceService >= 100; }
  public prepareUpgradePlacement?: (tier: FacilityTier) => (() => void) | undefined;
  public onLayoutChanged?: () => void;
  public pickApproach?: (options: THREE.Vector3[]) => THREE.Vector3 | undefined;

  public get layout() { return FACILITY_LAYOUTS[this.type][this.currentTier.level - 1]; }

  public getApproachPosition(): THREE.Vector3 {
    const [x, z] = this.layout.entry;
    const primary = this.group.localToWorld(new THREE.Vector3(x, 0, z));
    if (!this.layout.oppositeEntry || !this.pickApproach) return primary;
    const opposite = this.group.localToWorld(new THREE.Vector3(-x, 0, z));
    return this.pickApproach([primary, opposite]) ?? primary;
  }

  public getUsePosition(): THREE.Vector3 {
    const seat = this.layout.seat;
    if (this.type === 'vr') return this.group.localToWorld(new THREE.Vector3(0, 0, VR_BELT_CENTER_Z));
    return seat ? this.group.localToWorld(new THREE.Vector3(seat[0], 0, seat[2])) : this.getApproachPosition();
  }

  public reserve(customerId: string): boolean {
    if (!this.powerAvailable || this.isCleaningVR || (this.type === 'vending' && ((this.vendingProduct === 'drink' && !this.waterAvailable) || this.servingsAvailable === 0)) || this.needsService || this.serviceOwner || this.reservedBy || this.isUpgrading || !this.group.visible) return false;
    this.reservedBy = customerId;
    if (this.type === 'vending' && this.vendingProduct === 'food') {
      this.reservedFood = { units: this.stockUnitsPerSale, payment: this.payment };
    }
    return true;
  }

  public completeUse(customerId: string): number {
    if (this.reservedBy !== customerId || !this.inUse || !this.group.visible) return 0;
    const units = this.reservedFood?.units ?? this.stockUnitsPerSale;
    const payment = this.reservedFood?.payment ?? this.payment;
    if (this.type === 'vending') {
      if (!this.powerAvailable || this.stock < units) return 0;
      if (this.vendingProduct === 'drink' && (!this.waterAvailable ||
        this.drawDrinkWater?.(drinkWaterPerSale(this.currentTier.level)) === false)) return 0;
    }
    this.inUse = false;
    if (this.type === 'vending') { this.salesSinceRefill += units; this.playsSinceService++; }
    this.reservedFood = undefined;
    if (this.type === 'arcade') this.playsSinceService++;
    if (this.type === 'vr') this.vrCleanupUntil = performance.now() + this.vrCleanupSeconds * 1000;
    return payment;
  }

  public animateVRTreadmill(distance: number): void {
    const indicator = this.mesh?.getObjectByName('VR motion indicator');
    if (indicator) indicator.rotation.y = distance * 1.5;
  }

  public release(customerId: string): void {
    if (this.reservedBy !== customerId) return;
    this.inUse = false;
    this.reservedBy = undefined;
    this.reservedFood = undefined;
  }

  public readonly vendingProduct: VendingProduct;

  constructor(
    id: string,
    type: FacilityType,
    gridX: number,
    gridZ: number,
    rotationIndex: number = 0,
    initialLevel: number = 1,
    vendingProduct: VendingProduct = 'drink'
  ) {
    this.id = id;
    this.type = type;
    this.vendingProduct = vendingProduct;
    this.gridX = gridX;
    this.gridZ = gridZ;
    this.rotationIndex = rotationIndex;
    this.group.name = `Facility_${id}`;
    this.group.userData.facility = this;
    this.group.rotation.y = rotationIndex * (Math.PI / 2);

    const tiers = this.getTiers();
    const tier = tiers.find((t) => t.level === initialLevel) || tiers[0];
    this.currentTier = tier;
  }

  public getTiers(): FacilityTier[] {
    switch (this.type) {
      case 'sofa':
        return SOFA_TIERS;
      case 'vending':
        return VENDING_TIERS;
      case 'arcade':
        return ARCADE_TIERS;
      case 'vr':
        return VR_TIERS;
    }
  }

  public getThemeColorHex(): number {
    switch (this.type) {
      case 'sofa':
        return 0xf59e0b; // Amber
      case 'vending':
        return 0x10b981; // Emerald
      case 'arcade':
        return 0x8b5cf6; // Purple
      case 'vr':
        return 0x43e5d1;
    }
  }

  public async build() {
    await this.applyTierModel(this.currentTier);

    if (this.type === 'sofa') {
      const rug = loungeArtwork(2.85, 2.15, (ctx) => {
        ctx.fillStyle = '#49404a';
        ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#a38679';
        ctx.lineWidth = 4;
        ctx.strokeRect(16, 16, 480, 480);
        ctx.strokeRect(26, 26, 460, 460);
        for (let y = 68; y <= 444; y += 47) {
          for (let x = 68; x <= 444; x += 47) {
            ctx.beginPath();
            ctx.moveTo(x - 20, y);
            ctx.lineTo(x, y - 20);
            ctx.lineTo(x + 20, y);
            ctx.lineTo(x, y + 20);
            ctx.closePath();
            ctx.stroke();
          }
        }
      });
      rug.name = 'Waiting area rug';
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(0, .028, .2);
      this.group.add(rug);
    }

    // Selection ring
    const radius = this.type === 'sofa' ? 1.35 : 0.85;
    const ringGeo = new THREE.RingGeometry(radius, radius + 0.12, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.getThemeColorHex(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.position.y = this.type === 'sofa' ? .035 : .02;
    this.group.add(this.selectionRing);
  }

  private modelPath(tier: FacilityTier): string {
    return this.type === 'vending' && this.vendingProduct === 'food' ? `builtin:facility-food-${tier.level}` : tier.model;
  }

  private async applyTierModel(tier: FacilityTier) {
    const model = this.type === 'vr' ? buildVRRoom(tier.level, this.vrEquipment) : await AssetManager.getInstance().loadRequiredModel(this.modelPath(tier));
    this.setModel(model, tier);
  }

  private setModel(model: THREE.Group, tier: FacilityTier): void {
    if (this.mesh) {
      if (this.type === 'vr') this.disposeVRModel();
      else this.group.remove(this.mesh);
    }
    this.mesh = model;
    this.mesh.position.set(0, tier.yOffset ?? 0, 0);
    this.mesh.rotation.y = tier.rotationOffset ?? 0;
    this.mesh.userData.facility = this;
    this.mesh.traverse((child) => {
      child.userData.facility = this;
    });
    this.group.add(this.mesh);
  }

  public disposeVRModel(): void {
    if (this.type !== 'vr' || !this.mesh) return;
    const materials = new Set<THREE.Material>();
    this.mesh.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      materials.add(child.material);
    });
    for (const material of materials) {
      if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
    this.mesh.removeFromParent();
    this.mesh = undefined;
  }

  public setSelected(selected: boolean) {
    this.isSelected = selected;
    if (this.selectionRing) {
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      mat.opacity = selected ? 0.9 : 0.0;
    }
  }

  public async upgrade(nextTier: FacilityTier, beforeCommit: () => boolean = () => true): Promise<void> {
    if (this.serviceOwner) throw new Error('Wait for the employee to finish servicing the machine.');
    if (this.isUpgrading || !this.group.visible || nextTier.level !== this.currentTier.level + 1) throw new Error('This upgrade is no longer available.');
    this.isUpgrading = true;
    try {
      const model = this.type === 'vr' ? buildVRRoom(nextTier.level, this.vrEquipment) : await AssetManager.getInstance().loadRequiredModel(this.modelPath(nextTier));
      model.position.set(0, nextTier.yOffset ?? 0, 0);
      model.rotation.y = nextTier.rotationOffset ?? 0;
      model.traverse((child) => { child.userData.facility = this; });
      const reposition = this.prepareUpgradePlacement?.(nextTier);
      if (!beforeCommit()) throw new Error('Not enough cash.');
      reposition?.();
      if (this.type === 'vending') this.salesSinceRefill = vendingTier(nextTier.level).stock - this.stock;
      this.currentTier = nextTier;
      this.setModel(model, nextTier);
      this.onLayoutChanged?.();
    } finally { this.isUpgrading = false; }
  }
}
