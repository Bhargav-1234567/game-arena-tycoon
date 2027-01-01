import type { WorldBounds } from '../data/world-layout.ts';
import { drawFittedText } from '../services/LoungeArtwork.ts';
import { LoungeFixtures } from './LoungeFixtures.ts';
import { LoungeLighting } from './LoungeLighting.ts';
import type { LoungeDesign } from '../data/LoungeDesign.ts';
import * as THREE from 'three';
import { NETWORK_ENABLED } from '../data/NetworkPolicy.ts';
import { GridSystem } from './GridSystem.ts';
import { EconomySystem } from './EconomySystem.ts';
import { ParticleSystem } from '../services/ParticleSystem.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { SERVICE_ROOM_ENTRY_WALL_HEIGHT } from '../data/world-layout.ts';
import { CollisionSystem } from './CollisionSystem.ts';
import { SaveManager } from '../services/SaveManager.ts';
import { MAX_LOUNGE_EXPANSIONS, ROOM_FOOTPRINTS, ZONED_ROOM_FOOTPRINTS } from '../data/world-layout.ts';

export interface ExpansionStageDef {
  stage: number;
  price: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  previewBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  markerPos: THREE.Vector3;
  name: string;
}

export class ExpansionSystem {
  public onSave?: () => void;
  private scene: THREE.Scene;
  private gridSystem: GridSystem;
  private economySystem: EconomySystem;
  private particleSystem: ParticleSystem;
  public collisionSystem?: CollisionSystem;

  public currentStage: number = 0;
  public maxStage: number = MAX_LOUNGE_EXPANSIONS;

  // Expansion Stages (Initial $500, +$500 per upgrade)
  public stages: ExpansionStageDef[] = [
    {
      stage: 1,
      price: 500,
      bounds: ROOM_FOOTPRINTS[1],
      previewBounds: { minX: -6, maxX: 6, minZ: -6, maxZ: -2 },
      markerPos: new THREE.Vector3(0, 0.04, -1.0),
      name: 'North VIP Wing (+4m Depth)'
    },
    {
      stage: 2,
      price: 1000,
      bounds: ROOM_FOOTPRINTS[2],
      previewBounds: { minX: 6, maxX: 10, minZ: -6, maxZ: 8 },
      markerPos: new THREE.Vector3(5.0, 0.04, 1.0),
      name: 'East Arcade Hall (+4m Width)'
    },
    {
      stage: 3,
      price: 1500,
      bounds: ROOM_FOOTPRINTS[3],
      previewBounds: { minX: -6, maxX: 10, minZ: -10, maxZ: -6 },
      markerPos: new THREE.Vector3(2.0, 0.04, -5.0),
      name: 'Pro Gaming Arena (+4m Depth)'
    },
    {
      stage: 4,
      price: 2000,
      bounds: ROOM_FOOTPRINTS[4],
      previewBounds: { minX: 10, maxX: 14, minZ: -10, maxZ: 8 },
      markerPos: new THREE.Vector3(9.0, 0.04, 1.0),
      name: 'Tournament Hall (+4m Width)'
    },
    {
      stage: 5,
      price: 2500,
      bounds: ROOM_FOOTPRINTS[5],
      previewBounds: { minX: -10, maxX: -6, minZ: -10, maxZ: 8 },
      markerPos: new THREE.Vector3(-5.0, 0.04, 1.0),
      name: 'West Streamer Lounge (+4m Width)'
    },
    {
      stage: 6,
      price: 3000,
      bounds: ROOM_FOOTPRINTS[6],
      previewBounds: { minX: -10, maxX: 14, minZ: -14, maxZ: -10 },
      markerPos: new THREE.Vector3(2.0, 0.04, -9.0),
      name: 'Grand Esports Colosseum (+4m Depth)'
    }
  ];

  // Current active room bounds
  public currentBounds = { ...ROOM_FOOTPRINTS[0] };
  private cutaway = false;
  private expanding = false;

  // Building Kit Models Cache
  private wallsReady = false;
  private readonly wallBody = new THREE.MeshStandardMaterial({ color: 0x3b3e50 });
  private readonly wallBand = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
  private readonly wallTrim = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
  private readonly fixtures = new LoungeFixtures();
  private readonly lighting = new LoungeLighting();
  private readonly zonedLights: boolean;
  private readonly frontageEnd?: number;
  private loungeDesign: LoungeDesign = {};
  private frontageLevel = 0;

