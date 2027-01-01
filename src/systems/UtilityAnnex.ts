import { NETWORK_ENABLED } from '../data/NetworkPolicy.ts';
import * as THREE from 'three';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { WorldBounds } from '../data/world-layout.ts';
import { serviceWing, EMPLOYEE_ROOM_WIDTH, SERVICE_ROOM_ENTRY_WALL_HEIGHT, SERVICE_ROOM_LOW_WALL_HEIGHT } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import { tankSlot } from './GameZoneWater.ts';
import { UTILITY_AISLE_WIDTH } from './UtilitySuite.ts';

export class UtilityAnnex {
  readonly group = new THREE.Group();
  readonly terminal = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  entrance?: WorldBounds;
  private leaves: THREE.Group[] = [];
  private slide = 0;
  doorX = 0;
  doorZ = 0;
  readonly doorWidth = NETWORK_ENABLED ? 2 : 1.68;

  readonly waterPanelPosition = new THREE.Vector3();
  private waterGauge?: THREE.Mesh;
  private waterFlow: { light: THREE.Mesh; route: THREE.CurvePath<THREE.Vector3>; offset: number }[] = [];

  private storedFraction = 0;
  private deliveryFraction = 0;

  setWaterMeter(litres: number, capacity: number, affordableLitres: number): void {
    this.storedFraction = capacity > 0 ? litres / capacity : 0;
    this.deliveryFraction = capacity > 0 ? Math.min(capacity - litres, affordableLitres) / capacity : 0;
  }

  animateWater(progress?: number): void {
    const fill = THREE.MathUtils.clamp(((progress ?? 0) - .16) / .81, 0, 1);
    if (this.waterGauge) this.waterGauge.scale.x = Math.max(.012, this.storedFraction + fill * this.deliveryFraction);
    for (const pulse of this.waterFlow) {
      pulse.light.visible = fill > 0 && fill < 1;
      if (pulse.light.visible) pulse.route.getPointAt((fill * 3 + pulse.offset) % 1, pulse.light.position);
    }
  }

  unloadVisual(): void {
    this.group.clear();
    this.terminal.clear();
    this.leaves = [];
    this.waterGauge = undefined;
    this.waterFlow = [];
  }

