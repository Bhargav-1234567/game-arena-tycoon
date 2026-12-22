import type { CameraController } from '../game/CameraController.ts';
import type { SceneManager } from '../game/SceneManager.ts';
import { GpuTimer, probes, SampleWindow, type Probe } from '../game/PerformanceProbe.ts';

const duration = 5000;
type Result = ReturnType<SampleWindow['result']> & { zoom: number; quality: number; width: number; height: number };

function describe(r: Result): string {
  return r.fps.toFixed(1) + ' FPS · p95 ' + r.p95.toFixed(1) + ' ms\n' +
    'Update ' + r.update.toFixed(1) + ' · Draw ' + r.render.toFixed(1) +
    ' · GPU ' + (r.gpu?.toFixed(1) ?? 'N/A') + ' ms\n' +
    r.calls + ' calls · ' + Math.round(r.triangles / 1000) + 'k tris · ' + r.guests + ' guests\n' +
    'Zoom ' + r.zoom.toFixed(1) + ' · Q' + r.quality + ' · ' + r.width + '×' + r.height;
}

export class PerformancePanel {
  private readonly panel = document.createElement('section');
  private readonly stop = document.createElement('button');
  private readonly results = document.createElement('div');
  private selected?: Probe;
  private baseline?: Result;
  private timer?: GpuTimer;
  private window = new SampleWindow();
  private warmup = 0;
  private originalRatio = 1;
  private lastLabel = '';

  constructor(private readonly scene: SceneManager, private readonly camera: CameraController) {
    this.panel.className = 'perf-panel';
    this.panel.hidden = this.stop.hidden = true;
    this.stop.className = 'perf-stop';
    this.stop.type = 'button';
    this.stop.onclick = () => this.cancel();
    this.panel.innerHTML = `
      <header><strong>Performance debug</strong><button type="button">Close</button></header>
      <p>Camera and quality lock during each comparison. Resizing cancels the test. Each test runs 5s normally, then 5s with one change. Allow 1s to settle before each. Gameplay continues.</p>
      <div class="perf-options"></div>
      <p>Update includes simulation and UI. Draw measures CPU render work. GPU timing depends on device support. Guest counts are averages.</p>
      <button type="button" class="perf-clear">Clear results</button>`;
    this.panel.querySelector('button')!.onclick = () => { this.panel.hidden = true; };
    this.panel.querySelector<HTMLButtonElement>('.perf-clear')!.onclick = () => this.results.replaceChildren();
    this.panel.querySelector('header')!.after(this.results);
    for (const key of Object.keys(probes) as Probe[]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = probes[key];
      button.onclick = () => {
        this.camera.lockForMeasurement(true);
        this.selected = key;
        this.originalRatio = scene.renderer.getPixelRatio();
        this.panel.hidden = true;
        this.stop.hidden = false;
        this.restart();
      };
      this.panel.querySelector('.perf-options')!.append(button);
    }
    document.body.append(this.panel, this.stop);
    window.addEventListener('resize', () => this.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancel(); });
  }

  get running(): boolean { return !!this.selected; }
  get active(): Probe | undefined { return this.baseline ? this.selected : undefined; }

  open(): void {
    if (this.running) return this.cancel();
    this.panel.hidden = false;
    this.panel.scrollTop = 0;
  }

  cancel(): void {
    if (!this.running) return;
    this.camera.lockForMeasurement(false);
    if (this.active === 'pixels') this.scene.renderer.setPixelRatio(this.originalRatio);
    this.timer?.dispose();
    this.timer = this.selected = this.baseline = undefined;
    this.stop.hidden = true;
    this.open();
  }

  private restart(): void {
    this.lastLabel = '';
    this.window = new SampleWindow();
    this.warmup = 1000;
    this.timer?.dispose();
    this.timer = new GpuTimer(this.scene.renderer);
    this.label('Settling');
  }

  private label(text: string): void {
    if (text === this.lastLabel) return;
    this.lastLabel = text;
    this.stop.textContent = (this.active ? probes[this.active] : 'Baseline') + ' · ' + text + ' · Stop';
  }

  measure(frameMs: number, start: number, guests: number, zoom: number, draw: () => void): void {
    const before = performance.now();
    let gpu: number | undefined;
    try { gpu = this.timer!.measure(draw); }
    catch (error) { this.cancel(); throw error; }
    const end = performance.now();
    if (this.warmup > 0) { this.warmup -= frameMs; return; }
    const { info, domElement } = this.scene.renderer;
    this.window.add(frameMs, before - start, end - before, gpu, info.render.calls, info.render.triangles, guests);
    if (this.window.elapsed < duration) {
      this.label(Math.ceil((duration - this.window.elapsed) / 1000) + 's');
      return;
    }
    const result = { ...this.window.result(), zoom, quality: this.scene.budget.level,
      width: domElement.width, height: domElement.height };
    if (!this.baseline) {
      this.baseline = result;
      if (this.active === 'pixels') this.scene.renderer.setPixelRatio(this.originalRatio * .5);
      this.restart();
      return;
    }
    const delta = result.fps - this.baseline.fps;
    const card = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = probes[this.selected!] + ' · ' + (delta >= 0 ? '+' : '') + delta.toFixed(1) + ' FPS';
    const stats = document.createElement('pre');
    stats.textContent = 'Normal\n' + describe(this.baseline) + '\n\nTest\n' + describe(result);
    card.append(title, stats);
    for (const previous of this.results.querySelectorAll('details')) previous.open = false;
    card.open = true;
    this.results.prepend(card);
    this.cancel();
  }
}
