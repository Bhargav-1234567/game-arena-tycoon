import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';
import { NAVIGATION, SERVICE_ROOM_ENTRY_WALL_HEIGHT } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import type { LoungeDesign } from '../data/LoungeDesign.ts';
import { drawFittedText, drawLoungeController, loungeArtwork } from '../services/LoungeArtwork.ts';

const POSTERS = [
  { title: 'AFTER DARK', color: '#7e49a2', motif: 'skyline' },
  { title: 'NEON CIRCUIT', color: '#2e74aa', motif: 'circuit' },
  { title: 'HIGH SCORE', color: '#bc6539', motif: 'controller' },
  { title: 'MIDNIGHT RUN', color: '#a13e61', motif: 'skyline' },
  { title: 'CO-OP NIGHT', color: '#347668', motif: 'controller' },
  { title: 'NEXT LEVEL', color: '#5059a4', motif: 'circuit' },
] as const;

function drawPoster(ctx: CanvasRenderingContext2D, aspect: number, index: number): void {
  const { title, color, motif } = POSTERS[index];
  const background = ctx.createLinearGradient(0, 0, 0, 512);
  background.addColorStop(0, '#181329');
  background.addColorStop(.6, color);
  background.addColorStop(1, '#211526');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 512);
  if (motif === 'skyline') {
    ctx.fillStyle = '#ffdaab';
    ctx.beginPath();
    ctx.arc(256, 205, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20182d';
    for (let n = 0; n < 9; n++) {
      const height = 42 + ((n * 53 + index * 67) % 110);
      ctx.fillRect(n * 58, 361 - height, 51, height);
    }
  } else if (motif === 'circuit') {
    ctx.strokeStyle = '#9decff';
    ctx.lineWidth = 8;
    for (const offset of [-64, 0, 64]) {
      ctx.beginPath();
      ctx.moveTo(54, 290 + offset);
      ctx.lineTo(148, 290 + offset);
      ctx.lineTo(292, 146 + offset);
      ctx.lineTo(458, 146 + offset);
      ctx.stroke();
    }
  } else {
    drawLoungeController(ctx, 256, 213, '#ffe4b0');
  }
  ctx.fillStyle = '#fff1e6';
  ctx.textAlign = 'center';
  ctx.font = '900 45px system-ui';
  drawFittedText(ctx, aspect, title, 256, 435, 460);
}

export class LoungeFixtures {
  shopName = 'ZONE';
  readonly frontage = new THREE.Group();
  readonly interior = new THREE.Group();
  private panels = new THREE.Group();
  private doors: THREE.Group[] = [];
  private open = 0;
  private entranceTier = 1;
  private mountedLights: THREE.PointLight[] = [];
  get fixtureLights(): readonly THREE.PointLight[] { return this.mountedLights; }
  private lightBounds?: WorldBounds;
  private lightPeriod?: 'day' | 'evening' | 'night';
  private lightingLevel = 1;

  unloadVisual(): void {
    this.interior.clear();
    this.frontage.clear();
    this.panels.clear();
    this.doors = [];
    this.mountedLights = [];
  }

  constructor() {
    this.frontage.name = 'Lounge storefront';
    this.interior.name = 'Lounge finishes';
  }

