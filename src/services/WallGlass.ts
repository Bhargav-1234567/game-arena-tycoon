import * as THREE from 'three';

import { GLASS_WALL_CONFIG as finish, USE_LEGACY_GLASS } from '../data/GlassWallConfig.ts';

// Bake one pane in sRGB. Reflections brighten the surface without exposing the room behind it.
const size = 256;
function panePixels(): Uint8Array<ArrayBuffer> {
  const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const top = rgb(finish.topColor), bottom = rgb(finish.bottomColor);
  const reflection = rgb(finish.reflectionColor), seam = rgb('#34343F');
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const axis = finish.pattern === 'vertical' ? u : v;
      const slope = finish.pattern === 'diagonal' ? u : 0;
      const wide = axis - .86 * slope, thin = axis - .72 * slope;
      const bevel = x === 7 || x === 8 || y === size - 6 || y === size - 7;
      const strength = bevel ? 1 : finish.pattern === 'none' ? 0
        : wide > .36 && wide < .57 ? .55 : thin > .19 && thin < .26 ? .35 : 0;
      const i = (y * size + x) * 4;
      for (let c = 0; c < 3; c++) {
        const base = bottom[c] + (top[c] - bottom[c]) * v;
        data[i + c] = x < 3 || x >= size - 3 ? seam[c]
          : Math.round(base + (reflection[c] - base) * strength * finish.reflectionOpacity);
      }
      data[i + 3] = 255;
    }
  }
  return data;
}

function smokedPixels(): Uint8Array<ArrayBuffer> {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / (size - 1);
    const tint = .18 + .52 * v + .28 * v ** 6 + .13 * Math.exp(-v * 15);
    const etch = y === 110 || (y >= 114 && y <= 116);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const edge = Math.min(u, 1 - u);
      const bevel = .2 * Math.exp(-edge * 72);
      const light = bevel + (etch ? .21 : 0) + (x === 2 || x === size - 3 ? .38 : 0);
      const i = (y * size + x) * 4;
      data[i] = 7 + tint * 45 + light * 110;
      data[i + 1] = 26 + tint * 98 + light * 128;
      data[i + 2] = 49 + tint * 96 + light * 134;
      if (edge < .006) data.set([11, 31, 45], i);
      data[i + 3] = 255;
    }
  }
  return data;
}

let pixels: Uint8Array<ArrayBuffer> | undefined;

/** Share pixel data but let each scene dispose its own material and texture. */
export function wallGlass(legacy: 'fps' | THREE.Material | undefined = undefined): THREE.Material {
  if (USE_LEGACY_GLASS && legacy !== 'fps') {
    return legacy ?? new THREE.MeshStandardMaterial({
      color: 0x96a9cf, transparent: true, opacity: .12, depthWrite: false,
    });
  }
  const map = new THREE.DataTexture(pixels ??= USE_LEGACY_GLASS ? smokedPixels() : panePixels(), size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  if (USE_LEGACY_GLASS) return new THREE.MeshBasicMaterial({ map });
  return new THREE.MeshBasicMaterial({ map, transparent: finish.transparent, opacity: finish.opacity,
    depthWrite: !finish.transparent, toneMapped: false });
}

export function glassPanel(material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  const panes = Math.max(1, Math.round(Math.max(w, d) / (USE_LEGACY_GLASS ? 1.65 : h * .8)));
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * panes);
  return mesh;
}
