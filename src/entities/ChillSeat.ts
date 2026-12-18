import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FACILITY_LAYOUTS } from '../data/facility-layout.ts';

const models = new Map<string, THREE.Group>();

export function buildChillSeat(name: string, level: number): THREE.Group {
  const key = name + level;
  const existing = models.get(key);
  if (existing) return existing.clone();
  const reading = name === 'Reading Nook';
  const { halfWidth: w, halfDepth: d, seat } = FACILITY_LAYOUTS.sofa[level - 1];
  const [, height, z] = seat!;
  const parts: THREE.BufferGeometry[] = [];
  const walnut = 0x693f32, honey = 0xc98950, cream = 0xffdd99;
  const fabric = reading ? 0x287067 : 0x984354;
  const cushion = reading ? 0x56a694 : 0xd4776a;
  function box(color: number, x: number, y: number, depth: number, width: number, h: number, length: number) {
    const part = new THREE.BoxGeometry(width, h, length);
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(part.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    part.setAttribute('color', colors);
    parts.push(part.translate(x, y, depth));
  }
  const back = z - .25;
  box(walnut, 0, (height - .1) / 2, z, w * 2, height - .1, .46);
  box(fabric, 0, height + .2, back, w * 2 - (level === 4 ? .16 : 0), .56, .12);
  for (const side of [-1, 1]) {
    box(cushion, side * (w - .13) / 2, height - .05, z + .02, w - .14, .1, .42);
    // Sit flush on the plinth and stop at the front face of the backrest.
    box(honey, side * (w - .065), height + .03, z + .015, .13, .26, .41);
  }
  const x = level === 4 ? -w + .18 : w - .18;
  if (reading) {
    box(walnut, x, height + .56, back, .36, .06, .15);
    for (let i = 0; i < 4; i++) {
      box([cream, 0xdf7644, 0x587996, honey][i], x - .12 + i * .08, height + .68, back, .069, .18 + i * .02, .12);
    }
  } else {
    for (const side of [-1, 1]) {
      box(0x242032, side * (w - .15), height + .44, back, .26, .38, .15);
      for (const y of [.36, .51]) box(honey, side * (w - .15), height + y, back + .08, .1, .1, .015);
    }
  }
  if (level >= 2) {
    box(honey, x, height + .42, z, .035, .79, .035);
    box(cream, x, height + .83, z, .24, .18, .21);
  }
  if (level >= 3) {
    box(walnut, x, .16, d - .23, .47, .31, .42);
    box(honey, x, .33, d - .23, .5, .05, .45);
    box(cream, x, .43, d - .23, .12, .15, .12);
  }
  if (level === 4) {
    box(walnut, 0, 1.38, back, w * 2, .09, .48);
    box(cream, 0, 1.32, back + .18, w * 2 - .1, .04, .045);
    for (const side of [-1, 1]) box(walnut, side * (w - .04), .69, back, .08, 1.38, .12);
  }
  const group = new THREE.Group();
  group.name = key;
  group.add(new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true })));
  parts.forEach(part => part.dispose());
  models.set(key, group);
  return group.clone();
}
