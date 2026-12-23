import { arenaTeams, arenaScore, showPhase, showTime } from '../data/TournamentArena.ts';
import { audienceShift, hallBounds, hallObstacles, hallPads, playerAt, competitorCount, stageWallZ, vipRoomFront, vipWallX } from '../data/HallLayout.ts';
import { directHall, type Pose } from '../data/HallDirector.ts';
import { vipCrown } from '../entities/VipModels.ts';
import { hallModels, cup, type HallSlider } from './HallModels.ts';
import { HallBroadcast } from './HallBroadcast.ts';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { attachCharacterStyle } from '../characters/CharacterStyle.ts';
import { batchCharacter, shareCharacterSkeleton } from '../characters/CharacterBatch.ts';
import { selectCharacterLod } from '../characters/CharacterLod.ts';
import { drawFittedText } from '../services/LoungeArtwork.ts';
import * as THREE from 'three';
import { buildBroadcastHeadset } from '../characters/BroadcastHeadset.ts';
import { OriginalCharacterMotion } from '../characters/OriginalCharacterMotion.ts';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import type { ArenaMatch, ArenaState } from '../data/TournamentArena.ts';
import { AssetManager } from '../services/AssetManager.ts';

// Arena outfits are fixed. Share surface data, never bones or mixer state.
const templates = new Map<string, Promise<THREE.Group>>();
function visitorTemplate(path: string): Promise<THREE.Group> {
  const pending = AssetManager.getInstance().loadRequiredModel(path);
  pending.catch(() => templates.delete(path));
  return pending;
}
const finalized = new WeakSet<THREE.Group>();

interface ArenaVisitor {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  motion: OriginalCharacterMotion;
  walk: THREE.AnimationAction;
  seated: THREE.AnimationAction;
  fixedPose?: boolean;
  stand: THREE.AnimationAction;
}

