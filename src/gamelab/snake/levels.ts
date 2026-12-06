import { SNAKE_STEPS } from './SnakeBoard.ts';
import type { SnakeCell, SnakeColor, SnakeDirection, SnakeLevel } from './SnakeBoard.ts';

type Shape = 'heart' | 'kite' | 'oval' | 'wing' | 'drop' | 'crest';
const STAGES: [string, Shape, number, number, number][] = [
  ['Heart Knot', 'heart', 12, 12, 18],
  ['Sky Kite', 'kite', 12, 12, 19],
  ['River Bend', 'oval', 13, 10, 21],
  ['Night Wings', 'wing', 14, 11, 23],
  ['Rain Drop', 'drop', 12, 14, 24],
  ['Forest Crest', 'crest', 14, 13, 26],
  ['Wild Heart', 'heart', 15, 15, 30],
  ['Sapphire Kite', 'kite', 15, 15, 30],
  ['Copper Coil', 'oval', 16, 13, 34],
  ['Ember Wings', 'wing', 17, 14, 36],
  ['Storm Drop', 'drop', 15, 17, 37],
  ['Crown of Coils', 'crest', 17, 16, 42],
];

const DIRECTIONS = Object.keys(SNAKE_STEPS) as SnakeDirection[];
const COLORS: SnakeColor[] = ['emerald', 'cyan', 'amber', 'violet', 'rose', 'sky'];
const DIFFICULTIES = ['easy', 'medium', 'hard', 'expert'] as const;
const REWARDS = ['ram', 'ssd', 'cooling'];

function insideShape(shape: Shape, x: number, y: number): boolean {
  const ax = Math.abs(x);
  switch (shape) {
    case 'heart': {
      const hy = -.98 * y + .16;
      return (x * x + hy * hy - .76) ** 3 - x * x * hy ** 3 <= 0;
    }
    case 'kite': return ax + Math.abs(y + .08) * .92 < 1.06;
    case 'oval': return x * x + y * y < .97;
    case 'wing': return (ax - .38) ** 2 * 2.6 + (y + ax * .42) ** 2 * 1.45 < .76;
    case 'drop': return ax < (y < -.14 ? (y + 1) * .85 : Math.sqrt(Math.max(0, .86 - (y - .16) ** 2)) * .94) && y < .86;
    case 'crest': return y > -.72 + .65 * Math.cos(x * 8) && y < 1.05 - ax * .62 && ax < .95;
  }
}

function seededRandom(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function buildSnakes(shape: Shape, width: number, height: number, count: number, seed: number) {
  const random = seededRandom(seed);
  const mask = new Set<number>();
  for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
    if (insideShape(shape, (2 * col + 1) / width - 1, (2 * row + 1) / height - 1)) mask.add(row * width + col);
  }
  const occupied = new Set<number>();
  const lanes = new Map<number, number>();
  const snakes: SnakeLevel['snakes'] = [];
  const inBoard = (row: number, col: number) => row >= 0 && row < height && col >= 0 && col < width;
  const free = (row: number, col: number) => inBoard(row, col) && mask.has(row * width + col) && !occupied.has(row * width + col);

  // Each snake can escape when placed. Later snakes can cross its lane, so reversing placement is a solution.
  for (let index = 0; index < count; index++) {
    let best: { cells: SnakeCell[]; direction: SnakeDirection; ray: Set<number>; score: number } | undefined;
    for (const head of mask) {
      const row = Math.floor(head / width), col = head % width;
      if (occupied.has(head)) continue;
      for (const direction of DIRECTIONS) {
        const [dr, dc] = SNAKE_STEPS[direction];
        if (!free(row - dr, col - dc)) continue;
        const ray = new Set<number>();
        for (let r = row + dr, c = col + dc; inBoard(r, c); r += dr, c += dc) ray.add(r * width + c);
        if ([...ray].some((cell) => occupied.has(cell))) continue;
        const cells: SnakeCell[] = [[row, col], [row - dr, col - dc]];
        const used = new Set(cells.map(([r, c]) => r * width + c));
        const target = 2 + Math.floor(random() * 5);
        while (cells.length < target) {
          const [r, c] = cells[cells.length - 1];
          const options = DIRECTIONS.map((dir): SnakeCell => [r + SNAKE_STEPS[dir][0], c + SNAKE_STEPS[dir][1]])
            .filter(([nr, nc]) => free(nr, nc) && !used.has(nr * width + nc) && !ray.has(nr * width + nc));
          if (!options.length) break;
          const next = options[Math.floor(random() * options.length)];
          cells.push(next);
          used.add(next[0] * width + next[1]);
        }
        const crossings = [...used].reduce((total, cell) => total + (lanes.get(cell) ?? 0), 0);
        // Fill the core early, before outer snakes close the lanes into it.
        const coreDistance = cells.reduce((sum, [r, c]) =>
          sum + Math.hypot((2 * r + 1) / height - 1, (2 * c + 1) / width - 1), 0) / cells.length;
        const corePenalty = coreDistance * 10 * (1 - index / count);
        const score = Math.min(4, crossings) * .85 + cells.length * .78 + random() * 2 - corePenalty;
        if (!best || score > best.score) best = { cells, direction, ray, score };
      }
    }
    if (!best) break;
    for (const [row, col] of best.cells) occupied.add(row * width + col);
    for (const cell of best.ray) lanes.set(cell, (lanes.get(cell) ?? 0) + 1);
    snakes.push({ id: `s${index + 1}`, color: COLORS[(index + seed) % COLORS.length], direction: best.direction, cells: best.cells });
  }
  return snakes;
}

const levels = new Map<number, SnakeLevel>();
export const SNAKE_LEVELS = STAGES.map(([name], index) => ({ number: index + 1, name }));

export function getSnakeLevel(number: number): SnakeLevel {
  const cached = levels.get(number);
  if (cached) return cached;
  const stage = STAGES[number - 1];
  if (!stage) throw new Error('Unknown Snake Escape level.');
  const [name, shape, width, height, count] = stage;
  const tier = Math.floor((number - 1) / 3);
  const snakes = buildSnakes(shape, width, height, count, number * 971);
  const level: SnakeLevel = { number, name, difficulty: DIFFICULTIES[tier], width, height, snakes,
    maxMoves: snakes.length, rewardPartId: `${REWARDS[(number - 1) % 3]}_t${tier + 1}`, rewardDiamonds: tier + 3 };
  levels.set(number, level);
  return level;
}
