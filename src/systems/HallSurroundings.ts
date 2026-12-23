import * as THREE from 'three';
import { PLAZA_HALL, NAVIGATION, type WorldBounds } from '../data/world-layout.ts';
import { hallBounds } from '../data/HallLayout.ts';

const largest = hallBounds(5);

export class HallSurroundings {
  readonly district = new THREE.Group();
  private readonly facade = new THREE.Group();
  private readonly shared: THREE.Object3D[];
  private readonly home: THREE.Scene;
  private readonly traffic?: THREE.Group;
  private readonly trafficParent?: THREE.Object3D;
  private readonly geometry = new THREE.BoxGeometry();
  private readonly sides = new THREE.MeshBasicMaterial({color:0x25253c});
  private readonly trim = new THREE.MeshBasicMaterial({color:0x66e6ff});
  private readonly top = new THREE.MeshBasicMaterial({color:0x363754});

  constructor(home: THREE.Scene, hall: THREE.Scene, shared: THREE.Object3D[], room: WorldBounds, annex: WorldBounds, traffic?: THREE.Group) {
    this.home = home;
    this.shared = shared;
    if (traffic?.parent) {
      this.traffic = traffic;
      this.trafficParent = traffic.parent;
      home.add(traffic);
    }
    this.district.name = 'Arena district';
    // Only turn and translate the street. Actors and scenery use the same
    // metre scale as the player, including in the first-person camera.
    this.district.rotation.y = Math.PI;
    this.district.position.set(PLAZA_HALL.maxX,0,largest.maxZ + PLAZA_HALL.minZ);
    this.district.add(this.facade,...shared);
    hall.add(this.district);
    this.box(room.minX,room.maxX,room.minZ,room.maxZ);
    this.box(room.maxX,annex.maxX,annex.minZ,annex.maxZ);
    const door = new THREE.Mesh(this.geometry,this.top);
    door.scale.set(2.7,2.5,.14);
    door.position.set(NAVIGATION.doorX,1.25,NAVIGATION.doorZ+.08);
    this.facade.add(door);
    this.district.updateMatrixWorld(true);
  }

  private box(x0:number,x1:number,z0:number,z1:number,height=2.94) {
    if (x1<=x0 || z1<=z0) return;
    const layer = (material: THREE.Material,y:number,h:number) => {
      const mesh = new THREE.Mesh(this.geometry,material);
      mesh.position.set((x0+x1)/2,y+h/2,(z0+z1)/2);
      mesh.scale.set(x1-x0,h,z1-z0);
      this.facade.add(mesh);
    };
    layer(this.sides,-.04,height-.18);
    layer(this.trim,height-.22,.04);
    layer(this.top,height-.18,.18);
  }

  dispose() {
    if (this.traffic) this.trafficParent?.add(this.traffic);
    this.home.add(...this.shared);
    for (const item of this.shared) item.updateMatrixWorld(true);
    this.district.removeFromParent();
    this.geometry.dispose();
    this.sides.dispose();
    this.top.dispose();
    this.trim.dispose();
  }
}
