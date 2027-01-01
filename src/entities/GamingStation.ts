import { premiumModel } from './PremiumModels.ts';
import type { PremiumStation } from '../data/PremiumStation.ts';
import { COMPONENTS, STOCK, stationStats, type InstalledParts } from '../data/EquipmentBalance.ts';
import { PC_SESSIONS_BEFORE_SERVICE } from '../data/simulation.ts';
import * as THREE from 'three';
import { AssetManager } from '../services/AssetManager.ts';
import { CHAIR_ENTRY_SIDE, CHAIR_ENTRY_FORWARD } from '../data/simulation.ts';
import { pcUpgrades, type PCUpgrade } from '../data/pc-upgrades.ts';
import { chairUpgrades, type ChairUpgrade } from '../data/chair-upgrades.ts';
import { monitorUpgrades, type MonitorUpgrade } from '../data/monitor-upgrades.ts';
import { deskUpgrades, type DeskUpgrade } from '../data/desk-upgrades.ts';
import {
  keyboardUpgrades,
  mouseUpgrades,
  speakerUpgrades,
  headphoneUpgrades,
  type PeripheralUpgrade
} from '../data/peripheral-upgrades.ts';

import { DESK_SURFACES, CHAIR_DIMS, MONITOR_DIMS, KEYBOARD_DIMS, MOUSE_DIMS, PC_DIMS, SPEAKER_DIMS } from '../data/station-dimensions.ts';
export { DESK_SURFACES, CHAIR_DIMS, KEYBOARD_DIMS, MOUSE_DIMS } from '../data/station-dimensions.ts';

export class GamingStation {
  public premium?: PremiumStation;
  private premiumGroup?: THREE.Group;

  public refreshPremium(): void {
    if (!this.premium) return;
    const { levels, kind } = this.premium;
    const tier = (index: number) => Math.min(4, levels[index] ?? 1) - 1;
    this.currentPC = pcUpgrades[tier(0)];
    this.currentMonitor = monitorUpgrades[tier(1)];
    this.currentChair = chairUpgrades[tier(2)];
    this.currentDesk = deskUpgrades[tier(3)];
    this.currentKeyboard = keyboardUpgrades[tier(4)];
    this.currentMouse = mouseUpgrades[tier(5)];
    this.currentSpeaker = speakerUpgrades[tier(6)];
    this.currentHeadphones = headphoneUpgrades[tier(7)];
    this.computedChairZ = kind === 'console' ? 1.08 : .84;
    if (this.premiumGroup) {
      this.group.remove(this.premiumGroup);
      this.premiumGroup.traverse(child => { if (child instanceof THREE.InstancedMesh) child.dispose(); });
    }
    this.premiumGroup = premiumModel(this.premium);
    this.group.add(this.premiumGroup);
  }

  public powerAvailable = true;
  public neighborhoodSatisfactionBonus = 0;
  public isUpgrading = false;
  public serviceOwner?: string;
  public accessIssue = '';
  public getTechnicianMultiplier: () => number = () => 1;
  public prepareUpgradePlacement?: (chairLevel: number, deskLevel: number) => (() => void) | undefined;
  public onLayoutChanged?: () => void;
  public readonly id: string;
  public group: THREE.Group = new THREE.Group();
  public gridX: number;
  public gridZ: number;
  public rotationIndex: number = 0; // 0, 1, 2, 3 (0, 90, 180, 270 deg)

  // Current Upgrade Tiers
  public currentPC: PCUpgrade = pcUpgrades[0];
  public currentChair: ChairUpgrade = chairUpgrades[0];
  public currentMonitor: MonitorUpgrade = monitorUpgrades[0];
  public currentDesk: DeskUpgrade = deskUpgrades[0];
  public currentKeyboard: PeripheralUpgrade = keyboardUpgrades[0];
  public currentMouse: PeripheralUpgrade = mouseUpgrades[0];
  public currentSpeaker: PeripheralUpgrade = speakerUpgrades[0];
  public currentHeadphones: PeripheralUpgrade = headphoneUpgrades[0];

  // Component Model References
  private deskMesh?: THREE.Group;
  private chairMesh?: THREE.Group;
  private pcMesh?: THREE.Group;
  private monitorMesh?: THREE.Group;
  private keyboardMesh?: THREE.Group;
  private mouseMesh?: THREE.Group;
  private speakerMesh?: THREE.Group;
  private headphonesMesh?: THREE.Group;

