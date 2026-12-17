import { drawFittedText } from '../services/LoungeArtwork.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OriginalCharacterMotion } from '../characters/OriginalCharacterMotion.ts';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import { ARENA_CELEBRATION_SECONDS, ARENA_EXIT_SECONDS, arenaTeams, ARENA_CHECK_IN_SECONDS, ARENA_ROUND_SECONDS, arenaCapacity, arenaScore } from '../data/TournamentArena.ts';
import type { ArenaMatch, ArenaState } from '../data/TournamentArena.ts';
import { AssetManager } from '../services/AssetManager.ts';

interface ArenaVisitor {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  motion: OriginalCharacterMotion;
  walk: THREE.AnimationAction;
  seated: THREE.AnimationAction;
  stand: THREE.AnimationAction;
}

export class TournamentArenaScene {
  readonly group = new THREE.Group();
  private fixtures = new THREE.Group();
  private crowd = new THREE.Group();
  private layoutKey = '';
  private scoreKey = '';
  private actors = new Map<number, ArenaVisitor>();
  private loading = new Set<number>();
  private failed = new Set<number>();
  private scoreCanvas = document.createElement('canvas');
  private scoreTexture = new THREE.CanvasTexture(this.scoreCanvas);
  private doors: THREE.Group[] = [];
  private viewing = false;
  private celebration = new THREE.Points(
    new THREE.BufferGeometry(),
    new THREE.PointsMaterial({ size: .09, vertexColors: true, transparent: true, depthWrite: false })
  );

