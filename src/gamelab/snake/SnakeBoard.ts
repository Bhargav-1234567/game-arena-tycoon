export type SnakeDirection = 'up' | 'down' | 'left' | 'right';
export type SnakeDifficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type SnakeColor = 'emerald' | 'cyan' | 'amber' | 'violet' | 'rose' | 'sky';

export interface SnakeSpec {
  id: string;
  color: SnakeColor;
  direction: SnakeDirection;
  /** Ordered from head (index 0) to tail (last index) as [row, col]. */
  cells: [number, number][];
}

export interface SnakeExit {
  row: number;
  col: number;
  direction?: SnakeDirection;
}

export interface SnakeLevel {
  number: number;
  name: string;
  difficulty: SnakeDifficulty;
  width: number;
  height: number;
  maxMoves: number;
  walls: [number, number][];
  exits: SnakeExit[];
  snakes: SnakeSpec[];
  rewardPartId: string;
  rewardDiamonds: number;
}

export interface SnakeMovePreview {
  valid: boolean;
  steps: number;
  escapes: boolean;
  blockedBy?: 'wall' | 'snake' | 'edge';
}

export interface SnakeMoveResult {
  valid: boolean;
  escaped: boolean;
  steps: number;
  collisions: number;
  message: string;
  status: 'playing' | 'won' | 'lost';
}

const DELTAS: Record<SnakeDirection, [number, number]> = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

const keyOf = (row: number, col: number): string => `${row},${col}`;

export const MAX_SNAKE_COLLISIONS = 3;

/** Deterministic grid-based Snake Escape engine. */
export class SnakeBoard {
  public readonly level: SnakeLevel;
  public snakes: SnakeSpec[];
  public escapedIds: string[] = [];
  public movesUsed = 0;
  public collisions = 0;
  public status: 'playing' | 'won' | 'lost' = 'playing';
  private wallSet: Set<string>;
  private exitMap: Map<string, SnakeExit>;

  constructor(level: SnakeLevel) {
    this.level = level;
    this.snakes = structuredClone(level.snakes);
    this.wallSet = new Set(level.walls.map(([r, c]) => keyOf(r, c)));
    this.exitMap = new Map(level.exits.map((e) => [keyOf(e.row, e.col), e]));
  }

  private occupiedByOtherSnake(row: number, col: number, ignoreId: string): boolean {
    return this.snakes.some(
      (s) => s.id !== ignoreId && s.cells.some(([r, c]) => r === row && c === col)
    );
  }

  private inside(row: number, col: number): boolean {
    return row >= 0 && row < this.level.height && col >= 0 && col < this.level.width;
  }

  previewMove(snakeId: string): SnakeMovePreview {
    const snake = this.snakes.find((s) => s.id === snakeId);
    if (!snake || this.status !== 'playing') {
      return { valid: false, steps: 0, escapes: false };
    }
    const [dr, dc] = DELTAS[snake.direction];
    let [r, c] = snake.cells[0];
    let steps = 0;

    while (true) {
      const nr = r + dr;
      const nc = c + dc;
      if (!this.inside(nr, nc)) {
        return steps > 0
          ? { valid: true, steps, escapes: false }
          : { valid: false, steps: 0, escapes: false, blockedBy: 'edge' };
      }
      const k = keyOf(nr, nc);
      if (this.wallSet.has(k)) {
        return steps > 0
          ? { valid: true, steps, escapes: false }
          : { valid: false, steps: 0, escapes: false, blockedBy: 'wall' };
      }
      if (this.occupiedByOtherSnake(nr, nc, snake.id)) {
        return steps > 0
          ? { valid: true, steps, escapes: false }
          : { valid: false, steps: 0, escapes: false, blockedBy: 'snake' };
      }
      steps++;
      r = nr;
      c = nc;
      const exit = this.exitMap.get(k);
      if (exit && (!exit.direction || exit.direction === snake.direction)) {
        return { valid: true, steps, escapes: true };
      }
    }
  }

  move(snakeId: string): SnakeMoveResult {
    if (this.status !== 'playing') {
      return { valid: false, escaped: false, steps: 0, collisions: this.collisions, message: 'Level already finished.', status: this.status };
    }
    const snake = this.snakes.find((s) => s.id === snakeId);
    if (!snake) {
      return { valid: false, escaped: false, steps: 0, collisions: this.collisions, message: 'Snake not found.', status: this.status };
    }
    const preview = this.previewMove(snakeId);
    if (!preview.valid) {
      this.collisions++;
      if (this.collisions > MAX_SNAKE_COLLISIONS) {
        this.status = 'lost';
        return {
          valid: false,
          escaped: false,
          steps: 0,
          collisions: this.collisions,
          message: 'Too many collisions! Level failed.',
          status: this.status,
        };
      }
      const reason = preview.blockedBy === 'wall'
        ? 'Blocked by wall.'
        : preview.blockedBy === 'snake'
          ? 'Blocked by another snake.'
          : 'No path forward.';
      return { valid: false, escaped: false, steps: 0, collisions: this.collisions, message: `${reason} (Collision ${this.collisions}/${MAX_SNAKE_COLLISIONS})`, status: this.status };
    }

    this.movesUsed++;
    if (preview.escapes) {
      this.snakes = this.snakes.filter((s) => s.id !== snakeId);
      this.escapedIds.push(snakeId);
      if (this.snakes.length === 0) {
        this.status = 'won';
      } else if (this.movesUsed >= this.level.maxMoves) {
        this.status = 'lost';
      }
      return {
        valid: true,
        escaped: true,
        steps: preview.steps,
        collisions: this.collisions,
        message: this.status === 'won' ? 'All snakes escaped!' : 'Snake escaped!',
        status: this.status,
      };
    }

    // Advance snake body along its path by `preview.steps`
    const [dr, dc] = DELTAS[snake.direction];
    for (let step = 0; step < preview.steps; step++) {
      const [hr, hc] = snake.cells[0];
      snake.cells.unshift([hr + dr, hc + dc]);
      snake.cells.pop();
    }

    if (this.movesUsed >= this.level.maxMoves) {
      this.status = 'lost';
    }
    return {
      valid: true,
      escaped: false,
      steps: preview.steps,
      collisions: this.collisions,
      message: 'Snake moved.',
      status: this.status,
    };
  }
}

/** BFS solver to verify a level is solvable within maxMoves. */
export function isSnakeLevelSolvable(level: SnakeLevel): boolean {
  const initial = new SnakeBoard(level);
  const encode = (board: SnakeBoard): string =>
    board.snakes.map((s) => `${s.id}:${s.cells[0][0]},${s.cells[0][1]}`).join('|');

  const queue: { snakes: SnakeSpec[]; moves: number }[] = [{ snakes: structuredClone(initial.snakes), moves: 0 }];
  const visited = new Set<string>([encode(initial)]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.snakes.length === 0) return true;
    if (current.moves >= level.maxMoves) continue;

    for (const snake of current.snakes) {
      const sim = new SnakeBoard(level);
      sim.snakes = structuredClone(current.snakes);
      sim.movesUsed = current.moves;
      const res = sim.move(snake.id);
      if (!res.valid) continue;
      if (sim.status === 'won') return true;
      if (sim.status === 'lost') continue;
      const sig = encode(sim);
      if (!visited.has(sig)) {
        visited.add(sig);
        queue.push({ snakes: sim.snakes, moves: sim.movesUsed });
      }
    }
  }
  return false;
}
