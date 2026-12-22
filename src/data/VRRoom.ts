import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batchFixtures } from '../services/StaticBatch.ts';
import { VR_REGION } from './world-layout.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loungeArtwork } from '../services/LoungeArtwork.ts';

export const VR_UNLOCK_LEVEL = 8;
export const VR_UNLOCK_WING = 7;
export const VR_UNLOCK_REPUTATION = 65;
export const VR_BAY_SIZE = 4;
export const VR_GRID_SIZE = 4;
export const VR_MAX_SYSTEMS = 6;
export const VR_ADDITIONAL_SYSTEM_PRICE = 2400;
export interface VRWingStatus {
  count: number;
  expansion: number;
  experience: number;
  reputation: number;
}
export function vrWingUnlocked(status: VRWingStatus): boolean {
  return status.count > 0 || (status.expansion >= VR_UNLOCK_WING && status.experience >= VR_UNLOCK_LEVEL &&
    status.reputation >= VR_UNLOCK_REPUTATION);
}
const VR_BAY_ORDER = [[0, 2], [0, 1], [0, 0], [1, 0], [1, 1], [2, 0], [2, 1], [3, 0], [3, 1], [0, 3]] as const;
export type VRLayout = boolean | 'corner';
export const VR_BAY_WIDTH = 3;
export function vrBaySlot(index: number, legacy: VRLayout = false) {
  if (!legacy) {
    return { gridX: VR_REGION.minX + index % 4 * VR_BAY_WIDTH,
      gridZ: VR_REGION.maxZ - (2 - Math.floor(index / 4)) * VR_BAY_SIZE };
  }
  if (legacy === 'corner') {
    const [column, row] = VR_BAY_ORDER[index];
    return { gridX: -10 + column * VR_BAY_SIZE, gridZ: -18 + row * VR_BAY_SIZE };
  }
  return { gridX: -8 + index % VR_GRID_SIZE * VR_BAY_SIZE,
    gridZ: -10 - Math.floor(index / VR_GRID_SIZE) * VR_BAY_SIZE };
}
export const VR_ROOM_PRICES = [2400, 4200, 6800, 10500, 16000];
export const VR_SESSION_PRICES = [80, 115, 155, 205, 270];
export const VR_EQUIPMENT = [
  { name: 'Headset', benefit: 'Session income +$10', price: 320 },
  { name: 'Tracking sensors', benefit: 'Session income +$6', price: 260 },
  { name: 'Haptic controllers', benefit: 'Session income +$8', price: 300 },
  { name: 'Charging dock', benefit: 'Low-power charging · +0.005 kW peak', price: 230 },
  { name: 'Sanitizing station', benefit: 'Turnaround 0.5 s faster', price: 200 },
  { name: 'Spectator display', benefit: 'Guest satisfaction +3', price: 280 },
  { name: 'Safety partitions', benefit: 'Guest satisfaction +2', price: 240 }
] as const;

export const VR_BELT_HEIGHT = .16;
export const VR_BELT_CENTER_Z = .25;
export const VR_SESSION_SECONDS = 10;
export const VR_HEADSET_SECONDS = 1.15;
const HARDWARE_FINISH = [0x303843, 0x48687c, 0x6b5995, 0x296f8c, 0xd2dce8];
const HARDWARE_RGB = [0x70a5b9, 0x43b6dc, 0xab87ff, 0x54ead9, 0xf6b5ff];

// Keep the close model untouched. Build lighter geometry only for the first
// instance of a matching set at arena scale, preserving local coordinates.
const farShapes = new WeakMap<THREE.Mesh, () => THREE.BufferGeometry>();

export function distantVRShape(mesh: THREE.Mesh): THREE.BufferGeometry | undefined {
  const factory = farShapes.get(mesh);
  if (factory) return factory();
  return distantCurve(mesh.geometry);
}

function distantCurve(geometry: THREE.BufferGeometry): THREE.BufferGeometry | undefined {
  if (geometry instanceof THREE.TorusGeometry) {
    const p = geometry.parameters;
    return new THREE.TorusGeometry(p.radius, p.tube, 5, Math.min(28, p.tubularSegments), p.arc);
  }
  if (geometry instanceof THREE.LatheGeometry) {
    const p = geometry.parameters;
    return new THREE.LatheGeometry(p.points, 28, p.phiStart, p.phiLength);
  }
  return undefined;
}

