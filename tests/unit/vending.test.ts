import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, PlaneGeometry } from 'three';
import { buildFacilityModel } from '../../src/entities/FacilityModels.ts';
import { FacilityEntity } from '../../src/entities/FacilityEntity.ts';
import { vendingStockOnLoad } from '../../src/data/vending.ts';

test('snack signs clear the cabinet header at every tier', () => {
  for (let tier = 1; tier <= 5; tier++) {
    const meshes = buildFacilityModel('builtin:facility-food-' + tier).children.filter(m => m instanceof Mesh);
    const sign = meshes.find(m => m.geometry instanceof PlaneGeometry);
    assert.ok(sign);
    const header = meshes.find(m => m !== sign && m.position.x === 0 && Math.abs(m.position.y - sign.position.y) < .08);
    assert.ok(header);
    header.geometry.computeBoundingBox();
    assert.ok(sign.position.z > header.position.z + header.geometry.boundingBox.max.z + .003);
  }
});

test('legacy stock migrates without adding units and saved empty machines stay empty', () => {
  assert.equal(vendingStockOnLoad(1, 0), 4);
  assert.equal(vendingStockOnLoad(4, 7), 3);
  assert.equal(vendingStockOnLoad(5, 0, 0), 0);
});

test('food works without water while drinks consume water and stock exactly once', () => {
  const food = new FacilityEntity('food', 'vending', 0, 0, 0, 1, 'food');
  const drink = new FacilityEntity('drink', 'vending', 0, 0);
  food.waterAvailable = drink.waterAvailable = false;
  assert.equal(drink.reserve('guest'), false);
  assert.equal(food.reserve('guest'), true);
  food.inUse = true;
  assert.equal(food.completeUse('guest'), 12);
  assert.equal(food.completeUse('guest'), 0);
  assert.equal(food.stock, 19);
  drink.waterAvailable = true;
  assert.equal(drink.reserve('guest'), true);
  drink.inUse = true;
  let draws = 0;
  drink.drawDrinkWater = () => { draws++; return draws > 1; };
  assert.equal(drink.completeUse('guest'), 0);
  assert.equal(drink.stock, 20);
  assert.ok(drink.completeUse('guest') > 0);
  assert.equal(drink.completeUse('guest'), 0);
  assert.equal(draws, 2);
});

test('failed supply payment leaves stock intact and a partial refill adds only paid units', () => {
  const food = new FacilityEntity('food', 'vending', 0, 0, 0, 1, 'food');
  food.salesSinceRefill = 20;
  assert.equal(food.restock(5, () => false), false);
  assert.equal(food.stock, 0);
  assert.equal(food.restock(5, cost => cost === 4), true);
  assert.equal(food.stock, 2);
});

test('high-tier snacks draw a whole serving once and request a refill when only partial stock remains', () => {
  const food = new FacilityEntity('food', 'vending', 0, 0, 0, 3, 'food');
  food.salesSinceRefill = food.capacity - 4;
  assert.equal(food.servingsAvailable, 1);
  assert.equal(food.reserve('guest'), true);
  food.inUse = true;
  assert.equal(food.completeUse('guest'), 22);
  assert.equal(food.completeUse('guest'), 0);
  assert.equal(food.stock, 1);
  food.release('guest');
  assert.equal(food.needsRestock, true);
  assert.equal(food.reserve('other'), false);
  assert.ok(food.restock(4, amount => amount === 4));
  assert.equal(food.stock, 3);
  assert.equal(food.reserve('other'), true);
});
