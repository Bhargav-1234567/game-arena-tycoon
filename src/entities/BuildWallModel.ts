import { glassPanel, wallGlass } from '../services/WallGlass.ts';
import * as THREE from 'three';
import type { BuildableItem } from '../data/assets.ts';
import { SERVICE_ROOM_ENTRY_WALL_HEIGHT, SERVICE_ROOM_LOW_WALL_HEIGHT } from '../data/world-layout.ts';

export function buildWallModel(item: BuildableItem): THREE.Group | undefined {
  if (!item.id.startsWith('wall_') && item.category !== 'building') return;
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x3b3e50 });
  const band = new THREE.MeshStandardMaterial({ color: 0x665b64, roughness: .81 });
  const trim = new THREE.MeshBasicMaterial({ color: 0xe6a2ff });
  const timber = new THREE.MeshStandardMaterial({ color: 0xb47542, roughness: .7 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x96a9cf, transparent: true, opacity: .12, depthWrite: false });
  const length = item.height;
  const height = item.id === 'wall_low' ? SERVICE_ROOM_LOW_WALL_HEIGHT : SERVICE_ROOM_ENTRY_WALL_HEIGHT;
  const box = (material: THREE.Material, w: number, h: number, d: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(0, y, z);
    group.add(mesh);
  };
  // Older layouts can still contain modular pieces absent from the build menu.
  if (item.id.startsWith('floor_')) {
    box(body, item.width, .05, length, -.021);
  } else if (item.id.startsWith('column_')) {
    const size = item.id === 'column_thin' ? .24 : item.id === 'column_wide' ? .78 : .48;
    box(body, size, height, size, height / 2);
    box(band, size + .06, .18, size + .06, .09);
    box(trim, size + .025, .025, size + .025, height - .12);
  } else if (item.id.startsWith('door_')) {
    const panel = item.id === 'door_modern' ? glass : timber;
    if (item.id === 'door_red') timber.color.setHex(0xa63645);
    if (item.id === 'door_white') timber.color.setHex(0xeceaf6);
    if (item.id === 'door_grey') timber.color.setHex(0x667182);
    for (const side of [-1, 1]) box(body, .15, height, .07, height / 2, side * (length / 2 - .035));
    box(body, .15, .1, length - .14, height - .05);
    box(panel, .075, height - .1, length - .14, (height - .1) / 2);
    box(trim, .14, .045, .14, .95, length / 2 - .19);
  } else if (item.id.includes('doorway')) {
    for (const side of [-1, 1]) box(body, .16, height, .14, height / 2, side * (length / 2 - .07));
    box(body, .16, .16, length, height - .08);
    box(trim, .18, .024, length, height - .1);
  } else if (item.id.startsWith('wall_win')) {
    box(band, .12, .47, length, .235);
    box(timber, .145, .045, length, .478);
    group.add(glassPanel(wallGlass(), .035, .87, length, 0, .93, 0));
    box(trim, .128, .019, length, .12);
  } else {
    box(body, .16, height, length, height / 2);
    box(band, .18, height * .29, length, height * .49);
    box(trim, .18, .024, length, height - .1);
  }
  const used = new Set(group.children.map(child => (child as THREE.Mesh).material));
  for (const material of [body, band, trim, timber, glass]) if (!used.has(material)) material.dispose();
  return group;
}
