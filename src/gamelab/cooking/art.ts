import type { IngredientId } from './catalog.ts';

const CUSTOMER_PALETTES = [
  { skin: '#fcd5b5', hair: '#27272a', shirt: '#38bdf8' },
  { skin: '#e0a97d', hair: '#7c2d12', shirt: '#f43f5e' },
  { skin: '#f5cfa0', hair: '#eab308', shirt: '#a855f7' },
  { skin: '#c68642', hair: '#18181b', shirt: '#10b981' },
  { skin: '#fde2c4', hair: '#dc2626', shirt: '#f97316' },
  { skin: '#8d5524', hair: '#09090b', shirt: '#eab308' },
];

export function renderCustomerSvg(seed: number, mood: 'waiting' | 'warn' | 'ready' = 'waiting'): string {
  const pal = CUSTOMER_PALETTES[Math.abs(seed) % CUSTOMER_PALETTES.length];
  const mouth = mood === 'ready'
    ? '<path d="M25 38 Q32 45 39 38" stroke="#451a03" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
    : mood === 'warn'
      ? '<path d="M26 41 Q32 36 38 41" stroke="#451a03" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
      : '<path d="M27 39 H37" stroke="#451a03" stroke-width="2.3" stroke-linecap="round"/>';
  return `<svg class="cook-char-svg" viewBox="0 0 64 76" aria-hidden="true">
    <path d="M12 76 C12 52, 52 52, 52 76 Z" fill="${pal.shirt}"/>
    <rect x="26" y="45" width="12" height="10" rx="4" fill="${pal.skin}"/>
    <circle cx="32" cy="31" r="16" fill="${pal.skin}"/>
    <path d="M16 28 C16 12, 48 12, 48 28 C44 21, 20 21, 16 28 Z" fill="${pal.hair}"/>
    <circle cx="26" cy="31" r="2.3" fill="#18181b"/>
    <circle cx="38" cy="31" r="2.3" fill="#18181b"/>
    ${mouth}
  </svg>`;
}

export function renderIngredientSvg(id: IngredientId): string {
  const map: Record<IngredientId, string> = {
    bread: '<svg viewBox="0 0 48 48"><rect x="8" y="12" width="32" height="24" rx="7" fill="#d97706"/><rect x="12" y="16" width="24" height="16" rx="4" fill="#fde68a"/></svg>',
    bun: '<svg viewBox="0 0 48 48"><path d="M8 28 C8 12, 40 12, 40 28 Z" fill="#f59e0b"/><circle cx="19" cy="20" r="1.5" fill="#fef3c7"/><circle cx="27" cy="18" r="1.5" fill="#fef3c7"/><circle cx="31" cy="23" r="1.5" fill="#fef3c7"/><rect x="9" y="30" width="30" height="7" rx="3" fill="#d97706"/></svg>',
    patty: '<svg viewBox="0 0 48 48"><rect x="7" y="18" width="34" height="14" rx="7" fill="#7c2d12"/><path d="M13 22 L17 28 M23 21 L27 29 M33 22 L36 28" stroke="#450a0a" stroke-width="2" stroke-linecap="round"/></svg>',
    cheese: '<svg viewBox="0 0 48 48"><polygon points="8,34 40,34 36,14" fill="#facc15"/><circle cx="22" cy="27" r="2.5" fill="#ca8a04"/><circle cx="31" cy="29" r="2" fill="#ca8a04"/></svg>',
    tomato: '<svg viewBox="0 0 48 48"><circle cx="24" cy="26" r="13" fill="#ef4444"/><path d="M24 12 L20 17 M24 12 L28 17 M24 12 V18" stroke="#16a34a" stroke-width="2.5" stroke-linecap="round"/></svg>',
    onion: '<svg viewBox="0 0 48 48"><circle cx="24" cy="26" r="12" fill="#a855f7"/><circle cx="24" cy="26" r="8" fill="#e9d5ff" opacity="0.65"/><circle cx="24" cy="26" r="4" fill="#a855f7"/></svg>',
    lettuce: '<svg viewBox="0 0 48 48"><path d="M10 30 C8 18, 20 12, 24 16 C30 11, 40 18, 38 30 C32 36, 16 36, 10 30 Z" fill="#22c55e"/><path d="M16 28 Q24 20 32 28" stroke="#86efac" stroke-width="2" fill="none"/></svg>',
    potato: '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="25" rx="15" ry="11" fill="#ca8a04"/><circle cx="17" cy="22" r="1.5" fill="#713f12"/><circle cx="29" cy="27" r="1.5" fill="#713f12"/></svg>',
    salt: '<svg viewBox="0 0 48 48"><rect x="15" y="16" width="18" height="22" rx="4" fill="#e2e8f0"/><rect x="17" y="10" width="14" height="6" rx="2" fill="#64748b"/><circle cx="21" cy="13" r="1" fill="#fff"/><circle cx="27" cy="13" r="1" fill="#fff"/></svg>',
    sauce: '<svg viewBox="0 0 48 48"><rect x="16" y="18" width="16" height="22" rx="4" fill="#dc2626"/><polygon points="24,7 20,18 28,18" fill="#fca5a5"/></svg>',
  };
  return `<span class="cook-svg-icon" aria-hidden="true">${map[id]}</span>`;
}

export function renderDishSvg(recipeId: string): string {
  if (recipeId === 'french_fries') {
    return `<svg class="cook-dish-svg" viewBox="0 0 56 56" aria-hidden="true">
      <rect x="16" y="10" width="5" height="22" rx="2" fill="#facc15"/>
      <rect x="23" y="7" width="5" height="25" rx="2" fill="#fde047"/>
      <rect x="30" y="9" width="5" height="23" rx="2" fill="#facc15"/>
      <rect x="36" y="13" width="5" height="19" rx="2" fill="#eab308"/>
      <polygon points="12,26 44,26 40,48 16,48" fill="#ef4444"/>
      <rect x="21" y="33" width="14" height="8" rx="3" fill="#fef08a" opacity="0.8"/>
    </svg>`;
  }
  if (recipeId === 'veg_sandwich' || recipeId === 'special_sandwich') {
    const fill = recipeId === 'special_sandwich' ? '#a855f7' : '#ef4444';
    return `<svg class="cook-dish-svg" viewBox="0 0 56 56" aria-hidden="true">
      <polygon points="8,36 48,36 28,14" fill="#fde68a" stroke="#d97706" stroke-width="2.5"/>
      <rect x="12" y="34" width="32" height="5" rx="2" fill="#facc15"/>
      <rect x="10" y="39" width="36" height="5" rx="2" fill="${fill}"/>
      <rect x="8" y="44" width="40" height="5" rx="2" fill="#d97706"/>
    </svg>`;
  }
  const topColor = recipeId === 'veg_burger' ? '#22c55e' : '#facc15';
  return `<svg class="cook-dish-svg" viewBox="0 0 56 56" aria-hidden="true">
    <path d="M10 26 C10 11, 46 11, 46 26 Z" fill="#f59e0b"/>
    <rect x="9" y="27" width="38" height="5" rx="2.5" fill="${topColor}"/>
    <rect x="8" y="33" width="40" height="7" rx="3.5" fill="#7c2d12"/>
    <rect x="10" y="41" width="36" height="6" rx="3" fill="#d97706"/>
  </svg>`;
}
