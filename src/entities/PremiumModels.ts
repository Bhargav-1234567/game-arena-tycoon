import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHAIR_CUSHION_HEIGHTS } from '../characters/OriginalCharacterMotion.ts';
import { buildStationModel } from './StationModels.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PremiumStation } from '../data/PremiumStation.ts';

const block = new THREE.BoxGeometry();
const padded = new RoundedBoxGeometry(1, 1, 1, 1, .135);
const steel = new THREE.MeshStandardMaterial({ roughness: .36, metalness: .62 });
const glass = new THREE.MeshStandardMaterial({ color: 0xb0d8ed, transparent: true, opacity: .24, depthWrite: false });
const disc = new THREE.CylinderGeometry(.5, .5, 1, 16);
const matte = new THREE.MeshStandardMaterial({ roughness: .65 });
const led = new THREE.MeshBasicMaterial();
const ink = 0x232930, trim = 0x8795a0, pearl = 0xd5d9da, walnut = 0x9d6945;
const rubber = 0x151a1e, stitching = 0x99938d;

// Bake the existing battle-station models into two shared meshes per component.
const componentCache = new Map<string, THREE.Group>();
const componentMatte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58 });
const componentLight = new THREE.MeshBasicMaterial({ vertexColors: true });

function stationComponent(name: string, level: number): THREE.Group {
  const id = `builtin:station-${name}-${Math.min(level, 4)}`;
  const cached = componentCache.get(id);
  if (cached) return cached.clone();
  const source = buildStationModel(id);
  source.updateMatrixWorld(true);
  const buckets: THREE.BufferGeometry[][] = [[], []];
  const instance = new THREE.Matrix4();
  const color = new THREE.Color();
  const tint = new THREE.Color();
  source.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.MeshStandardMaterial;
    const entries = buckets[Number(material instanceof THREE.MeshBasicMaterial)];
    for (let i = 0; i < (object instanceof THREE.InstancedMesh ? object.count : 1); i++) {
      const geometry = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone();
      geometry.deleteAttribute('uv');
      color.copy(material.color);
      if (object instanceof THREE.InstancedMesh) {
        object.getMatrixAt(i, instance);
        geometry.applyMatrix4(instance);
        if (object.instanceColor) {
          object.getColorAt(i, tint);
          color.multiply(tint);
        }
      }
      geometry.applyMatrix4(object.matrixWorld);
      const values = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let offset = 0; offset < values.length; offset += 3) color.toArray(values, offset);
      geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
      entries.push(geometry);
    }
  });
  const group = new THREE.Group();
  group.name = id;
  buckets.forEach((entries, index) => {
    if (!entries.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(entries), index ? componentLight : componentMatte);
    mesh.castShadow = mesh.receiveShadow = index === 0;
    group.add(mesh);
    entries.forEach(geometry => geometry.dispose());
  });
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  source.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    materials.add(object.material);
    if (object instanceof THREE.InstancedMesh) object.dispose();
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  componentCache.set(id, group);
  return group.clone();
}