  // Dynamically computed physical layout state
  public computedChairZ: number = 0.66;

  // Selection & Highlight ring
  public sessionsSinceService = 0;
  public get needsService() { return this.sessionsSinceService >= PC_SESSIONS_BEFORE_SERVICE; }
  private selectionRing?: THREE.Mesh;
  public isSelected: boolean = false;

  // Station status
  public tournamentReserved = false;
  public isOccupied: boolean = false;
  public currentGamerId?: string;

  constructor(id: string, gridX: number, gridZ: number, rotationIndex: number = 0) {
    this.id = id;
    this.gridX = gridX;
    this.gridZ = gridZ;
    this.rotationIndex = rotationIndex;
    this.group.name = `Station_${id}`;
    this.group.rotation.y = rotationIndex * (Math.PI / 2);
  }

  public async loadTiers(
    pcLvl: number,
    chairLvl: number,
    monitorLvl: number,
    deskLvl: number,
    kbLvl: number,
    mouseLvl: number,
    speakerLvl: number,
    headphoneLvl = 1
  ) {
    this.currentPC = pcUpgrades.find((u) => u.level === pcLvl) || pcUpgrades[0];
    this.currentChair = chairUpgrades.find((u) => u.level === chairLvl) || chairUpgrades[0];
    this.currentMonitor = monitorUpgrades.find((u) => u.level === monitorLvl) || monitorUpgrades[0];
    this.currentDesk = deskUpgrades.find((u) => u.level === deskLvl) || deskUpgrades[0];
    this.currentKeyboard = keyboardUpgrades.find((u) => u.level === kbLvl) || keyboardUpgrades[0];
    this.currentMouse = mouseUpgrades.find((u) => u.level === mouseLvl) || mouseUpgrades[0];
    this.currentSpeaker = speakerUpgrades.find((u) => u.level === speakerLvl) || speakerUpgrades[0];
    this.currentHeadphones = headphoneUpgrades.find((u) => u.level === headphoneLvl) || headphoneUpgrades[0];
    await this.build();
  }

  /**
   * Recalculates exact physical positions ensuring EVERY object sits completely
   * on the tabletop surface without overhang or floating.
   */
  public updateLayout() {
    const desk = DESK_SURFACES[this.currentDesk.level] || DESK_SURFACES[1];
    const chair = CHAIR_DIMS[this.currentChair.level] || CHAIR_DIMS[1];
    const monitor = MONITOR_DIMS[this.currentMonitor.level] || MONITOR_DIMS[1];
    const kb = KEYBOARD_DIMS[this.currentKeyboard.level] || KEYBOARD_DIMS[1];
    const mouse = MOUSE_DIMS[this.currentMouse.level] || MOUSE_DIMS[1];
    const pc = PC_DIMS[this.currentPC.level] || PC_DIMS[1];
    const spk = SPEAKER_DIMS[this.currentSpeaker.level] || SPEAKER_DIMS[1];

    const deskTopY = desk.surfaceY; // 0.720m tabletop surface

    // 1. Desk: Origin at (0, 0, 0)
    if (this.deskMesh) {
      this.deskMesh.position.set(0, 0, 0);
    }

    // 2. Keyboard:
    // Placed comfortably on the desk surface with a safe margin from the front edge.
    // Guaranteed to stay 100% on the table with no overhang.
    const wristMargin = 0.05;
    const kbZ = desk.frontZ - wristMargin - kb.d / 2;
    const kbX = -0.05; // Slightly left-aligned so typing cluster is centered
    if (this.keyboardMesh) {
      this.keyboardMesh.position.set(kbX, deskTopY, kbZ);
    }

    // 3. Mouse:
    // Placed on dedicated mousepad zone to the right of the keyboard.
    // Matches the keyboard depth (Z) so it never overhangs the front curved rim.
    const mouseGap = 0.08;
    const mouseX = kbX + kb.w / 2 + mouseGap + mouse.w / 2;
    const mouseZ = kbZ;
    if (this.mouseMesh) {
      this.mouseMesh.position.set(mouseX, deskTopY, mouseZ);
    }

    // 4. PC Tower (CPU):
    // Positioned safely on the right side of the desk surface towards the back.
    // Clamped strictly within maxRightX so it NEVER floats off the table.
    let pcX = Math.max(desk.rightX, mouseX + mouse.w / 2 + pc.w / 2 + 0.03);
    if (pcX + pc.w / 2 > desk.maxRightX) {
      pcX = desk.maxRightX - pc.w / 2;
    }
    const pcZ = desk.backZ + pc.d / 2 + .015;
    if (this.pcMesh) {
      this.pcMesh.position.set(pcX, deskTopY, pcZ);
    }

    // 5. Monitor:
    // Positioned centered (or offset if ultra-wide requires lateral clearance for PC)
    // Sits firmly on the desk surface behind the keyboard.
    let monX = 0;
    if (pcX - pc.w / 2 < monitor.w / 2 + 0.03) {
      monX = Math.min(0, pcX - pc.w / 2 - monitor.w / 2 - 0.03);
    }
    const monZ = desk.backZ + monitor.d / 2 + .02;
    if (this.monitorMesh) {
      this.monitorMesh.position.set(monX, deskTopY, monZ);
    }

    // 6. Speaker:
    // Placed on the left flank of the monitor, positioned forward so it stays firmly on the desk surface.
    let spkX = monX - (monitor.w / 2 + spk.w / 2 + 0.04);
    const minSpkX = -desk.maxRightX + spk.w / 2 + 0.03;
    spkX = Math.max(spkX, minSpkX);
    // Move speaker forward (+Z direction) so it never hangs off the curved rear edge
    const spkZ = .015;
    if (this.speakerMesh) {
      this.speakerMesh.position.set(spkX, deskTopY, spkZ);
    }
    if (this.headphonesMesh) {
      this.headphonesMesh.position.set(-desk.maxRightX + .13, deskTopY, desk.frontZ - .105);
    }

    // 7. Chair:
    // Distance from table calculated from the table's front edge and chair depth.
    // Sits pulled up to the desk so front of seat is naturally positioned for the gamer.
    const seatGap = 0.03;
    const chairZ = desk.frontZ + seatGap + chair.d / 2;
    this.computedChairZ = chairZ;
    if (this.chairMesh) {
      this.chairMesh.position.set(0, 0, chairZ);
    }

    // 8. Update Selection Highlight Ring
    this.updateSelectionRing(desk.maxRightX * 2, chairZ, chair.d);
  }

