import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FACILITY_LAYOUTS } from '../data/facility-layout.ts';
import { StaticPalette } from '../services/StaticBatch.ts';

// Local Y is up, +Z is the front. Each template owns its batched geometry.
class Scenery {
  readonly group = new THREE.Group();

  part(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number, lit = false) {
    const paint = lit ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: .72 });
    const mesh = new THREE.Mesh(shape, paint);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = !lit;
    this.group.add(mesh);
    return mesh;
  }

  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, lit = false) {
    return this.part(new THREE.BoxGeometry(w, h, d), color, x, y, z, lit);
  }

  finish(name: string) {
    this.group.name = name;
    new StaticPalette().batch(this.group);
    return this.group;
  }
}

function sofa(s: Scenery, level: number) {
  const { halfWidth: w, halfDepth: d, seat } = FACILITY_LAYOUTS.sofa[level - 1];
  const top = seat![1], front = level === 4 ? .05 : d;
  const fabric = [0x488295, 0x5354a4, 0x733950, 0x286276][level - 1];
  const trim = [0xa37355, 0x253459, 0x432437, 0x122542][level - 1];
  const pad = (color: number, width: number, height: number, depth: number, x: number, y: number, z: number) =>
    s.part(new RoundedBoxGeometry(width, height, depth, 1, .045), color, x, y, z);
  const base = (x: number, width: number, back: number, end: number) => {
    const z = (back + end) / 2;
    s.box(0x171826, width - .09, .08, end - back - .09, x, .04, z);
    pad(trim, width, top - .18, end - back, x, (top - .18) / 2 + .07, z);
    if (level === 4) s.box(0x63efff, width - .13, .014, .01, x, .13, end - .0045, true);
  };
  base(0, 2 * w, -d, front);
  const arm = level === 1 ? 0 : .14;
  const count = level < 3 ? 2 : 3, span = (w - arm) * 2 / count;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * span;
    pad(fabric, span - .008, .11, front + d - .13, x, top - .055, (front - d + .13) / 2);
    pad(fabric, span - .01, .34 + level * .055, .14, x, top + .11, -d + .1).rotation.x = -.09;
  }
  if (arm) for (const side of [-1, 1]) {
    const x = side * (w - arm / 2);
    pad(trim, arm, .31, front + d, x, top, (front - d) / 2);
    pad(fabric, arm, .07, front + d, x, top + .16, (front - d) / 2);
    if (level === 4) s.box(0xffca63, .065, .025, .01, x, top + .06, front - .0045, true);
  }
  if (level === 4) {
    for (const [x, width, start, end] of [[-.655, .71, .051, .53], [.28, .68, .17, d]]) {
      base(x, width, start, end);
      pad(fabric, width, .11, end - start, x, top - .055, (start + end) / 2);
    }
  }
}

function neonSign(s: Scenery) {
  s.box(0x202340, .7, .08, .38, 0, .04, 0);
  s.box(0x342752, .11, .96, .11, 0, .56, 0);
  s.box(0x161629, .96, .58, .12, 0, 1.19, 0);
  for (const y of [.93, 1.45]) s.box(0x75eaff, .92, .015, .13, 0, y, 0, true);
  // Pixel lettering stays readable from both sides without texture downloads.
  const lines = [
    ['111 010 10001 111', '100 101 11011 100', '101 111 10101 110', '101 101 10001 100', '111 101 10001 111'],
    ['111 1001', '101 1101', '101 1101', '101 1011', '111 1001']
  ];
  lines.forEach((rows, i) => rows.forEach((row, y) => {
    for (const side of [-1, 1]) for (let x = 0; x < row.length; x++) {
      if (row[x] === '1') s.box(i ? 0xff6bdc : 0x6afaff, .041, .041, .012,
        side * (x - (row.length - 1) / 2) * .042, 1.4 - i * .25 - y * .042, side * .064, true);
    }
  }));
}

