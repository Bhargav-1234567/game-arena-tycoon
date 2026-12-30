import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function buildAirConditioner(tier: number, interior = false): THREE.Group {
  const model = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xd8e4e9, roughness: .45 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xc3d3dc, metalness: .42, roughness: .45 });
  const vent = new THREE.MeshStandardMaterial({ color: 0x485767 });
  const display = new THREE.MeshBasicMaterial({ color: 0x9cf4dc });
  const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  };
  if (tier === 3) {
    // Mount the rear plate against the wall, with both outlets facing into the room.
    const y = interior ? 2 : 1.98;
    const depth = interior ? .15 : .11;
    box(metal, 1.47, .26, depth, 0, y, -depth / 2);
    const casing = new THREE.Mesh(new RoundedBoxGeometry(1.58, .32, .28, 2, .046), white);
    casing.position.set(0, y, .047);
    model.add(casing);
    for (const side of [-1, 1]) {
      const x = side * .369;
      box(vent, .71, .106, .022, x, y - .076, .194);
      for (const offset of [-.026, .012]) {
        box(metal, .68, .009, .044, x, y - .076 + offset, .211).rotation.x = .32;
      }
      box(vent, .65, .008, .052, x, y + .16, .055);
    }
    box(vent, .19, .066, .014, .59, y + .063, .191);
    box(display, .074, .014, .008, .56, y + .063, .201);
    box(display, .018, .018, .008, .65, y + .063, .201);
  } else {
    const duct = tier >= 4;
    const length = interior && duct ? 1.9 : [1.12, 1.44, 1.45, 2.7, 3.2][tier - 1];
    const y = duct ? 2.02 : interior ? 2 : 1.98;
    box(duct ? metal : white, length, duct ? .29 : .33, .30, 0, y, 0);
    for (let slot = 0; slot < 4; slot++) {
      box(vent, length * .78, .018, .025, 0, y - .10 + slot * .039, .165);
    }
    if (tier === 2) box(display, .18, .041, .024, .47, y + .11, .157);
    if (tier === 5 && interior) {
      // Keep the control display on the duct, above the office chart.
      box(display, .12, .05, .02, .84, y, .16);
    } else if (tier === 5) {
      box(white, .26, .3, .11, length / 2 - .18, 1.48, .02);
      box(display, .16, .084, .017, length / 2 - .18, 1.54, .084);
    }
  }
  // Only the materials used by this tier belong to the scene.
  for (const material of [white, metal, vent, display]) {
    if (!model.children.some(child => child instanceof THREE.Mesh && child.material === material)) material.dispose();
  }
  batchFixtures(model);
  return model;
}
