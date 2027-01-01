import * as THREE from 'three';
import { NAVIGATION, RECEPTION_WALL_Z } from '../data/world-layout.ts';
import { drawFittedText, loungeArtwork } from '../services/LoungeArtwork.ts';

export class PropertyTerminal {
  readonly group = new THREE.Group();

  constructor(zoned: boolean) {
    this.group.name = 'Property Upgrades';
    // The left panel starts beyond the pocket of the sliding Game Zone door.
    this.group.position.set(-2.89, 1.45, zoned ? RECEPTION_WALL_Z + .112 : NAVIGATION.doorZ - .112);
    this.group.rotation.y = zoned ? 0 : Math.PI;
    const body = new THREE.MeshStandardMaterial({ color: 0x182137, metalness: .32 });
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.31, .8, .12), body);
    const screen = loungeArtwork(1.23, .72, (ctx, aspect) => {
      const gradient = ctx.createLinearGradient(0, 0, 512, 512);
      gradient.addColorStop(0, '#48218a');
      gradient.addColorStop(1, '#081436');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#60edff';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 502, 502);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.font = '900 104px system-ui';
      drawFittedText(ctx, aspect, 'PROPERTY', 256, 121, 454);
      ctx.fillStyle = '#ffe069';
      drawFittedText(ctx, aspect, 'UPGRADES', 256, 234, 454);
      ctx.fillStyle = '#65f2cd';
      ctx.fillRect(50, 330, 412, 117);
      ctx.font = '900 72px system-ui';
      ctx.fillStyle = '#0c1b3b';
      drawFittedText(ctx, aspect, 'TAP TO OPEN  ›', 256, 388, 365);
    });
    screen.position.z = .064;
    this.group.add(bezel, screen);
  }

  hit(ray: THREE.Raycaster, firstPerson: boolean): THREE.Intersection | undefined {
    const hit = ray.intersectObject(this.group, true)[0];
    if (!hit || !firstPerson) return hit;
    // Ignore taps from the opposite room or across the lounge.
    return hit.distance <= 5 && this.group.worldToLocal(ray.ray.origin.clone()).z > 0 ? hit : undefined;
  }
}
