import type { SceneManager } from '../game/SceneManager.ts';
import '../styles/frame-monitor.css';

export class FrameMonitor {
  private readonly label = document.createElement('output');
  private readonly frames: number[] = [];
  private elapsed = 0;

  constructor() {
    this.label.className = 'frame-monitor';
    document.body.append(this.label);
  }

  sample(ms: number, scene: SceneManager, guests: number): void {
    if (ms <= 0 || ms > 2000) return;
    this.frames.push(ms);
    this.elapsed += ms;
    if (this.elapsed < 1000) return;
    this.frames.sort((a, b) => a - b);
    const count = this.frames.length;
    const p95 = this.frames[Math.ceil(count * .95) - 1];
    const { calls, triangles } = scene.renderer.info.render;
    this.label.textContent = Math.round(1000 * count / this.elapsed) + ' FPS | p95 ' + p95.toFixed(1) +
      ' ms | ' + guests + ' guests | Q' + scene.budget.level + ' | ' + calls + ' calls | ' + triangles + ' tris';
    this.frames.length = this.elapsed = 0;
  }
}
