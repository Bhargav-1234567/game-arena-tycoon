import * as THREE from 'three';
import { applyCharacterAppearance, randomCharacterAppearance } from '../characters/CharacterAppearance.ts';
import { batchCharacter } from '../characters/CharacterBatch.ts';
import { OriginalCharacterMotion } from '../characters/OriginalCharacterMotion.ts';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import { AssetManager } from '../services/AssetManager.ts';

// Office-local waypoints follow the open side of the desk and pass in front of the guest chairs.
const routine = [
  [9, 3, 6.54, 'Gaming'], [1.2, 3, 6.54, 'StandUp'],
  [1.6, 5.14, 6.65, 'Walk'], [2.6, 5.14, 2.91, 'Walk'],
  [2.2, 1.74, 2.91, 'Walk'], [6, 1.74, 2.91, 'Write'],
  [2.2, 5.14, 2.91, 'Walk'], [5, 5.14, 2.91, 'Call'],
  [2.6, 5.14, 6.65, 'Walk'], [3, 5.14, 6.65, 'Rest'],
  [1.6, 3, 6.54, 'Walk'], [1.2, 3, 6.54, 'SitDown'],
] as const;

export class OfficeManager {
  readonly group = new THREE.Group();
  private readonly actor = new THREE.Group();
  private readonly phone = new THREE.Mesh(new THREE.BoxGeometry(.035, .17, .085),
    new THREE.MeshStandardMaterial({ color: 0x152438 }));
  private readonly pen = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .16, 6),
    new THREE.MeshStandardMaterial({ color: 0x244873 }));
  private rig?: OriginalCharacterMotion;
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private current?: THREE.AnimationAction;
  private index = 0;
  private elapsed = 0;
  private readonly target = new THREE.Vector3();

  private look?: ReturnType<typeof randomCharacterAppearance>;
  private generation = 0;

  unloadVisual(): void {
    this.generation++;
    this.mixer?.stopAllAction();
    this.actions.clear();
    this.actor.traverse(node => { if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose(); });
    this.actor.clear();
    this.current = this.rig = this.mixer = undefined;
  }

  async load(): Promise<void> {
    const generation = ++this.generation;
    const model = await AssetManager.getInstance().loadRequiredModel(CUSTOMER_CHARACTERS[0].gamePath);
    if (generation !== this.generation) return;
    const look = this.look ??= randomCharacterAppearance('male');
    Object.assign(look, { top: 'blazer', bottoms: 'chinos', shoes: 'loafers', glasses: 'square',
      headwear: 'none', shirtColor: '#27475c', pantsColor: '#243140', accentColor: '#e8ba73' });
    applyCharacterAppearance(model, look);
    batchCharacter(model);
    this.actor.add(model, this.phone, this.pen);
    this.actor.rotation.y = Math.PI;
    this.pen.rotation.x = Math.PI / 2;
    this.group.add(this.actor);
    this.rig = new OriginalCharacterMotion(model, this.actor);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of model.userData.animations as THREE.AnimationClip[]) {
      this.actions.set(clip.name, this.mixer.clipAction(clip));
    }
    this.update(0);
  }

  update(dt: number): void {
    if (!this.rig || !this.mixer || !this.group.visible) return;
    this.elapsed += dt;
    while (this.elapsed >= routine[this.index][0]) {
      this.elapsed -= routine[this.index][0];
      this.index = (this.index + 1) % routine.length;
    }
    const [duration, x, z, task] = routine[this.index];
    const [, fromX, fromZ] = routine[(this.index + routine.length - 1) % routine.length];
    const t = this.elapsed / duration;
    this.actor.position.set(fromX + (x - fromX) * t, 0, fromZ + (z - fromZ) * t);
    const angle = task === 'Walk' ? Math.atan2(x - fromX, z - fromZ)
      : task === 'Call' || task === 'Rest' ? -Math.PI / 2 + .18 * Math.sin(this.elapsed) : Math.PI;
    const diff = angle - this.actor.rotation.y;
    this.actor.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-12 * dt));
    const action = this.actions.get(task) ?? this.actions.get('Idle')!;
    if (this.current !== action) {
      this.current?.fadeOut(.18);
      this.current = action.reset().play();
      if (task === 'StandUp' || task === 'SitDown') {
        action.setLoop(THREE.LoopOnce, 1).setDuration(duration);
        action.clampWhenFinished = true;
      }
      action.fadeIn(.18);
    }
    this.rig.restoreAnimationPose();
    this.mixer.update(dt);
    const seated = task === 'Gaming' ? 1 : task === 'SitDown' ? t : task === 'StandUp' ? 1 - t : 0;
    this.rig.fit(seated, .64, .98, .65, .5, .04 * (1 - seated));
    const blend = Math.min(1, this.elapsed * 3, (duration - this.elapsed) * 3);
    this.phone.visible = task === 'Call' && blend > .25;
    this.pen.visible = task === 'Write' && blend > .25;
    if (task === 'Write' || task === 'Call') {
      const writing = task === 'Write';
      const hand = writing ? this.target.set(.26 + .1 * Math.sin(this.elapsed * 6),
        1.48 + .04 * Math.sin(this.elapsed * 15), .5) : this.target.set(.155, 1.58, .02);
      this.rig.workPose(undefined, hand, 0, writing ? .08 : 0, blend);
      this.rig.handPosition('R', writing ? this.pen.position : this.phone.position);
    }
  }
}
