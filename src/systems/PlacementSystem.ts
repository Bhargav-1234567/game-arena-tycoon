import { premiumParts, type PremiumKind } from '../data/PremiumStation.ts';
import { chillSlots, isChillMachine, vrRefreshments } from '../data/ChillLayout.ts';
import { buildWallModel } from '../entities/BuildWallModel.ts';
import { recreationSlots } from '../data/Recreation.ts';
import { VR_ADDITIONAL_SYSTEM_PRICE, VR_MAX_SYSTEMS, VR_BAY_SIZE, VR_BAY_WIDTH, vrBaySlot, type VRLayout } from '../data/VRRoom.ts';
import { releasePremiumModels } from '../entities/PremiumModels.ts';
import { releaseRecreationModels } from '../entities/RecreationModels.ts';
import { VRWing, vrWingWalls } from './VRWing.ts';
import * as THREE from 'three';
import { entranceReachability } from './Navigation.ts';
import { GridSystem } from './GridSystem.ts';
import { EconomySystem } from './EconomySystem.ts';
import { AssetManager } from '../services/AssetManager.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { ParticleSystem } from '../services/ParticleSystem.ts';
import { type BuildableItem, BUILDABLE_ITEMS } from '../data/assets.ts';
import { GamingStation } from '../entities/GamingStation.ts';
import { ReceptionDesk } from '../entities/ReceptionDesk.ts';
import { FacilityEntity, type FacilityType } from '../entities/FacilityEntity.ts';
import type { GameSaveState } from '../services/SaveManager.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { circleOverlaps, geometryFor, overlaps, rotatedPoint, wallOffset } from './LayoutGeometry.ts';
import type { PlacementGeometry } from './LayoutGeometry.ts';
import { CUSTOMER_RADIUS, NAVIGATION_RADIUS } from '../data/simulation.ts';
import { MAX_RECEPTION_COUNTERS, NAVIGATION, RECEPTION_COUNTER_SPACING, STARTER_PC_ROW, WAITING_ROOM_BOUNDS, WAITING_SOFA, ZONED_STARTER_RECEPTION } from '../data/world-layout.ts';

export interface MovingItemContext {
  type: 'station' | 'facility' | 'object';
  station?: GamingStation;
  facility?: FacilityEntity;
  object?: THREE.Object3D;
  item: BuildableItem;
  originalGridX: number;
  originalGridZ: number;
  originalRotationIndex: number;
}

export class PlacementSystem {
  public collisionSystem: CollisionSystem;
  public layoutRevision = 0;
  private readonly vrWing: VRWing;
  private legacyVRWing: VRLayout = false;
  get usesLegacyVR(): boolean { return Boolean(this.legacyVRWing); }
  public validationMessage = '';
  public onValidationChanged?: (message: string) => void;
  public getBuildWarning?: (item: BuildableItem) => string;
  public getCustomerBodies: () => { x: number; z: number; stationId?: string; followsFurniture?: boolean }[] = () => [];
  public getTechnicianMultiplier: () => number = () => 1;
  public busy = false;
  private scene: THREE.Scene;
  public gridSystem: GridSystem;
  private economySystem: EconomySystem;
  public particleSystem?: ParticleSystem;
  
  public activeItem?: BuildableItem;
  public rotationIndex: number = 0; // 0, 1, 2, 3

  private ghostGroup: THREE.Group = new THREE.Group();
  private ghostModel?: THREE.Group;
  private ghostLoadToken: number = 0;
  private previewError = '';
  private footprintGroup: THREE.Group = new THREE.Group();
  private footprintMesh?: THREE.Mesh;
  private footprintLines?: THREE.LineSegments;
  private isGhostValid: boolean = false;
  private currentGridPos: { x: number; z: number } = { x: 0, z: 0 };

  // Placed entities registry
  public stations: Map<string, GamingStation> = new Map();
  public facilities: Map<string, FacilityEntity> = new Map();
  public decorObjects: THREE.Group[] = [];

  // Preserve every logical entity, world transform and collision record. The
  // build methods below only create visuals, never buy, register or place items.
  unloadVisuals(): void {
    for (const machine of this.stations.values()) machine.unloadVisual();
    for (const machine of this.facilities.values()) machine.unloadVisual();
    for (const desk of this.receptionDesks.values()) desk.unloadVisual();
    for (const group of [...this.decorObjects, ...this.buildingObjects]) {
      if (group.userData.item) group.clear();
    }
    this.vrWing.update(0, []);
    releasePremiumModels();
    releaseRecreationModels();
    AssetManager.getInstance().releaseLoungeTemplates();
  }

