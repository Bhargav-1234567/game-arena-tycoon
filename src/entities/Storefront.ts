import * as THREE from 'three';
import { StaticPalette } from '../services/StaticBatch.ts';

/** Exterior window bays in entrance-local coordinates. Keep the widest canopy and both door tracks clear. */
export function buildStorefront(level: number, leftSpan: number, rightSpan: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Storefront tier ' + level;
  if (level < 1) return group;
  const ink = new THREE.MeshStandardMaterial({ color: 0x21243e });
  const plum = new THREE.MeshStandardMaterial({ color: 0x6236a8 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x168697 });
  const cyan = new THREE.MeshBasicMaterial({ color: 0x63f6ff });
  const pink = new THREE.MeshBasicMaterial({ color: 0xff75dd });
  const leaves = [0x17755c, 0x33ac79, 0x84d664].map(color => new THREE.MeshStandardMaterial({ color }));
  const box = (paint: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), paint);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  for (const side of [-1, 1]) {
    const width = Math.min(4.2, (side < 0 ? leftSpan : rightSpan) - 2.65);
    if (width < .8) continue;
    const x = side * (2.4 + width / 2);
    const stripes = Math.ceil(width / .4);
    for (let i = 0; i < stripes; i++) {
      const center = x + (i + .5 - stripes / 2) * width / stripes;
      const paint = i % 2 ? plum : teal;
      box(paint, width / stripes, .08, .91, center, 2.58, .49).rotation.x = .29;
      box(paint, width / stripes, .16, .07, center, 2.38, .925);
    }
    box(ink, width, .065, .1, x, 2.29, .92);

    if (level >= 2) {
      // Window boxes sit above the sill, outside the sliding door pockets.
      const span = Math.min(1.85, width - .12);
      box(ink, span, .26, .34, x, .61, .23);
      box(teal, span + .04, .055, .38, x, .74, .23);
      for (let i = 0; i < 9; i++) {
        const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(.14), leaves[i % 3]);
        plant.position.set(x + (i - 4) * (span - .26) / 8, .8, .23);
        plant.scale.y = 1 + (i % 3) * .42;
        plant.rotation.z = Math.sin(i * 2) * .5;
        group.add(plant);
      }
    }
    if (level >= 3) {
      box(side < 0 ? cyan : pink, width, .038, .024, x, 2.29, .977);
      box(ink, .13, 2.52, .12, side * 1.18, 1.32, .14);
      box(side < 0 ? cyan : pink, .054, 2.39, .024, side * 1.18, 1.32, .202);
      box(ink, .38, .09, .3, side * 1.5, 2.54, .19);
      box(cyan, .31, .035, .23, side * 1.5, 2.48, .19);
    }
  }
  new StaticPalette().batch(group);
  return group;
}
