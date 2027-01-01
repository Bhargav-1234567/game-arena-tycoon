import * as THREE from 'three';
import { CHILL_PORTAL, PREMIUM_WING, premiumWingLayout, type WorldBounds, LOBBY_PARTITIONS, NAVIGATION,
  RECEPTION_WALL_Z, serviceWing, VR_REGION, WAITING_ROOM_BOUNDS } from '../data/world-layout.ts';
import type { ZonedLobby } from './ZonedLobby.ts';
import type { PlacementSystem } from './PlacementSystem.ts';

type Door = ZonedLobby['portals'][number];
type Placement = Pick<PlacementSystem, 'stations' | 'facilities' | 'receptionDesks' | 'decorObjects'>;

// Each bit is a doorway on the path from the main gaming floor.
// Shared doors cancel when looking between two rooms on the same path.
const GAME = 1, WAITING = 2, CHILL = 4, VR = 8, CONSOLE = 16, STREAM = 32,
  STAFF = 128, OFFICE = 256, POWER = 512, STREET = 1024, REAR_LEFT = 2048, REAR_RIGHT = 4096;
const gates: Record<string, number> = {
  'GAME ZONE': GAME, 'WAITING LOUNGE': WAITING, 'CHILL AREA': CHILL, 'VR WING': VR,
  CONSOLE, STREAMING: STREAM, 'ROOM 1': REAR_LEFT, 'ROOM 2': REAR_RIGHT
};

export class FirstPersonRooms {
  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly opening = new THREE.Box3();
  private readonly hidden: THREE.Object3D[] = [];
  readonly hiddenFacilities = new Set<THREE.Group>();
  private readonly eye = new THREE.Vector3();
  private readonly doors: { bit: number; door: Door }[] = [];
  private source?: ZonedLobby['portals'];
  private employeeX = 0;
  private wingLeft = 0;
  private wingRight = 0;
  private wing = serviceWing();
  private installed = 0;
  private blocked = 0;
  private origin = 0;

  private path(x: number, z: number): number {
    if (z >= NAVIGATION.doorZ) return GAME | STREET;
    if (z >= RECEPTION_WALL_Z) {
      if (x >= this.wing.power.minX) return POWER;
      if (x >= this.wing.office.minX) return OFFICE;
      if (x >= this.employeeX) return STAFF;
      if (x >= WAITING_ROOM_BOUNDS.minX) return GAME | WAITING;
      if (x >= LOBBY_PARTITIONS[0].fixed) return GAME;
      return CHILL;
    }
    if (z <= PREMIUM_WING.front) {
      const rear = z <= PREMIUM_WING.rearFront;
      if (!rear && z < PREMIUM_WING.back) return 0;
      if (x < this.wingLeft) return this.installed & (rear ? REAR_LEFT : CONSOLE);
      if (x > this.wingRight) return this.installed & (rear ? REAR_RIGHT : STREAM);
      return 0;
    }
    if ((this.installed & VR) && z <= VR_REGION.maxZ && x <= VR_REGION.maxX) {
      return z >= VR_REGION.minZ ? VR : 0;
    }
    return x < CHILL_PORTAL.x && (this.installed & CHILL) ? CHILL : 0;
  }


  update(camera: THREE.Camera, portals: ZonedLobby['portals'], employeeX: number, bounds: WorldBounds): void {
    if (portals !== this.source || employeeX !== this.employeeX) {
      this.source = portals;
      this.employeeX = employeeX;
      this.wing = serviceWing(employeeX);
      const { left, right } = premiumWingLayout(bounds);
      this.wingLeft = left;
      this.wingRight = right;
      this.doors.length = this.installed = 0;
      for (const door of portals) {
        const bit = gates[door.label];
        if (!bit) continue;
        this.installed |= bit;
        this.doors.push({ bit, door });
      }
      this.wing.doors.forEach((x, i) => this.doors.push({ bit: [STAFF, OFFICE, POWER][i],
        door: { x, z: RECEPTION_WALL_Z, width: 2, axis: 'z', label: 'Service' } }));
      this.doors.push({ bit: STREET, door: { x: NAVIGATION.doorX, z: NAVIGATION.doorZ,
        width: 2.16, axis: 'z', label: 'Entrance' } });
    }
    camera.updateMatrixWorld();
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.origin = this.path(this.eye.x, this.eye.z);
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.blocked = 0;
    for (const { bit, door } of this.doors) {
      const dx = door.axis === 'z' ? door.width / 2 + .15 : .25;
      const dz = door.axis === 'x' ? door.width / 2 + .15 : .25;
      this.opening.min.set(door.x - dx, 0, door.z - dz);
      this.opening.max.set(door.x + dx, 2.55, door.z + dz);
      if (!this.opening.containsPoint(this.eye) && !this.view.intersectsBox(this.opening)) this.blocked |= bit;
    }
  }

  // Test the model's horizontal extent against the two rays through each door jamb.
  // Padding keeps shoulders, chairs and equipment visible at grazing angles.
  visible(x: number, z: number, radius: number): boolean {
    const route = this.origin ^ this.path(x, z);
    if (!route) return true;
    for (const { bit, door } of this.doors) {
      if (!(route & bit)) continue;
      const alongX = door.axis === 'z';
      const u = alongX ? this.eye.x - door.x : this.eye.z - door.z;
      const v = alongX ? this.eye.z - door.z : this.eye.x - door.x;
      const a = alongX ? x - door.x : z - door.z;
      const b = alongX ? z - door.z : x - door.x;
      const half = door.width / 2 + .15;
      if (Math.abs(b) <= radius && Math.abs(a) <= half + radius) continue;
      if (this.blocked & bit) return false;
      if (Math.abs(v) < .25 || b * v >= 0) continue;
      const offset = Math.abs(a * v - u * b);
      if (offset > half * Math.abs(v - b) + radius * (Math.abs(v) + Math.abs(u) + half)) return false;
    }
    return true;
  }

  private hide(root: THREE.Object3D, radius: number): void {
    if (root.visible && !this.visible(root.position.x, root.position.z, radius)) {
      root.visible = false;
      this.hidden.push(root);
    }
  }

  render(placement: Placement, guests: Iterable<{ group: THREE.Group }>, arenaFixtures: THREE.Group, draw: () => void): void {
    try {
      for (const pc of placement.stations.values()) this.hide(pc.group, 2);
      for (const { group } of placement.facilities.values()) {
        if (!group.visible || this.visible(group.position.x, group.position.z, 2)) continue;
        this.hiddenFacilities.add(group);
        group.visible = false;
      }
      for (const desk of placement.receptionDesks.values()) this.hide(desk.group, 2);
      for (const item of placement.decorObjects) this.hide(item, 2);
      for (const guest of guests) this.hide(guest.group, .85);
      if (arenaFixtures.visible && ((this.origin ^ (GAME | STREET)) & this.blocked)) {
        arenaFixtures.visible = false;
        this.hidden.push(arenaFixtures);
      }
      draw();
    } finally {
      for (const group of this.hiddenFacilities) group.visible = true;
      this.hiddenFacilities.clear();
      for (const root of this.hidden) root.visible = true;
      this.hidden.length = 0;
    }
  }
}