  private updateSelectionRing(deskW: number, chairZ: number, chairD: number) {
    if (this.selectionRing) {
      this.group.remove(this.selectionRing);
      this.selectionRing.geometry.dispose();
      (this.selectionRing.material as THREE.Material).dispose();
    }
    const stationRadius = Math.max(deskW / 2 + 0.15, (chairZ + chairD / 2) * 0.72);
    const ringGeo = new THREE.RingGeometry(stationRadius, stationRadius + 0.08, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: this.isSelected ? 0.9 : 0.0
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.visible = this.isSelected;
    this.selectionRing.position.y = 0.02;
    this.group.add(this.selectionRing);
  }

  // Keep the transform and computed chair offsets used by navigation.
  unloadVisual(): void {
    this.group.clear();
    this.selectionRing = this.premiumGroup = undefined;
    this.chairMesh = this.deskMesh = this.pcMesh = this.monitorMesh = undefined;
    this.keyboardMesh = this.mouseMesh = this.speakerMesh = this.headphonesMesh = undefined;
  }

  async maxComponents(changes: Partial<GamingStation>, save: () => void) {
    if (this.isUpgrading || this.serviceOwner || this.tournamentReserved || this.isOccupied) throw new Error('Wait until the station is free.');
    this.isUpgrading = true;
    try {
      const models = [
        ['PC', 'pcMesh'], ['Monitor', 'monitorMesh'], ['Chair', 'chairMesh'], ['Desk', 'deskMesh'],
        ['Keyboard', 'keyboardMesh'], ['Mouse', 'mouseMesh'], ['Speaker', 'speakerMesh'], ['Headphones', 'headphonesMesh']
      ] as const;
      const loaded = await Promise.all(models.map(async ([key, field]) => {
        const tier = changes[`current${key}`];
        if (!tier) return;
        const mesh = await AssetManager.getInstance().loadRequiredModel(tier.model);
        return { field, mesh };
      }));
      if (this.serviceOwner || this.tournamentReserved || this.isOccupied) throw new Error('Station is busy.');
      if ((changes.currentChair || changes.currentDesk) && this.prepareUpgradePlacement?.(
        changes.currentChair?.level ?? this.currentChair.level, changes.currentDesk?.level ?? this.currentDesk.level)) {
        throw new Error('Make room for this larger station first.');
      }
      save();
      for (const entry of loaded) if (entry) {
        this[entry.field]?.removeFromParent();
        this[entry.field] = entry.mesh;
        this.group.add(entry.mesh);
      }
      this.updateLayout();
      this.onLayoutChanged?.();
    } finally { this.isUpgrading = false; }
  }

  public async build() {
    if (this.premium) return this.refreshPremium();
    const assetMgr = AssetManager.getInstance();

    this.deskMesh = await assetMgr.loadRequiredModel(this.currentDesk.model);
    this.group.add(this.deskMesh);

    this.chairMesh = await assetMgr.loadRequiredModel(this.currentChair.model);
    this.group.add(this.chairMesh);

    this.pcMesh = await assetMgr.loadRequiredModel(this.currentPC.model);
    this.group.add(this.pcMesh);

    this.monitorMesh = await assetMgr.loadRequiredModel(this.currentMonitor.model);
    this.group.add(this.monitorMesh);

    this.keyboardMesh = await assetMgr.loadRequiredModel(this.currentKeyboard.model);
    this.group.add(this.keyboardMesh);

    this.mouseMesh = await assetMgr.loadRequiredModel(this.currentMouse.model);
    this.group.add(this.mouseMesh);

    this.speakerMesh = await assetMgr.loadRequiredModel(this.currentSpeaker.model);
    this.group.add(this.speakerMesh);
    this.headphonesMesh = await assetMgr.loadRequiredModel(this.currentHeadphones.model);
    this.group.add(this.headphonesMesh);

    this.updateLayout();
  }

  public setSelected(selected: boolean) {
    this.isSelected = selected;
    if (this.selectionRing) {
      const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
      this.selectionRing.visible = selected;
      mat.opacity = selected ? 0.9 : 0.0;
    }
  }

  private async swapComponent<T extends { level: number; model: string }>(tier: T, current: () => T,
    mesh: () => THREE.Group | undefined, apply: (tier: T, model: THREE.Group) => void,
    beforeCommit: () => boolean, preparePlacement?: () => (() => void) | undefined): Promise<void> {
    if (this.serviceOwner) throw new Error('Wait for the technician to finish this repair.');
    if (this.tournamentReserved) throw new Error('This PC is reserved for the tournament.');
    if (this.isUpgrading || !this.group.visible || tier.level !== current().level + 1) throw new Error('This upgrade is no longer available.');
    this.isUpgrading = true;
    try {
      const model = await AssetManager.getInstance().loadRequiredModel(tier.model);
      const reposition = preparePlacement?.();
      if (!beforeCommit()) throw new Error('Not enough cash.');
      reposition?.();
      const previous = mesh();
      if (previous) this.group.remove(previous);
      apply(tier, model);
      this.group.add(model);
      this.updateLayout();
      this.onLayoutChanged?.();
    } finally { this.isUpgrading = false; }
  }

  public async upgradePC(tier: PCUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentPC, () => this.pcMesh,
      (next, model) => { this.currentPC = next; this.pcMesh = model; }, beforeCommit);
  }

