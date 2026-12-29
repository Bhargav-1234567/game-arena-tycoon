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
  private readonly offset = new THREE.Vector3();
  private screen?: THREE.Object3D;
  private finger?: THREE.Mesh;
  private readonly touch = new THREE.Vector3();
  private time = 0;
  private action?: Action;

  hide() {
    if (this.screen) this.screen.visible = false;
    this.screen = undefined;
    this.root.removeFromParent();
    this.action = undefined;
  }

  update(scene: THREE.Scene, camera: THREE.Camera, action: Action | undefined, colors: { skin: number; shirt: number; trim: number }, dt: number,
    progress?: number, cashSecondsLeft?: number, screen?: THREE.Object3D) {
    if (!(camera instanceof THREE.PerspectiveCamera) || !action) {
      this.hide();
      return;
    }
    if (this.colors !== colors) {
      this.colors = colors;
      const { shirt, trim, skin } = colors;
      this.finger?.geometry.dispose();
      this.finger = model([[skin, .058, .062, .19, -.042, .05, -.20]], this.material);
      this.arms.forEach((arm,i) => {
        const old = arm.children[0];
        if (old instanceof THREE.Mesh) old.geometry.dispose();
        arm.clear();
        const side = i ? 1 : -1;
        arm.add(model([
          [shirt,.21,.21,.62,0,-.025,.42], [trim,.214,.215,.046,0,-.025,.16],
          [skin,.185,.18,.25,0,0,.01], [skin,.08,.10,.14,-side*.096,.053,-.02]
        ], this.material));
        if (i) arm.add(this.finger!);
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
        if (action === 'PickUp') tool.rotation.x = -.48;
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
    // Work follows the actual job, including a resumed repair. Cash transfers
    // arrive in bursts, so hold one pose until the last bundle leaves.
    const cash = action === 'Collect' || action === 'Spend';
    const duration = action === 'Repair' ? 5 : action === 'Mop' ? 4 : action === 'Assist' ? 2 : 3;
    const p = THREE.MathUtils.clamp(progress ?? this.time / duration, 0, 1);
    const terminal = action === 'Assist' ? screen : undefined;
    if (this.screen && this.screen !== terminal) this.screen.visible = false;
    this.screen = terminal;
    this.finger!.visible = action === 'Assist';
    const ease = THREE.MathUtils.smoothstep;
    const enter = ease(this.time, 0, cash ? .105 : .24);
    const exit = cash ? 1 - ease(cashSecondsLeft ?? 1, 0, .075) : ease(p, .87, 1);
    const lower = 1 - enter * (1 - exit);
    const stroke = (start: number, peak: number, end: number) =>
      ease(p, start, peak) - ease(p, peak, end);
    const depth = -.42 / scale;

    this.arms.forEach((arm, i) => {
      arm.visible = i === 1 || action === 'Restock';
      if (!arm.visible) return;
      const side = i ? 1 : -1;
      let x = .34, y = -.64, z = 0, pitch = .48, yaw = .24, roll = 0;
      switch (action) {
        case 'Assist': {
          const select = stroke(.12,.28,.42);
          const confirm = stroke(.55,.72,.86);
          const row = ease(p,.39,.56);
          const reach = ease(p,.02,.22) * (1 - ease(p,.79,.98));
          if (terminal) {
            terminal.visible = true;
            const guest = terminal.getObjectByName('guest') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
            const button = terminal.getObjectByName('confirm') as typeof guest;
            guest.material.color.setHex(p >= .28 ? 0x096a91 : 0x304977);
            button.material.color.setHex(p >= .72 ? 0x16b864 : p >= .28 ? 0x6144cd : 0x304977);
            // Project the real desk contact into the camera-relative hand rig.
            terminal.localToWorld(this.touch.set(.13 * (1 - row), .05 - .105 * row, .005));
            this.root.worldToLocal(this.touch);
            if (this.touch.z >= -.01) { arm.visible = false; return; }
            this.touch.multiplyScalar((depth - .23) / this.touch.z);
            if (Math.abs(this.touch.x) > camera.aspect * 1.3 || Math.abs(this.touch.y) > 1.3) {
              arm.visible = false;
              return;
            }
          } else {
            this.touch.set(.14, -.18 - row * .2, depth - .23);
          }
          pitch = .65 - row * .12;
          yaw = .34;
          arm.rotation.set(pitch, yaw, 0);
          this.offset.set(-.042,.05,-.295).applyEuler(arm.rotation);
          const gap = .14 * (1 - select - confirm);
          x = THREE.MathUtils.lerp(.38, this.touch.x - this.offset.x + gap * .32, reach);
          y = THREE.MathUtils.lerp(-.82, this.touch.y - this.offset.y - gap * .4, reach);
          z = (this.touch.z - this.offset.z - depth + gap) * reach;
          break;
        }
        case 'Collect':
        case 'Spend': {
          const take = action === 'Collect';
          const reach = ease(this.time, .025, take ? .27 : .19);
          const extension = take ? 1 - reach : reach;
          x = .37 - .13 * extension;
          y = -.68 + .08 * extension + .045 * reach * (1 - reach) * 4;
          z = .035 - .27 * extension;
          pitch = .44 - .13 * extension;
          roll = -.08;
          break;
        }
        case 'Repair':
        case 'FillWater': {
          // Rotate around the jaws/valve, keeping the contact point stationary.
          const valve = action === 'FillWater';
          const turn = valve ? ease(p,.13,.31) - ease(p,.68,.86)
            : stroke(.10,.23,.29) + stroke(.30,.44,.50) + stroke(.51,.65,.71) + stroke(.72,.84,.90);
          pitch = .26;
          yaw = .15;
          roll = .15 - turn * (valve ? .82 : .53);
          arm.rotation.set(pitch, yaw, roll);
          this.offset.set(0, valve ? .27 : .39, 0).applyEuler(arm.rotation);
          x = .20 - this.offset.x;
          y = -.29 - this.offset.y;
          z = -.19 - this.offset.z;
          break;
        }
        case 'Restock': {
          // Both palms support the same rigid carton. Lift, slide in, release.
          const lift = ease(p,.08,.35);
          const push = ease(p,.36,.76);
          x = side * .21;
          y = -.75 + .19 * lift - .045 * push;
          z = .045 - .34 * push;
          pitch = .16;
          yaw = 0;
          const carton = this.tools.get('Restock')!;
          carton.visible = p < .84;
          if (p >= .84) z += .23 * ease(p,.84,1);
          break;
        }
        case 'Mop': {
          // Push away and draw back along the floor, shifting to the next strip.
          const push = stroke(.06,.26,.47) + stroke(.48,.68,.91);
          x = .25 - .19 * ease(p,.39,.56);
          y = -.39 + .06 * push;
          z = -.27 - .35 * push;
          pitch = .52 - .16 * push;
          yaw = .12;
          break;
        }
        case 'PickUp': {
          const reach = stroke(.07,.52,.90);
          x = .34 - .13 * reach;
          y = -.55 - .11 * reach;
          z = -.26 * reach;
          pitch = .48 - .10 * reach;
          yaw = .19;
          break;
        }
      }
      arm.position.set(x, y - lower * .85, depth + z);
      arm.rotation.set(pitch, yaw, roll);
    });
  }
}
