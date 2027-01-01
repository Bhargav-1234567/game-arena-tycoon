import test from 'node:test';
import assert from 'node:assert/strict';
import { stickResponse, touchPreferences } from '../../src/services/TouchControls.ts';

test('touch settings default to right-handed and validate stored values', () => {
  assert.deepEqual(touchPreferences(null), { side: 'right', movement: 100, look: 100 });
  assert.deepEqual(touchPreferences({ side: 'left', movement: 22, look: 300 }),
    { side: 'left', movement: 50, look: 200 });
  assert.equal(touchPreferences({ look: NaN }).look, 100);
});

test('joystick response changes small movements and preserves full travel and rest', () => {
  for (const setting of [50, 100, 200]) {
    assert.equal(stickResponse(0, setting), 0);
    assert.equal(stickResponse(1, setting), 1);
    assert.equal(stickResponse(1.5, setting), 1);
  }
  assert.equal(stickResponse(.5, 100), .5);
  assert.ok(stickResponse(.5, 50) < .5);
  assert.ok(stickResponse(.5, 200) > .5);
});
