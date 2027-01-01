export interface Box { x: number; y: number; w: number; h: number }

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

function overlap(a: Box, b: Box) {
  return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
}

// The card stays inside the usable viewport. The focus can be on the HUD outside it.
export function placeCoach(bounds: Box, width: number, height: number, focus?: Box, avoid?: Box) {
  const right = bounds.x + bounds.w - width;
  const bottom = bounds.y + bounds.h - height;
  const fit = (x: number, y: number): Box => ({
    x: clamp(x, bounds.x, right), y: clamp(y, bounds.y, bottom), w: width, h: height
  });
  const cx = focus ? focus.x + (focus.w - width) / 2 : bounds.x + (bounds.w - width) / 2;
  if (!focus) return fit(cx, bounds.y);
  const cy = focus.y + (focus.h - height) / 2;
  const gap = 18;
  const side = [fit(focus.x + focus.w + gap, cy), fit(focus.x - width - gap, cy)];
  const vertical = [fit(cx, focus.y + focus.h + gap), fit(cx, focus.y - height - gap)];
  const choices = bounds.w > bounds.h ? [...side, ...vertical] : [...vertical, ...side];
  choices.push(fit(bounds.x, bounds.y), fit(right, bounds.y), fit(bounds.x, bottom), fit(right, bottom));
  const score = (b: Box) => overlap(b, focus) * 100 + (avoid ? overlap(b, avoid) : 0) +
    Math.hypot(cx - b.x, cy - b.y) * .01;
  // Prefer a fully clear placement before comparing distances.
  return choices.find(b => !overlap(b, focus) && (!avoid || !overlap(b, avoid))) ??
    choices.reduce((best, b) => score(b) < score(best) ? b : best);
}

export function frameTarget(bounds: Box, target: Box) {
  const x = target.x + target.w / 2;
  const y = target.y + target.h / 2;
  const off = x < bounds.x || y < bounds.y || x > bounds.x + bounds.w || y > bounds.y + bounds.h;
  const w = off ? 32 : Math.min(target.w, bounds.w);
  const h = off ? 32 : Math.min(target.h, bounds.h);
  const focus = { x: clamp(x - w / 2, bounds.x, bounds.x + bounds.w - w),
    y: clamp(y - h / 2, bounds.y, bounds.y + bounds.h - h), w, h };
  const angle = off ? Math.atan2(y - focus.y - h / 2, x - focus.x - w / 2) - Math.PI / 2 : 0;
  return { focus, off, angle };
}