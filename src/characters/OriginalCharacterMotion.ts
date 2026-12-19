import * as THREE from 'three';
import { racingSteeringAngle } from '../data/Recreation.ts';
import { buildBroadcastHeadset } from './BroadcastHeadset.ts';
import { buildVRHeadset, buildVRBlaster, VR_HEADSET_SECONDS, VR_SESSION_SECONDS } from '../data/VRRoom.ts';

export interface OriginalHumanMetadata {
  version: number;
  id: string;
  original: boolean;
  height: number;
  walkSpeed: number;
  nativeSeatSurface: number;
  seatedHipHeight: number;
  legUpper: number;
  legLower: number;
  ankleHeight: number;
}

// Cushion surfaces measured by downward mesh raycasts at the actual seating anchors.
export const CHAIR_CUSHION_HEIGHTS: Record<number, number> = { 1: .373, 2: .477, 3: .407, 4: .504 };
export const SEAT_APPROACH_SECONDS = .80;
export const SIT_TRANSITION_SECONDS = .65;
export const CHAIR_EXIT_SECONDS = 1.30;

/** Fits our authored rig to furniture while retaining a floor-based model origin. */
export class OriginalCharacterMotion {
  public readonly metadata: OriginalHumanMetadata;
  public readonly model: THREE.Group;
  private bones = new Map<string, THREE.Bone>();
  private parent: THREE.Group;
  private restForearms = new Map<string, THREE.Vector3>();
  private restHands = new Map<string, THREE.Vector3>();
  private activityProp?: THREE.Group;
  private activityKey = '';
  private vrHeadset?: THREE.Group;
  private vrBlaster?: THREE.Group;
  private authoredPose = new Map<THREE.Bone, THREE.Quaternion>();

