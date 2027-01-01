import * as THREE from 'three';
import { NAVIGATION, type WorldBounds } from '../data/world-layout.ts';
import { circleOverlaps } from './LayoutGeometry.ts';
import { NAVIGATION_RADIUS } from '../data/simulation.ts';
import type { PlacementSystem } from './PlacementSystem.ts';

export interface SolidObstacle {
  opaqueHeight?: number;
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  type: 'desk' | 'chair' | 'reception' | 'facility' | 'decor' | 'wall';
}

export class CollisionSystem {
  private navigationSnapshots = new Map<number, {
    key: string;
    query: (a: THREE.Vector3, b: THREE.Vector3) => boolean;
  }>();
  public fixedObstacles: SolidObstacle[] = [];
  public vrWalls: SolidObstacle[] = [];
  public utilityEntrance?: WorldBounds;
  public utilityDoor?: { z: number; width: number };
  private placementSystem: PlacementSystem;
  public roomBounds = { minX: -5.8, maxX: 5.8, minZ: -1.8, maxZ: 7.8 };

  constructor(placementSystem: PlacementSystem) {
    this.placementSystem = placementSystem;
  }

  public setRoomBounds(minX: number, maxX: number, minZ: number, maxZ: number) {
    this.roomBounds = { minX, maxX, minZ, maxZ };
  }

  /** A seating exception may ignore a chair, never its desk. Moving objects have no collider. */
  public getObstacles(ignoreChairId?: string): SolidObstacle[] {
    return [...this.fixedObstacles, ...this.vrWalls, ...this.placementSystem.getPlacedGeometries().flatMap((entry) => entry.solids)
      .filter((obstacle) => obstacle.id !== `${ignoreChairId}_chair`)];
  }

  public isOutsideWorld(x: number, z: number, radius: number): boolean {
    const room = this.roomBounds;
    if (this.insideUtility(x, z, radius)) return false;
    if (z <= room.maxZ + .2) {
      return x < room.minX + radius || x > room.maxX - radius || z < room.minZ + radius ||
        (z > room.maxZ - radius && Math.abs(x) > .95 - radius);
    }
    return x < -24 || x > Math.max(28, this.utilityEntrance?.maxX ?? 28) || z > NAVIGATION.busStopZ + .8 ||
      (z > 12.8 && z < 18.8 && Math.abs(x) > 1.3 - radius);
  }

  private insideUtility(x: number, z: number, radius: number): boolean {
    const area = this.utilityEntrance;
    const door = this.utilityDoor;
    if (!area) return false;
    if (door && Math.abs(z - door.z) <= door.width / 2 - radius && Math.abs(x - area.minX) <= radius + .21) return true;
    return x >= area.minX + radius && x <= area.maxX && z >= area.minZ && z <= area.maxZ;
  }

  /** Capture geometry once for a whole route search, including both segment endpoints. */
  public createNavigationQuery(radius = NAVIGATION_RADIUS, ignoreChairId?: string, supplied?: SolidObstacle[],
    playerMovement = false, indexPlayerRoutes = false): (a: THREE.Vector3, b: THREE.Vector3) => boolean {
    const obstacles = supplied ? [...this.fixedObstacles, ...this.vrWalls, ...supplied] : this.getObstacles(ignoreChairId);
    // Compare actual collider coordinates, including upgrades, visibility and room boundaries.
    // Only the ordinary immutable search snapshot is reused.
    const snapshotKey = !playerMovement && !supplied && !ignoreChairId
      ? JSON.stringify([radius, this.roomBounds, this.utilityEntrance, this.utilityDoor,
        obstacles.map(o => [o.minX, o.maxX, o.minZ, o.maxZ])]) : '';
    const snapshot = this.navigationSnapshots.get(radius);
    if (snapshotKey && snapshot?.key === snapshotKey) return snapshot.query;
    if (playerMovement) {
      const { minX, maxX, minZ, maxZ } = this.roomBounds;
      const wall = (left: number, right: number, back: number, front: number): SolidObstacle =>
        ({ id: 'lounge-perimeter', type: 'wall', minX: left, maxX: right, minZ: back, maxZ: front });
      obstacles.push(wall(minX - .08, minX + .08, minZ, maxZ),
        wall(minX, maxX, minZ - .08, minZ + .08),
        wall(minX, NAVIGATION.doorX - .95, maxZ - .08, maxZ + .08),
        wall(NAVIGATION.doorX + .95, maxX, maxZ - .08, maxZ + .08));
      if (!this.utilityDoor) obstacles.push(wall(maxX - .08, maxX + .08, minZ, maxZ));
    }
    // Index only long-lived searches. A short player movement rarely probes more than one cell.
    const buckets = new Map<number, SolidObstacle[]>();
    const key = (x: number, z: number) => x * 65536 + z;
    const indexed = !playerMovement || indexPlayerRoutes;
    if (indexed) {
      for (const obstacle of obstacles) {
        for (let x = Math.floor((obstacle.minX - radius) / 2); x <= Math.floor((obstacle.maxX + radius) / 2); x++) {
          for (let z = Math.floor((obstacle.minZ - radius) / 2); z <= Math.floor((obstacle.maxZ + radius) / 2); z++) {
            const id = key(x, z);
            const bucket = buckets.get(id);
            if (bucket) bucket.push(obstacle);
            else buckets.set(id, [obstacle]);
          }
        }
      }
    }
    const point = { x: 0, z: 0 };
    const query = (a: THREE.Vector3, b: THREE.Vector3) => {
      const steps = Math.ceil(a.distanceTo(b) / .12);
      for (let index = 0; index <= steps; index++) {
        const t = steps ? index / steps : 0;
        point.x = a.x + (b.x - a.x) * t;
        point.z = a.z + (b.z - a.z) * t;
        if (!playerMovement && this.isOutsideWorld(point.x, point.z, radius)) return true;
        const nearby = !indexed ? obstacles : buckets.get(key(Math.floor(point.x / 2), Math.floor(point.z / 2)));
        if (nearby) for (const obstacle of nearby) if (circleOverlaps(point, radius, obstacle)) return true;
      }
      return false;
    };
    if (snapshotKey) this.navigationSnapshots.set(radius, { key: snapshotKey, query });
    return query;
  }

