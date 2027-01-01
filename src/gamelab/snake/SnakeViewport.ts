import type { SnakeLevel } from './SnakeBoard.ts';

interface Point { x: number; y: number }

export function boardSize(width: number, height: number, level: SnakeLevel, zoom: number) {
  const cell = Math.max(1, Math.min((width - 14) / level.width, (height - 14) / level.height));
  return { width: Math.floor(cell * level.width * zoom), height: Math.floor(cell * level.height * zoom) };
}

export class SnakeViewport {
  private zoom = 1;
  private center = { x: .5, y: .5 };
  private observer?: ResizeObserver;

  detach() {
    this.observer?.disconnect();
    this.observer = undefined;
  }

  reset() {
    this.zoom = 1;
    this.center = { x: .5, y: .5 };
  }

  mount(stage: HTMLElement, level: SnakeLevel) {
    const viewport = stage.querySelector<HTMLElement>('.snake-board-viewport')!;
    const svg = viewport.querySelector<SVGSVGElement>('.snake-svg-layer')!;
    const minus = stage.querySelector<HTMLButtonElement>('[data-zoom="out"]')!;
    const plus = stage.querySelector<HTMLButtonElement>('[data-zoom="in"]')!;
    const fit = stage.querySelector<HTMLButtonElement>('[data-zoom="fit"]')!;
    const pointers = new Map<number, Point>();
    let dragging = false;
    const middle = () => ({ x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 });
    const relative = (p: Point) => {
      const bounds = viewport.getBoundingClientRect();
      const board = svg.getBoundingClientRect();
      return { x: (p.x + bounds.left - board.left) / board.width, y: (p.y + bounds.top - board.top) / board.height };
    };
    const layout = (anchor = this.center, to = middle()) => {
      if (!viewport.clientWidth || !viewport.clientHeight) return;
      const size = boardSize(viewport.clientWidth, viewport.clientHeight, level, this.zoom);
      svg.setAttribute('width', String(size.width));
      svg.setAttribute('height', String(size.height));
      viewport.scrollLeft = 7 + anchor.x * size.width - to.x;
      viewport.scrollTop = 7 + anchor.y * size.height - to.y;
      this.center = relative(middle());
      minus.disabled = this.zoom <= 1;
      plus.disabled = this.zoom >= 16;
      fit.textContent = Math.round(this.zoom * 100) + '%';
    };
    const scale = (factor: number, from = middle(), to = from) => {
      const anchor = relative(from);
      this.zoom = Math.min(16, Math.max(1, this.zoom * factor));
      layout(anchor, to);
    };
    minus.onclick = () => scale(1 / 1.5);
    plus.onclick = () => scale(1.5);
    fit.onclick = () => { this.reset(); layout(); };
    const local = (e: MouseEvent) => {
      const rect = viewport.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    viewport.addEventListener('wheel', e => {
      e.preventDefault();
      e.stopPropagation();
      scale(Math.exp(-Math.sign(e.deltaY) * .2), local(e));
    }, { passive: false });
    viewport.onpointerdown = e => {
      if (e.button !== 0 || pointers.size >= 2) return;
      dragging = pointers.size > 0;
      pointers.set(e.pointerId, local(e));
      (e.target as Element).setPointerCapture(e.pointerId);
    };
    const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
    const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    viewport.onpointermove = e => {
      const old = pointers.get(e.pointerId);
      if (!old) return;
      const next = local(e);
      if (!dragging && distance(old, next) < 6) return;
      dragging = true;
      pointers.set(e.pointerId, next);
      const other = [...pointers.values()].find(p => p !== next);
      if (other) {
        scale(distance(next, other) / Math.max(1, distance(old, other)), midpoint(old, other), midpoint(next, other));
      } else {
        viewport.scrollLeft += old.x - next.x;
        viewport.scrollTop += old.y - next.y;
        this.center = relative(middle());
      }
    };
    viewport.onpointerup = viewport.onpointercancel = viewport.onlostpointercapture = e => {
      pointers.delete(e.pointerId);
    };
    viewport.addEventListener('click', e => {
      if (dragging && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
    this.observer = new ResizeObserver(() => layout());
    this.observer.observe(viewport);
    layout();
  }
}
