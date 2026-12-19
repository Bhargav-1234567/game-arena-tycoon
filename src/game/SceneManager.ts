import { RenderBudget } from '../systems/RenderBudget.ts';
import * as THREE from 'three';
import type { WorldBounds } from '../data/world-layout.ts';
import { EQUIPMENT_LIGHTING } from '../data/EquipmentLighting.ts';

export class SceneManager {
  readonly budget = new RenderBudget(navigator.hardwareConcurrency <= 4 ||
    ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4
    ? 1 : matchMedia('(pointer: coarse)').matches ? 2 : 3, window.devicePixelRatio || 1);
  private period = '';
  public scene: THREE.Scene;
  public renderer: THREE.WebGLRenderer;
  public ambientLight: THREE.AmbientLight;
  public dirLight: THREE.DirectionalLight;
  private readonly ceilingLights: THREE.PointLight[] = [];
  private loungeBounds?: WorldBounds;
  private officeLamp?: THREE.Vector3;

  setOfficeLamp(position?: THREE.Vector3): void {
    this.officeLamp = position?.clone();
    this.updateInteriorLights();
  }

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a); // Deep modern navy background

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.budget.level >= 2,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(this.budget.ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // 1. Soft Ambient Fill
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(this.ambientLight);

    // 2. Main Key Directional Light (Isometric Sun)
    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.2);
    this.dirLight.position.set(15, 25, 20);
    this.scene.add(this.dirLight);

    // 3. Cyber Neon Mood Accent Lights
    const cyanLight = new THREE.PointLight(0x0d9488, 3.0, 14);
    cyanLight.position.set(-5, 4, -4);
    this.scene.add(cyanLight);
    this.ceilingLights.push(cyanLight);

    const purpleLight = new THREE.PointLight(0x8b5cf6, 3.5, 16);
    purpleLight.position.set(5, 4, 4);
    this.scene.add(purpleLight);
    this.ceilingLights.push(purpleLight);

    // Window resize
    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  adapt(ms: number): void {
    this.budget.sample(ms);
  }

  setLoungeBounds(bounds: WorldBounds): void {
    const old = this.loungeBounds;
    if (old && old.minX === bounds.minX && old.maxX === bounds.maxX &&
        old.minZ === bounds.minZ && old.maxZ === bounds.maxZ) return;
    this.loungeBounds = { ...bounds };
    this.updateInteriorLights();
  }

  private updateInteriorLights(): void {
    const bounds = this.loungeBounds;
    if (!bounds || !this.ceilingLights.length) return;
    if (this.period === 'day') {
      this.ceilingLights[0].position.set(-5, 4, -4);
      this.ceilingLights[1].position.set(5, 4, 4);
      this.ceilingLights[0].color.setHex(0x0d9488);
      this.ceilingLights[1].color.setHex(0x8b5cf6);
      this.ceilingLights[0].intensity = 3;
      this.ceilingLights[1].intensity = 3.5;
      this.ceilingLights[0].distance = 14;
      this.ceilingLights[1].distance = 16;
      return;
    }
    const width = bounds.maxX - bounds.minX, depth = bounds.maxZ - bounds.minZ;
    const power = Math.min(180, Math.max(48, Math.sqrt(width * depth) * 4));
    const reach = Math.max(18, Math.hypot(width, depth) * .85);
    this.ceilingLights.forEach((light, index) => {
      // Two broad overhead sources illuminate real surfaces and moving characters.
      // Reuse the former accent lights so the shader light count does not grow.
      light.position.set(bounds.minX + width * (index ? .69 : .64), 7.5,
        bounds.minZ + depth * (index ? .68 : .45));
      light.color.setHex(index ? 0xffdfb0 : 0xd8ecff);
      // The PC section uses individual equipment underglow instead of a broad
      // warm ceiling wash. Keep the cooler recreation source and other zones.
      light.intensity = index ? 0 : power * (this.period === 'evening' ? .8 : 1) * 1.1;
      light.distance = reach;
      light.castShadow = false;
      if (index && this.officeLamp) {
        light.position.copy(this.officeLamp);
        light.color.setHex(EQUIPMENT_LIGHTING.color ?? EQUIPMENT_LIGHTING.colors.office);
        light.intensity = EQUIPMENT_LIGHTING.officeLampPower * EQUIPMENT_LIGHTING.intensity;
        light.distance = 5;
      }
    });
  }

  public render(camera: THREE.Camera) {
    if (this.scene.fog instanceof THREE.Fog) {
      // Orthographic zoom moves the camera back to keep the full ground view in front of it.
      const offset = Math.max(0, camera.position.y * Math.sqrt(3) - 40);
      this.scene.fog.near = 90 + offset;
      this.scene.fog.far = 160 + offset;
    }
    this.renderer.render(this.scene, camera);
  }

  public setLighting(period: 'day' | 'evening' | 'night'): void {
    if (period === this.period) return;
    this.period = period;
    const colors = { day: 0xabc6c2, evening: 0x566f83, night: 0x17283e };
    this.scene.background = new THREE.Color(colors[period]);
    this.scene.fog = new THREE.Fog(colors[period], 90, 160);
    // Darker general fill preserves night contrast around the overhead light pools.
    this.ambientLight.intensity = period === 'day' ? 1.45 : period === 'evening' ? .75 : .55;
    this.ambientLight.color.setHex(period === 'night' ? 0xe3edff : 0xe5ebe2);
    this.dirLight.intensity = period === 'day' ? 2.25 : period === 'evening' ? .55 : .22;
    this.dirLight.color.setHex(period === 'day' ? 0xfff1da : period === 'evening' ? 0xffdcc2 : 0xcddfff);
    this.updateInteriorLights();
  }
}