function rememberBatch(merged: THREE.Mesh, parts: THREE.Mesh[]): void {
  // Capture geometry recipes only, never the parent scene or facility.
  const recipes = parts.map(part => {
    const matrix = part.matrix.clone();
    const shape = farShapes.get(part);
    const geometry = shape ? undefined : part.geometry;
    return () => (shape ? shape() : distantCurve(geometry!) ?? geometry!.clone()).applyMatrix4(matrix);
  });
  farShapes.set(merged, () => mergeGeometries(recipes.map(create => create()))!);
}

function rounded(parent: THREE.Group, material: THREE.Material, size: [number, number, number], x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, Math.min(...size) * .36), material);
  farShapes.set(mesh, () => new THREE.BoxGeometry(...size).toNonIndexed());
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function buildVRHeadset(level = 1): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: HARDWARE_FINISH[level - 1], roughness: .35 });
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
  if (level >= 2) {
    const led = new THREE.MeshBasicMaterial({ color: HARDWARE_RGB[level - 1] });
    rounded(group, led, [.154, .009 + level * .001, .008], 0, -.028, .078);
    if (level >= 4) for (const side of [-1, 1]) rounded(group, led, [.019, .043, .012], side * .078, .012, .073);
  }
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

export function buildVRBlaster(): THREE.Group {
  const prop = new THREE.Group();
  prop.name = 'VR game blaster';
  const shell = new THREE.MeshStandardMaterial({ color: 0x4484a3, roughness: .48 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x263047, roughness: .76 });
  const accent = new THREE.MeshBasicMaterial({ color: 0x64e8fc });
  const tip = new THREE.MeshStandardMaterial({ color: 0xffa244, roughness: .52 });
  rounded(prop, shell, [.105, .102, .31], 0, .044, .112);
  rounded(prop, grip, [.064, .122, .076], 0, -.031, .012).rotation.x = -.12;
  rounded(prop, grip, [.096, .038, .102], 0, -.023, .174);
  rounded(prop, accent, [.106, .021, .134], 0, .054, .126);
  rounded(prop, tip, [.093, .083, .041], 0, .044, .263);
  rounded(prop, accent, [.056, .041, .008], 0, .044, .286);
  batchFixtures(prop);
  prop.traverse((part) => { if (part instanceof THREE.Mesh) part.userData.ownedVRGeometry = true; });
  return prop;
}

