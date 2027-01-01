import { ActionCircles, actionDistanceSquared } from './ActionCircles.ts';
import { SHOW_PROGRESS_BARS } from '../data/Presentation.ts';
import { SoundManager } from '../services/SoundManager.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import type { EconomySystem } from './EconomySystem.ts';

export interface PurchasePad {
  id: string;
  label: string;
  icon: string;
  price: number;
  x: number;
  z: number;
  size: number;
  fixedUtility?: boolean;
  waterLoad?: number;
  complete: () => Promise<void> | void;
}

function padSurface(pad: PurchasePad, arena: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const c = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pad.size, pad.size),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  // Arena pads also use fixed payment handling, but the entrance runner rises to .030.
  mesh.position.set(pad.x, arena ? .05 : pad.fixedUtility ? .012 : .045, pad.z);
  // A single additive mesh for all four luminous corner posts.
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.004, .022, .34, 5),
    new THREE.MeshBasicMaterial({ color: 0x61ffff, transparent: true, opacity: .68,
      blending: THREE.AdditiveBlending, depthWrite: false }), 4);
  const corner = pad.size * .445;
  for (let i = 0; i < 4; i++) {
    posts.setMatrixAt(i, new THREE.Matrix4().makeRotationX(Math.PI / 2)
      .setPosition(i & 1 ? corner : -corner, i & 2 ? corner : -corner, .17));
  }
  mesh.add(posts);
  let last = -1;
  function draw(paid: number) {
    if (paid === last) return;
    last = paid;
    c.clearRect(0, 0, 384, 384);
    c.beginPath();
    c.roundRect(14, 14, 356, 356, 25);
    c.fillStyle = 'rgba(17,48,56,.78)';
    c.fill();
    c.shadowColor = '#00efff';
    c.shadowBlur = 16;
    c.strokeStyle = '#74ffff';
    c.lineWidth = 8;
    c.setLineDash([30, 10]);
    c.stroke();
    c.setLineDash([]);
    for (const x of [22, 362]) for (const y of [22, 362]) {
      c.fillStyle = '#efffff';
      c.fillRect(x - 5, y - 5, 10, 10);
    }
    c.shadowBlur = 0;
    c.textAlign = 'center';
    c.font = 'bold 68px system-ui';
    c.fillStyle = '#fff';
    c.filter = 'brightness(0) invert(1)';
    c.fillText(pad.icon, 192, 106);
    c.filter = 'none';
    c.font = '900 39px system-ui';
    c.fillText(pad.label, 192, 155, 316);
    c.fillStyle = '#ffe548';
    c.font = '900 62px system-ui';
    c.fillText('$' + Math.ceil(pad.price - paid), 192, 225);
    if (SHOW_PROGRESS_BARS) {
      c.beginPath();
      c.roundRect(45, 250, 294, 40, 20);
      c.fillStyle = '#183338';
      c.fill();
      c.strokeStyle = '#def6f6';
      c.lineWidth = 4;
      c.stroke();
      c.beginPath();
      c.roundRect(51, 256, 282 * paid / pad.price, 28, 14);
      c.fillStyle = '#64ff99';
      c.fill();
    }
    c.fillStyle = '#fff';
    c.font = 'bold 31px system-ui';
    c.fillText('$' + Math.floor(paid) + ' / $' + pad.price, 192, SHOW_PROGRESS_BARS ? 335 : 292, 305);
    texture.needsUpdate = true;
  }
  return { mesh, draw, dispose() {
    mesh.removeFromParent();
    posts.dispose();
    posts.geometry.dispose();
    posts.material.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
    texture.dispose();
  } };
}

