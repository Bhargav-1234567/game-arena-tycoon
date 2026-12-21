import * as THREE from 'three';
import type { CharacterAppearance } from './CharacterAppearance.ts';
import { squareFaceTexture } from './CharacterFaces.ts';

const cube = new THREE.BoxGeometry();
type Paint = string | number;

// Emit rigid box vertices into one indexed skin. Bone inverses give rest positions
// even when the comparison is made midway through a seated or walking animation.
export function buildSquareCharacter(model: THREE.Group, skeleton: THREE.Skeleton) {
  const look: CharacterAppearance = model.userData.appearance ?? model.userData.customHuman.defaultAppearance;
  const skin: number = model.userData.skinTone ?? 0xc38762;
  const { shirtColor: shirt, pantsColor: pants, accentColor: trim, hairColor: hair,
    shoeColor: shoes, soleColor: soles, frameColor: frames } = look;
  const face = squareFaceTexture(skin, model.userData.faceExpression);
  const ids = new Map(skeleton.bones.map((b, i) => [b.name.replaceAll('.', ''), i]));
  const rest = skeleton.boneInverses.map(m => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()));
  const pos = (name: string) => rest[ids.get(name)!];
  const vertices: number[] = [], colors: number[] = [], normals: number[] = [], uv: number[] = [];
  const indices: number[] = [], joints: number[] = [], weights: number[] = [];
  const paint = new THREE.Color();
  const box = (joint: string, color: Paint, x: number, y: number, z: number,
    w: number, h: number, d: number, detail: 'face' | 'shirt' | 'flare' | '' = '', angle = 0) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const id = ids.get(joint)!;
    const origin = rest[id];
    const start = vertices.length / 3;
    const { position: p, normal: n, uv: tex } = cube.attributes;
    paint.set(color);
    for (let i = 0; i < p.count; i++) {
      const front = detail === 'face' && n.getZ(i) === 1 && face;
      const flare = detail === 'flare' && p.getY(i) < 0 ? 1.24 : 1;
      const dx = p.getX(i) * w * flare, dy = p.getY(i) * h;
      const height = y + dy * cos + dx * sin;
      vertices.push(origin.x + x + dx * cos - dy * sin, origin.y + height, origin.z + z + p.getZ(i) * d * flare);
      normals.push(n.getX(i) * cos - n.getY(i) * sin, n.getX(i) * sin + n.getY(i) * cos, n.getZ(i));
      if (front) {
        colors.push(1, 1, 1);
        uv.push(.05 + tex.getX(i) * .90, .05 + tex.getY(i) * .90);
      } else {
        colors.push(paint.r, paint.g, paint.b);
        uv.push(.01, .01);
      }
      // Keep the waist connected while the upper body leans over a desk.
      const chest = detail === 'shirt' ? THREE.MathUtils.clamp((height + .39) / .4, 0, 1) : 1;
      joints.push(id, ids.get('Hips')!, 0, 0);
      weights.push(chest, 1 - chest, 0, 0);
    }
    for (const index of cube.index!.array) indices.push(start + index);
  };

  const half = Math.abs(pos('UpperArmL').x) - .027;
  const waist = pos('Hips').y - pos('Chest').y;
  const long = ['hoodie', 'blazer', 'overshirt'].includes(look.top);
  const skirt = look.bottoms.endsWith('skirt');
  box('Chest', shirt, 0, (waist + .09) / 2, 0, half * 2, .15 - waist, .188, 'shirt');
  box('Neck', skin, 0, .016, 0, .117, .135, .114);
  box('Hips', pants, 0, -.067, 0, .348, .092, .182);
  if (look.top === 'hoodie') {
    box('Chest', shirt, 0, .095, -.085, .266, .105, .128);
    for (const s of [-1, 1]) box('Chest', trim, .04 * s, .037, .098, .009, .115, .009);
  } else if (look.top === 'blazer' || look.top === 'overshirt') {
    box('Chest', trim, 0, .033, .096, look.top === 'blazer' ? .065 : .112, .151, .008);
    for (const s of [-1, 1]) box('Chest', shirt, .057 * s, .026, .103, .047, .15, .014);
    box('Chest', trim, -.103, .025, .098, .056, .018, .01);
  } else if (look.top === 'polo') {
    box('Chest', trim, 0, .111, 0, .19, .032, .202);
    box('Chest', trim, 0, .063, .096, .022, .08, .008);
  } else if (look.top === 'wrap_blouse') {
    box('Chest', trim, 0, -.24, 0, half * 2 + .008, .035, .198, 'shirt');
  }
  if (look.neckwear !== 'none') {
    const scarf = look.neckwear === 'knit_scarf';
    box('Neck', trim, 0, .004, 0, .204, scarf ? .063 : .034, .199);
    box('Chest', trim, scarf ? .075 : 0, scarf ? .018 : .088, .117, .05, scarf ? .216 : .063, .028);
  }

  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const arm = 'UpperArm' + side, elbow = 'Forearm' + side, hand = 'Hand' + side;
    const thigh = 'Thigh' + side, shin = 'Shin' + side, foot = 'Foot' + side;
    const upper = pos(arm).y - pos(elbow).y, lower = pos(elbow).y - pos(hand).y;
    const sleeve = look.top === 'raglan' ? trim : shirt;
    box(arm, sleeve, s * .025, long ? -upper / 2 + .015 : -.056, 0, .124, long ? upper + .057 : .207, .149);
    if (!long) box(arm, skin, s * .045, -.209, .012, .088, .139, .103);
    box(elbow, long ? shirt : skin, s * .004, -lower / 2, .012, long ? .104 : .086, lower + .023, .103);
    box(hand, skin, 0, -.054, .012, .107, .121, .114);
    const thighLength = pos(thigh).y - pos(shin).y, calfLength = pos(shin).y - pos(foot).y;
    const bare = skirt || look.bottoms === 'shorts';
    box(thigh, bare ? skin : pants, 0, -thighLength / 2, 0, bare ? .117 : .166, thighLength + .022, bare ? .132 : .171);
    if (bare) {
      const drop = skirt ? .323 : .242;
      box(thigh, pants, skirt ? -s * .01 : 0, -drop / 2 + .01, 0, .175, drop, .192, skirt ? 'flare' : '');
      if (look.bottoms === 'pleated_skirt') for (const offset of [-.054, .013, .074]) {
        box(thigh, pants, offset, -.15, .109, .035, .313, .025);
      }
    }
    box(shin, bare ? skin : pants, 0, -calfLength / 2, 0, bare ? .109 : .149, calfLength + .018, bare ? .122 : .155);
    if (look.bottoms === 'joggers') box(shin, trim, 0, .03 - calfLength, 0, .153, .03, .16);
    if (look.bottoms === 'jeans') box(thigh, pants, s * .083, -.086, .022, .009, .101, .112);
    const floor = -pos(foot).y;
    box(foot, soles, 0, floor + .013, .05, .159, .026, .267);
    box(foot, shoes, 0, floor + .061, .05, .153, .072, .258);
    if (look.shoes === 'boots' || look.shoes === 'high_tops') {
      const cuff = look.shoes === 'boots' ? .135 : .068;
      box(foot, shoes, 0, floor + .094 + cuff / 2, .002, .158, cuff, .178);
    }
    if (look.shoes !== 'loafers') for (const z of [.108, .133]) box(foot, soles, 0, floor + .1, z, .086, .008, .012);
  }

  box('Head', skin, 0, .056, 0, .212, .209, .183, 'face');
  const cap = look.headwear === 'baseball_cap', beanie = look.headwear === 'beanie';
  box('Head', hair, 0, .157, -.004, .227, .05, .204);
  box('Head', hair, 0, .089, -.085, .225, .127, .043);
  if (look.hair === 'side_part' || look.hair === 'quiff') {
    box('Head', hair, -.034, .139, .088, .151, .049, .035);
    if (look.hair === 'quiff' && !cap && !beanie) box('Head', hair, 0, .186, .065, .181, .044, .085);
  } else if (look.hair === 'curls') {
    for (const x of [-.079, 0, .079]) box('Head', hair, x, x ? .144 : .159, .088, .073, .058, .048);
  } else if (look.hair === 'bob') {
    box('Head', hair, 0, .005, -.104, .226, .164, .045);
    for (const s of [-1, 1]) box('Head', hair, s * .109, .038, -.029, .026, .197, .141);
  } else if (look.hair === 'bun') {
    box('Head', hair, 0, .151, -.121, .093, .085, .083);
  } else if (look.hair === 'ponytail' || look.hair === 'braid') {
    const braid = look.hair === 'braid';
    box('Head', hair, 0, -.006, -.125, braid ? .052 : .087, .247, .062);
    box('Head', trim, 0, braid ? -.108 : .084, -.125, braid ? .06 : .091, .022, .066);
  }
  if (cap || beanie) {
    box('Head', trim, 0, .177, 0, .245, .087, .225);
    if (cap) box('Head', trim, 0, .137, .144, .215, .016, .095);
    else box('Head', shirt, 0, .144, 0, .25, .028, .23);
  }
  for (const s of [-1, 1]) {
    box('Head', skin, s * .109, .05, .003, .022, .055, .043);
    if (look.headwear === 'headphones') {
      box('Head', frames, s * .12, .108, 0, .015, .166, .034);
      box('Head', trim, s * .126, .053, 0, .039, .077, .074);
    }
    if (look.glasses !== 'none') {
      const x = s * .047;
      if (look.glasses === 'round') {
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4;
          box('Head', frames, x + Math.cos(angle) * .033, .066 + Math.sin(angle) * .033, .099,
            .007, .03, .009, '', angle);
        }
      } else {
        for (const sign of [-1, 1]) {
          box('Head', frames, x + sign * .036, .066, .099, .008, .061, .009);
          box('Head', frames, x, .066 + sign * .03, .099, .079, .008, .01);
        }
      }
      box('Head', frames, s * .094, .076, .05, .025, .009, .102);
    }
  }
  if (look.glasses !== 'none') box('Head', frames, 0, .07, .099, .022, .009, .01);
  if (look.headwear === 'headphones') box('Head', frames, 0, .191, 0, .255, .015, .034);

  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, map: face }));
  mesh.name = 'Square character';
  mesh.userData.ownedCharacterGeometry = true;
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.frustumCulled = false;
  return mesh;
}
