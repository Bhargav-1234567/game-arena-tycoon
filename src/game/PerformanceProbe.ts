import * as THREE from 'three';

export const probes = {
  original: 'First person · compare with original rendering',
  branches: 'Compare both branches',
  equipment: 'Hide PCs, facilities & counters',
  characters: 'Hide character models',
  poses: 'Freeze guest poses',
  badges: 'Hide activity badges',
  lights: 'Disable local lights & equipment glow',
  exterior: 'Hide exterior scenery',
  transparency: 'Hide transparent materials',
  pixels: 'Half render width & height',
};
export type Probe = keyof typeof probes;

// Visibility is borrowed for one synchronous render only. Simulation, hit
// testing and the next frame always see the game's own visibility flags.
export function renderProbe(test: Probe, scene: THREE.Scene, roots: THREE.Object3D[], draw: () => void): void {
  const hidden: (THREE.Object3D | THREE.Material)[] = [];
  function hide(item: THREE.Object3D | THREE.Material): void {
    if (item.visible) { hidden.push(item); item.visible = false; }
  }
  try {
    roots.forEach(hide);
    if (test === 'characters' || test === 'lights' || test === 'transparency') {
      scene.traverseVisible(node => {
        if (test === 'characters' && node.userData.characterModel) hide(node);
        if (test === 'lights' && (node instanceof THREE.PointLight || node instanceof THREE.SpotLight)) hide(node);
        if (test !== 'transparency') return;
        const material = (node as THREE.Mesh).material;
        if (Array.isArray(material)) {
          for (const part of material) if (part.transparent) hide(part);
        } else if (material?.transparent) hide(material);
      });
    }
    draw();
  } finally {
    for (const item of hidden) item.visible = true;
  }
}

interface TimerExtension { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

// One outstanding asynchronous query. Never wait for the GPU or force a readback.
export class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExtension | null;
  private query: WebGLQuery | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  measure(draw: () => void): number | undefined {
    const { gl, ext } = this;
    if (!ext || gl.isContextLost()) { draw(); return; }
    let ms: number | undefined;
    if (this.query) {
      const ready = gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE);
      const invalid = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (!ready && !invalid) { draw(); return; }
      if (!invalid) ms = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6;
      this.dispose();
    }
    this.query = gl.createQuery();
    if (!this.query) { draw(); return ms; }
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
    try { draw(); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); }
    return ms;
  }

  dispose(): void {
    if (this.query) this.gl.deleteQuery(this.query);
    this.query = null;
  }
}

export class SampleWindow {
  private times: number[] = [];
  private total = 0;
  private update = 0;
  private render = 0;
  private gpu = 0;
  private samples = 0;
  private calls = 0;
  private triangles = 0;
  private guests = 0;

  add(ms: number, update: number, render: number, gpu: number | undefined,
    calls: number, triangles: number, guests: number): void {
    this.times.push(ms);
    this.total += ms;
    this.update += update;
    this.render += render;
    if (gpu !== undefined) { this.gpu += gpu; this.samples++; }
    this.calls += calls;
    this.triangles += triangles;
    this.guests += guests;
  }

  get elapsed(): number { return this.total; }

  result() {
    const n = this.times.length;
    this.times.sort((a,b) => a - b);
    return {
      fps: 1000 * n / this.total, p95: this.times[Math.ceil(n * .95) - 1],
      update: this.update / n, render: this.render / n,
      gpu: this.samples ? this.gpu / this.samples : undefined,
      calls: Math.round(this.calls / n), triangles: Math.round(this.triangles / n),
      guests: Math.round(this.guests / n),
    };
  }
}
