import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import excluded from '../../scripts/production-asset-exclusions.json' with { type: 'json' };
import { STATIONS, COOKING_ART, COOKING_LEVELS, COOKING_RECIPES, getCookingLevel, getIngredient, getRecipe, serviceStations } from '../../src/gamelab/cooking/catalog.ts';
import { CookingEngine } from '../../src/gamelab/cooking/CookingEngine.ts';
import { WorkshopSystem } from '../../src/systems/WorkshopSystem.ts';
import { appliance } from '../../src/gamelab/cooking/KitchenModels.ts';
import { counterYaw, frameAppliance } from '../../src/gamelab/cooking/CounterPlacement.ts';
import { PerspectiveCamera, Vector3 } from 'three';

const known = COOKING_RECIPES.map(recipe => recipe.id);
function single(id: string, number = 100) {
  const level = getCookingLevel(number);
  const session = { ...level.sessions[0], orders: 1, recipes: [id], maxConcurrent: 1, patienceSeconds: 90 };
  const game = new CookingEngine({ ...level, orders: 1, sessions: [session],
    features: { ...level.features, vip: false, group: false, customOrders: false } }, 12, 0, known);
  return game;
}

function play(engine: CookingEngine) {
  while (!engine.customers.length && engine.playing) engine.step(.1);
  const ticket = engine.customers[0];
  for (const job of ticket.jobs) {
    engine.selectJob(job.id);
    if (job.state === 'held') continue;
    for (const id of job.required) assert.equal(engine.addIngredient(id).valid, true);
    while (job.prep.length) assert.ok(engine.prepare().valid);
    for (const step of job.recipe.steps) {
      assert.ok(engine.startCooking(step.station).valid);
      while (job.state === 'cooking') {
        engine.step(.1);
        if (job.interaction) assert.ok(engine.interact(job.id).valid);
        assert.equal(engine.status, 'playing');
      }
      assert.ok(engine.interact(job.id).valid);
    }
  }
  assert.ok(engine.serve(ticket.id).valid);
}

test('catalog and art are complete and every individual meal, drink and combo is playable', () => {
  assert.equal(COOKING_LEVELS.length, 100);
  assert.equal(COOKING_RECIPES.length, 60);
  assert.equal(COOKING_RECIPES.filter(r => r.kind === 'drink').length, 15);
  assert.equal(COOKING_RECIPES.filter(r => r.kind === 'combo').length, 3);
  for (const file of new Set(Object.values(COOKING_ART))) {
    assert.ok(existsSync('public' + file), file);
    assert.ok(!excluded.includes(file.slice(1)), file);
  }
  for (const station of Object.values(STATIONS)) assert.ok(COOKING_ART[station.asset], station.asset);
  assert.equal(getRecipe('french_fries').id, 'fries');
  for (const recipe of COOKING_RECIPES) {
    assert.ok(COOKING_ART[recipe.readyAsset], recipe.id);
    if (recipe.legacyReadyAsset) assert.ok(COOKING_ART[recipe.legacyReadyAsset], recipe.id);
    for (const step of recipe.steps) {
      for (const key of [step.preparedAsset, step.readyAsset, step.intermediateReadyAsset, step.burntAsset, step.interaction]) {
        if (key) assert.ok(COOKING_ART[key], recipe.id + ' missing ' + key);
      }
    }
    for (const id of recipe.ingredients) assert.ok(COOKING_ART[getIngredient(id).asset]);
    const game = single(recipe.id);
    play(game);
    assert.equal(game.status, 'won', recipe.id);
    assert.equal(game.completed, 1);
  }
});

