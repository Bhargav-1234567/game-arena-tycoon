import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { CityRunner } from '../../src/gamelab/cityrush/CityRunner.ts';
import { getPart } from '../../src/data/parts.ts';
import { CITY_RUSH_CONFIG, CITY_RUSH_MILESTONES, CityRushEngine, LANE_X, districtIndex } from '../../src/gamelab/cityrush/CityRushEngine.ts';

test('the runner clears the road in a slide and tucks its legs during a jump', () => {
  const runner = new CityRunner();
  const engine = new CityRushEngine(42);
  const bounds = new Box3();
  const tick = () => {
    engine.step(.016);
    runner.update(engine, .016, false);
    bounds.setFromObject(runner, true);
    assert.ok(bounds.min.y >= -.001);
  };
  for (let frame = 0; frame < 60; frame++) tick();
  assert.ok(bounds.max.y > 1.7);
  engine.slide();
  for (let frame = 0; frame < 40; frame++) {
    tick();
    if (engine.slideTimer > .13 && engine.slideTimer < .55) assert.ok(bounds.max.y < 1.08);
  }
  engine.jump();
  for (let frame = 0; frame < 55; frame++) {
    tick();
    if (engine.velocityY > 3 && engine.playerY > 1) assert.ok(bounds.min.y > .1);
  }
  assert.equal(engine.isJumping, false);
  assert.ok(bounds.max.y > 1.7);
});

test('districts follow existing milestone boundaries and loop after 2500m', () => {
  assert.equal(districtIndex(0), 0);
  for (const [index, milestone] of CITY_RUSH_MILESTONES.entries()) {
    assert.equal(districtIndex(milestone.distance - .01), index);
    assert.equal(districtIndex(milestone.distance), (index + 1) % 7);
  }
  assert.equal(districtIndex(2650), 1);
});

test('boost suspends freeze and pausing preserves all active power timers', () => {
  const engine = new CityRushEngine(1);
  engine.activePowerUps.freeze = 5;
  engine.activePowerUps.boost = .1;
  engine.step(.05);
  assert.equal(engine.activePowerUps.freeze, 5);
  assert.ok(engine.speed > CITY_RUSH_CONFIG.baseSpeed);
  engine.status = 'paused';
  engine.step(.05);
  assert.equal(engine.activePowerUps.boost, .05);
  engine.status = 'playing';
  engine.step(.05);
  assert.ok(engine.speed < CITY_RUSH_CONFIG.baseSpeed);
  assert.ok(engine.activePowerUps.freeze < 5);
});

test('a slide scores once across multiple collision frames and a shield resets the combo', () => {
  const engine = new CityRushEngine(1);
  engine.obstacles.forEach(o => { o.active = false; });
  Object.assign(engine.obstacles[0], { kind: 'pipe', lane: 1, z: -1, active: true });
  engine.slide();
  for (let i = 0; i < 10; i++) engine.step(.02);
  assert.equal(engine.combo, 1);
  assert.equal(engine.score, Math.floor(engine.distance * 1.5) + 50);
  engine.activePowerUps.shield = 2;
  Object.assign(engine.obstacles[1], { kind: 'truck', lane: 1, z: -1, active: true });
  engine.step(.02);
  assert.equal(engine.combo, 0);
  assert.equal(engine.bestCombo, 1);
});

test('the coin route can be followed through every district with no power-ups', () => {
  for (let seed = 1; seed <= 24; seed++) {
    const engine = new CityRushEngine(seed);
    while (engine.distance < 3000 && engine.status === 'playing') {
      for (const power of engine.powerUps) power.active = false;
      const next = engine.coinPool.filter(c => c.active && c.trail !== undefined && c.z < 0 && c.z > -16)
        .sort((a, b) => b.z - a.z)[0];
      if (next && next.lane !== engine.lane) {
        if (next.lane < engine.lane) engine.moveLeft();
        else engine.moveRight();
      }
      engine.step(.025);
    }
    assert.ok(engine.distance >= 3000, 'Seed ' + seed + ' stopped at ' + engine.distance);
  }
});

test('power-ups refresh without stacking and a mystery pickup grants one timed effect', () => {
  const engine = new CityRushEngine(2);
  engine.obstacles.forEach(o => { o.active = false; });
  engine.powerUps.forEach(p => { p.active = false; });
  for (const kind of Object.keys(CITY_RUSH_CONFIG.powerUpDurations) as (keyof typeof engine.activePowerUps)[]) {
    engine.activePowerUps[kind] = 1;
    Object.assign(engine.powerUps[0], { kind, lane: 1, z: -1, active: true });
    assert.equal(engine.step(.03).powerUpCollected, kind);
    assert.equal(engine.activePowerUps[kind], CITY_RUSH_CONFIG.powerUpDurations[kind]);
    engine.activePowerUps[kind] = 0;
  }
  Object.assign(engine.powerUps[0], { kind: 'mystery', lane: 1, z: -1, active: true });
  const effect = engine.step(.03).powerUpCollected;
  assert.ok(effect);
  assert.equal(engine.activePowerUps[effect], CITY_RUSH_CONFIG.powerUpDurations[effect]);
  assert.equal(Object.values(engine.activePowerUps).filter(t => t > 0).length, 1);
});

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