  async restoreVisuals(): Promise<void> {
    this.vrWing.update(this.vrSystemCount, this.collisionSystem.vrWalls, this.legacyVRWing);
    for (const desk of this.receptionDesks.values()) desk.build();
    for (const machine of [...this.stations.values(), ...this.facilities.values()]) {
      await machine.build();
      if (machine.isSelected) machine.setSelected(true);
    }
    for (const group of [...this.decorObjects, ...this.buildingObjects]) {
      const item: BuildableItem | undefined = group.userData.item;
      if (!item) continue;
      const model = buildWallModel(item) ?? await AssetManager.getInstance().loadRequiredModel(item.modelPath);
      if (item.category === 'building') model.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
          if (material.name === 'glass') { material.transparent = true; material.opacity = .35; material.depthWrite = false; }
        }
      });
      if (model.children.length) group.add(...model.children);
    }
  }
  public buildingObjects: THREE.Group[] = [];
  public receptionDesks: Map<string, ReceptionDesk> = new Map();
  public get receptionDesk(): ReceptionDesk | undefined {
    return this.receptionDesks.values().next().value;
  }
  public get receptionPosition(): THREE.Vector3 | undefined {
    const d = this.receptionDesk;
    return d ? d.group.position : undefined;
  }

  public onStationSelected?: (station: GamingStation | null, inspectOnly?: boolean) => void;
  public onReceptionSelected?: (desk: ReceptionDesk | null) => void;
  public onFacilitySelected?: (facility: FacilityEntity | null) => void;
  public onObjectSelected?: (object: THREE.Object3D | null) => void;
  public onReceptionPlaced?: (desk: ReceptionDesk) => void;
  public onMoveModeChanged?: (inMoveMode: boolean) => void;

  public selectedStation: GamingStation | null = null;
  public selectedReception: ReceptionDesk | null = null;
  public selectedFacility: FacilityEntity | null = null;
  public selectedObject: THREE.Object3D | null = null;

  public isMovingItem: boolean = false;
  public movingItemContext?: MovingItemContext;

  constructor(scene: THREE.Scene, gridSystem: GridSystem, economySystem: EconomySystem) {
    this.scene = scene;
    this.gridSystem = gridSystem;
    this.economySystem = economySystem;
    this.collisionSystem = new CollisionSystem(this);
    this.vrWing = new VRWing(scene);

    // Semi-transparent 3D hologram ghost group
    this.ghostGroup.name = 'BuildGhostGroup';
    this.ghostGroup.visible = false;
    this.scene.add(this.ghostGroup);

    // Dynamic ground footprint tile highlight group
    this.footprintGroup.name = 'BuildFootprintGroup';
    this.footprintGroup.visible = false;
    this.scene.add(this.footprintGroup);
  }

  public getPlacedGeometries(): PlacementGeometry[] {
    const result: PlacementGeometry[] = [], stationItem = BUILDABLE_ITEMS.find((item) => item.category === 'station')!;
    for (const station of this.stations.values()) if (station.group.visible) result.push(geometryFor(stationItem, station.gridX, station.gridZ, station.rotationIndex, station.id, station.currentChair.level, station.currentDesk.level));
    for (const desk of this.receptionDesks.values()) if (desk.group.visible) result.push(geometryFor(BUILDABLE_ITEMS.find((item) => item.id.startsWith('reception'))!, desk.gridX, desk.gridZ, desk.rotationIndex, desk.id));
    for (const facility of this.facilities.values()) if (facility.group.visible) result.push(geometryFor(this.facilityCatalogItem(facility),
      facility.gridX, facility.gridZ, facility.rotationIndex, facility.id, undefined, undefined, facility.currentTier.level));
    for (const object of [...this.decorObjects, ...this.buildingObjects]) {
      if (!object.visible) continue;
      const data = object.userData, id = data.persistentId ?? object.uuid;
      if (data.item) result.push(geometryFor(data.item, data.gridX, data.gridZ, data.rotationIndex ?? 0, id));
      else if (!data.isWalkable) {
        const box = { minX: object.position.x - (data.halfW ?? .5), maxX: object.position.x + (data.halfW ?? .5),
          minZ: object.position.z - (data.halfD ?? .5), maxZ: object.position.z + (data.halfD ?? .5) };
        result.push({ id, item: BUILDABLE_ITEMS.find((item) => item.id === 'plant_indoor')!, reserved: box, center: object.position,
          solids: [{ ...box, id, type: 'wall' }], access: [] });
      }
    }
    return result;
  }

  private facilityCatalogItem(facility: FacilityEntity): BuildableItem {
    if (facility.sport) return facility.sport.item;
    const item = BUILDABLE_ITEMS.find((entry) => entry.id.startsWith(facility.type))!;
    if (facility.vrWing && this.legacyVRWing) return { ...item, width: VR_BAY_SIZE };
    return facility.type === 'vr' && !facility.vrWing ? { ...item, width: 3, height: 3 } : item;
  }

  public nextVRSlot() {
    return vrBaySlot(this.vrSystemCount, this.legacyVRWing);
  }

  public get vrSystemCount(): number {
    return [...this.facilities.values()].filter((facility) => facility.vrWing).length;
  }

  private movingId(): string | undefined {
    const ctx = this.movingItemContext;
    return ctx?.station?.id ?? ctx?.facility?.id ?? ctx?.object?.userData.persistentId ?? ctx?.object?.uuid;
  }

  private candidate(): PlacementGeometry | undefined {
    if (!this.activeItem) return;
    const station = this.movingItemContext?.station;
    return geometryFor(this.activeItem, this.currentGridPos.x, this.currentGridPos.z, this.rotationIndex,
      this.movingId() ?? 'candidate', station?.currentChair.level, station?.currentDesk.level, this.movingItemContext?.facility?.currentTier.level);
  }

  private reserve(item: BuildableItem, x: number, z: number, rotation: number, id: string): void {
    if (item.category === 'building' && (item.id.startsWith('floor_') || item.id.includes('doorway'))) return;
    const box = geometryFor(item, x, z, rotation).reserved;
    this.gridSystem.setOccupied(box.minX, box.minZ, box.maxX - box.minX, box.maxZ - box.minZ, true, id);
  }

  public routeTo(point: { x: number; z: number }, geometry = this.getPlacedGeometries()): THREE.Vector3[] {
    const query = this.collisionSystem.createNavigationQuery(NAVIGATION_RADIUS, undefined, geometry.flatMap((entry) => entry.solids));
    return this.gridSystem.findPath(new THREE.Vector3(NAVIGATION.doorX, 0, NAVIGATION.insideZ), new THREE.Vector3(point.x, 0, point.z), query);
  }

  public validateGeometry(candidate: PlacementGeometry, upgrading = false, preview = false, planning = false): string {
    const bounds = this.gridSystem.unlockedBounds, area = candidate.reserved;
    if (area.minX < bounds.minX || area.maxX > bounds.maxX || area.minZ < bounds.minZ || area.maxZ > bounds.maxZ ||
      candidate.solids.some((box) => box.minX < bounds.minX - .001 || box.maxX > bounds.maxX + .001 || box.minZ < bounds.minZ - .001 || box.maxZ > bounds.maxZ + .001)) return 'Keep the furniture and its chair/staff space inside the room.';
    if (!candidate.solids.length) return '';
    if (!this.gridSystem.canOccupy(area.minX, area.minZ, area.maxX - area.minX, area.maxZ - area.minZ, candidate.id)) return 'This space is reserved by furniture, a chair approach or reception staff.';
    if (overlaps(area, { minX: -1.1, maxX: 1.1, minZ: 7, maxZ: NAVIGATION.doorZ + .2 })) return 'Keep the entrance clear for arriving and departing customers.';
    const current = this.getPlacedGeometries();
    const existing = current.filter((entry) => entry.id !== candidate.id);
    const people = planning ? [] : this.getCustomerBodies().filter((person) => !(upgrading && person.stationId === candidate.id && person.followsFurniture));
    if (existing.some((entry) => entry.solids.length && overlaps(area, entry.reserved))) return 'Leave the highlighted chair and staff access areas clear.';
    const roomObstacles = [...this.collisionSystem.fixedObstacles, ...this.collisionSystem.vrWalls];
    if (candidate.solids.some((box) => roomObstacles.some((wall) => overlaps(box, wall)) ||
      existing.some((entry) => entry.solids.some((other) => overlaps(box, other))))) return 'Furniture cannot overlap walls or fixtures.';
    if (people.some((person) => (upgrading || person.stationId !== candidate.id) && candidate.solids.some((box) => circleOverlaps(person, CUSTOMER_RADIUS, box)))) return 'A customer is in the way. Wait for them to pass.';
    // Route searches run at confirmation so the preview can keep up with dragging.
    if (preview) return '';
    const proposed = [...existing, candidate];
    const obstacles = [...roomObstacles, ...proposed.flatMap(item => item.solids)];
    const clearSide = (entry: PlacementGeometry, boxes = obstacles) => !entry.entryPoints ||
      entry.entryPoints.some(point => !this.collisionSystem.isOutsideWorld(point.x, point.z, NAVIGATION_RADIUS) &&
        !boxes.some(box => box.id !== entry.id + '_chair' && circleOverlaps(point, NAVIGATION_RADIUS, box)));
    if (!clearSide(candidate)) return 'Keep one side of the chair clear for sitting and standing.';
    const reach = (entries: PlacementGeometry[]) => {
      const query = this.collisionSystem.createNavigationQuery(NAVIGATION_RADIUS, undefined, entries.flatMap(entry => entry.solids));
      return entranceReachability(bounds, this.gridSystem.unlockedQuery(query));
    };
    const after = reach(proposed);
    let baseline: ReturnType<typeof reach> | undefined;
    const before = (point: { x: number; z: number }) => (baseline ??= reach(current))(point);
    const hasAccess = (entry: PlacementGeometry, check: typeof after) =>
      entry.alternativeAccess ? entry.access.some(check) : entry.access.every(check);
    if (!hasAccess(candidate, after)) return 'Leave a clear route to the chair, service point or reception queue.';
    if (candidate.seat && existing.some((entry) => entry.solids.some((box) => circleOverlaps(candidate.seat!, CUSTOMER_RADIUS, box)))) return 'Another object blocks this chair.';
    for (const entry of existing) {
      const blocksAccess = entry.alternativeAccess
        ? !hasAccess(entry, after) && hasAccess(entry, before)
        : entry.access.some((point) => !after(point) && before(point));
      if (blocksAccess || (!clearSide(entry) && clearSide(entry, [...roomObstacles, ...current.flatMap(item => item.solids)]))) {
        return 'This would block access to an existing chair, service point or reception queue.';
      }
    }
    for (const person of people) {
      if (!after(person) && before(person)) return 'This would trap a customer. Keep a route to the exit open.';
    }
    return '';
  }

  private hasRequiredAccess(entry: PlacementGeometry, layout: PlacementGeometry[]): boolean {
    const reachable = (point: { x: number; z: number }) => this.routeTo(point, layout).length > 0;
    return entry.alternativeAccess ? entry.access.some(reachable) : entry.access.every(reachable);
  }

  public refreshLayout(): void {
    this.layoutRevision++;
    const count = this.vrSystemCount;
    this.collisionSystem.vrWalls = vrWingWalls(count, this.legacyVRWing);
    this.vrWing.update(count, this.collisionSystem.vrWalls, this.legacyVRWing);
    const entries = this.getPlacedGeometries();
    const query = this.collisionSystem.createNavigationQuery(NAVIGATION_RADIUS, undefined, entries.flatMap(entry => entry.solids));
    const reachable = entranceReachability(this.gridSystem.unlockedBounds, this.gridSystem.unlockedQuery(query));
    for (const station of this.stations.values()) {
      const entry = entries.find((item) => item.id === station.id);
      station.accessIssue = !entry ? 'Being moved' : entry.seat && entries.some((other) => other.id !== entry.id && other.solids.some((box) => circleOverlaps(entry.seat!, CUSTOMER_RADIUS, box)))
        ? 'Chair blocked by furniture' : station.getEntryWorldPositions().every((point) => this.collisionSystem.isPointBlocked(point.x, point.z, NAVIGATION_RADIUS, station.id))
          ? 'Chair entry sides are blocked' : !reachable(entry.access[0]) ? 'No clear route to chair' : '';
    }
    const blocked = [...this.stations.values()].filter((station) => station.group.visible && station.accessIssue).length;
    this.onValidationChanged?.(blocked ? `${blocked} PC${blocked === 1 ? ' has' : 's have'} blocked chair access. Move nearby furniture to clear a route.` : '');
  }

  public alignWaitingFurniture(): void {
    const room = WAITING_ROOM_BOUNDS;
    const sofa = [...this.facilities.values()].find(facility => facility.type === 'sofa' &&
      facility.gridX >= room.minX && facility.gridX < room.maxX &&
      facility.gridZ >= room.minZ && facility.gridZ < room.maxZ);
    const { gridX, gridZ, rotationIndex } = WAITING_SOFA;
    if (!sofa || (sofa.gridX === gridX && sofa.gridZ === gridZ && sofa.rotationIndex === rotationIndex)) return;
    const item = this.facilityCatalogItem(sofa);
    const { center } = geometryFor(item, gridX, gridZ, rotationIndex, sofa.id, 1, 1, sofa.currentTier.level);
    this.gridSystem.releaseOwner(sofa.id);
    Object.assign(sofa, WAITING_SOFA);
    sofa.group.position.set(center.x, 0, center.z);
    sofa.group.rotation.y = rotationIndex * Math.PI / 2;
    this.reserve(item, gridX, gridZ, rotationIndex, sofa.id);
    this.refreshLayout();
  }

  public alignChillFurniture(stage: number): void {
    const slots = chillSlots(stage);
    const byPosition = new Map<string, typeof slots[number]>();
    for (const slot of slots) byPosition.set(slot[6], slot);
    for (let step = 0; step <= stage; step++) {
      for (const [item, , , x, z, , key] of chillSlots(step)) {
        const target = slots.find(slot => slot[6] === key);
        if (target) byPosition.set([item, x, z].join('_'), target);
      }
    }
    if (stage >= 8 && !this.usesLegacyVR) {
      for (const slot of vrRefreshments(stage)) byPosition.set(slot[6], slot);
    }
    const moves = [];
    for (const facility of this.facilities.values()) {
      if (facility.gridX >= 0 || facility.type === 'vr') continue;
      const item = this.facilityCatalogItem(facility);
      const id = facility.type === 'vending' && facility.vendingProduct === 'food' ? 'vending_food_lvl1' : item.id;
      const target = byPosition.get([id, facility.gridX, facility.gridZ].join('_'));
      if (!target) continue;
      const [, , , x, z, rotation] = target;
      const { center } = geometryFor(item, x, z, rotation, facility.id, 1, 1, facility.currentTier.level);
      moves.push({ facility, item, x, z, rotation, center });
    }
    for (const { facility } of moves) this.gridSystem.releaseOwner(facility.id);
    for (const { facility, item, x, z, rotation, center } of moves) {
      facility.gridX = x;
      facility.gridZ = z;
      facility.rotationIndex = rotation;
      facility.group.rotation.y = rotation * Math.PI / 2;
      facility.group.position.set(center.x, 0, center.z);
      this.reserve(item, x, z, rotation, facility.id);
    }
    for (const model of this.decorObjects) {
      const data = model.userData;
      const target = byPosition.get([data.item?.id, data.gridX, data.gridZ].join('_'));
      if (!target || (target[3] === data.gridX && target[4] === data.gridZ)) continue;
      const [, , , x, z, rotation] = target;
      this.gridSystem.releaseOwner(data.persistentId);
      Object.assign(data, { gridX: x, gridZ: z, rotationIndex: rotation });
      model.position.set(x + .5, 0, z + .5);
      model.rotation.y = rotation * Math.PI / 2;
      this.reserve(data.item, x, z, rotation, data.persistentId);
    }
  }

  private registerFacility(facility: FacilityEntity, item: BuildableItem): void {
    let approachRevision = -1;
    let approachIndex = -1;
    facility.pickApproach = (options) => {
      if (approachRevision !== this.layoutRevision) {
        approachIndex = options.findIndex((option) => this.routeTo(option).length > 0);
        approachRevision = this.layoutRevision;
      }
      return options[approachIndex];
    };
    facility.prepareUpgradePlacement = (tier) => {
      if (facility.sport || facility.type === 'vr') return; // Recreation and VR upgrades share a fixed bay and interaction anchors.
      if (isChillMachine(item.id, facility.gridX, facility.gridZ, facility.rotationIndex) ||
        (facility.type === 'sofa' && (facility.gridX < 0 ||
          (facility.gridX === WAITING_SOFA.gridX && facility.gridZ === WAITING_SOFA.gridZ && facility.rotationIndex === WAITING_SOFA.rotationIndex)))) {
        const geometry = geometryFor(item, facility.gridX, facility.gridZ, facility.rotationIndex, facility.id, 1, 1, tier.level);
        const error = this.validateGeometry(geometry, true);
        if (error) throw new Error(error);
        return () => { facility.group.position.set(geometry.center.x, 0, geometry.center.z); };
      }
      return this.prepareFurnitureUpgrade(facility, item, (x, z, rotation) =>
        geometryFor(item, x, z, rotation, facility.id, undefined, undefined, tier.level));
    };
    facility.onLayoutChanged = () => this.refreshLayout();
    this.facilities.set(facility.id, facility);
  }

  private prepareFurnitureUpgrade(furniture: GamingStation | FacilityEntity, item: BuildableItem,
    placement: (x: number, z: number, rotation: number) => PlacementGeometry): (() => void) | undefined {
    if (!this.validateGeometry(placement(furniture.gridX, furniture.gridZ, furniture.rotationIndex), true)) return;
    const slot = this.findUpgradePlacement(furniture, placement);
    if (!slot) throw new Error('No open space for this upgrade. Your cash has been kept.');
    const { gridX, gridZ, rotation } = slot;
    const { center } = placement(gridX, gridZ, rotation);
    return () => {
      this.gridSystem.releaseOwner(furniture.id);
      furniture.gridX = gridX;
      furniture.gridZ = gridZ;
      furniture.rotationIndex = rotation;
      furniture.group.position.set(center.x, 0, center.z);
      furniture.group.rotation.y = rotation * Math.PI / 2;
      this.reserve(item, gridX, gridZ, rotation, furniture.id);
    };
  }

  private findUpgradePlacement(furniture: GamingStation | FacilityEntity,
    placement: (x: number, z: number, rotation: number) => PlacementGeometry) {
    const { minX, maxX, minZ, maxZ } = this.gridSystem.unlockedBounds;
    const slots: { gridX: number; gridZ: number; distance: number }[] = [];
    for (let gridX = minX; gridX < maxX; gridX++) for (let gridZ = minZ; gridZ < maxZ; gridZ++) {
      slots.push({ gridX, gridZ, distance: (gridX - furniture.gridX) ** 2 + (gridZ - furniture.gridZ) ** 2 });
    }
    slots.sort((a, b) => a.distance - b.distance);
    for (const { gridX, gridZ } of slots) {
      for (const turn of [0, 1, 3, 2]) {
        const rotation = (furniture.rotationIndex + turn) % 4;
        if (gridX === furniture.gridX && gridZ === furniture.gridZ && !turn) continue;
        if (!this.validateGeometry(placement(gridX, gridZ, rotation), true)) return { gridX, gridZ, rotation };
      }
    }
  }

  configureHardware?: (station: GamingStation) => void;
  private configureStation(station: GamingStation): void {
    this.configureHardware?.(station);
    station.getTechnicianMultiplier = () => this.getTechnicianMultiplier();
    const item = BUILDABLE_ITEMS.find((item) => item.category === 'station')!;
    station.prepareUpgradePlacement = (chairLevel, deskLevel) =>
      this.prepareFurnitureUpgrade(station, item, (x, z, rotation) =>
        geometryFor(item, x, z, rotation, station.id, chairLevel, deskLevel));
    station.onLayoutChanged = () => this.refreshLayout();
  }

  public getBuildingWallOffset(
    item: BuildableItem,
    rotationIndex: number
  ): { x: number; z: number } {
    return wallOffset(item, rotationIndex);

  }

  public async setBuildItem(item?: BuildableItem) {
    if (this.busy) return;
    if (!item) {
      if (this.isMovingItem) {
        this.cancelMove();
        return;
      }
      this.activeItem = undefined;
      this.validationMessage = '';
      this.previewError = '';
      this.ghostGroup.visible = false;
      this.footprintGroup.visible = false;
      this.clearGhostModel();
      this.onValidationChanged?.('');
      return;
    }

    this.activeItem = item;
    this.rotationIndex = 0;
    this.ghostGroup.rotation.y = 0;

    this.deselectAll();

    if (item) {
      this.ghostGroup.visible = true;
      this.footprintGroup.visible = true;

      const w = this.rotationIndex % 2 === 0 ? item.width : item.height;
      const h = this.rotationIndex % 2 === 0 ? item.height : item.width;
      this.updateFootprintGeometry(w, h);
      const posX = this.currentGridPos.x + w * 0.5;
      const posZ = this.currentGridPos.z + h * 0.5;
      const wallOffset = this.getBuildingWallOffset(item, this.rotationIndex);
      this.ghostGroup.position.set(posX + wallOffset.x, 0, posZ + wallOffset.z);
      this.footprintGroup.position.set(posX, 0.015, posZ);

      await this.updateGhostModel();
      this.updateGhostValidity();
    } else {
      this.ghostGroup.visible = false;
      this.footprintGroup.visible = false;
      this.clearGhostModel();
    }
  }

  public rotate() {
    if (this.busy) return;
    this.rotationIndex = (this.rotationIndex + 1) % 4;
    this.ghostGroup.rotation.y = this.rotationIndex * (Math.PI / 2);

    if (this.activeItem) {
      const w = this.rotationIndex % 2 === 0 ? this.activeItem.width : this.activeItem.height;
      const h = this.rotationIndex % 2 === 0 ? this.activeItem.height : this.activeItem.width;
      this.updateFootprintGeometry(w, h);
      const posX = this.currentGridPos.x + w * 0.5;
      const posZ = this.currentGridPos.z + h * 0.5;
      const wallOffset = this.getBuildingWallOffset(this.activeItem, this.rotationIndex);
      this.ghostGroup.position.set(posX + wallOffset.x, 0, posZ + wallOffset.z);
      this.footprintGroup.position.set(posX, 0.015, posZ);
    }

    this.updateGhostValidity();
  }

  public updateHover(worldPos: THREE.Vector3, force = false) {
    if (this.busy) return;
    const grid = this.gridSystem.worldToGrid(worldPos.x, worldPos.z);
    if (!force && grid.x === this.currentGridPos.x && grid.z === this.currentGridPos.z) return;
    this.currentGridPos = grid;

    if (this.activeItem) {
      const w = this.rotationIndex % 2 === 0 ? this.activeItem.width : this.activeItem.height;
      const h = this.rotationIndex % 2 === 0 ? this.activeItem.height : this.activeItem.width;
      const posX = grid.x + w * 0.5;
      const posZ = grid.z + h * 0.5;
      const wallOffset = this.getBuildingWallOffset(this.activeItem, this.rotationIndex);

      this.ghostGroup.position.set(posX + wallOffset.x, 0, posZ + wallOffset.z);
      this.footprintGroup.position.set(posX, 0.015, posZ);
    } else {
      const wPos = this.gridSystem.gridToWorld(grid.x, grid.z);
      this.ghostGroup.position.set(wPos.x, 0, wPos.z);
    }

    this.updateGhostValidity();
  }

  private updateGhostValidity(starterFurniture = false, confirmMove = false) {
    if (!this.activeItem) return;

    const candidate = this.candidate()!;
    const { x, z } = this.currentGridPos;
    const area = this.isMovingItem && this.activeItem.category === 'station'
      ? { minX: x, maxX: x + 1, minZ: z, maxZ: z + 1 }
      : candidate.reserved;
    const width = area.maxX - area.minX, depth = area.maxZ - area.minZ;
    const previous = this.footprintGroup.userData.size;
    if (previous !== `${width}:${depth}`) {
      this.updateFootprintGeometry(width, depth);
      this.footprintGroup.userData.size = `${width}:${depth}`;
    }
    this.footprintGroup.position.set((area.minX + area.maxX) / 2, .015, (area.minZ + area.maxZ) / 2);
    this.validationMessage = this.previewError || this.validateGeometry(candidate, false, !confirmMove) ||
      (!starterFurniture && !this.isMovingItem && !this.economySystem.canAfford(this.activeItem.price) ? 'Not enough cash.' : '');
    this.onValidationChanged?.(this.validationMessage ||
      (!this.isMovingItem ? this.getBuildWarning?.(this.activeItem) : '') || '');
    const canPlace = !this.validationMessage;

    this.isGhostValid = canPlace;

    // 1. Update Floor Tile Footprint Colors
    if (this.footprintMesh) {
      const mat = this.footprintMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(canPlace ? 0x10b981 : 0xef4444);
    }
    if (this.footprintLines) {
      const mat = this.footprintLines.material as THREE.LineBasicMaterial;
      mat.color.setHex(canPlace ? 0x34d399 : 0xf87171);
    }

    // 2. Update Hologram Preview Model Tint
    if (this.ghostModel) {
      const emissiveColor = canPlace ? 0x0d9488 : 0xef4444;
      const intensity = canPlace ? 0.35 : 0.65;
      this.ghostModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material;
          if (mat) {
            const mats = Array.isArray(mat) ? mat : [mat];
            for (const m of mats) {
              if ((m as THREE.MeshStandardMaterial).emissive) {
                (m as THREE.MeshStandardMaterial).emissive.setHex(emissiveColor);
                (m as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
              }
            }
          }
        }
      });
    }
  }

  private updateFootprintGeometry(w: number, h: number) {
    if (this.footprintMesh) {
      this.footprintGroup.remove(this.footprintMesh);
      this.footprintMesh.geometry.dispose();
      (this.footprintMesh.material as THREE.Material).dispose();
      this.footprintMesh = undefined;
    }
    if (this.footprintLines) {
      this.footprintGroup.remove(this.footprintLines);
      this.footprintLines.geometry.dispose();
      (this.footprintLines.material as THREE.Material).dispose();
      this.footprintLines = undefined;
    }

    // Ground semi-transparent floor highlight covering the exact w x h tiles
    const planeGeo = new THREE.PlaneGeometry(w, h);
    planeGeo.rotateX(-Math.PI / 2);
    const planeMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.footprintMesh = new THREE.Mesh(planeGeo, planeMat);
    this.footprintGroup.add(this.footprintMesh);

    // Grid tile lines (outer perimeter border + individual 1x1 tile borders)
    const linePositions: number[] = [];
    const halfW = w / 2;
    const halfH = h / 2;

    // Perimeter border
    linePositions.push(
      -halfW, 0.005, -halfH,   halfW, 0.005, -halfH,
       halfW, 0.005, -halfH,   halfW, 0.005,  halfH,
       halfW, 0.005,  halfH,  -halfW, 0.005,  halfH,
      -halfW, 0.005,  halfH,  -halfW, 0.005, -halfH
    );

    // Inner tile grid lines along X
    for (let i = 1; i < w; i++) {
      const x = -halfW + i;
      linePositions.push(x, 0.005, -halfH, x, 0.005, halfH);
    }
    // Inner tile grid lines along Z
    for (let j = 1; j < h; j++) {
      const z = -halfH + j;
      linePositions.push(-halfW, 0.005, z, halfW, 0.005, z);
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      linewidth: 2,
      depthWrite: false
    });
    this.footprintLines = new THREE.LineSegments(lineGeo, lineMat);
    this.footprintGroup.add(this.footprintLines);
  }

  private clearGhostModel() {
    if (this.ghostModel) {
      this.ghostGroup.remove(this.ghostModel);
      this.ghostModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        }
      });
      this.ghostModel = undefined;
    }
  }

  private async updateGhostModel() {
    const currentToken = ++this.ghostLoadToken;
    this.previewError = '';
    this.clearGhostModel();

    if (!this.activeItem) return;

    let model: THREE.Group | undefined;

    try {
      if (this.activeItem.category === 'station') {
        const station = new GamingStation('ghost_station', 0, 0, 0);
        await station.build();
        model = station.group;
      } else if (this.activeItem.id.startsWith('reception')) {
        const desk = new ReceptionDesk('ghost_reception', 0, 0, 0, 1);
        await desk.build();
        model = desk.group;
      } else if (this.activeItem.category === 'facility') {
        const type = this.activeItem.id.split('_')[0] as FacilityType;
        const facility = new FacilityEntity('ghost_facility', type, 0, 0, 0, this.movingItemContext?.facility?.currentTier.level, this.activeItem.id.startsWith('vending_food') ? 'food' : this.movingItemContext?.facility?.vendingProduct);
        await facility.build();
        model = facility.group;
      } else {
        const assetMgr = AssetManager.getInstance();
        model = buildWallModel(this.activeItem) ?? await assetMgr.loadModel(this.activeItem.modelPath);
      }
    } catch (error) {
      if (currentToken === this.ghostLoadToken && this.activeItem) {
        this.validationMessage = error instanceof Error ? error.message : 'The preview could not be loaded. Please try again.';
        this.previewError = this.validationMessage;
        this.onValidationChanged?.(this.validationMessage);
      }
      return;
    }

    if (currentToken !== this.ghostLoadToken || !this.activeItem || !model) {
      return;
    }

    // Hide selection highlight rings if any exist in the model
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        // Preview cleanup must never dispose geometry shared with real furniture or the model cache.
        mesh.geometry = mesh.geometry.clone();
        if (mesh.geometry && mesh.geometry.type === 'RingGeometry') {
          mesh.visible = false;
        } else {
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => this.toGhostMaterial(m));
          } else if (mesh.material) {
            mesh.material = this.toGhostMaterial(mesh.material);
          }
        }
      }
    });

    this.ghostModel = model;
    this.ghostGroup.add(model);
    this.updateGhostValidity();
  }

  private toGhostMaterial(orig: THREE.Material): THREE.Material {
    const mat = orig.clone() as THREE.MeshStandardMaterial;
    mat.transparent = true;
    mat.opacity = 0.60;
    mat.depthWrite = false;
    return mat;
  }

  public async installDecoration(item: BuildableItem, x: number, z: number, rotation: number,
    persist: (model: THREE.Group) => boolean): Promise<void> {
    if (this.busy || item.category !== 'decor') throw new Error('Cannot install decoration.');
    const id = 'item_' + crypto.randomUUID();
    const candidate = geometryFor(item, x, z, rotation, id);
    this.busy = true;
    try {
      const model = await AssetManager.getInstance().loadRequiredModel(item.modelPath);
      const error = this.validateGeometry(candidate);
      if (error) throw new Error(error);
      Object.assign(model.userData, { item, persistentId: id, gridX: x, gridZ: z, rotationIndex: rotation,
        isDecor: true, isWalkable: false, halfW: .5, halfD: .5 });
      model.position.set(candidate.center.x, 0, candidate.center.z);
      model.rotation.y = rotation * Math.PI / 2;
      if (!persist(model)) throw new Error('Could not save decoration.');
      this.scene.add(model);
      this.decorObjects.push(model);
      this.reserve(item, x, z, rotation, id);
      if (item.reputationBonus) this.economySystem.addReputation(item.reputationBonus);
      this.refreshLayout();
    } finally {
      this.busy = false;
    }
  }

  public async installFacility(item: BuildableItem, x: number, z: number, rotation: number,
    persist: (facility: FacilityEntity) => boolean): Promise<void> {
    if (this.busy) throw new Error('Installation in progress.');
    const type = item.id.split('_')[0] as FacilityType;
    const slot = [...recreationSlots.values()].find(s => s.item.id === item.id && s.x === x && s.z === z);
    if (item.modelPath.startsWith('builtin:recreation-') && (!slot || rotation || this.facilities.has(slot.id))) throw new Error('Invalid recreation slot.');
    const facility = new FacilityEntity(slot?.id ?? 'item_' + crypto.randomUUID(), type, x, z, rotation, 1,
      item.id.startsWith('vending_food') ? 'food' : 'drink');
    const candidate = geometryFor(item, x, z, rotation, facility.id);
    this.busy = true;
    try {
      await facility.build();
      const error = this.validateGeometry(candidate);
      if (error) throw new Error(error);
      if (!persist(facility)) throw new Error('Could not save installation.');
      facility.group.position.set(candidate.center.x, 0, candidate.center.z);
      facility.group.rotation.y = rotation * Math.PI / 2;
      this.scene.add(facility.group);
      this.registerFacility(facility, item);
      this.reserve(item, x, z, rotation, facility.id);
      if (item.reputationBonus) this.economySystem.addReputation(item.reputationBonus);
      this.refreshLayout();
    } finally {
      this.busy = false;
    }
  }

  public async buyStation(item: BuildableItem, persist: (station: GamingStation) => boolean, prepaidSlot?: { x: number; z: number; kind?: PremiumKind }): Promise<void> {
    if (item.category !== 'station') throw new Error('Choose a gaming station.');
    if (this.busy || this.activeItem || this.isMovingItem) throw new Error('Finish the current placement first.');
    if (!prepaidSlot && !this.economySystem.canAfford(item.price)) throw new Error('Not enough cash.');
    const slot = prepaidSlot ?? this.findStationSlot(item);
    if (!slot) throw new Error('No clear PC row slots on this floor. Expand the lounge to unlock more space.');
    const { x, z } = slot;
    const rotation = STARTER_PC_ROW.rotation;
    const kind = prepaidSlot?.kind;
    const station = new GamingStation(`${kind ?? 'item'}_${crypto.randomUUID()}`, x, z, rotation);
    if (kind) station.premium = { kind, levels: premiumParts[kind].map(() => 1) };
    const candidate = geometryFor(item, x, z, rotation, station.id);
    this.busy = true;
    try {
      await station.build();
      const error = this.validateGeometry(candidate);
      if (error) throw new Error(error);
      if (!prepaidSlot && !this.economySystem.canAfford(item.price)) throw new Error('Not enough cash.');
      if (!persist(station)) throw new Error('Could not save the new PC. Your cash has been kept.');
      station.group.position.set(candidate.center.x, 0, candidate.center.z);
      station.group.rotation.y = rotation * Math.PI / 2;
      this.configureStation(station);
      this.scene.add(station.group);
      this.stations.set(station.id, station);
      this.reserve(item, x, z, rotation, station.id);
      if (!prepaidSlot) this.economySystem.spend(item.price);
      if (item.reputationBonus) this.economySystem.addReputation(item.reputationBonus);
      this.refreshLayout();
      SoundManager.getInstance().playPlacement();
    } finally {
      this.busy = false;
    }
  }

  public findStationSlot(item: BuildableItem, planning = false): { x: number; z: number } | undefined {
    const { minZ, maxX } = this.gridSystem.unlockedBounds;
    // Fill along the marked row from the game-zone entrance toward the utility end.
    const rowEnd = maxX - 2;
    const vrSpace = Array.from({ length: VR_MAX_SYSTEMS }, (_, index) => {
      const { gridX, gridZ } = vrBaySlot(index, this.legacyVRWing);
      return { minX: gridX - 1, maxX: gridX + (this.legacyVRWing ? VR_BAY_SIZE : VR_BAY_WIDTH) + 1, minZ: gridZ - 1, maxZ: gridZ + VR_BAY_SIZE + 1 };
    });
    for (let z: number = STARTER_PC_ROW.z; z >= Math.max(minZ, -11); z -= 3) {
      for (let x: number = STARTER_PC_ROW.firstX; x + item.width <= rowEnd; x += item.width) {
        // Leave the rear cross-aisle and the passage along the VR wall clear.
        if (z === minZ || (z <= -8 && x < 4)) continue;
        const candidate = geometryFor(item, x, z, STARTER_PC_ROW.rotation);
        if (vrSpace.some(area => overlaps(candidate.reserved, area))) continue;
        if (!this.validateGeometry(candidate, false, false, planning)) return { x, z };
      }
    }
  }

  public relocateOriginalStarterPCs(): void {
    // Swap the chair and desk tiles inside each old automatic footprint.
    for (const pc of this.stations.values()) {
      if (pc.rotationIndex !== 2 || (pc.gridZ + 1) % 3 !== 0) continue;
      pc.gridZ--;
      pc.rotationIndex = STARTER_PC_ROW.rotation;
      pc.group.rotation.y = 0;
      pc.group.position.z = pc.gridZ + .5;
    }
    const [first, second] = this.stations.values();
    const { firstX, z, rotation } = STARTER_PC_ROW;
    if (!first || !second || first.gridZ !== z || second.gridZ !== z ||
      first.rotationIndex !== rotation || second.rotationIndex !== rotation) return;
    const oldXs = [first.gridX, second.gridX];
    if (![[3, 5], [-3, -1], [-4, -2]].some(([left, right]) => oldXs[0] === left && oldXs[1] === right)) return;

    const item = BUILDABLE_ITEMS.find(entry => entry.id === 'station_bundle')!;
    const geometry = (station: GamingStation, x: number) =>
      geometryFor(item, x, z, rotation, station.id, station.currentChair.level, station.currentDesk.level);
    const place = (station: GamingStation, x: number) => {
      const { center } = geometry(station, x);
      station.gridX = x;
      station.group.position.set(center.x, 0, center.z);
      station.group.visible = true;
      this.reserve(item, x, z, rotation, station.id);
    };
    for (const station of [first, second]) {
      this.gridSystem.releaseOwner(station.id);
      station.group.visible = false;
    }
    let success = false;
    if (!this.validateGeometry(geometry(first, firstX))) {
      place(first, firstX);
      if (!this.validateGeometry(geometry(second, firstX + item.width))) {
        place(second, firstX + item.width);
        success = true;
      }
    }
    if (!success) {
      this.gridSystem.releaseOwner(first.id);
      place(first, oldXs[0]);
      place(second, oldXs[1]);
    }
    this.refreshLayout();
  }

  public async tryPlace(starterFurniture = false): Promise<boolean> {
    if (this.busy || (!starterFurniture && this.activeItem?.category === 'station')) return false;
    this.busy = true;
    try { return await this.placeCurrent(starterFurniture); }
    catch (error) {
      this.validationMessage = error instanceof Error ? error.message : 'The model could not be loaded. Please try again.';
      this.onValidationChanged?.(this.validationMessage);
      return false;
    }
    finally { this.busy = false; }
  }

  private async placeCurrent(starterFurniture: boolean): Promise<boolean> {
    this.updateGhostValidity(starterFurniture, this.isMovingItem);
    if (!this.activeItem || !this.isGhostValid) return false;
    const item = this.activeItem, x = this.currentGridPos.x, z = this.currentGridPos.z, rotation = this.rotationIndex;
    if (item.id === 'vr_room' && !this.movingItemContext) {
      this.onValidationChanged?.('VR systems are added through the VR Wing in Property.');
      return false;
    }
    const geometry = this.candidate()!;
    const { center } = geometry;
    const ctx = this.movingItemContext;
    if (ctx) {
      const entity = ctx.station ?? ctx.facility;
      const group = entity?.group ?? ctx.object!;
      if (entity) { entity.gridX = x; entity.gridZ = z; entity.rotationIndex = rotation; }
      else {
        Object.assign(group.userData, { gridX: x, gridZ: z, rotationIndex: rotation });
        const box = geometry.solids[0];
        if (box) Object.assign(group.userData, { halfW: (box.maxX - box.minX) / 2, halfD: (box.maxZ - box.minZ) / 2 });
      }
      const offset = ctx.object ? wallOffset(item, rotation) : { x: 0, z: 0 };
      group.position.set(center.x + offset.x, 0, center.z + offset.z);
      group.rotation.y = rotation * Math.PI / 2;
      group.visible = true;
      this.reserve(item, x, z, rotation, this.movingId()!);
      this.isMovingItem = false;
      this.movingItemContext = undefined;
      this.activeItem = undefined;
      this.clearGhostModel();
      this.ghostGroup.visible = this.footprintGroup.visible = false;
      this.refreshLayout();
      this.onMoveModeChanged?.(false);
    } else {
      const id = `item_${crypto.randomUUID()}`;
      let group: THREE.Group;
      let station: GamingStation | undefined, desk: ReceptionDesk | undefined, facility: FacilityEntity | undefined;
      if (item.category === 'station') {
        station = new GamingStation(id, x, z, rotation);
        await station.build();
        group = station.group;
      } else if (item.id.startsWith('reception')) {
        desk = new ReceptionDesk(id, x, z, rotation);
        await desk.build(); group = desk.group;
      } else if (['sofa', 'vending', 'arcade', 'vr'].some((type) => item.id.startsWith(type))) {
        const type = ['sofa', 'vending', 'arcade', 'vr'].find((type) => item.id.startsWith(type)) as FacilityType;
        facility = new FacilityEntity(id, type, x, z, rotation, 1, item.id.startsWith('vending_food') ? 'food' : 'drink');
        await facility.build(); group = facility.group;
      } else {
        group = buildWallModel(item) ?? await AssetManager.getInstance().loadRequiredModel(item.modelPath);
        const building = item.category === 'building';
        const box = geometry.solids[0];
        Object.assign(group.userData, { item, persistentId: id, gridX: x, gridZ: z, rotationIndex: rotation,
          isBuildingItem: building, isDecor: !building, isWalkable: !geometry.solids.length,
          halfW: box ? (box.maxX - box.minX) / 2 : 0, halfD: box ? (box.maxZ - box.minZ) / 2 : 0 });
        if (building) group.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return;
          const material = (child as THREE.Mesh).material;
          for (const mat of Array.isArray(material) ? material : [material]) if (mat.name === 'glass') {
            mat.transparent = true; mat.opacity = .35; mat.depthWrite = false;
          }
        });
      }
      // Cash and entity become visible in the same synchronous commit after loading.
      const error = this.validateGeometry(geometry);
      if (error || (!starterFurniture && !this.economySystem.spend(item.price))) {
        this.validationMessage = error || 'Not enough cash.';
        this.onValidationChanged?.(this.validationMessage);
        return false;
      }
      const offset = !station && !desk && !facility ? wallOffset(item, rotation) : { x: 0, z: 0 };
      group.position.set(center.x + offset.x, 0, center.z + offset.z);
      group.rotation.y = rotation * Math.PI / 2;
      this.scene.add(group);
      if (station) { this.configureStation(station); this.stations.set(id, station); }
      else if (desk) this.receptionDesks.set(id, desk);
      else if (facility) this.registerFacility(facility, item);
      else (item.category === 'building' ? this.buildingObjects : this.decorObjects).push(group);
      this.reserve(item, x, z, rotation, id);
      if (!starterFurniture && item.reputationBonus) this.economySystem.addReputation(item.reputationBonus);
      this.refreshLayout();
      if (desk) this.onReceptionPlaced?.(desk);
      this.updateGhostValidity();
    }
    SoundManager.getInstance().playPlacement();
    this.particleSystem?.spawnBurst(new THREE.Vector3(center.x, .4, center.z), 0x0d9488, 25);
    return true;
  }

  public handleClickSelect(raycastHitObject: THREE.Object3D | null, inspectOnly = false) {
    if (this.activeItem) return; // In build mode

    if (!raycastHitObject) {
      this.deselectAll();
      return;
    }

    // Traverse upwards to check what was clicked
    let current: THREE.Object3D | null = raycastHitObject;
    let foundStation: GamingStation | null = null;
    let foundReception: ReceptionDesk | null = null;
    let foundFacility: FacilityEntity | null = null;
    let foundObject: THREE.Object3D | null = null;

    while (current) {
      if (current.userData && current.userData.facility) {
        foundFacility = current.userData.facility;
        break;
      }
      if (current.name && current.name.startsWith('Station_')) {
        const id = current.name.replace('Station_', '');
        foundStation = this.stations.get(id) || null;
        break;
      }
      if (current.name && current.name.startsWith('ReceptionDesk_')) {
        const deskId = current.name.replace('ReceptionDesk_', '');
        foundReception = this.receptionDesks.get(deskId) || null;
        if (foundReception) break;
      }
      if (current.name && current.name.startsWith('Facility_')) {
        const facId = current.name.replace('Facility_', '');
        foundFacility = this.facilities.get(facId) || null;
        if (foundFacility) break;
      }
      if (current.userData && (current.userData.isDecor || current.userData.isBuildingItem)) {
        foundObject = current;
        break;
      }
      current = current.parent;
    }

    if (foundStation) {
      this.deselectAll();
      this.selectedStation = foundStation;
      foundStation.setSelected(true);

      if (this.onStationSelected) this.onStationSelected(foundStation, inspectOnly);
    } else if (foundReception) {
      this.deselectAll();
      this.selectedReception = foundReception;
      foundReception.setSelected(true);

      if (this.onReceptionSelected) this.onReceptionSelected(foundReception);
    } else if (foundFacility) {
      this.deselectAll();
      this.selectedFacility = foundFacility;
      foundFacility.setSelected(true);

      if (this.onFacilitySelected) this.onFacilitySelected(foundFacility);
    } else if (foundObject) {
      this.deselectAll();
      this.selectedObject = foundObject;
      if (this.onObjectSelected) this.onObjectSelected(foundObject);
    } else {
      this.deselectAll();
    }
  }

  public getPickTargets(): THREE.Object3D[] {
    return [...this.stations.values()].map((station) => station.group)
      .concat([...this.receptionDesks.values()].map((desk) => desk.group),
        [...this.facilities.values()].map((facility) => facility.group), this.decorObjects, this.buildingObjects)
      .filter((group) => group.visible);
  }

  /** Recreate persistent entities directly: restoring never spends cash or grants bonuses. */
  public async restore(saved: GameSaveState): Promise<void> {
    const place = (group: THREE.Group, entry: { id: string; gridX: number; gridZ: number; rotationIndex: number }, item: BuildableItem, block = true) => {
      const w = entry.rotationIndex % 2 === 0 ? item.width : item.height;
      const h = entry.rotationIndex % 2 === 0 ? item.height : item.width;
      group.position.set(entry.gridX + w / 2, 0, entry.gridZ + h / 2);
      group.rotation.y = entry.rotationIndex * Math.PI / 2;
      this.scene.add(group);
      if (block) this.reserve(item, entry.gridX, entry.gridZ, entry.rotationIndex, entry.id);
      return { w, h };
    };
    const stationItem = BUILDABLE_ITEMS.find((item) => item.id === 'station_bundle')!;
    for (const entry of saved.stations) {
      const station = new GamingStation(entry.id, entry.gridX, entry.gridZ, entry.rotationIndex);
      station.premium = entry.premium && structuredClone(entry.premium);
      await station.loadTiers(entry.pcLevel, entry.chairLevel, entry.monitorLevel, entry.deskLevel,
        entry.keyboardLevel, entry.mouseLevel, entry.speakerLevel, entry.headphoneLevel);
      place(station.group, entry, stationItem);
      this.configureStation(station);
      this.stations.set(entry.id, station);
    }
    // Version 1 did not serialize reception desks; preserve the original starter counter.
    const desks = saved.receptions ?? [{ id: 'legacy_reception', gridX: -2, gridZ: 2, rotationIndex: 0, level: saved.receptionLevel ?? 1 }];
    const receptionItem = BUILDABLE_ITEMS.find((item) => item.id === 'reception_counter')!;
    const firstDesk = desks[0];
    for (const [index, entry] of desks.entries()) {
      const first = { x: firstDesk.gridX, z: firstDesk.gridZ };
      const oldSlot = rotatedPoint(first, index * 4, 0, firstDesk.rotationIndex);
      const wasSpaced = entry.id.startsWith('counter_') && entry.rotationIndex === firstDesk.rotationIndex &&
        entry.gridX === oldSlot.x && entry.gridZ === oldSlot.z;
      const slot = saved.lobbyLayout === 'zoned'
        ? { x: ZONED_STARTER_RECEPTION.gridX, z: ZONED_STARTER_RECEPTION.gridZ - index * RECEPTION_COUNTER_SPACING }
        : wasSpaced ? rotatedPoint(first, index * RECEPTION_COUNTER_SPACING, 0, entry.rotationIndex) :
        { x: entry.gridX, z: entry.gridZ };
      const rotation = saved.lobbyLayout === 'zoned' ? ZONED_STARTER_RECEPTION.rotationIndex : entry.rotationIndex;
      const desk = new ReceptionDesk(entry.id, slot.x, slot.z, rotation, entry.level);
      const { center } = geometryFor(receptionItem, slot.x, slot.z, rotation, entry.id);
      desk.build();
      desk.group.position.set(center.x, 0, center.z);
      this.scene.add(desk.group);
      this.reserve(receptionItem, slot.x, slot.z, rotation, entry.id);
      this.receptionDesks.set(entry.id, desk);
    }
    const firstRig = saved.facilities.find(entry => entry.vrWing);
    this.legacyVRWing = firstRig && firstRig.gridZ !== vrBaySlot(0).gridZ
      ? firstRig.gridX === vrBaySlot(0, true).gridX ? true : 'corner' : false;
    for (const entry of saved.facilities) {
      const type = entry.itemId as FacilityType;
      const facility = new FacilityEntity(entry.id, type, entry.gridX, entry.gridZ, entry.rotationIndex, entry.level ?? 1, entry.vendingProduct);
      if (entry.vrEquipment) facility.vrEquipment = [...entry.vrEquipment];
      await facility.build();
      facility.vrWing = entry.vrWing ?? false;
      const item = this.facilityCatalogItem(facility);
      place(facility.group, entry, item);
      this.registerFacility(facility, item);
    }
    for (const entry of saved.objects ?? []) {
      const item = BUILDABLE_ITEMS.find((candidate) => candidate.id === entry.itemId);
      if (!item) throw new Error(`Saved building item ${entry.itemId} is not in the catalog.`);
      const model = buildWallModel(item) ?? await AssetManager.getInstance().loadModel(item.modelPath);
      const offset = this.getBuildingWallOffset(item, entry.rotationIndex);
      const building = item.category === 'building';
      if (building) model.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return;
        const mesh = child as THREE.Mesh;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (material.name === 'glass') { material.transparent = true; material.opacity = 0.35; material.depthWrite = false; }
        }
      });
      const walkable = building && (item.id.startsWith('floor_') || item.id.includes('doorway'));
      const { w, h } = place(model, entry, item, !walkable);
      model.position.x += offset.x; model.position.z += offset.z;
      const wall = offset.x !== 0 || offset.z !== 0 || item.id.startsWith('wall_') || item.id.startsWith('door_');
      model.userData = { ...model.userData, item, persistentId: entry.id, gridX: entry.gridX, gridZ: entry.gridZ,
        rotationIndex: entry.rotationIndex, isBuildingItem: building, isDecor: !building, isWalkable: walkable,
        halfW: wall ? (entry.rotationIndex % 2 === 0 ? 0.15 : w * 0.48) : w * 0.48,
        halfD: wall ? (entry.rotationIndex % 2 === 0 ? h * 0.48 : 0.15) : h * 0.48 };
      (building ? this.buildingObjects : this.decorObjects).push(model);
    }
    this.updateSavedVRWing();
    this.refreshLayout();
  }

  private updateSavedVRWing(): void {
    const systems = [...this.facilities.values()].filter((facility) => facility.vrWing);
    if (!systems.length || !this.legacyVRWing) return;
    const ids = new Set(systems.map((system) => system.id));
    const existing = this.getPlacedGeometries().filter((entry) => !ids.has(entry.id));
    const candidates = systems.map((system, index) => {
      const { gridX, gridZ } = vrBaySlot(index);
      return geometryFor({ ...this.facilityCatalogItem(system), width: VR_BAY_WIDTH }, gridX, gridZ, 0, system.id);
    });
    const walls = vrWingWalls(systems.length);
    const bounds = this.gridSystem.unlockedBounds;
    const obstacles = this.collisionSystem.fixedObstacles;
    if (candidates.some(({ reserved }) => reserved.minX < bounds.minX || reserved.minZ < bounds.minZ ||
      reserved.maxX > bounds.maxX || reserved.maxZ > bounds.maxZ ||
      existing.some((entry) => entry.solids.length && overlaps(reserved, entry.reserved)) ||
      obstacles.some((obstacle) => overlaps(reserved, obstacle)))) return;
    if (walls.some((wall) => obstacles.some((obstacle) => overlaps(wall, obstacle)) ||
      existing.some((entry) => entry.solids.some((solid) => overlaps(solid, wall))))) return;
    const oldWalls = vrWingWalls(systems.length, this.legacyVRWing);
    this.collisionSystem.vrWalls = oldWalls;
    const previous = this.getPlacedGeometries();
    const reachable = previous.filter((entry) => this.hasRequiredAccess(entry, previous));
    this.collisionSystem.vrWalls = walls;
    const proposed = [...existing, ...candidates];
    if ([...candidates, ...reachable.filter((entry) => !ids.has(entry.id))].some((entry) => !this.hasRequiredAccess(entry, proposed))) {
      this.collisionSystem.vrWalls = oldWalls;
      return;
    }
    for (const system of systems) this.gridSystem.releaseOwner(system.id);
    this.legacyVRWing = false;
    systems.forEach((system, index) => {
      const slot = vrBaySlot(index), { center } = candidates[index];
      Object.assign(system, slot);
      system.group.position.set(center.x, 0, center.z);
      this.reserve(this.facilityCatalogItem(system), slot.gridX, slot.gridZ, 0, system.id);
    });
  }

  public addReceptionCounter(persist: (desk: ReceptionDesk, price: number, reputation: number) => boolean, prepaid = false): ReceptionDesk {
    if (this.busy || this.isMovingItem || this.activeItem) throw new Error('Finish the current placement first.');
    const count = this.receptionDesks.size;
    if (count >= MAX_RECEPTION_COUNTERS) throw new Error('Reception already has four counters.');
    const first = this.receptionDesk;
    if (!first) throw new Error('A starter counter is required.');
    const item = BUILDABLE_ITEMS.find((entry) => entry.id === 'reception_counter')!;
    if (!prepaid && !this.economySystem.canAfford(item.price)) throw new Error('Not enough cash.');
    const rotation = first.rotationIndex;
    const slot = rotatedPoint({ x: first.gridX, z: first.gridZ }, count * RECEPTION_COUNTER_SPACING, 0, rotation);
    const desk = new ReceptionDesk(`counter_${crypto.randomUUID()}`, slot.x, slot.z, rotation);
    const candidate = geometryFor(item, slot.x, slot.z, rotation, desk.id);
    const error = this.validateGeometry(candidate);
    if (error) throw new Error(error);
    desk.build();
    desk.group.position.set(candidate.center.x, 0, candidate.center.z);
    if (!persist(desk, item.price, item.reputationBonus ?? 0)) {
      desk.group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const material = object.material as THREE.MeshStandardMaterial;
        material.map?.dispose();
        material.dispose();
      });
      throw new Error('Could not save the new counter. Your cash has been kept.');
    }
    this.scene.add(desk.group);
    this.receptionDesks.set(desk.id, desk);
    this.reserve(item, slot.x, slot.z, rotation, desk.id);
    if (!prepaid) this.economySystem.spend(item.price);
    this.economySystem.addReputation(item.reputationBonus ?? 0);
    this.refreshLayout();
    this.onReceptionPlaced?.(desk);
    return desk;
  }

  public async addVRSystem(persist: (facility: FacilityEntity, price: number) => boolean, prepaid = false): Promise<FacilityEntity> {
    if (this.busy || this.isMovingItem || this.activeItem) throw new Error('Finish the current placement first.');
    const count = this.vrSystemCount;
    if (count >= VR_MAX_SYSTEMS) throw new Error('The VR Wing already has six systems.');
    if (!prepaid && !this.economySystem.canAfford(VR_ADDITIONAL_SYSTEM_PRICE)) throw new Error('Not enough cash.');
    const { gridX, gridZ } = vrBaySlot(count, this.legacyVRWing);
    const facility = new FacilityEntity(`vr_${crypto.randomUUID()}`, 'vr', gridX, gridZ);
    facility.vrWing = true;
    const item = this.facilityCatalogItem(facility);
    const candidate = geometryFor(item, gridX, gridZ, 0, facility.id);
    const next = vrWingWalls(count + 1, this.legacyVRWing);
    const collision = this.collisionSystem;
    const existing = this.getPlacedGeometries();
    const reachable = existing.filter((entry) => this.hasRequiredAccess(entry, existing));
    const current = collision.vrWalls;
    try {
      if (next.some((wall) => collision.fixedObstacles.some((obstacle) => overlaps(wall, obstacle)) ||
        existing.some((entry) => entry.solids.some((solid) => overlaps(wall, solid))) ||
        this.getCustomerBodies().some((person) => circleOverlaps(person, CUSTOMER_RADIUS, wall)))) {
        throw new Error('Clear the furniture and walkway around the next VR bay.');
      }
      collision.vrWalls = next;
      const error = this.validateGeometry(candidate);
      if (error) throw new Error(`Next VR bay: ${error}`);
      if (reachable.some((entry) => !this.hasRequiredAccess(entry, [...existing, candidate]))) {
        throw new Error('Clear a walkway to the existing furniture before extending the VR Wing.');
      }
    } finally {
      collision.vrWalls = current;
    }
    this.busy = true;
    try {
      await facility.build();
      facility.group.position.set(candidate.center.x, 0, candidate.center.z);
      if (!prepaid && !this.economySystem.canAfford(VR_ADDITIONAL_SYSTEM_PRICE)) throw new Error('Not enough cash.');
      if (!persist(facility, VR_ADDITIONAL_SYSTEM_PRICE)) {
        facility.disposeVRModel();
        throw new Error('Could not save the new VR system. Your cash has been kept.');
      }
      this.scene.add(facility.group);
      this.registerFacility(facility, item);
      this.reserve(item, gridX, gridZ, 0, facility.id);
      if (!prepaid) this.economySystem.spend(VR_ADDITIONAL_SYSTEM_PRICE);
      this.refreshLayout();
      return facility;
    } finally {
      this.busy = false;
    }
  }

  public deselectAll() {
    if (this.selectedStation) {
      this.selectedStation.setSelected(false);
      this.selectedStation = null;
      if (this.onStationSelected) this.onStationSelected(null);
    }
    if (this.selectedReception) {
      this.selectedReception.setSelected(false);
      this.selectedReception = null;
    }
    for (const desk of this.receptionDesks.values()) {
      desk.setSelected(false);
    }
    if (this.onReceptionSelected) this.onReceptionSelected(null);
    if (this.selectedFacility) {
      this.selectedFacility.setSelected(false);
      this.selectedFacility = null;
      if (this.onFacilitySelected) this.onFacilitySelected(null);
    }
    if (this.selectedObject) {
      this.selectedObject = null;
      if (this.onObjectSelected) this.onObjectSelected(null);
    }
  }

  public moveSelectedItem(): boolean {
    if (this.busy || this.isMovingItem || this.activeItem) return false;

    if (this.selectedStation) return false;
    if (this.selectedFacility) {
      const facility = this.selectedFacility;
      if (facility.sport || facility.vrWing || facility.isUpgrading || facility.serviceOwner || facility.reservedBy) return false;
      this.startMoveFacility(facility);
      return true;
    }
    if (this.selectedObject) {
      const obj = this.selectedObject;
      this.startMoveObject(obj);
      return true;
    }
    return false;
  }

  public async startMoveStation(station: GamingStation): Promise<void> {
    if (station.tournamentReserved || station.serviceOwner || station.isOccupied || station.currentGamerId || station.isUpgrading) return;
    await this.startMove({ type: 'station', station, item: BUILDABLE_ITEMS.find((item) => item.category === 'station')!,
      originalGridX: station.gridX, originalGridZ: station.gridZ, originalRotationIndex: station.rotationIndex });
  }

  public async startMoveFacility(facility: FacilityEntity): Promise<void> {
    if (facility.sport || facility.vrWing || facility.isUpgrading || facility.serviceOwner || facility.reservedBy) return;
    await this.startMove({ type: 'facility', facility, item: this.facilityCatalogItem(facility),
      originalGridX: facility.gridX, originalGridZ: facility.gridZ, originalRotationIndex: facility.rotationIndex });
  }

  public async startMoveObject(object: THREE.Object3D): Promise<void> {
    if (!object.userData.item) return;
    await this.startMove({ type: 'object', object, item: object.userData.item,
      originalGridX: object.userData.gridX, originalGridZ: object.userData.gridZ, originalRotationIndex: object.userData.rotationIndex ?? 0 });
  }

  private async startMove(context: MovingItemContext): Promise<void> {
    if (this.busy || this.isMovingItem || this.activeItem) return;
    this.deselectAll();
    this.movingItemContext = context;
    this.gridSystem.releaseOwner(this.movingId()!);
    this.isMovingItem = true;
    (context.station?.group ?? context.facility?.group ?? context.object!).visible = false;
    this.activeItem = context.item;
    this.rotationIndex = context.originalRotationIndex;
    this.ghostGroup.rotation.y = this.rotationIndex * Math.PI / 2;
    this.updateHover(new THREE.Vector3(context.originalGridX, 0, context.originalGridZ), true);
    this.refreshLayout();
    this.onMoveModeChanged?.(true);
    await this.updateGhostModel();
    if (!this.isMovingItem) return;
    this.updateGhostValidity();
    this.ghostGroup.visible = this.footprintGroup.visible = true;
  }

  public cancelMove(): void {
    if (this.busy || !this.movingItemContext) return;
    const ctx = this.movingItemContext;
    const group = ctx.station?.group ?? ctx.facility?.group ?? ctx.object!;
    group.visible = true;
    this.reserve(ctx.item, ctx.originalGridX, ctx.originalGridZ, ctx.originalRotationIndex, this.movingId()!);
    this.isMovingItem = false;
    this.movingItemContext = undefined;
    this.activeItem = undefined;
    this.clearGhostModel();
    this.ghostGroup.visible = this.footprintGroup.visible = false;
    this.refreshLayout();
    this.onMoveModeChanged?.(false);
  }

  public getAvailableStation(): GamingStation | null {
    for (const station of this.stations.values()) {
      if (!station.tournamentReserved && station.group.visible && !station.serviceOwner && !station.isUpgrading && !station.needsService && !station.accessIssue && !station.isOccupied) {
        return station;
      }
    }
    return null;
  }
}