function buildVRMonitor(level: number, tier: number, casing: THREE.Material, metal: THREE.Material, accent: THREE.Material): THREE.Group {
  const monitor = new THREE.Group();
  monitor.name = 'Spectator display';
  const width = [.74, .91, 1.05, 1.22, 1.36][level - 1];
  const height = [.46, .49, .48, .52, .57][level - 1];
  const depth = [.105, .083, .066, .062, .053][level - 1];
  const curvature = [.0, .0, .024, .063, .099][level - 1];
  const bezel = [.039, .030, .026, .020, .014][level - 1];
  const screenY = 1.43 + (level - 1) * .025;
  const black = new THREE.MeshStandardMaterial({ color: 0x141a27, roughness: .36 });
  const curve = (geometry: THREE.BufferGeometry) => {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, position.getZ(i) + curvature * (position.getX(i) / (width / 2)) ** 2);
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  const baseDepth = level >= 3 ? .25 : .30;
  rounded(monitor, casing, [width * .46, .053, baseDepth], 0, .027, .04);
  const stand = rounded(monitor, metal, [level >= 3 ? .09 : .136, screenY - .12, .113], 0, screenY / 2 - .034, -.011);
  if (level >= 4) stand.rotation.x = -.075;
  if (level >= 2) rounded(monitor, black, [.095, .102, .094], 0, screenY - .106, -.065);
  if (level >= 3) rounded(monitor, accent, [.014, screenY * .69, .011], 0, screenY * .48, .054);
  const housing = new THREE.Mesh(curve(new THREE.BoxGeometry(width, height, depth, 24, 1, 1)), casing);
  housing.position.y = screenY;
  monitor.add(housing);
  const mask = new THREE.Mesh(curve(new THREE.BoxGeometry(width - .012, height - .012, .014, 24, 1, 1)), black);
  mask.position.set(0, screenY, depth / 2 + .003);
  monitor.add(mask);
  const image = loungeArtwork(width - 2 * bezel, height - 2 * bezel, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#172744');
    sky.addColorStop(.58, '#604591');
    sky.addColorStop(1, '#15273d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12; i++) {
      const h = 33 + ((i * 59 + tier * 29) % 172);
      ctx.fillStyle = i % 2 ? '#26324c' : '#242541';
      ctx.fillRect(i * 44, 310 - h, 38, h + 110);
      ctx.fillStyle = '#88d9e5';
      ctx.fillRect(i * 44 + 13, 323 - h, 4, 13);
    }
    ctx.fillStyle = '#232d48';
    ctx.beginPath(); ctx.moveTo(247, 275); ctx.lineTo(435, 512); ctx.lineTo(69, 512); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#76dbec'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(241, 292); ctx.lineTo(128, 512); ctx.moveTo(259, 292); ctx.lineTo(373, 512); ctx.stroke();
    ctx.strokeStyle = '#c4f7fb'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(256, 236, 13, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#e5f6ff';
    ctx.font = '700 23px system-ui'; ctx.fillText('LIVE', 23, 39);
    ctx.fillStyle = '#63e5dc'; ctx.fillRect(24, 464, 86, 9);
    if (level >= 4) {
      ctx.strokeStyle = '#72ddff'; ctx.strokeRect(413, 405, 69, 65);
      ctx.beginPath(); ctx.moveTo(425, 452); ctx.lineTo(440, 440); ctx.lineTo(453, 443); ctx.lineTo(470, 420); ctx.stroke();
    }
  });
  image.geometry.dispose();
  image.geometry = curve(new THREE.PlaneGeometry(width - 2 * bezel, height - 2 * bezel, 24, 1));
  image.position.set(0, screenY + .006, depth / 2 + .012);
  monitor.add(image);
  rounded(monitor, accent, [.016, .009, .01], 0, screenY - height / 2 + .009, depth / 2 + .015);
  if (level >= 4) rounded(monitor, accent, [width * .36, .011, .025], 0, .055, .15);
  monitor.position.z = -.98;
  return monitor;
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
  const equipmentFinish = (index: number) => new THREE.MeshStandardMaterial({
    color: HARDWARE_FINISH[equipment[index] - 1], metalness: .28, roughness: .45
  });
  const equipmentLight = (index: number) => new THREE.MeshBasicMaterial({ color: HARDWARE_RGB[equipment[index] - 1] });
  const halo = (radius: number, y: number, z: number, material: THREE.Material, arc = Math.PI * 2) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, .019, 8, 48, arc), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y, z);
    room.add(mesh);
  };
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(.77 + tier * .025, .81 + tier * .022, .146, 40), frame);
  deck.position.set(0, .077, VR_BELT_CENTER_Z);
  room.add(deck);
  const radius = .76 + tier * .024;
  const profile = [[0, VR_BELT_HEIGHT], [.2, VR_BELT_HEIGHT], [radius * .66, .166],
    [radius * .87, .19], [radius, .218]].map(([x, y]) => new THREE.Vector2(x, y));
  const platform = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), belt);
  platform.name = 'Concave walking platform';
  platform.position.z = VR_BELT_CENTER_Z;
  room.add(platform);
  halo(radius, .214, VR_BELT_CENTER_Z, tier === 1 ? steel : light);
  if (tier >= 3) halo(.8 + tier * .022, .066, VR_BELT_CENTER_Z, light);
  const centerPad = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .008, 32), tread);
  centerPad.position.set(0, .163, VR_BELT_CENTER_Z);
  room.add(centerPad);
  const motion = new THREE.Group();
  motion.name = 'VR motion indicator';
  motion.position.set(0, .221, VR_BELT_CENTER_Z);
  const indicator = new THREE.Mesh(new THREE.TorusGeometry(radius - .021, .009, 6, 24, Math.PI * (.15 + tier * .055)), light);
  indicator.rotation.x = -Math.PI / 2;
  motion.add(indicator);
  room.add(motion);
  const sensorFinish = equipmentFinish(1), sensorLight = equipmentLight(1);
  for (const side of [-1, 1]) {
    const sensorY = 1.47 + equipment[1] * .095;
    rounded(room, steel, [.052 + equipment[1] * .007, sensorY, .049], side * 1.12, sensorY / 2, -.91);
    rounded(room, sensorFinish, [.13 + equipment[1] * .024, .071 + equipment[1] * .012, .09], side * 1.12, sensorY, -.85).name = 'Tracking sensor';
    for (let lens = 0; lens < Math.ceil(equipment[1] / 2); lens++) {
      rounded(room, sensorLight, [.023, .019, .02], side * 1.12 + (lens - (Math.ceil(equipment[1] / 2) - 1) / 2) * .045, sensorY, -.797);
    }
    {
      const height = equipment[6] === 1 ? .27 : .68 + equipment[6] * .1;
      const depth = .72 + equipment[6] * .1;
      rounded(room, glass, [.024, height, depth], side * 1.23, height / 2 + .12, -.13).name = 'Safety partition';
      for (const z of [-.13 - depth / 2, -.13 + depth / 2]) {
        rounded(room, equipmentFinish(6), [.043, height + .12, .045], side * 1.23, height / 2 + .07, z);
      }
      if (equipment[6] >= 4) rounded(room, equipmentLight(6), [.026, .019, depth], side * 1.23, height + .12, -.13);
    }
  }
  rounded(room, frame, [.19 + tier * .018, .88, .133], 0, .59, -.45).rotation.x = .09;
  rounded(room, steel, [.21, .18, .12], 0, .985, -.466);
  const waistRim = new THREE.Mesh(new THREE.TorusGeometry(.58 + tier * .012, .038, 10, 48, Math.PI * 1.55), steel);
  waistRim.position.set(0, 1.04, .16);
  waistRim.rotation.set(-Math.PI / 2, 0, -Math.PI * .275);
  room.add(waistRim);
  if (tier >= 2) {
    const rimLight = new THREE.Mesh(new THREE.TorusGeometry(.582 + tier * .012, .013, 8, 48, Math.PI * 1.55), light);
    rimLight.position.copy(waistRim.position).add(new THREE.Vector3(0, .036, 0));
    rimLight.rotation.copy(waistRim.rotation);
    room.add(rimLight);
  }
  room.add(buildVRMonitor(equipment[5], tier, equipmentFinish(5), steel, equipmentLight(5)));
  rounded(room, frame, [.66, .79, .34], -.84, .414, -.84);
  rounded(room, light, [.62, .025, .025], -.84, .81, -.658);
  rounded(room, steel, [.30, .035, .02], -.84, .58, -.658);
  const dock = buildVRHeadset(equipment[0]);
  dock.name = 'Docked headset';
  dock.scale.setScalar(.86 + equipment[0] * .055);
  dock.position.set(-.87, .915, -.84);
  room.add(dock);
  const chargerWidth = .15 + equipment[3] * .018;
  rounded(room, equipmentFinish(3), [chargerWidth, .039 + equipment[3] * .011, .15], -.58, .873, -.83).name = 'Charging dock';
  for (let port = 0; port < equipment[3]; port++) {
    rounded(room, equipmentLight(3), [.018, .009, .008], -.58 + (port - (equipment[3] - 1) / 2) * .027, .886, -.75);
  }
  for (let i = 0; i < 2; i++) {
    const controller = buildVRController(equipmentFinish(2), equipmentLight(2));
    controller.name = 'Haptic controller';
    controller.position.set(-1.08 + i * .125, .921, -.70);
    controller.scale.setScalar(.78 + equipment[2] * .073);
    if (equipment[2] >= 3) rounded(controller, equipmentLight(2), [.014, .035, .011], 0, -.02, .028);
    room.add(controller);
  }
  rounded(room, steel, [.29, .05, .29], .91, .04, -.92);
  rounded(room, frame, [.064, .87, .065], .91, .48, -.93);
  const sanitizer = new THREE.Mesh(new THREE.CylinderGeometry(.066, .079, .12 + equipment[4] * .025, 14), equipmentFinish(4));
  sanitizer.name = 'Sanitizing station';
  sanitizer.position.set(.91, .94, -.92);
  room.add(sanitizer);
  rounded(room, light, [.075, .033, .10], .91, 1.055 + equipment[4] * .0125, -.889);
  if (equipment[4] >= 3) rounded(room, equipmentLight(4), [.12, .13, .025], .91, .94, -.841);
  if (equipment[4] >= 4) rounded(room, equipmentFinish(4), [.27, .078, .22], .91, .72, -.89);
  // Keep display surfaces and individual emitters intact for EquipmentGlow.
  batchFixtures(room, true, rememberBatch);
  batchFixtures(dock, true, rememberBatch);
  return room;
}
