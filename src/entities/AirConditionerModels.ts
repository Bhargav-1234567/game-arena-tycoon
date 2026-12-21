import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';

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
  };
  if (tier === 3) {
    const center = interior ? .31 : .61;
    box(white, .92, .16, .92, 0, 2.08, center);
    box(metal, .41, .025, .41, 0, 1.985, center);
    for (const offset of [-.34, .34]) {
      box(vent, .66, .025, .07, 0, 1.985, center + offset);
      box(vent, .07, .025, .56, offset, 1.985, center);
    }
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
