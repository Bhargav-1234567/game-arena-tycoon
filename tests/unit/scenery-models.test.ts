import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { BUILDABLE_ITEMS } from '../../src/data/assets.ts';
import { FACILITY_LAYOUTS } from '../../src/data/facility-layout.ts';
import { buildWallModel } from '../../src/entities/BuildWallModel.ts';
import { buildLoungeScenery, buildStreetModel } from '../../src/entities/SceneryModels.ts';

test('sofas respect seat and navigation footprints at all four levels', () => {
  FACILITY_LAYOUTS.sofa.forEach(({ halfWidth, halfDepth, seat }, index) => {
    const model = buildLoungeScenery('sofa-' + (index + 1));
    const bounds = new Box3().setFromObject(model);
    assert.ok(bounds.containsPoint(new Vector3(...seat!)));
    assert.ok(Math.abs(bounds.min.y) < .001);
    assert.ok(bounds.min.x >= -halfWidth - .001 && bounds.max.x <= halfWidth + .001);
    assert.ok(bounds.min.z >= -halfDepth - .001 && bounds.max.z <= halfDepth + .001);
  });
});

test('decor and saved building catalog entries resolve without imported models', () => {
  for (const item of BUILDABLE_ITEMS) {
    assert.ok(item.modelPath.startsWith('builtin:'), item.id);
    if (item.modelPath.startsWith('builtin:building:')) assert.ok(buildWallModel(item)?.children.length, item.id);
    if (item.modelPath.startsWith('builtin:lounge:')) {
      assert.ok(buildLoungeScenery(item.modelPath.slice('builtin:lounge:'.length)).children.length, item.id);
    }
  }
});

test('neighborhood and runner templates have finite dimensions and clone independently', () => {
  for (const name of ['Building Green', 'Brown Building', 'Building Red', 'Bicycle', 'Bus',
    'Car', 'Sports Car', 'SUV', 'Police Car', 'Tree', 'Traffic Light', 'Cone', 'Barricade'] as const) {
    const model = buildStreetModel(name);
    const clone = model.clone();
    clone.position.x = 10;
    assert.equal(model.position.x, 0);
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    assert.ok(size.toArray().every(n => Number.isFinite(n) && n > 0), name);
  }
});