test('wrong selections, duplicate ingredients, pause, interaction and burnt recovery', () => {
  const game = single('double_burger');
  game.score = 100;
  assert.equal(game.addIngredient('bread').valid, false);
  assert.equal(game.score, 85);
  assert.equal(game.selectedIngredients.length, 0);
  const job = game.job!;
  for (const id of job.required) game.addIngredient(id);
  assert.equal(game.selectedIngredients.filter(id => id === 'patty_raw').length, 2);
  game.clearIngredients();
  assert.equal(game.score, 85);
  for (const id of job.required) game.addIngredient(id);
  assert.equal(game.startCooking('fryer').valid, false);
  assert.equal(job.state, 'prepared');
  assert.equal(game.startCooking('grill').valid, true);
  game.status = 'paused';
  game.step(.1);
  assert.equal(job.remaining, job.duration);
  game.status = 'playing';
  for (let i = 0; i < 55; i++) game.step(.1);
  assert.equal(job.interaction, 'flip');
  assert.equal(game.serve(game.selectedCustomerId!).valid, false);
  game.interact(job.id);
  for (let i = 0; i < 130; i++) game.step(.1);
  assert.equal(job.state, 'burnt');
  game.interact(job.id);
  assert.equal(job.state, 'raw');
  assert.equal(game.burnt, 1);
});

test('effects, freshness and the exact fast-serve boundary', () => {
  const game = single('fries');
  const job = game.job!;
  assert.equal(game.usePower('instant-cook'), false);
  assert.equal(game.charges.get('instant-cook'), 1);
  for (const id of job.required) game.addIngredient(id);
  game.prepare();
  game.startCooking('fryer');
  game.usePower('quick-cook');
  game.usePower('patience-freeze');
  game.step(.1);
  assert.ok(Math.abs(job.remaining - job.duration + .2) < 1e-8);
  assert.equal(game.selected!.patience, game.selected!.maxPatience);
  game.usePower('instant-cook');
  game.usePower('burn-protection');
  for (let i = 0; i < 100; i++) game.step(.1);
  assert.equal(job.state, 'ready');
  game.interact(job.id);
  game.selected!.patience = game.selected!.maxPatience / 2;
  game.selected!.vip = true;
  game.usePower('double-points');
  game.serve(game.selected!.id);
  assert.equal(game.score, Math.round(100 * 1.35 * 1.25 * 2));
  const stale = single('coffee');
  for (const id of stale.job!.required) stale.addIngredient(id);
  stale.startCooking('coffee_machine');
  stale.usePower('instant-cook');
  stale.interact(stale.job!.id);
  for (let i = 0; i < 610; i++) stale.step(.1);
  assert.equal(stale.job!.state, 'stale');
  assert.equal(stale.serve(stale.selected!.id).valid, false);
});

function simulate(level, seed) {
  const game = new CookingEngine(level, seed, 0, known);
  let ticks = 0;
  while (game.status === 'playing' || game.status === 'transition') {
    if (++ticks > 15000) throw Error('Stuck ' + level.number + ' seed ' + seed);
    if (game.status === 'transition') { game.nextService(); continue; }
    for (const job of game.jobs) {
      if (job.interaction || job.state === 'ready') game.interact(job.id);
      if (job.state === 'raw') {
        game.selectJob(job.id);
        for (const id of job.required) game.addIngredient(id);
        while (job.prep.length) game.prepare();
      }
      if (job.state === 'prepared') {
        game.selectJob(job.id);
        game.startCooking(job.recipe.steps[job.stage].station);
      }
    }
    for (const order of [...game.customers]) if (order.state === 'ready') game.serve(order.id);
    game.step(.1);
  }
  return game;
}

test('all shifts preserve their session profiles and can earn three stars', () => {
  const periods = new Map<string, number>();
  for (const level of COOKING_LEVELS) {
    periods.set(level.type, (periods.get(level.type) ?? 0) + 1);
    assert.equal(level.sessions.reduce((sum, service) => sum + service.orders, 0), level.orders);
    for (const service of level.sessions) {
      for (const id of service.recipes) {
        assert.ok(getRecipe(id).unlockShift <= level.number);
        for (const station of getRecipe(id).requiredStations) assert.ok(serviceStations(service, true).includes(station));
      }
    }
    const game = simulate(level, 47);
    assert.equal(game.stars, 3, 'Shift ' + level.number);
  }
  assert.deepEqual([...periods.values()].sort(), [10, 15, 15, 15, 15, 15, 15]);
});