  constructor(scene: THREE.Scene) {
    this.group.position.set(7, 0, -30);
    this.group.rotation.y = Math.PI;
    this.group.visible = false;
    this.celebration.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(180 * 3), 3));
    this.celebration.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(180 * 3), 3));
    this.celebration.visible = false;
    this.celebration.frustumCulled = false;
    this.group.add(this.fixtures, this.crowd, this.celebration);
    scene.add(this.group);
    this.scoreCanvas.width = 1024;
    this.scoreCanvas.height = 320;
    this.scoreTexture.colorSpace = THREE.SRGBColorSpace;
  }

  setViewing(viewing: boolean): void {
    this.viewing = viewing;
    this.crowd.visible = viewing;
  }

  sync(arena?: ArenaState): void {
    this.group.visible = !!arena;
    if (!arena) return;
    const match = arena.active ?? arena.last;
    const teams = arenaTeams(match);
    const key = [arena.level, ...arena.equipment, ...teams.map(team => team.color)].join(':');
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.rebuild(arena);
    }
    const score = match ? arenaScore(match) : [0, 0];
    const status = !match ? 'TOURNAMENT ARENA' : arena.active
      ? match.remaining > match.rounds.length * ARENA_ROUND_SECONDS ? 'CHECK-IN OPEN' : 'BEST OF THREE'
      : teams[score[0] > score[1] ? 0 : 1].name.toUpperCase() + ' WINS · $' + match.prize;
    const scoreKey = [arena.equipment[3], status, ...score, ...teams.flatMap(team => [team.name, team.color])].join(':');
    if (scoreKey === this.scoreKey) return;
    this.scoreKey = scoreKey;
    const ctx = this.scoreCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#071427';
    ctx.fillRect(0, 0, 1024, 320);
    ctx.fillStyle = teams[0].color;
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillStyle = teams[1].color;
    ctx.fillRect(512, 0, 512, 10);
    const stretch = (5.4 + arena.equipment[3] * .65) / 1.8 / (1024 / 320);
    ctx.font = '800 54px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = teams[0].color;
    drawFittedText(ctx, stretch, teams[0].name.toUpperCase(), 245, 88, 460);
    ctx.fillStyle = teams[1].color;
    drawFittedText(ctx, stretch, teams[1].name.toUpperCase(), 780, 88, 460);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 96px sans-serif';
    drawFittedText(ctx, stretch, score.join('   –   '), 512, 205, 960);
    ctx.font = 'bold 38px sans-serif';
    drawFittedText(ctx, stretch, status, 512, 282, 950);
    this.scoreTexture.anisotropy = 8;
    this.scoreTexture.needsUpdate = true;
  }

  private rebuild(arena: ArenaState): void {
    const oldMaterials = new Set<THREE.Material>();
    this.fixtures.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      oldMaterials.add(child.material);
    });
    oldMaterials.forEach(material => material.dispose());
    this.fixtures.clear();
    const paint = (color: THREE.ColorRepresentation, roughness = .72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const wall = paint(0x48586b), steel = paint(0x657786, .34, .62), dark = paint(0x1d2633);
    const wood = paint(0x8d6650), carpet = paint(0x344354), tread = paint(0x252d38);
    const teams = arenaTeams(arena.active ?? arena.last).map(team => paint(team.color));
    const chair = paint(0x34546c);
    const glass = new THREE.MeshStandardMaterial({ color: 0x63aab8, transparent: true, opacity: .28, depthWrite: false });
    const glow = new THREE.MeshStandardMaterial({ color: 0x9adbe9, emissive: 0x63c9e8, emissiveIntensity: .35 + .16 * arena.equipment[5] });
    const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent = this.fixtures) => {
      const mesh = new THREE.Mesh(w < .8 && h < .8 && d < .8
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * .28)
        : new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    box(carpet, 13.9, .16, 9.9, 0, .08, 0);
    box(tread, 1.65, .015, 5.85, 0, .17, -1.86);
    box(wall, 14, 3.15, .22, 0, 1.735, 4.9);
    box(wall, .22, 3.15, 9.8, -6.9, 1.735, 0);
    box(wall, .22, .58, 9.8, 6.9, .45, 0);
    for (const z of [-4.75, -1.55, 1.55, 4.75]) box(steel, .21, 2.52, .15, 6.9, 1.44, z);
    for (const x of [-4.05, 4.05]) {
      box(wall, 5.7, .62, .22, x, .47, -4.88);
      box(glass, 5.7, 1.9, .08, x, 1.73, -4.87);
      box(steel, 5.7, .09, .14, x, 2.68, -4.88);
    }
    for (const x of [-1.18, 1.18]) box(steel, .14, 2.54, .19, x, 1.42, -4.88);
    box(steel, 2.5, .19, .24, 0, 2.68, -4.88);
    box(glow, .65, .12, .05, 0, 2.68, -5.02);
    const door = new THREE.Group();
    door.position.set(-1.09, .16, -4.89);
    this.fixtures.add(door);
    box(glass, 1.05, 2.3, .065, .53, 1.16, 0, door);
    box(steel, 1.06, .08, .085, .53, .07, 0, door);
    box(steel, .06, 2.32, .09, 1.06, 1.17, 0, door);
    box(steel, .23, .055, .11, .87, 1.08, 0, door);
    const opposite = door.clone();
    opposite.position.x = 1.09;
    opposite.scale.x = -1;
    this.fixtures.add(opposite);
    this.doors = [door, opposite];
    // The main camera sees the arena through the low cutaway side.
    box(tread, 12.6, .28, 3.38, 0, .3, 2.91);
    box(glow, 12.1, .035, .06, 0, .447, 1.22);
    box(tread, 1.45, .14, .42, 0, .23, 1.03);
    const screenWidth = 5.4 + arena.equipment[3] * .65;
    box(dark, screenWidth + .22, 1.94, .18, 0, 2.48, 4.69);
    const score = new THREE.Mesh(new THREE.PlaneGeometry(screenWidth, 1.8), new THREE.MeshBasicMaterial({ map: this.scoreTexture }));
    score.rotation.y = Math.PI;
    score.position.set(0, 2.48, 4.583);
    this.fixtures.add(score);
    if (arena.level >= 2) {
      for (const x of [-4.65, 4.65]) {
        box(steel, .12, 2.65, .13, x, 1.72, 4.45);
        box(teams[x < 0 ? 0 : 1], .64, 1.52, .08, x, 2.65, 4.48);
      }
    }
    if (arena.level >= 4) {
      box(steel, 11.62, .18, .22, 0, 3.29, 3.7);
      for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) box(glow, .27, .12, .28, x, 3.14, 3.65);
    }
    if (arena.level === 5) {
      for (const x of [-5.85, 5.85]) {
        box(glass, .08, 1.60, 2.45, x, 1.24, 2.95);
        box(steel, .12, .08, 2.45, x, 2.05, 2.95);
      }
    }
    for (const x of [-5.8, 5.8]) {
      box(steel, .14, 2.64, .14, x, 1.74, 3.7);
      box(dark, .38, .78, .34, x, 2.35, 3.61);
      box(glow, .22, .13, .16, x, 2.86, 3.55);
    }
    for (let index = 0; index < this.players(arena); index++) {
      const x = this.playerX(index, arena);
      const team = teams[index < this.players(arena) / 2 ? 0 : 1];
      const desk = 1.05 + arena.equipment[1] * .045;
      box(wood, desk, .083, .62, x, 1.18, 3.68);
      for (const side of [-.43, .43]) box(steel, .07, .72, .46, x + side, .79, 3.68);
      box(dark, .61, .36, .063, x, 1.53, 3.88);
      box(team, .55, .30, .019, x, 1.53, 3.837);
      box(steel, .085, .19, .085, x, 1.28, 3.94);
      box(dark, .15, .26 + .043 * arena.equipment[0], .32, x + .43, 1.39, 3.77);
      box(glow, .023, .17, .024, x + .43, 1.39, 3.59);
      box(dark, .35, .027, .13, x - .04, 1.24, 3.48);
      box(dark, .067, .032, .11, x + .24, 1.24, 3.48);
      box(steel, .35, .38, .33, x, .64, 2.88);
      box(team, .45, .12, .43, x, .83, 2.88);
      box(team, .44, .41 + .048 * arena.equipment[2], .11, x, 1.07, 2.65);
    }
    for (let index = 0; index < arenaCapacity(arena); index++) {
      const seat = this.spectatorSeat(index);
      box(tread, .69, seat.y - .16, .68, seat.x, (seat.y + .16) / 2, seat.z);
      box(steel, .44, .34, .42, seat.x, seat.y + .17, seat.z);
      box(chair, .55, .10, .48, seat.x, seat.y + .39, seat.z);
      box(chair, .55, .37, .09, seat.x, seat.y + .58, seat.z - .25);
    }
    const booth = arena.equipment[6];
    box(wood, 1.12 + .11 * booth, .08, .55, -5.3, 1.04, -2.4);
    box(steel, .83, .88, .42, -5.3, .57, -2.4);
    for (let i = 0; i < Math.min(3, booth); i++) box(dark, .34, .23, .07, -5.7 + i * .38, 1.24, -2.45);
    const replay = arena.equipment[7];
    for (const x of [4.96, ...(replay >= 3 ? [-4.45] : [])]) {
      box(steel, .08, 1.35, .08, x, .83, -1.78);
      box(steel, .48, .055, .43, x, .21, -1.78);
      box(dark, .25 + replay * .027, .20, .29, x, 1.56, -1.78);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(.072, .072, .085, 12), glow);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(x, 1.56, -1.61);
      this.fixtures.add(lens);
    }
  }

  private players(arena: ArenaState): number { return arena.level >= 3 ? 8 : 4; }

  private playerX(index: number, arena: ArenaState): number {
    const count = this.players(arena);
    return (index - (count - 1) / 2) * (count === 8 ? 1.42 : 2.65);
  }

  private spectatorSeat(index: number): THREE.Vector3 {
    const block = Math.floor(index / 8), slot = index % 8;
    const side = slot < 4 ? -1 : 1;
    return new THREE.Vector3(side * (1.16 + (slot % 4) * .79), .18 + block * .105, -.23 - block * .92);
  }

  private async loadVisitor(index: number, player: boolean): Promise<void> {
    this.loading.add(index);
    try {
      const model = await AssetManager.getInstance().loadRequiredModel(CUSTOMER_CHARACTERS[index % CUSTOMER_CHARACTERS.length].gamePath);
      const group = new THREE.Group();
      group.add(model);
      group.visible = false;
      this.crowd.add(group);
      const mixer = new THREE.AnimationMixer(model);
      const clips = model.userData.animations as THREE.AnimationClip[];
      const walk = mixer.clipAction(clips.find(clip => clip.name === 'Walk')!);
      const seated = mixer.clipAction(clips.find(clip => clip.name === (player ? 'Gaming' : 'SitDown'))!);
      const stand = mixer.clipAction(clips.find(clip => clip.name === 'StandUp')!);
      for (const action of [walk, seated, stand]) action.play();
      stand.timeScale = 0;
      this.actors.set(index, { group, mixer, motion: new OriginalCharacterMotion(model, group), walk, seated, stand });
      seated.time = player ? (index % 7) * .13 : Math.max(0, seated.getClip().duration - .001);
      seated.timeScale = player ? 1 : 0;
    } catch (error) {
      this.failed.add(index);
      console.warn('Could not load tournament visitor.', error);
    } finally {
      this.loading.delete(index);
    }
  }

  update(arena: ArenaState | undefined, delta: number): void {
    const postMatch = arena?.postMatchRemaining ?? 0;
    const match = arena?.active ?? (postMatch ? arena?.last : null);
    this.doors.forEach((door, index) => { door.rotation.y = this.viewing || match ? (index ? -.9 : .9) : 0; });
    const afterMatch = postMatch ? ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS - postMatch : 0;
    this.celebration.visible = this.viewing && !!match && !!postMatch && afterMatch < ARENA_CELEBRATION_SECONDS;
    if (this.celebration.visible && match) this.animateConfetti(match, afterMatch);
    if (!arena || !match || !this.viewing) {
      for (const actor of this.actors.values()) actor.group.visible = false;
      return;
    }
    const players = this.players(arena);
    const elapsed = ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS - match.remaining;
    const present = new Set<number>();
    for (let index = 0; index < players + match.attendance; index++) {
      const player = index < players;
      const key = player ? index : index - players + 8;
      present.add(key);
      const actor = this.actors.get(key);
      if (!actor) {
        if (!this.loading.has(key) && !this.failed.has(key)) void this.loadVisitor(key, player);
        continue;
      }
      const seat = player ? new THREE.Vector3(this.playerX(index, arena), .44, 2.88) : this.spectatorSeat(index - players);
      if (postMatch && afterMatch >= ARENA_CELEBRATION_SECONDS) {
        this.animateExit(actor, seat, index, afterMatch - ARENA_CELEBRATION_SECONDS, delta);
      } else this.animateVisitor(actor, seat, elapsed, index, delta, player);
    }
    for (const [key, actor] of this.actors) if (!present.has(key)) actor.group.visible = false;
  }

  private animateConfetti(match: ArenaMatch, time: number): void {
    const score = arenaScore(match);
    const winnerColor = new THREE.Color(arenaTeams(match)[score[0] > score[1] ? 0 : 1].color);
    const gold = new THREE.Color('#ffd470');
    const position = this.celebration.geometry.getAttribute('position');
    const colors = this.celebration.geometry.getAttribute('color');
    for (let index = 0; index < position.count; index++) {
      const phase = index * 2.39996;
      const age = Math.max(0, time - (index % 12) * .045);
      const side = index % 2 ? -1 : 1;
      const x = side * (3.6 + Math.cos(phase) * age * (1 + index % 4 * .18));
      const y = 1.3 + (2.6 + index % 9 * .25) * age - 1.8 * age * age;
      const z = 2.7 + Math.sin(phase) * age * .65 - age * .55;
      position.setXYZ(index, x, Math.max(-.2, y), z);
      const color = index % 3 ? winnerColor : gold;
      colors.setXYZ(index, color.r, color.g, color.b);
    }
    position.needsUpdate = true;
    colors.needsUpdate = true;
    this.celebration.material.opacity = 1 - THREE.MathUtils.smoothstep(time, 2.8, ARENA_CELEBRATION_SECONDS);
  }

  private animateExit(actor: ArenaVisitor, seat: THREE.Vector3, index: number, elapsed: number, delta: number): void {
    const time = elapsed - (index % 8) * .4 - Math.floor(index / 8) * .45;
    if (time <= 0) {
      this.animateVisitor(actor, seat, ARENA_CHECK_IN_SECONDS, index, delta, false);
      return;
    }
    const standTime = actor.stand.getClip().duration;
    const lane = Math.sign(seat.x) * .43;
    const crossTime = Math.abs(seat.x - lane) / 1.35;
    const doorTime = (seat.z + 5.18) / 1.45;
    const exitTime = time - standTime;
    actor.group.visible = exitTime < crossTime + doorTime + .85;
    if (!actor.group.visible) return;
    const standing = exitTime >= 0;
    const crossProgress = THREE.MathUtils.clamp(exitTime / crossTime, 0, 1);
    const exitProgress = THREE.MathUtils.clamp((exitTime - crossTime) / (doorTime + .85), 0, 1);
    const x = THREE.MathUtils.lerp(seat.x, lane, crossProgress);
    const z = THREE.MathUtils.lerp(seat.z, -6.3, exitProgress);
    const floor = THREE.MathUtils.lerp(seat.y, .16, crossProgress);
    actor.group.position.set(x, floor, z);
    actor.group.rotation.y = !standing ? 0 : crossProgress < 1 ? -Math.sign(seat.x) * Math.PI / 2 : Math.PI;
    actor.walk.setEffectiveWeight(standing ? 1 : 0);
    actor.seated.setEffectiveWeight(0);
    actor.stand.setEffectiveWeight(standing ? 0 : 1);
    actor.stand.time = Math.min(time, standTime);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    actor.motion.fit(standing ? 0 : 1 - time / standTime, .44, floor + .53, .2, .16, floor);
  }

  private animateVisitor(actor: ArenaVisitor, seat: THREE.Vector3, elapsed: number, index: number, delta: number, player: boolean): void {
    const boarding = (elapsed - (index % 11) * .40) / 6.2;
    actor.group.visible = boarding >= 0;
    if (!actor.group.visible) return;
    const seated = boarding >= 1;
    const path = Math.min(1, boarding);
    actor.group.position.set(path > .68 ? seat.x * (path - .68) / .32 : 0,
      seated ? seat.y : .16, path > .68 ? seat.z : THREE.MathUtils.lerp(-5.2, seat.z, path / .68));
    actor.group.rotation.y = path >= 1 || path <= .68 ? 0 : Math.sign(seat.x) * Math.PI / 2;
    actor.stand.setEffectiveWeight(0);
    actor.walk.setEffectiveWeight(seated ? 0 : 1);
    actor.seated.setEffectiveWeight(seated ? 1 : 0);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    if (seated) actor.motion.fit(1, .44, player ? 1.21 : seat.y + .52, player ? .64 : .20, player ? .24 : .14, seat.y);
    else actor.motion.fit(0, .4, .72, .28, .29, .16);
  }
}