export class PhysicalCash {
  private readonly scene: THREE.Scene;
  private readonly economy: EconomySystem;
  private readonly surfaces = new Map<string, ReturnType<typeof padSurface>>();
  private readonly piles: THREE.InstancedMesh;
  private readonly carried: THREE.InstancedMesh;
  private readonly transform = new THREE.Matrix4();
  private readonly positions = new Map<string, THREE.Vector3>();
  private readonly back = new THREE.Vector3();
  private dirty = true;
  private readonly flights: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number }[] = [];
  onCollected?: (id: string) => void;
  onBuilt?: (pad: PurchasePad) => void;
  onApproachPad?: (pad: PurchasePad) => void;
  get trainingPads(): readonly PurchasePad[] { return this.pads; }
  private pads: PurchasePad[] = [];
  private readonly approaches = new Map<string, THREE.Vector3>();
  private gestureTime = 0;
  private gesture?: 'Collect' | 'Spend';
  get handAction() { return this.gestureTime > 0 ? this.gesture : undefined; }
  get handSecondsLeft() { return Math.max(0, this.gestureTime); }
  private active = '';
  private spentPad?: PurchasePad;
  private time = 0;
  private busy = false;
  private cooldown = 0;
  private readonly collectionPlans = new Map<string, { amount: number; stacks: number }>();

  private readonly onlyPile?: string;
  private readonly ownFrame: boolean;
  readonly circles: ActionCircles;
  constructor(scene: THREE.Scene, economy: EconomySystem, onlyPile?: string,
    circles?: ActionCircles) {
    this.ownFrame = !circles;
    this.circles = circles ?? new ActionCircles(scene);
    this.onlyPile = onlyPile;
    this.scene = scene;
    this.economy = economy;
    const parts = [[.39,.096,.21,0x74ce34],[.088,.103,.22,0xffdc50]].map(([w,h,d,color]) => {
      const box = new THREE.BoxGeometry(w, h, d);
      const tint = new THREE.Color(color);
      const colors = new THREE.BufferAttribute(new Float32Array(box.attributes.position.count * 3), 3);
      for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
      box.setAttribute('color', colors);
      return box;
    });
    const geometry = mergeGeometries(parts);
    const material = new THREE.MeshStandardMaterial({ vertexColors: true });
    this.piles = new THREE.InstancedMesh(geometry, material, 7 * 256);
    this.carried = new THREE.InstancedMesh(geometry, material, 7);
    this.piles.count = this.carried.count = 0;
    this.piles.frustumCulled = false;
    this.carried.position.set(0, .77, -.25);
    for (let i = 0; i < 7; i++) this.carried.setMatrixAt(i, this.transform.makeTranslation(0, i * .099, 0));
    this.carried.frustumCulled = false;
    scene.add(this.piles);
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      scene.add(mesh);
      this.flights.push({ mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 });
    }
  }

  showBundle(show: boolean) { this.carried.visible = show; }

  dispose(): void {
    this.circles.clear();
    this.setPads([]);
    this.carried.removeFromParent();
    this.piles.removeFromParent();
    this.carried.dispose();
    this.piles.dispose();
    this.piles.geometry.dispose();
    const materials = this.piles.material;
    for (const material of Array.isArray(materials) ? materials : [materials]) material.dispose();
    for (const flight of this.flights) flight.mesh.removeFromParent();
  }

  expansionPoint(): THREE.Vector3 | undefined {
    const pad = this.pads.find(p => p.id.startsWith('expand_'));
    return pad && new THREE.Vector3(pad.x, 0, pad.z);
  }

  setPads(pads: PurchasePad[]) {
    this.positions.clear();
    this.dirty = true;
    this.pads = pads;
    this.circles.pads = pads;
    for (const [id, surface] of this.surfaces) {
      const pad = pads.find(p => p.id === id);
      if (pad && surface.mesh.position.x === pad.x && surface.mesh.position.z === pad.z) continue;
      surface.dispose();
      this.surfaces.delete(id);
    }
    for (const pad of pads) {
      if (this.surfaces.has(pad.id)) continue;
      const surface = padSurface(pad, this.onlyPile === 'arena');
      surface.draw(this.economy.deposits[pad.id] ?? 0);
      this.scene.add(surface.mesh);
      this.surfaces.set(pad.id, surface);
    }
  }

  private bundleCount(amount: number): number {
    return amount <= 0 ? 0 : Math.min(7, Math.ceil(Math.log2(1 + amount / 20)));
  }

  private pileCount(id: string): number {
    const amount = this.economy.piles[id] ?? 0;
    const plan = this.collectionPlans.get(id);
    if (amount <= 0) { this.collectionPlans.delete(id); return 0; }
    if (plan?.amount === amount) return plan.stacks;
    // New revenue or an operating-expense deduction changes this pile's value.
    this.collectionPlans.delete(id);
    return this.bundleCount(amount) + (id.startsWith('vip-') ? 2 : 0);
  }

  private readonly counts = new Map<string, number>();

  private fly(from: THREE.Vector3, to: THREE.Vector3) {
    const flight = this.flights.find(f => f.t >= 1);
    if (!flight) return;
    flight.from.copy(from);
    flight.to.copy(to);
    flight.mesh.position.copy(from);
    flight.t = 0;
    flight.mesh.visible = true;
  }

  collectBundle(id: string, save: () => boolean, effect?: { point: THREE.Vector3; target: THREE.Vector3 }): number {
    if (this.onlyPile && this.onlyPile !== id) return 0;
    const stacks = this.pileCount(id);
    if (!stacks) return 0;
    const amount = this.economy.piles[id];
    const collected = this.economy.collect(id, save, Math.ceil(amount / stacks));
    if (!collected) return 0;

    const remaining = this.economy.piles[id] ?? 0;
    if (remaining > 0 && remaining === amount - collected && stacks > 1) {
      this.collectionPlans.set(id, { amount: remaining, stacks: stacks - 1 });
    } else {
      this.collectionPlans.delete(id);
    }
    if (effect) {
      const top = (this.positions.get(id) ?? effect.point).clone().setY(.09 + (stacks - 1) * .099);
      this.fly(top, effect.target);
      SoundManager.getInstance().playCash();
    }
    this.dirty = true;
    return collected;
  }

  update(dt: number, player: THREE.Group, enabled: boolean, moving: boolean,
    point: (id: string) => THREE.Vector3, save: () => boolean, report: (message: string) => void, operationSpeed = 1) {
    const economy = this.economy;
    if (this.ownFrame) this.circles.begin(dt);
    const workTime = dt * operationSpeed;
    this.gestureTime -= workTime;
    if (!this.carried.parent) player.add(this.carried);
    this.carried.count = this.bundleCount(economy.cash);
    for (const f of this.flights) {
      if (f.t >= 1) continue;
      f.t = Math.min(1, f.t + dt * 2.5);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(Math.PI * f.t) * .75;
      f.mesh.rotation.y = f.t * Math.PI;
      f.mesh.visible = f.t < 1;
    }
    this.cooldown -= workTime;
    for (const id of this.collectionPlans.keys()) if (!economy.piles[id]) this.collectionPlans.delete(id);
    let size = 0;
    for (const id in economy.piles) {
      if (this.onlyPile && this.onlyPile !== id) continue;
      let pos = this.positions.get(id);
      if (!pos) {
        pos = point(id).clone();
        pos.y = .09;
        this.positions.set(id, pos);
        this.dirty = true;
      }
      if (economy.piles[id] > 0 && enabled && !this.busy && this.cooldown <= 0 &&
        this.flights.some(flight => flight.t >= 1) && actionDistanceSquared(pos, player.position) < .95 ** 2) {
        const collected = this.collectBundle(id, save, { point: pos, target: this.carried.getWorldPosition(this.back) });
        if (collected) {
          this.gesture = 'Collect';
          this.gestureTime = .33;
          this.onCollected?.(id);
        } else report('Cash collection could not be saved.');
        this.cooldown = .25;
      }
      const count = this.pileCount(id);
      if (count !== this.counts.get(id)) this.dirty = true;
      size += count;
    }
    if (this.dirty || this.piles.count !== size) {
      this.counts.clear();
      let index = 0;
      for (const id in economy.piles) {
        if (this.onlyPile && this.onlyPile !== id) continue;
        const pos = this.positions.get(id)!;
        const royal = id.startsWith('vip-');
        const count = this.pileCount(id);
        // Instance tint multiplies the green banknote vertex colors.
        const tint = royal ? new THREE.Color(5.6, .95, 1.5) : new THREE.Color(0xffffff);
        this.counts.set(id, count);
        for (let i = 0; i < count && index < this.piles.instanceMatrix.count; i++) {
          this.piles.setColorAt(index, tint);
          const scale = royal ? 1.28 : 1;
          this.piles.setMatrixAt(index++, this.transform.makeScale(scale, 1, scale).setPosition(pos.x, pos.y + i * .099, pos.z));
        }
      }
      this.piles.count = index;
      this.piles.instanceMatrix.needsUpdate = true;
      if (this.piles.instanceColor) this.piles.instanceColor.needsUpdate = true;
      this.dirty = false;
    }
    this.approaches.clear();
    for (const pad of this.pads) {
      const d = pad.size / 2 + .36;
      const approach = this.circles.place('buy-' + pad.id, new THREE.Vector3(pad.x,0,pad.z), d, d + .27);
      if (approach) this.approaches.set(pad.id, approach);
    }
    this.circles.finish();
    const onApproach = (id: string) => {
      const p = this.approaches.get(id);
      return p && actionDistanceSquared(p, player.position) < .29 ** 2;
    };
    if (this.spentPad) {
      const { x, z, size } = this.spentPad;
      if (onApproach(this.spentPad.id) || Math.max(Math.abs(player.position.x - x), Math.abs(player.position.z - z)) <= size / 2) return;
      this.spentPad = undefined;
    }
    const pad = enabled && !moving && !this.busy && this.handAction !== 'Collect' && this.pads.find(p => onApproach(p.id) ||
      Math.abs(player.position.x - p.x) < p.size * .46 && Math.abs(player.position.z - p.z) < p.size * .46);
    if (!pad || this.active !== pad.id) {
      if (pad) this.onApproachPad?.(pad);
      this.active = pad ? pad.id : '';
      this.time = 0;
      return;
    }
    this.circles.mark('buy-' + pad.id);
    this.time += workTime;
    if (this.time < .6) return;
    this.time = .48;
    if ((economy.deposits[pad.id] ?? 0) < pad.price) {
      if (economy.cash <= 0) return;
      if (!this.flights.some(flight => flight.t >= 1)) return;
      if (!economy.deposit(pad.id, pad.price, Math.ceil(pad.price / 18), save)) {
        report('Payment could not be saved.');
        this.time = -2;
        return;
      }
      this.gesture = 'Spend';
      this.gestureTime = .24;
      SoundManager.getInstance().playEvent('cashSpend');
      this.surfaces.get(pad.id)!.draw(economy.deposits[pad.id]);
      this.fly(this.carried.getWorldPosition(this.back), new THREE.Vector3(pad.x, .12, pad.z));
    }
    if (economy.deposits[pad.id] !== pad.price) return;
    this.busy = true;
    void Promise.resolve().then(pad.complete).then(() => {
      this.circles.mark('buy-' + pad.id, true);
      this.onBuilt?.(pad);
      SoundManager.getInstance().playPlacement();
      if (pad.fixedUtility) this.spentPad = pad;
    }).catch((error: Error) => {
      report(error.message);
      this.time = -2;
    }).finally(() => { this.busy = false; });
  }
}