export function premiumModel({ kind, levels }: PremiumStation): THREE.Group {
  const [rig, screen, seat, desk, keys, mouse, mic, headset, camera, lights] = levels;
  const live = kind === 'stream';
  const accent = live ? [0x69c7d6, 0x76e5cd, 0xa997ff, 0x57e6ff, 0x83fff3][rig - 1]
    : [0xffc486, 0xff9887, 0x8acfff, 0xd2a0ff, 0xffdb76][rig - 1];
  const fabric = live ? [0x55718a, 0x38465c, 0x4a3560, 0x273846, 0x346172][seat - 1]
    : [0x935448, 0x9b4b57, 0x73567c, 0x475175, 0x35516a][seat - 1];
  const group = new THREE.Group();
  const addComponent = (name: string, level: number, x: number, y: number, z: number) => {
    const model = stationComponent(name, level);
    model.position.set(x, y, z);
    group.add(model);
    return model;
  };
  const batches = new Map<number, { matrix: THREE.Matrix4; color: number }[]>();
  const part = (color: number, x: number, y: number, z: number, w: number, h: number, d: number,
    lit = false, yaw = 0, round = false, tilt = 0) => {
    const soft = !round && !lit && (color === fabric || color === pearl || (color === ink && Math.min(w, h, d) >= .045));
    const key = soft ? 4 : !lit && !round && color === trim ? 5 : Number(lit) + Number(round) * 2;
    if (!batches.has(key)) batches.set(key, []);
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(round ? Math.PI / 2 : 0, yaw, tilt));
    matrix.scale(new THREE.Vector3(w, round ? d : h, round ? h : d)).setPosition(x, y, z);
    batches.get(key)!.push({ matrix, color });
  };
  const top = live ? .72 : .55;
  // Inlaid carpet and stitched piping frame each bay without crossing its reserved tiles.
  part(live ? 0x30495b : 0x5c3f50, 0, .012, .49, 1.94, .018, 1.94);
  for (const side of [-1, 1]) {
    part(live ? 0x629497 : 0xbb875d, side * .918, .023, .49, .015, .005, 1.84);
    part(live ? 0x629497 : 0xbb875d, 0, .023, .49 + side * .92, 1.85, .005, .015);
  }
  if (!live) {
    part(walnut, 0, .127, -.015, 1.3, .065, .585);
    for (const side of [-1, 1]) {
      part(ink, side * .55, .064, .18, .118, .1, .13);
      part(walnut, side * .4, .314, .004, .32, .343, .495);
      part(0x824d35, side * .4, .314, .265, .29, .306, .03);
      part(trim, side * .4, .4, .29, .14, .026, .025);
      part(ink, side * .26, .569, -.17, .2, .035, .21);
    }
    for (let i = 0; i < 3; i++) part([fabric, ink, pearl][i], 0, .18 + i * .035, .08, .27, .032, .29);
  } else {
    part(0x232939, -.036, .726, .17, .94, .012, .36);
    part(ink, -.05, .741, -.19, .31, .043, .19);
    part(ink, 0, .45, -.23, 1.1, .07, .09);
  }
  const width = 1.35 + desk * .045;
  part(desk < 3 ? walnut : ink, 0, top - .04, 0, width, .08, .72);
  for (const side of [-1, 1]) {
    part(desk < 3 ? walnut : trim, side * .57, top / 2, 0, .09, top - .08, .52, false, 0, false, desk >= 3 ? side * .14 : 0);
    if (desk >= 4) part(trim, side * .67, top - .04, .36, .18, .08, .15);
    if (desk === 5) part(accent, side * .48, top - .04, .365, .35, .028, .015, true);
  }
  if (desk >= 2) part(desk === 2 ? walnut : trim, 0, top * .43, -.08, 1.08, .055, live ? .24 : .51);
  if (desk >= 3) part(ink, 0, top * .65, -.28, .92, .18, .06);

  // Use the same restrained metal, dark plastics and wood as the gaming stations.
  if (live) {
    for (const side of [-1, 1]) {
      part(rubber, side * .57, .023, 0, .14, .046, .53);
      part(trim, side * .57, top - .094, -.2, .085, .033, .14);
      if (desk >= 4) part(ink, side * .63, top - .12, -.19, .12, .16, .14);
    }
    if (desk === 5) part(accent, .35, top + .006, .24, .13, .015, .08, true);
  } else {
    part(ink, 0, .354, .234, .42, .17, .02);
    for (const side of [-1, 1]) {
      part(rubber, side * .56, .055, -.19, .11, .078, .12);
      if (desk >= 3) for (let i = 0; i < 4; i++) {
        part(ink, side * .4, .285 + i * .037, .284, .18, .009, .012);
      }
    }
    if (desk >= 4) part(pearl, 0, .349, .25, .39, .13, .014);
    if (desk === 5) part(rubber, 0, .53, .241, .47, .022, .13);
  }

  // Give each display a readable front and a finished rear housing for the isometric camera.
  const count = live && screen >= 3 && screen < 5 ? screen - 1 : 1;
  const sw = (live ? .63 + screen * .09 : .77 + screen * .115) / count;
  const sh = live ? .36 + screen * .025 : .43 + screen * .055;
  for (let i = 0; i < count; i++) {
    const offset = i - (count - 1) / 2;
    const x = offset * (sw + .01) - (live ? .07 : 0);
    const y = top + .15 + sh / 2;
    const mountY = top + .1;
    if (live && screen >= 4) {
      part(trim, x, mountY - .03, -.31, .041, .14, .036, false, 0, false, offset * .18);
      part(trim, x, mountY + .09, -.318, .21, .035, .05);
    } else {
      part(trim, x, mountY, -.2, screen === 1 ? .07 : .052, .2, .085);
      part(ink, x, top + .012, -.21, sw * .42, .024, .21);
    }
    part(ink, x, y, -.2, sw, sh, screen === 1 ? .13 : .07, false, -offset * .12);
    const back = screen === 1 ? -.272 : -.242;
    part(screen === 1 ? rubber : ink, x, y - sh * .13, back, sw * .54, sh * .54, .075);
    for (let vent = 0; vent < 5; vent++) {
      part(trim, x + (vent - 2) * sw * .069, y + sh * .02, back - .04, .022, .056, .009);
    }
    part(trim, x, y - sh * .39, back - .025, sw * .27, .027, .024);
    part(0x243762, x, y, -.13, sw - (screen === 1 ? .09 : .04), sh - .05, .02, true);
    part(0x344a68, x, y + sh * .27, -.114, sw * .76, sh * .055, .009, true);
    part(0x324563, x, y - sh * .06, -.114, sw * .67, sh * .45, .009, true);
    part(0x68808c, x, y - sh * .35, -.108, sw * .58, .008, .008, true);
    if (screen >= 4) for (const side of [-1, 1]) {
      part(ink, x + side * sw / 2, y, -.16, .023, sh, .073, false, side * .32);
      if (screen === 5) part(ink, x + side * (sw / 2 + .046), y, -.11, .085, sh * .78, .05, false, -side * .45);
    }
  }
  const tower = live || rig >= 4;
  const height = live ? .30 + rig * .022 : tower ? .24 + rig * .018 : .095 - rig * .009;
  const rx = live ? .59 : .62;
  const rz = live ? .07 : .24;
  part(ink, rx, top + height / 2, rz, tower ? .18 : .27 + rig * .025, height, live ? .4 : .22);
  if (rig >= 2) part(pearl, rx + .105, top + height / 2, rz, .03, height + .04, live ? .4 : .22);
  for (let i = 0; i < (tower ? rig : 2); i++) {
    const size = live && rig > 1 ? .09 : .025;
    part(rig >= 3 ? accent : trim, rx, top + (i + .5) * height / (tower ? rig : 2), rz + (live ? .21 : .12),
      .125, size, .021, rig >= 3, 0, live && rig >= 2);
  }
  if (rig >= 4) part(trim, rx + .127, top + height / 2, rz, .014, height * .56, .018);
  if (rig === 5) part(trim, rx, top + height + .01, rz, .13, .016, .12);

  if (live) {
    part(ink, rx, top + .02, rz, .22, .04, .41);
    for (let i = 0; i < 5; i++) part(trim, rx + .113, top + .075 + i * .025, rz, .018, .009, .22);
    if (rig >= 4) {
      part(trim, rx + .129, top + height * .74, rz, .033, .046, .24);
      for (const side of [-1, 1]) part(accent, rx + .131, top + height * .54, rz + side * .077,
        .023, height * .45, .026, rig === 5);
    }
    if (rig >= 2) {
      const pane = new THREE.Mesh(block, glass);
      pane.position.set(rx + .132, top + height / 2, rz);
      pane.scale.set(.012, height * .86, .32);
      group.add(pane);
      for (let i = 0; i < Math.min(3, rig - 1); i++) {
        const y = top + .07 + i * .102;
        part(ink, rx, y, .294, .129, .129, .014, false, 0, true);
        part(0x668d9e, rx, y, .304, .087, .087, .012, true, 0, true);
        part(ink, rx, y, .314, .073, .073, .012, false, 0, true);
      }
    }
  } else {
    part(ink, rx, top + height * .7, .357, .13, .015, .013);
    part(accent, rx + .06, top + .03, .362, .017, .017, .01, true);
    for (let vent = 0; vent < 4; vent++) {
      part(rubber, rx + (vent - 1.5) * .044, top + height + .009, rz, .015, .013, .135);
    }
    if (rig >= 3) part(rubber, rx, top + .019, rz, .27, .038, .25);
    if (rig >= 4) {
      for (const side of [-1, 1]) part(pearl, rx + side * .09, top + height * .54, rz, .033,
        height * .95, .217, false, 0, false, side * .12);
    }
    if (rig === 5) part(accent, rx, top + height * .6, rz + .119, .031, height * .43, .014, true);
  }
  const seatWidth = live ? .55 : 1.32;
  const z = live ? .76 : 1;
  if (live) {
    const chair = addComponent('chair', seat, 0, 0, .76);
    chair.scale.set(.75, .43 / CHAIR_CUSHION_HEIGHTS[Math.min(seat, 4)], .84);
    if (seat === 5) {
      part(ink, 0, .97, .965, .29, .13, .085);
      part(fabric, 0, .97, .92, .23, .105, .055);
    }
  } else {
    part(ink, 0, .176, z, 1.29, .205, .55);
    part(fabric, 0, .603, z + .267, 1.31, .58 + seat * .04, .142);
    for (const side of [-1, 1]) {
      part(walnut, side * .55, .084, z - .2, .083, .13, .087);
      part(fabric, side * .293, .356, z - .04, .575, .147, .46);
      part(fabric, side * .293, .672, z + .165, .57, .48, .14);
      part(pearl, side * .46, .55, z + .034, .205, .226, .11, false, side * .22, false, side * .24);
      part(stitching, side * .285, .332, z - .263, .51, .008, .012);
      if (seat >= 2) part(fabric, side * .615, .47, z + .015, .13, .23, .49);
      if (seat >= 3) part(stitching, side * .291, .52, z + .093, .49, .008, .01);
      if (seat >= 4) {
        part(fabric, side * .29, .243, z - .34, .52, .17, .155);
        part(ink, side * .63, .657, z - .13, .07, .018, .07);
      }
    }
    if (seat === 5) part(walnut, 0, .125, z - .284, 1.21, .031, .025);
  }
  if (!live) for (const side of [-1, 1]) {
    if (seat >= 2) part(ink, side * seatWidth * .48, .51, z, .085, .22, .42);
    if (seat >= 3) part(pearl, side * seatWidth * .22, 1.02, z + .22, seatWidth * .39, .19, .16);
    if (seat >= 4) part(trim, side * seatWidth * .48, .63, z - .15, .1, .04, .12);
    if (seat === 5) part(stitching, side * seatWidth * .48, .69, z + .335, .013, .53, .014);
  }
  if (!live) {
    for (const side of [-1, 1]) {
      const x = side * .26;
      part(keys === 1 ? ink : pearl, x, .581, .22, .185, .039, .091);
      for (const grip of [-1, 1]) {
        part(ink, x + grip * .066, .577, .263, .051, .043, .056 + keys * .005, false, grip * .2);
        part(grip === 1 ? 0x788c95 : rubber, x + grip * .054, .604, .216, .025, .012, .024);
      }
      part(rubber, x - .067, .608, .218, .042, .011, .016);
      part(rubber, x - .067, .608, .218, .015, .011, .042);
      part(trim, x + .045, .616, .246, .028, .025, .028, false, 0, true);
      if (keys >= 3) part(trim, x - .035, .615, .243, .025, .02, .026);
      if (keys === 2) part(rubber, x, .639, .266, .063, .018, .025);
      if (keys === 1) part(ink, x, .563, .055, .014, .015, .22);
      if (keys >= 4) part(accent, x, .624, .28, .085, .014, .02, true);
      if (keys === 5) part(trim, x, .573, .23, .29, .035, .18);
    }
  } else {
    if (keys === 5) {
      for (const side of [-1, 1]) {
        const keyboard = addComponent('keyboard', 3, -.055 + side * .135, .729, .218);
        keyboard.scale.set(.44, .9, .82);
        keyboard.rotation.y = side * .15;
      }
    } else {
      const keyboard = addComponent('keyboard', keys, -.055, .729, .218);
      keyboard.scale.setScalar(.85);
    }
    addComponent('mouse', mouse, .29, .729, .235);
    if (mouse === 1) part(rubber, .29, .73, .103, .009, .008, .15);
    if (mouse === 5) {
      part(ink, .29, .748, .089, .11, .042, .076);
      part(0x5885a1, .29, .757, .126, .035, .007, .007, true);
    }
    const mx = mic >= 3 ? -.39 : -.54;
    part(trim, -.54, .72 + mic * .045, .19, .027, mic * .09, .027);
    if (mic >= 3) part(ink, -.465, .72 + mic * .09, .19, .18, .036, .038);
    part(ink, mx, .8 + mic * .09, .19, .08 + mic * .01, .16, .095);
    if (mic >= 3) part(trim, mx, .8 + mic * .09, .27, .13, .13, .02, false, 0, true);
    if (mic >= 4) part(mic === 5 ? accent : pearl, mx, .78 + mic * .09, .19, .17, .03, .13, mic === 5);
    const cy = top + sh + .18 + camera * .032;
    part(trim, -.07, cy - .07, -.2, .03, .15, .045);
    part(ink, -.07, cy, -.2, .09 + camera * .034, .085, .105);
    for (let i = 0; i < (camera === 5 ? 3 : 1); i++) part(camera >= 4 ? accent : pearl,
      -.07 + i * .067, cy, -.134, .046, .046, .05, true, 0, true);
    if (camera >= 2) part(rubber, -.07, cy, -.143, .081, .081, .046, false, 0, true);
    if (camera >= 4) part(trim, -.07, cy - .052, -.231, .18, .04, .07);
    if (camera >= 3) for (const side of [-1, 1]) part(trim, -.07 + side * .04, cy - .067, -.2, .018, .13, .022, false, 0, false, side * .45);
    for (const side of lights >= 3 ? [-1, 1] : [-1]) {
      part(ink, side * .71, 1.13, -.27, .026, .84, .026);
      part(pearl, side * .71, 1.56, -.27, lights >= 4 ? .1 : .2, lights >= 4 ? .39 : .18, .035, false, 0, lights === 2);
      if (lights >= 3) {
        part(ink, side * .71, 1.56, -.305, lights >= 4 ? .13 : .25, lights >= 4 ? .51 : .25, .045);
        part(trim, side * .71, .748, -.27, .12, .052, .16);
      }
      if (lights === 2) part(ink, side * .71, 1.56, -.232, .14, .15, .02, false, 0, true);
      if (lights === 5) part(trim, side * .57, 1.762, -.27, .25, .034, .053);
    }
    const headphones = addComponent('headphones', headset, -.61, .72, .005);
    headphones.rotation.y = -.18;
    if (headset === 5) part(ink, -.61, .733, .005, .156, .026, .132);
  }
  for (const [key, batch] of batches) {
    const geometry = key === 4 ? padded : key === 2 || key === 3 ? disc : block;
    const material = key === 5 ? steel : key === 1 || key === 3 ? led : matte;
    const mesh = new THREE.InstancedMesh(geometry, material, batch.length);
    mesh.castShadow = material !== led;
    mesh.receiveShadow = material !== led;
    batch.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new THREE.Color(color));
    });
    group.add(mesh);
  }
  return group;
}
