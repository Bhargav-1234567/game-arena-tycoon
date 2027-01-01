import { batchCharacter } from '../characters/CharacterBatch.ts';
import * as THREE from 'three';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import type { Employee } from '../data/employees.ts';
import { randomCharacterAppearance, applyCharacterAppearance } from '../characters/CharacterAppearance.ts';
import { OriginalCharacterMotion } from '../characters/OriginalCharacterMotion.ts';
import { AssetManager } from '../services/AssetManager.ts';
import type { FacilityEntity } from './FacilityEntity.ts';
import { makeTools } from './StaffProps.ts';

export type WorkerPose = 'Idle' | 'Walk' | 'Assist' | 'Repair' | 'PickUp' | 'Mop' | 'CarryBag' | 'Dispose' | 'Collect' | 'CollectCash' | 'CarryCrate' | 'Restock' | 'FillWater';
const colors = { janitor: '#399a88', technician: '#c38636', attendant: '#577fc1', receptionist: '#704b80', collector: '#347147' };

export class EmployeeAvatar {
  readonly group = new THREE.Group();
  private props?: ReturnType<typeof makeTools>;
  private get tools() { return this.props ??= makeTools(); }
  ready = false;
  private disposed = false;
  private background = false;
  private model?: THREE.Group;
  private rig?: OriginalCharacterMotion;
  private mixer?: THREE.AnimationMixer;
  private clips = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private elapsed = 0;
  private readonly left = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  pose: WorkerPose = 'Idle';

  cashPickupPosition(): THREE.Vector3 | undefined {
    if (!this.rig) return;
    return this.group.localToWorld(this.rig.handPosition('R', new THREE.Vector3()));
  }

