import type { SnakeDirection, SnakeSpec } from './SnakeBoard.ts';

type Point = [number, number];
const VECTOR: Record<SnakeDirection, Point> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const ANGLE: Record<SnakeDirection, number> = { right: 0, down: 90, left: 180, up: 270 };
const SKINS = {
  emerald: ['#209a64', '#a6ed9d', '#143e31'],
  cyan: ['#238da6', '#a6eff2', '#164457'],
  amber: ['#d88839', '#ffe899', '#6b362a'],
  violet: ['#8b65ca', '#dcc2fb', '#412d64'],
  rose: ['#cc5b69', '#ffc1a9', '#682d46'],
  sky: ['#4c7fc6', '#b3deff', '#243b70'],
};

const center = (row: number, col: number): Point => [col * 100 + 50, row * 100 + 50];
const pair = ([x, y]: Point): string => `${Math.round(x)},${Math.round(y)}`;

export function createSnakeMotion(snake: SnakeSpec, steps: number) {
  const trail = snake.cells.map(([row, col]) => center(row, col)).reverse();
  const length = trail.length - 1;
  const [x, y] = trail[length];
  const [dx, dy] = VECTOR[snake.direction];
  for (let step = 1; step <= Math.ceil(steps); step++) trail.push([x + dx * step * 100, y + dy * step * 100]);
  const sample = (offset: number): Point => {
    const index = Math.floor(offset);
    const start = trail[index], next = trail[index + 1] ?? start;
    const t = offset - index;
    return [start[0] + (next[0] - start[0]) * t, start[1] + (next[1] - start[1]) * t];
  };
  return (distance: number) => {
    const end = distance + length;
    const head = sample(end);
    const points = [sample(distance)];
    for (let index = Math.floor(distance) + 1; index < end; index++) points.push(trail[index]);
    points.push(head);
    // Preserve rounded bends while the tail and head traverse different cells.
    let path = `M${pair(points[0])}`;
    for (let index = 1; index < points.length - 1; index++) {
      const [bx, by] = points[index];
      const [ax, ay] = points[index - 1], [cx, cy] = points[index + 1];
      const before = Math.min(1, 22 / (Math.hypot(ax - bx, ay - by) || 1));
      const after = Math.min(1, 22 / (Math.hypot(cx - bx, cy - by) || 1));
      path += ` L${pair([bx + (ax - bx) * before, by + (ay - by) * before])}
        Q${pair(points[index])} ${pair([bx + (cx - bx) * after, by + (cy - by) * after])}`;
    }
    return { path: path + ` L${pair(head)}`, head: `translate(${pair(head)}) rotate(${ANGLE[snake.direction]})` };
  };
}

export function renderSnake(snake: SnakeSpec, blocked: boolean): string {
  const { path, head } = createSnakeMotion(snake, 0)(0);
  const [body, light, dark] = SKINS[snake.color];
  return `<g class="snake-figure ${blocked ? 'snake-figure-blocked' : ''}" data-snake-svg="${snake.id}">
    <path data-snake-body d="${path}" fill="none" stroke="${dark}" stroke-width="62" stroke-linecap="round"/>
    <path data-snake-body d="${path}" fill="none" stroke="${body}" stroke-width="52" stroke-linecap="round"/>
    <path data-snake-body d="${path}" fill="none" stroke="${light}" stroke-opacity=".7" stroke-width="12" stroke-dasharray="3 21" stroke-linecap="round"/>
    <g data-snake-head transform="${head}">
      <path d="M-32 0C-32-24-16-34 10-32 34-30 45-16 45 0S34 30 10 32C-16 34-32 24-32 0Z"
        fill="${body}" stroke="${dark}" stroke-width="5"/>
      <path d="M-21-15Q3-30 24-18" fill="none" opacity=".6" stroke="${light}" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="15" cy="-15" rx="7" ry="8" fill="#fff3d8"/><ellipse cx="15" cy="15" rx="7" ry="8" fill="#fff3d8"/>
      <ellipse cx="18" cy="-15" rx="3" ry="5" fill="#152826"/><ellipse cx="18" cy="15" rx="3" ry="5" fill="#152826"/>
      <circle cx="35" cy="-5" r="2.4" fill="${dark}"/><circle cx="35" cy="5" r="2.4" fill="${dark}"/>
    </g>
  </g>`;
}
