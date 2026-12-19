import * as THREE from 'three';
import { LOBBY_PORTALS, loungeRooms, SERVICE_ROOM_ENTRY_WALL_HEIGHT, type WorldBounds } from '../data/world-layout.ts';

interface Lamp { x: number; z: number; angle: number; height: number; color: number; }

// Static luminaires and soft light spill. Instancing keeps the cost independent
// of fixture count without adding point lights, shadows or a bloom render pass.
export class LoungeLighting {
  readonly group = new THREE.Group();
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly plane = new THREE.PlaneGeometry(1, 1);
  private readonly housing = new THREE.MeshStandardMaterial({ color: 0x778792, metalness: .45, roughness: .38 });
  private readonly dark = new THREE.MeshStandardMaterial({ color: 0x263540, roughness: .65 });
  private readonly emitter = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  private readonly halo: THREE.MeshBasicMaterial;
  private readonly spill: THREE.MeshBasicMaterial;
  private period?: 'day' | 'evening' | 'night';

  constructor() {
    this.group.name = 'Lounge wall lamps and neon';
    const size = 64, data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const radius = ((x + .5 - size / 2) / (size / 2)) ** 2 + ((y + .5 - size / 2) / (size / 2)) ** 2;
      const index = (y * size + x) * 4;
      data.set([255, 255, 255, Math.round(255 * Math.max(0, Math.exp(-4 * radius) - Math.exp(-4)) / (1 - Math.exp(-4)))], index);
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const glow = () => new THREE.MeshBasicMaterial({
      map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.halo = glow();
    this.spill = glow();
    this.setLighting('day');
  }

  setLighting(period: 'day' | 'evening' | 'night'): void {
    if (period === this.period) return;
    this.period = period;
    this.halo.opacity = period === 'day' ? .18 : period === 'evening' ? .5 : .7;
    this.spill.opacity = period === 'day' ? .035 : period === 'evening' ? .11 : .16;
  }

  rebuild(bounds: WorldBounds, zoned = true): void {
    for (const child of this.group.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    this.group.clear();
    const lamps: Lamp[] = [];
    const { minX, maxX, minZ, maxZ } = bounds;
    const row = (start: number, end: number, fixed: number, angle: number) => {
      const count = Math.max(1, Math.floor((end - start) / 4.8));
      for (let i = 0; i < count; i++) {
        const position = start + (i + .5) * (end - start) / count;
        lamps.push({ x: angle ? fixed : position, z: angle ? position : fixed,
          angle, height: SERVICE_ROOM_ENTRY_WALL_HEIGHT - .12,
          color: i % 3 === 0 ? 0xffbfe6 : i % 3 === 1 ? 0x91e8ff : 0xe4d4ff });
      }
    };
    row(minX + .8, maxX - .8, minZ + .23, 0);
    row(minZ + .8, maxZ - .8, minX + .23, Math.PI / 2);
    for (const portal of zoned ? [...LOBBY_PORTALS, ...loungeRooms(bounds).portals] : []) {
      if (portal.x < minX || portal.x > maxX || portal.z < minZ || portal.z > maxZ) continue;
      lamps.push({ x: portal.x, z: portal.z, angle: portal.axis === 'x' ? Math.PI / 2 : 0,
        height: 2.63, color: 0x9ceaff });
    }
    const transform = new THREE.Object3D(), matrix = new THREE.Matrix4(), color = new THREE.Color();
    const batch = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number,
      place: (index: number) => void) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.name = 'Static light fixtures';
      for (let i = 0; i < count; i++) {
        transform.position.set(0, 0, 0);
        transform.rotation.set(0, 0, 0);
        transform.scale.set(1, 1, 1);
        place(i);
        transform.updateMatrix();
        const lamp = lamps[Math.floor(i * lamps.length / count)];
        matrix.makeRotationY(lamp.angle);
        matrix.setPosition(lamp.x, 0, lamp.z);
        mesh.setMatrixAt(i, matrix.clone().multiply(transform.matrix));
        mesh.setColorAt(i, color);
      }
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    };
    const box = (material: THREE.Material, width: number, height: number, depth: number, y: number, z: number, tint: number) =>
      batch(this.box, material, lamps.length, i => {
        transform.position.set(0, lamps[i].height + y, z);
        transform.scale.set(width, height, depth);
        color.setHex(tint);
      });
    box(this.dark, 1.85, .19, .14, 0, -.035, 0xffffff);
    box(this.housing, 1.77, .14, .2, -.025, .035, 0xffffff);
    box(this.emitter, 1.61, .055, .225, -.06, .055, 0xffedce);
    // Colored end strips have white cores and a soft colored halo.
    batch(this.box, this.emitter, lamps.length * 2, i => {
      const lamp = lamps[Math.floor(i / 2)];
      transform.position.set(i % 2 ? .94 : -.94, lamp.height - .2, .04);
      transform.scale.set(.032, .33, .045);
      color.setHex(lamp.color);
    });
    batch(this.plane, this.halo, lamps.length, i => {
      transform.position.set(0, lamps[i].height - .07, .19);
      transform.scale.set(2.5, .7, 1);
      color.setHex(0xffedcf);
    });
    batch(this.plane, this.halo, lamps.length * 2, i => {
      const lamp = lamps[Math.floor(i / 2)];
      transform.position.set(i % 2 ? .94 : -.94, lamp.height - .2, .09);
      transform.scale.set(.32, .7, 1);
      color.setHex(lamp.color);
    });
    // Short wall washes stay above the poster cases.
    batch(this.plane, this.spill, lamps.length, i => {
      transform.position.set(0, lamps[i].height - .23, .01);
      transform.scale.set(2.5, .7, 1);
      color.setHex(lamps[i].color);
    });
    this.setLighting(this.period ?? 'day');
  }
}
