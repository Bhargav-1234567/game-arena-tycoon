import * as THREE from 'three';
import { loungeRooms, ZONED_ROOM_FOOTPRINTS, EMPLOYEE_ENTRY_WALL_Z, LOBBY_PARTITIONS, LOBBY_PORTALS, SERVICE_ROOM_ENTRY_WALL_HEIGHT, WAITING_FIXTURES } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { CustomerSystem } from './CustomerSystem.ts';

export class ZonedLobby {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  private readonly doors: THREE.Group[][] = [];
  private readonly portals: ReadonlyArray<{ x: number; z: number; width: number; axis: 'x' | 'z'; label: string }>;

  constructor(sharesEmployeeWall = false, chillPartition = false, bounds = ZONED_ROOM_FOOTPRINTS[0], separateVR = true) {
    this.group.name = 'Reception and waiting lounge';
    const frame = new THREE.MeshStandardMaterial({ color: 0x272432, roughness: .62 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x96a9cf, transparent: true, opacity: .12, depthWrite: false });
    const neon = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
    const timber = new THREE.MeshStandardMaterial({ color: 0xb47542, roughness: .7 });
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const waitingRear = new THREE.MeshStandardMaterial({ color: sharesEmployeeWall ? 0x3b3e50 : 0x424650 });
    const ceramic = new THREE.MeshStandardMaterial({ color: 0xd4c8b7, roughness: .5 });
    const shade = new THREE.MeshBasicMaterial({ color: 0xffe2ad });
    const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent = this.group) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
    };
    const rooms = chillPartition ? loungeRooms(bounds, separateVR) : { panels: [], portals: [] };
    this.portals = [...LOBBY_PORTALS, ...rooms.portals];
    const partitions = [...LOBBY_PARTITIONS, ...rooms.panels];
    for (const [index, panel] of partitions.entries()) {
      const alongX = panel.axis === 'z';
      const length = panel.end - panel.start;
      const center = (panel.start + panel.end) / 2;
      const joinsEmployeeEntry = sharesEmployeeWall && alongX && panel.fixed === 2.9;
      const x = alongX ? center : panel.fixed;
      const z = alongX ? joinsEmployeeEntry ? EMPLOYEE_ENTRY_WALL_Z : panel.fixed : center;
      const horizontal = (material: THREE.Material, h: number, thickness: number, y: number) =>
        box(material, alongX ? length : thickness, h, alongX ? thickness : length, x, y, z);
      if (panel.axis === 'z' && panel.fixed === 2.9) {
        horizontal(waitingRear, SERVICE_ROOM_ENTRY_WALL_HEIGHT, joinsEmployeeEntry ? .16 : .12, SERVICE_ROOM_ENTRY_WALL_HEIGHT / 2);
        horizontal(cladding, SERVICE_ROOM_ENTRY_WALL_HEIGHT * .29, joinsEmployeeEntry ? .18 : .145, SERVICE_ROOM_ENTRY_WALL_HEIGHT * .49);
        horizontal(neon, .024, joinsEmployeeEntry ? .18 : .145, SERVICE_ROOM_ENTRY_WALL_HEIGHT - .1);
      } else if (!(sharesEmployeeWall && panel.axis === 'x' && panel.fixed === 8)) {
        horizontal(cladding, .47, .12, .235);
        horizontal(timber, .045, .145, .478);
        const top = index >= LOBBY_PARTITIONS.length || (panel.axis === 'x' && panel.fixed >= 2.55) ? SERVICE_ROOM_ENTRY_WALL_HEIGHT : 1.365;
        horizontal(glass, top - .495, .035, (top + .495) / 2);
        if (index >= LOBBY_PARTITIONS.length) horizontal(timber, .04, .07, top);
        horizontal(neon, .019, .128, .12);
      }
      this.obstacles.push({ id: `lobby-wall-${index}`, type: 'wall',
        minX: alongX ? panel.start : x - .06, maxX: alongX ? panel.end : x + .06,
        minZ: alongX ? z - .06 : panel.start, maxZ: alongX ? z + .06 : panel.end });
    }
    for (const { x, z, width, axis, label } of this.portals) {
      const alongX = axis === 'z';
      box(frame, alongX ? width : .15, .26, alongX ? .15 : width, x, 2.42, z);
      for (const side of [-1, 1]) {
        const offset = side * (width / 2 + .05);
        box(timber, .11, 2.48, .11, x + (alongX ? offset : 0), 1.24, z + (alongX ? 0 : offset));
      }
      box(neon, alongX ? width : .17, .028, alongX ? .17 : width, x, 2.28, z);
      const sign = loungeArtwork(width - .08, .24, (ctx, aspect) => {
        ctx.fillStyle = '#fff2ff';
        ctx.font = '900 265px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, aspect, label, 256, 256, 470);
      });
      sign.position.set(x + (alongX ? 0 : .081), 2.42, z + (alongX ? .081 : 0));
      sign.rotation.y = alongX ? 0 : Math.PI / 2;
      this.group.add(sign);
      const leaves = [-1, 1].map((side) => {
        const leaf = new THREE.Group();
        leaf.rotation.y = alongX ? 0 : Math.PI / 2;
        const offset = side * width / 4;
        leaf.position.set(x + (alongX ? offset : .085), 0, z + (alongX ? .085 : offset));
        box(glass, width / 2 - .045, 2.17, .035, 0, 1.16, 0, leaf);
        box(frame, width / 2, .055, .06, 0, .075, 0, leaf);
        box(ceramic, .065, .27, .075, (alongX ? -side : side) * (width / 4 - .09), 1.05, 0, leaf);
        this.group.add(leaf);
        return leaf;
      });
      this.doors.push(leaves);
    }
    const rug = loungeArtwork(4.92, 4.62, (ctx) => {
      ctx.fillStyle = '#443949';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#bd9d88';
      ctx.lineWidth = 4;
      ctx.strokeRect(14, 14, 484, 484);
      for (let x = -480; x <= 512; x += 52) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 512, 512);
        ctx.moveTo(x + 512, 0);
        ctx.lineTo(x, 512);
        ctx.stroke();
      }
    });
    rug.position.set(5.25, .019, 5.25);
    rug.rotation.x = -Math.PI / 2;
    this.group.add(rug);

    const { table, lamp, planters } = WAITING_FIXTURES;
    const tx = (table.minX + table.maxX) / 2, tz = (table.minZ + table.maxZ) / 2;
    box(timber, table.maxX - table.minX, .085, table.maxZ - table.minZ, tx, .45, tz);
    for (const dx of [-.49, .49]) for (const dz of [-.24, .24]) {
      box(frame, .07, .41, .07, tx + dx, .205, tz + dz);
    }
    box(frame, .24, .035, .21, tx - .29, .51, tz + .09);
    box(neon, .18, .009, .105, tx - .29, .532, tz + .09);
    const lx = (lamp.minX + lamp.maxX) / 2, lz = (lamp.minZ + lamp.maxZ) / 2;
    box(timber, .37, .25, .37, lx, .125, lz);
    box(frame, .06, .8, .06, lx, .59, lz);
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(.14, .19, .33, 16), shade);
    lampShade.position.set(lx, 1.13, lz);
    const glow = new THREE.PointLight(0xffc584, 3.4, 3.4);
    glow.position.set(lx, 1.2, lz);
    this.group.add(lampShade, glow);
    for (const planter of planters) {
      const x = (planter.minX + planter.maxX) / 2, z = (planter.minZ + planter.maxZ) / 2;
      box(ceramic, .45, .43, .45, x, .215, z);
      box(frame, .37, .025, .37, x, .44, z);
      for (let i = 0; i < 7; i++) {
        const angle = i * Math.PI * 2 / 7;
        const green = new THREE.MeshStandardMaterial({ color: i % 2 ? 0x739938 : 0x37694a });
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), green);
        leaf.scale.set(.105, .31, .048);
        const direction = new THREE.Vector3(Math.cos(angle), 1.2 + (i % 3) * .45, Math.sin(angle)).normalize();
        leaf.position.set(x, .47, z).addScaledVector(direction, .27);
        leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
        this.group.add(leaf);
      }
    }
    for (const [index, bounds] of [table, lamp, ...planters].entries()) {
      this.obstacles.push({ ...bounds, id: `lobby-fixture-${index}`, type: 'decor' });
    }
  }

  updateDoors(dt: number, customers: CustomerSystem): void {
    for (const [index, { x, z, axis, width }] of this.portals.entries()) {
      const open = customers.isDoorwayBusy(x, z);
      const coordinate = axis === 'z' ? 'x' : 'z';
      const center = axis === 'z' ? x : z;
      this.doors[index].forEach((leaf, side) => {
        const target = center + (side === 0 ? -1 : 1) * width * (open ? .75 : .25);
        leaf.position[coordinate] = THREE.MathUtils.lerp(leaf.position[coordinate], target, Math.min(1, dt * 12));
      });
    }
  }

  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      materials.add(object.material);
    });
    for (const material of materials) {
      if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
    this.group.removeFromParent();
  }
}
