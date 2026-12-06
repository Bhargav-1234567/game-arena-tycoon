import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { LANE_X } from './CityRushEngine.ts';
import type { CityRushEngine, ObstacleKind, PowerUpKind } from './CityRushEngine.ts';

const CHUNK_COUNT = 6;
const CHUNK_LENGTH = 24;

const MODEL_PATHS = {
  runner: '/assets/models/game creation/human/men -gltf and devided in 4 parts so we can make combinations/Hoodie Character.glb',
  barricade: '/assets/models/game creation/Building Kit/Barricade.glb',
  tree: '/assets/models/environment/city/Tree.glb',
  trafficLight: '/assets/models/environment/city/Traffic Light.glb',
  cone: '/assets/models/environment/city/Cone.glb',
  policeCar: '/assets/models/environment/city/Police Car.glb',
  suv: '/assets/models/environment/city/SUV.glb',
} as const;

const gltfCache = new Map<string, Promise<GLTF>>();
const sharedLoader = new GLTFLoader();

function loadCachedGltf(path: string): Promise<GLTF> {
  let cached = gltfCache.get(path);
  if (!cached) {
    cached = sharedLoader.loadAsync(encodeURI(path)).catch((error: unknown) => {
      gltfCache.delete(path);
      throw error;
    });
    gltfCache.set(path, cached);
  }
  return cached;
}

function fitToBox(root: THREE.Object3D, targetHeight: number, maxWidth?: number): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(root);
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) obj.frustumCulled = false;
  });
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  let scale = !box.isEmpty() && size.y > 0.01 && size.y < 500 ? targetHeight / size.y : 1;
  if (maxWidth && size.x * scale > maxWidth) scale = maxWidth / size.x;
  root.scale.multiplyScalar(scale);
  root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  return wrapper;
}

