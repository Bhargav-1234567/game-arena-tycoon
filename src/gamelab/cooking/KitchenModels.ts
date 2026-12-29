import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StationId } from './catalog.ts';
import { createFryer } from './Fryer.ts';

export function isAppliance(id: StationId) {
  return id !== 'prep_board' && id !== 'serving_counter';
}

// Shared work positions for the camera and the counter's dish overlays.
export function applianceSlot(id: StationId, count: number, index: number) {
  const x = ((index + .5) / count - .5) * (id === 'fryer' ? 1.24 : 1.18);
  switch (id) {
    case 'fryer': return new THREE.Vector3(x, .7, .097);
    case 'wok': return new THREE.Vector3(x, .59, .04);
    case 'stove': return new THREE.Vector3(x, .52, 0);
    case 'griddle': case 'grill': return new THREE.Vector3(x, .45, 0);
    case 'warmer': case 'oven': return new THREE.Vector3(x, .45, .46);
    case 'blender': return new THREE.Vector3(x, .74, .26);
    default: return new THREE.Vector3(x, .36, .32);
  }
}

export function appliance(id: StationId, count = 1) {
  if (id === 'fryer') return createFryer(count);
  const group = new THREE.Group();
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const finish = (color: number, metalness = .14, roughness = .32) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const steel = finish(0xccc9c4, .65);
  const silver = finish(0xf2f3fb, .71, .2);
  const black = finish(0x23232c, .26, .42);
  const rubber = finish(0x100f16, 0, .65);
  const accent = finish(id === 'juice_machine' ? 0xff9720 : id === 'ice_dispenser' ? 0x398fe5 :
    id === 'mocktail_station' ? 0x129488 : id === 'blender' ? 0x7450ba : 0xd32320);
  const amber = new THREE.MeshStandardMaterial({ color: 0xffae27, emissive: 0xff5b05 });
  const finishBlue = finish(0x53c5fa, .08, .19);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xb2ff49, emissive: 0x54c61e });
  function add(material: THREE.Material, shape: THREE.BufferGeometry, x: number, y: number, z: number) {
    const part = shape.index ? shape.toNonIndexed() : shape;
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material)!.push(part.translate(x, y, z));
  }
  function box(mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    add(mat, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), x, y, z);
  }
  function round(mat: THREE.Material, x: number, y: number, z: number, radius: number, h: number, base = radius) {
    add(mat, new THREE.CylinderGeometry(radius, base, h, 20), x, y, z);
  }
  function dial(x: number, y: number, z: number) {
    add(accent, new THREE.CylinderGeometry(.077, .077, .03, 16).rotateX(Math.PI / 2), x, y, z);
    add(black, new THREE.CylinderGeometry(.061, .061, .065, 16).rotateX(Math.PI / 2), x, y, z + .036);
    box(silver, x, y + .03, z + .071, .012, .048, .008);
  }
  const slots = Array.from({ length: count }, (_, i) => applianceSlot(id, count, i).x);
  const pitch = 1.18 / count;
  const radius = Math.min(.39, pitch * .465);
  const hot = ['griddle', 'grill', 'stove', 'wok'].includes(id);

  if (!isAppliance(id)) {
    // Original prep and serving surfaces in the optional camera.
    box(black, 0, .08, 0, 1.36, .16, 1.18);
    box(steel, 0, .18, 0, 1.24, .06, 1.06);
    box(finish(id === 'prep_board' ? 0xe3ae71 : 0x57e7b6), 0, .25, 0, 1.15, .09, .95);
  } else {
    for (const x of [-.52, .52]) for (const z of [-.36, .36]) round(rubber, x, .045, z, .068, .09);
    box(steel, 0, .14, 0, 1.33, .16, 1, .044);
  }

  if (hot) {
    box(steel, 0, .248, 0, 1.34, .22, 1.01, .035);
    box(silver, 0, .36, 0, 1.37, .055, 1.04, .022);
    box(black, 0, .389, 0, 1.27, .031, .944, .014);
    box(steel, 0, .47, -.48, 1.34, .22, .043, .016);
    for (const x of slots) {
      dial(x, .24, .51);
      box(lamp, x - .13, .24, .51, .048, .042, .014);
      if (id === 'griddle') {
        round(steel, x, .418, 0, radius, .036);
        round(black, x, .435, 0, radius * .96, .016);
      } else if (id === 'grill') {
        for (let i = -3; i <= 3; i++) box(steel, x + i * pitch / 7, .416, 0, .023, .032, .88);
      } else {
        round(rubber, x, .415, 0, radius, .04);
        add(finishBlue, new THREE.TorusGeometry(radius * .7, .018, 6, 24).rotateX(Math.PI / 2), x, .444, 0);
        if (id === 'wok') {
          const profile = [[.42,0],[.72,.04],[1,.21],[.94,.21],[.68,.06],[.42,.03],[0,.03]];
          add(black, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(radius * r, y)), 24), x, .45, 0);
          add(silver, new THREE.TorusGeometry(radius, .013, 6, 24).rotateX(Math.PI / 2), x, .66, 0);
          box(accent, x, .64, radius + .115, .076, .064, .31, .03);
        } else {
          for (const sign of [-1, 1]) {
            box(steel, x, .46, sign * radius * .79, .04, .055, radius * .44);
            box(steel, x + sign * radius * .79, .46, 0, radius * .44, .055, .04);
          }
        }
      }
    }
  } else if (id === 'oven' || id === 'warmer') {
    const oven = id === 'oven';
    box(oven ? accent : steel, 0, .57, -.045, 1.36, .95, .91, .095);
    box(silver, 0, .541, .41, 1.28, .747, .066, .03);
    box(black, 0, .495, .446, 1.215, .563, .039, .018);
    for (const x of slots) {
      box(steel, x, .297, .485, pitch * .94, .044, .126);
      box(amber, x, .705, .471, pitch * .83, .025, .022);
    }
    if (oven) {
      dial(-.49, .886, .447);
      dial(.49, .886, .447);
      box(black, 0, .88, .445, .52, .105, .02);
      for (let i = -2; i <= 2; i++) box(amber, i * .081, .88, .46, .04, .048, .01);
    } else {
      box(silver, 0, .527, .48, 1.2, .026, .08);
      box(lamp, .49, .85, .447, .078, .032, .02);
    }
  } else if (id === 'blender') {
    for (const x of slots) {
      round(accent, x, .32, 0, .218, .266, .286);
      dial(x, .315, .25);
      round(black, x, .461, 0, .218, .056);
      round(finishBlue, x, .772, 0, .254, .574, .187);
      round(black, x, 1.07, 0, .274, .069);
      round(silver, x, 1.13, 0, .1, .063);
      for (let i = 0; i < 4; i++) box(silver, x, .59 + .1 * i, .204 + .012 * i, .088, .014, .018);
    }
  } else if (isAppliance(id)) {
    const coffee = id === 'coffee_machine';
    const soda = id === 'soda_dispenser';
    const juice = id === 'juice_machine';
    const mocktail = id === 'mocktail_station';
    box(accent, 0, .682, -.298, 1.27, 1.114, .373, .066);
    box(black, 0, .575, -.095, 1.145, .754, .045);
    box(black, 0, .228, .175, 1.22, .035, .565);
    for (let i = -8; i <= 8; i++) box(steel, i * .069, .25, .175, .024, .012, .51);
    box(accent, 0, 1.026, -.055, 1.325, .444, .896, .07);
    box(silver, 0, .825, -.05, 1.29, .05, .876);
    if (soda || juice || mocktail) {
      const colors = soda ? [0xeb3117, 0xffc423, 0x119af4] : juice ? [0xffb116, 0xff5526, 0x91c836] : [0x7ecb23, 0xf93868, 0xfda53e];
      colors.forEach((color, i) => {
        const mat = finish(color, .05, .17);
        box(mat, (i - 1) * .406, 1.038, .397, .385, .29, .036, .017);
        if (mocktail) round(mat, (i - 1) * .406, 1.302, -.075, .125, .15);
      });
    } else if (coffee) {
      box(black, 0, 1.037, .396, 1.18, .268, .042, .02);
      dial(-.45, 1.04, .424);
      dial(.45, 1.04, .424);
      box(lamp, 0, 1.039, .422, .253, .062, .015);
    } else {
      box(finishBlue, 0, 1.035, .403, 1.15, .28, .033);
      for (let i = -2; i <= 2; i++) box(silver, i * .18, 1.027, .432, .125, .132, .023);
    }
    for (const x of slots) {
      round(steel, x, .763, .22, coffee ? .134 : .082, .099);
      round(black, x, .686, .22, .05, .081);
      if (coffee) box(black, x, .754, .413, .059, .052, .3);
    }
  }
  for (const [material, parts] of batches) {
    group.add(new THREE.Mesh(mergeGeometries(parts), material));
    parts.forEach(part => part.dispose());
  }
  return group;
}
