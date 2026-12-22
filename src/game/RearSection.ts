import * as THREE from 'three';
import { VR_REGION } from '../data/world-layout.ts';
import type { PlacementSystem } from '../systems/PlacementSystem.ts';

// Keep the VR partition and the front row of recreation tables on screen.
export const REAR_CUT = VR_REGION.minZ - .2;
export const inFront = (root: THREE.Object3D) => root.position.z >= REAR_CUT;

export class RearSection {
  private readonly planes = [new THREE.Plane(new THREE.Vector3(0, 0, 1), -REAR_CUT)];
  private readonly hidden: THREE.Object3D[] = [];

  private hide(root: THREE.Object3D): void {
    if (root.visible && !inFront(root)) {
      this.hidden.push(root);
      root.visible = false;
    }
  }

  render(renderer: Pick<THREE.WebGLRenderer, 'clippingPlanes'>, scene: THREE.Scene,
    placement: Pick<PlacementSystem, 'stations' | 'facilities' | 'decorObjects'>,
    guests: Iterable<{ group: THREE.Group }>, arena: THREE.Group,
    fixtures: readonly THREE.PointLight[], draw: () => void): void {
    const prior = renderer.clippingPlanes;
    try {
      // Reject whole models before the overview and character batches are assembled.
      for (const pc of placement.stations.values()) this.hide(pc.group);
      for (const item of placement.facilities.values()) this.hide(item.group);
      for (const item of placement.decorObjects) this.hide(item);
      for (const guest of guests) this.hide(guest.group);
      for (const light of fixtures) this.hide(light);
      for (const child of scene.children) if (child instanceof THREE.PointLight) this.hide(child);
      this.hide(arena);
      // Continuous walls, flooring and merged scenery span both sides of the line.
      renderer.clippingPlanes = prior.length ? prior.concat(this.planes) : this.planes;
      draw();
    } finally {
      renderer.clippingPlanes = prior;
      for (const root of this.hidden) root.visible = true;
      this.hidden.length = 0;
    }
  }
}
