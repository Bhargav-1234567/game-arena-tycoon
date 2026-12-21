import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';

export function generatorSlot(index: number): { x: number; z: number } {
  return { x: 1.95, z: 1.5 + index };
}

export function buildGeneratorModel(tier: number, running: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Generator tier ' + tier;
  const casing = new THREE.MeshStandardMaterial({
    color: [0xd3a044, 0x478092, 0xb68548, 0x657a8d, 0x429485][tier - 1], roughness: .61, metalness: .16,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x475361, roughness: .48, metalness: .45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x202730, roughness: .8 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb29668, roughness: .5, metalness: .38 });
  const screen = new THREE.MeshBasicMaterial({ color: running ? 0x67efb5 : 0xef7261 });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const item = new THREE.Mesh(geometry, material);
    item.position.set(x, y, z);
    item.castShadow = true;
    group.add(item);
    return item;
  };
  const box = (material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
    mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z);
  const cylinder = (material: THREE.Material, x: number, y: number, z: number, radius: number, length: number) =>
    mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material, x, y, z);

  for (const z of [-.34, .34]) box(dark, 0, .09, z, 1.62, .15, .11);
  for (const x of [-.61, .61]) for (const z of [-.34, .34]) box(steel, x, .038, z, .16, .075, .14);

  if (tier <= 2) {
    const height = tier === 1 ? .76 : .91;
    for (const x of [-.72, .72]) for (const z of [-.37, .37]) cylinder(steel, x, height / 2, z, .023, height);
    for (const z of [-.37, .37]) box(steel, 0, height, z, 1.47, .045, .045);
    for (const x of [-.72, .72]) box(steel, x, height, 0, .045, .045, .77);
    box(casing, -.26, height - .09, 0, .79, .17, .52);
    cylinder(brass, -.47, height + .015, -.04, .066, .042);
    box(steel, -.24, .33, 0, .61, .32, .45);
    const alternator = cylinder(dark, .31, .39, 0, .21, .48);
    alternator.rotation.z = Math.PI / 2;
    if (tier === 2) {
      box(casing, .52, .56, .04, .29, .46, .58);
      box(dark, .51, .46, .34, .23, .22, .028);
    }
  } else {
    const height = tier === 3 ? .93 : tier === 4 ? 1.11 : 1.27;
    box(casing, 0, .16 + height / 2, 0, 1.48, height, .79);
    box(dark, 0, height + .19, 0, 1.53, .065, .82);
    box(steel, -.42, height * .57 + .15, .407, .50, height * .71, .026);
    for (let row = 0; row < 6; row++) {
      box(dark, -.42, .39 + row * .081, .426, .38, .028, .022);
    }
    box(steel, .19, height * .57 + .15, .412, .56, height * .71, .03);
    box(dark, .41, height * .55 + .15, .43, .032, .13, .03);
    if (tier >= 4) {
      for (const x of [-.55, .51]) cylinder(dark, x, height + .36, -.23, .05, .29);
      box(steel, -.22, height + .25, .04, .48, .07, .31);
    }
    if (tier === 5) {
      for (const x of [-.63, .63]) box(steel, x, height / 2 + .15, .425, .08, height, .04);
      box(screen, 0, .29, .451, 1.12, .023, .024);
    }
  }
  const panelY = tier <= 2 ? .54 : tier === 3 ? .98 : tier === 4 ? 1.13 : 1.3;
  box(dark, .28, panelY, .43, .44, .20, .06);
  box(screen, .22, panelY + .024, .467, .19, .071, .015);
  for (const x of [.37, .44]) {
    const dial = cylinder(brass, x, panelY - .038, .467, .026, .018);
    dial.rotation.x = Math.PI / 2;
  }
  batchFixtures(group);
  return group;
}
