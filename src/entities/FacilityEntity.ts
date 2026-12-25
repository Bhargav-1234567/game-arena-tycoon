import type { EconomySystem } from '../systems/EconomySystem.ts';
import { recreationSlots } from '../data/Recreation.ts';
import { sessionPrice } from '../data/CustomerFlowBalance.ts';
import { buildRecreation } from './RecreationModels.ts';
import { buildChillSeat } from './ChillSeat.ts';
import { facilityHeat, facilityPrice, sessionPopularity, upgradePopularity } from '../data/EquipmentBalance.ts';
import { chillSeatName } from '../data/ChillLayout.ts';
import { FOOD_SUPPLY_UNIT_PRICE, foodUnitsPerSale, vendingTier, type VendingProduct } from '../data/vending.ts';
import { drinkWaterPerSale } from '../systems/GameZoneWater.ts';
import * as THREE from 'three';
import { buildVRRoom, VR_BELT_CENTER_Z, VR_EQUIPMENT, VR_ROOM_PRICES, VR_SESSION_PRICES } from '../data/VRRoom.ts';
import { AssetManager } from '../services/AssetManager.ts';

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
    perkDescription: `Premium VR sessions earn $${sessionPrice(VR_SESSION_PRICES[index], 'vr')} before equipment bonuses.`,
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
  rewards(tier = this.currentTier, equipment = this.vrEquipment) {
    const vr = this.type === 'vr' ? equipment : undefined;
    return {
      heat: facilityHeat(this.sport?.kind ?? this.type, tier.level, equipment),
      payment: this.sessionPayment(tier, vr),
      popularity: sessionPopularity([tier.level, ...(vr ?? [])]),
    };
  }
  private sessionPayment(tier: FacilityTier, vr?: number[]): number {
    const base = facilityPrice(tier.pricePerUse ?? 0, tier.level, this.type === 'vending' && this.vendingProduct === 'food', vr);
    return sessionPrice(base, this.sport?.kind ?? this.type);
  }
  get payment(): number {
    return this.sessionPayment(this.currentTier, this.type === 'vr' ? this.vrEquipment : undefined);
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
  get overviewModel(): THREE.Group | undefined {
    return this.mesh?.userData.overviewKey ? this.mesh : undefined;
  }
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

  get sport() { return recreationSlots.get(this.id); }
  partner?: string;
  private readonly arrived = new Set<string>();
  private readonly paid = new Set<string>();

  owns(id: string) { return id === this.reservedBy || id === this.partner; }

  arrive(id: string) {
    if (!this.owns(id)) return;
    this.arrived.add(id);
    this.inUse = !this.sport?.paired || this.arrived.size === 2;
  }

  animateGame(time: number) {
    this.mesh?.userData.animate?.(time);
  }

  public get layout() { return this.sport?.layout ?? FACILITY_LAYOUTS[this.type][this.currentTier.level - 1]; }

  public getApproachPosition(id?: string): THREE.Vector3 {
    const [x, z] = this.layout.entry;
    const primary = this.group.localToWorld(new THREE.Vector3(x, 0, id && this.partner === id ? -z : z));
    if (!this.layout.oppositeEntry || !this.pickApproach) return primary;
    const opposite = this.group.localToWorld(new THREE.Vector3(-x, 0, z));
    return this.pickApproach([primary, opposite]) ?? primary;
  }

  public getUsePosition(id?: string): THREE.Vector3 {
    const seat = this.layout.seat;
    if (this.type === 'vr') return this.group.localToWorld(new THREE.Vector3(0, 0, VR_BELT_CENTER_Z));
    return seat ? this.group.localToWorld(new THREE.Vector3(seat[0], 0, seat[2])) : this.getApproachPosition(id);
  }

  public reserve(customerId: string): boolean {
    if (!this.powerAvailable || this.isCleaningVR || (this.type === 'vending' && ((this.vendingProduct === 'drink' && !this.waterAvailable) || this.servingsAvailable === 0)) || this.needsService || this.serviceOwner || this.isUpgrading || !this.group.visible) return false;
    if (this.reservedBy) {
      if (!this.sport?.paired || this.partner || this.reservedBy === customerId || this.inUse) return false;
      this.partner = customerId;
      return true;
    }
    this.reservedBy = customerId;
    if (this.type === 'vending' && this.vendingProduct === 'food') {
      this.reservedFood = { units: this.stockUnitsPerSale, payment: this.payment };
    }
    return true;
  }

  public completeUse(customerId: string): number {
    if (!this.owns(customerId) || !this.inUse || !this.group.visible) return 0;
    if (this.sport?.paired) {
      if (this.paid.has(customerId)) return 0;
      this.paid.add(customerId);
      if (this.paid.size === 2) this.playsSinceService++;
      return this.payment;
    }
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
    if (!this.owns(customerId)) return;
    if (this.partner === customerId && !this.arrived.has(customerId)) {
      this.partner = undefined;
      return;
    }
    if (this.sport?.paired && this.paid.size === 1 && this.paid.has(customerId)) return;
    if (this.sport) this.animateGame(0);
    this.arrived.clear();
    this.paid.clear();
    this.partner = undefined;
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

  public get chillSeat() {
    return this.type === 'sofa' ? chillSeatName(this.gridX, this.gridZ) : undefined;
  }

  public getTiers(): FacilityTier[] {
    switch (this.type) {
      case 'sofa':
        return this.chillSeat ? SOFA_TIERS.map((tier, index) => ({
          ...tier, name: this.chillSeat + ' ' + ['I', 'II', 'III', 'IV'][index],
          perkDescription: ['A quiet spot for guests to rest.', 'Warm lamp and padded seating.',
            'A side table and refreshments.', 'A private booth with canopy lighting.'][index],
        })) : SOFA_TIERS;
      case 'vending':
        return VENDING_TIERS;
      case 'arcade':
        if (this.sport) {
          const { item, multiplier, paired, seconds } = this.sport;
          return ARCADE_TIERS.map((tier, i) => ({
            ...tier, name: ['Basic', 'Modern', 'Professional', 'Advanced', 'Futuristic'][i] + ' ' + item.name,
            price: Math.round(tier.price * multiplier),
            pricePerUse: Math.round((tier.pricePerUse ?? 0) * multiplier / (paired ? 2 : 1)),
            perkDescription: (paired ? 'Two players' : 'Solo') + ' · ' + seconds + ' seconds per game'
          }));
        }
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

  unloadVisual(): void {
    this.group.clear();
    this.selectionRing = this.mesh = undefined;
  }

  public async build() {
    await this.applyTierModel(this.currentTier);

    // Selection ring
    const radius = this.sport?.item.width === 1 ? .36 : this.type === 'sofa' ? 1.35 : .85;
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
    this.selectionRing.visible = this.isSelected;
    this.group.add(this.selectionRing);
  }

  private modelPath(tier: FacilityTier): string {
    return this.type === 'vending' && this.vendingProduct === 'food' ? `builtin:facility-food-${tier.level}` : tier.model;
  }

  private async loadTierModel(tier: FacilityTier) {
    if (this.sport) return buildRecreation(this.sport.kind, tier.level);
    if (this.chillSeat) return buildChillSeat(this.chillSeat, tier.level);
    if (this.type === 'vr') return buildVRRoom(tier.level, this.vrEquipment);
    return AssetManager.getInstance().loadRequiredModel(this.modelPath(tier));
  }

  private async applyTierModel(tier: FacilityTier) {
    const model = await this.loadTierModel(tier);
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
    if (this.type === 'vr') this.mesh.userData.overviewKey = 'vr-' + tier.level + '-' + this.vrEquipment.join('-');
    else if (this.sport) {
      this.mesh.userData.overviewKey = 'sport-' + model.name;
      const kind = this.sport.kind;
      this.mesh.userData.distantBody = () => buildRecreation(kind, tier.level, true).getObjectByName('Fixed cabinet');
    } else if (this.type === 'arcade' || this.type === 'vending') {
      this.mesh.userData.overviewKey = this.modelPath(tier);
    }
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
      this.selectionRing.visible = selected;
      mat.opacity = selected ? 0.9 : 0.0;
    }
  }

  async upgradeRecreation(next: FacilityTier, economy: EconomySystem, save: () => boolean) {
    if (!this.sport) throw new Error('Expected recreation equipment.');
    const previous = this.currentTier;
    const reputation = economy.reputation;
    await this.upgrade(next, () => {
      const committed = economy.purchaseAndSave(next.price, () => {
        this.currentTier = next;
        economy.reputation = Math.min(100, reputation + upgradePopularity(next.level));
        return save();
      });
      if (!committed) {
        this.currentTier = previous;
        economy.reputation = reputation;
        throw new Error('Upgrade could not be saved. No cash was spent.');
      }
      return true;
    });
  }

  public async maxFacility(save: () => void) {
    if (this.isUpgrading || this.serviceOwner || this.reservedBy || this.isCleaningVR) throw new Error('Wait until the equipment is free.');
    this.isUpgrading = true;
    try {
      const tier = this.getTiers().at(-1)!;
      const model = this.type === 'vr' ? buildVRRoom(tier.level, this.vrEquipment.map(() => 5)) : await this.loadTierModel(tier);
      if (this.prepareUpgradePlacement?.(tier)) throw new Error('Make room for this larger model first.');
      save();
      this.setModel(model, tier);
      this.onLayoutChanged?.();
    } finally { this.isUpgrading = false; }
  }

  public async upgrade(nextTier: FacilityTier, beforeCommit: () => boolean = () => true): Promise<void> {
    if (this.serviceOwner) throw new Error('Wait for the employee to finish servicing the machine.');
    if (this.sport && this.reservedBy) throw new Error('Wait for the current game to finish.');
    if (this.isUpgrading || !this.group.visible || nextTier.level > this.getTiers().length || nextTier.level !== this.currentTier.level + 1) throw new Error('This upgrade is no longer available.');
    this.isUpgrading = true;
    try {
      const model = await this.loadTierModel(nextTier);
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