  move(server: WorldBounds, power: WorldBounds, lounge: WorldBounds, sharesEmployeeWall: boolean, tanks = 1): void {
    const row = !NETWORK_ENABLED;
    const minX = row ? power.minX : server.minX - UTILITY_AISLE_WIDTH;
    const minZ = row ? .14 : server.minZ;
    const maxX = power.maxX, front = power.maxZ;
    const wingStart = row ? server.minX : minX;
    const width = maxX - wingStart, center = (wingStart + maxX) / 2;
    const doorZ = row ? power.minZ : front - 7;
    const doorX = row ? serviceWing(wingStart - EMPLOYEE_ROOM_WIDTH).doors[2] : minX;
    this.doorX = doorX;
    this.entrance = { minX: wingStart, maxX, minZ, maxZ: front };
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
    this.waterFlow = [];
    this.waterGauge = undefined;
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
      // The cross wall owns both outside corners. Its bands cover the exposed
      // wall ends and the side bands stop at its inner face.
      const wrap = row && height === SERVICE_ROOM_LOW_WALL_HEIGHT;
      const faceWidth = wrap || w <= d ? w + .02 : w - .024;
      const faceDepth = d > w ? d - (wrap ? .02 : .024) : d + .02;
      box(cladding, faceWidth, height * .29, faceDepth, x, height * .49, z);
      box(trim, faceWidth, .024, faceDepth, x, height - .10, z);
      this.obstacles.push({ id: 'annex-wall-' + this.obstacles.length, type: 'wall', opaqueHeight: height,
        minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
    };
    const gap = this.doorWidth;
    if (row) {
      const high = SERVICE_ROOM_ENTRY_WALL_HEIGHT, low = SERVICE_ROOM_LOW_WALL_HEIGHT;
      // Only extend the slab beyond the current lounge floor. Keep one wall per shared edge.
      const extension = maxX - lounge.maxX;
      const edge = (lounge.maxX + maxX) / 2;
      box(floor, extension, .16, front - minZ, edge, -.08, (minZ + front) / 2);
      wall(lounge.maxX - .08, (lounge.minZ + minZ) / 2, .16, minZ - lounge.minZ, low);
      wall(edge - .08, minZ + .08, extension + .16, .16, low);
      wall(center, front - .08, width, .16, low);
      const dividerStart = doorZ + .08, dividerEnd = front - .16;
      wall(power.minX - .08, (dividerStart + dividerEnd) / 2, .16, dividerEnd - dividerStart, low);
      wall(maxX - .08, (dividerStart + dividerEnd) / 2, .16, dividerEnd - dividerStart, low);
      wall(maxX - .08, (minZ + .16 + doorZ - .08) / 2, .16, doorZ - .08 - minZ - .16, low);
      for (const [start, end] of [[minX, doorX - gap / 2], [doorX + gap / 2, power.maxX]]) {
        wall((start + end) / 2, doorZ, end - start, .16, high);
      }
      for (const side of [-1, 1]) box(frame, .07, 1.94, .19, doorX + side * (gap / 2 - .035), .97, doorZ);
      box(frame, gap, .24, .2, doorX, high - .12, doorZ);
      box(trim, gap - .18, .03, .22, doorX, high - .26, doorZ);
    } else {
      box(floor, width, .16, front - minZ, center, -.08, (minZ + front) / 2);
      wall(center, front, width, .16, SERVICE_ROOM_LOW_WALL_HEIGHT);
      wall(center, minZ + .08, width, .16, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
      for (const [start, end] of [
        [lounge.minZ, doorZ - gap / 2],
        [doorZ + gap / 2, sharesEmployeeWall ? 3 : front],
      ]) {
        const length = end - start;
        if (length <= 0) continue;
        wall(minX - .08, (start + end) / 2, .16, length, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
      }
    }
    // Terminal faces into the annex beside the entrance.
    this.terminal.clear();
    if (row) this.terminal.position.set(minX + 3, 1.25, doorZ + .17);
    else this.terminal.position.set(minX + .12, 1.25, doorZ + 1.45);
    this.terminal.rotation.y = row ? 0 : Math.PI / 2;
    this.group.add(this.terminal);
    box(frame, .68, .49, .13, 0, 0, 0, this.terminal);
    const screen = loungeArtwork(.56, .36, (ctx, aspect) => {
      ctx.fillStyle = '#122737'; ctx.fillRect(0, 0, 512, 512);
      ctx.fillStyle = '#8bf4dd'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 145px system-ui';
      drawFittedText(ctx, aspect, 'UTILITIES', 256, 190, 465);
      ctx.font = '700 90px system-ui';
      drawFittedText(ctx, aspect, 'TAP TO MANAGE', 256, 340, 465);
    });
    screen.position.z = .071;
    this.terminal.add(screen);
    box(trim, .57, .025, .025, 0, -.19, .078, this.terminal);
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
    if (row) {
      meter('POWER METER', minX + 4.35, doorZ + .17, 0, .85, '#ffc471');
      meter('BREAKER PANEL', minX + 6.15, doorZ + .17, 0, .92, '#ffad67');
    } else if (!sharesEmployeeWall) {
      meter('POWER METER', minX + .07, doorZ + 3.6, Math.PI / 2, .76, '#ffc471');
      meter('BREAKER PANEL', minX + .07, doorZ + 2.65, Math.PI / 2, .92, '#ffad67');
    } else {
      meter('POWER METER', minX + 1.15, front - .13, Math.PI, .76, '#ffc471', .59);
      meter('BREAKER PANEL', minX + 2.3, front - .13, Math.PI, .92, '#ffad67', .59);
    }
    if (tanks > 0) {
      const panel = new THREE.Group();
      const panelZ = doorZ + 1.55;
      if (row) box(frame, .12, 1.5, .18, minX + .04, .75, panelZ);
      panel.position.set(minX + (row ? .18 : .08), 1.22, panelZ);
      panel.rotation.y = Math.PI / 2;
      this.group.add(panel);
      this.waterPanelPosition.set(minX + .22, 0, panelZ);
      const cyan = new THREE.MeshBasicMaterial({ color: 0x55edff });
      box(frame, .82, .54, .14, 0, 0, 0, panel);
      box(sideWall, .65, .105, .025, 0, -.015, .081, panel);
      const gauge = new THREE.Mesh(new THREE.BoxGeometry(.61, .06, .018).translate(.305, 0, 0), cyan);
      gauge.position.set(-.305, -.015, .10);
      panel.add(gauge);
      this.waterGauge = gauge;
      const caption = loungeArtwork(.64, .16, (ctx, aspect) => {
        ctx.fillStyle = '#142735'; ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#abf7ff'; ctx.font = 'bold 220px system-ui'; ctx.textAlign = 'center';
        drawFittedText(ctx, aspect, 'WATER FILL', 256, 325, 465);
      });
      caption.position.set(0, .146, .078);
      panel.add(caption);
      const button = new THREE.Mesh(new THREE.CylinderGeometry(.069, .074, .044, 16),
        new THREE.MeshBasicMaterial({ color: 0x80ee93 }));
      button.rotation.x = Math.PI / 2;
      button.position.set(-.15, -.10, .097);
      panel.add(button);

      const steel = new THREE.MeshStandardMaterial({ color: 0x5395a2, metalness: .45, roughness: .35 });
      const first = tankSlot(0);
      const railZ = power.minZ + first.x + .48;
      const railX = minX + .15;
      const pipe = (points: THREE.Vector3[]) => {
        const route = new THREE.CurvePath<THREE.Vector3>();
        for (let i = 1; i < points.length; i++) {
          const segment = new THREE.LineCurve3(points[i - 1], points[i]);
          route.add(segment);
          this.group.add(new THREE.Mesh(new THREE.TubeGeometry(segment, 1, .044, 8, false), steel));
        }
        for (let i = 0; i < Math.ceil(route.getLength() / .7); i++) {
          const light = new THREE.Mesh(new THREE.SphereGeometry(.051, 8, 6), cyan);
          light.visible = false;
          this.group.add(light);
          this.waterFlow.push({ light, route, offset: i / Math.ceil(route.getLength() / .7) });
        }
      };
      const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      let previousX = railX;
      pipe([v(railX, .97, panelZ), v(railX, .12, panelZ), v(railX, .12, railZ)]);
      for (let i = tanks - 1; i >= 0; i--) {
        const slot = tankSlot(i);
        const tankX = power.maxX - slot.z;
        pipe([v(previousX, .12, railZ), v(tankX, .12, railZ)]);
        pipe([v(tankX, .12, railZ), v(tankX, .38, railZ), v(tankX, .38, power.minZ + slot.x + .31)]);
        previousX = tankX;
      }
      this.animateWater();
    }
    if (NETWORK_ENABLED) meter('NETWORK STATUS', minX + 1.05, minZ + .23, 0, .85, '#62dcff');
    if (NETWORK_ENABLED) meter('SERVER LOAD', server.minX + 1.25, minZ + .23, 0, .96, '#7aebc1');
    if (!row) {
      box(frame, .16, .26, gap + .16, minX, 2.42, doorZ);
      box(trim, .17, .028, gap, minX, 2.28, doorZ);
    }
    const sign = loungeArtwork(gap - .08, .23, (ctx, aspect) => {
      ctx.fillStyle = '#fff2ff';
      ctx.font = '900 265px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, 'UTILITY ROOM', 256, 256, 470);
    });
    if (row) sign.position.set(doorX, 2.06, doorZ + .11);
    else sign.position.set(minX - .09, 2.42, doorZ);
    sign.rotation.y = row ? 0 : -Math.PI / 2;
    this.group.add(sign);
    this.slide = 0;
    this.leaves = [-1, 1].map(side => {
      const leaf = new THREE.Group();
      this.group.add(leaf);
      if (row) {
        leaf.position.set(doorX + side * gap / 4, 0, doorZ - .13);
        box(glass, gap / 2 - .03, 1.87, .04, 0, .96, 0, leaf);
        box(timber, .06, .3, .07, -side * .33, .96, .06, leaf);
        return leaf;
      }
      leaf.position.set(minX - .05, 0, doorZ + side * gap / 4);
      leaf.rotation.y = -Math.PI / 2;
      box(glass, gap / 2 - .035, 2.17, .04, 0, 1.16, 0, leaf);
      box(frame, gap / 2, .055, .06, 0, .075, 0, leaf);
      box(timber, .065, .27, .075, -side * .42, 1.05, 0, leaf);
      return leaf;
    });
  }

  updateDoor(seconds: number, player: THREE.Vector3): void {
    if (!this.entrance) return;
    const open = Math.abs(player.x - this.doorX) < 1.6 && Math.abs(player.z - this.doorZ) < 1.45;
    this.slide += (Number(open) - this.slide) * Math.min(1, seconds * 8);
    this.leaves.forEach((leaf, index) => {
      const offset = (index ? 1 : -1) * (this.doorWidth * (.25 + .5 * this.slide));
      if (NETWORK_ENABLED) leaf.position.z = this.doorZ + offset;
      else leaf.position.x = this.doorX + offset;
    });
  }
}
