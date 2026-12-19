import { NAVIGATION } from '../data/world-layout.ts';
import { NAVIGATION_RADIUS } from '../data/simulation.ts';
import type { GridSystem } from './GridSystem.ts';
import type { CollisionSystem } from './CollisionSystem.ts';
import { Vector3 } from 'three';
import type { WorldBounds } from '../data/world-layout.ts';

// A failed search exhausts its reachable grid component. Reuse that proof for
// other guests facing the same geometry, instead of flooding the lounge again.
const failedComponents = new WeakMap<(a: Vector3, b: Vector3) => boolean,
  { bounds: string; components: Set<string>[] }>();

/** Radius-aware half-metre navigation. An impossible or blocked destination has no path. */
export function findNavigationPath(start: Vector3, target: Vector3, bounds: WorldBounds,
  blocked: (a: Vector3, b: Vector3) => boolean): Vector3[] {
  const inside = (point: Vector3) => point.x >= bounds.minX && point.x < bounds.maxX && point.z >= bounds.minZ && point.z < bounds.maxZ;
  if (!inside(start) || !inside(target) || blocked(start, start) || blocked(target, target)) return [];
  if (!blocked(start, target)) return [target.clone()];
  interface Node { x: number; z: number; g: number; f: number; parent?: Node; }
  const heap: Node[] = [], costs = new Map<string, number>(), closed = new Set<string>();
  const key = (x: number, z: number) => `${x},${z}`;
  const push = (node: Node) => {
    heap.push(node); let index = heap.length - 1;
    while (index > 0) { const parent = (index - 1) >> 1; if (heap[parent].f <= node.f) break; heap[index] = heap[parent]; index = parent; } heap[index] = node;
  };
  const pop = () => {
    const first = heap[0], last = heap.pop()!;
    if (heap.length) {
      let index = 0;
      while (index * 2 + 1 < heap.length) {
        let child = index * 2 + 1;
        if (child + 1 < heap.length && heap[child + 1].f < heap[child].f) child++;
        if (heap[child].f >= last.f) break;
        heap[index] = heap[child]; index = child;
      } heap[index] = last;
    } return first;
  };
  const point = (x: number, z: number) => new Vector3(x * .5, start.y, z * .5);
  const centerX = Math.round(start.x * 2), centerZ = Math.round(start.z * 2);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const x = centerX + dx, z = centerZ + dz, position = point(x, z);
    if (!inside(position) || blocked(start, position)) continue;
    const g = start.distanceTo(position), node = { x, z, g, f: g + position.distanceTo(target) };
    costs.set(key(x, z), g); push(node);
  }
  const boundsKey = [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, start.y].join(',');
  let previous = failedComponents.get(blocked);
  if (previous?.bounds !== boundsKey) {
    previous = { bounds: boundsKey, components: [] };
    failedComponents.set(blocked, previous);
  }
  for (const component of previous.components) {
    if (!heap.length || !heap.every(node => component.has(key(node.x, node.z)))) continue;
    let connects = false;
    for (let x = Math.ceil(target.x * 2 - 1.6); x <= target.x * 2 + 1.6 && !connects; x++) {
      for (let z = Math.ceil(target.z * 2 - 1.6); z <= target.z * 2 + 1.6; z++) {
        if (!component.has(key(x, z))) continue;
        const p = point(x, z);
        if (p.distanceTo(target) <= .8 && !blocked(p, target)) { connects = true; break; }
      }
    }
    if (!connects) return [];
    break;
  }
  const valid = new Map<string, boolean>();
  let end: Node | undefined;
  while (heap.length) {
    const current = pop(), currentKey = key(current.x, current.z);
    if (closed.has(currentKey) || current.g > (costs.get(currentKey) ?? Infinity)) continue;
    closed.add(currentKey);
    const from = point(current.x, current.z);
    if (from.distanceTo(target) <= .8 && !blocked(from, target)) { end = current; break; }
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const x = current.x + dx, z = current.z + dz, nextKey = key(x, z);
      if (closed.has(nextKey)) continue;
      const g = current.g + (dx && dz ? Math.SQRT1_2 : .5);
      if (g >= (costs.get(nextKey) ?? Infinity)) continue;
      const to = point(x, z);
      if (!valid.has(nextKey)) valid.set(nextKey, inside(to) && !blocked(to, to));
      if (!valid.get(nextKey) || blocked(from, to)) continue;
      costs.set(nextKey, g); push({ x, z, g, f: g + to.distanceTo(target), parent: current });
    }
  }
  if (!end) {
    if (closed.size && !previous.components.some(component => component.size >= closed.size &&
        [...closed].every(k => component.has(k)))) {
      previous.components.push(closed);
      if (previous.components.length > 8) previous.components.shift();
    }
    return [];
  }
  const raw: Vector3[] = [target.clone()];
  for (let node: Node | undefined = end; node; node = node.parent) raw.unshift(point(node.x, node.z));
  raw.unshift(start.clone());
  const result: Vector3[] = []; let index = 0;
  while (index < raw.length - 1) {
    let next = raw.length - 1;
    while (next > index + 1 && blocked(raw[index], raw[next])) next--;
    if (blocked(raw[index], raw[next])) return [];
    result.push(raw[next]); index = next;
  }
  return result;
}