  /**
   * Resolves physical rigid collision against all solid obstacles and room walls.
   * Modifies pos in-place and returns it.
   */
  public resolveCollision(
    pos: THREE.Vector3,
    radius: number = 0.28,
    ignoreStationId?: string
  ): THREE.Vector3 {
    // 1. Solid Obstacles
    const obstacles = this.getObstacles(ignoreStationId);

    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      for (const obs of obstacles) {
        const closestX = Math.max(obs.minX, Math.min(pos.x, obs.maxX));
        const closestZ = Math.max(obs.minZ, Math.min(pos.z, obs.maxZ));

        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          pushed = true;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            // Center is completely inside the obstacle: push out along minimal penetration axis
            const distL = pos.x - obs.minX;
            const distR = obs.maxX - pos.x;
            const distB = pos.z - obs.minZ;
            const distF = obs.maxZ - pos.z;
            const minPen = Math.min(distL, distR, distB, distF);

            if (minPen === distL) pos.x = obs.minX - radius;
            else if (minPen === distR) pos.x = obs.maxX + radius;
            else if (minPen === distB) pos.z = obs.minZ - radius;
            else pos.z = obs.maxZ + radius;
          }
        }
      }
      if (!pushed) break;
    }

    // 2. Room Outer Perimeter Walls & Exterior Sidewalk Boundaries
    if (this.insideUtility(pos.x, pos.z, radius)) return pos;
    if (pos.z <= this.roomBounds.maxZ + 0.20) {
      // Inside room bounds
      pos.x = Math.max(this.roomBounds.minX + radius, Math.min(this.roomBounds.maxX - radius, pos.x));
      pos.z = Math.max(this.roomBounds.minZ + radius, pos.z);

      // Entrance wall: only allow passage through doorway (width between X = -0.95 and +0.95)
      if (pos.z > this.roomBounds.maxZ - radius) {
        if (Math.abs(pos.x) > 0.95 - radius) {
          pos.z = this.roomBounds.maxZ - radius;
        }
      }
    } else {
      // Exterior sidewalk & forecourt bounds (X: [-24, 28], Z: [8.0, 12.8] before roadway curb)
      pos.x = Math.max(-24, Math.min(Math.max(28, this.utilityEntrance?.maxX ?? 28), pos.x));
      if (pos.z >= 18.8) pos.z = Math.min(NAVIGATION.busStopZ + .8, pos.z);
      else if (pos.z > 12.8) pos.x = Math.max(-1.3 + radius, Math.min(1.3 - radius, pos.x));
      else pos.z = Math.max(this.roomBounds.maxZ, pos.z);
    }

    return pos;
  }

  public isSegmentBlocked(a: THREE.Vector3, b: THREE.Vector3, radius = NAVIGATION_RADIUS, ignoreChairId?: string): boolean {
    return this.createNavigationQuery(radius, ignoreChairId)(a, b);
  }

  public isPointBlocked(x: number, z: number, radius = .28, ignoreChairId?: string): boolean {
    return this.isOutsideWorld(x, z, radius) || this.getObstacles(ignoreChairId).some((obstacle) => circleOverlaps({ x, z }, radius, obstacle));
  }
}
