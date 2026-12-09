import * as THREE from 'three';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { SERVICE_ROOM_ENTRY_WALL_HEIGHT, SERVICE_ROOM_LOW_WALL_HEIGHT } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import { UTILITY_AISLE_WIDTH } from './UtilitySuite.ts';

export class UtilityAnnex {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  entrance?: WorldBounds;
  private leaves: THREE.Group[] = [];
  private slide = 0;
  doorZ = 0;
  readonly doorWidth = 2;

  move(server: WorldBounds, power: WorldBounds, lounge: WorldBounds, sharesEmployeeWall: boolean): void {
    const minX = server.minX - UTILITY_AISLE_WIDTH, minZ = server.minZ, maxX = power.maxX, front = power.maxZ;
    const width = maxX - minX, center = (minX + maxX) / 2;
    const doorZ = front - 7;
    this.entrance = { minX, maxX, minZ, maxZ: front };
    this.doorZ = doorZ;
    const disposed = new Set<THREE.Material>();
    this.group.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      disposed.add(node.material);
    });
    for (const material of disposed) {
      if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
      material.dispose();
    }
    this.group.clear();
    this.obstacles.length = 0;
    const frame = new THREE.MeshStandardMaterial({ color: 0x272432 });
    const timber = new THREE.MeshStandardMaterial({ color: 0xb47542 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x96a9cf, transparent: true, opacity: .14, depthWrite: false });
    const trim = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const sideWall = new THREE.MeshStandardMaterial({ color: 0x3b3e50 });
    const floor = new THREE.MeshStandardMaterial({ color: 0xb8a895, roughness: .9 });
    const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number,
      parent = this.group) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
    };
    const wall = (x: number, z: number, w: number, d: number, height: number) => {
      box(sideWall, w, height, d, x, height / 2, z);
      const faceWidth = w > d ? w : w + .02, faceDepth = w > d ? d + .02 : d;
      box(cladding, faceWidth, height * .29, faceDepth, x, height * .49, z);
      box(trim, faceWidth, .024, faceDepth, x, height - .10, z);
      this.obstacles.push({ id: 'annex-wall-' + this.obstacles.length, type: 'wall',
        minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    };
    box(floor, width, .16, front - minZ, center, -.08, (minZ + front) / 2);
    wall(center, front, width, .16, SERVICE_ROOM_LOW_WALL_HEIGHT);
    wall(center, minZ + .08, width, .16, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
    const gap = this.doorWidth;
    for (const [start, end] of [
      [lounge.minZ, doorZ - gap / 2],
      [doorZ + gap / 2, sharesEmployeeWall ? 3 : front],
    ]) {
      const length = end - start;
      if (length <= 0) continue;
      wall(minX - .08, (start + end) / 2, .16, length, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
    }
    const meter = (label: string, x: number, z: number, angle: number, width: number, color: string, height = 1.33) => {
      const panel = new THREE.Group();
      panel.position.set(x, height, z);
      panel.rotation.y = angle;
      box(frame, width + .12, .55, .13, 0, 0, 0, panel);
      const display = loungeArtwork(width, .43, (ctx, aspect) => {
        ctx.fillStyle = '#122131'; ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#d9e9ee'; ctx.font = '850 155px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        drawFittedText(ctx, aspect, label, 256, 138, 450);
        ctx.fillStyle = color;
        for (let index = 0; index < 7; index++) {
          const h = 36 + (index * 29) % 106;
          ctx.fillRect(70 + index * 56, 397 - h, 27, h);
        }
      });
      display.position.z = .07;
      panel.add(display);
      this.group.add(panel);
    };
    if (!sharesEmployeeWall) {
      meter('POWER METER', minX + .07, doorZ + 3.6, Math.PI / 2, .76, '#ffc471');
      meter('BREAKER PANEL', minX + .07, doorZ + 1.7, Math.PI / 2, .92, '#ffad67');
    } else {
      meter('POWER METER', minX + 1.15, front - .13, Math.PI, .76, '#ffc471', .59);
      meter('BREAKER PANEL', minX + 2.3, front - .13, Math.PI, .92, '#ffad67', .59);
    }
    meter('NETWORK STATUS', minX + 1.05, minZ + .23, 0, .85, '#62dcff');
    meter('SERVER LOAD', server.minX + 1.25, minZ + .23, 0, .96, '#7aebc1');
    box(frame, .16, .26, gap + .16, minX, 2.42, doorZ);
    box(trim, .17, .028, gap, minX, 2.28, doorZ);
    const sign = loungeArtwork(gap - .08, .23, (ctx, aspect) => {
      ctx.fillStyle = '#fff2ff';
      ctx.font = '900 265px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, 'UTILITY ROOM', 256, 256, 470);
    });
    sign.position.set(minX - .09, 2.42, doorZ);
    sign.rotation.y = -Math.PI / 2;
    this.group.add(sign);
    this.slide = 0;
    this.leaves = [-1, 1].map(side => {
      const leaf = new THREE.Group();
      leaf.position.set(minX - .05, 0, doorZ + side * gap / 4);
      leaf.rotation.y = -Math.PI / 2;
      box(glass, gap / 2 - .035, 2.17, .04, 0, 1.16, 0, leaf);
      box(frame, gap / 2, .055, .06, 0, .075, 0, leaf);
      box(timber, .065, .27, .075, -side * .42, 1.05, 0, leaf);
      this.group.add(leaf);
      return leaf;
    });
  }

  updateDoor(seconds: number, player: THREE.Vector3): void {
    if (!this.entrance) return;
    const open = Math.abs(player.x - this.entrance.minX) < 1.6 && Math.abs(player.z - this.doorZ) < 1.45;
    this.slide += (Number(open) - this.slide) * Math.min(1, seconds * 8);
    this.leaves.forEach((leaf, index) => {
      leaf.position.z = this.doorZ + (index ? 1 : -1) * (this.doorWidth / 4 + this.slide);
    });
  }
}
