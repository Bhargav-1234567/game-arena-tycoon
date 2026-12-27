import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CITY_RUSH_CONFIG, LANE_X, type CityRushEngine } from './CityRushEngine.ts';

const skin = 0xffb175;
const hoodie = 0xff354d;
const trim = 0xff8058;
const shorts = 0x25365a;
const sneaker = 0xfffbef;
const hair = 0x432238;
const thigh = .36;
const shin = .38;
const ankle = .095;
const smooth = THREE.MathUtils.smoothstep;

function painted(geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
  geometry.translate(x, y, z);
  const tint = new THREE.Color(color);
  const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
  geometry.setAttribute('color', colors);
  return geometry;
}

function oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return painted(new THREE.SphereGeometry(1, 8, 5).scale(w, h, d), color, x, y, z);
}

function box(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  return painted(new THREE.BoxGeometry(w, h, d), color, x, y, z);
}

function sleeve(color: number, top: number, bottom: number, length: number, y: number) {
  return painted(new THREE.CylinderGeometry(top, bottom, length, 8), color, 0, y, 0);
}

/** Joint-local geometry faces -Z. Each rigid segment is one vertex-colored draw. */
export class CityRunner extends THREE.Group {
  private readonly fabric = new THREE.MeshLambertMaterial({
    vertexColors: true, emissive: 0x251922,
  });
  private readonly hips = this.part(this, 0, 0, 0, box(shorts, 0, 0, 0, .39, .17, .27));
  private readonly torso = this.part(this.hips, 0, 0, 0,
    sleeve(hoodie, .29, .21, .51, .31).scale(1, 1, .68),
    oval(hoodie, 0, .48, .13, .27, .16, .17),
    box(trim, 0, .09, 0, .42, .045, .29),
    box(0x132c61, 0, .31, .214, .35, .4, .18),
    box(0x3074dd, 0, .32, .31, .31, .34, .035),
    box(0x80ddff, 0, .23, .332, .27, .035, .015),
    box(sneaker, 0, .38, .334, .17, .085, .016),
    box(0x17356e, -.044, .38, .345, .05, .016, .012),
    box(0x17356e, -.044, .38, .345, .016, .05, .012),
    box(0x17356e, .043, .38, .345, .025, .025, .012));
  private readonly head = this.part(this.torso, 0, .58, 0,
    oval(skin, 0, .21, -.025, .224, .24, .21),
    oval(hair, 0, .3, .035, .253, .235, .24),
    oval(0x693328, -.065, .465, .005, .22, .115, .2),
    box(skin, -.218, .18, -.025, .05, .085, .07),
    box(skin, .218, .18, -.025, .05, .085, .07),
    box(hair, -.087, .21, -.216, .035, .065, .02),
    box(hair, .087, .21, -.216, .035, .065, .02));
  private readonly limbs = [-1, 1].map(side => {
    const arm = this.part(this.torso, side * .282, .48, 0,
      sleeve(hoodie, .092, .072, .28, -.13), sleeve(trim, .078, .079, .04, -.255));
    const elbow = this.part(arm, 0, -.27, 0,
      sleeve(skin, .061, .047, .24, -.115), oval(skin, 0, -.255, 0, .064, .076, .064));
    const leg = this.part(this.hips, side * .107, 0, 0,
      sleeve(shorts, .105, .088, .29, -.125), sleeve(skin, .08, .067, .1, -.31));
    const knee = this.part(leg, 0, -thigh, 0,
      sleeve(skin, .068, .048, .29, -.14), sleeve(sneaker, .058, .052, .105, -.325));
    const foot = this.part(knee, 0, -shin, 0,
      box(0x42b9fb, 0, -.022, -.055, .155, .105, .295),
      box(sneaker, 0, -.079, -.055, .165, .032, .31),
      box(0xff5548, 0, -.02, .094, .14, .046, .018));
    return { side, arm, elbow, leg, knee, foot };
  });
  private phase = 0;
  private landing = 0;
  private airborne = false;

  private part(parent: THREE.Object3D, x: number, y: number, z: number, ...pieces: THREE.BufferGeometry[]) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), this.fabric);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  public update(engine: CityRushEngine, dt: number, reducedMotion: boolean): void {
    const jumping = engine.isJumping;
    if (this.airborne && !jumping) this.landing = .16;
    this.airborne = jumping;
    this.landing = Math.max(0, this.landing - dt);
    if (!jumping && !engine.isSliding) {
      this.phase += dt * (9 + engine.speed * .32);
    }
    const cycle = reducedMotion ? 0 : this.phase;
    const slide = engine.isSliding ? Math.min(
      smooth(CITY_RUSH_CONFIG.slideDuration - engine.slideTimer, 0, .09),
      smooth(engine.slideTimer, 0, .12)
    ) : 0;
    const jump = jumping ? smooth(engine.playerY, 0, .65) : 0;
    const ascent = smooth(engine.velocityY, -8, 8);
    const compression = this.landing / .16 * (1 - slide);
    const stride = Math.sin(cycle);
    const lean = reducedMotion ? 0 : (engine.playerX - LANE_X[engine.lane]) * .08;
    this.torso.rotation.set(THREE.MathUtils.lerp(-.16 - compression * .2 - jump * .1, 1.19, slide),
      stride * .1 * (1 - jump) * (1 - slide), lean * (1 - slide));
    this.head.rotation.x = .13 - slide * .65;
    let groundHeight = 0;
    for (const { side, arm, elbow, leg, knee, foot } of this.limbs) {
      const swing = side * stride;
      const recovery = Math.max(0, side * Math.cos(cycle));
      const forward = side === 1;
      const runHip = .23 + swing * .78 + recovery * .25 + compression * .3;
      const runKnee = -.38 - recovery * 1.12 - Math.max(0, -swing) * .42 - compression * .6;
      const jumpHip = forward ? .74 + ascent * .42 : -.36 + ascent * .25;
      const jumpKnee = forward ? -.9 - ascent * .38 : -1.04 - ascent * .52;
      leg.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(runHip, jumpHip, jump), forward ? 1.48 : 1.96, slide);
      knee.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(runKnee, jumpKnee, jump), forward ? -.11 : -1.12, slide);
      const lower = leg.rotation.x + knee.rotation.x;
      foot.rotation.x = -lower + slide * (forward ? .32 : 0);
      groundHeight = Math.max(groundHeight, thigh * Math.cos(leg.rotation.x) + shin * Math.cos(lower) + ankle);
      arm.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-.45 - swing * .85, forward ? -.75 : .48, jump), -.26, slide);
      arm.rotation.z = side * (.13 + jump * .52 + slide * .18);
      elbow.rotation.x = THREE.MathUtils.lerp(1.35 - swing * .22, .46, slide);
    }
    // Keep the supporting shoe on the road. Vertical travel belongs to the engine.
    const height = THREE.MathUtils.lerp(groundHeight, thigh + shin + ankle, jump);
    this.hips.position.y = Math.max(.26, height) + .02 * slide;
  }
}
