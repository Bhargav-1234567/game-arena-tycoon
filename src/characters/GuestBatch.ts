import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { squareOutfit } from './CharacterStyle.ts';

type Skin = NonNullable<ReturnType<typeof squareOutfit>>;
interface Entry { skin: Skin; group: THREE.Group; tile: number; frame: number; start: number; count: number }
const PAGE_SIZE = 16;
const SIDE = 4;

// Preserve each 256px face tile and its white margin. CanvasTexture flips Y.
export class FaceAtlas {
  private readonly tiles = new Map<THREE.Texture, number>();
  private context?: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture | null = null;

  slot(map: THREE.Texture): number {
    const cached = this.tiles.get(map);
    if (cached !== undefined) return cached;
    const tile = this.tiles.size;
    if (tile >= SIDE * SIDE || map.image.width !== 256 || map.image.height !== 256) return -1;
    if (!this.context) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256 * SIDE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return -1;
      this.context = ctx;
      this.texture = new THREE.CanvasTexture(canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
    }
    this.context.drawImage(map.image, tile % SIDE * 256, (SIDE - 1 - Math.floor(tile / SIDE)) * 256);
    this.texture!.needsUpdate = true;
    this.tiles.set(map, tile);
    return tile;
  }
}

// Combined geometry uses world-space bone transforms from the existing rigs.
// Only the combined buffers belong to the page, never the source animations.
class Page {
  readonly entries: Entry[] = [];
  dirty = true;
  private mask = -1;
  private indices?: Uint16Array | Uint32Array;
  private mesh?: THREE.SkinnedMesh;

  rebuild(parent: THREE.Group, material: THREE.MeshStandardMaterial): void {
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.skeleton.dispose();
    this.mesh = undefined;
    this.indices = undefined;
    this.dirty = false;
    this.mask = -1;
    if (this.entries.length < 2) return;
    const geometry = mergeGeometries(this.entries.map(e => e.skin.geometry));
    if (!geometry) return;
    const bones: THREE.Bone[] = [], inverses: THREE.Matrix4[] = [];
    const { skinIndex, uv } = geometry.attributes;
    let vertex = 0, start = 0;
    for (const entry of this.entries) {
      const { skin, tile } = entry;
      entry.start = start;
      entry.count = skin.geometry.index!.count;
      start += entry.count;
      const end = vertex + skin.geometry.attributes.position.count;
      const u = tile % SIDE, v = Math.floor(tile / SIDE);
      for (; vertex < end; vertex++) {
        skinIndex.setXYZW(vertex, skinIndex.getX(vertex) + bones.length,
          skinIndex.getY(vertex) + bones.length, 0, 0);
        if (material.map) uv.setXY(vertex, (u + uv.getX(vertex)) / SIDE, (v + uv.getY(vertex)) / SIDE);
      }
      bones.push(...skin.skeleton.bones);
      inverses.push(...skin.skeleton.boneInverses);
    }
    this.indices = geometry.index!.array.slice() as Uint16Array | Uint32Array;
    geometry.index!.setUsage(THREE.DynamicDrawUsage);
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    mesh.name = 'Guest batch';
    parent.add(mesh);
    this.mesh = mesh;
  }

  prepare(hidden: Skin[]): void {
    if (!this.mesh) return;
    let mask = 0;
    for (let i = 0; i < this.entries.length; i++) {
      const { group, skin } = this.entries[i];
      if (!group.visible || !skin.parent?.visible || !skin.visible) continue;
      mask |= 1 << i;
      hidden.push(skin);
      skin.visible = false;
    }
    if (mask === this.mask) return;
    this.mask = mask;
    this.mesh.visible = mask !== 0;
    if (!mask) return;
    // Update only when a guest crosses the visibility boundary.
    const geometry = this.mesh.geometry, index = geometry.index!;
    let count = 0;
    for (let i = 0; i < this.entries.length; i++) {
      if (!(mask & (1 << i))) continue;
      const e = this.entries[i];
      index.array.set(this.indices!.subarray(e.start, e.start + e.count), count);
      count += e.count;
    }
    geometry.setDrawRange(0, count);
    index.needsUpdate = true;
  }
}

export class GuestBatch {
  private readonly group = new THREE.Group();
  private atlas = new FaceAtlas();
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 });
  private readonly pages: Page[] = [];
  private readonly members = new Map<Skin, Entry>();
  private readonly hidden: Skin[] = [];
  private frame = 0;

  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.visible = false;
    scene.add(this.group);
  }

  unloadVisual(): void {
    this.render([], () => {});
    this.material.map = null;
    this.atlas.texture?.dispose();
    this.atlas = new FaceAtlas();
  }

  render(guests: Iterable<{ group: THREE.Group }>, draw: () => void): void {
    this.frame++;
    for (const { group } of guests) {
      if (group.parent !== this.scene) continue;
      const skin = squareOutfit(group);
      if (!skin) continue;
      const existing = this.members.get(skin);
      if (existing) { existing.frame = this.frame; continue; }
      if (!group.visible) continue;
      const map = skin.material.map;
      if (!map) continue;
      const tile = this.atlas.slot(map);
      if (tile < 0) continue;
      this.material.map = this.atlas.texture;
      let page = this.pages.find(p => p.entries.length < PAGE_SIZE);
      if (!page) { page = new Page(); this.pages.push(page); }
      const entry = { group, skin, tile, frame: this.frame, start: 0, count: 0 };
      this.members.set(skin, entry);
      page.entries.push(entry);
      page.dirty = true;
    }
    try {
      for (let i = this.pages.length - 1; i >= 0; i--) {
        const page = this.pages[i];
        for (let j = page.entries.length - 1; j >= 0; j--) {
          const e = page.entries[j];
          if (e.frame === this.frame) continue;
          this.members.delete(e.skin);
          page.entries.splice(j, 1);
          page.dirty = true;
        }
        if (page.dirty) page.rebuild(this.group, this.material);
        if (!page.entries.length) this.pages.splice(i, 1);
        else page.prepare(this.hidden);
      }
      this.group.visible = true;
      draw();
    } finally {
      this.group.visible = false;
      for (const skin of this.hidden) skin.visible = true;
      this.hidden.length = 0;
    }
  }
}
