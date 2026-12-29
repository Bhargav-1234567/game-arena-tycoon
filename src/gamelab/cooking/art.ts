import { COOKING_ART, getIngredient, getRecipe } from './catalog.ts';

export function foodArt(key: string, alt = ''): string {
  return `<img class="cr-art" src="${COOKING_ART[key]}" alt="${alt}" draggable="false">`;
}

export function renderIngredientArt(id: string): string {
  return foodArt(getIngredient(id).asset);
}

export function renderDishArt(id: string): string {
  const recipe = getRecipe(id);
  return foodArt(recipe.legacyReadyAsset ?? recipe.readyAsset);
}
