import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastGameZonePower, infrastructureLoads, initialGenerators } from '../../src/systems/GameZonePower.ts';
import { electricalDemand } from '../../src/data/infrastructure.ts';
import { newInfrastructureState } from '../../src/systems/InfrastructureSystem.ts';
import { canPlaceCornerRoom, cornerRoom, UtilitySuite, utilityDepth } from '../../src/systems/UtilitySuite.ts';
import { buildGeneratorModel, generatorSlot } from '../../src/entities/GeneratorModels.ts';
import { Box3 } from 'three';

test('power forecasts distinguish nameplate, usable capacity, reserved peak and actual load', () => {
  const state = newInfrastructureState();
  const generator = {
    id: 'generator-1', kind: 'generator' as const, tier: 1, condition: 100,
    commissionedOrder: 0, position: { x: 0, z: 0 },
  };
  state.providers.push(generator);
  const loads = [
    { id: 'reception', currentKw: .5, peakKw: .5, priority: 0, commissionedOrder: 1 },
    { id: 'station', currentKw: 3.5, peakKw: 4, priority: 1, commissionedOrder: 2 },
    { id: 'decor', currentKw: 1, peakKw: 2, priority: 2, commissionedOrder: 3 },
  ];
  const online = forecastGameZonePower(state, loads);
  assert.equal(online.installedKw, 5);
  assert.equal(online.peakKw, 6.5);
  assert.equal(online.allocation.allocated, 5);
  generator.condition = 50;
  const worn = forecastGameZonePower(state, loads);
  assert.equal(worn.availableKw, 4.5);
  assert.equal(worn.allocation.allocated, 4);
  assert.equal(worn.allocation.supplied.get('decor'), 0);
  generator.condition = 0;
  assert.equal(forecastGameZonePower(state, loads).allocation.allocated, 0);
  generator.condition = 100;
  assert.equal(forecastGameZonePower(state, loads).allocation.allocated, 5);
});

test('power and server rooms follow opposite rear corners and reject blocked entrances', () => {
  const starter = { minX: -6, maxX: 13, minZ: -6, maxZ: 8 };
  const initialPower = cornerRoom(starter, 'power');
  const initialServer = cornerRoom(starter, 'server');
  assert.deepEqual(initialPower, { minX: 7, maxX: 13, minZ: -6, maxZ: -3 });
  assert.deepEqual(initialServer, { minX: -6, maxX: 0, minZ: -6, maxZ: -3 });
  const expanded = { ...starter, minX: -10, maxX: 15, minZ: -10 };
  const power = cornerRoom(expanded, 'power');
  const server = cornerRoom(expanded, 'server');
  assert.deepEqual(power, { minX: 9, maxX: 15, minZ: -10, maxZ: -7 });
  assert.deepEqual(server, { minX: -10, maxX: -4, minZ: -10, maxZ: -7 });
  assert.equal(canPlaceCornerRoom(power, expanded, []), true);
  assert.equal(canPlaceCornerRoom(server, expanded, [{ minX: -7.4, maxX: -6.6, minZ: -6.9, maxZ: -6.5 }]), false);
  assert.equal(canPlaceCornerRoom(power, expanded, [power]), false);
  const suite = new UtilitySuite();
  suite.move(initialPower);
  suite.move(power);
  assert.equal(suite.group.position.x, power.minX);
  assert.ok(suite.obstacles.every(wall => wall.minX >= power.minX && wall.maxX <= power.maxX));
});

test('generator additions grow the suite and leave a clear aisle to the power room entrance', () => {
  const bounds = { minX: -6, maxX: 13, minZ: -10, maxZ: 8 };
  const area = cornerRoom(bounds, 'power', 5);
  assert.equal(area.maxZ - area.minZ, utilityDepth(5));
  const suite = new UtilitySuite();
  suite.move(area, 5);
  const aisleX = area.minX + 3.25;
  assert.ok(suite.obstacles.filter(wall => wall.minZ > area.minZ + .2).every(wall =>
    wall.maxX <= aisleX - .34 + 1e-8 || wall.minX >= aisleX + .34 - 1e-8));
  const heights = Array.from({ length: 5 }, (_, i) => {
    const slot = generatorSlot(i);
    const model = buildGeneratorModel(i + 1, true);
    model.position.set(slot.x, 0, slot.z);
    const box = new Box3().setFromObject(model);
    assert.ok(box.min.z >= 1 && box.max.z <= utilityDepth(5) - 1);
    assert.ok(box.min.x >= 1 && box.max.x < 2.82);
    return box.max.y;
  });
  assert.ok(heights.every((height, i) => i === 0 || height > heights[i - 1]));
});

test('existing peak load is provisioned using up to five generator slots', () => {
  const state = newInfrastructureState();
  assert.equal(initialGenerators(2)[0].tier, 1);
  state.providers = initialGenerators(123);
  assert.ok(state.providers.length <= 5);
  assert.ok(forecastGameZonePower(state, []).availableKw >= 123);
  state.providers = initialGenerators(165);
  assert.equal(state.providers.length, 5);
  assert.ok(forecastGameZonePower(state, []).availableKw >= 165);
  assert.equal(initialGenerators(600).length, 5);
});

test('power previews match reservation loads and a starter generator can cover the starter equipment', () => {
  const state = newInfrastructureState();
  state.providers = initialGenerators(2);
  for (const kind of ['network', 'server', 'airConditioner'] as const) {
    state.providers.push({ id: kind, kind, tier: 1, condition: 100, position: { x: 0, z: 0 }, commissionedOrder: 0 });
  }
  const loads = infrastructureLoads(state);
  for (const kind of ['pc', 'pc', 'reception', 'arcade', 'foodVending', 'drinkVending', 'lighting', 'pump'] as const) {
    const { peak } = electricalDemand(kind);
    loads.push({ id: kind + loads.length, currentKw: peak, peakKw: peak, priority: 0, commissionedOrder: loads.length });
  }
  const forecast = forecastGameZonePower(state, loads.map(load => ({ ...load, currentKw: load.peakKw })));
  assert.ok(forecast.peakKw < forecast.availableKw);
  assert.equal(forecast.allocation.supplied.get('airConditioner'), electricalDemand('airConditioner').peak);
  assert.ok(electricalDemand('pc', 2).peak > electricalDemand('pc', 1).peak);
  state.providers.find(unit => unit.kind === 'airConditioner')!.tier = 5;
  const upgraded = [...infrastructureLoads(state), ...loads.slice(3)];
  const shortfall = forecastGameZonePower(state, upgraded.map(load => ({ ...load, currentKw: load.peakKw })));
  assert.ok(shortfall.peakKw > forecast.availableKw);
  assert.equal(shortfall.allocation.supplied.get('airConditioner'), 0);
});
