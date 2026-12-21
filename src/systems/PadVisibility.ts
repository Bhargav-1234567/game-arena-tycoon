import type { WorldBounds } from '../data/world-layout.ts';
import type { SolidObstacle } from './CollisionSystem.ts';
import type { PurchasePad } from './PhysicalCash.ts';

type Point = { x: number; z: number };
const offsets: Point[] = [];
for (let i = -6; i <= 6; i++) {
  for (let j = -6; j <= 6; j++) {
    if (i*i + j*j <= 36 && (i || j)) offsets.push({ x: i / 2, z: j / 2 });
  }
}
offsets.sort((a, b) => a.x*a.x + a.z*a.z - b.x*b.x - b.z*b.z);

const heights = { desk: 1.35, chair: 1.2, facility: 1.9, decor: 1, reception: 1.5, wall: 2.18 };

// Test the center and four corners of the printed label against projected solids.
// Only run when the pad layout changes, never for passing customers.
export function revealFloorPads(pads: PurchasePad[], obstacles: SolidObstacle[], bounds: WorldBounds,
  annex: WorldBounds | undefined, towardCamera: Point, reachable: (point: Point) => boolean) {
  const solids = obstacles.map(box => ({
    ...box, height: box.opaqueHeight ?? heights[box.type],
  }));
  // The two foreground cutaway walls also obscure ground labels.
  solids.push(
    { id: 'front', type: 'wall', minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.maxZ, maxZ: bounds.maxZ, height: .65 },
    { id: 'side', type: 'wall', minX: bounds.maxX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: bounds.maxZ, height: .92 },
  );
  const dx = towardCamera.x || 1e-9, dz = towardCamera.z || 1e-9;
  for (const pad of pads) {
    if (pad.fixedUtility) continue;
    const r = pad.size * .32;
    const range = 3 + r;
    const local = solids.filter(b =>
      b.maxX + Math.max(0, -dx * b.height) >= pad.x - range &&
      b.minX - Math.max(0, dx * b.height) <= pad.x + range &&
      b.maxZ + Math.max(0, -dz * b.height) >= pad.z - range &&
      b.minZ - Math.max(0, dz * b.height) <= pad.z + range);
    const obscured = (x: number, z: number) => local.some(b => {
      const left = (b.minX - x) / dx, right = (b.maxX - x) / dx;
      const back = (b.minZ - z) / dz, front = (b.maxZ - z) / dz;
      const enter = Math.max(0, Math.min(left, right), Math.min(back, front));
      return enter <= Math.min(b.height, Math.max(left, right), Math.max(back, front));
    });
    const score = (x: number, z: number) => (obscured(x, z) ? 5 : 0) +
      Number(obscured(x-r, z-r)) + Number(obscured(x+r, z-r)) +
      Number(obscured(x-r, z+r)) + Number(obscured(x+r, z+r));
    let best = score(pad.x, pad.z);
    if (!best) continue;
    const area = annex && pad.x >= annex.minX && pad.z >= annex.minZ ? annex : bounds;
    const half = pad.size / 2;
    const origin = { x: pad.x, z: pad.z };
    for (const offset of offsets) {
      const x = origin.x + offset.x, z = origin.z + offset.z;
      if (x - half < area.minX || x + half > area.maxX || z - half < area.minZ || z + half > area.maxZ) continue;
      if (area === annex && (origin.z < 2 ? z >= 1.5 : z <= 2.5)) continue;
      if (pads.some(other => other !== pad &&
        Math.max(Math.abs(x - other.x), Math.abs(z - other.z)) < half + other.size / 2)) continue;
      if (obstacles.some(b => x + half > b.minX && x - half < b.maxX &&
        z + half > b.minZ && z - half < b.maxZ)) continue;
      // Do not move a payment target through a partition into a different room.
      if (obstacles.some(b => b.type === 'wall' && Math.max(origin.x, x) > b.minX &&
        Math.min(origin.x, x) < b.maxX && Math.max(origin.z, z) > b.minZ && Math.min(origin.z, z) < b.maxZ)) continue;
      const cost = score(x, z);
      if (cost >= best || !reachable({ x, z })) continue;
      pad.x = x;
      pad.z = z;
      best = cost;
      if (!best) break;
    }
  }
}