  // Scene Groups
  public wallsGroup: THREE.Group = new THREE.Group();
  public markerGroup: THREE.Group = new THREE.Group();
  public previewGroup: THREE.Group = new THREE.Group();

  // Marker Elements
  public markerDiscMesh?: THREE.Mesh;
  private markerBorderMesh?: THREE.Mesh;
  private markerPulseMesh?: THREE.Mesh;
  private markerCanvas?: HTMLCanvasElement;
  private markerTexture?: THREE.CanvasTexture;
  private previewMesh?: THREE.Mesh;
  private annexBounds?: WorldBounds;
  private previewLines?: THREE.LineSegments;

  private isHovered: boolean = false;
  private markerScaleTarget: number = 1.0;

  public onFloatingText?: (text: string, worldPos: THREE.Vector3, color?: string) => void;
  public onExpansionChanged?: (stage: number, nextPrice: number) => void;
  public validateExpansion?: (bounds: WorldBounds) => string;

  constructor(
    scene: THREE.Scene,
    gridSystem: GridSystem,
    economySystem: EconomySystem,
    particleSystem: ParticleSystem,
    zoned = false,
    employeeRoomRight?: number
  ) {
    this.scene = scene;
    this.zonedLights = zoned;
    if (!NETWORK_ENABLED) this.frontageEnd = employeeRoomRight;
    this.gridSystem = gridSystem;
    this.economySystem = economySystem;
    this.particleSystem = particleSystem;
    const laterWings = ['VR District Wing', 'West Social Lounge', 'League Practice Hall', 'East Broadcast Wing', 'Championship Hall', 'Grand Gaming Arena'];
    for (let stage = 7; stage <= this.maxStage; stage++) {
      const before = ROOM_FOOTPRINTS[stage - 1], bounds = ROOM_FOOTPRINTS[stage];
      const previewBounds = { ...bounds };
      const markerPos = new THREE.Vector3((before.minX + before.maxX) / 2, .04, (before.minZ + before.maxZ) / 2);
      if (bounds.minZ < before.minZ) {
        previewBounds.maxZ = before.minZ;
        markerPos.z = before.minZ + 1.2;
      } else if (bounds.minX < before.minX) {
        previewBounds.maxX = before.minX;
        markerPos.x = before.minX + 1.2;
      } else {
        previewBounds.minX = before.maxX;
        markerPos.x = before.maxX - 1.2;
      }
      // Leave these controls outside the VR Wing as the automatic bays fill in.
      if (stage === 8) markerPos.z = 1;
      if (stage === 9) markerPos.x = before.maxX - 4;
      this.stages.push({ stage, price: stage * 500, bounds, previewBounds, markerPos, name: laterWings[stage - 7] });
    }
    if (zoned) {
      this.currentBounds = { ...ZONED_ROOM_FOOTPRINTS[0] };
      this.stages = this.stages.map((stage) => ({ ...stage, bounds: ZONED_ROOM_FOOTPRINTS[stage.stage] }));
      Object.assign(this.stages[0], {
        previewBounds: { minX: -6, maxX: 8, minZ: -6, maxZ: -4 },
        markerPos: new THREE.Vector3(1, .04, -3),
        name: 'North VIP Wing (+2m Depth)'
      });
      Object.assign(this.stages[1], {
        previewBounds: { minX: 8, maxX: 10, minZ: -6, maxZ: 8 },
        markerPos: new THREE.Vector3(7, .04, -1.2),
        name: 'East Arcade Hall (+2m Width)'
      });
    }

    if (employeeRoomRight !== undefined) {
      this.currentBounds = { ...this.currentBounds, minZ: Math.min(-4, this.currentBounds.minZ), maxX: employeeRoomRight };
      let previousRight = employeeRoomRight;
      this.stages = this.stages.map((stage) => {
        const east = [2, 4, 10].includes(stage.stage);
        const width = stage.stage === 4 ? 4 : 2;
        const bounds = { ...stage.bounds, maxX: previousRight + (east ? width : 0) };
        const previewBounds = east
          ? { ...stage.previewBounds, minX: previousRight, maxX: bounds.maxX }
          : [5, 8].includes(stage.stage) ? stage.previewBounds : { ...stage.previewBounds, maxX: bounds.maxX };
        if (stage.stage === 1) previewBounds.maxZ = this.currentBounds.minZ;
        const markerPos = stage.markerPos.clone();
        if (east) markerPos.x = previousRight - 1.2;
        previousRight = bounds.maxX;
        return { ...stage, bounds, previewBounds, markerPos };
      });
    }

    this.wallsGroup.name = 'BuildingKit_Walls';
    this.markerGroup.name = 'FloorExpansion_Marker';
    this.previewGroup.name = 'FloorExpansion_Preview';

    this.scene.add(this.wallsGroup, this.fixtures.frontage, this.fixtures.interior, this.lighting.group);
    this.scene.add(this.markerGroup);
    this.scene.add(this.previewGroup);

    // Initial starter room grid unlock (Stage 0: [-6, 5] x [-2, 7])
    this.gridSystem.setZoneUnlocked(
      this.currentBounds.minX,
      this.currentBounds.maxX - 1,
      this.currentBounds.minZ,
      this.currentBounds.maxZ - 1,
      true
    );
  }

