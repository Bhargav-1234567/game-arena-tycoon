import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CHAIR_DIMS, DESK_SURFACES, KEYBOARD_DIMS, MONITOR_DIMS, MOUSE_DIMS, PC_DIMS, SPEAKER_DIMS } from '../data/station-dimensions.ts';
import { CHAIR_CUSHION_HEIGHTS } from '../characters/OriginalCharacterMotion.ts';

export function buildStationModel(id: string, detail: 'full' | 'medium' | 'far' = 'full'): THREE.Group {
  const overview = detail !== 'full', far = detail === 'far';
  const match = /^builtin:station-(desk|chair|pc|monitor|keyboard|mouse|speaker|headphones)-([1-4])$/.exec(id);
  if (!match) throw new Error(`Unknown station model: ${id}`);
  const item = match[1], level = Number(match[2]);
  const advanced = level >= 3;
  const group = new THREE.Group();
  group.name = id;
  const finish = (color: number, metalness = .05, roughness = .64) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const shell = finish([0x37414a, 0x253241, 0x323444, 0xc1ccd9][level - 1], .32, .43);
  const black = finish(0x171d24);
  const metal = finish(0x8292a3, .66, .36);
  const pad = finish([0x55718a, 0x38465c, 0x4a3560, 0x273846][level - 1]);
  const wood = finish(0x9d6945);
  const rgb = [0x57bbc4, 0x57f1d7, 0xb379ff, 0x62daff].map((color) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  const accent = rgb[level - 1];
  const glass = new THREE.MeshStandardMaterial({
    color: 0x99c6de, transparent: true, opacity: .23, depthWrite: false, roughness: .23, metalness: .25
  });

  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = !material.transparent && !(material instanceof THREE.MeshBasicMaterial);
    part.receiveShadow = !material.transparent;
    group.add(part);
    return part;
  };
  const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, radius = 0) =>
    mesh(radius && !overview ? new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2, h / 2, d / 2)) :
      new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cylinder = (material: THREE.Material, radius: number, height: number, x: number, y: number, z: number) =>
    mesh(new THREE.CylinderGeometry(radius, radius, height, overview ? 6 : 12), material, x, y, z);
  const disc = (material: THREE.Material, radius: number, thickness: number, x: number, y: number, z: number) => {
    if (far) return mesh(new THREE.CircleGeometry(radius, 8), material, x, y, z + thickness / 2);
    const part = cylinder(material, radius, thickness, x, y, z);
    part.rotation.x = Math.PI / 2;
    return part;
  };
  const ring = (material: THREE.Material, radius: number, thickness: number, x: number, y: number, z: number) =>
    mesh(far ? new THREE.RingGeometry(radius - thickness, radius + thickness, 8) :
      new THREE.TorusGeometry(radius, thickness, overview ? 3 : 6, overview ? 8 : 20), material, x, y, z);

  if (item === 'desk') {
    const { frontZ, backZ, surfaceY, maxRightX } = DESK_SURFACES[level];
    const width = maxRightX * 2 + .055, depth = frontZ - backZ + .05, center = (frontZ + backZ) / 2;
    box(level <= 2 ? wood : shell, width, .045, depth, 0, surfaceY - .0225, center, .025);
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - .11);
      if (level <= 2) {
        for (const z of [backZ + .09, frontZ - .09]) box(level === 1 ? wood : shell, .055, .675, .06, x, .3375, z, .008);
      } else {
        box(shell, .07, .63, .10, x, .35, center - .06, .012);
        box(black, .085, .045, depth * .82, x, .0225, center, .012);
        if (!far) box(metal, .044, .43, .045, x, .29, center - .057);
      }
    }
    if (!far && level >= 2) box(black, width * .8, .055, .12, 0, .649, backZ + .075, .014);
    if (advanced) box(accent, width - .12, .011, .012, 0, .69, frontZ + .013);
  } else if (item === 'chair') {
    const { w, h, d } = CHAIR_DIMS[level];
    const seat = CHAIR_CUSHION_HEIGHTS[level];
    const backH = h - seat + .02;
    if (far) box(black, .066, seat - .1, .066, 0, seat / 2, 0);
    else cylinder(metal, .038, seat - .115, 0, (seat + .015) / 2, 0);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5, r = Math.min(w, d) * .42;
      box(black, .042, far ? .05 : .028, r, Math.sin(angle) * r / 2, far ? .025 : .063, Math.cos(angle) * r / 2, .007).rotation.y = angle;
      if (!far) disc(shell, .028, .037, Math.sin(angle) * r, .029, Math.cos(angle) * r);
    }
    box(pad, w * .73, .099, d * .72, 0, seat - .0495, -.022, .036);
    box(shell, w * .76, backH, .075, 0, seat + backH / 2 - .02, d * .36, .035);
    box(pad, w * .61, backH * .83, .08, 0, seat + backH * .5, d * .28, .035);
    if (level >= 2) for (const side of [-1, 1]) {
      const x = side * w * .43;
      box(shell, .043, .16, .052, x, seat + .048, d * .12, .009);
      box(black, .065, .043, d * .55, x, seat + .142, 0, .015);
    }
    if (advanced) {
      if (!far) box(pad, w * .46, .12, .095, 0, h - .106, d * .24, .027);
      for (const side of [-1, 1]) box(accent, .016, backH * .58, .009, side * w * .31, seat + backH * .54, d * .236);
    }
  } else if (item === 'pc') {
    const { w, h, d } = PC_DIMS[level];
    const front = d / 2;
    box(black, w * .88, .023, d * .9, 0, .012, 0, .006);
    box(shell, advanced ? w - .053 : w, h - .022, d, advanced ? -.016 : 0, (h + .022) / 2, 0, .013);
    box(black, w * .84, h * .86, .017, 0, h * .52, front + .006, .009);
    if (level === 1) {
      if (far) mesh(new THREE.PlaneGeometry(w * .57, .035), metal, 0, h * .405, front + .017);
      else for (let i = 0; i < 4; i++) box(metal, w * .57, .007, .008, 0, h * .37 + i * .023, front + .017);
      disc(accent, .009, .008, -w * .24, h - .066, front + .02);
    } else {
      const fanRadius = Math.min(w * .29, h * .119);
      for (let i = 0; i < level - 1; i++) {
        const y = h * (.23 + i * (level === 4 ? .215 : .28));
        disc(shell, fanRadius, .014, 0, y, front + .018);
        ring(level === 4 ? rgb[(i + 1) % 4] : accent, fanRadius * .9, .0045, 0, y, front + .028);
        if (!far) disc(metal, fanRadius * .29, .015, 0, y, front + .03);
      }
      if (advanced) {
        box(black, .013, h * .71, d * .74, w / 2 - .038, h * .52, -.015, .006);
        if (!far) box(metal, .014, .041, d * .59, w / 2 - .028, h * .42, -.011);
        box(accent, .008, .012, d * .5, w / 2 - .018, h * .43, -.011);
        if (!far) box(glass, .009, h * .76, d * .79, w / 2 - .005, h * .52, -.012);
      }
    }
  } else if (item === 'monitor') {
    const { w, h, d } = MONITOR_DIMS[level];
    const panelH = h * (level === 4 ? .61 : .67), y = h - panelH / 2;
    box(shell, w * .37, .025, d * .86, 0, .0125, .009, .009);
    box(metal, .052, y, .045, 0, y / 2, -.018, .007);
    const screen = new THREE.MeshBasicMaterial({ color: [0x4686b5, 0x409fa9, 0x7663b4, 0x4b81c5][level - 1], toneMapped: false });
    const count = level === 4 ? 3 : 1;
    for (let segment = 0; segment < count; segment++) {
      const i = segment - (count - 1) / 2, x = i * w / count, z = i ? .021 : 0;
      const angle = -i * .12;
      box(shell, w / count + .003, panelH, level === 1 ? .052 : .033, x, y, z, .012).rotation.y = angle;
      if (far) {
        mesh(new THREE.PlaneGeometry(w / count - (count === 1 ? .027 : .004), panelH - .029),
          screen, x, y, z + (level === 1 ? .032 : .023)).rotation.y = angle;
        if (level >= 2) mesh(new THREE.PlaneGeometry(w / count * .72, .009), accent, x, y - panelH * .31, z + .027).rotation.y = angle;
        continue;
      }
      box(screen, w / count - (count === 1 ? .027 : .004), panelH - .029, .007, x, y, z + (level === 1 ? .028 : .019)).rotation.y = angle;
      if (level >= 2) box(accent, w / count * .72, .009, .008, x, y - panelH * .31, z + .027).rotation.y = angle;
    }
  } else if (item === 'keyboard') {
    const { w, h, d } = KEYBOARD_DIMS[level];
    box(shell, w, h * .68, d, 0, h * .34, 0, .007);
    if (overview) {
      // Key gaps are subpixel in the arena overview.
      box(black, w * .96, h * .32, d * .91, 0, h * .83, 0);
    } else {
      const columns = [15, 13, 16, 17][level - 1], rows = 5;
      const key = new THREE.InstancedMesh(new THREE.BoxGeometry(w / columns * .79, h * .32, d / rows * .7), black, columns * rows);
      const pose = new THREE.Object3D();
      for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
        pose.position.set((column + .5 - columns / 2) * w / columns, h * .83, (row + .5 - rows / 2) * d / rows);
        pose.updateMatrix(); key.setMatrixAt(row * columns + column, pose.matrix);
        if (advanced) key.setColorAt(row * columns + column, new THREE.Color(column % 5 === 0 ? 0xddd4ff : 0x9cbbdb));
      }
      group.add(key);
    }
    if (far && level >= 2) box(accent, w, .004, .006, 0, .008, d * .49);
    else if (level >= 2) for (let i = 0; i < level; i++) {
      box(level === 4 ? rgb[i] : accent, w / level - .003, .004, .006, (i + .5 - level / 2) * w / level, .008, d * .49);
    }
  } else if (item === 'mouse') {
    const { w, h, d } = MOUSE_DIMS[level];
    const height = Math.min(h, .055);
    if (far) {
      const mouse = mesh(new THREE.IcosahedronGeometry(1), shell, 0, height * .5, 0);
      mouse.scale.set(w * .56, height * .56, d * .56);
      return group;
    }
    const body = mesh(new THREE.SphereGeometry(1, overview ? 6 : 14, overview ? 4 : 8), shell, 0, height * .5, 0);
    body.scale.set(w / 2, height / 2, d / 2);
    for (const sign of [-1, 1]) box(shell, w * .37, .009, d * .4, sign * w * .2, height * .72, -d * .24, .004);
    disc(level >= 2 ? accent : black, Math.min(.009, w * .12), .012, 0, height * .91, -d * .17).rotation.z = Math.PI / 2;
    if (advanced) box(accent, w * .56, .006, .009, 0, height * .37, d * .42);
  } else if (item === 'speaker') {
    const { w, h, d } = SPEAKER_DIMS[level];
    box(level === 3 ? wood : shell, w, h, d, 0, h / 2, 0, .012);
    for (const [y, size] of [[h * .37, .31], [h * .74, .19]]) {
      const radius = Math.min(w * size, h * .17);
      disc(black, radius, .012, 0, y, d / 2);
      if (!far) disc(metal, radius * .36, .013, 0, y, d / 2 + .006);
      if (level >= 2) ring(accent, radius, .003, 0, y, d / 2 + .008);
    }
  } else {
    const y = .195 + level * .012;
    box(black, .124, .017, .103, 0, .0085, 0, .01);
    if (far) {
      const radius = .071 + level * .003;
      box(shell, .022, y - .015, .022, 0, y / 2, -.022);
      // The band has no backing, so retain a narrow 3D arc from either side.
      mesh(new THREE.TorusGeometry(radius, .012, 3, 6, Math.PI), shell, 0, y, 0);
      for (const side of [-1, 1]) box(pad, .048, .077, .06, side * radius, y - .028, 0);
      return group;
    }
    cylinder(metal, .012, y - .015, 0, y / 2, -.022);
    mesh(new THREE.TorusGeometry(.071 + level * .003, .012, overview ? 3 : 7, overview ? 8 : 20, Math.PI), shell, 0, y, 0);
    for (const side of [-1, 1]) {
      const x = side * (.069 + level * .003);
      box(pad, .035, .077, .057, x, y - .028, 0, .016);
      box(shell, .026, .066, .06, x + side * .012, y - .028, 0, .011);
    }
    if (level >= 2) ring(accent, .024, .0035, .073, y - .028, .032);
    if (level >= 3) box(black, .048, .012, .012, -.065, y - .058, .042, .004).rotation.y = -.45;
    if (level === 4) {
      box(metal, .12, .022, .097, 0, .02, 0, .01);
      box(rgb[1], .08, .006, .009, 0, .021, .05);
    }
  }
  return group;
}
