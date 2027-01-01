import * as THREE from 'three';
import { PREMIUM_WING, premiumWingLayout, serviceWing, CHILL_PORTAL, LOBBY_PORTALS, RECEPTION_WALL_Z, VR_REGION, type WorldBounds } from '../data/world-layout.ts';

export const WALKWAY_WIDTH = 1.2;
export const WALKWAY_COLOR = 0x593b49;
export const CARPETS = {
  pc: 0xa47e60,
  tournament: 0x63587f,
  vr: 0x71988e,
  arcade: 0x955b50,
  recreation: 0x407871,
  console: 0x845e82,
  studio: 0x507998,
};

type Gate = { label: string; x: number; z: number };

export const ARCADE_FRONT = VR_REGION.minZ;

export function carpetLayout(bounds: WorldBounds, gates: readonly Gate[]) {
  const sections: (WorldBounds & { color: number })[] = [];
  const { minX, maxX, minZ } = bounds;
  const vr = gates.some(g => g.label === 'VR WING');
  const consoleDoor = gates.find(g => g.label === 'CONSOLE');
  const studio = gates.find(g => g.label === 'STREAMING');
  const pcRear = vr && minZ <= -22 ? -13 : minZ;
  const pc = CARPETS.pc;
  sections.push({ minX: CHILL_PORTAL.x, maxX, minZ: vr ? VR_REGION.maxZ : minZ, maxZ: RECEPTION_WALL_Z, color: pc });
  if (vr) {
    sections.push({ minX: VR_REGION.maxX, maxX, minZ: pcRear, maxZ: VR_REGION.maxZ, color: pc });
    sections.push({ minX, maxX: VR_REGION.maxX, minZ: consoleDoor?.z ?? minZ, maxZ: ARCADE_FRONT, color: CARPETS.arcade });
    if (pcRear > minZ) sections.push({ minX: VR_REGION.maxX, maxX, minZ: consoleDoor?.z ?? minZ, maxZ: pcRear, color: CARPETS.recreation });
  }
  if (consoleDoor) {
    const { left, right } = premiumWingLayout(bounds);
    sections.push({ minX, maxX: left, minZ: PREMIUM_WING.back, maxZ: consoleDoor.z, color: CARPETS.console });
    if (studio) sections.push({ minX: right, maxX, minZ: PREMIUM_WING.back, maxZ: studio.z, color: CARPETS.studio });
    if (studio) {
      sections.push({ minX, maxX: left, minZ, maxZ: PREMIUM_WING.rearFront, color: CARPETS.console },
        { minX: right, maxX, minZ, maxZ: PREMIUM_WING.rearFront, color: CARPETS.studio });
    }
  }
  return sections;
}

export function walkwayLayout(bounds: WorldBounds, gates: readonly Gate[], employeeX?: number): WorldBounds[] {
  const radius = WALKWAY_WIDTH / 2;
  const strips: WorldBounds[] = [];
  const across = (x: number, end: number, z: number) =>
    strips.push({ minX: x, maxX: end, minZ: z - radius, maxZ: z + radius });
  const along = (x: number, z: number, end: number) =>
    strips.push({ minX: x - radius, maxX: x + radius, minZ: z, maxZ: end });
  const right = bounds.maxX - 1;
  const narrowRear = bounds.minZ === -6;
  const rear = Math.max(-21, bounds.minZ + (narrowRear ? .6 : 1));
  const vr = gates.find(gate => gate.label === 'VR WING');
  const consoleGate = gates.find(gate => gate.label === 'CONSOLE');
  const studio = gates.find(gate => gate.label === 'STREAMING');
  // The first two PC rows reach farther left than the rows beside the VR wall.
  const entrance = LOBBY_PORTALS[0];
  along(entrance.x, vr ? vr.z : rear - radius, entrance.z);
  across(-1.1, entrance.x, -1.5);
  const doors = employeeX === undefined ? undefined : serviceWing(employeeX).doors;
  across(entrance.x, doors ? doors[2] + radius : bounds.maxX, 1.13);
  if (doors) for (const x of doors) along(x, 1.13, RECEPTION_WALL_Z);
  along(right, rear, 1.13);
  if (vr) {
    across(entrance.x, 3 + radius, -5.5);
    along(3, rear, -5.5);
  }
  const left = vr ? 3 : entrance.x;
  // A half-tile navigation grid cannot fit behind the last desks on shallow wings.
  const crossing = narrowRear ? bounds.minZ + 3.5 : rear;
  across(left - radius, right + radius, crossing);
  if (consoleGate) {
    const wing = premiumWingLayout(bounds);
    const { front, back, rearFront } = PREMIUM_WING;
    across(consoleGate.x - radius, left, rear);
    along(consoleGate.x, front - .8, rear);
    across(bounds.minX + .4, wing.left - .4, front - .8);
    if (studio) {
      along(studio.x, front - .8, rear);
      across(wing.right + .4, bounds.maxX - .4, front - .8);
      const cross = (back + rearFront) / 2;
      along(wing.center, bounds.minZ + .4, rear);
      across(bounds.minX + .4, bounds.maxX - .4, cross);
      for (const gate of [consoleGate, studio]) along(gate.x, rearFront - .8, cross);
      across(bounds.minX + .4, wing.left - .4, rearFront - .8);
      across(wing.right + .4, bounds.maxX - .4, rearFront - .8);
    }
  }
  return strips;
}

