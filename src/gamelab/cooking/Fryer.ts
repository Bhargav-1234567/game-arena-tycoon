import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Countertop fryer. One wire basket and thermostat per playable slot. */
export function createFryer(count: number) {
  const model = new THREE.Group();
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const finish = (color: number, metalness: number, roughness: number) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const steel = finish(0xd5d1cb, .72, .32);
  const chrome = finish(0xf3f5fa, .78, .19);
  const dark = finish(0x26242a, .24, .46);
  const red = finish(0xd5261d, .13, .26);
  const oil = finish(0xe98a0b, .15, .17);
  const light = new THREE.MeshStandardMaterial({ color: 0xacff65, emissive: 0x63db16 });
  function add(material: THREE.Material, geometry: THREE.BufferGeometry, x: number, y: number, z: number) {
    if (!batches.has(material)) batches.set(material, []);
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    batches.get(material)!.push(part.translate(x, y, z));
  }
  function box(material: THREE.Material, x: number, y: number, z: number,
    width: number, height: number, depth: number, radius = 0) {
    add(material, radius ? new RoundedBoxGeometry(width, height, depth, 1, radius) :
      new THREE.BoxGeometry(width, height, depth), x, y, z);
  }
  function dial(material: THREE.Material, x: number, z: number, radius: number, depth: number) {
    add(material, new THREE.CylinderGeometry(radius, radius, depth, 16).rotateX(Math.PI / 2), x, .837, z);
  }

  // Folded steel housing, rubber feet, ventilated sides and raised control panel.
  for (const side of [-1, 1]) {
    for (const z of [-.41, .41]) {
      add(dark, new THREE.CylinderGeometry(.075, .065, .11, 16), side * .55, .055, z);
    }
    for (let i = 0; i < 5; i++) box(dark, side * .68, .32, -.34 + i * .095, .008, .18, .042);
  }
  box(steel, 0, .316, 0, 1.36, .47, 1.1, .042);
  box(chrome, 0, .126, 0, 1.37, .054, 1.11, .024);
  box(chrome, 0, .54, 0, 1.39, .058, 1.13, .028);
  box(steel, 0, .74, -.443, 1.34, .445, .224, .045);
  box(dark, 0, .833, -.33, 1.276, .193, .025, .012);
  box(dark, 0, .569, .093, 1.29, .024, .854, .012);

  const pitch = 1.24 / count;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * pitch;
    const width = pitch - .047;
    dial(red, x, -.31, .082, .024);
    dial(dark, x, -.279, .067, .058);
    box(chrome, x, .87, -.248, .012, .05, .006);
    dial(light, x - .138, -.31, .023, .024);
    box(oil, x, .585, .097, width, .023, .762, .01);

    // Open mesh sides with heavier rolled lips around the oil wells.
    for (const side of [-1, 1]) {
      const edge = x + side * width / 2;
      const end = .097 + side * .38;
      for (const y of [.61, .65, .692]) {
        const gauge = y === .692 ? .019 : .007;
        box(chrome, edge, y, .097, gauge, gauge, .775);
        box(chrome, x, y, end, width, gauge, gauge);
      }
      for (let j = 0; j <= 12; j++) box(chrome, edge, .636, -.283 + j * .76 / 12, .008, .115, .008);
      const wires = Math.ceil(width / .06);
      for (let j = 1; j < wires; j++) box(chrome, edge - side * j * width / wires, .636, end, .008, .115, .008);
      box(steel, x + side * .038, .68, .556, .02, .032, .182);
    }
    box(red, x, .68, .779, .126, .084, .363, .039);
  }
  for (const [material, parts] of batches) {
    model.add(new THREE.Mesh(mergeGeometries(parts), material));
    parts.forEach(part => part.dispose());
  }
  return model;
}
