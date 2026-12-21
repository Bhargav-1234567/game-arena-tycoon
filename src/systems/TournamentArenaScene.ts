import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { batchFixtures } from '../services/StaticBatch.ts';
import { attachCharacterStyle } from '../characters/CharacterStyle.ts';
import { batchCharacter, shareCharacterSkeleton } from '../characters/CharacterBatch.ts';
import { selectCharacterLod } from '../characters/CharacterLod.ts';
import { CARPETS, patternedFloor, WALKWAY_COLOR, WALKWAY_WIDTH } from './LoungeWalkways.ts';
import { INDOOR_TOURNAMENT_RESERVATION, NAVIGATION } from '../data/world-layout.ts';
import { drawFittedText } from '../services/LoungeArtwork.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OriginalCharacterMotion } from '../characters/OriginalCharacterMotion.ts';
import { CUSTOMER_CHARACTERS } from '../data/characters.ts';
import { arenaCommentary, ARENA_TRAVEL_SECONDS, ARENA_CELEBRATION_SECONDS, ARENA_EXIT_SECONDS, arenaTeams, ARENA_CHECK_IN_SECONDS, ARENA_ROUND_SECONDS, arenaCapacity, arenaScore, arenaPhase, arenaRound } from '../data/TournamentArena.ts';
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
  private fixtures = new THREE.Group();
  private crowd = new THREE.Group();
  private layoutKey = '';
  private scoreKey = '';
  private studioX = 0;
  private studioFront = 0;
  private studioFloor = 0;
  private actors = new Map<number, ArenaVisitor>();
  private loading = new Set<number>();
  private failed = new Set<number>();
  private scoreCanvas = document.createElement('canvas');
  private scoreTexture = new THREE.CanvasTexture(this.scoreCanvas);
  public doorBusy = false;
  private approach = new THREE.CurvePath<THREE.Vector3>();

  get hasRoute(): boolean { return this.approach.curves.length > 0; }

  setEntranceRoute(route: THREE.Vector3[]): void {
    const { doorX, sidewalkZ, doorZ, insideZ } = NAVIGATION;
    const points = [new THREE.Vector3(doorX, 0, sidewalkZ), new THREE.Vector3(doorX, 0, doorZ),
      new THREE.Vector3(doorX, 0, insideZ), ...route];
    this.approach = new THREE.CurvePath();
    if (!route.length) return;
    for (let i = 1; i < points.length; i++) {
      if (!points[i].equals(points[i - 1])) this.approach.add(new THREE.LineCurve3(points[i - 1], points[i]));
    }
  }

  readonly isDoorwayBusy = (x: number = NAVIGATION.doorX, z: number = NAVIGATION.doorZ): boolean => {
    if (!this.doorBusy) return false;
    for (const { group } of this.actors.values()) {
      if (group.visible && Math.abs(this.group.position.x - group.position.x - x) < 1.5 &&
        Math.abs(this.group.position.z - group.position.z - z) < 1.5) return true;
    }
    return false;
  };

  private walkApproach(actor: ArenaVisitor, seat: THREE.Vector3, progress: number, exiting: boolean, delta: number): void {
    if (!this.hasRoute) { actor.group.visible = false; return; }
    const t = THREE.MathUtils.clamp(progress, 0, 1);
    const point = this.approach.getPoint(t);
    const tangent = this.approach.getTangent(t);
    const lane = Math.sign(seat.x) * .39;
    actor.group.position.set(this.group.position.x - point.x - tangent.z * lane, 0,
      this.group.position.z - point.z + tangent.x * lane);
    actor.group.rotation.y = Math.atan2(-tangent.x, -tangent.z) + (exiting ? Math.PI : 0);
    actor.walk.setEffectiveWeight(1);
    actor.seated.setEffectiveWeight(0);
    actor.stand.setEffectiveWeight(0);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    actor.motion.fit(0, .4, .72, .28, .29, 0);
  }
  private celebration = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }),
    420
  );
  private ribbon = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.group.position.set(7, 0, -30);
    this.group.rotation.y = Math.PI;
    this.group.visible = false;
    this.celebration.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.celebration.visible = false;
    this.celebration.frustumCulled = false;
    this.group.add(this.fixtures, this.crowd, this.celebration);
    scene.add(this.group);
    this.scoreCanvas.width = 1024;
    this.scoreCanvas.height = 320;
    this.scoreTexture.colorSpace = THREE.SRGBColorSpace;
  }

  hitTest(raycaster: THREE.Raycaster): boolean {
    return this.group.visible && raycaster.intersectObject(this.fixtures, true).length > 0;
  }

  sync(arena?: ArenaState, maxX: number = INDOOR_TOURNAMENT_RESERVATION.maxX): void {
    this.group.visible = !!arena;
    if (!arena) return;
    const match = arena.active ?? arena.last;
    const teams = arenaTeams(match);
    const key = [maxX, arena.level, ...arena.equipment, ...teams.map(team => team.color)].join(':');
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.rebuild(arena, maxX);
    }
    const score = match ? arenaScore(match) : [0, 0];
    const status = !match ? 'TOURNAMENT ARENA' : arena.active
      ? arenaPhase(arena) === 'check-in' ? 'CHECK-IN OPEN' : 'ROUND ' + arenaRound(match) + ' · BEST OF THREE'
      : teams[score[0] > score[1] ? 0 : 1].name.toUpperCase() + ' WINS · $' + match.prize;
    const scoreKey = [arena.equipment[3], status, ...score, ...teams.flatMap(team => [team.name, team.color])].join(':');
    if (scoreKey === this.scoreKey) return;
    this.scoreKey = scoreKey;
    const ctx = this.scoreCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#15142e';
    ctx.fillRect(0, 0, 1024, 320);
    const stretch = (5.4 + arena.equipment[3] * .65) / 1.8 / (1024 / 320);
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

  private rebuild(arena: ArenaState, maxX: number): void {
    const oldMaterials = new Set<THREE.Material>();
    this.fixtures.traverse(child => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      oldMaterials.add(child.material);
    });
    oldMaterials.forEach(material => material.dispose());
    this.fixtures.clear();
    const paint = (color: THREE.ColorRepresentation, roughness = .72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const steel = paint(0x8f91ad, .38, .38), dark = paint(0x211e37);
    const wood = paint(0xd69661), tread = paint(0x393457);
    const teams = arenaTeams(arena.active ?? arena.last).map(team => paint(team.color));
    const chair = paint(0xe5d5be);
    const brass = new THREE.MeshStandardMaterial({ color: 0xffc36b, emissive: 0x9b5622, emissiveIntensity: .45 });
    const lanes = teams.map(team => new THREE.MeshBasicMaterial({ color: team.color }));
    const glass = new THREE.MeshStandardMaterial({ color: 0x63aab8, transparent: true, opacity: .28, depthWrite: false });
    const glow = new THREE.MeshStandardMaterial({ color: 0x9adbe9, emissive: 0x63c9e8, emissiveIntensity: .35 + .16 * arena.equipment[5] });
    const box = (material: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(w < .8 && h < .8 && d < .8
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * .28)
        : new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.fixtures.add(mesh);
      return mesh;
    };
    // The lounge already owns the perimeter and animated entrance. Local +Z faces the stage.
    const room = { ...INDOOR_TOURNAMENT_RESERVATION, maxX };
    const width = room.maxX - room.minX, depth = room.maxZ - room.minZ;
    const midX = this.group.position.x - (room.minX + room.maxX) / 2;
    const midZ = this.group.position.z - (room.minZ + room.maxZ) / 2;
    const carpet = patternedFloor([
      { minX: midX - width / 2 + .09, maxX: midX + width / 2 - .09,
        minZ: midZ - depth / 2 + .09, maxZ: midZ + depth / 2 - .09, height: .023, color: CARPETS.tournament },
      { minX: midX - width / 2 + .21, maxX: midX + width / 2 - .21,
        minZ: -4.85, maxZ: 4.85, height: .161, color: CARPETS.tournament },
    ]);
    carpet.name = 'Tournament carpet';
    this.fixtures.add(carpet);
    box(tread, width - .18, .16, 9.94, midX, .08, 0);
    const runner = paint(WALKWAY_COLOR);
    box(runner, WALKWAY_WIDTH, .015, 6.03, 0, .17, -1.91);
    box(runner, WALKWAY_WIDTH, .012, 1.94, 0, .03, -5.93);
    box(tread, 12.6, .28, 3.38, 0, .3, 2.91);
    box(tread, 1.45, .14, .42, 0, .23, 1.03);
    box(brass, 1.45, .04, .045, 0, .28, .82);
    for (const side of [-1, 1]) {
      const lane = lanes[side > 0 ? 0 : 1];
      box(brass, .045, .014, 5.97, side * (WALKWAY_WIDTH / 2 - .035), .182, -1.91);
      box(brass, .045, .012, 1.94, side * (WALKWAY_WIDTH / 2 - .035), .041, -5.93);
      box(lane, 5.35, .075, .04, side * 3.55, .352, 1.21);
      box(lane, .08, .015, 3.25, side * 6.16, .449, 2.91);
      box(dark, .21, 1.36, .24, side * 2.31, .94, 4.69);
      box(brass, .055, 1.01, .04, side * 2.31, .98, 4.55);
    }
    const screenWidth = 5.4 + arena.equipment[3] * .65;
    box(brass, screenWidth + .32, 2.04, .12, 0, 2.48, 4.735);
    box(dark, screenWidth + .22, 1.94, .18, 0, 2.48, 4.69);
    const score = new THREE.Mesh(new THREE.PlaneGeometry(screenWidth, 1.8), new THREE.MeshBasicMaterial({ map: this.scoreTexture }));
    score.rotation.y = Math.PI;
    score.position.set(0, 2.48, 4.583);
    this.fixtures.add(score);
    if (arena.level >= 2) {
      for (const x of [-4.65, 4.65]) {
        box(steel, .12, 2.65, .13, x, 1.72, 4.45);
        box(teams[x > 0 ? 0 : 1], .64, 1.52, .08, x, 2.65, 4.48);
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
      const team = teams[x > 0 ? 0 : 1];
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
      box(teams[seat.x > 0 ? 0 : 1], .55, .37, .09, seat.x, seat.y + .58, seat.z - .25);
    }
    const booth = arena.equipment[6];
    // The side studio shares the live score feed and the existing equipment upgrades.
    const studio = width >= 18;
    const center = studio ? -width / 2 : -5.3;
    const front = studio ? -.55 : -2.4;
    const floor = studio ? .48 : .16;
    this.studioX = center;
    this.studioFront = front;
    this.studioFloor = floor;
    const span = studio ? 2.5 + .25 * booth : 1.55 + .11 * booth;
    if (studio) {
      const half = Math.min(3, (width - 14) / 2 - .25);
      const screen = Math.min(half * 2 - .6, 3.2 + .45 * arena.equipment[3]);
      box(dark, half * 2, .32, 5.6, center, .32, 1.35);
      box(steel, span, .16, .54, center, .24, -1.72);
      box(dark, screen + .2, 2.22, .2, center, 2.25, 3.7);
      const feed = new THREE.Mesh(new THREE.PlaneGeometry(screen, 2.04),
        new THREE.MeshBasicMaterial({ map: this.scoreTexture }));
      feed.rotation.y = Math.PI;
      feed.position.set(center, 2.25, 3.59);
      this.fixtures.add(feed);
      box(steel, half * 2, .13, .23, center, 3.66, 3.42);
      const lights = 2 + arena.equipment[5];
      for (let i = 0; i < lights; i++) {
        const x = center + screen * ((i + .5) / lights - .5);
        box(dark, .32, .26, .35, x, 3.47, 3.34);
        box(glow, .24, .15, .04, x, 3.43, 3.15);
      }
      for (const side of [-1, 1]) {
        const lane = lanes[side < 0 ? 1 : 0];
        const x = center + side * (half - .12);
        box(steel, .2, 3.16, .21, x, 2.06, 3.42);
        box(lane, .09, 2.95, .05, x, 2.06, 3.29);
        box(lane, half, .07, .05, center + side * half / 2, .42, -1.47);
        box(lane, .07, .02, 4.8, x, .492, 1);
        if (booth >= 2) {
          box(dark, .68, .13, .58, center + side * .64, 1.08, 1.44);
          box(teams[side < 0 ? 1 : 0], .68, .72, .13, center + side * .64, 1.38, 1.73);
          box(steel, .12, .56, .12, center + side * .64, .76, 1.44);
        }
      }
    }
    box(wood, span, .1, .77, center, floor + .96, front);
    box(dark, span * .94, .91, .61, center, floor + .455, front);
    for (const side of [-1, 1]) {
      box(lanes[side < 0 ? 1 : 0], span * .45, .085, .04,
        center + side * span * .23, floor + .76, front - .32);
    }
    for (const side of [-1, 1]) {
      const micX = center + side * .62;
      box(steel, .055, .39, .055, micX, floor + 1.19, front + .28);
      box(dark, .13, .13, .25, micX, floor + 1.4, front + .34);
      box(glow, .14, .14, .04, micX, floor + 1.4, front + .31);
    }
    for (let i = 0; i < Math.min(3, booth); i++) {
      const x = center + (i - (Math.min(3, booth) - 1) / 2) * span * .27;
      box(steel, span * .24, .35, .08, x, floor + 1.2, front);
      box(glow, .12, .055, .02, x, floor + 1.2, front - .05);
    }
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
    batchFixtures(this.fixtures);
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
      const path = CUSTOMER_CHARACTERS[Math.abs(index) % CUSTOMER_CHARACTERS.length].gamePath;
      if (!templates.has(path)) templates.set(path, visitorTemplate(path));
      const template = await templates.get(path)!;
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
      const stand = mixer.clipAction(clips.find(clip => clip.name === 'StandUp')!);
      for (const action of [walk, seated, stand]) action.play();
      stand.timeScale = 0;
      this.actors.set(index, { group, mixer, motion: new OriginalCharacterMotion(model, group), walk, seated, stand });
      seated.time = player ? (index % 7) * .13 : Math.max(0, seated.getClip().duration - .001);
      seated.timeScale = player || presenter ? 1 : 0;
      if (presenter) group.name = index === -1 ? 'Anchor' : 'Analyst';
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
    const afterMatch = postMatch ? ARENA_CELEBRATION_SECONDS + ARENA_EXIT_SECONDS - postMatch : 0;
    const phase = arena && arenaPhase(arena);
    this.doorBusy = phase === 'check-in' || phase === 'exit';
    this.celebration.visible = phase === 'celebration';
    if (this.celebration.visible && match) this.animateConfetti(match, afterMatch);
    if (!arena || !match) {
      if (arena && arena.level > 0 && !this.loading.size) {
        for (let key = -2; key < 8 + arenaCapacity(arena); key++) {
          if (key >= this.players(arena) && key < 8) continue;
          if (this.actors.has(key) || this.failed.has(key)) continue;
          void this.loadVisitor(key, key >= 0 && key < 8);
          break;
        }
      }
      if (!this.crowd.visible) return;
      this.failed.clear();
      this.crowd.visible = false;
      for (const actor of this.actors.values()) actor.group.visible = false;
      return;
    }
    this.crowd.visible = true;
    const players = this.players(arena);
    const elapsed = ARENA_CHECK_IN_SECONDS + match.rounds.length * ARENA_ROUND_SECONDS - match.remaining;

    const speaker = arenaCommentary(arena)?.host;
    for (let host = 0; host < 2; host++) {
      const key = -1 - host;
      const actor = this.actors.get(key);
      if (!actor) {
        if (!this.loading.has(key) && !this.failed.has(key)) void this.loadVisitor(key, false);
        continue;
      }
      const leaving = afterMatch >= ARENA_CELEBRATION_SECONDS;
      const clock = leaving ? 26 - (afterMatch - ARENA_CELEBRATION_SECONDS) + (1 - host) * .7 : elapsed - .45 - host * .7;
      this.animatePresenter(actor, host, clock, speaker === host, elapsed + afterMatch, leaving, delta);
    }
    for (let index = 0; index < players + match.attendance; index++) {
      const player = index < players;
      const key = player ? index : index - players + 8;

      const actor = this.actors.get(key);
      if (!actor) {
        if (!this.loading.has(key) && !this.failed.has(key)) void this.loadVisitor(key, player);
        continue;
      }
      const seat = player ? new THREE.Vector3(this.playerX(index, arena), .44, 2.88) : this.spectatorSeat(index - players);
      // Pair opposite sides of the aisle, with the far seats filling first.
      const half = players / 2;
      const order = player ? (index < half ? index : players - 1 - index) :
        half + Math.floor((index - players) / 8) * 4 + 3 - (index - players) % 4;
      if (postMatch && afterMatch >= ARENA_CELEBRATION_SECONDS) {
        actor.fixedPose = false;
        this.animateExit(actor, seat, order, afterMatch - ARENA_CELEBRATION_SECONDS, delta, player);
      } else this.animateVisitor(actor, seat, elapsed, order, delta, player);
    }
    for (const [key, actor] of this.actors) {
      if (key < 8 ? key >= players : key >= 8 + match.attendance) actor.group.visible = false;
    }
  }

  private animatePresenter(actor: ArenaVisitor, host: number, clock: number, speaking: boolean, time: number, exiting: boolean, delta: number): void {
    actor.group.visible = clock >= 0;
    if (!actor.group.visible) return;
    if (clock < ARENA_TRAVEL_SECONDS) {
      this.walkApproach(actor, new THREE.Vector3(-1, 0, 0), clock / ARENA_TRAVEL_SECONDS, exiting, delta);
      return;
    }
    // Cross behind the last spectator row, then walk around the left end of the desk.
    const x = this.studioX + (host ? .62 : -.62);
    const z = this.studioFront + .89;
    const around = this.studioX + (this.studioFloor > .2 ? 2.4 : 1.5);
    const t = clock - ARENA_TRAVEL_SECONDS;
    const atDesk = t >= 9;
    const along = (a: number, b: number, start: number, duration: number) =>
      THREE.MathUtils.lerp(a, b, THREE.MathUtils.clamp((t - start) / duration, 0, 1));
    const px = t < 7 ? along(-.39, around, 2, 3) : along(around, x, 7, 2);
    const pz = t < 5 ? along(-7.85, -4.3, 0, 2) : along(-4.3, z, 5, 2);
    const floor = t < 2 ? this.aisleHeight(pz) : along(.16, this.studioFloor, 6.6, .4);
    actor.group.position.set(px, floor, pz);
    const facing = t < 2 || (t >= 5 && t < 7) ? 0 : -Math.PI / 2;
    actor.group.rotation.y = atDesk ? Math.PI + (host ? .26 : -.26) + (speaking ? .12 * Math.sin(time * 4) : 0)
      : facing + (exiting ? Math.PI : 0);
    actor.walk.setEffectiveWeight(atDesk ? 0 : 1);
    actor.seated.setEffectiveWeight(atDesk ? 1 : 0);
    actor.stand.setEffectiveWeight(0);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    actor.motion.fit(0, .4, .72, .28, .29, floor);
  }

  private animateConfetti(match: ArenaMatch, time: number): void {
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
        y, 3.65 - (i % 23 / 22) * 6.7 + Math.cos(drift) * .42);
      ribbon.rotation.set(drift, phase + age * 5, phase - age * (2 + i % 5));
      if (age < 0 || y < .48) ribbon.scale.setScalar(0);
      else ribbon.scale.set(.105 + i % 3 * .025, .21 + i % 5 * .05, 1);
      ribbon.updateMatrix();
      pieces.setMatrixAt(i, ribbon.matrix);
      pieces.setColorAt(i, palette[i % palette.length]);
    }
    pieces.instanceMatrix.needsUpdate = true;
    if (pieces.instanceColor) pieces.instanceColor.needsUpdate = true;
    pieces.material.opacity = 1 - THREE.MathUtils.smoothstep(time, 3.45, ARENA_CELEBRATION_SECONDS);
  }

  private animateExit(actor: ArenaVisitor, seat: THREE.Vector3, index: number, elapsed: number, delta: number, player: boolean): void {
    const time = elapsed - index * .22;
    if (time <= 0) {
      this.animateVisitor(actor, seat, ARENA_CHECK_IN_SECONDS, index, delta, player);
      return;
    }
    const standTime = actor.stand.getClip().duration;
    const lane = Math.sign(seat.x) * .43;
    const crossTime = Math.abs(seat.x - lane) / 1.35;
    const aisleZ = seat.z + (player ? -.47 : .38);
    const doorTime = (aisleZ + 7.85) / 1.75;
    const exitTime = time - standTime;
    const outside = exitTime - crossTime - doorTime;
    actor.group.visible = outside < ARENA_TRAVEL_SECONDS;
    if (outside >= 0) {
      if (actor.group.visible) this.walkApproach(actor, seat, 1 - outside / ARENA_TRAVEL_SECONDS, true, delta);
      return;
    }
    const standing = exitTime >= 0;
    const crossProgress = THREE.MathUtils.clamp(exitTime / crossTime, 0, 1);
    const exitProgress = THREE.MathUtils.clamp((exitTime - crossTime) / doorTime, 0, 1);
    const x = THREE.MathUtils.lerp(seat.x, lane, crossProgress);
    const z = standing ? THREE.MathUtils.lerp(aisleZ, -7.85, exitProgress)
      : THREE.MathUtils.lerp(seat.z, aisleZ, time / standTime);
    const floor = crossProgress < 1 ? seat.y : this.aisleHeight(z);
    actor.group.position.set(x, floor, z);
    actor.group.rotation.y = !standing ? 0 : crossProgress < 1 ? -Math.sign(seat.x) * Math.PI / 2 : Math.PI;
    actor.walk.setEffectiveWeight(standing ? 1 : 0);
    actor.seated.setEffectiveWeight(0);
    actor.stand.setEffectiveWeight(standing ? 0 : 1);
    actor.stand.time = Math.min(time, standTime - .001);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    actor.motion.fit(standing ? 0 : 1 - time / standTime, .44, floor + .53, .2, .16, floor);
  }

  private aisleHeight(z: number): number {
    return .024 + .136 * THREE.MathUtils.smoothstep(z, -5.25, -4.85) +
      .28 * THREE.MathUtils.smoothstep(z, .82, 1.28);
  }

  private animateVisitor(actor: ArenaVisitor, seat: THREE.Vector3, elapsed: number, index: number, delta: number, player: boolean): void {
    // Two files through the real glass doorway at local z=-7. Stagger each pair once.
    const travel = elapsed - index * .30;
    actor.group.visible = travel >= 0;
    if (!actor.group.visible) return;
    if (travel < ARENA_TRAVEL_SECONDS) {
      actor.fixedPose = false;
      this.walkApproach(actor, seat, travel / ARENA_TRAVEL_SECONDS, false, delta);
      return;
    }
    const time = travel - ARENA_TRAVEL_SECONDS;
    const lane = Math.sign(seat.x) * .39;
    const aisleZ = seat.z + (player ? -.47 : .38);
    const aisleTime = (aisleZ + 7.85) / 1.92;
    const crossTime = Math.abs(seat.x - lane) / 1.85;
    const crossing = THREE.MathUtils.clamp((time - aisleTime) / crossTime, 0, 1);
    const seated = crossing >= 1;
    if (seated && !player && actor.fixedPose && actor.group.position.equals(seat)) return;
    actor.fixedPose = seated && !player;
    const z = THREE.MathUtils.lerp(Math.min(aisleZ, -7.85 + time * 1.92), seat.z,
      THREE.MathUtils.smoothstep(crossing, .85, 1));
    const floor = time >= aisleTime ? seat.y : this.aisleHeight(z);
    actor.group.position.set(THREE.MathUtils.lerp(lane, seat.x, crossing), floor, z);
    actor.group.rotation.y = seated || time <= aisleTime ? 0 : Math.sign(seat.x) * Math.PI / 2;
    actor.stand.setEffectiveWeight(0);
    actor.walk.setEffectiveWeight(seated ? 0 : 1);
    actor.seated.setEffectiveWeight(seated ? 1 : 0);
    actor.motion.restoreAnimationPose();
    actor.mixer.update(delta);
    if (seated) actor.motion.fit(1, .44, player ? 1.21 : seat.y + .52, player ? .64 : .20, player ? .24 : .14, seat.y);
    else actor.motion.fit(0, .4, .72, .28, .29, floor);
  }
}