export class TournamentArenaScene {
  readonly group = new THREE.Group();
  readonly fixtures = new THREE.Group();
  private doors: HallSlider[] = [];
  private crowd = new THREE.Group();
  private layoutKey = '';
  private scoreKey = '';
  readonly shell = new THREE.Group();
  private trophy = cup();
  private blocks: number[][] = [];
  private bounds = hallBounds(1);
  private closed = false;
  layoutVersion = 0;
  private budget = 0;
  visibleCount = 0;
  private spots = [new THREE.PointLight(0x57dfff,30,10),new THREE.PointLight(0xea5fff,30,10)];
  private actors = new Map<number, ArenaVisitor>();
  private loading = new Set<number>();
  private failed = new Set<number>();
  private scoreCanvas = document.createElement('canvas');
  private readonly broadcast = new HallBroadcast();
  private scoreTexture = new THREE.CanvasTexture(this.scoreCanvas);
  private celebration = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }),
    420
  );
  private ribbon = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.celebration.position.set(10,0,-4);
    this.group.add(this.shell,this.trophy,...this.spots);
    this.celebration.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.celebration.visible = false;
    this.celebration.frustumCulled = false;
    this.group.add(this.fixtures, this.crowd, this.celebration);
    scene.add(this.group);
    this.scoreCanvas.width = 1024;
    this.scoreCanvas.height = 320;
    this.scoreTexture.colorSpace = THREE.SRGBColorSpace;
  }

  itemAt(ray: THREE.Raycaster, arena: ArenaState): number | undefined {
    const hit = ray.intersectObject(this.fixtures,true).find(entry=>entry.object.name!=='hallGlass');
    if (!hit) return;
    const {x,y,z} = hit.point, b = this.bounds.minZ;
    if (x>vipWallX && z<vipRoomFront && z>stageWallZ(arena.level)) return arena.equipment[13]?13:undefined;
    if (hit.object instanceof THREE.Mesh && hit.object.material.map === this.broadcast.texture) return 3;
    const pads=hallPads(arena.level);
    const built=(index:number)=>arena.equipment[index]?index:undefined;
    if (Math.abs(z-pads[14][1])<.5 && Math.abs(x-pads[14][0])<.78) return built(14);
    if (x>this.bounds.maxX-2.6 && Math.abs(z-7.5)<1.85) return built(9);
    if (x<1.25) for (const i of [11,12]) if (Math.abs(z-pads[i][1])<.75) return built(i);
    const screenZ=stageWallZ(arena.level)+.35;
    if (Math.abs(z-screenZ)<.86) {
      if (Math.abs(x-2)<.57 || Math.abs(x-18)<.57) return built(10);
      if (y>2.55 && x>3 && x<15.3) return 3;
    }
    if (Math.abs(x-10)<3.3 && Math.abs(z-pads[8][1]+.45)<.9) return built(8);
    if (y<.09) return;
    if (z<b+7 && x>18) return z>b+5 ? 7 : 6;
    if (z<b+5) {
      if (y>4.3 && z>b+1) return 5;
      if (z<b+1) return 3;
      if (z>playerAt(0,competitorCount(arena),b)[1]-.32) return 2;
      return y>1.07 ? 0 : 1;
    }
    if (z>=-.5-audienceShift(arena.level) && z<=5-audienceShift(arena.level) && x<19) return 4;
    return undefined;
  }

  // A new fixture can occupy the build pad or an expansion can move a desk.
  // Find the nearest free position once after each layout change.
  clearFootprint(position: THREE.Vector3) {
    const blocked = this.createNavigationQuery();
    if (!blocked(position,position)) return;
    const candidate = position.clone();
    for (let ring = 1; ring<=60; ring++) {
      for (let i=0; i<16; i++) {
        const a = i*Math.PI/8;
        candidate.set(position.x+.2*ring*Math.sin(a),0,position.z+.2*ring*Math.cos(a));
        if (!blocked(position,candidate)) {
          position.copy(candidate);
          return;
        }
      }
    }
    position.set(7,0,8.75);
  }

  createNavigationQuery(radius = .23) {
    return (_from: THREE.Vector3, {x,z}: THREE.Vector3) =>
      x<radius+.15 || x>this.bounds.maxX-radius-.15 || z<this.bounds.minZ+radius+.25 ||
      z>10-radius-.1 || this.blocks.some(([l,r,t,b]) => x>l-radius && x<r+radius && z>t-radius && z<b+radius);
  }

  floor(x: number,z: number,arena: ArenaState) {
    if (!arena.equipment[8] && (arena.active || arena.postMatchRemaining) && Math.abs(x-10)<2 && Math.abs(z+4.45+audienceShift(arena.level))<.83) return .12;
    return (x>=.2 && x<=18.1 && z<this.bounds.minZ+4.9) ||
      (arena.equipment[8] && Math.abs(x-10)<2+.25*arena.equipment[8] && Math.abs(z+4.45+audienceShift(arena.level))<.83) ? .28 : 0;
  }

  private release(root: THREE.Object3D) {
    root.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      if (node instanceof THREE.InstancedMesh) node.dispose();
      for (const m of Array.isArray(node.material)?node.material:[node.material]) {
        if (m.map && m.map!==this.scoreTexture && m.map!==this.broadcast.texture) m.map.dispose();
        m.dispose();
      }
    });
    root.clear();
  }

  dispose() {
    this.closed = true;
    templates.clear();
    for (const actor of this.actors.values()) {
      actor.mixer.stopAllAction();
      actor.group.children[0].traverse(m => {
        if (m instanceof THREE.SkinnedMesh) m.skeleton.dispose();
        if (m instanceof THREE.Mesh && m.material.userData?.ownedBroadcastMaterial) m.material.dispose();
      });
      actor.group.children[0].removeFromParent();
    }
    this.actors.clear();
    this.group.removeFromParent();
    this.release(this.group);
    this.scoreTexture.dispose();
    this.broadcast.dispose();
  }

  sync(arena: ArenaState) {
    const match = arena.active ?? arena.last;
    const teams = arenaTeams(match);
    const key = [arena.level,!!(arena.active || arena.postMatchRemaining),competitorCount(arena),...arena.equipment,...teams.map(team=>team.color)].join('/');
    if (key !== this.layoutKey) {
      this.release(this.fixtures);
      this.release(this.shell);
      this.doors = hallModels(this.fixtures,this.shell,arena,this.scoreTexture,this.broadcast.texture);
      this.bounds = hallBounds(arena.level);
      this.blocks = hallObstacles(arena);
      this.spots.forEach((spot,i) => spot.position.set(6+i*8,4,this.bounds.minZ+4));
      this.layoutKey = key;
      this.layoutVersion++;
    }
    const score = match ? arenaScore(match) : [0, 0];
    const status = !match ? 'TOURNAMENT ARENA' : arena.active
      ? showPhase(arena).toUpperCase()
      : teams[score[0] > score[1] ? 0 : 1].name.toUpperCase() + ' WINS · $' + match.prize;
    const scoreKey = [arena.equipment[3], status, ...score, ...teams.flatMap(team => [team.name, team.color])].join(':');
    if (scoreKey === this.scoreKey) return;
    this.scoreKey = scoreKey;
    const ctx = this.scoreCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#15142e';
    ctx.fillRect(0, 0, 1024, 320);
    const stretch = 1 / .29 / (1024 / 320);
    ctx.textAlign = 'center';
    teams.forEach((team, index) => {
      const x = index * 512;
      ctx.fillStyle = team.color;
      ctx.fillRect(x, 0, 512, 12);
      ctx.fillStyle = team.color + '22';
      ctx.fillRect(x + 12, 24, 488, 208);
      ctx.fillStyle = team.color;
      ctx.font = '800 49px system-ui';
      drawFittedText(ctx, stretch, team.name.toUpperCase(), x + 256, 86, 444);
      ctx.fillStyle = '#fff9ec';
      ctx.font = '900 118px system-ui';
      drawFittedText(ctx, stretch, String(score[index]), x + 256, 208, 410);
    });
    ctx.fillStyle = '#ffda88';
    ctx.font = '800 38px system-ui';
    drawFittedText(ctx, stretch, 'VS', 512, 181, 74);
    drawFittedText(ctx, stretch, status, 512, 288, 950);
    this.scoreTexture.anisotropy = 8;
    this.scoreTexture.needsUpdate = true;
  }

  private async loadVisitor(index: number, player: boolean): Promise<void> {
    this.loading.add(index);
    try {
      const path = CUSTOMER_CHARACTERS[Math.abs(index) % CUSTOMER_CHARACTERS.length].gamePath;
      if (!templates.has(path)) templates.set(path, visitorTemplate(path));
      const template = await templates.get(path)!;
      if (this.closed) return;
      if (!finalized.has(template)) {
        batchCharacter(template, true, true);
        finalized.add(template);
      }
      const model = clone(template) as THREE.Group;
      shareCharacterSkeleton(model);
      attachCharacterStyle(model);
      // SkeletonUtils clones the rig but does not copy render callbacks.
      model.traverse(node => {
        if (node instanceof THREE.SkinnedMesh && node.geometry.userData.characterRanges) {
          node.onBeforeRender = selectCharacterLod;
        }
      });
      const group = new THREE.Group();
      group.add(model);
      group.visible = false;
      this.crowd.add(group);
      const mixer = new THREE.AnimationMixer(model);
      const clips = template.userData.animations as THREE.AnimationClip[];
      const walk = mixer.clipAction(clips.find(clip => clip.name === 'Walk')!);
      const presenter = index < 0;
      const seated = mixer.clipAction(clips.find(clip => clip.name === (presenter ? 'Idle' : player ? 'Gaming' : 'SitDown'))!);
      const stand = mixer.clipAction(clips.find(clip => clip.name === 'Idle')!);
      for (const action of [walk, seated, stand]) action.play();
      stand.timeScale = 1;
      if (index>=90) vipCrown(group);
      if (index===-10) {
        const headset=buildBroadcastHeadset(4);
        headset.name='Official headset';
        headset.scale.setScalar(model.userData.customHuman.height/1.73);
        model.getObjectByName('Head')!.add(headset);
      } else if (index<=-5) {
        const camera = index>=-7;
        const prop = new THREE.Mesh(new THREE.BoxGeometry(...(camera ? [.32,.22,.23] : [.035,1.3,.04])),
          new THREE.MeshStandardMaterial({color:camera ? 0x151932 : 0xffbb44}));
        prop.position.set(0,camera ? 1.52 : .66,.38);
        const end = new THREE.Mesh(new THREE.BoxGeometry(...(camera ? [.13,.12,.06] : [.43,.1,.18])),
          new THREE.MeshBasicMaterial({color:camera ? 0xfff9dc : 0x5dd5ee}));
        end.position.set(0,camera?.11:-.6,camera?.14:0);
        end.name = camera ? 'flash' : 'brush';
        prop.add(end);
        group.add(prop);
      }
      if (index===-3 || index===-4) {
        const jacket = new THREE.Mesh(new THREE.BoxGeometry(.5,.63,.32),new THREE.MeshStandardMaterial({color:0x101526}));
        jacket.position.y=1.17;
        group.add(jacket);
      }
      this.actors.set(index, { group, mixer, motion: new OriginalCharacterMotion(model, group), walk, seated, stand });
      seated.time = player ? (index % 7) * .13 : Math.max(0, seated.getClip().duration - .001);
      seated.timeScale = player || presenter ? 1 : 0;
      group.name = index === -10 ? 'Floor official' : index === -1 ? 'Anchor' : index === -2 ? 'Analyst' : index<=-8 ? 'Cleaner'
        : index<=-5 ? 'Photographer' : index<0 ? 'Security' : index>=90 ? 'VIP' : player ? 'Competitor' : 'Fan';
    } catch (error) {
      this.failed.add(index);
      console.warn('Could not load tournament visitor.', error);
    } finally {
      this.loading.delete(index);
    }
  }

  private senseDoors(x:number,z:number) {
    for (const door of this.doors) {
      if (door.open) continue;
      const dx=Math.abs(x-door.x), dz=Math.abs(z-door.z);
      door.open = (door.alongX ? dx : dz)<door.width/2+.12 && (door.alongX ? dz : dx)<1.65;
    }
  }

  update(arena: ArenaState, delta: number, player: THREE.Vector3) {
    this.sync(arena);
    this.broadcast.update(arena);
    const time = showTime(arena), match = arena.active ?? arena.last;
    this.visibleCount = 0;
    this.budget = 3;
    for (const actor of this.actors.values()) actor.group.visible = false;
    this.trophy.visible = !!arena.equipment[8] || time>=375 && time<425;
    this.trophy.position.set(10,arena.equipment[8] ? .285+.05*arena.equipment[8] : .12,-4.6-audienceShift(arena.level));
    const burst = time>=395 ? time-395 : time-375;
    this.celebration.visible = !!match && burst>=0 && burst<4;
    if (this.celebration.visible) this.animateConfetti(match!,burst,audienceShift(arena.level));
    for (const spot of this.spots) spot.intensity = (18+arena.equipment[5]*5)*(time>=375 && time<425 ? 1.7+.3*Math.sin(time*3) : 1);
    for (const door of this.doors) door.open=false;
    this.senseDoors(player.x,player.z);
    directHall(arena,(id,p) => {
      if (p.act==='walk') this.senseDoors(p.x,p.z);
      this.place(id,p,time,delta,arena);
    });
    for (const door of this.doors) {
      const axis=door.alongX?'x':'z';
      door.leaves.forEach((leaf,i)=>{
        const target=door[axis]+(i?1:-1)*door.width*(door.open?.75:.25);
        leaf.position[axis]=THREE.MathUtils.lerp(leaf.position[axis],target,Math.min(1,delta*12));
      });
    }
  }

  private place(id: number, p: Pose, t: number, dt: number, arena: ArenaState) {
    const actor = this.actors.get(id);
    if (!actor) {
      if (!this.loading.has(id) && !this.failed.has(id) && this.budget-- > 0) void this.loadVisitor(id,id>=0 && id<10);
      return;
    }
    this.visibleCount++;
    const { group, mixer, motion, seated, stand, walk } = actor;
    const y = this.floor(p.x,p.z,arena);
    group.position.set(p.x,y,p.z);
    group.rotation.y = p.yaw;
    group.visible = true;
    const sitting = p.act==='sit' || p.act==='play';
    if (p.act==='sit' && actor.fixedPose) return;
    actor.fixedPose = p.act==='sit';
    motion.restoreAnimationPose();
    walk.setEffectiveWeight(Number(p.act==='walk'));
    seated.setEffectiveWeight(Number(sitting));
    stand.setEffectiveWeight(Number(!sitting && p.act!=='walk'));
    mixer.update(dt);
    motion.fit(+sitting,p.act==='play'?.46:.49,p.act==='play'?1.07:.65,p.act==='play'?.55:.22,.2,y);
    const wave = Math.sin(t*6+id);
    const v = (x:number,h:number,z:number) => new THREE.Vector3(x,h,z);
    if (p.act==='watch') {
      motion.workPose(v(.1,1.18,.25),v(-.1,1.24,.27),.09*Math.sin(t*2),.1,1);
    } else if (p.act==='radio') {
      motion.workPose(v(-.23,.95,.15),v(.16,motion.metadata.height-.16,.04),0,.05,1);
    } else if (p.act==='signal') {
      motion.workPose(v(-.22,.95,.16),v(.31,1.48+.07*wave,.56),0,.05,1);
    } else if(p.act==='clap') {
      const d = .12+.11*Math.sin(13*t+id);
      motion.workPose(v(-d,1.3,.38),v(d,1.3,.38),0,0,1);
    } else if(p.act==='lift') {
      motion.workPose(v(-.31,1.6,.28),v(.19,1.86+.04*wave,.26),0,0,1);
      group.localToWorld(motion.handPosition('R',this.trophy.position));
      this.trophy.position.y-=.09;
    } else if(p.act==='wave') motion.workPose(v(-.4,1.72+.16*wave,.18),v(.38,1.8,.23),0,0,1);
    else if(p.act==='speak') motion.workPose(v(-.27,1.08,.43),v(.33+.11*wave,1.4+.1*wave,.32),0,.05,1);
    else if(p.act==='buy') motion.workPose(undefined,v(.2,1.2,.52),0,.13,1);
    else if(id<=-5 && id>=-7) {
      motion.workPose(v(-.14,1.52,.34),v(.14,1.52,.34),0,0,1);
      group.getObjectByName('flash')!.visible=p.act==='shoot' && (t+id*.37)%1.7<.13;
    } else if(p.act==='sweep') {
      group.children[1].rotation.z=.32*wave;
      motion.workPose(v(-.1,1,.4),v(.12,.87,.4),.05,.25,1);
    }
  }

  private animateConfetti(match: ArenaMatch, time: number, dz:number): void {
    const score = arenaScore(match);
    const winnerColor = new THREE.Color(arenaTeams(match)[score[0] > score[1] ? 0 : 1].color);
    const palette = [winnerColor, new THREE.Color(0xffcf36), new THREE.Color(0xffffff),
      winnerColor, new THREE.Color(0xff528d), new THREE.Color(0x4dfff4)];
    const pieces = this.celebration;
    const ribbon = this.ribbon;
    // Stagger overhead releases across the stage and stands. Each strip tumbles independently.
    for (let i = 0; i < pieces.count; i++) {
      const phase = i * 2.39996;
      const age = time - (i % 17) * .085;
      const drift = phase + age * 3;
      const y = 4.6 + Math.cos(phase * 3) * 1.1 - age * (1.15 + i % 7 * .13) - .22 * age * age;
      ribbon.position.set((i % 31 / 30 - .5) * 11.8 + Math.sin(drift) * .46,
        y, 3.65 - dz - (i % 23 / 22) * 6.7 + Math.cos(drift) * .42);
      ribbon.rotation.set(drift, phase + age * 5, phase - age * (2 + i % 5));
      if (age < 0 || y < .48) ribbon.scale.setScalar(0);
      else ribbon.scale.set(.105 + i % 3 * .025, .21 + i % 5 * .05, 1);
      ribbon.updateMatrix();
      pieces.setMatrixAt(i, ribbon.matrix);
      pieces.setColorAt(i, palette[i % palette.length]);
    }
    pieces.instanceMatrix.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    pieces.material.opacity = 1 - THREE.MathUtils.smoothstep(time, 3.45, 4);
  }

}