  rebuild(bounds: WorldBounds, design: LoungeDesign, frontageEnd = bounds.maxX): void {
    const previousPeriod = this.lightPeriod ?? 'day';
    this.lightPeriod = undefined;
    this.lightBounds = { ...bounds };
    this.mountedLights = [];
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    for (const group of [this.frontage, this.interior]) {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        materials.add(object.material as THREE.Material);
      });
      group.clear();
    }
    for (const item of geometries) item.dispose();
    for (const item of materials) {
      if ('map' in item && item.map instanceof THREE.Texture) item.map.dispose();
      item.dispose();
    }
    this.doors = [];
    this.panels = new THREE.Group();
    this.frontage.add(this.panels);

    const entry = design.entrance ?? 1;
    const walls = design.walls ?? 1;
    const lighting = design.lighting ?? 1;
    this.lightingLevel = lighting;
    const decor = design.decor ?? 1;
    this.entranceTier = entry;
    const frame = new THREE.MeshStandardMaterial({ color: entry >= 4 ? 0x233856 : 0x272432, roughness: .62 });
    const stone = new THREE.MeshStandardMaterial({ color: [0x384b60, 0x47556b, 0x343955, 0x202b46, 0x31254b][entry - 1] });
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const timber = new THREE.MeshStandardMaterial({ color: 0xb47542, roughness: .7 });
    const glass = new THREE.MeshStandardMaterial({ color: entry === 2 ? 0x789dcf : 0x96a9cf, transparent: true,
      opacity: entry === 2 ? .24 : .12, depthWrite: false, roughness: .4, side: THREE.DoubleSide });
    const metal = new THREE.MeshStandardMaterial({ color: 0xc3d3dc, metalness: .42, roughness: .45 });
    const neon = new THREE.MeshBasicMaterial({ color: entry >= 5 ? 0x91f3ff : 0xe6a2ff });
    const warm = new THREE.MeshBasicMaterial({ color: 0xffd29a });
    const cool = new THREE.MeshBasicMaterial({ color: [0xa88aff, 0xdc9bff, 0x9baeff, 0xc994ff, 0xffa3e8][lighting - 1] });
    const accent = new THREE.MeshStandardMaterial({ color: [0x3c555d, 0x35586c, 0x39445d, 0x795340, 0x53466e][walls - 1] });
    const box = (parent: THREE.Group, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const { minX, maxX, minZ, maxZ } = bounds;
    const doorX = NAVIGATION.doorX, doorZ = NAVIGATION.doorZ;
    const span = maxX - minX, mid = (minX + maxX) / 2;
    const sign = loungeArtwork(2.19, .24, (ctx, aspect) => {
      ctx.fillStyle = '#172333';
      ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = entry >= 5 ? '#aaeeff' : '#c3fff5';
      ctx.font = '900 335px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, this.shopName, 256, 270, 470);
    });
    sign.position.set(doorX, entry >= 4 ? 2.83 : 2.79, doorZ + (entry >= 4 ? 1.04 : .13));
    this.panels.add(sign);
    box(this.frontage, frame, 2.32, .27, .24, doorX, 2.79, doorZ);
    box(this.frontage, neon, Math.min(4.8, 2.8 + entry * .35), .065, .22, doorX, 2.96, doorZ + .12);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? minX : frontageEnd;
      const width = Math.abs(edge - doorX) - 1.08;
      const x = (edge + doorX + side * 1.08) / 2;
      box(this.frontage, cladding, width, .47, .12, x, .235, doorZ);
      box(this.frontage, timber, width, .045, .145, x, .478, doorZ);
      box(this.frontage, neon, width, .019, .128, x, .12, doorZ);
      box(this.panels, glass, width, .87, .035, x, .93, doorZ);
      box(this.frontage, frame, .11, 2.8, .13, doorX + side * 1.1, 1.4, doorZ);
      const leaf = new THREE.Group();
      this.doors.push(leaf);
      this.panels.add(leaf);
      box(leaf, glass, .98, 2.65, .05, -side * .51, 1.34, 0);
      box(leaf, frame, 1.02, .055, .075, -side * .51, .045, 0);
      box(leaf, metal, .055, .3, .095, -side * .87, 1.34, .066);
    }
    box(this.frontage, frame, 2.3, .025, .26, doorX, .018, doorZ);
    box(this.interior, accent, 1.9, .016, 1.05, doorX, .015, doorZ - .69);
    if (entry >= 4) {
      box(this.panels, stone, 3.7 + (entry - 4) * .9, .24, .93, doorX, 2.83, doorZ + .53);
      box(this.panels, neon, 3.35, .075, .055, doorX, 2.79, doorZ + 1.005);
    }
    const floorAccent = new THREE.MeshBasicMaterial({ color: 0x61bbba, transparent: true, opacity: .32, depthWrite: false });
    for (const side of [-1, 1]) {
      const x = doorX + side * 1.16;
      box(this.interior, floorAccent, .055, .006, Math.min(3.2, maxZ - minZ - 1), x, .009, doorZ - 2.12);
    }
    const lightCount = lighting >= 3 ? 3 : 2;
    for (let i = 0; i < lightCount; i++) {
      const x = minX + 1.15 + i * (span - 2.3) / (lightCount - 1);
      box(this.interior, frame, lighting >= 3 ? 1.48 : .57, .19, .28, x, 1.9, minZ + .23);
      box(this.interior, i === 0 ? warm : cool, lighting >= 3 ? 1.29 : .42, .055, .28, x, 1.78, minZ + .25);
      const light = new THREE.PointLight(i === 0 ? 0xffc783 : 0x89c8ff, 7 + lighting * 2, 9);
      light.position.set(x, 2.6, minZ + .66);
      this.interior.add(light);
      this.mountedLights.push(light);
    }
    if (lighting >= 4) box(this.interior, cool, span - .4, .025, .035, mid, 2.12, minZ + .19);
    if (lighting >= 5) box(this.interior, warm, .08, .07, Math.min(3.6, maxZ - minZ - 1), minX + .17, 1.91, maxZ - 2.04);

    const posterArt = new Map<number, THREE.Mesh>();
    const displayHeight = SERVICE_ROOM_ENTRY_WALL_HEIGHT / 2;
    const displayWalls = [
      { x: mid - .08, z: minZ + .16, width: span - .16, angle: 0 },
      { x: minX + .16, z: (minZ + maxZ + .16) / 2, width: maxZ - minZ - .16, angle: Math.PI / 2 },
    ];
    for (const [wallIndex, wall] of displayWalls.entries()) {
      const finish = new THREE.Group();
      finish.position.set(wall.x, 0, wall.z);
      finish.rotation.y = wall.angle;
      this.interior.add(finish);

      const panelCount = Math.ceil(wall.width / 2);
      const panelSpacing = wall.width / panelCount;
      const panelWidth = panelSpacing - .22;
      for (let index = 0; index < panelCount; index++) {
        const x = (index + .5) * panelSpacing - wall.width / 2;
        box(finish, accent, panelWidth, walls >= 3 ? 1.37 : .73, .085, x, displayHeight, .04);
        if (walls >= 4) for (let slat = -3; slat <= 3; slat++) {
          box(finish, frame, .045, 1.29, .035, x + slat * panelWidth / 9, displayHeight, .095);
        }
        if (walls >= 5) box(finish, cool, panelWidth - .06, .045, .04, x, .45, .105);
      }

      const wallSign = loungeArtwork(1.9, 1.18, (ctx, aspect) => {
        drawLoungeController(ctx, 256, 170, '#f1a5ff');
        ctx.textAlign = 'center';
        ctx.font = '900 53px system-ui';
        ctx.fillStyle = '#fff2ff';
        drawFittedText(ctx, aspect, 'ZONE', 256, 365, 460);
        ctx.font = '800 30px system-ui';
        ctx.fillStyle = '#edb1ff';
        drawFittedText(ctx, aspect, 'GAMING LOUNGE', 256, 410, 460);
      });
      wallSign.position.set(0, displayHeight, .13);
      finish.add(wallSign);

      const edge = wall.width / 2 - .75;
      const firstOffset = 1.47;
      const spacing = 2.95 - decor * .23;
      const postersPerSide = 1 + Math.floor((edge - firstOffset) / spacing);
      for (const side of [-1, 1]) {
        let variantSeed = 749 + wallIndex * 733 + side * 331;
        for (let slot = 0; slot < postersPerSide; slot++) {
          // Seed by wall and slot so a rebuild preserves the existing poster designs.
          variantSeed = (Math.imul(variantSeed, 1664525) + 1013904223) >>> 0;
          const variant = slot === 0 && wallIndex === 0 ? (side < 0 ? 0 : 1) : (variantSeed >>> 16) % POSTERS.length;
          const offset = postersPerSide > 1 ? firstOffset + slot * (edge - firstOffset) / (postersPerSide - 1) : firstOffset;
          const x = side * offset;
          box(finish, decor >= 3 ? cool : frame, .69, 1.02, .055, x, displayHeight, .135);
          const existing = posterArt.get(variant);
          const poster = existing?.clone() ?? loungeArtwork(.61, .94, (ctx, aspect) => drawPoster(ctx, aspect, variant));
          if (!existing) posterArt.set(variant, poster);
          poster.position.set(x, displayHeight, .168);
          finish.add(poster);
        }
      }

      if (decor >= 4) {
        box(finish, frame, 1.85, .10, .3, 0, .22, .18);
        for (const x of [-.54, 0, .54]) {
          box(finish, metal, .19, .08, .15, x, .31, .25);
          box(finish, decor >= 5 ? warm : metal, .23, .18, .15, x, .44, .25);
        }
      }
      batchFixtures(finish);
    }
    batchFixtures(this.frontage);
    batchFixtures(this.interior);
    this.updateDoor(0, false);
    this.setLighting(previousPeriod);
  }

  setLighting(period: 'day' | 'evening' | 'night'): void {
    if (this.lightPeriod === period || !this.lightBounds) return;
    this.lightPeriod = period;
    const { minX, maxX, minZ, maxZ } = this.lightBounds;
    const width = maxX - minX, depth = maxZ - minZ;
    const power = Math.max(26, Math.min(110, Math.sqrt(width * depth) * 2.4));
    const anchors = [[.18, .28], [.16, .73], [.81, .22]];
    this.mountedLights.forEach((light, i) => {
      if (period === 'day') {
        light.position.set(minX + 1.15 + i * (width - 2.3) / (this.mountedLights.length - 1), 2.6, minZ + .66);
        light.color.setHex(i ? 0x89c8ff : 0xffc783);
        light.intensity = 7 + this.lightingLevel * 2;
        light.distance = 9;
      } else {
        // Reuse the existing fixture lights as broad ceiling fills over the
        // west rooms, north rooms and tournament instead of adding more lights.
        const [x, z] = anchors[i];
        light.position.set(minX + width * x, 6.5, minZ + depth * z);
        light.color.setHex(i === 2 ? 0xd8e8ff : 0xffdfbc);
        light.intensity = power * (period === 'evening' ? .75 : 1);
        light.distance = Math.max(18, Math.hypot(width, depth) * .8);
        light.castShadow = false;
      }
    });
  }

  updateDoor(dt: number, near: boolean): void {
    this.open = THREE.MathUtils.lerp(this.open, near ? 1 : 0, Math.min(1, dt * 9));
    for (let i = 0; i < this.doors.length; i++) {
      const side = i === 0 ? -1 : 1;
      const door = this.doors[i];
      door.position.set(NAVIGATION.doorX + side * (1.02 + (this.entranceTier >= 3 ? this.open * .985 : 0)), 0, NAVIGATION.doorZ);
      door.rotation.y = this.entranceTier < 3 ? -side * this.open * Math.PI * .46 : 0;
    }
  }
}
