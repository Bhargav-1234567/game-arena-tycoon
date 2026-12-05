import test from 'node:test';
import assert from 'node:assert/strict';
import { getPart } from '../../src/data/parts.ts';
import { COOKING_LEVELS, getCookingLevel, getIngredient, getRecipe } from '../../src/gamelab/cooking/catalog.ts';
import { CookingEngine } from '../../src/gamelab/cooking/CookingEngine.ts';

test('all 8 Cooking Rush levels, recipes, and rewards are valid', () => {
  assert.equal(COOKING_LEVELS.length, 8);
  for (const level of COOKING_LEVELS) {
    for (const rId of level.recipes) {
      const recipe = getRecipe(rId);
      assert.ok(recipe.ingredients.length >= 2);
      for (const ingId of recipe.ingredients) getIngredient(ingId);
    }
    const part = getPart(level.rewardPartId);
    assert.ok(['psu', 'cooling', 'ssd'].includes(part.slot));
  }
});

test('CookingEngine validates ingredients, cooks, serves, and wins shift', () => {
  const level = { ...getCookingLevel(1), targetOrders: 1, recipes: ['french_fries'] };
  const engine = new CookingEngine(level, 10);
  const cust = engine.customers[0];
  assert.ok(cust);

  // Wrong ingredient fails
  engine.toggleIngredient('bread');
  assert.equal(engine.startCooking().valid, false);
  engine.clearIngredients();

  // Exact ingredients start cooking
  engine.toggleIngredient('potato');
  engine.toggleIngredient('salt');
  assert.equal(engine.startCooking().valid, true);
  assert.equal(cust.state, 'cooking');

  // Cannot serve before ready
  assert.equal(engine.serve(cust.id).valid, false);

  // Advance prep timer to completion
  for (let i = 0; i < 20; i++) engine.step(0.1);
  assert.equal(cust.state, 'ready');

  assert.equal(engine.serve(cust.id).valid, true);
  assert.equal(engine.status, 'won');
  assert.equal(engine.completed, 1);
  assert.equal(engine.satisfaction, 100);
});

test('CookingEngine freezes when paused and fails when missed > maxMissed', () => {
  const level = { ...getCookingLevel(1), maxMissed: 0, patienceSeconds: 1.0, maxConcurrent: 1 };
  const engine = new CookingEngine(level, 5);
  engine.status = 'paused';
  engine.step(0.5);
  assert.equal(engine.customers[0].patience, 1.0);

  engine.status = 'playing';
  for (let i = 0; i < 12; i++) engine.step(0.1);
  assert.equal(engine.missed, 1);
  assert.equal(engine.status, 'lost');
});
