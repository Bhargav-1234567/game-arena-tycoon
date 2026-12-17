import test from 'node:test';
import assert from 'node:assert/strict';
import { RenderBudget } from '../../src/systems/RenderBudget.ts';

test('quality ignores isolated stalls, drops under sustained load and recovers within device limits', () => {
  const budget = new RenderBudget(1, 3);
  const frames = (n: number, ms: number) => {
    for (let i = 0; i < n; i++) budget.sample(ms);
  };
  frames(25, 40);
  frames(10, 1000);
  assert.equal(budget.level, 1);
  frames(25, 40);
  assert.equal(budget.level, 0);
  frames(500, 16);
  assert.equal(budget.ratio, 2);
  frames(900, 16);
  assert.equal(budget.level, 1);
});

test('scene resolution stays fixed across all effects tiers and recovery', () => {
  for (const display of [1, 1.5, 2, 3]) {
    const budget = new RenderBudget(3, display);
    for (const ms of [40, 16]) {
      for (let i = 0; i < 2000; i++) {
        budget.sample(ms);
        assert.equal(budget.ratio, Math.min(display, 2));
      }
      assert.equal(budget.level, ms === 40 ? 0 : 3);
    }
  }
});
