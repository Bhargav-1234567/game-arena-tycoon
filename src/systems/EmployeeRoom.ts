import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';
import { EMPLOYEE_ENTRY_WALL_Z, EMPLOYEE_ROOM_WIDTH, SERVICE_ROOM_ENTRY_WALL_HEIGHT, SERVICE_ROOM_LOW_WALL_HEIGHT } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import type { SolidObstacle } from './CollisionSystem.ts';

export class EmployeeRoom {
  readonly group = new THREE.Group();
  readonly obstacles: SolidObstacle[] = [];
  readonly x: number;
  private readonly doorLight = new THREE.MeshBasicMaterial({ color: 0x58f4d2 });
  private readonly doorPanels: THREE.Mesh[] = [];
  private lockSign?: THREE.Mesh;

  unloadVisual(): void {
    this.group.clear();
    this.doorPanels.length = 0;
    this.lockSign = undefined;
    this.doorLight.dispose();
  }

  constructor(x: number) {
    this.x = x;
    this.group.name = 'Employee Room';
    this.group.position.x = x;
    const wall = new THREE.MeshStandardMaterial({ color: 0x3b3e50 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xa96f46 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x3b5d68, metalness: .25 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x4e86ad });
    const green = new THREE.MeshStandardMaterial({ color: 0x4f8549 });
    const warm = new THREE.MeshBasicMaterial({ color: 0xffdfab });
    const box = (material: THREE.Material, x: number, z: number, width: number, depth: number,
      height: number, y = height / 2, collider?: SolidObstacle['type']) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      if (collider) this.obstacles.push({
        id: `employee-room-${this.obstacles.length}`, type: collider,
        minX: this.x + x - width / 2, maxX: this.x + x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2,
      });
    };
    const cylinder = (material: THREE.Material, x: number, z: number, y: number, top: number, base: number, height: number) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, base, height, 10), material);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
    };
    const width = EMPLOYEE_ROOM_WIDTH;
    const center = width / 2;
    const doorwayWidth = 1.68;
    const entryWallWidth = (width - doorwayWidth) / 2;
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const neon = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
    const partition = (x: number, z: number, length: number, alongX: boolean, height: number) => {
      box(wall, x, z, alongX ? length : .16, alongX ? .16 : length, height, height / 2, 'wall');
      box(cladding, x, z, alongX ? length - .024 : .18, alongX ? .18 : length - .024, height * .29, height * .49);
      box(neon, x, z, alongX ? length - .024 : .18, alongX ? .18 : length - .024, .024, height - .10);
    };
    const depth = 8 - EMPLOYEE_ENTRY_WALL_Z;
    // Keep floor clicks available without drawing over the lounge floor.
    const floorTarget = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({ visible: false }));
    floorTarget.rotation.x = -Math.PI / 2;
    floorTarget.position.set(width / 2, .008, 8 - depth / 2);
    this.group.add(floorTarget);
    const sideStart = EMPLOYEE_ENTRY_WALL_Z + .08;
    partition(.08, (sideStart + 8) / 2, 8 - sideStart, false, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
    partition(width - .08, 8 - depth / 2, depth, false, SERVICE_ROOM_LOW_WALL_HEIGHT);
    partition(width / 2, 7.92, width, true, .92);
    for (const side of [entryWallWidth / 2, width - entryWallWidth / 2]) {
      partition(side, EMPLOYEE_ENTRY_WALL_Z, entryWallWidth, true, SERVICE_ROOM_ENTRY_WALL_HEIGHT);
    }
    for (const post of [entryWallWidth, width - entryWallWidth]) box(steel, post, EMPLOYEE_ENTRY_WALL_Z, .07, .14, 2.18);
    box(steel, center, EMPLOYEE_ENTRY_WALL_Z, 1.72, .19, .24, 2.06);
    box(this.doorLight, center, EMPLOYEE_ENTRY_WALL_Z, 1.5, .22, .03, 1.92);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(.82, 1.82, .05), cladding);
      panel.position.set(center + side * .42, .94, EMPLOYEE_ENTRY_WALL_Z + .11);
      this.group.add(panel);
      panel.name = 'Employee door panel';
      this.doorPanels.push(panel);
    }
    const sign = (label: string, y: number, depth: number) => {
      const art = loungeArtwork(1.68, .23, (ctx, aspect) => {
        ctx.fillStyle = '#172439';
        ctx.fillRect(0, 0, 512, 512);
        ctx.fillStyle = '#eaf9ff';
        ctx.font = '900 250px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        drawFittedText(ctx, aspect, label, 256, 256, 460);
      });
      art.position.set(center, y, depth);
      this.group.add(art);
      return art;
    };
    sign('EMPLOYEE ROOM', 2.06, EMPLOYEE_ENTRY_WALL_Z + .11);
    this.lockSign = sign('LOCKED', 1.65, EMPLOYEE_ENTRY_WALL_Z + .09);

    const cream = new THREE.MeshStandardMaterial({ color: 0xe9dbbf });
    const upholstery = new THREE.MeshStandardMaterial({ color: 0x477a73, roughness: .94 });
    const screen = new THREE.MeshBasicMaterial({ color: 0x386f87 });
    const label = new THREE.MeshBasicMaterial({ color: 0xaad5df });
    const bottle = new THREE.MeshStandardMaterial({ color: 0x64b8db, roughness: .28 });

    // Locker doors with recessed handles, vents and raised feet.
    for (const center of [.48, .91, 1.34]) {
      box(steel, center, 7.48, .39, .55, 1.48, .83, 'decor');
      box(blue, center, 7.198, .35, .025, 1.42, .83);
      box(wall, center + .095, 7.177, .045, .012, .15, .85);
      box(cream, center - .025, 7.178, .11, .018, .052, 1.25);
      for (const y of [.34, .39, 1.35, 1.4]) box(wall, center, 7.177, .19, .015, .016, y);
      for (const dx of [-.13, .13]) box(wall, center + dx, 7.28, .045, .05, .10);
    }

    // Technician bench with an open knee space, drawers and a tool board.
    box(wood, 3.54, 7.43, 1.62, .66, .08, .82, 'decor');
    for (const x of [2.8, 4.28]) for (const z of [7.17, 7.67]) box(steel, x, z, .055, .055, .79);
    box(steel, 4.05, 7.43, .39, .51, .52, .51);
    for (const y of [.43, .59, .75]) {
      box(blue, 4.05, 7.16, .34, .027, .127, y);
      box(cream, 4.05, 7.129, .14, .038, .023, y);
    }
    box(steel, 3.54, 7.73, 1.58, .09, .57, 1.13);
    for (const x of [2.94, 3.15, 3.36, 3.57, 3.78, 3.99]) {
      for (const y of [1.0, 1.12, 1.24, 1.36]) box(wall, x, 7.679, .023, .018, .021, y);
    }
    for (const [x, height] of [[3.02, .2], [3.25, .15], [3.47, .23]]) {
      box(cream, x, 7.645, .028, .045, height, 1.23);
      box(wall, x, 7.636, .051, .047, .055, 1.19);
    }
    box(warm, 3.54, 7.62, 1.39, .1, .035, 1.44);
    box(wall, 3.26, 7.39, .54, .31, .023, .87);
    box(blue, 2.98, 7.32, .17, .16, .075, .91);

    // Reception workstation with a monitor stand, keyboard and paperwork.
    box(wood, .49, 4.17, .57, 1.14, .068, .77, 'decor');
    for (const x of [.25, .73]) for (const z of [3.67, 4.67]) box(steel, x, z, .046, .046, .75);
    box(wall, .39, 4.05, .16, .25, .027, .82);
    box(steel, .36, 4.05, .037, .047, .21, .92);
    box(wall, .39, 4.05, .083, .47, .30, 1.06);
    box(screen, .437, 4.05, .015, .423, .25, 1.06);
    box(wall, .61, 4.04, .17, .31, .025, .815);
    for (const x of [.57, .61, .65]) box(label, x, 4.04, .012, .25, .009, .831);
    box(cream, .58, 4.48, .23, .2, .024, .817);

    // Break seating and a slim side shelf, leaving the center aisle open.
    box(upholstery, .49, 5.72, .62, 1.19, .21, .35, 'decor');
    box(upholstery, .22, 5.72, .16, 1.19, .37, .61);
    for (const z of [5.46, 5.98]) box(upholstery, .52, z, .52, .49, .12, .50);
    for (const z of [5.13, 6.31]) box(wood, .49, z, .6, .074, .093, .56);
    for (const x of [.24, .72]) for (const z of [5.2, 6.24]) box(wall, x, z, .056, .056, .25);
    cylinder(wood, .49, 6.59, .55, .21, .21, .05);
    cylinder(steel, .49, 6.59, .27, .03, .05, .54);
    cylinder(wall, .49, 6.59, .035, .14, .16, .07);
    cylinder(cream, .49, 6.59, .62, .068, .046, .10);

    // Water vending face points into the room, with a stocked display bay.
    box(steel, 4.53, 4.06, .56, .76, 1.38, .73, 'decor');
    box(wall, 4.239, 4.06, .035, .64, 1.18, .75);
    box(screen, 4.215, 4.01, .02, .46, .58, 1.01);
    for (const z of [3.87, 4.02, 4.17]) {
      cylinder(bottle, 4.182, z, .98, .026, .035, .15);
      cylinder(cream, 4.182, z, 1.064, .02, .02, .022);
    }
    box(warm, 4.189, 4.01, .024, .46, .028, 1.31);
    box(label, 4.183, 4.35, .024, .067, .113, .97);
    box(blue, 4.184, 4.06, .063, .37, .14, .39);

    // Refill cart and mop bucket sit together along the service wall.
    for (const y of [.18, .57]) box(steel, 4.56, 5.21, .49, .75, .055, y, y === .18 ? 'decor' : undefined);
    for (const x of [4.35, 4.77]) for (const z of [4.88, 5.54]) {
      box(steel, x, z, .035, .035, .61, .38);
      cylinder(wall, x, z, .056, .038, .038, .078);
    }
    for (const z of [5.03, 5.39]) {
      box(wood, 4.55, z, .37, .27, .21, .70);
      box(cream, 4.35, z, .025, .11, .058, .72);
    }
    cylinder(blue, 4.56, 6.27, .19, .22, .16, .32);
    cylinder(wall, 4.56, 6.27, .352, .19, .19, .012);
    cylinder(steel, 4.56, 6.27, .83, .021, .023, 1.02);
    cylinder(warm, 4.56, 6.27, 1.32, .027, .027, .13);
    box(steel, 4.56, 6.27, .43, .43, .07, .058, 'decor');
    cylinder(cream, .49, 6.86, .16, .13, .1, .32);
    for (const [offset, tilt] of [[-.11, .32], [0, 0], [.11, -.32]]) {
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(.14, 7, 6), green);
      leaves.scale.set(.62, 1.7, .6);
      leaves.position.set(.49 + offset, .41, 6.86);
      leaves.rotation.z = tilt;
      this.group.add(leaves);
    }
    const light = new THREE.PointLight(0xffd4a5, 10, 5);
    light.position.set(center, 2.3, 5.8);
    this.group.add(light);
    batchFixtures(this.group);
  }

  idlePosition(index: number): THREE.Vector3 {
    return new THREE.Vector3(this.x + 1.2 + (index % 4) * ((EMPLOYEE_ROOM_WIDTH - 2.4) / 3), 0, 4.2 + Math.floor(index / 4) * 1.05);
  }

  setLocked(locked: boolean, hasExistingCrew = false): void {
    if (this.lockSign) this.lockSign.visible = locked;
    this.doorLight.color.setHex(locked ? 0xffab62 : 0x58f4d2);
    for (const panel of this.doorPanels) panel.visible = locked && !hasExistingCrew;
  }
}
