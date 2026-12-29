export type SnakeDirection = 'up' | 'down' | 'left' | 'right';
export type SnakeDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master' | 'extreme';
export type SnakeColor = 'emerald' | 'cyan' | 'amber' | 'violet' | 'rose' | 'sky';
export type SnakeCell = [number, number];

export interface SnakeSpec {
  id: string;
  color: SnakeColor;
  direction: SnakeDirection;
  /** Ordered from head to tail. */
  cells: SnakeCell[];
}

export interface SnakeLevel {
  number: number;
  name: string;
  difficulty: SnakeDifficulty;
  width: number;
  height: number;
  maxMoves: number;
  snakes: SnakeSpec[];
  rewardPartId: string;
  rewardDiamonds: number;
}

export const SNAKE_STEPS: Record<SnakeDirection, SnakeCell> = {
  up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1],
};
export const MAX_SNAKE_COLLISIONS = 3;

export class SnakeBoard {
  public readonly level: SnakeLevel;
  public snakes: SnakeSpec[];
  public escapedIds: string[] = [];
  public movesUsed = 0;
  public collisions = 0;
  public status: 'playing' | 'won' | 'lost' = 'playing';
  private readonly occupied = new Map<number, string>();

  constructor(level: SnakeLevel) {
    this.level = level;
    this.snakes = [...level.snakes];
    for (const snake of this.snakes) {
      for (const [row, col] of snake.cells) this.occupied.set(row * level.width + col, snake.id);
    }
  }

  previewMove(snakeId: string): { valid: boolean; steps: number; escapes: boolean } {
    const snake = this.snakes.find((entry) => entry.id === snakeId);
    if (!snake || this.status !== 'playing') return { valid: false, steps: 0, escapes: false };
    const { width, height } = this.level;
    const [dr, dc] = SNAKE_STEPS[snake.direction];
    let [row, col] = snake.cells[0];
    let steps = 0;
    while (true) {
      row += dr;
      col += dc;
      if (row < 0 || row >= height || col < 0 || col >= width) return { valid: true, steps: steps + 1, escapes: true };
      const occupant = this.occupied.get(row * width + col);
      if (occupant && occupant !== snakeId) return { valid: false, steps, escapes: false };
      steps++;
    }
  }

  move(snakeId: string) {
    const preview = this.previewMove(snakeId);
    const snake = this.snakes.find((entry) => entry.id === snakeId);
    if (!snake || this.status !== 'playing') {
      return { valid: false, escaped: false, message: 'This snake is no longer on the board.', status: this.status };
    }
    if (!preview.valid) {
      this.collisions++;
      if (this.collisions > MAX_SNAKE_COLLISIONS) this.status = 'lost';
      return {
        valid: false, escaped: false, status: this.status,
        message: this.status === 'lost' ? 'Too many collisions! Level failed.'
          : `Blocked by another snake · ${this.collisions}/${MAX_SNAKE_COLLISIONS} collisions`,
      };
    }
    this.movesUsed++;
    this.escapedIds.push(snakeId);
    this.snakes = this.snakes.filter((entry) => entry !== snake);
    for (const [row, col] of snake.cells) this.occupied.delete(row * this.level.width + col);
    if (!this.snakes.length) this.status = 'won';
    return { valid: true, escaped: true, status: this.status, message: this.status === 'won' ? 'All snakes escaped!' : 'Snake escaped!' };
  }
}

/** Removing a snake only opens paths, so any clear snake is safe to remove first. */
export function isSnakeLevelSolvable(level: SnakeLevel): boolean {
  const board = new SnakeBoard(level);
  while (board.snakes.length) {
    const next = board.snakes.find((snake) => board.previewMove(snake.id).escapes);
    if (!next) return false;
    board.move(next.id);
  }
  return true;
}
