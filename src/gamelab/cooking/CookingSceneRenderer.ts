import * as THREE from 'three';
import type { IngredientId } from './catalog.ts';
import type { CookingEngine, CustomerOrder } from './CookingEngine.ts';

// ---------- Texture helpers ----------
function makeCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2; canvas.height = h * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function disposeObjects(group: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Sprite)) return;
    if (object instanceof THREE.Mesh) geometries.add(object.geometry);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      materials.add(material);
      if ('map' in material && material.map instanceof THREE.Texture) textures.add(material.map);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

function makeWoodTexture(base: string, dark: string, light: string): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = i % 2 ? dark : light;
      ctx.globalAlpha = 0.15 + Math.random() * 0.2;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      const y = Math.random() * 256;
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 4 + (Math.random() - 0.5) * 2);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

function makeSteelTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 256, 256);
    g.addColorStop(0, '#cbd5e1'); g.addColorStop(0.5, '#94a3b8'); g.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, Math.random() * 30);
    }
    ctx.globalAlpha = 1;
  });
}

export type CookingInteraction =
  | { type: 'ingredient'; id: IngredientId }
  | { type: 'board' } | { type: 'stove' } | { type: 'serve' }
  | { type: 'trash' } | { type: 'customer'; customerId: number };

const INGREDIENT_SLOTS: { id: IngredientId; label: string; col: number; row: number; color: number }[] = [
  { id: 'bread', label: 'Bread', col: 0, row: 0, color: 0xc2813a },
  { id: 'bun', label: 'Bun', col: 1, row: 0, color: 0xe0a041 },
  { id: 'patty', label: 'Patty', col: 2, row: 0, color: 0x6b2e16 },
  { id: 'cheese', label: 'Cheese', col: 3, row: 0, color: 0xf1c232 },
  { id: 'tomato', label: 'Tomato', col: 4, row: 0, color: 0xe23b3b },
  { id: 'lettuce', label: 'Lettuce', col: 0, row: 1, color: 0x4caf50 },
  { id: 'onion', label: 'Onion', col: 1, row: 1, color: 0xa855f7 },
  { id: 'potato', label: 'Potato', col: 2, row: 1, color: 0xc99a3c },
  { id: 'sauce', label: 'Sauce', col: 3, row: 1, color: 0xd93838 },
  { id: 'salt', label: 'Salt', col: 4, row: 1, color: 0xe2e8f0 },
];

function roundedBox(w: number, h: number, d: number, _r: number, seg = 4): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d, seg, seg, seg);
}

