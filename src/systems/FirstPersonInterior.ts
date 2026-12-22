import * as THREE from 'three';
import {
  EMPLOYEE_ROOM_WIDTH, NAVIGATION, RECEPTION_WALL_Z, serviceWing, LOBBY_PARTITIONS, SERVICE_ROOM_ENTRY_WALL_HEIGHT as HIGH,
  SERVICE_ROOM_LOW_WALL_HEIGHT as LOW, WAITING_ROOM_BOUNDS, type WorldBounds
} from '../data/world-layout.ts';
import { batchFixtures } from '../services/StaticBatch.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { UtilityAnnex } from './UtilityAnnex.ts';
import type { ZonedLobby } from './ZonedLobby.ts';

// Clear the upgraded tournament truss and scoreboard.
export const CEILING = 4.25;
type Lobby = Pick<ZonedLobby, 'obstacles' | 'portals'>;
type Annex = Pick<UtilityAnnex, 'entrance' | 'obstacles' | 'doorWidth' | 'doorX' | 'doorZ'>;

export function buildInterior(bounds: WorldBounds, employeeX: number, lobby: Lobby | undefined,
  annex: Annex, vrWalls: readonly SolidObstacle[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'First-person interior';
  const wall = new THREE.MeshStandardMaterial({ color: 0x3b3e50, roughness: .88 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x222636 });
  const tile = new THREE.MeshStandardMaterial({ color: 0x34394c, emissive: 0x171b2c, roughness: .9 });
  const strip = new THREE.MeshBasicMaterial({ color: 0xbcaaff });
  const diffuser = new THREE.MeshBasicMaterial({ color: 0xfff3df });
  const glass = new THREE.MeshStandardMaterial({ color: 0x96a9cf, transparent: true, opacity: .12, depthWrite: false });
  function box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (w <= 0 || d <= 0 || h <= 0) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
  }

  // A continuous backing prevents sky showing through the suspended grid.
  function ceiling(left: number, right: number, back: number, front: number) {
    const w = right - left, d = front - back;
    if (w <= 0 || d <= 0) return;
    const x = (left + right) / 2, z = (back + front) / 2;
    box(tile, x, CEILING + .06, z, w, .12, d);
    const nx = Math.ceil(w / 2), nz = Math.ceil(d / 2);
    for (let i = 1; i < nx; i++) box(frame, left + w * i / nx, CEILING - .012, z, .035, .024, d);
    for (let j = 1; j < nz; j++) box(frame, x, CEILING - .014, back + d * j / nz, w, .028, .035);
    for (let i = 1; i < nx; i += 2) for (let j = 1; j < nz; j += 2) {
      const px = left + (i + .5) * w / nx, pz = back + (j + .5) * d / nz;
      box(frame, px, CEILING - .04, pz, 1.32, .08, .48);
      box(diffuser, px, CEILING - .084, pz, 1.18, .016, .34);
    }
  }

  // Stop at the existing top surface. Original panels, signs and sliding doors stay in place.
  function extend(x: number, z: number, w: number, d: number, bottom: number) {
    const alongX = w > d;
    box(wall, x, (CEILING + bottom) / 2, z, w, CEILING - bottom, d);
    const band = (mat: THREE.Material, y: number, height: number, extra: number) =>
      box(mat, x, y, z, w + (alongX ? 0 : extra), height, d + (alongX ? extra : 0));
    band(frame, CEILING - .16, .26, .055);
    band(strip, CEILING - .29, .032, .06);
    if (bottom < HIGH) band(frame, bottom + .045, .09, .025);
  }

  function windowTop(x: number, z: number, length: number, alongX: boolean, top: number) {
    const cap = 2.55;
    const pane = (mat: THREE.Material, y: number, h: number, depth: number) =>
      box(mat, x, y, z, alongX ? length : depth, h, alongX ? depth : length);
    pane(glass, (top + cap) / 2, cap - top, .035);
    pane(frame, top, .045, .08);
    pane(frame, cap - .045, .09, .13);
    extend(x, z, alongX ? length : .12, alongX ? .12 : length, cap);
  }

  const { minX, maxX, minZ, maxZ } = bounds;
  const end = employeeX + EMPLOYEE_ROOM_WIDTH;
  const wing = annex.entrance;
  ceiling(minX, maxX, minZ, maxZ);
  if (wing) ceiling(maxX, wing.maxX, wing.minZ, wing.maxZ);
  extend((minX + maxX - .16) / 2, minZ + .08, maxX - minX - .16, .16, HIGH);
  extend(minX + .08, (minZ + .16 + maxZ) / 2, .16, maxZ - minZ - .16, HIGH);
  const door = NAVIGATION.doorX;
  for (const [a, b] of [[minX + .16, door - 1.08], [door + 1.08, employeeX]]) {
    windowTop((a + b) / 2, maxZ, b - a, true, 1.365);
  }
  // The entrance frame is taller than the internal glass doors.
  extend(door, maxZ, 2.16, .12, 2.925);
  if (lobby) {
    for (const panel of lobby.obstacles) {
      if (panel.type !== 'wall') continue;
      const w = panel.maxX - panel.minX, d = panel.maxZ - panel.minZ;
      const x = (panel.maxX + panel.minX) / 2, z = (panel.maxZ + panel.minZ) / 2;
      if (d > w && x === employeeX) continue;
      if (panel.opaqueHeight === HIGH) extend(x, z, w, .16, HIGH);
      else {
        const short = x === LOBBY_PARTITIONS[0].fixed || (z === RECEPTION_WALL_Z && x < WAITING_ROOM_BOUNDS.minX);
        windowTop(x, z, Math.max(w, d), w > d, short ? 1.365 : HIGH);
      }
    }
    for (const gate of lobby.portals) {
      extend(gate.x, gate.z, gate.axis === 'z' ? gate.width : .12, gate.axis === 'x' ? gate.width : .12, 2.55);
    }
  }
  for (const panel of vrWalls) {
    const w = panel.maxX - panel.minX, d = panel.maxZ - panel.minZ;
    windowTop(panel.minX + w / 2, panel.minZ + d / 2, Math.max(w, d), w > d, 1.365);
  }

  const front = RECEPTION_WALL_Z, depth = maxZ - front;
  extend(employeeX + .08, front + (depth + .08) / 2, .16, depth - .08, HIGH);
  extend(end - .08, front + (depth - .16) / 2, .16, depth - .16, LOW);
  extend((employeeX + end) / 2, maxZ - .08, end - employeeX, .16, LOW);
  // The staff and office walls already have full lintels across the openings.
  const officeEnd = wing ? serviceWing(employeeX).office.maxX : end;
  extend((employeeX + officeEnd) / 2, front, officeEnd - employeeX, .16, HIGH);
  for (const panel of annex.obstacles) {
    if (panel.type !== 'wall') continue;
    extend((panel.minX + panel.maxX) / 2, (panel.minZ + panel.maxZ) / 2,
      panel.maxX - panel.minX, panel.maxZ - panel.minZ, panel.opaqueHeight ?? HIGH);
  }
  if (wing) extend(annex.doorX, annex.doorZ, annex.doorWidth, .16, HIGH);
  batchFixtures(group);
  return group;
}

// The shell is never part of an isometric draw or a scene hit test.
export class FirstPersonInterior {
  private shell?: THREE.Group;
  private bounds?: WorldBounds;
  private wing?: WorldBounds;
  private lobby?: Lobby;
  private vrWalls?: readonly SolidObstacle[];

  render(scene: THREE.Scene, bounds: WorldBounds, employeeX: number, lobby: Lobby | undefined,
    annex: Annex, vrWalls: readonly SolidObstacle[], draw: () => void): void {
    if (!this.shell || this.bounds !== bounds || this.wing !== annex.entrance ||
        this.lobby !== lobby || this.vrWalls !== vrWalls) {
      this.dispose();
      this.shell = buildInterior(bounds, employeeX, lobby, annex, vrWalls);
      this.bounds = bounds;
      this.wing = annex.entrance;
      this.lobby = lobby;
      this.vrWalls = vrWalls;
    }
    scene.add(this.shell);
    try { draw(); }
    finally { this.shell.removeFromParent(); }
  }

  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.shell?.traverse(node => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        materials.add(node.material);
      }
    });
    for (const material of materials) material.dispose();
    this.shell = this.bounds = this.wing = this.lobby = this.vrWalls = undefined;
  }
}
