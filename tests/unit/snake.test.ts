import { createSnakeMotion } from '../../src/gamelab/snake/SnakeVisual.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { getPart } from '../../src/data/parts.ts';
import { SNAKE_LEVELS, getSnakeLevel } from '../../src/gamelab/snake/levels.ts';
import { SnakeBoard, isSnakeLevelSolvable } from '../../src/gamelab/snake/SnakeBoard.ts';

test('all 12 Snake Escape levels are non-overlapping, have valid rewards, and are solvable', () => {
  assert.equal(SNAKE_LEVELS.length, 12);
  for (const { number } of SNAKE_LEVELS) {
    const level = getSnakeLevel(number);
    assert.ok(level.snakes.length >= 12);
    const occupied = new Set<string>();
    for (const snake of level.snakes) {
      for (const [r, c] of snake.cells) {
        assert.ok(r >= 0 && r < level.height && c >= 0 && c < level.width, `Level ${level.number} out of bounds`);
        const k = `${r},${c}`;
        assert.equal(occupied.has(k), false, `Level ${level.number} overlap at ${k}`);
        occupied.add(k);
      }
    }
    const part = getPart(level.rewardPartId);
    assert.ok(['ram', 'ssd', 'cooling'].includes(part.slot), `Unexpected reward slot ${part.slot}`);
    assert.equal(isSnakeLevelSolvable(level), true, `Level ${level.number} (${level.name}) is not solvable within ${level.maxMoves} moves`);
  }
});

test('a distant blocker cancels the whole move and an open lane reaches the board edge', () => {
  const level = getSnakeLevel(1);
  const board = new SnakeBoard({ ...level, snakes: [
    { id: 'moving', color: 'cyan', direction: 'right', cells: [[1, 1], [1, 0]] },
    { id: 'blocker', color: 'rose', direction: 'down', cells: [[1, 4], [0, 4]] },
  ] });
  const original = structuredClone(board.snakes);
  assert.deepEqual(board.previewMove('moving'), { valid: false, steps: 2, escapes: false });
  assert.equal(board.move('moving').valid, false);
  assert.deepEqual(board.snakes, original);
  assert.equal(board.movesUsed, 0);
  assert.equal(board.collisions, 1);
  assert.equal(board.move('blocker').escaped, true);
  assert.equal(board.previewMove('moving').steps, level.width - 1);
  assert.equal(board.move('moving').status, 'won');
});

test('four blocked attempts end the level', () => {
  const board = new SnakeBoard(getSnakeLevel(1));
  const blocked = board.snakes.find((snake) => !board.previewMove(snake.id).valid)!;
  for (let count = 1; count <= 3; count++) {
    assert.equal(board.move(blocked.id).status, 'playing');
    assert.equal(board.collisions, count);
  }
  assert.equal(board.move(blocked.id).status, 'lost');
  assert.equal(board.collisions, 4);
});

test('a moving snake follows its previous bend as its head advances', () => {
  const motion = createSnakeMotion({ id: 'bend', color: 'emerald', direction: 'right', cells: [[2, 2], [2, 1], [1, 1]] }, 2);
  const halfway = motion(0.5);
  assert.match(halfway.path, /^M150,200/);
  assert.match(halfway.path, /Q150,250/);
  assert.equal(halfway.head, 'translate(300,250) rotate(0)');
  assert.match(motion(2).path, /^M250,250/);
});
