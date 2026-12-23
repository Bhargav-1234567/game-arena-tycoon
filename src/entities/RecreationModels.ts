import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Sport } from '../data/Recreation.ts';
import { racingSteeringAngle } from '../data/Recreation.ts';

const cube = new T.BoxGeometry();
const casing = new RoundedBoxGeometry(1, 1, 1, 1, .13);
const leg = new T.CylinderGeometry(1, .61, 1, 8);
const sphere = new T.SphereGeometry(1, 10, 7);
const disc = new T.CylinderGeometry(1, 1, 1, 12);
const arrow = new T.CylinderGeometry(1, 1, 1, 3);
const ring = new T.TorusGeometry(1, .09, 6, 18);
const distantShapes = new Map<T.BufferGeometry, T.BufferGeometry>([
  [casing, cube], [sphere, new T.SphereGeometry(1, 7, 5)],
  [disc, new T.CylinderGeometry(1, 1, 1, 8)], [ring, new T.TorusGeometry(1, .09, 4, 14)],
]);
const shell = new T.MeshStandardMaterial({ vertexColors: true, roughness: .65 });
const glass = new T.MeshStandardMaterial({ color: 0x9eeaff, transparent: true, opacity: .17, depthWrite: false });
const paint = new Map<number, T.MeshStandardMaterial>();
const bodies = new Map<string, T.BufferGeometry>();
const ink = 0x1b2229, metal = 0x919b9f, gold = 0xffb34b, cyan = 0x60d6fa, red = 0xf45564;
const cream = 0xfff1cc, violet = 0xae79ff, wood = 0x845336;
const beat = (time: number) => (time % 2) / 2;

