import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';
import { RECEPTION_WALL_Z as front, SERVICE_ROOM_ENTRY_WALL_HEIGHT as height } from '../data/world-layout.ts';
import { loungeArtwork, drawFittedText } from '../services/LoungeArtwork.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import { MAX_PLAYER_POWERUP_LEVEL, PLAYER_POWERUPS, type PlayerPowerup, type PlayerPowerupLevels } from '../data/PlayerPowerups.ts';

export const OFFICE_ITEMS = [
  ['Executive desk', 300], ['Office chairs', 180], ['Computer', 450],
  ['Storage lockers', 240], ['Notice board', 120], ['Analytics display', 320], ['Document trays', 100]
] as const;

export class ManagerOffice {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  readonly levels: number[];
  readonly playerPowerups: PlayerPowerupLevels;
  private width = 0;
  readonly deskPosition = new THREE.Vector3();
  private readonly localPlayer = new THREE.Vector3();
  private readonly doors: THREE.Mesh[] = [];
  private slide = 0;

  updateDoor(dt: number, player: THREE.Vector3): void {
    if (!this.width) return;
    const local = this.group.worldToLocal(this.localPlayer.copy(player));
    const near = Math.abs(local.x - this.width / 2) < 1.6 && Math.abs(local.z - front) < 1.5;
    this.slide = THREE.MathUtils.damp(this.slide, near ? .9 : 0, 10, dt);
    this.doors.forEach((door, i) => { door.position.x = this.width / 2 + (i ? 1 : -1) * (.45 + this.slide); });
  }

  constructor(saved?: number[], playerPowerups?: PlayerPowerupLevels) {
    this.levels = saved?.slice() ?? OFFICE_ITEMS.map(() => 1);
    this.playerPowerups = { operation: 1, movement: 1, ...playerPowerups };
  }

  powerupPrice(kind: PlayerPowerup): number {
    return PLAYER_POWERUPS[kind].baseCost * this.playerPowerups[kind];
  }

  upgradePowerup(kind: PlayerPowerup, cash: number, save: (cost: number) => boolean): string {
    const level = this.playerPowerups[kind];
    if (!this.width || level >= MAX_PLAYER_POWERUP_LEVEL) return 'Upgrade unavailable.';
    const cost = this.powerupPrice(kind);
    if (cost > cash) return 'Not enough collected cash.';
    this.playerPowerups[kind] = level + 1;
    let saved = false;
    try {
      saved = save(cost);
    } finally {
      if (!saved) this.playerPowerups[kind] = level;
    }
    return saved ? '' : 'Could not save. No cash was spent.';
  }

  price(index: number): number {
    return OFFICE_ITEMS[index][1] * this.levels[index];
  }

  upgrade(index: number, cash: number, save: (cost: number) => boolean): string {
    if (!this.width || !OFFICE_ITEMS[index] || this.levels[index] >= 5) return 'Upgrade unavailable.';
    const cost = this.price(index);
    if (cost > cash) return 'Not enough collected cash.';
    this.levels[index]++;
    let saved = false;
    try {
      saved = save(cost);
    } finally {
      if (!saved) this.levels[index]--;
    }
    if (!saved) return 'Could not save. No cash was spent.';
    this.build();
    return '';
  }

  fit(left: number, right: number): void {
    const width = right - left >= 6 ? right - left : 0;
    if (this.width === width && this.group.position.x === left) return;
    this.group.position.set(left, 0, 0);
    this.width = width;
    this.build();
  }

  unloadVisual(): void {
    this.group.clear();
    this.doors.length = 0;
  }

  restoreVisual(): void {
    this.build();
  }