  public async setup() {
    this.wallsReady = true;

    // Restore save if available
    const save = SaveManager.getInstance().load();
    if (save && save.expansionCount !== undefined && save.expansionCount > 0) {
      this.currentStage = Math.min(save.expansionCount, this.maxStage);
      if (this.currentStage > 0) {
        const stageDef = this.stages[this.currentStage - 1];
        this.currentBounds = { ...stageDef.bounds };
        this.gridSystem.setZoneUnlocked(
          this.currentBounds.minX,
          this.currentBounds.maxX - 1,
          this.currentBounds.minZ,
          this.currentBounds.maxZ - 1,
          true
        );
      }
    }

    // Rebuild floor strictly inside current room bounds (NO floor outside/behind walls!)
    await this.gridSystem.rebuildFloor(
      this.currentBounds.minX,
      this.currentBounds.maxX,
      this.currentBounds.minZ,
      this.currentBounds.maxZ
    );

    // Build Building Kit perimeter walls
    this.rebuildWalls();

    // Create current floor marker
    this.createFloorMarker();

    // Synchronize initial collision bounds
    this.updateCollisionBounds();
  }

  public getCurrentStageDef(): ExpansionStageDef | null {
    if (this.currentStage >= this.stages.length) return null;
    return this.stages[this.currentStage];
  }

  public getCurrentPrice(): number {
    const nextStage = this.getCurrentStageDef();
    return nextStage ? nextStage.price : 0;
  }

  /**
   * Rebuilds perimeter walls, window walls, front doorway with door, and neon sign using Building Kit.
   * All 4 walls seamlessly enclose the room with clean 90-degree corners.
   */
  unloadVisual(): void {
    this.wallsReady = false;
    this.wallsGroup.clear();
    this.fixtures.unloadVisual();
    this.lighting.group.clear();
    this.gridSystem.floorGroup.clear();
    this.gridSystem.gridGroup.clear();
  }

  async restoreVisual(): Promise<void> {
    const { minX, maxX, minZ, maxZ } = this.currentBounds;
    await this.gridSystem.rebuildFloor(minX, maxX, minZ, maxZ);
    this.wallsReady = true;
    this.rebuildWalls();
  }