  public async upgradeChair(tier: ChairUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentChair, () => this.chairMesh,
      (next, model) => { this.currentChair = next; this.chairMesh = model; }, beforeCommit, () => this.prepareUpgradePlacement?.(tier.level, this.currentDesk.level));
  }

  public async upgradeMonitor(tier: MonitorUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentMonitor, () => this.monitorMesh,
      (next, model) => { this.currentMonitor = next; this.monitorMesh = model; }, beforeCommit);
  }

  public async upgradeDesk(tier: DeskUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentDesk, () => this.deskMesh,
      (next, model) => { this.currentDesk = next; this.deskMesh = model; }, beforeCommit, () => this.prepareUpgradePlacement?.(this.currentChair.level, tier.level));
  }

  public async upgradeKeyboard(tier: PeripheralUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentKeyboard, () => this.keyboardMesh,
      (next, model) => { this.currentKeyboard = next; this.keyboardMesh = model; }, beforeCommit);
  }

  public async upgradeMouse(tier: PeripheralUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentMouse, () => this.mouseMesh,
      (next, model) => { this.currentMouse = next; this.mouseMesh = model; }, beforeCommit);
  }

  public async upgradeSpeaker(tier: PeripheralUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentSpeaker, () => this.speakerMesh,
      (next, model) => { this.currentSpeaker = next; this.speakerMesh = model; }, beforeCommit);
  }

  public async upgradeHeadphones(tier: PeripheralUpgrade, beforeCommit: () => boolean = () => true): Promise<void> {
    await this.swapComponent(tier, () => this.currentHeadphones, () => this.headphonesMesh,
      (next, model) => { this.currentHeadphones = next; this.headphonesMesh = model; }, beforeCommit);
  }

  installedParts: InstalledParts = STOCK;
  private cached?: { key: number; parts: InstalledParts; stats: ReturnType<typeof stationStats> };

  componentLevels() {
    return this.premium?.levels.slice() ?? COMPONENTS.map(key => this[key].level);
  }

  get balance() {
    let key = this.premium ? (this.premium.kind === 'stream' ? 2 : 1) : 0;
    if (this.premium) for (const n of this.premium.levels) key = key * 6 + n;
    else for (const field of COMPONENTS) key = key * 6 + this[field].level;
    if (this.cached?.key !== key || this.cached.parts !== this.installedParts) {
      this.cached = { key, parts: this.installedParts,
        stats: stationStats(this.componentLevels(), this.installedParts, this.premium?.kind) };
    }
    return this.cached.stats;
  }

  public getHourlyRevenue(): number {
    return this.balance.hourly;
  }

  public getSatisfactionScore(preview?: number[]): number {
    const tier = (i: number) => Math.min(4, preview?.[i] ?? 1) - 1;
    const extra = preview ? stationStats(preview, this.installedParts, this.premium?.kind) : this.balance;
    const base = preview
      ? pcUpgrades[tier(0)].performance + monitorUpgrades[tier(1)].satisfactionBonus + chairUpgrades[tier(2)].comfort +
        keyboardUpgrades[tier(4)].bonus + mouseUpgrades[tier(5)].bonus + speakerUpgrades[tier(6)].bonus +
        headphoneUpgrades[tier(7)].bonus
      : this.currentPC.performance + this.currentMonitor.satisfactionBonus + this.currentChair.comfort +
        this.currentKeyboard.bonus + this.currentMouse.bonus + this.currentSpeaker.bonus + this.currentHeadphones.bonus;
    return Math.round(this.getTechnicianMultiplier() * (this.neighborhoodSatisfactionBonus + extra.satisfaction + base));
  }

  public getTechnicianPosition(): THREE.Vector3 {
    // Leave a reachable approach beside the chair when the desk is against the east wall.
    if (this.premium?.kind === 'stream') return this.group.localToWorld(new THREE.Vector3(1.2, 0, .6));
    const surface = DESK_SURFACES[this.currentDesk.level];
    return this.group.localToWorld(new THREE.Vector3(Math.max(.8, surface.maxRightX) + .36, 0, -.05));
  }

  public getApproachWorldPosition(): THREE.Vector3 {
    const chair = CHAIR_DIMS[this.currentChair.level];
    const local = new THREE.Vector3(0, 0, this.computedChairZ + (this.premium ? .32 : chair.d / 2) + .42);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
    return this.group.position.clone().add(local);
  }

  public getSeatingWorldPosition(): THREE.Vector3 {
    // World position where the customer sits (directly on chair cushion facing the desk)
    // Shift forward along Z (-0.08m towards desk) so the character's back does not clip out through the rear backrest.
    // Elevate along Y (+0.18m) so buttocks rest flush on top of the seat cushion rather than sinking through to the floor.
    const chairZ = this.computedChairZ - 0.08;
    const localSeat = new THREE.Vector3(0, 0.18, chairZ);
    localSeat.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y);
    return this.group.position.clone().add(localSeat);
  }

  public getEntryWorldPositions(): THREE.Vector3[] {
    return [-1, 1].map((side) => this.group.position.clone().add(new THREE.Vector3(side * CHAIR_ENTRY_SIDE, 0,
      this.computedChairZ + CHAIR_ENTRY_FORWARD).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.group.rotation.y)));
  }

  public update(time: number) {
    // Animate RGB glow when active
    if (this.isOccupied) {
      const pulse = 1.0 + Math.sin(time * 6) * 0.25;
      if (this.pcMesh) {
        this.pcMesh.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            if (mat && mat.emissive && mat.emissiveIntensity !== undefined) {
              mat.emissiveIntensity = pulse * 1.5;
            }
          }
        });
      }
    }
  }
}