// ---------- Dish meshes ----------
function buildDishMesh(recipeId: string): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: number, rough = 0.55, metal = 0.0) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

  if (recipeId === 'french_fries') {
    const carton = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.34, 24, 1, true), mat(0xef4444, 0.5));
    carton.position.y = 0.17;
    carton.material.side = THREE.DoubleSide;
    g.add(carton);
    const fryMat = mat(0xfacc15, 0.45);
    for (let i = 0; i < 11; i++) {
      const fry = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.32, 4, 8), fryMat);
      fry.position.set((Math.random() - 0.5) * 0.32, 0.42 + Math.random() * 0.08, (Math.random() - 0.5) * 0.28);
      fry.rotation.z = (Math.random() - 0.5) * 0.4;
      g.add(fry);
    }
  } else if (recipeId === 'veg_sandwich' || recipeId === 'special_sandwich') {
    const isSpecial = recipeId === 'special_sandwich';
    const layers = [
      { c: 0xf5e6b8, y: 0.05, h: 0.1 },
      { c: isSpecial ? 0xa855f7 : 0xef4444, y: 0.14, h: 0.08 },
      { c: 0xfacc15, y: 0.21, h: 0.06 },
      { c: 0x4caf50, y: 0.27, h: 0.05 },
      { c: 0xf0c66b, y: 0.34, h: 0.1 },
    ];
    for (const L of layers) {
      const m = new THREE.Mesh(roundedBox(0.62, L.h, 0.52, 0.04), mat(L.c, 0.65));
      m.position.y = L.y;
      g.add(m);
    }
  } else {
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.33, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xd97706, 0.7));
    bottom.scale.y = 0.45; bottom.position.y = 0.08;
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 24), mat(0x6b2e16, 0.85));
    patty.position.y = 0.16;
    const midColor = recipeId === 'veg_burger' ? 0x4caf50 : 0xfacc15;
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 20), mat(midColor, 0.5));
    mid.position.y = 0.26;
    const lettuce = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 18), mat(0x4caf50, 0.6));
    lettuce.rotation.x = Math.PI / 2; lettuce.position.y = 0.3;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(0xe0a041, 0.6));
    top.position.y = 0.32;
    const seedMat = mat(0xfff7d6, 0.4);
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), seedMat);
      const a = (i / 5) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.13, 0.5, Math.sin(a) * 0.13);
      g.add(s);
    }
    g.add(bottom, patty, mid, lettuce, top);
  }
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------- Main renderer ----------
export class CookingSceneRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private rafId: number | null = null;
  private disposed = false;

  private customersGroup = new THREE.Group();
  private boardItemsGroup = new THREE.Group();
  private stoveItemsGroup = new THREE.Group();
  private plateItemsGroup = new THREE.Group();
  private steamParticles: THREE.Mesh[] = [];
  private shiftBoardMesh!: THREE.Mesh;
  private lastBoardSig = '';
  private lastStoveSig = '';
  private lastPlateSig = '';
  private lastCustSig = '';
  private lastShiftSig = '';
  private dragIngredient: IngredientId | null = null;
  private time = 0;
  private lastFrame: number | undefined;
  private dirty = true;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly pickTargets: THREE.Object3D[] = [];

  public onInteract?: (action: CookingInteraction) => void;

  constructor(private canvas: HTMLCanvasElement, private engine: CookingEngine) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.toneMapping = THREE.LinearToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x42322b); // Lighter background to bounce light
    this.scene.fog = new THREE.Fog(0x42322b, 16, 30);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
    this.camera.position.set(0, 5.25, 8.9);
    this.camera.lookAt(0, 1.35, -0.35);

    // FIXED: Balanced lighting rig to eliminate gloom
    const hemi = new THREE.HemisphereLight(0xfff4e0, 0x594233, 1.8); // Much brighter ambient
    const key = new THREE.DirectionalLight(0xfff1d6, 2.0);
    key.position.set(5, 9, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9;
    key.shadow.camera.top = 9; key.shadow.camera.bottom = -6;
    key.shadow.camera.near = 0.5; key.shadow.camera.far = 30;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;

    // Stronger fill light from camera left
    const fill = new THREE.DirectionalLight(0x9dd0ff, 1.5);
    fill.position.set(-7, 5, 3);

    // Stronger rim light to separate characters from background
    const rim = new THREE.DirectionalLight(0xff9e6b, 1.2);
    rim.position.set(0, 4, -8);

    // Global ambient to lift shadows even further
    const ambient = new THREE.AmbientLight(0xffffff, 0.4);

    this.scene.add(hemi, key, fill, rim, ambient);

    this.buildInterior();
    this.buildCountersAndStations();
    this.scene.add(this.customersGroup, this.boardItemsGroup, this.stoveItemsGroup, this.plateItemsGroup);

    this.scene.traverse((object) => {
      if (object.userData.interact) this.pickTargets.push(object);
    });

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);

    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    const loop = (now: number) => {
      if (this.disposed) return;
      const elapsed = this.lastFrame === undefined ? 25 : now - this.lastFrame;
      if (!document.hidden && (this.dirty || (this.engine.status === 'playing' && elapsed >= 24))) {
        this.dirty = false;
        this.lastFrame = now;
        if (this.engine.status === 'playing' && !this.reducedMotion) this.time += Math.min(elapsed, 50) / 1000;
        this.syncDynamicState();
        this.animateScene();
        this.renderer.render(this.scene, this.camera);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private pickInteraction(clientX: number, clientY: number): CookingInteraction | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([...this.pickTargets, this.customersGroup], true);
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur.userData?.interact) return cur.userData.interact as CookingInteraction;
        cur = cur.parent;
      }
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    const hit = this.pickInteraction(e.clientX, e.clientY);
    this.dragIngredient = hit?.type === 'ingredient' ? hit.id : null;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const hit = this.pickInteraction(e.clientX, e.clientY);
    if (this.dragIngredient && hit?.type === 'board') {
      this.onInteract?.({ type: 'ingredient', id: this.dragIngredient });
      this.dragIngredient = null;
      return;
    }
    this.dragIngredient = null;
    if (hit) this.onInteract?.(hit);
  };

  private buildInterior(): void {
    // Brighter wall gradient
    const wallTex = makeCanvasTexture(512, 256, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#45655a'); g.addColorStop(0.7, '#648276'); g.addColorStop(1, '#83978a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(22, 9), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 }));
    wall.position.set(0, 3.9, -5.2);
    wall.receiveShadow = true;
    this.scene.add(wall);

    // Brighter floor pattern
    const floorTex = makeCanvasTexture(256, 256, (ctx) => {
      ctx.fillStyle = '#5a4231'; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = '#3d2a1e'; ctx.lineWidth = 3;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      ctx.fillStyle = '#6b4e3a';
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * 64 + 4, y * 64 + 4, 56, 56);
      }
    });
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 12), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -1.5);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Windows - toned down emissive so they don't blow out the screen
    const skyTex = makeCanvasTexture(256, 192, (ctx) => {
      const grad = ctx.createLinearGradient(0, 0, 0, 192);
      grad.addColorStop(0, '#8ecae6'); grad.addColorStop(0.6, '#bde0f0'); grad.addColorStop(1, '#ffe0b2');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = '#7b9ebf';
      [20, 62, 110, 165, 210].forEach((x, i) => {
        const h = 65 + (i % 3) * 28;
        ctx.fillRect(x, 192 - h, 34, h);
      });
    });
    const winMat = new THREE.MeshStandardMaterial({
      map: skyTex,
      emissive: 0xffffff,
      emissiveMap: skyTex,
      emissiveIntensity: 0.2, // Drastically reduced from 0.6
      roughness: 1
    });

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.7 });
    for (const wx of [-4.4, 0, 4.4]) {
      const frame = new THREE.Mesh(roundedBox(3.6, 2.6, 0.18, 0.05), frameMat);
      frame.position.set(wx, 3.9, -5.1);
      frame.castShadow = true;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), winMat);
      pane.position.set(wx, 3.9, -5.0);
      this.scene.add(frame, pane);
    }

    // Tables, chairs, etc.
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x8b3a12, roughness: 0.6 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0xe87a9e, roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.4, metalness: 0.6 });
    for (const tx of [-3.4, 0.2, 3.6]) {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 24), tableMat);
      top.position.set(tx, 1.35, -3.5);
      top.castShadow = true; top.receiveShadow = true;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.35, 12), legMat);
      leg.position.set(tx, 0.67, -3.5);
      leg.castShadow = true;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xfff0b8, emissive: 0xffd060, emissiveIntensity: 1.0 }));
      candle.position.set(tx, 1.48, -3.5);
      this.scene.add(top, leg, candle);
      for (const side of [-0.8, 0.8]) {
        const seat = new THREE.Mesh(roundedBox(0.44, 0.1, 0.44, 0.08), chairMat);
        seat.position.set(tx + side, 0.9, -3.5);
        seat.castShadow = true;
        const back = new THREE.Mesh(roundedBox(0.12, 0.6, 0.44, 0.06), chairMat);
        back.position.set(tx + side + (side < 0 ? -0.16 : 0.16), 1.2, -3.5);
        back.castShadow = true;
        this.scene.add(seat, back);
      }
    }
  }

  private buildCountersAndStations(): void {
    const oakTex = makeWoodTexture('#d98c45', '#a86125', '#f5b068'); // Brighter oak
    oakTex.wrapS = oakTex.wrapT = THREE.RepeatWrapping;
    const oakMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.7 });
    const darkOakMat = new THREE.MeshStandardMaterial({ color: 0x7a4b2a, roughness: 0.75 }); // Brighter dark oak
    const steelMat = new THREE.MeshStandardMaterial({ map: makeSteelTexture(), roughness: 0.35, metalness: 0.85 });

    const customerCounter = new THREE.Mesh(roundedBox(12.4, 1.4, 1.15, 0.06), oakMat);
    customerCounter.position.set(0, 0.7, -0.95);
    customerCounter.castShadow = true; customerCounter.receiveShadow = true;
    this.scene.add(customerCounter);

    const mainCounter = new THREE.Mesh(roundedBox(12.4, 1.05, 2.6, 0.05), steelMat);
    mainCounter.position.set(0, 0.52, 0.88);
    mainCounter.castShadow = true; mainCounter.receiveShadow = true;
    this.scene.add(mainCounter);

    // FIXED: Ingredient Rack - replaced 3D cards with bright, readable tiles
    const rackGroup = new THREE.Group();
    rackGroup.position.set(-3.45, 1.44, 0.96);
    rackGroup.rotation.x = 0.36;
    const tray = new THREE.Mesh(roundedBox(3.8, 0.2, 1.9, 0.06), darkOakMat);
    tray.castShadow = true; tray.receiveShadow = true;
    rackGroup.add(tray);

    for (const slot of INGREDIENT_SLOTS) {
      const cellGroup = new THREE.Group();
      const x = (slot.col - 2) * 0.72; // Widened spacing
      const z = (slot.row - 0.5) * 0.85;
      cellGroup.position.set(x, 0.12, z);
      cellGroup.userData.interact = { type: 'ingredient', id: slot.id } satisfies CookingInteraction;

      // FIXED: Enlarged ingredient model & added a bright background plate
      const bgTex = makeCanvasTexture(128, 128, (ctx) => {
        ctx.fillStyle = '#f5ebd9';
        ctx.beginPath(); ctx.roundRect(4, 4, 120, 120, 16); ctx.fill();
        ctx.strokeStyle = '#c4a484'; ctx.lineWidth = 4; ctx.stroke();
      });
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), new THREE.MeshBasicMaterial({ map: bgTex, transparent: true }));
      bg.rotation.x = -Math.PI / 2;
      bg.position.y = 0.01;
      cellGroup.add(bg);

      const model = this.buildIngredientModel(slot.id);
      model.scale.setScalar(0.8); // Enlarged from 0.55 to 0.8
      model.position.y = 0.12;
      cellGroup.add(model);

      // FIXED: Larger, clearer label
      const labelTex = makeCanvasTexture(96, 32, (ctx) => {
        ctx.fillStyle = 'rgba(30, 20, 15, 0.9)';
        ctx.beginPath(); ctx.roundRect(2, 2, 92, 28, 8); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(slot.label, 48, 23);
      });
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.18), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
      label.rotation.x = -Math.PI / 2;
      label.position.set(0, 0.015, 0.24);
      cellGroup.add(label);

      rackGroup.add(cellGroup);
    }
    this.scene.add(rackGroup);

    // Chopping board
    const boardGroup = new THREE.Group();
    boardGroup.position.set(-0.35, 1.18, 0.92);
    boardGroup.rotation.x = 0.14;
    const boardTex = makeWoodTexture('#e8c496', '#c49b6b', '#fce4c3');
    const board = new THREE.Mesh(roundedBox(2.4, 0.16, 1.6, 0.08), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.65 }));
    board.userData.interact = { type: 'board' } satisfies CookingInteraction;
    board.castShadow = true; board.receiveShadow = true;
    this.boardItemsGroup.position.set(0, 0.11, 0);
    boardGroup.add(board, this.boardItemsGroup);
    this.scene.add(boardGroup);

    // Stove
    const stoveGroup = new THREE.Group();
    stoveGroup.position.set(1.75, 1.22, 0.86);
    stoveGroup.rotation.x = 0.12;
    stoveGroup.userData.interact = { type: 'stove' } satisfies CookingInteraction;
    const stoveBody = new THREE.Mesh(roundedBox(1.6, 0.26, 1.55, 0.05), new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.4, metalness: 0.7 }));
    stoveBody.castShadow = true; stoveBody.receiveShadow = true;

    const burner = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 12, 32), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3, metalness: 0.9 }));
    burner.rotation.x = Math.PI / 2; burner.position.y = 0.14;
    const burnerGlow = new THREE.Mesh(new THREE.CircleGeometry(0.34, 32), new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.0 }));
    burnerGlow.rotation.x = -Math.PI / 2; burnerGlow.position.y = 0.15;
    burnerGlow.name = 'burnerGlow';

    const panGeo = new THREE.CylinderGeometry(0.55, 0.46, 0.18, 32, 1, true);
    const pan = new THREE.Mesh(panGeo, new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.25, metalness: 0.6, side: THREE.DoubleSide }));
    pan.position.y = 0.22; pan.castShadow = true;
    const panBottom = new THREE.Mesh(new THREE.CircleGeometry(0.46, 32), new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.4, metalness: 0.5 }));
    panBottom.rotation.x = -Math.PI / 2; panBottom.position.y = 0.13;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    handle.rotation.z = Math.PI / 2; handle.position.set(0.68, 0.22, 0);

    const cookBtnTex = makeCanvasTexture(160, 48, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 48);
      g.addColorStop(0, '#ff8a3d'); g.addColorStop(1, '#e85d1f');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(4, 4, 152, 40, 14); ctx.fill();
      ctx.strokeStyle = '#ffb27a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('COOK', 80, 32);
    });
    const cookTag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: cookBtnTex, transparent: true }));
    cookTag.rotation.x = -Math.PI / 3;
    cookTag.position.set(-0.15, 0.12, 0.7);

    this.stoveItemsGroup.position.set(0, 0.25, 0);
    stoveGroup.add(stoveBody, burner, burnerGlow, pan, panBottom, handle, cookTag, this.stoveItemsGroup);
    this.scene.add(stoveGroup);

    // Steam particles
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), steamMat.clone());
      sp.visible = false;
      this.steamParticles.push(sp);
      this.scene.add(sp);
    }

    // Serve plate
    const matMesh = new THREE.Mesh(roundedBox(1.45, 0.08, 1.5, 0.06), new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.55 }));
    matMesh.position.set(3.4, 1.08, 0.86);
    matMesh.userData.interact = { type: 'serve' } satisfies CookingInteraction;
    matMesh.receiveShadow = true;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.09, 32), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15, metalness: 0.1 }));
    plate.position.set(3.4, 1.15, 0.86);
    plate.userData.interact = { type: 'serve' } satisfies CookingInteraction;
    plate.castShadow = true; plate.receiveShadow = true;
    this.plateItemsGroup.position.set(3.4, 1.2, 0.86);
    this.scene.add(matMesh, plate);

    // Serve pad
    const serveTex = makeCanvasTexture(160, 160, (ctx) => {
      const g = ctx.createRadialGradient(80, 80, 10, 80, 80, 80);
      g.addColorStop(0, '#22c55e'); g.addColorStop(1, '#064e3b');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 160, 160);
      ctx.fillStyle = '#bbf7d0';
      ctx.beginPath(); ctx.arc(80, 66, 40, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#064e3b'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(60, 66); ctx.lineTo(74, 80); ctx.lineTo(102, 50); ctx.stroke();
      ctx.fillStyle = '#ecfdf5'; ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('SERVE', 80, 136);
    });
    const servePad = new THREE.Mesh(roundedBox(1.15, 0.16, 1.25, 0.08), new THREE.MeshBasicMaterial({ map: serveTex }));
    servePad.position.set(4.7, 1.24, 0.72);
    servePad.rotation.x = 0.28;
    servePad.userData.interact = { type: 'serve' } satisfies CookingInteraction;
    servePad.castShadow = true;

    // Trash
    const trashTex = makeCanvasTexture(160, 80, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 80);
      g.addColorStop(0, '#475569'); g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 160, 80);
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 154, 74);
      ctx.fillStyle = '#fca5a5'; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('TRASH', 80, 50);
    });
    const trash = new THREE.Mesh(roundedBox(1.05, 0.18, 0.7, 0.05), new THREE.MeshBasicMaterial({ map: trashTex }));
    trash.position.set(4.7, 1.16, 1.78);
    trash.rotation.x = 0.25;
    trash.userData.interact = { type: 'trash' } satisfies CookingInteraction;
    trash.castShadow = true;
    this.scene.add(servePad, trash);

    // Shift board
    const shiftCanvas = document.createElement('canvas');
    shiftCanvas.width = 192 * 3; shiftCanvas.height = 220 * 3;
    const shiftCtx = shiftCanvas.getContext('2d')!;
    shiftCtx.scale(3, 3);
    const shiftTexture = new THREE.CanvasTexture(shiftCanvas);
    shiftTexture.colorSpace = THREE.SRGBColorSpace;

    this.shiftBoardMesh = new THREE.Mesh(roundedBox(1.4, 1.6, 0.16, 0.08), new THREE.MeshStandardMaterial({ map: shiftTexture, roughness: 0.5 }));
    this.shiftBoardMesh.position.set(4.75, 2.25, -0.8);
    this.shiftBoardMesh.castShadow = true;
    this.scene.add(this.shiftBoardMesh);

    // Store for later update (in a real app, you'd assign these to class properties)
    (this as any)._shiftCtx = shiftCtx;
    (this as any)._shiftTexture = shiftTexture;
  }

  private buildIngredientModel(id: IngredientId): THREE.Group {
    const g = new THREE.Group();
    const m = (c: number, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    if (id === 'bread') {
      g.add(new THREE.Mesh(roundedBox(0.9, 0.55, 0.7, 0.15), m(0xe0b06b, 0.8)));
    } else if (id === 'bun') {
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m(0xe0a041, 0.65));
      top.position.y = 0.1;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.14, 20), m(0xc8892f, 0.7));
      base.position.y = -0.1;
      g.add(top, base);
    } else if (id === 'patty') {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 24), m(0x6b2e16, 0.9)));
    } else if (id === 'cheese') {
      g.add(new THREE.Mesh(roundedBox(0.72, 0.14, 0.72, 0.04), m(0xf1c232, 0.5)));
    } else if (id === 'tomato') {
      for (let i = 0; i < 2; i++) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), m(0xe23b3b, 0.45));
        t.position.set(i * 0.3 - 0.15, 0, 0);
        t.scale.y = 0.75;
        g.add(t);
      }
    } else if (id === 'lettuce') {
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), m(0x4caf50, 0.7));
        l.position.set((i - 1) * 0.22, 0, (i % 2) * 0.1);
        g.add(l);
      }
    } else if (id === 'onion') {
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 24), m(0xa855f7, 0.6));
      o.rotation.x = Math.PI / 2;
      g.add(o);
    } else if (id === 'potato') {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), m(0xc99a3c, 0.85));
      p.scale.set(1.1, 0.75, 0.9);
      g.add(p);
    } else if (id === 'sauce') {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.55, 12), m(0xd93838, 0.3));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 8), m(0xffffff, 0.4));
      cap.position.y = 0.34;
      g.add(b, cap);
    } else {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.5, 12), m(0xe2e8f0, 0.3));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 8), m(0x64748b, 0.4));
      cap.position.y = 0.31;
      g.add(b, cap);
    }
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  private createCustomerMesh(c: CustomerOrder, x: number, selected: boolean): THREE.Group {
    const shirts = [0x3b82f6, 0xec4899, 0x84cc16, 0x8b5cf6, 0xf97316, 0x06b6d4];
    const skins = [0xfcd5b5, 0xfde2c4, 0xf5cfa0, 0xe0a97d];
    const hairs = [0x451a03, 0x18181b, 0x92400e, 0xd97706];
    const shirt = shirts[c.id % shirts.length];
    const skin = skins[c.id % skins.length];
    const hair = hairs[c.id % hairs.length];

    const group = new THREE.Group();
    group.position.set(x, 1.35, -1.65);
    group.userData.interact = { type: 'customer', customerId: c.id } satisfies CookingInteraction;

    if (selected) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.78, 32), new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      ring.name = 'selectRing';
      group.add(ring);
    }

    const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.44, 0.55, 6, 14), shirtMat);
    torso.position.y = 0.6;
    torso.castShadow = true;
    group.add(torso);

    const armGeo = new THREE.CapsuleGeometry(0.12, 0.42, 4, 10);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-0.52, 0.6, 0.05); leftArm.rotation.z = 0.25; leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(0.52, 0.6, 0.05); rightArm.rotation.z = -0.25; rightArm.castShadow = true;
    group.add(leftArm, rightArm);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), skinMat);
    head.position.y = 1.5; head.castShadow = true;
    group.add(head);

    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hairTop.position.set(0, 1.56, -0.03);
    group.add(hairTop);

    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.2 });
    for (const ex of [-0.14, 0.14]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), eyeMat);
      eye.position.set(ex, 1.5, 0.38);
      group.add(eye);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.position.set(ex - 0.015, 1.52, 0.42);
      group.add(shine);
    }

    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xffa0a0, roughness: 0.8, transparent: true, opacity: 0.7 });
    for (const ex of [-0.24, 0.24]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), cheekMat);
      cheek.position.set(ex, 1.42, 0.36);
      cheek.scale.y = 0.6;
      group.add(cheek);
    }

    const indicator = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8),
      new THREE.MeshBasicMaterial({ color: c.state === 'ready' ? 0x7ce6a3 : c.state === 'cooking' ? 0xf0b85a : 0xe9e5cb }));
    indicator.position.set(0, 2.18, .18);
    indicator.name = 'serviceIndicator';
    group.add(indicator);
    return group;
  }

  private syncDynamicState(): void {
    const eng = this.engine;

    const shiftSig = `${eng.level.number}:${eng.completed}:${eng.missed}:${eng.score}`;
    if (shiftSig !== this.lastShiftSig) {
      this.lastShiftSig = shiftSig;
      const ctx = (this as any)._shiftCtx as CanvasRenderingContext2D;
      const texture = (this as any)._shiftTexture as THREE.CanvasTexture;
      if (ctx && texture) {
        ctx.clearRect(0, 0, 192, 220);
        const g = ctx.createLinearGradient(0, 0, 0, 220);
        g.addColorStop(0, '#3a1f10'); g.addColorStop(1, '#1f1008');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 192, 220);
        ctx.strokeStyle = '#b45309'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 180, 208);
        ctx.fillStyle = '#fef3c7'; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(`Shift ${eng.level.number}`, 96, 52);
        ctx.font = 'bold 19px system-ui'; ctx.fillStyle = '#e2e8f0';
        ctx.fillText(`Orders: ${eng.completed}/${eng.level.targetOrders}`, 96, 104);
        ctx.fillText(`Missed: ${eng.missed}/${eng.level.maxMissed}`, 96, 140);
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 22px system-ui';
        ctx.fillText(`Score: ${eng.score}`, 96, 180);
        texture.needsUpdate = true;
      }
    }

    const boardSig = eng.selectedIngredients.join(',');
    if (boardSig !== this.lastBoardSig) {
      this.lastBoardSig = boardSig;
      disposeObjects(this.boardItemsGroup);
      this.boardItemsGroup.clear();
      const count = eng.selectedIngredients.length;
      eng.selectedIngredients.forEach((id, idx) => {
        const model = this.buildIngredientModel(id);
        model.scale.setScalar(0.55);
        const offsetX = (idx - (count - 1) / 2) * 0.56;
        model.position.set(offsetX, 0.1 + idx * 0.005, (idx % 2 === 0 ? -0.14 : 0.14));
        model.rotation.y = (Math.random() - 0.5) * 0.6;
        this.boardItemsGroup.add(model);
      });
    }

    const cooking = eng.customers.filter((c) => c.state === 'cooking');
    const stoveSig = cooking.map((c) => `${c.id}:${c.recipeId}`).join(',');
    if (stoveSig !== this.lastStoveSig) {
      this.lastStoveSig = stoveSig;
      disposeObjects(this.stoveItemsGroup);
      this.stoveItemsGroup.clear();
      if (cooking.length > 0) this.stoveItemsGroup.add(buildDishMesh(cooking[0].recipeId));
    }

    const ready = eng.customers.filter((c) => c.state === 'ready');
    const plateSig = ready.map((c) => `${c.id}:${c.recipeId}`).join(',');
    if (plateSig !== this.lastPlateSig) {
      this.lastPlateSig = plateSig;
      disposeObjects(this.plateItemsGroup);
      this.plateItemsGroup.clear();
      if (ready.length > 0) this.plateItemsGroup.add(buildDishMesh(ready[0].recipeId));
    }

    const custSig = eng.customers.map((c) => `${c.id}:${c.state}`).join('|') + `:${eng.selectedCustomerId}`;
    if (custSig !== this.lastCustSig) {
      this.lastCustSig = custSig;
      disposeObjects(this.customersGroup);
      this.customersGroup.clear();
      const count = eng.customers.length;
      const xs = count === 1 ? [0] : count === 2 ? [-2.1, 2.1] : count === 3 ? [-3.3, 0, 3.3] : [-3.8, -1.3, 1.3, 3.8];
      eng.customers.forEach((c, idx) => {
        const m = this.createCustomerMesh(c, xs[idx] ?? 0, c.id === eng.selectedCustomerId);
        this.customersGroup.add(m);
      });
    }
  }

  private animateScene(): void {
    this.customersGroup.children.forEach((c, idx) => {
      c.position.y = 1.35 + Math.sin(this.time * 2.4 + idx * 0.7) * 0.035;
      const indicator = c.getObjectByName('serviceIndicator');
      if (indicator) indicator.position.y = 2.18 + Math.sin(this.time * 2.2 + idx) * .045;
      const ring = c.getObjectByName('selectRing');
      if (ring) (ring as THREE.Mesh).rotation.z = this.time * 0.8;
    });

    const cooking = this.engine.customers.some((c) => c.state === 'cooking');
    this.stoveItemsGroup.position.y = cooking ? 0.25 + Math.abs(Math.sin(this.time * 14)) * 0.04 : 0.25;

    const glow = this.scene.getObjectByName('burnerGlow') as THREE.Mesh | undefined;
    if (glow) (glow.material as THREE.MeshBasicMaterial).opacity = cooking ? 0.5 + Math.sin(this.time * 10) * 0.25 : 0;

    this.steamParticles.forEach((sp, i) => {
      sp.visible = cooking;
      if (cooking) {
        const phase = (this.time * 0.9 + i * 0.17) % 1;
        sp.position.set(
          1.55 + Math.sin(i * 2.1 + this.time) * 0.15,
          1.75 + phase * 0.9,
          0.85 + Math.cos(i * 1.7 + this.time) * 0.12
        );
        const s = 0.5 + phase * 1.2;
        sp.scale.setScalar(s);
        (sp.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.4;
      }
    });

    if (this.plateItemsGroup.children.length > 0) {
      this.plateItemsGroup.rotation.y = this.time * .9;
      this.plateItemsGroup.position.y = 1.2 + Math.sin(this.time * 3) * 0.02;
    }
  }

  resize(): void {
    const width = this.canvas.clientWidth, height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.dirty = true;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver.disconnect();
    disposeObjects(this.scene);
    this.renderer.dispose();
  }
}