  public rebuildWalls() {
    if (!this.wallsReady) return;

    for (const wall of this.wallsGroup.children) {
      if (wall instanceof THREE.Mesh) wall.geometry.dispose();
    }
    this.wallsGroup.clear();
    const { minX, maxX, minZ, maxZ } = this.currentBounds;
    const height = SERVICE_ROOM_ENTRY_WALL_HEIGHT;
    const add = (material: THREE.Material, width: number, h: number, depth: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), material);
      mesh.position.set(x, y, z);
      this.wallsGroup.add(mesh);
    };
    const solid = (x: number, z: number, width: number, depth: number) => {
      const alongX = width > depth;
      // Wrap the back band around the outside corner. Butt the side band
      // against it and stop inside the front jamb, clear of the wall end.
      const skinWidth = alongX ? width : width + .02;
      const skinDepth = alongX ? depth + .02 : depth - .02;
      const skinX = alongX ? x - .01 : x;
      add(this.wallBody, width, height, depth, x, height / 2, z);
      add(this.wallBand, skinWidth, height * .29, skinDepth, skinX, height * .49, z);
      add(this.wallTrim, skinWidth, .024, skinDepth, skinX, height - .1, z);
    };
    solid((minX + maxX - .16) / 2, minZ + .08, maxX - minX - .16, .16);
    solid(minX + .08, (minZ + .16 + maxZ) / 2, .16, maxZ - minZ - .16);

    add(this.wallBody, .20, height + .01, .20, minX + .08, height / 2, maxZ - .015);

    this.fixtures.rebuild(this.currentBounds, this.loungeDesign, this.frontageEnd, this.frontageLevel);
    this.lighting.rebuild(this.currentBounds, this.zonedLights);

    this.setCutaway(this.cutaway);
  }

  public setLoungeDesign(design: LoungeDesign, name = this.fixtures.shopName, frontageLevel = this.frontageLevel): void {
    if (frontageLevel === this.frontageLevel && name === this.fixtures.shopName &&
        JSON.stringify(this.loungeDesign) === JSON.stringify(design)) return;
    this.frontageLevel = frontageLevel;
    this.fixtures.shopName = name;
    this.loungeDesign = { ...design };
    if (!this.wallsReady) return;
    this.fixtures.rebuild(this.currentBounds, this.loungeDesign, this.frontageEnd, this.frontageLevel);
  }

  public updateEntrance(dt: number, occupied: boolean): void {
    this.fixtures.updateDoor(dt, occupied);
  }

  get fixtureLights(): readonly THREE.PointLight[] { return this.fixtures.fixtureLights; }

  public setLighting(period: 'day' | 'evening' | 'night'): void {
    this.lighting.setLighting(period);
    this.fixtures.setLighting(period);
  }

  public setCutaway(cutaway: boolean): void {
    this.cutaway = cutaway;
    this.markerGroup.visible = cutaway && this.currentStage < this.maxStage;
    this.previewGroup.visible = cutaway && this.currentStage < this.maxStage;
  }

  /**
   * Constructs the clean floor marker and preview highlight for the next expansion.
   */
  private createFloorMarker() {
    // Clear previous marker & preview
    while (this.markerGroup.children.length > 0) {
      this.markerGroup.remove(this.markerGroup.children[0]);
    }
    this.previewMesh?.geometry.dispose();
    (this.previewMesh?.material as THREE.Material | undefined)?.dispose();
    this.previewLines?.geometry.dispose();
    (this.previewLines?.material as THREE.Material | undefined)?.dispose();
    this.previewGroup.clear();
    this.previewMesh = undefined;
    this.previewLines = undefined;

    const nextStage = this.getCurrentStageDef();
    if (!nextStage) {
      this.markerGroup.visible = false;
      this.previewGroup.visible = false;
      return;
    }

    this.markerGroup.visible = true;
    this.markerGroup.position.copy(nextStage.markerPos);

    // 1. High-resolution canvas texture for the floor icon
    this.markerCanvas = document.createElement('canvas');
    this.markerCanvas.width = 512;
    this.markerCanvas.height = 512;
    this.renderMarkerCanvas(nextStage.price, nextStage.name);

    this.markerTexture = new THREE.CanvasTexture(this.markerCanvas);
    this.markerTexture.needsUpdate = true;
    this.markerTexture.generateMipmaps = true;
    this.markerTexture.anisotropy = 8;

    // 2. Disc mesh lying flat on floor (1.2m radius)
    const discGeo = new THREE.CircleGeometry(1.2, 36);
    discGeo.rotateX(-Math.PI / 2);
    discGeo.computeBoundingBox();
    discGeo.computeBoundingSphere();
    const discMat = new THREE.MeshBasicMaterial({
      map: this.markerTexture,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.markerDiscMesh = new THREE.Mesh(discGeo, discMat);
    this.markerDiscMesh.position.y = 0.025;
    this.markerDiscMesh.userData = { isFloorExpansionMarker: true };
    this.markerGroup.add(this.markerDiscMesh);

    // 3. Glowing neon border ring
    const borderGeo = new THREE.RingGeometry(1.18, 1.25, 36);
    borderGeo.rotateX(-Math.PI / 2);
    borderGeo.computeBoundingBox();
    borderGeo.computeBoundingSphere();
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4, // Cyan
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.markerBorderMesh = new THREE.Mesh(borderGeo, borderMat);
    this.markerBorderMesh.position.y = 0.027;
    this.markerGroup.add(this.markerBorderMesh);

    // 4. Outer pulsing ring
    const pulseGeo = new THREE.RingGeometry(1.28, 1.38, 36);
    pulseGeo.rotateX(-Math.PI / 2);
    pulseGeo.computeBoundingBox();
    pulseGeo.computeBoundingSphere();
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.markerPulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    this.markerPulseMesh.position.y = 0.029;
    this.markerGroup.add(this.markerPulseMesh);

    // 5. Invisible large hit target mesh (1.8m radius) for effortless click detection
    const hitGeo = new THREE.CircleGeometry(1.8, 24);
    hitGeo.rotateX(-Math.PI / 2);
    hitGeo.computeBoundingBox();
    hitGeo.computeBoundingSphere();
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.035;
    hitMesh.userData = { isFloorExpansionHitTarget: true };
    this.markerGroup.add(hitMesh);

    // 6. Zone preview highlight overlay for the tiles about to be added (visibly tinted)
    const preview = nextStage.previewBounds;
    const cut = this.annexBounds;
    const x1 = cut ? Math.max(preview.minX, cut.minX) : 0, x2 = cut ? Math.min(preview.maxX, cut.maxX) : 0;
    const z1 = cut ? Math.max(preview.minZ, cut.minZ) : 0, z2 = cut ? Math.min(preview.maxZ, cut.maxZ) : 0;
    const areas = x2 > x1 && z2 > z1 ? [
      { ...preview, maxX: x1 }, { ...preview, minX: x2 },
      { minX: x1, maxX: x2, minZ: preview.minZ, maxZ: z1 },
      { minX: x1, maxX: x2, minZ: z2, maxZ: preview.maxZ },
    ] : [preview];
    const faces: number[] = [], lines: number[] = [];
    for (const { minX, maxX, minZ, maxZ } of areas) {
      if (maxX <= minX || maxZ <= minZ) continue;
      const a = [minX, .015, minZ], b = [maxX, .015, minZ];
      const c = [maxX, .015, maxZ], d = [minX, .015, maxZ];
      faces.push(...a, ...b, ...c, ...c, ...d, ...a);
      lines.push(...a, ...b, ...b, ...c, ...c, ...d, ...d, ...a);
    }
    const plane = new THREE.BufferGeometry();
    plane.setAttribute('position', new THREE.Float32BufferAttribute(faces, 3));
    this.previewMesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({
      color: 0x10b981, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.previewMesh.userData = { isFloorExpansionPreview: true };
    this.previewGroup.add(this.previewMesh);
    const outline = new THREE.BufferGeometry();
    outline.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    this.previewLines = new THREE.LineSegments(outline, new THREE.LineBasicMaterial({
      color: 0x34d399, transparent: true, opacity: .70, depthWrite: false,
    }));
    this.previewGroup.add(this.previewLines);

    if (cut && this.markerGroup.position.z + 1.8 >= cut.minZ && this.markerGroup.position.z - 1.8 <= cut.maxZ) {
      this.markerGroup.position.x = Math.min(this.markerGroup.position.x, cut.minX - 2);
    }
    this.markerGroup.updateMatrixWorld(true);
    this.previewGroup.updateMatrixWorld(true);
  }

  private renderMarkerCanvas(price: number, name: string) {
    if (!this.markerCanvas) return;
    const ctx = this.markerCanvas.getContext('2d')!;
    const w = this.markerCanvas.width;
    const h = this.markerCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Dark cyber disc background
    const bgGrad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, 230);
    bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
    bgGrad.addColorStop(0.75, 'rgba(15, 23, 42, 0.90)');
    bgGrad.addColorStop(1, 'rgba(10, 15, 29, 0.98)');

    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 230, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Outer cyan glowing border
    ctx.save();
    ctx.shadowColor = '#06b6d4';
    ctx.shadowBlur = 18;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#06b6d4';
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 1. Expand Icon & Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 36px "Segoe UI", Inter, sans-serif';
    ctx.fillText('⤢ EXPAND ROOM', w / 2, 115);

    // 2. Big Bold Gold Price Tag
    ctx.save();
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 84px "Segoe UI", Inter, sans-serif';
    ctx.shadowColor = 'rgba(251, 191, 36, 0.65)';
    ctx.shadowBlur = 8;
    ctx.fillText(`$${price.toLocaleString()}`, w / 2, 225);
    ctx.restore();

    // 3. Action Subtitle
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 32px "Segoe UI", Inter, sans-serif';
    ctx.fillText('CLICK TO UNLOCK', w / 2, 320);

    // 4. Area Name Pill
    ctx.fillStyle = '#34d399';
    ctx.font = '600 24px "Segoe UI", Inter, sans-serif';
    drawFittedText(ctx, 1, name.toUpperCase(), w / 2, 385, 360);
  }

  public getRaycastTargets(): THREE.Object3D[] {
    if (!this.markerGroup.visible) return [];
    const targets: THREE.Object3D[] = [];
    this.markerGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        targets.push(child);
      }
    });
    if (this.previewMesh) targets.push(this.previewMesh);
    return targets;
  }

  public setUtilityAnnexBounds(bounds: WorldBounds | undefined): void {
    this.annexBounds = bounds;
    this.createFloorMarker();
    this.setCutaway(this.cutaway);
  }

  public extendUtilityFloor(extraDepth: number, rebuild = true): void {
    if (extraDepth <= 0) return;
    const previousNorth = this.currentBounds.minZ;
    this.currentBounds = { ...this.currentBounds, minZ: previousNorth - extraDepth };
    this.stages = this.stages.map(stage => {
      const north = ![2, 4, 5, 8, 10].includes(stage.stage);
      const markerPos = stage.markerPos.clone();
      if (north) markerPos.z -= extraDepth;
      return {
        ...stage,
        bounds: { ...stage.bounds, minZ: stage.bounds.minZ - extraDepth },
        previewBounds: { ...stage.previewBounds, minZ: stage.previewBounds.minZ - extraDepth,
          maxZ: stage.previewBounds.maxZ - (north ? extraDepth : 0) },
        markerPos,
      };
    });
    const { minX, maxX, minZ, maxZ } = this.currentBounds;
    this.gridSystem.setZoneUnlocked(minX, maxX - 1, minZ, previousNorth - 1, true);
    if (rebuild) {
      void this.gridSystem.rebuildFloor(minX, maxX, minZ, maxZ);
      this.rebuildWalls();
      this.updateCollisionBounds();
      this.createFloorMarker();
    }
  }

  public setHovered(hovered: boolean) {
    if (this.isHovered === hovered) return;
    this.isHovered = hovered;
    this.markerScaleTarget = hovered ? 1.08 : 1.0;

    if (this.markerBorderMesh) {
      const mat = this.markerBorderMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(hovered ? 0xfbbf24 : 0x06b6d4);
    }

    // Toggle preview highlight visibility
    if (this.previewMesh) {
      (this.previewMesh.material as THREE.MeshBasicMaterial).opacity = hovered ? 0.45 : 0.22;
    }
    if (this.previewLines) {
      (this.previewLines.material as THREE.LineBasicMaterial).opacity = hovered ? 1.0 : 0.70;
    }
  }

  public async tryExpand(prepaid = false): Promise<boolean> {
    if (this.expanding) return false;
    if (this.economySystem.level < 3) {
      this.onFloatingText?.('Reach level 3 to expand', new THREE.Vector3(0, 2, 0), '#fbbf24');
      return false;
    }
    this.expanding = true;
    try { return await this.expandCurrent(prepaid); }
    finally { this.expanding = false; }
  }

  private async expandCurrent(prepaid: boolean): Promise<boolean> {
    const nextStage = this.getCurrentStageDef();
    if (!nextStage) return false;
    const blocked = this.validateExpansion?.(nextStage.bounds);
    if (blocked) {
      this.onFloatingText?.(blocked, nextStage.markerPos.clone().add(new THREE.Vector3(0, 1, 0)), '#fbbf24');
      return false;
    }

    const price = nextStage.price;

    // Check money
    if (!prepaid && !this.economySystem.spend(price)) {
      SoundManager.getInstance().playPlacement();
      if (this.onFloatingText) {
        this.onFloatingText(
          `Need $${price.toLocaleString()} to Expand!`,
          nextStage.markerPos.clone().add(new THREE.Vector3(0, 1.2, 0)),
          '#ef4444'
        );
      }
      return false;
    }

    // Expansion Succeeded!
    this.currentStage++;

    // 1. Audio Fanfare & VFX
    SoundManager.getInstance().playEvent('expansion');
    this.particleSystem.spawnBurst(
      nextStage.markerPos.clone().add(new THREE.Vector3(0, 0.4, 0)),
      0x10b981,
      40
    );
    this.particleSystem.spawnBurst(
      nextStage.markerPos.clone().add(new THREE.Vector3(0, 0.4, 0)),
      0xfbbf24,
      30
    );

    if (this.onFloatingText) {
      this.onFloatingText(
        `🎉 ${nextStage.name} Unlocked!`,
        nextStage.markerPos.clone().add(new THREE.Vector3(0, 1.5, 0)),
        '#34d399'
      );
    }

    // 2. Update room bounds
    this.currentBounds = { ...nextStage.bounds };

    // 3. Unlock grid cells
    this.gridSystem.setZoneUnlocked(
      this.currentBounds.minX,
      this.currentBounds.maxX - 1,
      this.currentBounds.minZ,
      this.currentBounds.maxZ - 1,
      true
    );

    // 4. Rebuild floor strictly inside new room bounds (NO floor outside!)
    await this.gridSystem.rebuildFloor(
      this.currentBounds.minX,
      this.currentBounds.maxX,
      this.currentBounds.minZ,
      this.currentBounds.maxZ
    );

    // 5. Rebuild Building Kit walls around new room perimeter
    this.rebuildWalls();

    // 6. Update physical collision bounds
    this.updateCollisionBounds();

    // 7. Create next floor marker (with new price: +$500)
    this.setHovered(false);
    this.createFloorMarker();

    // 8. Auto-save
    this.saveState();

    // 9. Notify UI listeners (e.g. HUD button update)
    if (this.onExpansionChanged) {
      this.onExpansionChanged(this.currentStage, this.getCurrentPrice());
    }

    return true;
  }

  private updateCollisionBounds() {
    if (!this.collisionSystem) return;
    this.collisionSystem.setRoomBounds(
      this.currentBounds.minX + 0.2,
      this.currentBounds.maxX - 0.2,
      this.currentBounds.minZ + 0.2,
      this.currentBounds.maxZ - 0.2
    );
  }

  public update(elapsedTime: number) {
    if (!this.markerGroup.visible) return;

    // Smooth scale lerp
    const curScale = this.markerGroup.scale.x;
    const nextScale = THREE.MathUtils.lerp(curScale, this.markerScaleTarget, 0.2);
    this.markerGroup.scale.set(nextScale, nextScale, nextScale);

    // Subtle pulsing ring
    if (this.markerPulseMesh) {
      const pulseScale = 1.0 + Math.sin(elapsedTime * 3.5) * 0.05;
      this.markerPulseMesh.scale.set(pulseScale, pulseScale, pulseScale);
      (this.markerPulseMesh.material as THREE.MeshBasicMaterial).opacity =
        0.35 + Math.sin(elapsedTime * 3.5) * 0.25;
    }

    // Gentle hover bobbing
    const nextStage = this.getCurrentStageDef();
    if (nextStage) {
      this.markerGroup.position.y = nextStage.markerPos.y + Math.sin(elapsedTime * 2.5) * 0.006;
    }
  }

  private saveState() {
    if (this.onSave) { this.onSave(); return; }
    const saveMgr = SaveManager.getInstance();
    const existing = saveMgr.load();
    if (existing) {
      existing.expansionCount = this.currentStage;
      saveMgr.save(existing);
    }
  }
}
