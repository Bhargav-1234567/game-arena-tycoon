export interface TouchPreferences {
  side: 'left' | 'right';
  movement: number;
  look: number;
}

const KEY = 'gaming_zone_touch_v1';
const defaults: TouchPreferences = { side: 'right', movement: 100, look: 100 };

export function touchPreferences(value: Partial<TouchPreferences> | null): TouchPreferences {
  const percent = (n?: number) => typeof n === 'number' && Number.isFinite(n)
    ? Math.max(50, Math.min(200, Math.round(n))) : 100;
  return {
    side: value?.side === 'left' ? 'left' : 'right',
    movement: percent(value?.movement),
    look: percent(value?.look),
  };
}

function load(): TouchPreferences {
  try { return touchPreferences(JSON.parse(localStorage.getItem(KEY) ?? 'null')); }
  catch { return { ...defaults }; }
}

export const touchControls = load();
export const sideChanges = new EventTarget();

// Keep full travel at full speed. Sensitivity only changes the response in between.
export function stickResponse(distance: number, percent: number): number {
  return Math.min(1, Math.max(0, distance)) ** (100 / percent);
}

export function setTouchControls(changes: Partial<TouchPreferences>): void {
  const previous = touchControls.side;
  Object.assign(touchControls, touchPreferences({ ...touchControls, ...changes }));
  if (previous !== touchControls.side) sideChanges.dispatchEvent(new Event('change'));
  try { localStorage.setItem(KEY, JSON.stringify(touchControls)); }
  catch { /* Keep the controls usable when device storage is unavailable. */ }
}
