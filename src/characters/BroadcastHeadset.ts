import * as THREE from 'three';
import { batchFixtures } from '../services/StaticBatch.ts';

const models = new Map<number, THREE.Group>();

/** A worn over-ear headset, modeled in head-bone space rather than desk scale. */
export function buildBroadcastHeadset(tier: number): THREE.Group {
  const level = Math.max(1, Math.min(5, tier));
  if (!models.has(level)) {
    const group = new THREE.Group();
    const shell = new THREE.MeshStandardMaterial({
      color: level === 5 ? 0xaebbc4 : level >= 3 ? 0x384751 : 0x263039, roughness: .42, metalness: .23,
    });
    const cushion = new THREE.MeshStandardMaterial({ color: 0x151b21, roughness: .92 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x7b8993, roughness: .36, metalness: .65 });
    const led = new THREE.MeshBasicMaterial({ color: level === 4 ? 0xae94e5 : 0x70cedd, toneMapped: false });
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    };
    add(new THREE.TorusGeometry(.133, .006, 5, 16, Math.PI), shell, 0, .065, -.005);
    add(new THREE.TorusGeometry(.123, .008, 5, 16, Math.PI), cushion, 0, .065, -.005);
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(.009, .043, .018), trim, side * .129, .102, -.005);
      const pad = add(new THREE.SphereGeometry(1, 10, 6), cushion, side * .111, .066, 0);
      pad.scale.set(.017, .055, .044);
      const cup = add(new THREE.SphereGeometry(1, 10, 6), shell, side * .131, .066, 0);
      cup.scale.set(.031, .06, .048);
      const panel = add(new THREE.CylinderGeometry(.035, .035, .004, 12), trim, side * .158, .066, 0);
      panel.rotation.z = Math.PI / 2;
      panel.scale.set(1, 1, .82);
      if (level >= 3) {
        const ring = add(new THREE.TorusGeometry(.034, .0018, 4, 14),
          level >= 4 ? led : trim, side * .161, .066, 0);
        ring.rotation.y = Math.PI / 2;
        ring.scale.y = 1.16;
      }
    }
    if (level >= 2) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.138, .035, .025), new THREE.Vector3(-.145, -.012, .077),
        new THREE.Vector3(-.115, -.031, .119), new THREE.Vector3(-.064, -.029, .128),
      ]);
      add(new THREE.TubeGeometry(curve, 8, .0035, 5, false), cushion, 0, 0, 0);
      const foam = add(new THREE.SphereGeometry(1, 8, 5), cushion, -.064, -.029, .128);
      foam.scale.set(.015, .009, .01);
    }
    if (level === 5) add(new THREE.TorusGeometry(.135, .0016, 4, 16, Math.PI), led, 0, .065, -.005);
    batchFixtures(group);
    models.set(level, group);
  }
  const result = models.get(level)!.clone(true);
  // Geometry is immutable and shared. Each wearer's materials have their own disposal lifecycle.
  const materials = new Map<THREE.Material, THREE.Material>();
  result.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    const clone = (material: THREE.Material) => {
      if (!materials.has(material)) {
        const copy = material.clone();
        copy.userData.ownedBroadcastMaterial = true;
        materials.set(material, copy);
      }
      return materials.get(material)!;
    };
    node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
    node.castShadow = false;
  });
  return result;
}
