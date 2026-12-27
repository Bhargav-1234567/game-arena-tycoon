import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CityRunner } from './CityRunner.ts';
import { DISTRICTS, LANE_X, POWER_ICONS, districtIndex } from './CityRushEngine.ts';
import type { CityRushEngine, ObstacleKind, PickupKind } from './CityRushEngine.ts';

const CHUNK_COUNT = 6;
const CHUNK_LENGTH = 24;

const MODEL_PATHS = {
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
  private readonly runner = new CityRunner();
  private shieldBubble: THREE.Mesh;

  private obstacleMeshes: Map<number, THREE.Group> = new Map();
  private coins!: THREE.InstancedMesh;
  private powerUpMeshes = new Map<number, THREE.Sprite>();
  private pickupMaterials = new Map<PickupKind, THREE.SpriteMaterial>();
  private readonly sky = new THREE.Color();
  private readonly sun = new THREE.DirectionalLight(0xffd0a6, 1.65);
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly dust = new THREE.Mesh(new THREE.RingGeometry(.4, .75, 10),
    new THREE.MeshBasicMaterial({ transparent: true, color: 0xffefcd, depthWrite: false }));
  private readonly trail = new THREE.Mesh(new THREE.PlaneGeometry(1, 3),
    new THREE.MeshBasicMaterial({ color: 0xffa232, transparent: true, opacity: .5, depthWrite: false }));
  private airborne = false;
  private landing = 0;
  private readonly districtProps: THREE.InstancedMesh[] = [];
  private readonly districtPaint = new THREE.Color();
  private readonly districtFrame = new THREE.Object3D();
  private readonly districtBlocks: THREE.InstancedMesh[] = [];
  private readonly districtWindows: THREE.InstancedMesh[] = [];
  private readonly districtIds: number[] = [];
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
    const dir = this.sun;
    dir.position.set(8, 16, 10);
    this.scene.add(hemi, dir);

    this.buildChunks();

    this.playerGroup = new THREE.Group();
    this.shieldBubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.55 })
    );
    this.shieldBubble.position.y = 1.05;
    this.shieldBubble.visible = false;

    this.dust.rotation.x = -Math.PI / 2;
    this.dust.position.y = .035;
    this.trail.rotation.x = -Math.PI / 2;
    this.trail.position.set(0, .04, 1.6);
    this.playerGroup.add(this.runner, this.shieldBubble, this.dust, this.trail);
    this.scene.add(this.playerGroup);

    this.initPools(engine);
    this.loadAssets();
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
  }

  private loadAssets(): void {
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
      this.districtBlocks.push(blocks);
      this.districtWindows.push(windows);
      const props = new THREE.InstancedMesh(buildingGeo, windowMat, 16);
      props.frustumCulled = false;
      this.districtProps.push(props);
      chunk.add(props);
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

  private decorateDistrict(index: number, district: number): void {
    if (this.districtIds[index] === district) return;
    this.districtIds[index] = district;
    const theme = DISTRICTS[district];
    const blocks = this.districtBlocks[index], windows = this.districtWindows[index];
    const props = this.districtProps[index], frame = this.districtFrame, paint = this.districtPaint;
    for (const mesh of [blocks, windows]) {
      mesh.scale.y = theme.height;
      for (let i = 0; i < mesh.count; i++) {
        paint.setHex(mesh === blocks ? theme.walls : district === 3 || district === 6 ? 0xff65ed : 0xffe6a4);
        mesh.setColorAt(i, paint.multiplyScalar(.55 + (i % 4) * .15));
      }
      mesh.instanceColor!.needsUpdate = true;
    }
    let count = 0;
    const add = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => {
      frame.position.set(x, y, z);
      frame.scale.set(w, h, d);
      frame.updateMatrix();
      props.setMatrixAt(count, frame.matrix);
      props.setColorAt(count++, paint.setHex(color));
    };
    for (const side of [-1, 1]) {
      const x = side * 5.5;
      if (district === 0 || district === 4) {
        add(side * 4.2, .55, 0, .13, .16, 24, district === 0 ? 0xf5ebcb : 0xb4b9cb);
        for (let z = -10; z < 12; z += 4) add(side * 4.2, .32, z, .13, .63, .15, 0xaab0ba);
      } else if (district === 2) {
        add(x, 4, 0, .45, 8, .45, 0xffb826);
        add(x, 8, 0, 6, .4, .4, 0xffb826);
        add(x - side * 2.3, 6, 0, .08, 4, .08, 0x202836);
      } else if (district === 5) {
        for (let z = -9; z < 12; z += 6) add(x, 1.15, z, 2.1, 2.3, 5.4, z > 0 ? 0x36a5bd : 0xed7431);
      } else {
        for (let z = -9; z < 12; z += 6) add(x, 2.5, z, .85, .3, 4.8,
          district === 1 ? 0xff923d : district === 3 ? 0xff3dce : 0x36faff);
      }
    }
    if (district === 6 || district === 4) add(0, 6, 0, 12, .6, 1.2, theme.walls);
    props.count = count;
    props.instanceMatrix.needsUpdate = true;
    props.instanceColor!.needsUpdate = true;
  }

  private initPools(engine: CityRushEngine): void {
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 12);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshLambertMaterial({ color: 0xfbbf24, emissive: 0x78350f });
    this.coins = new THREE.InstancedMesh(coinGeo, coinMat, engine.coinPool.length);
    this.coins.frustumCulled = false;
    this.coins.count = 0;
    this.scene.add(this.coins);

    const loader = new THREE.TextureLoader();
    for (const kind of Object.keys(POWER_ICONS) as PickupKind[]) {
      const map = loader.load('/assets/city-rush/icons/' + POWER_ICONS[kind] + '.png');
      map.colorSpace = THREE.SRGBColorSpace;
      this.pickupMaterials.set(kind, new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    }
    for (const pu of engine.powerUps) {
      const mesh = new THREE.Sprite(this.pickupMaterials.get(pu.kind)!);
      mesh.scale.setScalar(1.45);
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
    } else if (kind === 'overhead') {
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
    } else {
      const box = (w: number, h: number, d: number, color: number, y: number, z = 0) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
        mesh.position.set(0, y, z);
        group.add(mesh);
        return mesh;
      };
      if (kind === 'pothole') {
        box(1.8, .02, 1.5, 0x090b14, .02);
        box(1.85, .06, .12, 0xffbe32, .04, .74);
      } else if (kind === 'tree') {
        box(1.9, .48, .47, 0x75411c, .24);
        box(.92, .76, .85, 0x38754c, .43, -.3);
      } else if (kind === 'ramp') {
        box(1.8, .18, 1.65, 0xff9337, .36).rotation.x = .42;
        box(1.7, .1, .18, 0xffe573, .7, -.68);
      } else if (kind === 'pipe') {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.36, .36, 2.05, 8), new THREE.MeshLambertMaterial({ color: 0xfb7825 }));
        pipe.rotation.z = Math.PI / 2;
        pipe.position.y = 1.48;
        group.add(pipe);
      } else if (kind === 'falling') {
        box(1.92, 1.92, .35, 0xf95132, .96);
        box(1.7, .22, .06, 0xffea7e, .96, .2).rotation.z = -.46;
      } else {
        box(1.84, .75, 2.9, 0xef4a43, .52);
        box(1.65, .65, 1.3, 0x274761, 1.2, .32);
        box(1.78, .12, .08, 0xffe9ae, .52, 1.46);
        if (kind === 'truck') box(1.9, 1.85, 2.1, 0x77badd, 1.17, -1.45);
      }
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
      const dz = engine.speed * dt;
      for (const chunk of this.chunks) {
        chunk.position.z += dz;
        if (chunk.position.z > CHUNK_LENGTH) {
          chunk.position.z -= CHUNK_COUNT * CHUNK_LENGTH;
        }
      }
    }
    const district = districtIndex(engine.distance);
    const theme = DISTRICTS[district];
    this.sky.setHex(theme.sky);
    const blend = dt > 0 ? Math.min(1, dt * 2) : 1;
    (this.scene.background as THREE.Color).lerp(this.sky, blend);
    (this.scene.fog as THREE.Fog).color.lerp(this.sky, blend);
    this.sun.intensity += ((district === 3 || district === 6 ? .8 : 1.65) - this.sun.intensity) * blend;
    for (let i = 0; i < this.chunks.length; i++) {
      this.decorateDistrict(i, districtIndex(Math.max(0, engine.distance - this.chunks[i].position.z)));
    }

    // Player transform & pose / animation state
    this.playerGroup.position.set(engine.playerX, engine.playerY, 0);
    const animate = !this.reducedMotion.matches;
    this.runner.update(engine, dt, !animate);
    if (this.airborne && !engine.isJumping) this.landing = .28;
    this.airborne = engine.isJumping;
    this.landing = Math.max(0, this.landing - dt);
    this.dust.visible = animate && this.landing > 0;
    this.dust.scale.setScalar(1.5 - this.landing * 2);
    this.dust.material.opacity = this.landing;
    this.trail.visible = animate && engine.activePowerUps.boost > 0;
    this.shieldBubble.visible = engine.activePowerUps.shield > 0;
    if (this.shieldBubble.visible) this.shieldBubble.rotation.y += dt * 2.5;

    this.camera.position.x += (engine.playerX * .24 - this.camera.position.x) * Math.min(1, dt * 8);
    const speedFov = Math.max(53, THREE.MathUtils.radToDeg(2 * Math.atan(.48 / this.camera.aspect))) + (this.trail.visible ? 5 : 0);
    if (dt > 0 && Math.abs(speedFov - this.camera.fov) > .04) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, speedFov, Math.min(1, dt * 6));
      this.camera.updateProjectionMatrix();
    }

    // Sync obstacles
    for (const obs of engine.obstacles) {
      const group = this.obstacleMeshes.get(obs.id)!;
      group.visible = obs.active && obs.z > -116;
      if (group.visible) {
        this.ensureObstacleVisual(group, obs.kind);
        group.position.set(LANE_X[obs.lane], obs.kind === 'falling' ? Math.max(0, Math.min(3, (-obs.z - 7) / 4)) : 0, obs.z);
      }
    }

    // Sync coins
    let count = 0;
    for (const coin of engine.coinPool) {
      if (!coin.active) continue;
      this.roadMatrix.makeRotationY(animate ? this.runTime * .6 : 0).setPosition(coin.x, coin.y, coin.z);
      this.coins.setMatrixAt(count++, this.roadMatrix);
    }
    this.coins.count = count;
    this.coins.instanceMatrix.needsUpdate = true;

    // Sync power-ups
    for (const pu of engine.powerUps) {
      const mesh = this.powerUpMeshes.get(pu.id)!;
      mesh.visible = pu.active;
      if (pu.active) {
        mesh.material = this.pickupMaterials.get(pu.kind)!;
        mesh.position.set(LANE_X[pu.lane], 1.0 + (animate ? Math.sin(this.runTime * 0.5 + pu.id) * 0.15 : 0), pu.z);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.canvas.dataset.calls = String(this.renderer.info.render.calls);
    this.canvas.dataset.triangles = String(this.renderer.info.render.triangles);
    this.needsRender = false;
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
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
    for (const material of this.pickupMaterials.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.renderer.dispose();
  }
}
