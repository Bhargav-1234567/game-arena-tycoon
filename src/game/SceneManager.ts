import * as THREE from 'three';

export class SceneManager {
  private period = '';
  public scene: THREE.Scene;
  public renderer: THREE.WebGLRenderer;
  public ambientLight: THREE.AmbientLight;
  public dirLight: THREE.DirectionalLight;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a); // Deep modern navy background

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // 1. Soft Ambient Fill
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    this.scene.add(this.ambientLight);

    // 2. Main Key Directional Light (Isometric Sun)
    this.dirLight = new THREE.DirectionalLight(0xfff7ed, 1.2);
    this.dirLight.position.set(15, 25, 20);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 80;
    this.dirLight.shadow.bias = -0.0005;

    const d = 16;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    // 3. Cyber Neon Mood Accent Lights
    const cyanLight = new THREE.PointLight(0x0d9488, 3.0, 14);
    cyanLight.position.set(-5, 4, -4);
    this.scene.add(cyanLight);

    const purpleLight = new THREE.PointLight(0x8b5cf6, 3.5, 16);
    purpleLight.position.set(5, 4, 4);
    this.scene.add(purpleLight);

    // Window resize
    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
    this.ambientLight.intensity = period === 'day' ? 1.25 : period === 'evening' ? .95 : .65;
    this.ambientLight.color.setHex(period === 'night' ? 0xa8c9ef : 0xe5ebe2);
    this.dirLight.intensity = period === 'day' ? 2 : period === 'evening' ? 1.35 : .6;
    this.dirLight.color.setHex(period === 'day' ? 0xfff1da : period === 'evening' ? 0xffc39b : 0x9db8ed);
    const shadow = this.dirLight.shadow.camera;
    shadow.left = shadow.bottom = -38; shadow.right = shadow.top = 38; shadow.far = 130; shadow.updateProjectionMatrix();
  }
}