// Draw the union of all aisle rectangles in one mesh. Only exposed edges get trim.
export function loungeWalkways(bounds: WorldBounds, gates: readonly Gate[], employeeX?: number): THREE.Mesh {
  const areas = carpetLayout(bounds, gates).map(area => ({ ...area, height: .019 }));
  const mesh = patternedFloor(areas, walkwayLayout(bounds, gates, employeeX));
  mesh.name = 'Lounge walkways';
  return mesh;
}

export function patternedFloor(areas: (WorldBounds & { color: number; height: number })[], strips: WorldBounds[] = []): THREE.Mesh {
  const sorted = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const xs = sorted(strips.flatMap(s => [s.minX, s.maxX]));
  const zs = sorted(strips.flatMap(s => [s.minZ, s.maxZ]));
  const cells = xs.map(x => zs.map(z => strips.some(s =>
    x >= s.minX && x < s.maxX && z >= s.minZ && z < s.maxZ)));
  const positions: number[] = [], colors: number[] = [];
  const runner = new THREE.Color(WALKWAY_COLOR), trim = new THREE.Color(0xffc36b);
  function tile(x: number, z: number, right: number, front: number, color: THREE.Color, y = color === trim ? .023 : .021) {
    positions.push(x, y, z, x, y, front, right, y, z, right, y, z, x, y, front, right, y, front);
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b);
  }
  for (const area of areas) {
    const y = area.height + .001;
    const base = new THREE.Color(area.color);
    const shade = base.clone().multiplyScalar(.93);
    const stitch = base.clone().lerp(new THREE.Color(0xffda99), .24);
    // Anchor the weave to world coordinates so expansions never shift the pattern.
    for (let z = Math.floor(area.minZ); z < area.maxZ; z++) {
      tile(area.minX, Math.max(z, area.minZ), area.maxX, Math.min(z + 1, area.maxZ), z % 2 ? shade : base, area.height);
      if (z % 2) continue;
      for (let x = Math.floor(area.minX) + .5 + (z % 4 ? 1 : 0); x < area.maxX - .14; x += 2) {
        const center = z + .5;
        if (x < area.minX + .14 || center < area.minZ + .14 || center > area.maxZ - .14) continue;
        // Four tapered petals in the same batch, below the aisle and gold trim.
        tile(x - .03, center - .03, x + .03, center + .03, stitch, y);
        for (const s of [-1, 1]) {
          const u = .03 * s;
          positions.push(x + u, y, center - u, x + u, y, center + u, x + .13*s, y, center,
            x + u, y, center + u, x - u, y, center + u, x, y, center + .13*s);
          for (const color of [stitch, stitch, base, stitch, stitch, base]) colors.push(color.r, color.g, color.b);
        }
      }
    }
  }
  cells.forEach((row, i) => row.forEach((occupied, j) => {
    if (!occupied) return;
    const x = xs[i], z = zs[j], right = xs[i + 1], front = zs[j + 1];
    tile(x, z, right, front, runner);
    if (!cells[i - 1]?.[j]) tile(x, z, x + .04, front, trim);
    if (!cells[i + 1]?.[j]) tile(right - .04, z, right, front, trim);
    if (!row[j - 1]) tile(x, z, right, z + .04, trim);
    if (!row[j + 1]) tile(x, front - .04, right, front, trim);
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 }));
  mesh.receiveShadow = true;
  return mesh;
}
