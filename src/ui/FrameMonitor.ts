import type { SceneManager } from '../game/SceneManager.ts';
import { characterStyle } from '../characters/CharacterStyle.ts';
import '../styles/frame-monitor.css';

export class FrameMonitor {
  private readonly label = document.createElement('output');
  private readonly frames: number[] = [];
  private elapsed = 0;
  private skip = true;

  constructor() {
    this.label.className = 'frame-monitor';
    this.label.setAttribute('aria-live', 'off');
    document.body.append(this.label);
    const query = new URLSearchParams(location.search).get('perf');
    let remembered = false;
    try { remembered = sessionStorage.getItem('lounge-fps') === 'on'; } catch { /* Storage disabled. */ }
    this.enable(query === null ? remembered : query === '1');
    document.addEventListener('visibilitychange', () => this.reset());
  }

  get enabled(): boolean { return !this.label.hidden; }

  enable(value: boolean): void {
    this.label.hidden = !value;
    // Max Zone reloads the game. Keep the comparison overlay for this tab.
    try { sessionStorage.setItem('lounge-fps', value ? 'on' : 'off'); } catch { /* In memory only. */ }
    this.reset();
  }

  reset(): void {
    this.frames.length = this.elapsed = 0;
    this.skip = true;
    if (this.enabled) this.label.textContent = 'Measuring FPS…';
  }

  sample(ms: number, scene: SceneManager, guests: number, zoom: number): void {
    if (!this.enabled || document.hidden) return;
    // Exclude the style swap and the first frame after a paused lounge.
    if (this.skip || ms <= 0 || ms > 2000) { this.skip = false; return; }
    this.frames.push(ms);
    this.elapsed += ms;
    if (this.elapsed < 1000) return;
    this.frames.sort((a, b) => a - b);
    const count = this.frames.length;
    const p95 = this.frames[Math.ceil(count * .95) - 1];
    const { calls, triangles } = scene.renderer.info.render;
    const style = characterStyle === 'square' ? 'Square' : 'Original';
    this.label.textContent = Math.round(1000 * count / this.elapsed) + ' FPS · ' + style + ' · ' + guests + ' guests\n' +
      'p95 ' + p95.toFixed(1) + ' ms · zoom ' + zoom.toFixed(1) + ' · Q' + scene.budget.level + '\n' +
      calls + ' calls · ' + Math.round(triangles / 1000) + 'k triangles';
    this.frames.length = this.elapsed = 0;
  }
}
