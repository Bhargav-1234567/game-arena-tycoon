import * as THREE from 'three';
import { VR_BAY_SIZE, vrBaySlot, type VRLayout } from '../data/VRRoom.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';
import type { SolidObstacle } from './CollisionSystem.ts';

export function vrWingWalls(count: number, layout: VRLayout = false): SolidObstacle[] {
  if (!layout) return [];
  const legacy = layout === true;
  const slots = Array.from({ length: count }, (_, index) => vrBaySlot(index, layout));
  const claimed = new Set(slots.map(({ gridX, gridZ }) => `${gridX},${gridZ}`));
  const walls: SolidObstacle[] = [];
  const wall = (minX: number, maxX: number, minZ: number, maxZ: number) =>
    walls.push({ id: `vr-wing-wall-${walls.length}`, type: 'wall', minX, maxX, minZ, maxZ });
  for (const [index, { gridX: x, gridZ: z }] of slots.entries()) {
    const edge = VR_BAY_SIZE, endX = x + edge, endZ = z + edge;
    if (!claimed.has(`${x - edge},${z}`)) wall(x - .055, x + .055, z, endZ);
    if (!claimed.has(`${x + edge},${z}`)) {
      if (index === 0 && !legacy) wall(endX - .055, endX + .055, z, endZ - 1.8);
      else wall(endX - .055, endX + .055, z, endZ);
    }
    if (!claimed.has(`${x},${z - edge}`)) wall(x, endX, z - .055, z + .055);
    if (!claimed.has(`${x},${z + edge}`)) {
      if (index === 0 && legacy) {
        wall(x, x + 1.15, endZ - .055, endZ + .055);
        wall(endX - 1.15, endX, endZ - .055, endZ + .055);
      } else wall(x, endX, endZ - .055, endZ + .055);
    }
  }
  return walls;
}

export class VRWing {
  readonly group = new THREE.Group();
  private count = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'VR Wing';
    scene.add(this.group);
  }

  update(count: number, walls: SolidObstacle[], layout: VRLayout = false): void {
    if (!layout) count = 0;
    const legacy = layout === true;
    if (this.count === count) return;
    const materials = new Set<THREE.Material>();
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      materials.add(node.material);
    });
    this.group.clear();
    for (const material of materials) {
      if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
    this.count = count;
    if (!count) return;
    const frame = new THREE.MeshStandardMaterial({ color: 0x272b42, roughness: .72 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x96a9cf, transparent: true, opacity: .12, depthWrite: false });
    const cladding = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
    const timber = new THREE.MeshStandardMaterial({ color: 0xb47542, roughness: .7 });
    const glow = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
    const cyan = new THREE.MeshBasicMaterial({ color: 0x59dbe7 });
    const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = !material.transparent;
      this.group.add(mesh);
    };
    for (const wall of walls) {
      const w = wall.maxX - wall.minX, d = wall.maxZ - wall.minZ;
      const x = (wall.minX + wall.maxX) / 2, z = (wall.minZ + wall.maxZ) / 2;
      const horizontal = w > d;
      box(cladding, w, .47, d, x, .235, z);
      box(timber, horizontal ? w : .145, .045, horizontal ? .145 : d, x, .478, z);
      box(glass, horizontal ? w : .035, .87, horizontal ? .035 : d, x, .93, z);
      box(glow, horizontal ? w : .128, .019, horizontal ? .128 : d, x, .12, z);
    }
    const first = vrBaySlot(0, layout), doorX = first.gridX + (legacy ? 2 : 4), doorZ = first.gridZ + (legacy ? 4 : 3.1);
    for (const side of [-1, 1]) {
      box(frame, .14, 2.24, .14, doorX + (legacy ? side * .93 : 0), 1.12, doorZ + (legacy ? 0 : side * .93));
    }
    box(frame, legacy ? 1.99 : .22, .29, legacy ? .22 : 1.99, doorX, 2.15, doorZ);
    box(cyan, legacy ? 1.71 : .16, .026, legacy ? .16 : 1.71, doorX, .023, doorZ);
    const sign = loungeArtwork(1.82, .24, (ctx, aspect) => {
      ctx.fillStyle = '#b9faff';
      ctx.font = '900 205px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, aspect, 'VR WING', 256, 256, 460);
    });
    sign.position.set(doorX + (legacy ? 0 : .114), 2.15, doorZ + (legacy ? .114 : 0));
    sign.rotation.y = legacy ? 0 : Math.PI / 2;
    this.group.add(sign);
    const poster = loungeArtwork(.95, .78, (ctx, aspect) => {
      ctx.fillStyle = '#18243b'; ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#b991ff'; ctx.lineWidth = 20;
      ctx.beginPath(); ctx.arc(256, 204, 105, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#bafaff'; ctx.font = '900 82px system-ui'; ctx.textAlign = 'center';
      drawFittedText(ctx, aspect, 'VR', 256, 230, 460); ctx.font = '700 49px system-ui'; drawFittedText(ctx, aspect, 'ZONE SIM CLUB', 256, 405, 460);
    });
    poster.position.set(first.gridX + .081, 1.1, first.gridZ + 1.75);
    poster.rotation.y = Math.PI / 2;
    this.group.add(poster);
    box(frame, .18, .105, .78, first.gridX + .12, 1.55, first.gridZ + 1.76);
    box(cyan, .11, .043, .65, first.gridX + .16, 1.483, first.gridZ + 1.76);
    const light = new THREE.PointLight(0x9d92ff, 2.4, 5);
    light.position.set(first.gridX + .55, 1.46, first.gridZ + 1.76);
    this.group.add(light);
  }
}