/** Lightweight low-poly Three.js renderer using real GLB assets and pooled road/obstacle entities. */
export class CityRushRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  private chunks: THREE.Group[] = [];
  private playerGroup: THREE.Group;
  private fallbackRunner: THREE.Group;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private shieldBubble: THREE.Mesh;
  private mixer: THREE.AnimationMixer | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private rollAction: THREE.AnimationAction | null = null;
  private jumpAction: THREE.AnimationAction | null = null;
  private currentAnim: 'run' | 'roll' | 'jump' = 'run';

  private obstacleMeshes: Map<number, THREE.Group> = new Map();
  private coinMeshes: Map<number, THREE.Mesh> = new Map();
  private powerUpMeshes: Map<number, THREE.Mesh> = new Map();
  private templates: Partial<Record<keyof typeof MODEL_PATHS, THREE.Object3D>> = {};
  private runTime = 0;
  private obstacleStyles = new Map<string, THREE.Group>();
  private obstacleResources: THREE.Group[] = [];
  public needsRender = true;
  private readonly roadMatrix = new THREE.Matrix4();

  constructor(private canvas: HTMLCanvasElement, private engine: CityRushEngine) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x393b61);
    this.scene.fog = new THREE.Fog(0x393b61, 37, 116);

    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.2, 130);
    this.camera.position.set(0, 3.9, 6.25);
    this.camera.lookAt(0, 1.22, -10);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.25);
    const dir = new THREE.DirectionalLight(0xffd0a6, 1.65);
    dir.position.set(8, 16, 10);
    this.scene.add(hemi, dir);

    this.buildChunks();

    // Instant fallback runner while Man.glb loads
    this.playerGroup = new THREE.Group();
    this.fallbackRunner = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
    const limbMat = new THREE.MeshLambertMaterial({ color: 0xe0f2fe });
    const headMat = new THREE.MeshLambertMaterial({ color: 0xfde68a });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.38), bodyMat);
    torso.position.y = 1.15;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), headMat);
    head.position.y = 1.85;
    const legGeo = new THREE.BoxGeometry(0.22, 0.65, 0.24);
    this.leftLeg = new THREE.Mesh(legGeo, limbMat);
    this.leftLeg.position.set(-0.18, 0.35, 0);
    this.rightLeg = new THREE.Mesh(legGeo, limbMat);
    this.rightLeg.position.set(0.18, 0.35, 0);
    const armGeo = new THREE.BoxGeometry(0.18, 0.6, 0.2);
    this.leftArm = new THREE.Mesh(armGeo, bodyMat);
    this.leftArm.position.set(-0.46, 1.15, 0);
    this.rightArm = new THREE.Mesh(armGeo, bodyMat);
    this.rightArm.position.set(0.46, 1.15, 0);
    this.fallbackRunner.add(torso, head, this.leftLeg, this.rightLeg, this.leftArm, this.rightArm);

    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.55 })
    );
    this.shieldBubble.position.y = 1.05;
    this.shieldBubble.visible = false;

    this.playerGroup.add(this.fallbackRunner, this.shieldBubble);
    this.scene.add(this.playerGroup);

    this.initPools(engine);
    this.loadAssets();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  private loadAssets(): void {
    // Load animated human runner
    void loadCachedGltf(MODEL_PATHS.runner).then((gltf) => {
      if (this.disposed) return;
      const cloned = cloneSkeleton(gltf.scene);
      const fitted = fitToBox(cloned, 1.85);
      fitted.rotation.y = Math.PI; // face forward (-Z)
      fitted.userData.citySharedModel = true;
      this.fallbackRunner.visible = gltf.animations.length === 0;
      if (this.fallbackRunner.visible) return;
      this.playerGroup.add(fitted);
      this.needsRender = true;
      if (gltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(cloned);
        const runClip = gltf.animations.find((a) => /run|sprint/i.test(a.name))
          ?? gltf.animations.find((a) => /walk/i.test(a.name))
          ?? gltf.animations[0];
        this.runAction = this.mixer.clipAction(runClip);
        this.runAction.play();

        const rollClip = gltf.animations.find((a) => /roll|slide|duck|crouch/i.test(a.name));
        if (rollClip) {
          this.rollAction = this.mixer.clipAction(rollClip);
          this.rollAction.setLoop(THREE.LoopOnce, 1);
          this.rollAction.clampWhenFinished = true;
        }
        const jumpClip = gltf.animations.find((a) => /jump|leap/i.test(a.name));
        if (jumpClip) {
          this.jumpAction = this.mixer.clipAction(jumpClip);
          this.jumpAction.setLoop(THREE.LoopOnce, 1);
          this.jumpAction.clampWhenFinished = true;
        }
      }
    }).catch(() => {});

    // Load city/obstacle GLB templates
    const entries: [keyof typeof MODEL_PATHS, number, number?][] = [
      ['barricade', 0.95, 1.75],
      ['policeCar', 1.55, 1.85],
      ['suv', 1.6, 1.85],
      ['cone', 0.78, 0.9],
      ['tree', 5.2],
      ['trafficLight', 4.2],
    ];
    for (const [key, height, maxW] of entries) {
      void loadCachedGltf(MODEL_PATHS[key]).then((gltf) => {
        if (this.disposed) return;
        const template = fitToBox(gltf.scene.clone(), height, maxW);
        template.userData.citySharedModel = true;
        this.templates[key] = template;
        this.needsRender = true;
        if (key === 'tree' || key === 'trafficLight') {
          this.decorateChunksWithAsset(key);
        } else {
          this.obstacleStyles.delete(key === 'barricade' ? 'barrier:0' : key === 'cone' ? 'cone:0' : 'car:0');
          if (key === 'policeCar' || key === 'suv') this.obstacleStyles.delete('car:1');
          // Refresh pooled replicas after a shared asset becomes ready.
          for (const obs of this.engine.obstacles) {
            const group = this.obstacleMeshes.get(obs.id);
            if (group) {
              group.userData.kind = undefined;
              if (obs.active) this.ensureObstacleVisual(group, obs.kind);
            }
          }
        }
      }).catch(() => {});
    }
  }

  private decorateChunksWithAsset(key: 'tree' | 'trafficLight'): void {
    const tpl = this.templates[key];
    if (!tpl) return;
    this.chunks.forEach((chunk, idx) => {
      if (key === 'tree') {
        for (const sx of [-4.6, 4.6]) {
          const tree = tpl.clone();
          tree.position.set(sx, 0.15, (idx % 2 === 0 ? -6 : 6));
          chunk.add(tree);
        }
      } else if (key === 'trafficLight' && idx % 2 === 0) {
        const light = tpl.clone();
        light.position.set(-4.1, 0.15, 0);
        light.rotation.y = Math.PI / 2;
        chunk.add(light);
      }
    });
  }

  private buildChunks(): void {
    const groundGeo = new THREE.PlaneGeometry(46, CHUNK_LENGTH);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const roadGeo = new THREE.BoxGeometry(7.8, 0.2, CHUNK_LENGTH);
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const lineGeo = new THREE.BoxGeometry(0.12, 0.02, 2.6);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe1ecf5 });
    const curbGeo = new THREE.BoxGeometry(1.4, 0.3, CHUNK_LENGTH);
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x7e7480 });
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildingMat = new THREE.MeshLambertMaterial();
    const windowMat = new THREE.MeshBasicMaterial();
    const windowGeo = new THREE.BoxGeometry(1, 1, 1);
    const lampMat = new THREE.MeshLambertMaterial({ color: 0x323442 });
    const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd593 });
    const crossingMat = new THREE.MeshBasicMaterial({ color: 0xaeb5c3 });
    const frame = new THREE.Object3D();
    const paint = new THREE.Color();
    const facade = [0x5e6f88, 0x625a75, 0x6d5363, 0x475c75, 0x83686b];
    const windowColors = [0xf3c685, 0x7197c4, 0x8e83a9];

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = new THREE.Group();
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.position.y = -0.18;
      chunk.add(ground);
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.position.y = -0.1;
      chunk.add(road);

      const laneMarks = new THREE.InstancedMesh(lineGeo, lineMat, 10);
      let dashIndex = 0;
      for (const lx of [-1.1, 1.1]) {
        for (let z = -CHUNK_LENGTH / 2 + 2; z < CHUNK_LENGTH / 2; z += 5) {
          laneMarks.setMatrixAt(dashIndex++, this.roadMatrix.makeTranslation(lx, 0.016, z));
        }
      }
      chunk.add(laneMarks);
      const blocks = new THREE.InstancedMesh(buildingGeo, buildingMat, 8);
      const windows = new THREE.InstancedMesh(windowGeo, windowMat, 120);
      let blockIndex = 0, windowIndex = 0;
      for (const side of [-1, 1]) {
        for (let slot = 0; slot < 4; slot++) {
          const variant = i * 7 + slot * 3 + (side > 0 ? 2 : 0);
          const height = 5.8 + (variant % 7) * 1.35;
          const x = side * (7.6 + (variant % 3) * .28);
          const z = -9 + slot * 6;
          const width = 3.65, depth = 5.12;
          frame.position.set(x, height / 2, z);
          frame.scale.set(width, height, depth);
          frame.updateMatrix();
          blocks.setMatrixAt(blockIndex, frame.matrix);
          blocks.setColorAt(blockIndex++, paint.setHex(facade[variant % facade.length]));
          const innerWall = x - side * (width / 2 + .025);
          for (let floor = 0; floor < Math.min(5, Math.floor((height - .9) / 1.6)); floor++) {
            for (let bay = -1; bay <= 1; bay++) {
              frame.position.set(innerWall, 1.45 + floor * 1.6, z + bay * 1.24);
              frame.scale.set(.06, .68, .65);
              frame.updateMatrix();
              windows.setMatrixAt(windowIndex, frame.matrix);
              windows.setColorAt(windowIndex++, paint.setHex(windowColors[(variant + floor + bay + 3) % windowColors.length]));
            }
          }
        }
      }
      blocks.count = blockIndex;
      windows.count = windowIndex;
      chunk.add(blocks, windows);
      const lampFrames = new THREE.InstancedMesh(buildingGeo, lampMat, 8);
      const lampGlows = new THREE.InstancedMesh(windowGeo, lampGlowMat, 4);
      let lampIndex = 0;
      for (const side of [-1, 1]) for (const z of [-9.5, 3.5]) {
        const x = side * 5.05;
        frame.position.set(x, 1.55, z);
        frame.scale.set(.105, 3.1, .105);
        frame.updateMatrix();
        lampFrames.setMatrixAt(lampIndex * 2, frame.matrix);
        frame.position.set(x - side * .27, 3.08, z);
        frame.scale.set(.65, .15, .25);
        frame.updateMatrix();
        lampFrames.setMatrixAt(lampIndex * 2 + 1, frame.matrix);
        frame.position.set(x - side * .44, 3.0, z);
        frame.scale.set(.31, .045, .16);
        frame.updateMatrix();
        lampGlows.setMatrixAt(lampIndex++, frame.matrix);
      }
      chunk.add(lampFrames, lampGlows);
      if (i % 3 === 2) {
        const crossing = new THREE.InstancedMesh(windowGeo, crossingMat, 7);
        for (let stripe = 0; stripe < crossing.count; stripe++) {
          frame.position.set((stripe - 3) * .97, .023, -9.15);
          frame.scale.set(.52, .017, 1.65);
          frame.updateMatrix();
          crossing.setMatrixAt(stripe, frame.matrix);
        }
        chunk.add(crossing);
      }

      for (const sx of [-4.6, 4.6]) {
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(sx, 0.05, 0);
        chunk.add(curb);
      }
      chunk.position.z = -i * CHUNK_LENGTH;
      this.chunks.push(chunk);
      this.scene.add(chunk);
    }
  }

  private initPools(engine: CityRushEngine): void {
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x78350f });
    for (const coin of engine.coinPool) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.coinMeshes.set(coin.id, mesh);
    }

    const puGeo = new THREE.OctahedronGeometry(0.55, 0);
    const puColors: Record<PowerUpKind, number> = {
      magnet: 0xf43f5e,
      shield: 0x22d3ee,
      boost: 0xf97316,
      multiplier: 0xa855f7,
    };
    for (const pu of engine.powerUps) {
      const mat = new THREE.MeshLambertMaterial({ color: puColors[pu.kind], emissive: 0x111827 });
      const mesh = new THREE.Mesh(puGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.powerUpMeshes.set(pu.id, mesh);
    }

    for (const obs of engine.obstacles) {
      const group = new THREE.Group();
      group.visible = false;
      this.scene.add(group);
      this.obstacleMeshes.set(obs.id, group);
    }
  }

  private ensureObstacleVisual(group: THREE.Group, kind: ObstacleKind): void {
    if (group.userData.kind === kind) return;
    group.clear();
    group.userData.kind = kind;
    const style = `${kind}:${kind === 'car' ? group.id % 2 : 0}`;
    const model = this.obstacleStyles.get(style);
    if (model) {
      group.add(model.clone());
      return;
    }
    const modelGroup = new THREE.Group();
    group.add(modelGroup);
    this.buildObstacleVisual(modelGroup, kind, group.id);
    const replica = modelGroup.clone();
    this.obstacleStyles.set(style, replica);
    this.obstacleResources.push(replica);
  }

  private buildObstacleVisual(group: THREE.Group, kind: ObstacleKind, seed: number): void {
    if (kind === 'barrier') {
      if (this.templates.barricade) {
        group.add(this.templates.barricade.clone());
        return;
      }
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.9, 0.45),
        new THREE.MeshLambertMaterial({ color: 0xf97316 })
      );
      mesh.position.y = 0.45;
      group.add(mesh);
    } else if (kind === 'cone') {
      if (this.templates.cone) {
        group.add(this.templates.cone.clone());
        return;
      }
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.95, 8),
        new THREE.MeshLambertMaterial({ color: 0xfb923c })
      );
      mesh.position.y = 0.47;
      group.add(mesh);
    } else if (kind === 'car') {
      const carTpl = (seed % 2 === 0 ? this.templates.policeCar : this.templates.suv) ?? this.templates.policeCar;
      if (carTpl) {
        const car = carTpl.clone();
        car.rotation.y = Math.PI; // face approaching player
        group.add(car);
        return;
      }
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 1.1, 3.2),
        new THREE.MeshLambertMaterial({ color: 0xef4444 })
      );
      body.position.y = 0.6;
      group.add(body);
    } else {
      // High-visibility overhead sign requiring slide
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.95, 0.45),
        new THREE.MeshLambertMaterial({ color: 0x3b82f6, emissive: 0x1e3a8a })
      );
      bar.position.y = 1.55;
      const stripeMaterial = new THREE.MeshBasicMaterial({ color: 0xffdf91 });
      const stripeGeometry = new THREE.BoxGeometry(.24, .78, .025);
      for (const x of [-.57, 0, .57]) {
        const stripe = new THREE.Mesh(stripeGeometry, stripeMaterial);
        stripe.position.set(x, 1.55, .235);
        stripe.rotation.z = -.34;
        group.add(stripe);
      }
      const postL = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 2.1, 0.2),
        new THREE.MeshLambertMaterial({ color: 0xfbbf24 })
      );
      postL.position.set(-0.9, 1.05, 0);
      const postR = postL.clone();
      postR.position.x = 0.9;
      group.add(bar, postL, postR);
    }
  }

  resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = Math.max(53, THREE.MathUtils.radToDeg(2 * Math.atan(.48 / this.camera.aspect)));
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
  }

  render(engine: CityRushEngine, dt: number): void {
    if (engine.status === 'playing') {
      this.runTime += dt * engine.speed * 0.45;
      if (this.mixer) this.mixer.update(dt * (engine.speed / 12));
      const dz = engine.speed * dt;
      for (const chunk of this.chunks) {
        chunk.position.z += dz;
        if (chunk.position.z > CHUNK_LENGTH) {
          chunk.position.z -= CHUNK_COUNT * CHUNK_LENGTH;
        }
      }
    }

    // Player transform & pose / animation state
    this.playerGroup.position.set(engine.playerX, engine.playerY, 0);
    const targetAnim: 'run' | 'roll' | 'jump' = engine.isSliding && this.rollAction
      ? 'roll'
      : engine.isJumping && this.jumpAction
        ? 'jump'
        : 'run';
    if (this.mixer && targetAnim !== this.currentAnim) {
      const prev = this.currentAnim === 'roll' ? this.rollAction : this.currentAnim === 'jump' ? this.jumpAction : this.runAction;
      const next = targetAnim === 'roll' ? this.rollAction : targetAnim === 'jump' ? this.jumpAction : this.runAction;
      if (next) {
        next.reset();
        next.play();
        if (prev && prev !== next) prev.crossFadeTo(next, 0.1, false);
      }
      this.currentAnim = targetAnim;
    }

    if (engine.isSliding && !this.rollAction) {
      this.playerGroup.scale.set(1.06, 0.54, 1.12);
      this.playerGroup.rotation.x = 0.28;
    } else {
      this.playerGroup.scale.set(1, 1, 1);
      this.playerGroup.rotation.x = 0;
    }
    if (this.fallbackRunner.visible) {
      const swing = engine.isJumping ? 0.5 : Math.sin(this.runTime) * 0.65;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = swing * 0.8;
    }
    this.shieldBubble.visible = engine.activePowerUps.shield > 0 || engine.activePowerUps.boost > 0;
    if (this.shieldBubble.visible) this.shieldBubble.rotation.y += dt * 2.5;

    this.camera.position.x += (engine.playerX * .24 - this.camera.position.x) * Math.min(1, dt * 8);
    const speedFov = Math.max(53, THREE.MathUtils.radToDeg(2 * Math.atan(.48 / this.camera.aspect))) + (engine.activePowerUps.boost > 0 ? 5 : 0);
    if (dt > 0 && Math.abs(speedFov - this.camera.fov) > .04) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, speedFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }

    // Sync obstacles
    for (const obs of engine.obstacles) {
      const group = this.obstacleMeshes.get(obs.id)!;
      group.visible = obs.active;
      if (obs.active) {
        this.ensureObstacleVisual(group, obs.kind);
        group.position.set(LANE_X[obs.lane], 0, obs.z);
      }
    }

    // Sync coins
    for (const coin of engine.coinPool) {
      const mesh = this.coinMeshes.get(coin.id)!;
      mesh.visible = coin.active;
      if (coin.active) {
        mesh.position.set(coin.x, coin.y, coin.z);
        mesh.rotation.y += dt * 4;
      }
    }

    // Sync power-ups
    const puColors: Record<PowerUpKind, number> = {
      magnet: 0xf43f5e,
      shield: 0x22d3ee,
      boost: 0xf97316,
      multiplier: 0xa855f7,
    };
    for (const pu of engine.powerUps) {
      const mesh = this.powerUpMeshes.get(pu.id)!;
      mesh.visible = pu.active;
      if (pu.active) {
        (mesh.material as THREE.MeshLambertMaterial).color.setHex(puColors[pu.kind]);
        mesh.position.set(LANE_X[pu.lane], 1.0 + Math.sin(this.runTime * 0.5 + pu.id) * 0.15, pu.z);
        mesh.rotation.y += dt * 2.8;
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.needsRender = false;
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.mixer?.stopAllAction();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const visit = (object: THREE.Object3D) => {
      if (object.userData.citySharedModel) return;
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
        if (object instanceof THREE.InstancedMesh) object.dispose();
      }
      for (const child of object.children) visit(child);
    };
    visit(this.scene);
    for (const template of this.obstacleResources) visit(template);
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.renderer.dispose();
  }
}