export function buildLoungeScenery(name: string): THREE.Group {
  const s = new Scenery();
  if (/^sofa-[1-4]$/.test(name)) sofa(s, Number(name.slice(-1)));
  else if (name === 'neon_sign_game') neonSign(s);
  else if (name === 'plant_indoor') {
    s.part(new THREE.CylinderGeometry(.26, .18, .46, 10), 0x39405b, 0, .23, 0);
    s.part(new THREE.CylinderGeometry(.269, .269, .035, 10), 0xffbb63, 0, .425, 0);
    s.part(new THREE.CylinderGeometry(.23, .23, .02, 10), 0x432e31, 0, .46, 0);
    for (let i = 0; i < 13; i++) {
      const angle = i * 2.4, r = .07 + (i % 4) * .05;
      const leaf = s.part(new THREE.OctahedronGeometry(1), [0x23936d, 0x56be65, 0x91d451][i % 3],
        Math.sin(angle) * r, .86 - r, Math.cos(angle) * r);
      leaf.scale.set(.105, .42, .05);
      leaf.rotation.set(r * 4, angle, 0, 'YXZ');
    }
  } else throw new Error('Unknown lounge scenery ' + name);
  return s.finish(name);
}

const finishes = { Car: 0x32b3cc, 'Sports Car': 0xf45238, SUV: 0xf7ad32, 'Police Car': 0xe6eeff, Bus: 0x34ac96 };
const facades = { 'Building Green': 0x367a73, 'Brown Building': 0xaa6b50, 'Building Red': 0xc44f59 };
export type StreetModel = keyof typeof finishes | keyof typeof facades | 'Bicycle' | 'Tree' | 'Traffic Light' | 'Cone' | 'Barricade';

function vehicle(s: Scenery, name: keyof typeof finishes) {
  const bus = name === 'Bus', sport = name === 'Sports Car', police = name === 'Police Car';
  const paint = finishes[name], glass = 0x203958;
  const w = bus ? 2 : 1.72, d = bus ? 6 : 3.3, h = bus ? 2.24 : sport ? 1.08 : name === 'SUV' ? 1.6 : 1.35;
  const hood = bus ? 1 : sport ? .63 : .79, cabin = bus ? d - .08 : name === 'SUV' ? 2.47 : 1.94;
  const z = bus ? 0 : -.21;
  s.part(new RoundedBoxGeometry(w, hood - .22, d, 1, .095), paint, 0, (hood + .22) / 2, 0);
  s.part(new RoundedBoxGeometry(w - .13, h - hood, cabin, 1, .1), glass, 0, (h + hood) / 2, z);
  s.box(police ? 0x192341 : paint, w - .19, .075, cabin - .12, 0, h, z);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const axle = end * d * .31;
      s.part(new THREE.CylinderGeometry(.31, .31, .17, 12), 0x141928, side * (w / 2 - .055), .31, axle).rotation.z = Math.PI / 2;
      s.part(new THREE.CylinderGeometry(.155, .155, .018, 10), 0xa2b4cb, side * (w / 2 + .034), .31, axle).rotation.z = Math.PI / 2;
      s.box(end > 0 ? 0xfff3bb : 0xff3245, .33, .125, .04, side * (w / 2 - .29), hood - .17, end * d / 2, true);
    }
    for (let i = 1; i < (bus ? 7 : 2); i++) {
      s.box(paint, .03, h - hood, .065, side * (w / 2 - .06), (h + hood) / 2, z + cabin * (i / (bus ? 7 : 2) - .5));
    }
    if (police) s.box(side > 0 ? 0xff2444 : 0x338bff, .46, .14, .22, side * .24, h + .1, 0, true);
  }
  s.box(0x101628, .81, .14, .04, 0, hood - .22, d / 2);
  if (sport) s.box(0x282036, 1.58, .08, .23, 0, hood + .04, -1.46);
  if (police || bus) s.box(0x17223e, w + .01, .135, d - .18, 0, hood - .13, 0);
}