test('legacy progress survives reload, rewards commit once, and failed saves are retryable', () => {
  const legacy = new WorkshopSystem();
  legacy.persist = () => true;
  for (let i = 1; i <= 8; i++) legacy.recordMiniGameResult('game_04', { completedLevel: i, sessionWon: true });
  const restored = new WorkshopSystem(legacy.state);
  restored.persist = () => false;
  assert.throws(() => restored.finishCooking(8, 1, 700, 3, ['fries']));
  assert.deepEqual(restored.state, legacy.state);
  restored.persist = () => true;
  assert.equal(restored.finishCooking(8, 1, 700, 3, ['fries'])!.firstClear, false);
  assert.equal(restored.finishCooking(9, 2, 1200, 3, [])!.firstClear, true);
  const next = new WorkshopSystem(restored.state);
  next.persist = () => true;
  assert.equal(next.finishCooking(9, 2, 1200, 3, []), undefined);
  assert.equal(next.state.miniGames!.game_04.currentLevel, 10);
  assert.equal(next.state.miniGames!.game_04.cooking!.stars.cr2_shift_008, 3);
  const lives = next.getLives().current;
  next.finishCooking(10, 3, 20, 0, []);
  next.finishCooking(10, 3, 20, 0, []);
  assert.equal(next.getLives().current, lives - 1);
});

test('appliances turn inward and stay grounded when the same camera frames a new layout', () => {
  const camera = new PerspectiveCamera(16, 1, .1, 12);
  assert.equal(counterYaw(0, 1), 0);
  for (let length = 2; length <= 12; length++) {
    for (let i = 0; i < length; i++) {
      const angle = counterYaw(i, length);
      assert.ok(Math.abs(angle + counterYaw(length - i - 1, length)) < 1e-8);
      assert.equal(Math.sign(angle), Math.sign(length - 1 - 2 * i));
    }
  }
  const model = appliance('fryer', 3);
  const vertex = new Vector3();
  for (const i of [0, 2, 4, 0]) {
    const slots = frameAppliance(camera, model, 'fryer', 3, counterYaw(i, 5));
    assert.ok(slots[0].x < slots[1].x && slots[1].x < slots[2].x);
    assert.ok(slots.every(p => p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100));
    let base = Infinity;
    for (const mesh of model.children) {
      const positions = mesh.geometry.attributes.position;
      for (let j = 0; j < positions.count; j++) {
        vertex.fromBufferAttribute(positions, j).applyMatrix4(mesh.matrixWorld).project(camera);
        assert.ok(Math.max(Math.abs(vertex.x), Math.abs(vertex.y)) < 1);
        base = Math.min(base, vertex.y);
      }
    }
    assert.ok(Math.abs(base + .88) < 1e-6);
  }
});