export function buildRecreation(kind: Sport, level: number, distant = false): T.Group {
  const root = new T.Group();
  root.name = kind + '-' + level;
  const parts: T.BufferGeometry[] = [];
  const key = root.name + (distant ? '-far' : '');
  const cached = bodies.get(key);
  const accent = [0x434b52, 0x526576, 0x38475c, 0x777f89, 0xa1aaae][level - 1];
  const trim = level >= 4 ? 0xc1cbd0 : metal;
  const ticks: ((time: number) => void)[] = [];
  function piece(shape: T.BufferGeometry, color: number, x: number, y: number, z: number,
    w: number, h: number, d: number, dynamic = false, parent: T.Object3D = root) {
    if (color !== -1 && !paint.has(color)) paint.set(color, new T.MeshStandardMaterial({ color }));
    const mesh = new T.Mesh(shape, color === -1 ? glass : paint.get(color)!);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    if (dynamic || color === -1 || parent !== root) parent.add(mesh);
    else fixed.push(mesh);
    return mesh;
  }
  const fixed: T.Mesh[] = [];
  const box = (c: number, x: number, y: number, z: number, w: number, h: number, d: number, moving = false) =>
    piece(cube, c, x, y, z, w, h, d, moving);
  const housing = (c: number, x: number, y: number, z: number, w: number, h: number, d: number) =>
    piece(casing, c, x, y, z, w, h, d);
  const ball = (c: number, x: number, y: number, z: number, r: number, moving = false) =>
    piece(sphere, c, x, y, z, r, r, r, moving);
  const sides = [-1, 1];
  // Draw the side profile in depth and height, then extrude across the cabinet.
  function sidePanel(color: number, x: number, thickness: number, profile: [number, number][]) {
    if (cached) return;
    const shape = new T.Shape();
    profile.forEach(([z, y], i) => i === 0 ? shape.moveTo(-z, y) : shape.lineTo(-z, y));
    shape.closePath();
    const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geometry.rotateY(Math.PI / 2);
    piece(geometry, color, x - thickness / 2, 0, 0, 1, 1, 1);
    ownedGeometry.push(geometry);
  }
  const ownedGeometry: T.BufferGeometry[] = [];
  function screen(w: number, h: number, y: number, z: number, x = 0, angle = 0) {
    housing(ink, x, y, z, w, h, .07).rotation.y = angle;
    box(0x254366, x + Math.sin(angle) * .04, y, z + .04, w * .93, h * .83, .018).rotation.y = angle;
    for (let i = 0; i < 3; i++) {
      const u = (i - 1) * w * .13;
      box(i === 1 ? cyan : 0x6192b7, x + Math.cos(angle) * u + Math.sin(angle) * .055,
        y + h * .1, z - Math.sin(angle) * u + Math.cos(angle) * .055, w * .085, h * (.11 + i * .065), .009).rotation.y = angle;
    }
    box(cyan, x + Math.sin(angle) * .06, y - h * .23, z + .06, w * .58, .024, .016).rotation.y = angle;
  }
  if (kind === 'racing') {
    for (const s of sides) {
      housing(ink, s * .405, .102, 0, .088, .103, 1.62);
      for (const k of sides) piece(disc, ink, s * .405, .034, k * .68, .067, .068, .067);
      box(metal, 0, .18, s * .49, .92, .076, .083);
      box(ink, s * .218, .269, .416, .065, .113, .58);
      housing(metal, s * .19, 1.016, .621, .113, .055, .052);
      box(ink, s * .19, 1.016, .59, .082, .029, .021);
    }
    housing(ink, 0, 1.185, .76, .39, .19, .149);
    box(ink, 0, .284, -.43, .526, .046, .52).rotation.x = -.38;
    piece(disc, metal, 0, .87, -.011, .067, .205, .067).rotation.x = 1.11;
    housing(accent, 0, .37, .42, .63, .14, .55);
    housing(ink, 0, .74, .71, .66, .82, .16).rotation.x = .13;
    box(metal, 0, .61, -.57, .11, .96, .12);
    box(ink, 0, .78, -.16, .42, .17, .53);
    const wheel = piece(ring, ink, 0, .94, .06, .21, .21, .21, true);
    piece(cube, ink, 0, 0, 0, 1.85, .28, .18, true, wheel);
    piece(disc, metal, 0, 0, .14, .29, .15, .29, true, wheel).rotation.x = Math.PI / 2;
    piece(cube, ink, 0, -.53, 0, .14, .88, .15, true, wheel);
    ticks.push(t => wheel.rotation.z = racingSteeringAngle(t));
    for (const s of sides) {
      box(metal, s * .12, .32, -.38, .15, .25, .04).rotation.x = -.4;
      for (let tread = 0; tread < 3; tread++) {
        box(ink, s * .12, .26 + tread * .055, -.347 - tread * .023, .105, .013, .012);
      }
      housing(ink, s * .26, .45, .48, .12, .17, .43);
      housing(accent, s * .22, .78, .631, .16, .54, .14).rotation.z = s * -.14;
      box(accent, s * .51, .27, 0, .08, .12, 1.5);
      if (level >= 2) housing(accent, s * .31, .7, .57, .11, .67, .27);
      if (level >= 3) box(0x425578, s * .14, .82, .595, .06, .59, .025);
      if (level >= 4) {
        sidePanel(0x36475b, s * .55, .075, [[-.76, .18], [.7, .18], [.58, .34], [.04, .44], [-.41, .65], [-.72, .58]]);
        piece(disc, metal, s * .4, .14, .18, .13, .28, .13);
        box(cyan, s * .56, .41, -.27, .012, .014, .55).rotation.x = .42;
      }
      if (level === 5) {
        sidePanel(ink, s * .65, .08, [[-.72, .54], [-.58, 1.81], [-.36, 1.95], [.33, 1.95], [.12, 1.77], [-.31, 1.67], [-.48, .67]]);
        box(-1, s * .65, 1.39, -.18, .04, .86, .54);
      }
    }
    screen(level === 1 ? .84 : level === 2 ? 1.32 : .95, level >= 4 ? .85 : .61, 1.28, -.68);
    if (level >= 2) {
      box(metal, .39, .58, .07, .045, .58, .045);
      ball(ink, .39, .88, .07, .073);
    }
    if (level >= 3) for (const s of sides) screen(.48, level >= 4 ? .85 : .61, 1.28, -.54, .67 * s, -.6 * s);
    if (level === 5) box(accent, 0, 1.96, -.18, 1.49, .1, 1.17);
  } else if (kind === 'pool' || kind === 'hockey') {
    const pool = kind === 'pool', d = pool ? 1.24 : 1.1;
    const rail = pool ? [wood, 0x734933, 0x513933, 0x30363c, 0x424951][level - 1] : accent;
    const felt = level >= 4 ? 0x235869 : 0x226049;
    const ice = 0xd9e2e7;
    housing(ink, 0, .742, 0, 1.36, .148, 2 * d);
    box(pool ? felt : ice, 0, .822, 0, 1.25, .046, 2 * d - .14);
    for (const s of sides) {
      // Split cushions leave the jaws of all six pockets clear.
      const length = pool ? d - .22 : d;
      for (const k of sides) {
        const z = k * (pool ? (d - .08) / 2 : d / 2);
        housing(rail, s * .655, .86, z, .106, .116, length);
        box(pool ? felt : ink, s * .594, .864, z, .032, .057, length);
        const x = s * .49, end = k * (d - .33);
        piece(disc, ink, x, .035, end, .088, .07, .088);
        piece(disc, metal, x, .092, end, .061, .055, .061);
        if (level < 4) {
          piece(leg, pool ? rail : metal, x, .39, end, .095, .56, .095);
        } else {
          sidePanel(accent, x, .11, [[end - .06, .12], [end + .06, .12],
            [end + .12 - k * .26, .68], [end - .12 - k * .26, .68]]);
          box(ink, x, .625, end - k * .22, .15, .085, .36);
        }
        if (level >= 2) {
          housing(metal, s * .653, .852, k * (d - .054), .12, .128, .115);
          piece(disc, ink, s * .667, .918, k * (d - .04), .013, .006, .013);
        }
      }
      housing(rail, 0, .86, s * (d - .052), pool ? 1.04 : 1.21, .116, .104);
      sidePanel(rail, s * .65, .059, [[-d, .792], [d, .792], [d - .11, .62],
        [.38, .565], [-.38, .565], [.11 - d, .62]]);
      box(metal, s * .681, .78, 0, .009, .014, d * 1.91);
      if (level >= 2) {
        housing(ink, 0, .65, s * (d - .053), .58, .17, .11);
        box(0x080e14, 0, .66, s * (d + .006), .45, .085, .018);
        box(metal, 0, .608, s * (d + .02), .47, .014, .054);
      }
      if (level >= 3) {
        for (let i = -4; i <= 4; i++) box(ink, s * .683, .681, i * .046, .012, .067, .015).rotation.x = .34;
        box(cyan, s * .684, .607, 0, .012, .012, .42);
      }
      if (level === 5) {
        for (const k of sides) {
          box(cyan, s * .686, .745, k * d * .61, .01, .012, .57);
          box(metal, s * .49, .18, k * (d - .36), .13, .022, .165);
        }
        box(ink, 0, .22, s * (d - .38), .98, .055, .075);
      }
      if (pool) {
        for (let i = 1; i <= 7; i++) {
          if (i !== 4) box(cream, .656 * s, .92, (i - 4) * .282, .019, .005, .019).rotation.y = .785;
        }
        for (const z of [-d + .105, 0, d - .105]) {
          piece(disc, 0x866849, s * .589, .919, z, .076, .008, .076);
          piece(disc, 0x101418, s * .589, .925, z, .065, .008, .065);
        }
        const cue = new T.Group();
        root.add(cue);
        cue.position.set(s * .102, .954, s * .92);
        cue.rotation.x = Math.PI / 2;
        piece(disc, 0xd7b783, 0, 0, 0, .011, 1.04, .011, true, cue);
        piece(disc, wood, 0, s * .35, 0, .017, .36, .017, true, cue);
        ticks.push(t => cue.position.z = s * (.92 - .22 * Math.max(0, s * Math.sin(t * Math.PI))));
      } else {
        const team = s > 0 ? red : 0x3264a1;
        const paddle = piece(disc, team, 0, .869, .72 * s, .108, .043, .108, true);
        piece(disc, team, 0, 1.35, 0, .39, 2.2, .39, true, paddle);
        piece(sphere, team, 0, 2.4, 0, .5, .55, .5, true, paddle);
        ticks.push(t => paddle.position.x = .32 * Math.sin(t * Math.PI));
        housing(ink, 0, .868, s * (d - .105), .43, .068, .04);
        piece(ring, team, 0, .846, s * .763, .232, .232, .009).rotation.x = Math.PI / 2;
        box(team, 0, .847, s * .49, 1.16, .004, .012);
        for (let i = -5; i <= 5; i++) for (let j = 1; j <= 9; j++)
          box(0x8595a0, i * .103, .846, j * .101 * s, .009, .002, .009);
      }
    }
    if (level >= 4) {
      // Rail-mounted display keeps the entire playfield visible.
      housing(ink, -.65, .978, 0, .088, .154, .375);
      box(0x183554, -.603, .98, 0, .009, .117, .343);
      for (const s of sides) {
        for (const k of sides) {
          box(cyan, -.596, .98, s * .087 + k * .029, .006, .083, .009);
          box(cyan, -.596, .98 + k * .04, s * .087, .006, .009, .058);
        }
        box(cream, -.596, .98 + s * .017, 0, .006, .009, .009);
      }
    }
    if (pool) {
      [gold, red, violet, 0x335daa, ink, 0xdd7535, cream].forEach((c, i) => {
        const x = -.41 + .134 * i, z = .33 * Math.cos(i * 2.4);
        ball(c, x, .888, z, .043);
        if (i < 6) piece(disc, cream, x, .929, z, .015, .004, .015);
      });
    } else {
      piece(ring, red, 0, .848, 0, .166, .166, .009).rotation.x = Math.PI / 2;
      box(red, 0, .848, 0, 1.18, .004, .014);
    }
    const token = pool ? ball(cream, 0, .895, 0, .05, true) : piece(disc, ink, 0, .87, 0, .08, .045, .08, true);
    ticks.push(t => token.position.set(.32 * Math.sin(t * Math.PI), token.position.y, .66 * Math.cos(t * Math.PI)));
  } else {
    const wide = kind === 'hoops' || kind === 'dance';
    const width = wide ? 1.42 : .79, rear = wide ? -.79 : -.41;
    housing(ink, 0, .09, 0, width, .18, wide ? 1.75 : .91);
    housing(accent, 0, 1, rear, width, 1.91, .12);
    for (const side of sides) {
      const edge = side * (width / 2 - .055);
      const front = wide ? .82 : .43;
      const profile: [number, number][] = level >= 4
        ? [[rear, .19], [front, .19], [front * .78, .43], [rear + .29, 1.95], [rear, 2.18]]
        : [[rear, .19], [front, .19], [front * .74, .39], [rear + .12, 1.56], [rear, 1.9]];
      if (kind === 'boxing') sidePanel(ink, edge, .055, profile);
      if (kind === 'hoops') {
        sidePanel(ink, edge, .045, [[rear, .18], [front, .18], [front, .49], [rear, .86]]);
        box(metal, edge, 1.796, 0, .029, .029, 1.56);
      }
      if (kind === 'dance') {
        housing(metal, edge, 1.02, rear + .084, .053, 1.74, .135);
        box(cyan, edge, 1.32, rear + .155, .012, .79, .008);
      }
      for (const k of sides) piece(disc, metal, edge, .047, k * front * .88, .043, .094, .043);
    }
    if (level >= 2) {
      box(ink, 0, 1.98, rear + .12, width, .16, .34);
      screen(width * .63, .22, 1.98, rear + .32);
    }
    for (const s of sides) {
      if (level >= 3) piece(disc, trim, s * (width / 2 - .05), 1.1, rear + .15, .048, 2.2, .048);
      if (level >= 4) box(cyan, s * (width / 2 - .04), .23, 0, .05, .06, wide ? 1.72 : .83);
    }
    if (level >= 4) {
      screen(width * .84, .32, 2.24, rear + .2);
      const score = box(gold, 0, 2.27, rear + .27, width * .72, .05, .02, true);
      ticks.push(t => score.scale.x = width * (.1 + .62 * beat(t)));
    }
    if (level === 5) {
      for (const side of sides) {
        housing(ink, side * width * .46, 2.25, rear + .14, .081, .41, .18);
        box(cyan, side * width * .46, 2.25, rear + .236, .016, .29, .012);
      }
      housing(metal, 0, 2.433, rear + .128, width, .044, .235);
    }
    if (kind === 'hoops') {
      housing(ink, 0, 1.47, -.69, 1.02, .694, .08);
      box(0xd3d8da, 0, 1.47, -.643, .96, .637, .017);
      for (const s of sides) {
        box(red, s * .2, 1.536, -.629, .018, .263, .009);
        box(red, 0, 1.536 + s * .13, -.629, .416, .018, .009);
        for (let i = 0; i < 4; i++) box(metal, s * .66, .91 + i * .235, 0, .014, .012, 1.42);
        ball(0xc56b35, s * .39, .676, .617, .114);
      }
      box(metal, 0, .6, .786, 1.32, .137, .046);
      piece(ring, cream, 0, 1.22, -.4, .158, .158, .034).rotation.x = Math.PI / 2;
      piece(ring, level >= 4 ? cyan : red, 0, 1.42, -.4, .235, .235, .235).rotation.x = Math.PI / 2;
      housing(ink, 0, .65, 0, 1.32, .085, 1.62).rotation.x = .2;
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        box(cream, Math.cos(angle) * .194, 1.32, -.4 + Math.sin(angle) * .194, .012, .18, .012)
          .rotation.set(Math.sin(angle) * .36, 0, -Math.cos(angle) * .36);
      }
      for (const s of sides) {
        for (let i = 0; i < 6; i++) box(metal, .66 * s, 1.23, -.64 + .25 * i, .023, 1.17, .023);
        if (level >= 3) box(-1, .65 * s, 1.2, 0, .02, 1.28, 1.4);
        if (level >= 2) box(accent, .61 * s, .78, 0, .09, .26, 1.65);
      }
      const shot = ball(0xf48a31, 0, .86, .63, .13, true);
      ticks.push(t => {
        const u = beat(t), v = Math.min(1, u / .68);
        shot.position.set(0, .76 + 4.9 * v * (1 - v) + .19 * (1 - u), .66 - 1.06 * v + 1.06 * Math.max(0, u - .68) / .32);
      });
    } else if (kind === 'dance') {
      screen(1.22, 1, 1.31, -.65);
      for (const side of sides) {
        housing(ink, side * .5, .66, -.62, .25, .39, .17);
        for (let i = 0; i < 4; i++) box(metal, side * .5, .57 + i * .052, -.527, .16, .012, .019);
      }
      for (const x of level >= 3 ? [-.4, .4] : [0]) {
        housing(ink, x, .19, .32, .766, .04, .94);
        for (let row = -1; row <= 1; row++) for (let col = -1; col <= 1; col++) {
          box(row * col ? metal : 0x354254, x + col * .25, .212, .32 + row * .30, .236, .009, .289);
        }
        for (let i = 0; i < 4; i++) {
          const pad = piece(arrow, i % 2 ? cyan : violet, x + .24 * Math.sin(i * Math.PI / 2), .23,
            .32 + .28 * Math.cos(i * Math.PI / 2), .11, .025, .11, true);
          pad.rotation.y = i * Math.PI / 2;
          ticks.push(t => pad.scale.y = Math.floor(t * 4) % 4 === i ? .075 : .025);
        }
      }
      if (level >= 4) for (const s of sides) {
        screen(.29, .88, 1.29, -.54, s * .69, -s * .64);
      }
      if (level >= 2) for (const s of sides) {
        box(metal, s * .68, .7, .39, .04, 1, .04);
        box(trim, s * .68, 1.19, .39, .05, .05, .76);
        piece(disc, ink, s * .49, .55, -.64, .15, .16, .15).rotation.x = Math.PI / 2;
      }
    } else if (kind === 'claw') {
      housing(accent, 0, .45, 0, .8, .81, .86);
      box(-1, 0, 1.35, -.05, .78, 1, .656);
      housing(ink, 0, .86, .368, .798, .102, .184);
      box(ink, 0, .856, -.06, .725, .026, .615);
      for (const s of sides) {
        for (let i = 0; i < 5; i++) box(ink, s * .402, .356 + i * .051, 0, .009, .018, .39);
        piece(disc, metal, s * .322, .692, .432, .028, .018, .028).rotation.x = Math.PI / 2;
        box(metal, s * .28, 1.76, 0, .026, .027, .691);
      }
      housing(ink, 0, 1.85, 0, .8, .09, .84);
      box(metal, 0, .94, .33, .04, .16, .04);
      ball(red, 0, 1.04, .33, .06);
      piece(disc, gold, .21, .953, .32, .048, .026, .048);
      box(ink, -.25, .56, .435, .06, .12, .018);
      [gold, cyan, violet, red, cream].forEach((c, i) => {
        const x = -.26 + i * .13, z = .115 * Math.cos(i * 3);
        ball(c, x, .956, z, .088);
        for (const s of sides) {
          ball(c, x + s * .056, 1.022, z, .035);
          ball(ink, x + s * .03, .967, z + .081, .011);
        }
      });
      if (level >= 2) box(cyan, 0, .83, .43, .73, .04, .03);
      box(ink, 0, .45, .44, .46, .23, .04);
      housing(metal, 0, .39, .46, .38, .065, .025);
      for (const side of sides) {
        box(metal, side * .375, 1.35, .374, .032, .94, .032);
        box(metal, side * .375, 1.35, -.374, .032, .94, .032);
      }
      if (level >= 3) box(metal, 0, 1.74, 0, .78, .06, .08);
      if (level >= 4) for (const s of sides) {
        piece(disc, cyan, s * .36, 1.34, .36, .03, .96, .03);
      }
      if (level === 5) box(cyan, 0, 1.796, .263, .68, .012, .018);
      const grab = new T.Group();
      root.add(grab);
      piece(disc, metal, 0, .12, 0, .025, .34, .025, true, grab);
      for (const s of sides) {
        const finger = piece(cube, trim, .065 * s, -.08, 0, .03, .2, .045, true, grab);
        ticks.push(t => finger.rotation.z = s * (.5 - .95 * Math.sin(Math.PI * beat(t)) ** 6));
      }
      ticks.push(t => grab.position.set(.19 * Math.sin(Math.PI * t), 1.51 - .32 * Math.sin(Math.PI * beat(t)) ** 6, 0));
    } else {
      housing(ink, 0, 1.85, 0, .8, .14, .94);
      screen(.52, .32, .89, -.29);
      housing(0x323c47, 0, .487, -.255, .613, .594, .221);
      housing(metal, 0, .52, -.137, .227, .305, .038);
      box(ink, 0, .561, -.113, .121, .032, .017);
      piece(disc, red, 0, .458, -.107, .037, .026, .037).rotation.x = Math.PI / 2;
      for (const s of sides) {
        for (let i = 0; i < 6; i++) box(ink, s * .219, .413 + i * .038, -.14, .105, .015, .017);
        piece(disc, metal, s * .283, 1.853, .474, .047, .024, .047).rotation.x = Math.PI / 2;
      }
      piece(disc, metal, 0, 1.781, .31, .12, .056, .12);
      const target = new T.Group();
      root.add(target);
      target.position.set(0, 1.81, .31);
      piece(disc, metal, 0, -.16, 0, .035, .32, .035, true, target);
      piece(sphere, red, 0, -.43, 0, .2, level >= 2 ? .25 : .2, .19, true, target);
      if (level >= 3) piece(disc, gold, 0, -.45, 0, .21, .04, .2, true, target);
      if (level >= 4) for (const s of sides) {
        const bar = box(gold, .33 * s, 1.24, -.31, .052, .6, .04, true);
        ticks.push(t => bar.scale.y = .1 + .75 * Math.max(0, -Math.sin(t * Math.PI)) ** 5);
      }
      ticks.push(t => target.rotation.x = .92 * Math.max(0, -Math.sin(t * Math.PI)) ** 5);
    }
  }
  // A single opaque draw per cabinet. Only interactive parts move independently.
  if (!cached) {
    for (const mesh of fixed) {
      mesh.updateMatrix();
      const shape = distant ? distantShapes.get(mesh.geometry) ?? mesh.geometry : mesh.geometry;
      const geo = (shape.index ? shape.toNonIndexed() : shape.clone())
        .applyMatrix4(mesh.matrix);
      const colors = new Float32Array(geo.attributes.position.count * 3);
      const c = (mesh.material as T.MeshStandardMaterial).color;
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      geo.setAttribute('color', new T.BufferAttribute(colors, 3));
      parts.push(geo);
    }
    bodies.set(key, mergeGeometries(parts)!);
    parts.forEach(part => part.dispose());
  }
  ownedGeometry.forEach(geometry => geometry.dispose());
  const body = new T.Mesh(bodies.get(key), shell);
  body.name = 'Fixed cabinet';
  root.add(body);
  root.userData.animate = (time: number) => ticks.forEach(tick => tick(time));
  root.userData.animate(0);
  return root;
}

export function releaseRecreationModels(): void {
  bodies.clear();
}
