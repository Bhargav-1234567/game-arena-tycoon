import { SNAKE_STEPS } from './SnakeBoard.ts';
import type { SnakeCell, SnakeColor, SnakeDirection, SnakeLevel } from './SnakeBoard.ts';

type Shape = 'heart' | 'kite' | 'oval' | 'wing' | 'drop' | 'crest' | 'vault' | 'cross' | 'shield' | 'ring' | 'fort';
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
  ['Storm Drop', 'drop', 16, 16, 30],
  ['Crown of Coils', 'crest', 16, 16, 32],
];

const DIRECTIONS = Object.keys(SNAKE_STEPS) as SnakeDirection[];
const COLORS: SnakeColor[] = ['emerald', 'cyan', 'amber', 'violet', 'rose', 'sky'];
const BANDS = [
  { name: 'easy', first: 1, last: 10, sizes: [12,16], counts: [15,30] },
  { name: 'medium', first: 11, last: 25, sizes: [16,22], counts: [30,55] },
  { name: 'hard', first: 26, last: 45, sizes: [22,30], counts: [55,90] },
  { name: 'expert', first: 46, last: 65, sizes: [30,38], counts: [90,140] },
  { name: 'master', first: 66, last: 85, sizes: [38,48], counts: [140,220] },
  { name: 'extreme', first: 86, last: 100, sizes: [48,60], counts: [220,350] },
] as const;
const patterns: Shape[] = ['shield', 'oval', 'cross', 'vault', 'heart', 'fort', 'ring', 'wing', 'drop', 'kite'];
const themes = ['Moss', 'Coral', 'Quartz', 'Amber', 'Orchid', 'Glacier', 'Twilight', 'Lunar', 'Solar', 'Obsidian'];
const names = ['Shield', 'Orbit', 'Crossing', 'Vault', 'Heart', 'Fortress', 'Halo', 'Wings', 'Cascade', 'Diamond'];

for (let number = 13; number <= 100; number++) {
  const band = BANDS.find(b => number <= b.last)!;
  const fraction = (number - band.first) / (band.last - band.first);
  const interpolate = ([a,b]: readonly number[]) => Math.round(a + (b - a) * fraction);
  const size = interpolate(band.sizes);
  const index = (number - 1) % patterns.length;
  const shape = number === 100 ? 'vault' : patterns[index];
  const name = number === 100 ? 'Obsidian Labyrinth' : themes[Math.floor((number - 1) / 10)] + ' ' + names[index];
  STAGES.push([name, shape, size, size, interpolate(band.counts)]);
}
const REWARDS = ['ram', 'ssd', 'cooling'];

function insideShape(shape: Shape, x: number, y: number): boolean {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  switch (shape) {
    case 'vault': return x ** 6 + y ** 6 < 1;
    case 'cross': return ax < .64 || ay < .64;
    case 'shield': return y < 1 - .48 * ax ** 3 && ax + ay < 1.8;
    case 'ring': return x ** 4 + y ** 4 < 1 && x*x + y*y > .088;
    case 'fort': return ax + ay < 1.73 && !(ax < .18 && ay > .73);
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

// Peel paths from the exposed edges of the mask. Every head has an open
// lane when picked, so placement order itself is a valid solution.
function denseSnakes(shape: Shape, size: number, count: number, seed: number) {
  const random = seededRandom(seed);
  const stride = size + 2;
  const mask = new Uint8Array(stride * stride);
  const offsets = [-stride, stride, -1, 1];
  // Broaden narrow silhouettes on late boards to keep their playable area dense.
  const narrow = shape === 'kite' || shape === 'drop' || shape === 'wing';
  const inset = narrow ? 1 - Math.max(0, size - 24) * .006 : 1;
  let remaining = 0;
  for (let r = 1; r <= size; r++) for (let c = 1; c <= size; c++) {
    if (!insideShape(shape, inset * ((2*c-1)/size-1), inset * ((2*r-1)/size-1))) continue;
    mask[r * stride + c] = 1;
    remaining++;
  }
  const snakes: SnakeLevel['snakes'] = [];
  const edges = DIRECTIONS.flatMap((direction, i) => Array.from({ length: size }, (_, line) => ({
    direction, step: -offsets[i],
    start: [stride + line + 1, size * stride + line + 1, (line+1)*stride+1, (line+1)*stride+size][i],
    depth: 0,
  })));
  while (snakes.length < count) {
    let best: typeof edges[number] | undefined;
    let highest = -Infinity;
    for (const edge of edges) {
      while (edge.depth < size && !mask[edge.start]) {
        edge.start += edge.step;
        edge.depth++;
      }
      if (edge.depth >= size || !mask[edge.start + edge.step]) continue;
      const weight = random() * size * .45 - edge.depth;
      if (weight > highest) { highest = weight; best = edge; }
    }
    if (!best) break;
    const path = [best.start, best.start + best.step];
    for (const cell of path) mask[cell] = 0;
    const left = count - snakes.length;
    const lengthFactor = (size < 24 ? .64 : .72) + random() * .55;
    const target = Math.min(28, Math.max(2, Math.round(remaining / left * lengthFactor)));
    while (path.length < target && remaining - path.length > (left - 1) * 2) {
      const tail = path[path.length - 1];
      let next = 0;
      let score = -Infinity;
      for (const offset of offsets) {
        const cell = tail + offset;
        if (!mask[cell]) continue;
        const neighbors = offsets.reduce((total, delta) => total + mask[cell + delta], 0);
        const turn = offset !== tail - path[path.length - 2];
        const value = random() * 2 - neighbors + (turn ? .45 : 0);
        if (value > score) { score = value; next = cell; }
      }
      if (!next) break;
      path.push(next);
      mask[next] = 0;
    }
    remaining -= path.length;
    const cells: SnakeCell[] = path.map(cell => [Math.floor(cell / stride) - 1, cell % stride - 1]);
    snakes.push({ id: 's' + (snakes.length + 1), direction: best.direction, cells,
      color: COLORS[(snakes.length + seed) % COLORS.length] });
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
  const band = BANDS.findIndex(b => number <= b.last);
  const tier = number <= 12 ? Math.floor((number - 1) / 3) : Math.min(3, band);
  const snakes = number <= 10 ? buildSnakes(shape, width, height, count, number * 971)
    : denseSnakes(shape, width, count, number * 971);
  const level: SnakeLevel = { number, name, difficulty: BANDS[band].name, width, height, snakes,
    maxMoves: snakes.length, rewardPartId: `${REWARDS[(number - 1) % 3]}_t${tier + 1}`, rewardDiamonds: tier + 3 };
  levels.set(number, level);
  return level;
}