test('appliance geometry stays within per-model budgets', () => {
  const limits = { prep_board: 48, griddle: 1800, grill: 1600, oven: 1200, stove: 2600, wok: 4500,
    coffee_machine: 1800, soda_dispenser: 1700, juice_machine: 1700, blender: 1650, ice_dispenser: 1450,
    mocktail_station: 1950, warmer: 900, serving_counter: 48 };
  for (const [id, max] of Object.entries(limits)) {
    for (const count of STATIONS[id].capacityByLevel) {
      const model = appliance(id, count);
      let triangles = 0;
      for (const mesh of model.children) {
        triangles += mesh.geometry.attributes.position.count / 3;
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      assert.ok(triangles > 0 && triangles <= max, id + ' ' + triangles);
    }
  }
});

test('detailed fryer batches the housing and all playable baskets into six draws', () => {
  let previous = 0;
  for (const [index, budget] of [2400, 3300, 4200].entries()) {
    const fryer = appliance('fryer', index + 1);
    assert.equal(fryer.children.length, 6);
    let triangles = 0;
    for (const mesh of fryer.children) {
      assert.ok('geometry' in mesh && 'material' in mesh);
      triangles += mesh.geometry.attributes.position.count / 3;
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    assert.ok(triangles > previous && triangles <= budget, String(triangles));
    previous = triangles;
  }
});

test('tutorials pause the shift, capacity preserves prep and the third miss ends play', () => {
  const level = getCookingLevel(1);
  const game = new CookingEngine({ ...level, sessions: [{ ...level.sessions[0], recipes: ['butter_toast'],
    arrivalSeconds: .1, maxConcurrent: 2 }] });
  assert.equal(game.tutorial, 'butter_toast');
  game.step(.1);
  assert.equal(game.customers.length, 1);
  game.dismissTutorial();
  game.step(.1);
  assert.equal(game.customers.length, 2);
  for (const ticket of game.customers) {
    game.selectCustomer(ticket.id);
    for (const id of game.job!.required) game.addIngredient(id);
    assert.equal(game.startCooking('griddle').valid, ticket === game.customers[0]);
  }
  assert.equal(game.job!.state, 'prepared');
  assert.deepEqual(game.job!.picked, game.job!.required);
  for (let i = 0; i < 3; i++) {
    game.customers[0].patience = .01;
    game.step(.1);
  }
  assert.equal(game.missed, 3);
  assert.equal(game.status, 'lost');
});

test('one service cannot grant rewards before the final service, and replay diamonds are capped', () => {
  const multi = COOKING_LEVELS.find(level => level.sessions.length > 1)!;
  const game = new CookingEngine(multi, 11, 0, known);
  while (game.status === 'playing') play(game);
  assert.equal(game.status, 'transition');
  assert.equal(game.stars, 0);
  const score = game.score;
  game.nextService();
  assert.equal(game.score, score);
  assert.equal(game.sessionServed, 0);
  const system = new WorkshopSystem();
  system.persist = () => true;
  const initial = system.state.diamonds;
  for (let run = 1; run <= 7; run++) system.finishCooking(1, run, 450, 3, []);
  // First clear, five capped replay diamonds and the shared five-play bonus.
  assert.equal(system.state.diamonds - initial, getCookingLevel(1).firstClearDiamonds + 5 + 5);
  assert.equal(system.state.pass!.points, 16);
});

test('Shift 7 seed 848 keeps the kitchen live through parallel cooking, delivery and an empty queue', () => {
  const game = new CookingEngine(getCookingLevel(7), 848, 0, known);
  const kitchen = () => JSON.stringify([game.availableRecipeIds, game.ingredientIds, game.stations]);
  const baseline = kitchen();
  assert.deepEqual(game.availableRecipeIds, ['pancakes','waffles','butter_toast','coffee','tea']);
  assert.deepEqual(game.ingredientIds, ['bread','butter','sugar','milk','pancake_batter','strawberry','maple_syrup','tea_leaves','coffee_beans','water']);
  assert.deepEqual(new Set(game.stations), new Set(['prep_board','griddle','coffee_machine','serving_counter']));
  assert.equal(game.capacity('griddle'), 2);
  assert.equal(game.capacity('prep_board'), 2);
  game.step(1);
  assert.equal(game.customers.length, 2);
  game.step(4);
  assert.deepEqual(game.customers.map(t => t.recipeId), ['waffles','coffee','pancakes']);
  const [waffle, coffee, pancake] = game.customers;
  const start = (order: typeof waffle, slot: number) => {
    game.selectCustomer(order.id);
    assert.equal(kitchen(), baseline);
    const job = game.job!;
    for (const ingredient of [...game.needed]) assert.ok(game.addIngredient(ingredient).valid);
    assert.ok(game.startCooking(job.recipe.steps[0].station, slot).valid);
  };
  game.selectCustomer(pancake.id);
  game.addIngredient(pancake.jobs[0].required[0]);
  start(waffle, 0);
  game.step(4);
  assert.equal(pancake.jobs[0].picked.length, 1);
  start(pancake, 1);
  start(coffee, 0);
  assert.equal(game.jobs.filter(j => j.state === 'cooking').length, 3);
  assert.ok(game.focusRecipe('butter_toast'));
  game.addIngredient('bread');
  game.clearSelection();
  assert.equal(kitchen(), baseline);
  game.step(3);
  assert.equal(waffle.jobs[0].state, 'ready');
  assert.ok(game.interact(waffle.jobs[0].id).valid);
  assert.equal(game.deliver(coffee.id).valid, false);
  assert.ok(game.deliver(waffle.id).valid);
  assert.equal(game.score, 135);
  assert.equal(game.deliver(waffle.id).valid, false);
  assert.equal(coffee.jobs[0].state, 'cooking');
  assert.equal(pancake.jobs[0].state, 'cooking');
  game.step(3);
  for (const order of [coffee, pancake]) {
    assert.ok(game.interact(order.jobs[0].id).valid);
    assert.ok(game.deliver(order.id).valid);
  }
  assert.equal(game.customers.length, 0);
  assert.equal(kitchen(), baseline);
  assert.ok(game.focusRecipe('butter_toast'));
  assert.deepEqual(game.selectedIngredients, ['bread']);
});

test('all stable shift IDs, menus and recursive combo requirements are reachable', () => {
  const reachable = new Set<string>();
  for (const level of COOKING_LEVELS) {
    assert.equal(level.id, 'cr2_shift_' + String(level.number).padStart(3, '0'));
    for (const service of level.sessions) {
      const game = new CookingEngine({ ...level, sessions: [service] }, 11, 0, known);
      const n = level.number;
      const [min, max] = n <= 5 ? [2,3] : n <= 10 ? [4,5] : n <= 20 ? [5,6] : n <= 40 ? [6,8] :
        n <= 60 ? [8,10] : n <= 80 ? [10,12] : [12,15];
      const eligible = COOKING_RECIPES.filter(r => r.session === service.period && r.unlockShift <= n);
      assert.ok(service.recipes.length >= Math.min(eligible.length, min) && service.recipes.length <= max);
      assert.equal(new Set(service.recipes).size, service.recipes.length);
      const required = new Set(service.recipes.flatMap(id => (getRecipe(id).components ?? [id]).flatMap(key => getRecipe(key).ingredients)));
      assert.deepEqual(new Set(game.ingredientIds), required);
      assert.equal(game.ingredientIds.length, required.size);
      for (const id of service.recipes) {
        reachable.add(id);
        const recipe = getRecipe(id);
        for (const part of recipe.components ?? [id]) {
          for (const ingredient of getRecipe(part).ingredients) assert.ok(game.ingredientIds.includes(ingredient));
          for (const step of getRecipe(part).steps) assert.ok(game.stations.includes(step.station));
        }
      }
    }
  }
  assert.equal(reachable.size, 60);
});

test('a grilled patty can be prepared first and toppings added after pickup', () => {
  const game = single('veg_burger');
  const job = game.job!;
  game.addIngredient('patty');
  assert.ok(game.startCooking('grill').valid);
  assert.ok(game.usePower('instant-cook'));
  assert.equal(job.recipe.steps[0].intermediateReadyAsset, 'veggie_patty_grilled');
  game.interact(job.id);
  assert.equal(job.state, 'raw');
  assert.deepEqual(game.needed, ['bun','lettuce','tomato']);
  for (const item of game.needed) game.addIngredient(item);
  assert.ok(game.startCooking('prep_board').valid);
  game.step(3);
  game.interact(job.id);
  assert.ok(game.deliver(game.selectedCustomerId!).valid);
});

test('identical plates can be routed to a chosen customer, without duplicating food', () => {
  const level = getCookingLevel(7);
  const game = new CookingEngine({ ...level, sessions: [{ ...level.sessions[0], recipes: ['coffee'] }] }, 11, 0, known);
  game.step(1);
  const [first, second] = game.customers;
  for (const ing of game.needed) game.addIngredient(ing);
  game.startCooking('coffee_machine');
  game.step(4);
  game.interact(first.jobs[0].id);
  assert.ok(game.deliver(second.id).valid);
  assert.equal(first.jobs[0].state, 'raw');
  assert.equal(game.completed, 1);
  assert.equal(game.jobs.filter(job => job.state === 'held').length, 0);
});

test('partial delivery frees one plate and awards points only on the final line', () => {
  const game = new CookingEngine(getCookingLevel(7), 134, 0, known);
  const ticket = game.customers[0];
  assert.equal(ticket.jobs.length, 2);
  for (const job of ticket.jobs) {
    game.selectJob(job.id);
    for (const item of game.needed) game.addIngredient(item);
    assert.ok(game.startCooking(job.recipe.steps[0].station).valid);
    game.step(job.duration);
    assert.ok(game.interact(job.id).valid);
    assert.ok(game.deliver(ticket.id).valid);
    if (job === ticket.jobs[0]) {
      assert.equal(game.completed, 0);
      assert.equal(game.score, 0);
      assert.equal(job.plate, undefined);
      assert.ok(job.served);
    }
  }
  assert.equal(game.completed, 1);
  assert.ok(game.score > 0);
});

test('multi-item queues leave room for the last component of a combo', () => {
  for (const [shift, seed] of [[34, 2], [51, 24], [56, 76], [57, 86]]) {
    const game = simulate(getCookingLevel(shift), seed);
    assert.equal(game.missed, 0);
    assert.equal(game.stars, 3);
  }
});

test('live guests have distinct identities even when the same name is drawn twice', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const game = new CookingEngine(getCookingLevel(90), seed, 0, known);
    game.step(10);
    const names = game.customers.map(c => c.name);
    assert.equal(names.length, 5);
    assert.equal(new Set(names).size, names.length);
  }
});

