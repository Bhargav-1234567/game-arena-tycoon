import test from 'node:test';
import assert from 'node:assert/strict';
import { frameTarget, placeCoach, type Box } from '../../src/ui/TrainingLayout.ts';

function separate(a: Box, b: Box) {
  return a.x + a.w <= b.x || a.y + a.h <= b.y || a.x >= b.x + b.w || a.y >= b.y + b.h;
}

test('portrait, landscape and desktop cards stay within safe areas across a tour', () => {
  for (const [w,h,width,height] of [[304, 438, 304, 174], [762, 246, 340, 150], [1350, 640, 396, 210]]) {
    const safe = { x: 18, y: 60, w, h };
    for (const fx of [0, .1, .5, .9, 1]) {
      for (const fy of [0, .1, .5, .9, 1]) {
        const { focus } = frameTarget(safe, { x: 18 + fx * w - 28, y: 60 + fy * h - 24, w: 56, h: 48 });
        const card = placeCoach(safe,width,height,focus);
        assert.ok(card.x >= safe.x && card.x + width <= safe.x + safe.w);
        assert.ok(card.y >= safe.y && card.y + height <= safe.y + safe.h);
        if (h >= 2 * height + focus.h || w >= 2 * width + focus.w) assert.ok(separate(card,focus));
      }
    }
  }
});

test('the coach avoids either joystick when guiding a nearby action', () => {
  const screen = { x: 10, y: 36, w: 880, h: 320 };
  const target = { x: 420, y: 230, w: 60, h: 64 };
  for (const x of [60,730]) {
    const stick = { x, y: 195, w: 120, h: 120 };
    const card = placeCoach(screen, 320, 142, target, stick);
    assert.ok(separate(card, target));
    assert.ok(separate(card, stick));
  }
});

test('off-screen arrows stay in bounds and point toward the target', () => {
  const screen = { x: 8, y: 8, w: 360, h: 612 };
  for (const [x,y] of [[-120,240],[600,240],[165,-100],[140,850]]) {
    const { focus, off, angle } = frameTarget(screen, { x, y, w: 0, h: 0 });
    assert.ok(off);
    assert.ok(focus.x >= 8 && focus.x + focus.w <= 368 && focus.y >= 8 && focus.y + focus.h <= 620);
    assert.ok(-Math.sin(angle) * (x - focus.x - 16) + Math.cos(angle) * (y - focus.y - 16) > 0);
  }
});