import type { Box } from './TrainingLayout.ts';

function clear(a: Box, b: Box, gap = 5) {
  return a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y;
}

function inside(b: Box, r: Box) {
  return b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.y + b.h <= r.y + r.h;
}

// Dock to an edge. Keep the previous dock until a control or the target needs that space.
export function dockCoach(screen: Box, width: number, height: number, controls: readonly Box[],
  target?: Box, previous?: Box): Box | undefined {
  const fits = (box: Box) => inside(box, screen) && (!target || clear(box, target, 7)) &&
    controls.every(r => clear(box, r));
  if (previous && previous.w === width && previous.h === height && fits(previous)) return previous;
  const left = screen.x;
  const right = screen.x + screen.w - width;
  const top = screen.y;
  const bottom = screen.y + screen.h - height;
  if (right < left || bottom < top) return;
  const xs = target && target.x + target.w / 2 < left + screen.w / 2 ? [right, left] : [left, right];
  const ys = [top, ...controls.map(r => r.y + r.h + 6), bottom];
  if (target) ys.push(target.y + target.h + 8, target.y - height - 8);
  ys.sort((a, b) => a - b);
  for (const y of ys) {
    for (const x of xs) {
      const box = { x, y, w: width, h: height };
      if (fits(box)) return box;
    }
  }
  // Wide HUD rows sometimes leave space between the two bottom controls.
  for (const x of [left + (screen.w - width) / 2, ...controls.map(r => r.x + r.w + 6)]) {
    for (const y of [top, bottom]) {
      const box = { x, y, w: width, h: height };
      if (fits(box)) return box;
    }
  }
}

// A pointer must never cover the button it asks the player to tap.
export function fpsArrow(screen: Box, focus: Box, controls: readonly Box[], coach?: Box) {
  const x = focus.x + focus.w / 2, y = focus.y + focus.h / 2;
  for (const [cx, cy, angle] of [
    [x, focus.y - 23, 0], [x, focus.y + focus.h + 23, Math.PI],
    [focus.x - 23, y, -Math.PI / 2], [focus.x + focus.w + 23, y, Math.PI / 2]
  ]) {
    const arrow = { x: cx - 18, y: cy - 18, w: 36, h: 36 };
    if (inside(arrow, screen) && (!coach || clear(coach, arrow, 1)) &&
        controls.every(r => clear(arrow, r, 0))) return { x: cx, y: cy, angle };
  }
}

// Use an inset compass for destinations outside the camera, away from the HUD and thumbs.
export function fpsCompass(screen: Box, target: Box, controls: readonly Box[]) {
  const cx = screen.x + screen.w / 2, cy = screen.y + screen.h / 2;
  const angle = Math.atan2(target.y + target.h / 2 - cy, target.x + target.w / 2 - cx);
  for (const scale of [.72, .54, .36, .18, 0]) {
    const x = cx + Math.cos(angle) * screen.w / 2 * scale;
    const y = cy + Math.sin(angle) * screen.h / 2 * scale;
    const focus = { x: x - 18, y: y - 18, w: 36, h: 36 };
    if (!scale || controls.every(r => clear(focus, r))) return { focus, angle: angle - Math.PI / 2 };
  }
  throw new Error('Missing compass origin');
}