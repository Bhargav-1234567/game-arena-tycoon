import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WorkerPose } from './EmployeeAvatar.ts';

type Action = WorkerPose | 'Spend';
type Part = [number, number, number, number, number, number, number];
const steel = 0xb3c7d9, grip = 0x23354d, aqua = 0x36ddda;
const props: Partial<Record<Action, Part[]>> = {
  Repair: [
    [steel, .066,.42,.055, 0,.13,0], [grip,.085,.22,.07,0,.015,0],
    [steel,.18,.065,.065,0,.33,0], [steel,.046,.11,.065,-.067,.395,0],
    [steel,.046,.11,.065,.067,.395,0]
  ],
  FillWater: [
    [steel,.08,.36,.08,0,.1,0], [0x3984e3,.4,.08,.09,0,.27,0],
    [aqua,.1,.09,.12,0,.27,0]
  ],
  Restock: [
    [0xbf783f,.67,.35,.29,-.21,.12,-.12], [0xf4c27a,.13,.36,.30,-.21,.12,-.12],
    [0xfff3cd,.17,.11,.016,-.38,.12,.034]
  ],
  Mop: [[steel,.055,.74,.065,0,-.15,-.04],[aqua,.53,.065,.16,0,-.5,-.04]],
  PickUp: [
    [grip,.12,.13,.44,0,.045,-.14], [aqua,.2,.21,.29,0,.105,-.22],
    [steel,.09,.10,.47,0,.05,-.57], [grip,.35,.08,.18,0,.03,-.83]
  ]
};
props.Collect = props.Spend = [[0x66c654,.37,.09,.20,-.06,.13,-.07],[0xffdc65,.073,.10,.21,-.06,.13,-.07]];

// Bake simple directional shading into a single mesh per moving part.
function model(parts: Part[], material: THREE.MeshBasicMaterial) {
  const pieces = parts.map(([hex,w,h,d,x,y,z]) => {
    const piece = new THREE.BoxGeometry(w,h,d).translate(x,y,z);
    const n = piece.attributes.normal;
    const colors = new THREE.BufferAttribute(new Float32Array(n.count * 3), 3);
    const c = new THREE.Color(hex);
    for (let i = 0; i < n.count; i++) {
      const f = .74 + n.getY(i)*.25 - n.getX(i)*.13 + n.getZ(i)*.12;
      colors.setXYZ(i, c.r*f, c.g*f, c.b*f);
    }
    piece.setAttribute('color', colors);
    return piece;
  });
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
  mesh.renderOrder = 10000;
  mesh.raycast = () => {};
  return mesh;
}

export class FirstPersonHands {
  private readonly root = new THREE.Group();
  private readonly material = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false,
    depthWrite: false, transparent: true, fog: false, toneMapped: false });
  private readonly arms = [new THREE.Group(), new THREE.Group()];
  private readonly tools = new Map<Action, THREE.Mesh>();
  private colors?: { skin: number; shirt: number; trim: number };
  private time = 0;
  private action?: Action;

  hide() {
    this.root.removeFromParent();
    this.action = undefined;
  }

  update(scene: THREE.Scene, camera: THREE.Camera, action: Action | undefined, colors: { skin: number; shirt: number; trim: number }, dt: number) {
    if (!(camera instanceof THREE.PerspectiveCamera) || !action) {
      this.hide();
      return;
    }
    if (this.colors !== colors) {
      this.colors = colors;
      const { shirt, trim, skin } = colors;
      this.arms.forEach((arm,i) => {
        const old = arm.children[0];
        if (old instanceof THREE.Mesh) old.geometry.dispose();
        arm.clear();
        const side = i ? 1 : -1;
        arm.add(model([
          [shirt,.21,.21,.62,0,-.025,.42], [trim,.214,.215,.046,0,-.025,.16],
          [skin,.185,.18,.25,0,0,.01], [skin,.08,.10,.14,-side*.096,.053,-.02]
        ], this.material));
        this.root.add(arm);
      });
      this.action = undefined;
    }
    if (action !== this.action) {
      this.time = 0;
      this.action = action;
      for (const tool of this.tools.values()) tool.removeFromParent();
      const parts = props[action];
      if (parts) {
        const tool = this.tools.get(action) ?? model(parts,this.material);
        this.tools.set(action, tool);
        this.arms[1].add(tool);
      }
    }
    this.time += dt;
    if (this.root.parent !== scene) scene.add(this.root);
    this.root.position.copy(camera.position);
    this.root.quaternion.copy(camera.quaternion);
    const scale = .42 * Math.tan(camera.fov*Math.PI/360) * Math.min(1, camera.aspect);
    this.root.scale.setScalar(scale);
    const typing = action === 'Assist', box = action === 'Restock';
    const cycle = this.time * (typing ? 17 : action === 'Repair' ? 10 : 7);
    const wave = Math.sin(cycle);
    this.arms.forEach((arm,i) => {
      const side = i ? 1 : -1;
      const reach = action === 'Collect' ? (i === 1 ? Math.cos(this.time*16) : 0) :
        action === 'Spend' ? -Math.cos(this.time*16) : wave;
      arm.visible = !!i || typing || box || action === 'Collect' || action === 'Spend';
      arm.position.set(side*(box ? .22 : typing ? .29 : .39),
        -.68 + (typing ? side*wave*.07 : reach*.09), -.42/scale - (typing ? side*wave*.05 : reach*.17));
      arm.rotation.set(.56, side*.34, 0);
      if (action === 'Repair' || action === 'FillWater') arm.rotation.z = wave*.57;
      if (action === 'Mop' || action === 'PickUp') {
        arm.position.x += wave*.2;
        arm.position.y = -.51;
        arm.rotation.x = action === 'Mop' ? 1 : -.14;
      }
      if (box) arm.rotation.set(.25,0,0);
    });
  }
}
