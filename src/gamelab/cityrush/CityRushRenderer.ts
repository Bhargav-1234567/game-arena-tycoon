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
  wallWindow: '/assets/models/game creation/Building Kit/Wall Window Wide.glb',
  tree: '/assets/models/environment/city/Tree.glb',
  trafficLight: '/assets/models/environment/city/Traffic Light.glb',
  trashCan: '/assets/models/environment/city/Trash Can.glb',
  policeCar: '/assets/models/environment/city/Police Car.glb',
  suv: '/assets/models/environment/city/SUV.glb',
} as const;

const gltfCache = new Map<string, Promise<GLTF>>();
const sharedLoader = new GLTFLoader();

function loadCachedGltf(path: string): Promise<GLTF> {
  let cached = gltfCache.get(path);
  if (!cached) {
    cached = sharedLoader.loadAsync(encodeURI(path));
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

  constructor(private canvas: HTMLCanvasElement, private engine: CityRushEngine) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1530);
    this.scene.fog = new THREE.Fog(0x0b1530, 40, 112);

    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.2, 130);
    this.camera.position.set(0, 3.6, 5.8);
    this.camera.lookAt(0, 1.0, -9);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.25);
    const dir = new THREE.DirectionalLight(0xfff7ed, 1.35);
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
    if (canvas.parentElement) this.resizeObserver.observe(canvas.parentElement);
  }

  private loadAssets(): void {
    // Load animated human runner
    void loadCachedGltf(MODEL_PATHS.runner).then((gltf) => {
      if (this.disposed) return;
      const cloned = cloneSkeleton(gltf.scene);
      const fitted = fitToBox(cloned, 1.85);
      fitted.rotation.y = Math.PI; // face forward (-Z)
      this.fallbackRunner.visible = false;
      this.playerGroup.add(fitted);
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
      ['trashCan', 0.95, 0.9],
      ['tree', 5.2],
      ['trafficLight', 4.2],
      ['wallWindow', 4.0],
    ];
    for (const [key, height, maxW] of entries) {
      void loadCachedGltf(MODEL_PATHS[key]).then((gltf) => {
        if (this.disposed) return;
        this.templates[key] = fitToBox(gltf.scene.clone(), height, maxW);
        if (key === 'tree' || key === 'trafficLight' || key === 'wallWindow') {
          this.decorateChunksWithAsset(key);
        } else {
          // Upgrade any active obstacle meshes of matching kinds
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

  private decorateChunksWithAsset(key: 'tree' | 'trafficLight' | 'wallWindow'): void {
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
      } else if (key === 'wallWindow') {
        for (const sx of [-7.2, 7.2]) {
          for (const bz of [-8, 0, 8]) {
            const wall = tpl.clone();
            wall.position.set(sx, 0, bz);
            wall.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
            chunk.add(wall);
          }
        }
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
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });
    const curbGeo = new THREE.BoxGeometry(1.4, 0.3, CHUNK_LENGTH);
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const chunk = new THREE.Group();
      const ground = new THREE.Mesh(groundGeo, groundMat);
      ground.position.y = -0.18;
      chunk.add(ground);
      const road = new THREE.Mesh(roadGeo, roadMat);
      road.position.y = -0.1;
      chunk.add(road);

      for (const lx of [-1.1, 1.1]) {
        for (let z = -CHUNK_LENGTH / 2 + 2; z < CHUNK_LENGTH / 2; z += 5) {
          const dash = new THREE.Mesh(lineGeo, lineMat);
          dash.position.set(lx, 0.01, z);
          chunk.add(dash);
        }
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
      if (this.templates.trashCan) {
        group.add(this.templates.trashCan.clone());
        return;
      }
      const mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.95, 8),
        new THREE.MeshLambertMaterial({ color: 0xfb923c })
      );
      mesh.position.y = 0.47;
      group.add(mesh);
    } else if (kind === 'car') {
      const carTpl = (group.id % 2 === 0 ? this.templates.policeCar : this.templates.suv) ?? this.templates.policeCar;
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
      bar.position.y = 1.65;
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
    const parent = this.canvas.parentElement;
    const width = Math.max(320, parent?.clientWidth ?? 640);
    const height = Math.max(220, parent?.clientHeight ?? 380);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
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

    this.camera.position.x += (engine.playerX * 0.45 - this.camera.position.x) * Math.min(1, dt * 8);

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
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.mixer?.stopAllAction();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });
    this.renderer.dispose();
  }
}