function bicycle(s: Scenery) {
  for (const z of [-.56, .56]) {
    s.part(new THREE.TorusGeometry(.33, .035, 6, 20), 0x182033, 0, .365, z).rotation.y = Math.PI / 2;
    for (let i = 0; i < 5; i++) s.box(0x8996a2, .01, .66, .012, 0, .365, z).rotation.x = i * Math.PI / 5;
  }
  for (const [a, b, c, d] of [[-.56,.365,0,.32],[-.56,.365,-.16,.87],[-.16,.87,0,.32],
    [-.16,.87,.36,.83],[0,.32,.36,.83],[.56,.365,.29,1.04]]) {
    s.box(0xf55835, .055, .055, Math.hypot(c-a, d-b), 0, (b+d)/2, (a+c)/2).rotation.x = -Math.atan2(d-b, c-a);
  }
  s.box(0x17213a, .56, .045, .045, 0, 1.04, .29);
  s.box(0x17213a, .2, .07, .26, 0, .91, -.16);
}

export function buildStreetModel(name: StreetModel): THREE.Group {
  const s = new Scenery();
  if (name in finishes) vehicle(s, name as keyof typeof finishes);
  else if (name in facades) {
    const floors = name === 'Building Green' ? 2 : name === 'Building Red' ? 3 : 4;
    const h = 1.7 + floors * 1.25;
    s.box(facades[name as keyof typeof facades], 6, h, 4, 0, h / 2, 0);
    s.box(0x263147, 6.25, .18, 4.25, 0, h, 0);
    s.box(0x455670, 1.6, .48, 1.2, 1.2, h + .31, -.7);
    for (const side of [-1, 1]) {
      s.box(0x19354e, 5.6, 1.46, .06, 0, .73, side * 2);
      s.box(0x507494, 1, 1.41, .09, 0, .705, side * 2);
      s.box(0xffbf56, 5.8, .13, .55, 0, 1.56, side * 2.17);
      for (let i = 0; i < floors; i++) for (let j = -2; j <= 2; j++) {
        const y = 2.31 + 1.25 * i;
        s.box((i + j) % 3 ? 0x25415f : 0xffdd92, .78, .81, .08, j * 1.16, y, side * 2);
        s.box(0x303956, .92, .08, .21, j * 1.16, y - .44, side * 2);
        if (Math.abs(j) < 2) s.box(0x25415f, .08, .8, .77, side * 3, y, j * 1.16);
      }
    }
  } else if (name === 'Bicycle') bicycle(s);
  else if (name === 'Tree') {
    s.part(new THREE.CylinderGeometry(.12, .23, 3, 7), 0x794831, 0, 1.5, 0);
    for (const i of [-1, 0, 1]) s.part(new THREE.DodecahedronGeometry(1.02),
      [0x23896b, 0x69c562, 0x389957][i + 1], i * .68, i ? 3 : 4.1, i * .27);
  } else if (name === 'Traffic Light') {
    s.box(0x283046, .14, 3.9, .14, 0, 1.95, 0);
    s.box(0x151f34, .34, 1.2, .52, 0, 3.6, 0);
    [0xff394a, 0xffbb33, 0x29fb9a].forEach((color, i) => {
      s.part(new THREE.CylinderGeometry(.145, .145, .36, 12), color, 0, 3.96 - i * .36, 0, true).rotation.z = Math.PI / 2;
    });
  } else if (name === 'Cone') {
    s.box(0x302937, .64, .08, .64, 0, .04, 0);
    for (let i = 0; i < 5; i++) s.part(new THREE.CylinderGeometry(.225 - i * .047, .272 - i * .047, .14, 12),
      i % 2 ? 0xfff8e5 : 0xff541d, 0, .15 + .14 * i, 0, true);
  } else if (name === 'Barricade') {
    for (const x of [-.62, .62]) {
      s.box(0x27314b, .26, .1, .58, x, .05, 0);
      s.box(0x435671, .11, .82, .14, x, .46, 0);
      s.box(0xffb22b, .14, .12, .14, x, .89, 0, true);
    }
    s.box(0xff5126, 1.75, .41, .13, 0, .62, 0, true);
    for (let i = -2; i <= 2; i++) s.box(0xfff6d7, .14, .39, .14, i * .32, .62, 0, true).rotation.z = -.45;
  }
  return s.finish(name);
}