test('a missed order leaves other heat slots and unassigned prep untouched', () => {
  const game = new CookingEngine(getCookingLevel(7), 848, 0, known);
  game.step(5);
  const [waffle, coffee] = game.customers;
  for (const order of [waffle, coffee]) {
    game.selectCustomer(order.id);
    for (const id of game.needed) game.addIngredient(id);
    game.startCooking(order.jobs[0].recipe.steps[0].station);
  }
  game.focusRecipe('butter_toast');
  game.addIngredient('bread');
  waffle.patience = .01;
  game.step(.2);
  assert.equal(game.missed, 1);
  assert.deepEqual(game.selectedIngredients, ['bread']);
  assert.equal(coffee.jobs[0].state, 'cooking');
  assert.equal(coffee.jobs[0].slot, 0);
  assert.ok(!game.jobs.includes(waffle.jobs[0]));
});

test('combos require all component plates and rescue consumes only one charge', () => {
  const game = single('burger_combo');
  assert.equal(game.usePower('rescue-ticket'), false);
  game.step(1);
  assert.ok(game.usePower('rescue-ticket'));
  assert.equal(game.selected!.patience, game.selected!.maxPatience);
  assert.equal(game.charges.get('rescue-ticket'), 0);
  const ticket = game.selected!;
  const drink = ticket.jobs.find(job => job.recipe.id === 'cola')!;
  game.selectJob(drink.id);
  for (const item of game.needed) game.addIngredient(item);
  game.startCooking('soda_dispenser');
  game.step(drink.duration);
  game.interact(drink.id);
  game.deliver(ticket.id);
  assert.ok(!drink.served);
  assert.equal(game.completed, 0);
  assert.equal(game.score, 0);
  play(game);
  assert.equal(game.completed, 1);
});
