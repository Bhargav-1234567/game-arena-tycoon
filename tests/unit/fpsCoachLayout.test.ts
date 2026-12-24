import assert from 'node:assert/strict';
import test from 'node:test';
import { dockCoach, fpsArrow, fpsCompass } from '../../src/ui/FpsCoachLayout.ts';
import type { Box } from '../../src/ui/TrainingLayout.ts';

function separate(a: Box, b: Box) {
  return a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
}

function check(screen: Box, card: Box, occupied: Box[]) {
  assert.ok(card.x >= screen.x && card.y >= screen.y);
  assert.ok(card.x + card.w <= screen.x + screen.w && card.y + card.h <= screen.y + screen.h);
  for (const obstacle of occupied) assert.ok(separate(card, obstacle), JSON.stringify({ card, obstacle }));
}

for (const [width, height, inset] of [[568,320,8], [640,360,8], [740,360,26], [812,375,44],
  [844,390,47], [915,412,32], [1024,600,12], [1280,720,8]]) {
  for (const left of [true, false]) {
    test('landscape FPS guide ' + width + 'x' + height + ' with stick on ' + (left ? 'left' : 'right'), () => {
      const screen = { x: inset, y: 8, w: width - 2 * inset, h: height - 24 };
      const stick = { x: left ? inset + 24 : width - inset - 128, y: height - 155, w: 104, h: 104 };
      const hud = [
        stick, { x: width / 2 - 145, y: height - 70, w: 290, h: 56 },
        { x: width - inset - 304, y: 0, w: 304, h: 44 },
        { x: width - inset - 270, y: 48, w: 270, h: 38 },
        { x: inset, y: height - 59, w: 74, h: 40 }
      ];
      const w = Math.min(302, Math.max(234, .34 * width));
      const h = Math.min(144, screen.h * .4);
      for (const target of hud) {
        const intro = dockCoach(screen,w,h,hud,target);
        assert.ok(intro);
        check(screen, intro, hud);
      }
      let previous: Box | undefined;
      for (let step = 0; step < 11; step++) {
        for (const size of [52, width * .44]) {
          const focus = { x: inset + (screen.w - size) * step / 10, y: height * .3, w: size, h: height * .4 };
          const dock: Box | undefined = dockCoach(screen, w, h, hud, focus, previous) ??
            dockCoach(screen, 48, 40, hud, focus);
          assert.ok(dock);
          check(screen,dock,[...hud,focus]);
          const pin = fpsArrow(screen,focus,hud,dock);
          if (pin) check(screen, { x: pin.x - 18, y: pin.y - 18, w: 36, h: 36 }, [...hud,focus,dock]);
          previous = dock;
        }
      }
      for (const [x, y] of [[-100, height / 2], [width + 100, height / 2], [width / 2, height + 200]]) {
        const { focus, angle } = fpsCompass(screen, { x, y, w: 0, h: 0 }, hud);
        check(screen, focus, hud);
        assert.ok(-Math.sin(angle) * (x - width / 2) + Math.cos(angle) * (y - height / 2) > 0);
      }
    });
  }
}

test('a clear dock stays put as the player turns and collapses when the target fills the view', () => {
  const screen = { x: 8, y: 8, w: 640, h: 320 };
  const target = { x: 420, y: 108, w: 90, h: 100 };
  const a = dockCoach(screen, 240, 106, [], target);
  assert.ok(a);
  assert.equal(dockCoach(screen,240,106,[],{ ...target, x: 370 }, a), a);
  assert.equal(dockCoach(screen,240,106,[],screen), undefined);
});