  async build(e: Employee) {
    if (this.background) { this.ready = true; return; }
    const person = CUSTOMER_CHARACTERS[e.seed % CUSTOMER_CHARACTERS.length];
    const model = await AssetManager.getInstance().loadRequiredModel(person.gamePath);
    if (this.disposed) {
      this.model = model;
      this.dispose();
      return;
    }
    if (this.background) { this.ready = true; return; }
    let seed = e.seed;
    const appearance = randomCharacterAppearance(person.gender, 'customer', () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0; return seed/4294967296;
    });
    appearance.top = e.role === 'receptionist' ? 'blazer' : e.role === 'technician' ? 'overshirt' : 'polo';
    appearance.bottoms = 'chinos'; appearance.shirtColor = colors[e.role]; appearance.pantsColor = '#34414f';
    appearance.headwear = e.role === 'attendant' ? 'baseball_cap' : 'none'; appearance.neckwear = 'none';
    applyCharacterAppearance(model,appearance);
    this.attach(model, 'Employee_' + e.name);
    this.animate('Idle',0,1,e.role);
  }

  attach(model: THREE.Group, name: string, allowLod = true): void {
    batchCharacter(model, allowLod);
    this.model = model;
    this.group.add(model);
    this.rig = new OriginalCharacterMotion(model,this.group);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of model.userData.animations as THREE.AnimationClip[]) this.clips.set(clip.name,this.mixer.clipAction(clip));
    const { vacuum, mop, crate, kit, bag, scanner, panel } = this.tools;
    this.group.add(vacuum,mop,crate,kit,bag,scanner,panel);
    this.group.name = name;
    this.ready = true;
  }

  animate(pose: WorkerPose, delta: number, speed: number, role: Employee['role'], machine?: FacilityEntity, progress = 0) {
    if (this.background) { this.pose = pose; return; }
    if (!this.ready) return;
    const walking = pose === 'Walk' || pose === 'CarryCrate' || pose === 'CarryBag';
    const action = this.clips.get(walking ? 'Walk' : pose === 'Assist' ? 'CheckIn' : 'Idle') ?? this.clips.get('Idle');
    if (action && pose === 'CollectCash' && this.pose !== 'CollectCash') {
      this.mixer!.stopAllAction();
      action.reset().play();
      action.paused = true;
      this.current = action;
    } else if (action && pose !== 'CollectCash' && this.current !== action) {
      this.current?.fadeOut(.12); action.reset().fadeIn(.12).play(); this.current = action;
    } else if (action && this.pose === 'CollectCash' && pose !== 'CollectCash') {
      action.paused = false;
    }
    if (this.pose !== pose) this.elapsed = 0;
    this.pose = pose; this.elapsed += delta * speed;
    const t = this.elapsed;
    const rig = this.rig!;
    rig.restoreAnimationPose();
    this.mixer!.update(delta * speed);
    rig.fit(0);
    const blend = THREE.MathUtils.smoothstep(t, 0, .23);
    const reachPhase = Math.sin(Math.PI * THREE.MathUtils.smoothstep(progress, 0, 1));
    const { vacuum, mop, kit, lid, bag, crate, scanner, panel } = this.tools;
    vacuum.visible = pose === 'PickUp';
    mop.visible = pose === 'Mop' || (role === 'janitor' && pose === 'Walk');
    kit.visible = pose === 'Repair' || (role === 'technician' && pose === 'Walk');
    bag.visible = pose === 'CarryBag' || pose === 'Dispose';
    crate.visible = pose === 'CarryCrate' || pose === 'Restock' || (pose === 'Collect' && progress > .46);
    scanner.visible = pose === 'Assist';
    panel.visible = pose === 'Restock' && machine?.type === 'vending';
    if (panel.visible && machine) {
      if (panel.parent !== machine.group) machine.group.add(panel);
      const layout = machine.layout;
      panel.position.set(layout.entry[0] - .15, (layout.controls?.[0] ?? 1) - .2, layout.halfDepth + .015);
      panel.rotation.y = -1.25 * Math.min(1, progress * 6, (1 - progress) * 6);
    }

    if (pose === 'Mop') {
      const sweep = Math.sin(t * 3.4);
      mop.position.set(-.08 + sweep * .23, .004, .36 + .08 * Math.cos(t * 3.4));
      mop.rotation.set(-.29, 0, -.16 * sweep);
      const lowerGrip = this.left.set(0, .55, 0).applyEuler(mop.rotation).add(mop.position);
      const upperGrip = this.right.set(0, .88, 0).applyEuler(mop.rotation).add(mop.position);
      rig.workPose(lowerGrip, upperGrip, .12, .32, blend);
    } else if (mop.visible) {
      rig.workPose(this.left.set(-.26, .88, .13), undefined, 0, 0, blend);
      rig.handPosition('L', mop.position);
      mop.position.y -= .73;
      mop.rotation.set(-.07, 0, -.10);
    }

    if (pose === 'Repair') {
      const turn = Math.sin(t * 5) * .039;
      kit.position.set(.27, .02, .19);
      lid.rotation.x = -1.25 * Math.min(1, progress * 7, (1 - progress) * 7);
      lid.position.z = -.085;
      rig.workPose(this.left.set(-.15, .82, .35), this.right.set(.14 + turn, .69, .39),
        .28 * Math.min(1, reachPhase * 2), .40, blend);
    } else if (kit.visible) {
      rig.workPose(undefined, this.right.set(.26, .78, .11), 0, 0, blend);
      rig.handPosition('R', kit.position);
      kit.position.y -= .16;
      lid.rotation.x = 0;
      lid.position.z = 0;
    }

    if (pose === 'PickUp') {
      // Keep the nozzle at floor height; move the tool instead of repeatedly crouching.
      const stroke = Math.sin(t * 3.2);
      vacuum.position.set(stroke * .075, 0, stroke * .075);
      vacuum.rotation.set(0, stroke * .08, 0);
      const lowerGrip = this.left.set(0, .72, .17).applyEuler(vacuum.rotation).add(vacuum.position);
      const upperGrip = this.right.set(0, .94, .08).applyEuler(vacuum.rotation).add(vacuum.position);
      rig.workPose(lowerGrip, upperGrip, .025, .12, blend);
    } else if (pose === 'CollectCash') {
      const reach = THREE.MathUtils.smoothstep(progress, 0, .8);
      rig.workPose(undefined, this.right.set(.24, .86 + reach * .1, .15 + reach * .23), 0, 0, blend);
    } else if (pose === 'Collect') {
      const height = .85 - reachPhase * .43;
      const left = this.left.set(-.20, height, .25);
      const right = this.right.set(.20, height, .25);
      rig.workPose(left, right, reachPhase * .43, reachPhase * .56, blend);
    } else if (pose === 'CarryBag' || pose === 'Dispose') {
      const lift = pose === 'Dispose' ? reachPhase : 0;
      rig.workPose(this.left.set(-.24 + lift * .10, .73 + lift * .31, .10 + lift * .29),
        undefined, 0, lift * .19, blend);
    } else if (pose === 'FillWater') {
      const reach = THREE.MathUtils.smoothstep(progress, 0, .14) * (1 - THREE.MathUtils.smoothstep(progress, .20, .34));
      rig.workPose(undefined, this.right.set(.15, .79 + .33 * reach, .13 + .37 * reach), 0, .11 * reach, blend);
    } else if (pose === 'CarryCrate' || pose === 'Restock') {
      const [height, reach] = machine?.layout.controls ?? [1.06, .36];
      const loading = pose === 'Restock' ? Math.sin(t * 3.4) * .5 + .5 : 0;
      rig.workPose(this.left.set(-.20, .85 + loading * .07, .29),
        this.right.set(.20, .85 + loading * (height - .85), .29 + loading * Math.max(0, reach - .19)),
        0, .05 + loading * .12, blend);
    } else if (pose === 'Assist') {
      const scan = Math.sin(t * 3.2) * .5 + .5;
      rig.workPose(this.left.set(-.18, .96 + scan * .06, .23 + scan * .10),
        this.right.set(.15, .94, .25), 0, .12, blend);
      rig.handPosition('L', scanner.position);
      scanner.position.y += .02;
    }
    if (bag.visible) {
      rig.handPosition('L', bag.position);
      bag.position.y -= .13;
      bag.rotation.x = pose === 'Dispose' ? -reachPhase * 1.4 : Math.sin(t * 5) * .11;
    }
    if (crate.visible) {
      rig.handPosition('L', crate.position);
      crate.position.x += .20;
      crate.position.y -= .12;
    }
  }

  async restoreVisual(e: Employee) {
    if (!this.background || this.disposed) return;
    this.background = false;
    await this.build(e);
  }

  unloadVisual() {
    // Job eligibility uses ready, even when no rig exists.
    this.background = true;
    this.mixer?.stopAllAction();
    if (this.model) {
      this.mixer?.uncacheRoot(this.model);
      this.model.traverse(node => {
        const mesh = node as THREE.SkinnedMesh;
        if (!mesh.isMesh) return;
        if (mesh.userData.ownedCharacterGeometry) mesh.geometry.dispose();
        if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
      });
      this.model=undefined;
    }
    this.clips.clear();
    this.current = this.mixer = this.rig = undefined;
    this.group.clear();
    if (!this.props) return;
    const {vacuum,mop,crate,kit,bag,scanner,panel} = this.props;
    this.props = undefined;
    panel.removeFromParent();
    for (const prop of [vacuum,mop,crate,kit,bag,scanner,panel]) prop.traverse(node=>{
      const mesh=node as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
    });
  }

  dispose() {
    this.disposed = true;
    this.ready = false;
    this.group.removeFromParent();
    this.unloadVisual();
  }
}