  public build(): void {
    const materials = new Set<THREE.MeshStandardMaterial>();
    this.group.traverse(mesh => {
      if (mesh instanceof THREE.Mesh) {
        mesh.geometry.dispose();
        materials.add(mesh.material);
      }
    });
    materials.forEach(m => { m.map?.dispose(); m.dispose(); });
    this.group.clear();
    this.doors.length = 0;
    this.obstacles.length = 0;
    const w = this.width;
    if (!w) return;
    const mid = w / 2;
    this.group.userData.deskCenter = mid;
    this.group.localToWorld(this.deskPosition.set(mid, 0, 5.55));
    const [desk, seat, pc, locker, board, chart, files] = this.levels;
    const finish = (level: number) => [0, 0x93644a, 0x477e79, 0x436598, 0x70528c, 0xd8a354][level];
    const ink = 0x273345, cream = 0xfce6ba, mint = 0x67e6cb;
    const paints = new Map<number, THREE.MeshStandardMaterial>();
    const box = (color: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
      if (!paints.has(color)) paints.set(color, new THREE.MeshStandardMaterial({ color }));
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), paints.get(color));
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      return mesh;
    };
    const block = (x: number, z: number, dx: number, dz: number, type: SolidObstacle['type']) => {
      const center = this.group.localToWorld(new THREE.Vector3(x, 0, z));
      const halfX = dx / 2, halfZ = dz / 2;
      this.obstacles.push({ id: 'office-' + this.obstacles.length, type,
        minX: center.x - halfX, maxX: center.x + halfX,
        minZ: center.z - halfZ, maxZ: center.z + halfZ });
    };
    box(0x436061, mid, .013, (8 + front) / 2, w - .05, .02, 8 - front);
    box(0xbc9767, mid, .029, 5.45, w - 1.5, .01, 4.44);
    box(0x304956, mid, .036, 5.45, w - 1.62, .01, 4.32);
    const span = mid - .9;
    for (const side of [-1, 1]) {
      const x = mid + side * (mid - span / 2);
      box(0x3b3e50, x, height / 2, front, span, height, .16);
      box(0x665b64, x, height * .49, front, span - .024, height * .29, .18);
      box(0xe6a2ff, x, height - .1, front, span - .024, .024, .18);
      block(x, front, span, .16, 'wall');
      const leaf = box(ink, mid + side * .45, .96, front - .11, .89, 1.88, .035);
      leaf.material = new THREE.MeshStandardMaterial({ color: 0x8ecfcf, transparent: true, opacity: .32, depthWrite: false });
      const handle = box(cream, 0, 0, 0, .045, .32, .075);
      leaf.add(handle);
      handle.position.set(-side * .36, 0, .05);
      this.doors.push(leaf);
      box(ink, mid + side * .86, .96, front, .08, 1.92, .2);
      box(mint, mid + side * .9, 1.2, front + .11, .025, 1.3, .02);
    }
    box(ink, mid, 2.04, front, 1.84, .28, .21);
    const sign = loungeArtwork(1.76, .25, (ctx, aspect) => {
      ctx.fillStyle = '#fff0cc';
      ctx.font = '900 260px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, 'MANAGER OFFICE', 256, 256, 485);
    });
    sign.position.set(mid, 2.04, front + .115);
    this.group.add(sign);
    box(mint, mid, .03, front, 1.8, .02, .1);

    // Pinboard and performance chart flank the entrance.
    for (const side of [-1, 1]) {
      const x = mid + side * (mid - span / 2);
      box(finish(side < 0 ? board : chart), x, 1.29, front + .13, 1.78, 1.08, .07);
      box(side < 0 ? 0xad7954 : ink, x, 1.29, front + .18, 1.66, .96, .04);
      if (side < 0) {
        for (let i = 0; i < board + 1; i++) {
          const px = x - .5 + i % 3 * .5, y = 1.49 - Math.floor(i / 3) * .41;
          box(i % 2 ? cream : 0xa8e1dc, px, y, front + .22, .35, .32, .02).rotation.z = i % 2 ? .1 : -.08;
          box(ink, px, y + .1, front + .24, .04, .04, .02);
        }
      } else {
        for (let i = 0; i < chart + 2; i++) {
          const h = .22 + i * .075 + (i % 2) * .13;
          box(i % 2 ? cream : mint, x - .66 + i * .22, .91 + h / 2, front + .22, .15, h, .025);
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      const z = 3.48 + i * .59, h = 1.25 + locker * .11;
      box(ink, .44, h / 2, z, .62, h, .58);
      box(finish(locker), .76, h / 2, z, .04, h - .1, .51);
      box(cream, .8, h * .55, z + .14, .04, .18, .045);
      for (const offset of [.18, .25]) box(ink, .79, h - offset, z, .02, .026, .28);
    }
    block(.44, 4.07, .72, 1.8, 'decor');
    const size = 2.48 + .1 * desk;
    box(finish(desk), mid, .86, 5.55, size, .13, 1.06);
    box(cream, mid, .78, 5.55, size - .08, .035, 1);
    for (const side of [-1, 1]) {
      const x = mid + side * (size / 2 - .32);
      box(ink, x, .4, 5.55, .53, .76, .9);
      for (const y of [.2, .46, .68]) box(finish(desk), x, y, 6.01, .45, .16, .04);
    }
    block(mid, 5.55, 3, 1.06, 'desk');
    for (const offset of [-.75, .75, 0]) {
      const x = mid + offset, z = offset ? 4.32 : 6.68;
      box(ink, x, .28, z, .14, .5, .14);
      box(ink, x, .085, z, .58, .08, .54);
      box(finish(seat), x, .55, z, .68, .18, .65);
      box(finish(seat), x, .87, z + (offset ? -.3 : .3), .65, .48 + seat * .09, .13);
      if (seat >= 3) for (const side of [-1, 1]) box(ink, x + side * .34, .73, z, .08, .1, .48);
      block(x, z, .72, .74, 'chair');
    }
    const screens = pc >= 3 ? 2 : 1;
    for (let i = 0; i < screens; i++) {
      const x = mid + (i - (screens - 1) / 2) * .87;
      const sw = .73 + pc * .025;
      box(ink, x, 1.09, 5.34, .08, .34, .09);
      box(ink, x, 1.4, 5.34, sw, .5, .08);
      box(0x255677, x, 1.4, 5.39, sw - .06, .43, .025);
      for (let j = 0; j < pc; j++) box(mint, x - .25 + j * .12, 1.32 + j * .02, 5.41, .07, .1 + j * .04, .012);
    }
    box(ink, mid, .96, 5.82, .7, .06, .23);
    box(ink, mid + .52, .96, 5.82, .12, .07, .17);
    for (let i = 0; i < files; i++) {
      box(finish(files), mid - 1, .95 + i * .085, 5.65, .4, .035, .53);
      box(cream, mid - 1, .99 + i * .085, 5.65, .36, .05, .48);
    }
    batchFixtures(this.group);
  }
}
