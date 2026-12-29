import { Color, Group, InstancedMesh, Object3D, MeshBasicMaterial, RingGeometry, Vector3, type Scene } from 'three';
import type { PurchasePad } from './PhysicalCash.ts';

export const ACTION_CIRCLE_RADIUS = .34;
const radius = ACTION_CIRCLE_RADIUS;
const geometry = new RingGeometry(.74, 1, 32);
const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
const ready = new Color(0x50f2df), working = new Color(0xffc343), done = new Color(0x61ff81);
type Spot = { anchor: Object3D; color: Color; source: Vector3; frame: number; flash: number };

export function actionDistanceSquared(point: Vector3, player: Vector3): number {
  return (point.x - player.x) ** 2 + (point.z - player.z) ** 2;
}

export function clearOfPads(x: number, z: number, pads: readonly PurchasePad[], clearance = radius + .04) {
  return pads.every(p => {
    const dx = Math.max(0, Math.abs(x - p.x) - p.size / 2);
    const dz = Math.max(0, Math.abs(z - p.z) - p.size / 2);
    return dx * dx + dz * dz >= clearance * clearance;
  });
}

// One pass per venue. Reserve work locations before optional purchase approach points.
export class ActionCircles {
  positionFor(id: string) { return this.spots.get(id)?.anchor.position; }
  private readonly spots = new Map<string, Spot>();
  private frame = 0;
  private batch?: InstancedMesh;
  pads: readonly PurchasePad[] = [];
  blocked?: (point: Vector3, origin: Vector3) => boolean;
  floor?: (x: number, z: number) => number;
  hidden = false;

  private readonly layer = new Group();
  private readonly scene?: Scene;
  constructor(scene?: Scene) { this.scene = scene; }

  clear() {
    this.batch?.dispose();
    this.batch = undefined;
    this.layer.clear();
    this.spots.clear();
    this.layer.removeFromParent();
  }

  begin(dt: number) {
    for (const [id, spot] of this.spots) {
      if (spot.frame !== this.frame && spot.flash <= 0) {
        spot.anchor.removeFromParent();
        this.spots.delete(id);
      } else if (spot.flash > 0) {
        if (!clearOfPads(spot.anchor.position.x,spot.anchor.position.z,this.pads)) spot.flash = 0;
        spot.flash -= dt;
        if (spot.flash <= 0) spot.anchor.visible = false;
      }
    }
    this.frame++;
  }

  available(x: number, z: number, except?: string) {
    if (!clearOfPads(x, z, this.pads)) return false;
    for (const [key, spot] of this.spots) {
      if (key === except || (spot.frame !== this.frame && spot.flash <= 0)) continue;
      const p = spot.anchor.position;
      if ((x-p.x)**2 + (z-p.z)**2 < (2 * radius + .06)**2) return false;
    }
    return true;
  }

  place(id: string, origin: Vector3, offset = 0, limit = 1.2): Vector3 | undefined {
    if (this.hidden || !this.scene) return;
    let spot = this.spots.get(id);
    const p = new Vector3();
    const fits = () => this.available(p.x, p.z, id) && !this.blocked?.(p, origin);
    const sameOrigin = spot?.source.equals(origin) ?? false;
    p.copy(sameOrigin && spot ? spot.anchor.position : origin).setY(0);
    const atAnchor = sameOrigin && offset <= Math.sqrt(actionDistanceSquared(p, origin)) + .001;
    if (!(atAnchor && fits())) {
      p.copy(origin).setY(0);
      let found = offset === 0 && fits();
      for (let d = offset || .45; d <= limit + .001 && !found;) {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          p.set(origin.x + Math.sin(a)*d, 0, origin.z + Math.cos(a)*d);
          if (fits()) { found = true; break; }
        }
        if (d === limit) break;
        d = Math.min(limit, d + .25);
      }
      if (!found) {
        if (spot) spot.anchor.visible = false;
        return;
      }
    }
    if (!spot) {
      const anchor = new Object3D();
      anchor.name = 'Player job marker · ' + id;
      anchor.matrixAutoUpdate = false;
      anchor.rotation.x = -Math.PI / 2;
      anchor.scale.set(radius, radius, 1);
      if (!this.layer.parent) this.scene.add(this.layer);
      this.layer.add(anchor);
      spot = { anchor, color: ready, frame: this.frame, flash: 0, source: origin.clone() };
      this.spots.set(id, spot);
    }
    spot.frame = this.frame;
    spot.source.copy(origin);
    spot.anchor.position.set(p.x, (this.floor?.(p.x,p.z) ?? 0) + .065, p.z);
    spot.anchor.visible = true;
    spot.color = spot.flash > 0 ? done : ready;
    return p;
  }

  mark(id: string, complete = false) {
    const spot = this.spots.get(id);
    if (!spot) return;
    spot.color = complete ? done : working;
    if (complete) spot.flash = .22;
  }

  finish() {
    if (!this.spots.size) {
      if (this.batch) this.batch.count = 0;
      return;
    }
    // Keep named anchors for targeting and submit all floor circles together.
    if (!this.batch || this.batch.instanceMatrix.count < this.spots.size) {
      this.batch?.removeFromParent();
      this.batch?.dispose();
      this.batch = new InstancedMesh(geometry, material, Math.max(16, this.spots.size * 2));
      this.batch.frustumCulled = false;
      // Equipment glow is transparent. Draw the ring after it, with depth testing against furniture.
      this.batch.renderOrder = 2;
      this.batch.raycast = () => {};
      this.layer.add(this.batch);
    }
    let count = 0;
    for (const spot of this.spots.values()) {
      if (spot.frame !== this.frame && spot.flash <= 0) spot.anchor.visible = false;
      if (!spot.anchor.visible) continue;
      spot.anchor.updateMatrix();
      this.batch.setMatrixAt(count, spot.anchor.matrix);
      this.batch.setColorAt(count++, spot.color);
    }
    this.batch.count = count;
    this.batch.instanceMatrix.needsUpdate = true;
    if (this.batch.instanceColor) this.batch.instanceColor.needsUpdate = true;
  }
}