  constructor(model: THREE.Group, parent: THREE.Group) {
    this.model = model;
    this.parent = parent;
    const metadata = model.userData.customHuman as OriginalHumanMetadata | undefined;
    if (!metadata?.original || metadata.version !== 1) throw new Error('The character is missing its original rig metadata.');
    this.metadata = metadata;
    model.traverse((node) => {
      if ((node as THREE.Bone).isBone) this.bones.set(node.name.replaceAll('.', ''), node as THREE.Bone);
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) { node.frustumCulled = false; node.castShadow = true; }
    });
    for (const side of ['L', 'R']) {
      this.restForearms.set(side, this.bone(`Forearm.${side}`).position.clone());
      this.restHands.set(side, this.bone(`Hand.${side}`).position.clone());
    }
  }

  private bone(name: string): THREE.Bone {
    const bone = this.bones.get(name.replaceAll('.', ''));
    if (!bone) throw new Error(`Original character ${this.metadata.id} has no ${name} bone.`);
    return bone;
  }

  private rememberPose(bone: THREE.Bone): void {
    if (!this.authoredPose.has(bone)) this.authoredPose.set(bone, bone.quaternion.clone());
  }

  public restoreAnimationPose(): void {
    // AnimationMixer skips writes for unchanged tracks. Restore our previous IK edits first.
    for (const [bone, rotation] of this.authoredPose) bone.quaternion.copy(rotation);
    this.authoredPose.clear();
    if (this.activityProp) this.activityProp.visible = false;
  }

  public fit(seated: number, cushionHeight = .4, deskHeight = .72, handDistance = .28, mouseX = .29, floorHeight = 0): void {
    const blend = THREE.MathUtils.clamp(seated, 0, 1);
    const lift = cushionHeight - this.metadata.nativeSeatSurface;
    this.model.position.y = floorHeight - this.parent.position.y + lift * blend;
    if (blend <= 0) return;
    const spine = this.bone('Spine');
    this.rememberPose(spine);
    const lean = Math.min(.24, Math.max(0, cushionHeight - .40) * 1.3 + Math.max(0, handDistance - .30) * .65) * blend;
    spine.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean));
    for (const side of ['L', 'R']) for (const name of ['Thigh', 'Shin', 'UpperArm', 'Forearm', 'Hand']) {
      const bone = this.bone(`${name}.${side}`);
      this.rememberPose(bone);
    }
    for (const side of ['L', 'R']) {
      const thigh = this.bone(`Thigh.${side}`), shin = this.bone(`Shin.${side}`);
      const angle = -Math.acos(THREE.MathUtils.clamp(lift / this.metadata.legUpper, -.6, .6));
      const correction = (angle + Math.PI / 2) * blend;
      thigh.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), correction));
      shin.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -correction));
    }
    this.parent.updateWorldMatrix(true, true);
    // One hand rests over the keyboard; the other follows the desk's actual mouse position.
    this.fitArm('R', new THREE.Vector3(.13, deskHeight + .027 - this.parent.position.y, handDistance), blend);
    this.fitArm('L', new THREE.Vector3(-mouseX, deskHeight + .027 - this.parent.position.y, handDistance), blend);
  }

  vipGesture(t: number, celebration: boolean): void {
    for (const side of celebration ? ['R', 'L'] : ['R']) {
      for (const joint of ['UpperArm', 'Forearm', 'Hand']) {
        const bone = this.bone(joint + '.' + side);
        this.rememberPose(bone);
      }
    }
    const blend = Math.min(1, Math.sin(Math.PI * t) * 3);
    const swing = Math.sin(t * Math.PI * 5);
    this.fitArm('R', new THREE.Vector3(.38 + swing * .13, 1.8 + swing * .06, .21), blend);
    if (celebration) this.fitArm('L', new THREE.Vector3(-.45, 1.79 + swing * .1, .17), blend);
  }

  private fitArm(side: string, localTarget: THREE.Vector3, blend: number): void {
    const upper = this.bone(`UpperArm.${side}`), forearm = this.bone(`Forearm.${side}`), hand = this.bone(`Hand.${side}`);
    const shoulder = upper.getWorldPosition(new THREE.Vector3());
    const target = this.parent.localToWorld(localTarget.clone());
    const vector = target.clone().sub(shoulder), length = vector.length();
    const upperLength = this.restForearms.get(side)!.length(), lowerLength = this.restHands.get(side)!.length();
    const distance = THREE.MathUtils.clamp(length, Math.abs(upperLength - lowerLength) + .001, upperLength + lowerLength - .001);
    const direction = vector.normalize();
    const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
    const pole = this.parent.localToWorld(new THREE.Vector3(side === 'L' ? -.34 : .31, localTarget.y - .04, localTarget.z * .45)).sub(shoulder);
    pole.addScaledVector(direction, -pole.dot(direction)).normalize();
    const elbow = shoulder.clone().addScaledVector(direction, along).addScaledVector(pole, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
    this.orient(upper, this.restForearms.get(side)!, elbow.sub(shoulder), blend);
    upper.updateWorldMatrix(false, true);
    this.orient(forearm, this.restHands.get(side)!, target.sub(forearm.getWorldPosition(new THREE.Vector3())), blend);
    forearm.updateWorldMatrix(false, true);
    const desired = this.parent.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)));
    const local = forearm.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired);
    hand.quaternion.slerp(local, blend);
    hand.updateWorldMatrix(false, true);
  }

  public premiumActivity(consoleBay: boolean, tier: number, time: number): void {
    const phase = time % 9;
    const gesture = Math.sin(Math.PI * THREE.MathUtils.smoothstep(phase, 3, 6));
    const reaction = Math.sin(Math.PI * THREE.MathUtils.smoothstep(phase, 7, 8.6));
    const head = this.bone('Head');
    this.rememberPose(head);
    head.rotateY(.08 * Math.sin(time * 2) + (consoleBay ? 0 : gesture * .22));
    head.rotateX(.06 * Math.sin(time * 5) - reaction * .19);
    const spine = this.bone('Spine');
    spine.rotateX(gesture * .14 - reaction * .13);
    spine.updateWorldMatrix(true, true);
    const key = String(consoleBay) + tier;
    if (!this.activityProp || key !== this.activityKey) {
      this.activityProp?.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          if (material.userData.ownedBroadcastMaterial) material.dispose();
        }
      });
      this.activityProp?.removeFromParent();
      const prop = this.activityProp = new THREE.Group();
      this.activityKey = key;
      prop.name = consoleBay ? 'Handheld controller' : 'Broadcast headset';
      const piece = (x: number, y: number, z: number, w: number, h: number, d: number, accent = false) => {
        const mesh = new THREE.Mesh(accessoryBox, accent ? accessoryLight : accessoryShell);
        mesh.scale.set(w, h, d);
        mesh.position.set(x, y, z);
        prop.add(mesh);
      };
      if (consoleBay) {
        piece(0, 0, 0, .22, .057, .108);
        for (const side of [-1, 1]) {
          piece(side * .091, -.018, -.048, .055, .062, .1);
          piece(side * .064, .034, 0, .03, .016, .031, tier >= 2);
        }
        if (tier >= 4) piece(0, 0, .056, .13, .019, .01, true);
        this.parent.add(prop);
      } else {
        prop.add(buildBroadcastHeadset(tier));
        prop.scale.setScalar(this.metadata.height / 1.73);
        head.add(prop);
      }
    }
    this.activityProp.visible = true;
    if (consoleBay) {
      const y = .81 + reaction * .21 + (.006 + gesture * .014) * Math.sin(time * 15);
      this.activityProp.position.set(0, y, .34);
      for (const side of ['L', 'R']) {
        this.fitArm(side, new THREE.Vector3(side === 'L' ? -.112 : .112, y, .3), 1);
      }
    } else {
      this.fitArm('R', new THREE.Vector3(.09 + gesture * .19, .77 + gesture * .38 + reaction * .46, .46 - gesture * .18), 1);
      this.fitArm('L', new THREE.Vector3(-.29, .77 + reaction * .42, .46 - reaction * .14), 1);
    }
  }

  /** Reach for a keypad with one hand or play a standing cabinet with both. */
  recreationPose(kind: string, time: number, second: boolean, progress: number): void {
    const wave = Math.sin(time * Math.PI), tap = Math.max(0, -wave) ** 5;
    const finishing = THREE.MathUtils.smoothstep(progress, .87, .96);
    const left = new THREE.Vector3(-.16, 1, .32), right = new THREE.Vector3(.16, 1, .32);
    let lean = .08, crouch = 0;
    switch (kind) {
      case 'racing': {
        const steering = racingSteeringAngle(time);
        const x = .18 * Math.cos(steering), y = .18 * Math.sin(steering);
        left.set(-x, .94 - y, .36);
        right.set(x, .94 + y, .36);
        const foot = this.bone('Foot.R');
        this.rememberPose(foot);
        foot.rotateX(.05 + Math.sin(time * 1.3) * .025);
        lean = .025 + Math.sin(time * 1.7) * .012;
        break;
      }
      case 'pool': {
        const strike = Math.max(0, second ? -wave : wave);
        lean = .13 + strike * .36;
        left.set(-.08, .99, .51);
        right.set(.09, 1.02, .1 + strike * .28);
        break;
      }
      case 'hockey':
        right.set(.32 * wave * (second ? 1 : -1), .98, .44);
        lean = .26 + wave * .09;
        break;
      case 'hoops':
        left.y = right.y = .9 + .95 * Math.max(0, wave);
        crouch = .15 * Math.max(0, -wave);
        break;
      case 'dance':
        left.y = 1.3 + wave * .46;
        right.y = 1.3 - wave * .46;
        for (const side of ['L', 'R']) {
          const lift = Math.max(0, side === 'L' ? wave : -wave);
          for (const joint of ['Thigh', 'Shin']) {
            const bone = this.bone(joint + '.' + side);
            this.rememberPose(bone);
            bone.rotateX(lift * (joint === 'Thigh' ? -.47 : .71));
          }
        }
        break;
      case 'boxing':
        left.set(-.17, 1.38, .23);
        right.set(.13, 1.38, .21 + .42 * tap);
        lean = .19 * tap;
        break;
      case 'claw':
        right.set(.12 * wave, 1.04, .52);
        lean = .18 * tap;
        break;
    }
    if (kind !== 'racing') {
      left.y += (1.76 - left.y) * finishing;
      right.y += (1.76 - right.y) * finishing;
    }
    this.workPose(left, right, crouch, lean, Math.min(1, time * 4, (1 - progress) * 28));
  }

  public useControls(vending: boolean, height: number, reach: number, time: number): void {
    const blend = THREE.MathUtils.smoothstep(time, 0, .45);
    const drop = Math.max(0, 1.02 - height) * .85 * blend;
    const bend = Math.acos(1 - drop / (this.metadata.legUpper + this.metadata.legLower));
    const tilt = (name: string, angle: number) => {
      const bone = this.bone(name);
      this.rememberPose(bone);
      bone.rotateX(angle);
    };
    this.model.position.y -= drop;
    for (const side of ['L', 'R']) {
      tilt(`Thigh.${side}`, -bend);
      tilt(`Shin.${side}`, 2 * bend);
      tilt(`Foot.${side}`, -bend);
    }
    tilt('Spine', (.13 + drop) * blend);
    for (const side of vending ? ['L'] : ['R', 'L']) {
      for (const joint of ['UpperArm', 'Forearm', 'Hand']) {
        const bone = this.bone(`${joint}.${side}`);
        this.rememberPose(bone);
      }
      const tap = .02 * Math.sin(time * (vending ? 4 : 8) + (side === 'L' ? 0 : Math.PI));
      this.fitArm(side, new THREE.Vector3(side === 'L' ? -.14 : .13, height + tap, reach + tap), blend);
    }
  }

  public workPose(left: THREE.Vector3 | undefined, right: THREE.Vector3 | undefined,
    crouch: number, lean: number, blend: number): void {
    const tilt = (name: string, angle: number) => {
      const bone = this.bone(name);
      this.rememberPose(bone);
      bone.rotateX(angle);
    };
    const drop = crouch * blend;
    const legLength = this.metadata.legUpper + this.metadata.legLower;
    const bend = Math.acos(THREE.MathUtils.clamp(1 - drop / legLength, 0, 1));
    this.model.position.y -= drop;
    if (drop > 0) for (const side of ['L', 'R']) {
      tilt(`Thigh.${side}`, -bend);
      tilt(`Shin.${side}`, 2 * bend);
      tilt(`Foot.${side}`, -bend);
    }
    tilt('Spine', lean * blend);
    for (const [side, target] of [['L', left], ['R', right]] as const) {
      if (!target) continue;
      for (const joint of ['UpperArm', 'Forearm', 'Hand']) {
        const bone = this.bone(`${joint}.${side}`);
        this.rememberPose(bone);
      }
      this.fitArm(side, target, blend);
    }
  }

  public handPosition(side: 'L' | 'R', target: THREE.Vector3): THREE.Vector3 {
    return this.parent.worldToLocal(this.bone(`Hand.${side}`).getWorldPosition(target));
  }

  public hideVRGear(): void {
    if (this.vrHeadset) this.vrHeadset.visible = false;
    if (this.vrBlaster) this.vrBlaster.visible = false;
  }

  public useVR(time: number, floorHeight: number): void {
    const fit = THREE.MathUtils.smoothstep(time, 0, VR_HEADSET_SECONDS);
    const remove = THREE.MathUtils.smoothstep(time, VR_SESSION_SECONDS - .85, VR_SESSION_SECONDS);
    const run = THREE.MathUtils.smoothstep(time, VR_HEADSET_SECONDS, VR_HEADSET_SECONDS + .38)
      * (1 - THREE.MathUtils.smoothstep(time, VR_SESSION_SECONDS - 1.2, VR_SESSION_SECONDS - .85));
    const phase = time * Math.PI * 2 * .86;
    this.fit(0, .4, .72, .28, .29, floorHeight);
    this.model.position.y += (.012 + .009 * Math.cos(2 * phase)) * run;
    const tilt = (name: string, angle: number) => {
      const bone = this.bone(name);
      this.rememberPose(bone);
      bone.rotateX(angle);
    };
    tilt('Spine', .08 * run);
    tilt('Head', -.055 * run + .14 * remove);
    for (const [index, side] of ['L', 'R'].entries()) {
      const stride = Math.sin(phase + index * Math.PI);
      const knee = (.10 + .24 * Math.max(0, -stride)) * run;
      const thigh = (-.25 * stride - .06) * run;
      tilt(`Thigh.${side}`, thigh);
      tilt(`Shin.${side}`, knee);
      tilt(`Foot.${side}`, -thigh - knee + .09 * stride * run);
    }
    const scale = this.metadata.height / 1.73;
    if (!this.vrHeadset) {
      const headset = buildVRHeadset();
      headset.scale.setScalar(scale);
      headset.traverse(node => { if (node instanceof THREE.Mesh) node.userData.ownedVRGeometry = true; });
      this.bone('Head').add(headset);
      this.vrHeadset = headset;
    }
    const blaster = this.vrBlaster ??= buildVRBlaster();
    if (!blaster.parent) this.parent.add(blaster);
    blaster.scale.setScalar(scale);
    blaster.position.set((.091 + .016 * Math.sin(phase)) * scale,
      (1.16 + .009 * Math.cos(phase * 2)) * scale + floorHeight, .32 * scale);
    blaster.rotation.set(.06 + .023 * Math.cos(phase * 2), -.12 + .034 * Math.sin(phase), .025 * Math.sin(phase));
    blaster.visible = run > .7;
    const worn = fit * (1 - remove);
    this.vrHeadset.visible = true;
    this.vrHeadset.position.set(0, (-.24 + worn * .301) * scale, (.32 - worn * .207) * scale);
    this.vrHeadset.rotation.x = (.24 - worn * .24);
    this.parent.updateWorldMatrix(true, true);
    for (const side of ['L', 'R']) {
      const headsetSide = this.parent.worldToLocal(this.vrHeadset.localToWorld(new THREE.Vector3(side === 'L' ? -.11 : .11, 0, 0)));
      const grip = side === 'L' ? new THREE.Vector3(-.054, -.028, .16) : new THREE.Vector3(.03, -.048, .009);
      const running = this.parent.worldToLocal(blaster.localToWorld(grip));
      for (const joint of ['UpperArm', 'Forearm', 'Hand']) {
        const bone = this.bone(`${joint}.${side}`);
        this.rememberPose(bone);
      }
      this.fitArm(side, headsetSide.lerp(running, run), THREE.MathUtils.smoothstep(time, 0, .22));
    }
  }

  private orient(bone: THREE.Bone, rest: THREE.Vector3, worldDirection: THREE.Vector3, blend: number): void {
    const inverse = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
    const direction = worldDirection.normalize().applyQuaternion(inverse);
    const rotation = new THREE.Quaternion().setFromUnitVectors(rest.clone().normalize(), direction);
    bone.quaternion.slerp(rotation, blend);
  }
}

const accessoryBox = new THREE.BoxGeometry();
const accessoryShell = new THREE.MeshStandardMaterial({ color: 0x23263c });
const accessoryLight = new THREE.MeshBasicMaterial({ color: 0x71f8db });
