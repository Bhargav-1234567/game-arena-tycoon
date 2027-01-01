import * as THREE from 'three';
import { RECEPTIONIST_CHARACTER } from '../data/characters.ts';
import { applyCharacterAppearance, randomCharacterAppearance } from '../characters/CharacterAppearance.ts';
import { AssetManager } from '../services/AssetManager.ts';
import type { CollisionSystem } from '../systems/CollisionSystem.ts';
import { EmployeeAvatar } from './EmployeeAvatar.ts';
import type { ManualWork } from '../systems/LoungeOperations.ts';

export class Receptionist {
  private readonly avatar = new EmployeeAvatar();
  readonly group = this.avatar.group;
  readonly input = new THREE.Vector2();
  enabled = false;
  onDuty = true;
  movementSpeed = 1;
  operationSpeed = 1;
  public moving = false;
  handAction?: ManualWork['pose'];
  readonly handColors = { skin: 0xc38762, shirt: 0x23354d, trim: 0x36ddda };

  async build(scene: THREE.Scene) {
    const model = await AssetManager.getInstance().loadRequiredModel(RECEPTIONIST_CHARACTER.gamePath);
    const look = randomCharacterAppearance('female', 'receptionist');
    applyCharacterAppearance(model, look);
    this.handColors.skin = model.userData.skinTone ?? this.handColors.skin;
    this.handColors.shirt = new THREE.Color(look.shirtColor).getHex();
    this.handColors.trim = new THREE.Color(look.accentColor).getHex();
    this.avatar.attach(model, 'Receptionist_Isha', false);
    scene.add(this.group);
    this.enabled = true;
  }

  update(delta: number, collision: Pick<CollisionSystem, 'createNavigationQuery'>) {
    this.moving = false;
    if (!this.enabled) return;
    const p = this.group.position;
    const before = p.clone();
    if (this.onDuty && this.input.lengthSq() > .001) {
      const { x, y } = this.input.clone().clampLength(0, 1);
      const speed = delta * 2.8 * Math.SQRT1_2 * this.movementSpeed;
      const blocked = collision.createNavigationQuery(.23, undefined, undefined, true);
      for (const [dx, dz] of [[(x+y)*speed, 0], [0, (y-x)*speed]]) {
        const next = p.clone().set(p.x + dx, 0, p.z + dz);
        if (!blocked(p, next)) p.copy(next);
      }
    }
    this.moving = before.distanceToSquared(p) > 1e-8;
    if (this.moving) this.group.rotation.y = Math.atan2(p.x-before.x, p.z-before.z);
  }

  animate(delta: number, checkingIn: boolean, work?: ManualWork): void {
    if (work && !this.moving) {
      const p = this.group.position;
      const heading = Math.atan2(work.facing.x - p.x, work.facing.z - p.z);
      const turn = THREE.MathUtils.euclideanModulo(heading - this.group.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
      this.group.rotation.y += THREE.MathUtils.clamp(turn, -delta * 8, delta * 8);
    }
    const pose = this.moving ? 'Walk' : checkingIn ? 'Assist' : work?.pose ?? 'Idle';
    this.handAction = checkingIn ? 'Assist' : work?.pose;
    const speed = this.moving ? this.movementSpeed : this.handAction ? this.operationSpeed : 1;
    this.avatar.animate(pose, delta, speed, 'receptionist', work?.machine, work?.progress);
  }
}
