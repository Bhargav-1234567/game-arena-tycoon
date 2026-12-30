import { glassPanel, wallGlass } from '../services/WallGlass.ts';
import { USE_LEGACY_GLASS } from '../data/GlassWallConfig.ts';
import * as THREE from 'three';
import {
  EMPLOYEE_ROOM_WIDTH, NAVIGATION, RECEPTION_WALL_Z, serviceWing, SERVICE_ROOM_ENTRY_WALL_HEIGHT as HIGH,
  SERVICE_ROOM_LOW_WALL_HEIGHT as LOW, type WorldBounds
} from '../data/world-layout.ts';
import { batchFixtures } from '../services/StaticBatch.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { UtilityAnnex } from './UtilityAnnex.ts';
import type { ZonedLobby } from './ZonedLobby.ts';
import type { LoungeDesign } from '../data/LoungeDesign.ts';
import { buildWallFinishes, type WallRun } from './WallFinishes.ts';

// Clear the upgraded tournament truss and scoreboard.
export const CEILING = 4.25;
type Lobby = Pick<ZonedLobby, 'obstacles' | 'portals'>;
type Annex = Pick<UtilityAnnex, 'entrance' | 'obstacles' | 'doorWidth' | 'doorX' | 'doorZ'>;

export function buildInterior(bounds: WorldBounds, employeeX: number, lobby: Lobby | undefined,
  annex: Annex, vrWalls: readonly SolidObstacle[], design: LoungeDesign = {}): THREE.Group {
  const group = new THREE.Group();
  group.name = 'First-person interior';
  const wall = new THREE.MeshStandardMaterial({ color: 0x3b3e50, roughness: .88 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x222636 });
  const tile = new THREE.MeshStandardMaterial({ color: 0x34394c, emissive: 0x171b2c, roughness: .9 });
  const strip = new THREE.MeshBasicMaterial({ color: 0xbcaaff });
  const diffuser = new THREE.MeshBasicMaterial({ color: 0xfff3df });
  const glass = wallGlass('fps');
  const edge = new THREE.MeshBasicMaterial({ color: USE_LEGACY_GLASS ? 0x65cada : 0x91ebf4, toneMapped: USE_LEGACY_GLASS });
  function box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (w <= 0 || d <= 0 || h <= 0) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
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
  const runs: WallRun[] = [];
  function extend(x: number, z: number, w: number, d: number, bottom: number, faces: number[] = [],
    lower?: WallRun['lower']) {
    const alongX = w > d;
    const center = alongX ? x : z, half = (alongX ? w : d) / 2;
    if (half > 0) runs.push({ alongX, fixed: alongX ? z : x, start: center - half,
      end: center + half, depth: alongX ? d : w, faces, lower });
    box(wall, x, (CEILING + bottom) / 2, z, w, CEILING - bottom, d);
    const band = (mat: THREE.Material, y: number, height: number, extra: number) =>
      box(mat, x, y, z, w + (alongX ? 0 : extra), height, d + (alongX ? extra : 0));
    band(frame, CEILING - .16, .26, .055);
    band(strip, CEILING - .29, .032, .06);
    if (bottom === LOW) {
      // Match the corner returns on the low service walls below the FPS shell.
      box(frame, x, bottom + .045, z, w + .025, .09, alongX ? d + .025 : d - .025);
    } else if (bottom < HIGH) band(frame, bottom + .045, .09, .025);
  }

  function partition(x: number, z: number, length: number, alongX: boolean, faces = [-1, 1]) {
    const cap = 2.55;
    const pane = (mat: THREE.Material, y: number, h: number, depth: number) =>
      box(mat, x, y, z, alongX ? length : depth, h, alongX ? depth : length);
    // Enclose the original thin pane above its kickboard, leaving moving doors alone.
    if (length <= 0) return;
    group.add(glassPanel(glass, alongX ? length : .09, cap - .49, alongX ? .09 : length, x, (.49 + cap) / 2, z));
    pane(edge, cap - .11, USE_LEGACY_GLASS ? .024 : .032, .098);
    if (!USE_LEGACY_GLASS) pane(edge, .55, .032, .098);
    pane(frame, .51, .035, .105);
    pane(frame, cap - .045, .09, .13);
    extend(x, z, alongX ? length : .12, alongX ? .12 : length, cap, faces, 'glass');
  }

  const { minX, maxX, minZ, maxZ } = bounds;
  const end = employeeX + EMPLOYEE_ROOM_WIDTH;
  const wing = annex.entrance;
  ceiling(minX, maxX, minZ, maxZ);
  if (wing) ceiling(maxX, wing.maxX, wing.minZ, wing.maxZ);
  extend((minX + maxX - .16) / 2, minZ + .08, maxX - minX - .16, .16, HIGH, [1], 'existing');
  extend(minX + .08, (minZ + .16 + maxZ) / 2, .16, maxZ - minZ - .16, HIGH, [1], 'existing');
  const door = NAVIGATION.doorX;
  for (const [a, b] of [[minX + .16, door - 1.08], [door + 1.08, employeeX]]) {
    partition((a + b) / 2, maxZ, b - a, true, [-1]);
  }
  // The entrance frame is taller than the internal glass doors.
  extend(door, maxZ, 2.16, .12, 2.925);
  if (lobby) {
    for (const panel of lobby.obstacles) {
      if (panel.type !== 'wall') continue;
      const w = panel.maxX - panel.minX, d = panel.maxZ - panel.minZ;
      const x = (panel.maxX + panel.minX) / 2, z = (panel.maxZ + panel.minZ) / 2;
      if (d > w && x === employeeX) continue;
      if (panel.opaqueHeight === HIGH) extend(x, z, w, .16, HIGH, [-1, 1], 'solid');
      else partition(x, z, Math.max(w, d), w > d);
    }
    for (const gate of lobby.portals) {
      extend(gate.x, gate.z, gate.axis === 'z' ? gate.width : .12, gate.axis === 'x' ? gate.width : .12, 2.55);
    }
  }
  for (const panel of vrWalls) {
    const w = panel.maxX - panel.minX, d = panel.maxZ - panel.minZ;
    partition(panel.minX + w / 2, panel.minZ + d / 2, Math.max(w, d), w > d);
  }

  const front = RECEPTION_WALL_Z, depth = maxZ - front;
  // Only the waiting lounge side of the shared employee wall is public.
  extend(employeeX + .08, front + (depth + .08) / 2, .16, depth - .08, HIGH, [-1], 'solid');
  extend(end - .08, front + (depth - .16) / 2, .16, depth - .16, LOW);
  extend((employeeX + end) / 2, maxZ - .08, end - employeeX, .16, LOW);
  // The staff and office walls already have full lintels across the openings.
  const officeEnd = wing ? serviceWing(employeeX).office.maxX : end;
  extend((employeeX + officeEnd) / 2, front, officeEnd - employeeX, .16, HIGH);
  // One public facade spans all three lintels. Only the lower panels need door clearances.
  const [staffDoor, officeDoor] = serviceWing(employeeX).doors;
  const openings: [number, number][] = [[staffDoor - .94, staffDoor + .94]];
  if (wing) {
    openings.push([officeDoor - 1.85, officeDoor + 1.85],
      [annex.doorX - annex.doorWidth - .08, annex.doorX + annex.doorWidth + .08]);
  }
  runs.push({ alongX: true, fixed: front, start: employeeX, end: wing?.maxX ?? end,
    depth: .16, faces: [-1], openings });
  for (const panel of annex.obstacles) {
    if (panel.type !== 'wall') continue;
    const east = Math.abs(panel.maxX - maxX) < .01 && panel.minX >= maxX - .2 &&
      panel.maxZ <= (wing?.minZ ?? front) + .01;
    extend((panel.minX + panel.maxX) / 2, (panel.minZ + panel.maxZ) / 2,
      panel.maxX - panel.minX, panel.maxZ - panel.minZ, panel.opaqueHeight ?? HIGH, east ? [-1] : [], 'solid');
  }
  if (wing) extend(annex.doorX, annex.doorZ, annex.doorWidth, .16, HIGH);
  batchFixtures(group);
  group.add(buildWallFinishes(runs, design));
  return group;
}

