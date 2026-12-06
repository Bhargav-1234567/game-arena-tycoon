import test from 'node:test';
import assert from 'node:assert/strict';
import { getPart } from '../../src/data/parts.ts';
import { CITY_RUSH_MILESTONES, CityRushEngine, LANE_X } from '../../src/gamelab/cityrush/CityRushEngine.ts';

test('CityRushEngine handles 3-lane bounds, jumping, and sliding', () => {
  const engine = new CityRushEngine(42);
  assert.equal(engine.lane, 1);
  assert.equal(engine.moveLeft(), true);
  assert.equal(engine.lane, 0);
  assert.equal(engine.moveLeft(), false);
  assert.equal(engine.moveRight(), true);
  assert.equal(engine.moveRight(), true);
  assert.equal(engine.lane, 2);
  assert.equal(engine.moveRight(), false);

  assert.equal(engine.jump(), true);
  assert.equal(engine.jump(), false); // cannot double-jump
  engine.step(0.05);
  assert.ok(engine.playerY > 0);
  assert.equal(engine.slide(), true);
});

test('CityRushEngine shield absorbs a collision and collision without shield ends run', () => {
  const engine = new CityRushEngine(42);
  engine.obstacles.forEach((o) => { o.active = false; });
  engine.obstacles[0] = { id: 99, kind: 'car', lane: 1, z: -0.5, active: true };
  engine.activePowerUps.shield = 5;

  const shielded = engine.step(0.02);
  assert.equal(shielded.shieldUsed, true);
  assert.equal(shielded.gameOver, false);
  assert.equal(engine.status, 'playing');
  assert.equal(engine.activePowerUps.shield, 0);

  engine.obstacles[1] = { id: 100, kind: 'car', lane: 1, z: -0.4, active: true };
  const hit = engine.step(0.02);
  assert.equal(hit.gameOver, true);
  assert.equal(engine.status, 'gameover');
});

test('CityRushEngine collects coins with multiplier and validates milestone rewards', () => {
  const engine = new CityRushEngine(42);
  engine.obstacles.forEach((o) => { o.active = false; });
  engine.coinPool.forEach((c) => { c.active = false; });
  engine.coinPool[0] = { id: 50, lane: 1, x: LANE_X[1], y: 0.8, z: -0.3, active: true };
  engine.activePowerUps.multiplier = 5;

  const ev = engine.step(0.02);
  assert.equal(ev.coinsCollected, 2);
  assert.equal(engine.coins, 2);

  for (const m of CITY_RUSH_MILESTONES) {
    const part = getPart(m.rewardPartId);
    assert.ok(['gpu', 'cpu'].includes(part.slot));
  }
});

test('a fast simulation step cannot skip an obstacle or pickup', () => {
  const engine = new CityRushEngine(15);
  engine.obstacles.forEach((obstacle) => { obstacle.active = false; });
  engine.coinPool.forEach((coin) => { coin.active = false; });
  engine.powerUps.forEach((powerUp) => { powerUp.active = false; });
  engine.distance = 1000;
  engine.activePowerUps.boost = 2;
  Object.assign(engine.obstacles[0], { kind: 'car', lane: 1, z: -1.1, active: true });
  Object.assign(engine.coinPool[0], { lane: 1, x: 0, y: .8, z: -1.1, active: true });
  Object.assign(engine.powerUps[0], { kind: 'shield', lane: 1, z: -1.1, active: true });

  const result = engine.step(.05);
  assert.equal(engine.obstacles[0].active, false);
  assert.equal(result.coinsCollected, 1);
  assert.equal(result.powerUpCollected, 'shield');
});
