import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const VR_UNLOCK_LEVEL = 8;
export const VR_ROOM_PRICES = [2400, 4200, 6800, 10500, 16000];
export const VR_SESSION_PRICES = [80, 115, 155, 205, 270];
export const VR_EQUIPMENT = [
  { name: 'Headset', benefit: 'Session income +$10', price: 320 },
  { name: 'Tracking sensors', benefit: 'Session income +$6', price: 260 },
  { name: 'Haptic controllers', benefit: 'Session income +$8', price: 300 },
  { name: 'Charging dock', benefit: 'Active power -0.02 kW', price: 230 },
  { name: 'Sanitizing station', benefit: 'Turnaround 0.5 s faster', price: 200 },
  { name: 'Spectator display', benefit: 'Guest satisfaction +3', price: 280 },
  { name: 'Safety partitions', benefit: 'Guest satisfaction +2', price: 240 }
] as const;

export const VR_BELT_HEIGHT = .16;
export const VR_BELT_CENTER_Z = .25;
export const VR_SESSION_SECONDS = 10;
export const VR_HEADSET_SECONDS = 1.15;

function rounded(parent: THREE.Group, material: THREE.Material, size: [number, number, number], x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * .36), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function pipe(parent: THREE.Group, material: THREE.Material, points: THREE.Vector3[], radius: number): void {
  const curve = new THREE.CatmullRomCurve3(points);
  parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 8, false), material));
}

export function buildVRHeadset(): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xe3eaf2, roughness: .35 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x141b27, roughness: .84 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x183853, metalness: .45, roughness: .18 });
  rounded(group, shell, [.218, .094, .084], 0, 0, .019);
  rounded(group, visor, [.192, .075, .025], 0, 0, .064);
  rounded(group, rubber, [.207, .083, .025], 0, 0, -.028);
  for (const side of [-1, 1]) {
    rounded(group, rubber, [.019, .029, .13], side * .095, .015, -.074);
  }
  rounded(group, rubber, [.18, .026, .021], 0, .015, -.136);
  rounded(group, shell, [.058, .029, .025], 0, .015, -.144);
  return group;
}


export function buildVRController(material: THREE.Material, accent: THREE.Material): THREE.Group {
  const grip = new THREE.Group();
  rounded(grip, material, [.042, .105, .047], 0, -.02, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.038, .007, 6, 20), accent);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, .045, .015);
  grip.add(ring);
  return grip;
}

export function buildVRRoom(tier: number, equipment: readonly number[]): THREE.Group {
  const room = new THREE.Group();
  const accent = [0x49dbce, 0x5d9ef4, 0xa182ed, 0xef8aba, 0xffc677][tier - 1];
  const steel = new THREE.MeshStandardMaterial({ color: 0x607584, metalness: .55, roughness: .32 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x242c38, metalness: .25, roughness: .53 });
  const belt = new THREE.MeshStandardMaterial({ color: 0x111820, roughness: .95 });
  const tread = new THREE.MeshStandardMaterial({ color: 0x2d3742, roughness: .84 });
  const light = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: .45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x81bdcb, transparent: true, opacity: .22, roughness: .22, depthWrite: false });
  const panel = new THREE.MeshStandardMaterial({ color: 0x162842, emissive: 0x305685, emissiveIntensity: .65 });
  rounded(room, belt, [2.77, .034, 2.32], 0, .018, 0);
  rounded(room, frame, [1.28, .11, 1.76], 0, .085, .22);
  rounded(room, belt, [.86, .05, 1.54], 0, VR_BELT_HEIGHT - .025, VR_BELT_CENTER_Z);
  for (let index = 0; index < 18; index++) {
    const slat = rounded(room, tread, [.8, .006, .017], 0, VR_BELT_HEIGHT, 0);
    slat.name = 'VR belt tread';
    slat.userData.beltOffset = index / 18;
    slat.position.z = VR_BELT_CENTER_Z - .72 + index / 18 * 1.44;
  }
  for (const side of [-1, 1]) {
    rounded(room, steel, [.10, .07, 1.68], side * .52, .13, .23);
    rounded(room, light, [.032, .013, .77], side * .52, .167, .21);
    pipe(room, steel, [
      new THREE.Vector3(side * .56, .12, -.48),
      new THREE.Vector3(side * .62, .54, -.44),
      new THREE.Vector3(side * .62, 1.04, -.32),
      new THREE.Vector3(side * .62, 1.06, .27)
    ], .035);
    rounded(room, frame, [.095, .075, .38], side * .62, 1.06, .28);
    pipe(room, steel, [new THREE.Vector3(side * 1.12, .05, -.91),
      new THREE.Vector3(side * 1.12, .73, -.91), new THREE.Vector3(side * 1.12, 1.58 + tier * .09, -.91)], .026);
    rounded(room, frame, [.13 + equipment[1] * .015, .105, .08], side * 1.12, 1.58 + tier * .09, -.85);
    rounded(room, light, [.025, .018, .025], side * 1.12, 1.57 + tier * .09, -.797);
    if (tier >= 3 || equipment[6] > 1) {
      const height = .68 + equipment[6] * .1;
      rounded(room, glass, [.024, height, 1.24], side * 1.27, height / 2 + .12, -.13);
      for (const z of [-.73, .45]) rounded(room, steel, [.043, height + .12, .045], side * 1.27, height / 2 + .07, z);
    }
  }
  rounded(room, frame, [.65, .08, .32], 0, .04, -.93);
  rounded(room, steel, [.105, 1.32, .12], 0, .73, -.97);
  const width = .58 + tier * .08 + equipment[5] * .065;
  rounded(room, frame, [width, .47 + tier * .035, .085], 0, 1.49, -.99);
  rounded(room, panel, [width - .07, .41 + tier * .035, .016], 0, 1.49, -.94);
  for (let i = 0; i < 5; i++) {
    rounded(room, light, [.049, .04 + i * .041, .011], (i - 2) * .081, 1.34 + i * .02, -.928);
  }
  rounded(room, frame, [.67, .064, .29], -.84, .82, -.84);
  rounded(room, steel, [.08, .82, .075], -.84, .43, -.94);
  const dock = buildVRHeadset();
  dock.scale.setScalar(.86 + equipment[0] * .055);
  dock.position.set(-.87, .915, -.84);
  room.add(dock);
  const chargerWidth = .15 + equipment[3] * .018;
  rounded(room, steel, [chargerWidth, .039, .15], -.58, .873, -.83);
  for (let i = 0; i < 2; i++) {
    const controller = buildVRController(frame, light);
    controller.position.set(-1.08 + i * .125, .921, -.70);
    controller.scale.setScalar(.78 + equipment[2] * .073);
    room.add(controller);
  }
  rounded(room, steel, [.29, .05, .29], .91, .04, -.92);
  rounded(room, frame, [.064, .87, .065], .91, .48, -.93);
  const sanitizer = new THREE.Mesh(new THREE.CylinderGeometry(.066, .079, .12 + equipment[4] * .025, 14), steel);
  sanitizer.position.set(.91, .94, -.92);
  room.add(sanitizer);
  rounded(room, light, [.075, .033, .10], .91, 1.055 + equipment[4] * .0125, -.889);
  if (tier >= 4) {
    pipe(room, steel, [new THREE.Vector3(-1.12, 1.68, -.96), new THREE.Vector3(-.84, 2.09, -.96),
      new THREE.Vector3(.84, 2.09, -.96), new THREE.Vector3(1.12, 1.68, -.96)], .036);
    rounded(room, light, [tier === 5 ? 1.52 : .65, .04, .04], 0, 2.08, -.925);
  }
  return room;
}