// The shell is never part of an isometric draw or a scene hit test.
export class FirstPersonInterior {
  private shell?: THREE.Group;
  private design: LoungeDesign = {};

  setDesign({ walls, lighting, decor }: LoungeDesign): void {
    if (this.design.walls === walls && this.design.lighting === lighting && this.design.decor === decor) return;
    this.design = { walls, lighting, decor };
    this.dispose();
  }
  private readonly view = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly storefront = new THREE.Box3();

  // Only the entrance looks outside. Keep scenery at the threshold.
  canSeeStreet(camera: THREE.Camera, bounds: WorldBounds): boolean {
    const { minX, maxX, minZ, maxZ } = bounds;
    const { x, y, z } = camera.position;
    if (x <= minX || x >= maxX || z <= minZ || z >= maxZ - .25 || y >= CEILING || y <= 0) return true;
    this.storefront.min.set(NAVIGATION.doorX - 1.2, 0, maxZ - .25);
    this.storefront.max.set(NAVIGATION.doorX + 1.2, 3.1, maxZ + .25);
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return this.view.intersectsBox(this.storefront);
  }
  private bounds?: WorldBounds;
  private wing?: WorldBounds;
  private lobby?: Lobby;
  private vrWalls?: readonly SolidObstacle[];

  render(scene: THREE.Scene, bounds: WorldBounds, employeeX: number, lobby: Lobby | undefined,
    annex: Annex, vrWalls: readonly SolidObstacle[], draw: () => void): void {
    if (!this.shell || this.bounds !== bounds || this.wing !== annex.entrance ||
        this.lobby !== lobby || this.vrWalls !== vrWalls) {
      this.dispose();
      this.shell = buildInterior(bounds, employeeX, lobby, annex, vrWalls, this.design);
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
    for (const material of materials) {
      if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
      material.dispose();
    }
    this.shell = this.bounds = this.wing = this.lobby = this.vrWalls = undefined;
  }
}
