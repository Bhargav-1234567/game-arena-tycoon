import { batchFixtures } from '../services/StaticBatch.ts';
import * as THREE from 'three';

export function buildWaterTank(tier: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Water tank tier ' + tier;
  const body = new THREE.MeshStandardMaterial({ color: [0x448eaa, 0x467b9c, 0x66879e, 0x698991, 0x328e97][tier - 1], roughness: .56, metalness: .2 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a5965, roughness: .48 });
  const indicator = new THREE.MeshBasicMaterial({ color: 0x95edff });
  const height = .78 + tier * .14;
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; group.add(mesh);
  };
  put(new THREE.BoxGeometry(.88, .12, .86), metal, 0, .06, 0);
  if (tier >= 4) put(new THREE.BoxGeometry(.79, height, .75), body, 0, height / 2 + .12, 0);
  else put(new THREE.CylinderGeometry(.35, .38, height, 12), body, 0, height / 2 + .12, 0);
  for (const fraction of tier >= 3 ? [.26, .53, .81] : [.22, .76]) {
    const geometry = tier >= 4 ? new THREE.BoxGeometry(.81, .036, .77)
      : new THREE.CylinderGeometry(.39, .39, .036, 12);
    put(geometry, metal, 0, height * fraction + .12, 0);
  }
  put(new THREE.CylinderGeometry(.10, .11, .08, 10), metal, .12, height + .16, -.08);
  put(new THREE.BoxGeometry(.14, .32, .043), metal, .13, height * .64, .40);
  put(new THREE.BoxGeometry(.055, .22, .016), indicator, .13, height * .64, .428);
  put(new THREE.CylinderGeometry(.048, .048, .29, 8), metal, -.23, .24, .39);
  put(new THREE.BoxGeometry(.16, .056, .12), metal, -.23, .39, .40);
  if (tier === 5) put(new THREE.BoxGeometry(.56, .22, .048), indicator, 0, height * .9, .41);
  batchFixtures(group);
  return group;
}
