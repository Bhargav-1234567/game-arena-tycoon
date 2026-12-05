import test from 'node:test';
import assert from 'node:assert/strict';
import { getPart } from '../../src/data/parts.ts';
import { SNAKE_LEVELS, getSnakeLevel } from '../../src/gamelab/snake/levels.ts';
import { SnakeBoard, isSnakeLevelSolvable } from '../../src/gamelab/snake/SnakeBoard.ts';

test('all 12 Snake Escape levels are non-overlapping, have valid rewards, and are solvable', () => {
  assert.equal(SNAKE_LEVELS.length, 12);
  for (const level of SNAKE_LEVELS) {
    const occupied = new Set<string>();
    for (const [r, c] of level.walls) occupied.add(`${r},${c}`);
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

test('SnakeBoard blocks invalid moves without spending a move and clears escaped snakes', () => {
  const board = new SnakeBoard(getSnakeLevel(1));
  // s1 is blocked by s2 at [1,2]
  const blocked = board.move('s1');
  assert.equal(blocked.valid, false);
  assert.equal(board.movesUsed, 0);

  // Move s2 down to exit [4,2]
  const m1 = board.move('s2');
  assert.equal(m1.valid, true);
  assert.equal(m1.escaped, true);
  assert.equal(board.movesUsed, 1);
  assert.equal(board.snakes.length, 1);

  // Now s1 can escape right to [1,4]
  const m2 = board.move('s1');
  assert.equal(m2.valid, true);
  assert.equal(m2.escaped, true);
  assert.equal(m2.status, 'won');
});


test('SnakeBoard fails the level after more than 3 collisions', () => {
  const board = new SnakeBoard(getSnakeLevel(1));
  for (let i = 1; i <= 3; i++) {
    const res = board.move('s1');
    assert.equal(res.valid, false);
    assert.equal(res.collisions, i);
    assert.equal(res.status, 'playing');
  }
  const failRes = board.move('s1');
  assert.equal(failRes.valid, false);
  assert.equal(failRes.collisions, 4);
  assert.equal(failRes.status, 'lost');
});
