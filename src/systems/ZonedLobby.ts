import { glassPanel, wallGlass } from '../services/WallGlass.ts';
import { batchFixtures } from '../services/StaticBatch.ts';
import { ARCADE_FRONT, CARPETS, loungeWalkways, patternedFloor } from './LoungeWalkways.ts';
import * as THREE from 'three';
import { VR_REGION, loungeRooms, ZONED_ROOM_FOOTPRINTS, RECEPTION_WALL_Z, LOBBY_PARTITIONS, LOBBY_PORTALS, SERVICE_ROOM_ENTRY_WALL_HEIGHT, WAITING_FIXTURES, WAITING_ROOM_BOUNDS } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { CustomerSystem } from './CustomerSystem.ts';

export class ZonedLobby {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  private readonly recreate: () => ZonedLobby;
  private readonly doors: THREE.Group[][] = [];
  readonly portals: ReadonlyArray<{ x: number; z: number; width: number; axis: 'x' | 'z'; label: string }>;

  constructor(sharesEmployeeWall = false, chillPartition = false, bounds = ZONED_ROOM_FOOTPRINTS[0], separateVR = true, employeeX?: number) {
    this.recreate = () => new ZonedLobby(sharesEmployeeWall, chillPartition, bounds, separateVR, employeeX);
    this.group.name = 'Reception and waiting lounge';
    const glazing = wallGlass();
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
      const isWaitingRear = alongX && panel.fixed === RECEPTION_WALL_Z && panel.start === 2.55;
      const joinsEmployeeEntry = sharesEmployeeWall && isWaitingRear;
      const x = alongX ? center : panel.fixed;
      const z = alongX ? panel.fixed : center;
      const horizontal = (material: THREE.Material, h: number, thickness: number, y: number, inset = 0) =>
        box(material, alongX ? length - inset : thickness, h, alongX ? thickness : length - inset, x, y, z);
      if (isWaitingRear) {
        horizontal(waitingRear, SERVICE_ROOM_ENTRY_WALL_HEIGHT, joinsEmployeeEntry ? .16 : .12, SERVICE_ROOM_ENTRY_WALL_HEIGHT / 2);
        horizontal(cladding, SERVICE_ROOM_ENTRY_WALL_HEIGHT * .29, joinsEmployeeEntry ? .18 : .145, SERVICE_ROOM_ENTRY_WALL_HEIGHT * .49, .03);
        horizontal(neon, .024, joinsEmployeeEntry ? .18 : .145, SERVICE_ROOM_ENTRY_WALL_HEIGHT - .1, .03);
      } else if (!(sharesEmployeeWall && index < LOBBY_PARTITIONS.length && panel.axis === 'x' && panel.fixed === 8)) {
        horizontal(cladding, .47, .12, .235);
        horizontal(timber, .045, .145, .478);
        const top = index >= LOBBY_PARTITIONS.length || (panel.axis === 'x' && panel.fixed >= 2.55) ? SERVICE_ROOM_ENTRY_WALL_HEIGHT : 1.365;
        this.group.add(glassPanel(glazing, alongX ? length : .035, top - .495,
          alongX ? .035 : length, x, (top + .495) / 2, z));
        if (index >= LOBBY_PARTITIONS.length) horizontal(timber, .04, .07, top);
        horizontal(neon, .019, .128, .12);
      }
      this.obstacles.push({ id: `lobby-wall-${index}`, type: 'wall',
        opaqueHeight: isWaitingRear ? SERVICE_ROOM_ENTRY_WALL_HEIGHT : .5,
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
    const hasVR = rooms.portals.some(portal => portal.label === 'VR WING');
    if (chillPartition) this.group.add(chillCarpet(bounds.minX, hasVR ? VR_REGION.maxZ : bounds.minZ));
    if (hasVR) this.group.add(vrCarpet(bounds.minX));
    if (chillPartition) this.group.add(loungeWalkways(bounds, rooms.portals, employeeX));
    const waiting = WAITING_ROOM_BOUNDS;
    const rug = loungeArtwork(waiting.maxX - waiting.minX - .28, waiting.maxZ - waiting.minZ - .28, (ctx) => {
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
    rug.name = 'Waiting lounge carpet';
    rug.position.set((waiting.minX + waiting.maxX) / 2, .019, (waiting.minZ + waiting.maxZ) / 2);
    rug.rotation.x = -Math.PI / 2;
    this.group.add(floorLayer(rug));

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
    batchFixtures(this.group);
    const rearDoors = rooms.portals.filter(p => p.label === 'ROOM 1' || p.label === 'ROOM 2');
    if (rearDoors.length) {
      const width = (rearDoors[0].x - bounds.minX) * 1.6;
      const lettering = loungeArtwork(width, width / 5, (ctx, aspect) => {
        ctx.font = '900 390px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#241e49';
        drawFittedText(ctx, aspect, 'COMING SOON', 256, 268, 490);
        ctx.fillStyle = '#fff4d9';
        drawFittedText(ctx, aspect, 'COMING SOON', 256, 256, 490);
      });
      lettering.name = 'COMING SOON';
      lettering.rotation.x = -Math.PI / 2;
      for (const door of rearDoors) {
        const label = lettering.clone();
        label.position.set(door.x, .027, (bounds.minZ + door.z - 1.4) / 2);
        this.group.add(label);
      }
    }
    for (const [index, bounds] of [table, lamp, ...planters].entries()) {
      this.obstacles.push({ ...bounds, id: `lobby-fixture-${index}`, type: 'decor' });
    }
  }

  updateDoors(dt: number, customers: CustomerSystem, tournamentTraffic?: (x: number, z: number) => boolean): void {
    for (const [index, { x, z, axis, width }] of this.portals.entries()) {
      const open = tournamentTraffic?.(x, z) || customers.isDoorwayBusy(x, z);
      const coordinate = axis === 'z' ? 'x' : 'z';
      const center = axis === 'z' ? x : z;
      this.doors[index].forEach((leaf, side) => {
        const target = center + (side === 0 ? -1 : 1) * width * (open ? .75 : .25);
        leaf.position[coordinate] = THREE.MathUtils.lerp(leaf.position[coordinate], target, Math.min(1, dt * 12));
      });
    }
  }

  // Navigation keeps the original obstacles and portal IDs while the hall is active.
  unloadInterior(): void {
    this.dispose();
    this.group.clear();
    this.doors.length = 0;
  }

  restoreInterior(scene: THREE.Scene): void {
    if (this.group.children.length) return;
    const fresh = this.recreate();
    this.group.add(...fresh.group.children);
    this.doors.push(...fresh.doors);
    scene.add(this.group);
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

// One continuous woven floor follows the L around reception, stopping at the future VR wall.
function chillCarpet(left: number, rear: number) {
  const right = -1.1, front = 8;
  const width = right - left, depth = front - rear;
  const carpet = loungeArtwork(width, depth, ctx => {
    ctx.scale(512 / width, 512 / depth);
    const outline = (inset: number) => {
      const elbow = -4.05 - left - inset;
      const turn = RECEPTION_WALL_Z - rear - inset;
      ctx.beginPath();
      ctx.moveTo(inset, inset);
      ctx.lineTo(width - inset, inset);
      ctx.lineTo(width - inset, turn);
      ctx.lineTo(elbow, turn);
      ctx.lineTo(elbow, depth - inset);
      ctx.lineTo(inset, depth - inset);
      ctx.closePath();
    };
    outline(.12);
    ctx.fillStyle = '#543849';
    ctx.fill();
    ctx.clip();
    // Alternating woven bands and small brass stars in world units.
    for (let row = 0; row < depth / 1.4; row++) {
      const y = row * 1.4;
      ctx.fillStyle = row % 2 ? '#593b49' : '#513547';
      ctx.fillRect(0, y, width, 1.4);
      for (let x = row % 2 ? .7 : 1.4; x < width; x += 1.4) {
        ctx.fillStyle = '#936055';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const radius = i % 2 ? .042 : .145;
          ctx.lineTo(x + Math.cos(i * Math.PI / 4) * radius, y + .7 + Math.sin(i * Math.PI / 4) * radius);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#dab484';
        ctx.fillRect(x - .027, y + .673, .054, .054);
      }
    }
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#392b40';
    ctx.lineWidth = .21;
    outline(.23);
    ctx.stroke();
    ctx.strokeStyle = '#d7a56d';
    ctx.lineWidth = .035;
    outline(.17);
    ctx.stroke();
    ctx.strokeStyle = '#bf7862';
    ctx.lineWidth = .05;
    outline(.29);
    ctx.stroke();
  });
  carpet.name = 'Chill area carpet';
  carpet.position.set((left + right) / 2, .019, (rear + front) / 2);
  carpet.rotation.x = -Math.PI / 2;
  return floorLayer(carpet);
}

// Transparent artwork otherwise sorts by its center and paints over distant purchase pads.
function floorLayer(mesh: THREE.Mesh) {
  mesh.renderOrder = -1;
  return mesh;
}

function vrCarpet(left: number) {
  const carpet = patternedFloor([{
    minX: left, maxX: VR_REGION.maxX, minZ: ARCADE_FRONT, maxZ: VR_REGION.maxZ,
    height: .019, color: CARPETS.vr,
  }]);
  carpet.name = 'VR carpet';
  return floorLayer(carpet);
}
