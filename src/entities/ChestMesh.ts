import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ChestKind } from '../data/PremiumStore.ts';

const palettes = [
  { shell: 0x185fc8, trim: 0xb3d6ff, band: 0x344f8a, light: 0x55efff },
  { shell: 0x7729ca, trim: 0xe3c4ff, band: 0x56318e, light: 0xff82fc },
  { shell: 0xb52626, trim: 0xffc237, band: 0xad511a, light: 0xffed81 },
];

// Bake the separate pieces into one draw per moving section.
function section() {
  const pieces: THREE.BufferGeometry[] = [];
  function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, radius = .04, angle = 0) {
    const geometry = new RoundedBoxGeometry(w, h, d, 1, radius);
    geometry.rotateZ(angle).translate(x, y, z);
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(geometry);
  }
  function build(material: THREE.Material) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
    pieces.forEach(piece => piece.dispose());
    return mesh;
  }
  return { box, build };
}

export function createChestMesh(kind: ChestKind, index: number) {
  const { shell, trim, band, light } = palettes[index];
  const dark = 0x101739;
  const body = section();
  const lid = section();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .14 });
  const root = new THREE.Group();
  const hinge = new THREE.Group();
  hinge.position.set(0, .2, -.88);
  // The rim and inner floor remain visible when the lid swings back.
  body.box(shell, 0, -.49, 0, 3.2, 1.26, 1.76, .14);
  body.box(dark, 0, .145, 0, 3.06, .06, 1.62);
  body.box(light, 0, .175, 0, 2.68, .025, 1.28);
  body.box(band, 0, -1.06, 0, 3.34, .19, 1.87);
  body.box(trim, 0, .09, 0, 3.35, .19, 1.91);
  body.box(light, 0, -.06, 0, 3.27, .065, 1.85);
  body.box(light, 0, -.89, 0, 3.27, .06, 1.85);
  lid.box(shell, 0, .38, .88, 3.2, .76, 1.76, .24);
  lid.box(trim, 0, .06, .88, 3.34, .13, 1.9);
  lid.box(dark, 0, .005, .88, 2.95, .035, 1.54);
  lid.box(light, 0, .735, .88, 2.3, .06, 1.24, .025);
  for (const side of [-1, 1]) {
    const x = side * 1.28;
    body.box(band, x, -.48, 0, .35, 1.04, 1.85);
    body.box(trim, x, -.49, 0, .23, 1.16, 1.94);
    body.box(trim, x, -1.08, 0, .49, .25, 2.01);
    body.box(dark, x, -.52, .978, .11, .11, .04);
    lid.box(band, x, .39, .88, .4, .82, 1.82, .19);
    lid.box(trim, x, .4, .88, .28, .88, 1.92, .135);
    lid.box(light, side * .74, .43, 1.75, .12, .43, .075);
    lid.box(trim, x, .36, 1.84, .41, .34, .12);
    lid.box(dark, x, .36, 1.905, .14, .14, .035);
  }
  // A clasp on the moving lid and a recessed badge on the front.
  lid.box(trim, 0, .12, 1.85, .56, .42, .18, .07);
  lid.box(dark, 0, .11, 1.95, .26, .23, .04);
  lid.box(light, 0, .12, 1.98, .1, .13, .025);
  body.box(trim, 0, -.535, .92, 1.45, .72, .13, .12);
  body.box(dark, 0, -.535, 1, 1.32, .61, .075, .1);
  if (kind === 'game') {
    body.box(light, 0, -.49, 1.06, .86, .29, .08, .04);
    for (const side of [-1, 1]) {
      body.box(light, side * .36, -.575, 1.06, .24, .37, .08, .04, side * .35);
    }
    body.box(dark, -.25, -.5, 1.11, .2, .062, .02, .008);
    body.box(dark, -.25, -.5, 1.11, .062, .2, .02, .008);
    body.box(dark, .16, -.54, 1.11, .08, .08, .025);
    body.box(dark, .31, -.45, 1.11, .08, .08, .025);
  } else {
    body.box(light, 0, -.535, 1.06, .52, .39, .075);
    body.box(dark, 0, -.535, 1.115, .31, .22, .04);
    for (const side of [-1, 1]) {
      for (const offset of [-.12, 0, .12]) body.box(trim, side * .34, -.535 + offset, 1.06, .18, .055, .04);
    }
  }
  if (index === 2) {
    for (const side of [-1, 1]) lid.box(trim, side * .35, .89, .88, .23, .27, .32, .05, side * -.45);
    lid.box(trim, 0, .96, .88, .31, .38, .32, .05);
    lid.box(light, 0, 1.06, 1.05, .14, .14, .055, .02, Math.PI / 4);
  }
  const base = body.build(material);
  const cover = lid.build(material);
  hinge.add(cover);
  root.add(base, hinge);
  return {
    root, hinge,
    dispose() {
      base.geometry.dispose();
      cover.geometry.dispose();
      material.dispose();
    }
  };
}