export function loungeRoute(position: Vector3, destination: Vector3, grid?: GridSystem, collision?: CollisionSystem,
  snapshot?: ReturnType<CollisionSystem['createNavigationQuery']>): Vector3[] {
    const inside = new Vector3(NAVIGATION.doorX, 0, NAVIGATION.insideZ);
    const query = snapshot ?? collision?.createNavigationQuery(NAVIGATION_RADIUS);
    const find = (start: Vector3, end: Vector3) => grid
      ? grid.findPath(start, end, query) : query?.(start, end) ? [] : [end.clone()];
    if (destination.z > NAVIGATION.doorZ) {
      if (position.z > NAVIGATION.doorZ) return position.z > 12.8
        ? [new Vector3(NAVIGATION.doorX, 0, position.z), new Vector3(NAVIGATION.doorX, 0, NAVIGATION.sidewalkZ), destination.clone()]
        : [destination.clone()];
      const route = find(position, inside);
      return route.length ? [...route, new Vector3(0, 0, NAVIGATION.doorZ), new Vector3(0, 0, NAVIGATION.sidewalkZ), destination.clone()] : [];
    }
    if (position.z > NAVIGATION.doorZ) {
      const route = find(inside, destination);
      if (!route.length) return [];
      return [
        ...(position.z > 12.8 ? [new Vector3(0, 0, position.z)] : []),
        new Vector3(0, 0, NAVIGATION.sidewalkZ), new Vector3(0, 0, NAVIGATION.doorZ), inside, ...route
      ];
    }
    return find(position, destination);
}

/** One entrance flood for a batch of yes/no checks. Uses the same half-tile steps
 * and endpoint tolerance as findNavigationPath, without constructing paths. */
export function entranceReachability(bounds: WorldBounds, blocked: (a: Vector3, b: Vector3) => boolean) {
  const width = Math.ceil((bounds.maxX - bounds.minX) * 2);
  const height = Math.ceil((bounds.maxZ - bounds.minZ) * 2);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(visited.length);
  const from = new Vector3(), to = new Vector3();
  const start = new Vector3(NAVIGATION.doorX, 0, NAVIGATION.insideZ);
  let head = 0, tail = 0;
  const origin = (start.z - bounds.minZ) * 2 * width + (start.x - bounds.minX) * 2;
  if (!blocked(start, start)) {
    queue[tail++] = origin;
    visited[origin] = 1;
  }
  return (point: { x: number; z: number }) => {
    const target = new Vector3(point.x, 0, point.z);
    if (point.x < bounds.minX || point.x >= bounds.maxX || point.z < bounds.minZ ||
      point.z >= bounds.maxZ || blocked(target, target) || !tail) return false;
    if (!blocked(start, target)) return true;
    const tx = (point.x - bounds.minX) * 2, tz = (point.z - bounds.minZ) * 2;
    const connects = (x: number, z: number) => {
      if ((x - tx) ** 2 + (z - tz) ** 2 > 2.56) return false;
      return !blocked(to.set(bounds.minX + x / 2, 0, bounds.minZ + z / 2), target);
    };
    for (let z = Math.max(0, Math.ceil(tz - 1.6)); z <= Math.min(height - 1, tz + 1.6); z++) {
      for (let x = Math.max(0, Math.ceil(tx - 1.6)); x <= Math.min(width - 1, tx + 1.6); x++) {
        if (visited[z * width + x] === 1 && connects(x, z)) return true;
      }
    }
    while (head < tail) {
      const current = queue[head++];
      const x = current % width, z = Math.floor(current / width);
      from.set(bounds.minX + x / 2, 0, bounds.minZ + z / 2);
      let found = false;
      for (let nz = Math.max(0, z - 1); nz <= Math.min(height - 1, z + 1); nz++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const next = nz * width + nx;
          if (visited[next]) continue;
          to.set(bounds.minX + nx / 2, 0, bounds.minZ + nz / 2);
          if (blocked(to, to)) { visited[next] = 2; continue; }
          if (blocked(from, to)) continue;
          queue[tail++] = next;
          visited[next] = 1;
          if (connects(nx, nz)) found = true;
        }
      }
      if (found) return true;
    }
    return false;
  };
}
