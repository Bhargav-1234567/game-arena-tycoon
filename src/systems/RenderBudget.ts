export class RenderBudget {
  level: number;
  private elapsed = 0;
  private frames = 0;
  private fastWindows = 0;
  private slowWindows = 0;

  readonly ratio: number;

  constructor(ceiling: number, displayRatio: number) {
    // Keep scene detail independent of frame pressure, including after a resize.
    this.ratio = Math.min(2, Math.max(1, displayRatio));
    this.level = this.ceiling = ceiling;
  }

  private readonly ceiling: number;

  get reducedEffects(): boolean { return this.level <= 1; }

  sample(ms: number): boolean {
    if (ms <= 0 || ms > 500) return false;
    this.elapsed += ms;
    this.frames++;
    if (this.elapsed < 1000) return false;
    const avg = this.elapsed / this.frames;
    this.elapsed = this.frames = 0;
    this.slowWindows = avg > 29 ? this.slowWindows + 1 : 0;
    this.fastWindows = avg < 19 ? this.fastWindows + 1 : 0;
    const before = this.level;
    if (this.slowWindows >= 2 && this.level > 0) this.level--;
    if (this.fastWindows >= 10 && this.level < this.ceiling) this.level++;
    if (before === this.level) return false;
    this.fastWindows = this.slowWindows = 0;
    return true;
  }
}
