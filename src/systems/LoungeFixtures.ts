import * as THREE from 'three';
import { NAVIGATION } from '../data/world-layout.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import type { LoungeDesign } from '../data/LoungeDesign.ts';
import { drawLoungeController, loungeArtwork } from '../services/LoungeArtwork.ts';

export class LoungeFixtures {
  readonly frontage = new THREE.Group();
  readonly interior = new THREE.Group();
  private panels = new THREE.Group();
  private doors: THREE.Group[] = [];
  private open = 0;
  private entranceTier = 1;

  constructor() {
    this.frontage.name = 'Lounge storefront';
    this.interior.name = 'Lounge finishes';
  }

  rebuild(bounds: WorldBounds, design: LoungeDesign): void {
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
    const cooling = design.cooling ?? 1;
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
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 64;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#172333';
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = entry >= 5 ? '#aaeeff' : '#c3fff5';
      ctx.font = '900 36px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Z O N E', 128, 34);
      const texture = new THREE.CanvasTexture(signCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.19, .24), new THREE.MeshBasicMaterial({ map: texture }));
      sign.position.set(doorX, 2.79, doorZ + .13);
      this.panels.add(sign);
    }
    box(this.frontage, frame, 2.32, .27, .24, doorX, 2.79, doorZ);
    box(this.frontage, neon, Math.min(4.8, 2.8 + entry * .35), .065, .22, doorX, 2.96, doorZ + .12);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? minX : maxX;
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
    for (let x = minX + 1; x < maxX; x += 2) {
      box(this.interior, accent, 1.78, walls >= 3 ? 1.37 : .73, .085, x, 1.13, minZ + .08);
      if (walls >= 4) for (let slat = -3; slat <= 3; slat++) {
        box(this.interior, frame, .045, 1.29, .035, x + slat * .19, 1.13, minZ + .142);
      }
      if (walls >= 5) box(this.interior, cool, 1.72, .045, .04, x, .45, minZ + .154);
    }

    const lightCount = lighting >= 3 ? 3 : 2;
    for (let i = 0; i < lightCount; i++) {
      const x = minX + 1.15 + i * (span - 2.3) / (lightCount - 1);
      box(this.interior, frame, lighting >= 3 ? 1.48 : .57, .19, .28, x, 2.66, minZ + .16);
      box(this.interior, i === 0 ? warm : cool, lighting >= 3 ? 1.29 : .42, .055, .28, x, 2.54, minZ + .18);
      const light = new THREE.PointLight(i === 0 ? 0xffc783 : 0x89c8ff, 7 + lighting * 2, 9);
      light.position.set(x, 2.6, minZ + .66);
      this.interior.add(light);
    }
    box(this.interior, frame, span - .22, .1, .14, mid, 2.94, minZ + .16);
    box(this.interior, cool, span - .4, lighting >= 4 ? .05 : .025, .035, mid, 2.925, minZ + .24);
    const sideStrip = box(this.interior, cool, Math.max(0, maxZ - minZ - .32), .025, .045,
      minX + .16, 2.925, (minZ + maxZ) / 2);
    sideStrip.rotation.y = Math.PI / 2;
    if (lighting >= 5) box(this.interior, warm, .08, .07, Math.min(3.6, maxZ - minZ - 1), minX + .12, 2.88, maxZ - 2.04);

    const white = new THREE.MeshStandardMaterial({ color: 0xd8e4e9, roughness: .45 });
    const vent = new THREE.MeshStandardMaterial({ color: 0x485767 });
    const duct = cooling >= 4;
    const unitLength = duct ? 2.7 + (cooling - 4) * .5 : cooling === 3 ? 1.45 : 1.12;
    for (let i = 0; i < (cooling >= 2 ? 2 : 1); i++) {
      const x = i ? maxX - 1.8 : minX + 1.8;
      if (cooling === 3) {
        box(this.interior, white, .92, .16, .92, x, 2.94, minZ + .88);
        box(this.interior, metal, .41, .025, .41, x, 2.845, minZ + .88);
        for (const offset of [-.34, .34]) {
          box(this.interior, vent, .66, .025, .07, x, 2.845, minZ + .88 + offset);
          box(this.interior, vent, .07, .025, .56, x + offset, 2.845, minZ + .88);
        }
        continue;
      }
      const y = duct ? 2.91 : 2.24;
      box(this.interior, duct ? metal : white, unitLength, duct ? .29 : .33, .3, x, y, minZ + .27);
      for (let slot = 0; slot < 4; slot++) {
        box(this.interior, vent, unitLength * .78, .018, .025, x, y - .1 + slot * .039, minZ + .435);
      }
    }
    if (cooling >= 5) {
      box(this.interior, white, .26, .3, .11, maxX - .6, 1.48, minZ + .14);
      box(this.interior, neon, .16, .084, .017, maxX - .6, 1.54, minZ + .202);
    }

    const posterColors = ['#7e49a2', '#2e74aa', '#bc6539'];
    const posterTitles = ['AFTER DARK', 'NEON CIRCUIT', 'HIGH SCORE'];
    for (let i = 0; i < Math.min(3, decor + 1); i++) {
      const x = mid + (i - 1) * .86 - 1.45;
      box(this.interior, decor >= 3 ? cool : frame, .69, 1.02, .11, x, 1.85, minZ + .22);
      const poster = loungeArtwork(.61, .94, (ctx) => {
        const background = ctx.createLinearGradient(0, 0, 0, 512);
        background.addColorStop(0, '#181329');
        background.addColorStop(.6, posterColors[i]);
        background.addColorStop(1, '#211526');
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#ffdaab';
        ctx.beginPath();
        ctx.arc(256, 205, 95, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#20182d';
        for (let n = 0; n < 9; n++) {
          const height = 42 + ((n * 53 + i * 67) % 110);
          ctx.fillRect(n * 58, 361 - height, 51, height);
        }
        ctx.fillStyle = '#fff1e6';
        ctx.textAlign = 'center';
        ctx.font = '900 45px system-ui';
        ctx.fillText(posterTitles[i], 256, 435);
      });
      poster.position.set(x, 1.85, minZ + .28);
      this.interior.add(poster);
    }
    const wallSign = loungeArtwork(1.9, 1.4, (ctx) => {
      drawLoungeController(ctx, 256, 170, '#f1a5ff');
      ctx.textAlign = 'center';
      ctx.font = '900 53px system-ui';
      ctx.fillStyle = '#fff2ff';
      ctx.fillText('ZONE', 256, 365);
      ctx.font = '800 30px system-ui';
      ctx.fillStyle = '#edb1ff';
      ctx.fillText('GAMING LOUNGE', 256, 410);
    });
    wallSign.position.set(mid + 1.05, 1.97, minZ + .28);
    this.interior.add(wallSign);
    if (decor >= 4) {
      box(this.interior, frame, 1.85, .13, .3, mid + 2.15, 1.19, minZ + .24);
      for (const dx of [-.54, 0, .54]) {
        box(this.interior, metal, .19, .12, .15, mid + 2.15 + dx, 1.32, minZ + .29);
        box(this.interior, decor >= 5 ? warm : metal, .23, .24, .15, mid + 2.15 + dx, 1.5, minZ + .29);
      }
    }
    this.updateDoor(0, false);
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
