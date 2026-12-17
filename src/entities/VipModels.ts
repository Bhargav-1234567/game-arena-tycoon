import * as THREE from 'three';
import { loungeArtwork } from '../services/LoungeArtwork.ts';
import { NAVIGATION } from '../data/world-layout.ts';

export const VIP_STOP = new THREE.Vector3(3.5, 0, NAVIGATION.sidewalkZ);
const gold = 0xffcb48;

export function vipCrown(parent: THREE.Group): THREE.Group {
  const crown = new THREE.Group();
  const band = new THREE.MeshBasicMaterial({ color: gold });
  crown.add(new THREE.Mesh(new THREE.CylinderGeometry(.195, .16, .085, 10), band));
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * .4;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(.098, .185, 4), band);
    peak.position.set(.153 * Math.cos(angle), .11, .153 * Math.sin(angle));
    crown.add(peak);
    const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(.035), new THREE.MeshBasicMaterial({ color: 0xfff9ad }));
    jewel.position.copy(peak.position);
    jewel.position.y = .21;
    crown.add(jewel);
  }
  const glow = loungeArtwork(1.35, 2.55, ctx => {
    const g = ctx.createRadialGradient(256, 256, 60, 256, 256, 254);
    g.addColorStop(0, 'rgba(255,195,47,.58)');
    g.addColorStop(1, 'rgba(255,179,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  });
  glow.position.y = 1;
  glow.onBeforeRender = (_renderer, _scene, camera) => {
    glow.quaternion.copy(parent.quaternion).invert().multiply(camera.quaternion);
    glow.updateMatrixWorld();
  };
  const halo = new THREE.Mesh(new THREE.RingGeometry(.39, .423, 36), band);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = .075;
  parent.add(crown, glow, halo);
  crown.position.y = 2.03;
  crown.traverse(child => { child.userData.ownedVRGeometry = true; });
  halo.userData.ownedVRGeometry = glow.userData.ownedVRGeometry = true;
  glow.userData.vipGlow = true;
  return crown;
}

export function vipSedan(): THREE.Group {
  const car = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x171a29, metalness: .34, roughness: .34 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x394b60 });
  const trim = new THREE.MeshBasicMaterial({ color: gold });
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    car.add(mesh);
  };
  box(black, 0, .56, 0, 4.45, .64, 1.76);
  box(glass, -.2, 1.09, 0, 2.52, .52, 1.61);
  box(black, -.2, 1.39, 0, 2.42, .1, 1.68);
  box(trim, 2.24, .55, 0, .035, .31, .82);
  for (const side of [-1, 1]) {
    box(black, -.14, 1.1, side * .81, .11, .53, .05);
    box(trim, 0, .83, side * .89, 4.41, .034, .028);
    box(new THREE.MeshBasicMaterial({ color: 0xfff6cd }), 2.24, .68, side * .65, .04, .14, .38);
    for (const x of [-1.43, 1.43]) {
      for (const radius of [.35, .2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, radius > .3 ? .2 : .22, 12), radius > .3 ? black : trim);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, .36, side * .856);
        car.add(wheel);
      }
    }
    const badge = loungeArtwork(.85, .48, ctx => {
      ctx.fillStyle = '#ffd25d';
      ctx.textAlign = 'center';
      ctx.font = '900 215px system-ui';
      ctx.fillText('♛', 256, 206);
      ctx.fillText('VIP', 256, 454);
    });
    badge.rotation.y = side < 0 ? Math.PI : 0;
    badge.position.set(0, .54, side * .891);
    car.add(badge);
  }
  car.position.set(-16, 0, VIP_STOP.z + 1.9);
  car.visible = false;
  return car;
}
