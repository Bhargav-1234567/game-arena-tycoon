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
    <path d="M3 76 C3 53, 19 49, 32 49 S61 54, 61 76Z" fill="${pal.shirt}"/>
    <path d="M12 75V64m40 11V64" stroke="#271f35" stroke-opacity=".2" stroke-width="2" fill="none"/>
    <path d="M23 53q9 10 18 0" stroke="#fff" stroke-opacity=".38" stroke-width="2" fill="none"/>
    <rect x="26" y="45" width="12" height="10" rx="4" fill="${pal.skin}"/>
    <circle cx="16" cy="34" r="4" fill="${pal.skin}"/><circle cx="48" cy="34" r="4" fill="${pal.skin}"/>
    <path d="M16 29q0-15 16-15t16 15v6q-1 16-16 16T16 35Z" fill="${pal.skin}"/>
    <path d="M31 33q-3 5 1 5" fill="none" stroke="#7b4734" stroke-opacity=".48" stroke-linecap="round"/>
    <ellipse cx="21" cy="37" rx="3.5" ry="2" fill="#d66b65" opacity=".42"/><ellipse cx="43" cy="37" rx="3.5" ry="2" fill="#d66b65" opacity=".42"/>
    <path d="${seed % 3 === 0 ? 'M15 32C9 19 16 8 29 9C43 4 53 15 50 33L44 25L33 19Q25 30 15 32Z' : seed % 3 === 1 ? 'M14 33Q8 12 25 10Q32 4 39 11Q54 15 49 34L44 25Q27 26 23 18L20 26Z' : 'M14 32Q7 22 16 13Q23 5 30 10Q37 4 43 12Q55 14 49 33L43 24Q29 29 23 21L19 28Z'}" fill="${pal.hair}"/>
    <circle cx="26" cy="31" r="2.3" fill="#18181b"/>
    <circle cx="38" cy="31" r="2.3" fill="#18181b"/>
    ${mouth}
  </svg>`;
}

const INGREDIENT_SPRITES: Record<IngredientId, number> = {
  bread: 0, bun: 1, patty: 2, cheese: 3,
  tomato: 4, onion: 5, lettuce: 6, potato: 7,
  salt: 8, sauce: 9,
};

const DISH_SPRITES: Record<string, number> = {
  french_fries: 10,
  veg_sandwich: 11,
  cheese_burger: 12,
  veg_burger: 13,
  special_sandwich: 14,
};

function renderFoodSprite(index: number, variant: 'ingredient' | 'dish'): string {
  const x = (index % 4) * 100 / 3;
  const y = Math.floor(index / 4) * 100 / 3;
  return `<span class="cook-food-sprite cook-food-${variant}" style="background-position:${x}% ${y}%" aria-hidden="true"></span>`;
}

export function renderIngredientArt(id: IngredientId): string {
  return renderFoodSprite(INGREDIENT_SPRITES[id], 'ingredient');
}

export function renderDishArt(recipeId: string): string {
  return renderFoodSprite(DISH_SPRITES[recipeId] ?? DISH_SPRITES.cheese_burger, 'dish');
}
