import ingredients from './data/ingredients.json' with { type: 'json' };
import recipes from './data/recipes.json' with { type: 'json' };
import shifts from './data/shifts.json' with { type: 'json' };
import stations from './data/stations.json' with { type: 'json' };
import powers from './data/powerups.json' with { type: 'json' };
import artwork from './data/art.json' with { type: 'json' };

export type IngredientId = string;
export type Period = 'morning' | 'afternoon' | 'evening';
export type StationId = keyof typeof stations;
export interface RecipeStep {
  station: StationId;
  mechanic: string;
  durationSeconds: number;
  preparedAsset: string;
  intermediateReadyAsset?: string;
  readyAsset: string;
  burntAsset: string | null;
  readyGraceSeconds: number | null;
  interaction: 'flip' | 'stir' | null;
}
export interface RecipeDef {
  id: string;
  name: string;
  kind: 'food' | 'drink' | 'combo';
  session: Period;
  unlockShift: number;
  ingredients: IngredientId[];
  steps: RecipeStep[];
  components?: string[];
  readyAsset: string;
  legacyReadyAsset?: string;
  basePoints: number;
  requiredStations: StationId[];
  prepActions: { action: string; requiredFromShift?: number; ingredients?: string[] }[];
}
export interface Service {
  period: Period;
  orders: number;
  recipes: string[];
  stations: StationId[];
  seed: number;
  arrivalSeconds: number;
  patienceSeconds: number;
  maxConcurrent: number;
  mandatoryTutorials: string[];
}
export interface CookingLevel {
  id: string;
  number: number;
  type: string;
  seed: number;
  orders: number;
  maxMisses: number;
  scoreTarget: number;
  star3Objective: { type: string; target?: number };
  sessions: Service[];
  stationLevel: number;
  features: Record<'flipStirRequired' | 'overcook' | 'freshness' | 'vip' | 'group' | 'customOrders' | 'rushHour' | 'advancePrep', boolean>;
  firstClearDiamonds: number;
  replayDiamonds: number;
}
export const STATIONS = stations;
export const POWERUPS: readonly { id: string; duration?: number; unlock: number; multiplier?: number }[] = powers;

export const COOKING_INGREDIENTS = ingredients;
export const COOKING_ART: Readonly<Record<string, string>> = artwork;

// Keep the five existing recipes' ingredient counts. New recipes use the pack's exact multisets.
const legacyIngredients: Record<string, string[]> = {
  fries: ['potato', 'salt'],
  veg_sandwich: ['bread', 'tomato', 'cheese'],
  cheese_burger: ['bun', 'patty', 'cheese', 'sauce'],
  veg_burger: ['bun', 'patty', 'lettuce', 'tomato'],
  special_sandwich: ['bread', 'cheese', 'onion', 'sauce']
};

export const COOKING_RECIPES: RecipeDef[] = recipes.map(recipe => ({
  ...recipe,
  // Introduce a second evening drink with the first evening service.
  unlockShift: recipe.id === 'mango_juice' ? 41 : recipe.id === 'lassi' ? 42 : recipe.unlockShift,
  ingredients: legacyIngredients[recipe.id] ?? Object.entries(recipe.ingredients)
    .flatMap(([id, count]) => Array<string>(Number(count)).fill(id))
})) as RecipeDef[];

const recipeById = new Map(COOKING_RECIPES.map(recipe => [recipe.id, recipe]));
const ingredientById = new Map(ingredients.map(ingredient => [ingredient.id, ingredient]));
export function getRecipe(id: string): RecipeDef {
  const recipe = recipeById.get(id === 'french_fries' ? 'fries' : id);
  if (!recipe) throw new Error('Unknown recipe ' + id);
  return recipe;
}

export function getIngredient(id: IngredientId) {
  const ingredient = ingredientById.get(id);
  if (!ingredient) throw new Error('Unknown ingredient ' + id);
  return ingredient;
}

export function getCookingLevel(number: number): CookingLevel {
  const level = COOKING_LEVELS[number - 1];
  if (!level) throw new Error('Unknown Cooking Rush shift.');
  return level;
}

export function components(id: string): RecipeDef[] {
  const recipe = getRecipe(id);
  return recipe.components ? recipe.components.flatMap(components) : [recipe];
}

export function serviceStations(service: Service, warmer: boolean): StationId[] {
  const result = new Set<StationId>(['prep_board', 'serving_counter']);
  for (const id of service.recipes) {
    for (const recipe of components(id)) {
      for (const station of recipe.requiredStations) result.add(station);
      if (recipe.ingredients.includes('ice')) result.add('ice_dispenser');
    }
  }
  if (warmer) result.add('warmer');
  return [...result];
}

export function stationName(id: StationId): string {
  return id.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
}

export function objective(level: CookingLevel): string {
  const { type, target } = level.star3Objective;
  if (type === 'fast_serves') return 'Serve ' + target + ' orders with at least half patience left';
  if (type === 'no_burnt_food') return 'Avoid burning food';
  if (type === 'no_wrong_ingredients') return 'Use only correct ingredients';
  if (type === 'zero_misses') return 'Miss no orders';
  return 'Complete the shift';
}

// Keep pack IDs, unlocks and session targets. Resolve the kitchen once, before any tickets arrive.
export function serviceIngredients(service: Service) {
  const needed = new Set(service.recipes.flatMap(components).flatMap(recipe => recipe.ingredients));
  return ingredients.filter(item => needed.has(item.id)).map(item => item.id);
}

// Introductory shifts teach a small set of related recipes on shared equipment.
const openingMenus: string[][] = [
  ['butter_toast','veg_sandwich'],
  ['butter_toast','coffee','tea'],
  ['special_sandwich','veg_sandwich','tea'],
  ['pancakes','butter_toast','coffee'],
  ['fruit_salad','orange_juice','apple_juice'],
  ['chocolate_pancakes','pancakes','butter_toast','coffee'],
  ['pancakes','waffles','butter_toast','coffee','tea'],
  ['croissant','garlic_bread','coffee','hot_chocolate'],
  ['samosa','hash_browns','veg_sandwich','apple_juice','tea'],
  ['muffin','croissant','fruit_salad','coffee','orange_juice']
];

function balance(level: CookingLevel, session: Service): Service {
  const n = level.number;
  const eligible = COOKING_RECIPES.filter(r => r.session === session.period && r.unlockShift <= n &&
    components(r.id).every(part => part.unlockShift <= n));
  const mandatoryTutorials = eligible.filter(r => r.unlockShift === n).map(r => r.id);
  const target = n <= 20 ? 5 + n % 2 : n <= 40 ? 6 + n % 3 :
    n <= 60 ? 8 + n % 3 : n <= 80 ? 10 + n % 3 : 12 + n % 4;
  const chosen = new Set(mandatoryTutorials);
  // Prefer the pack's shift-specific dishes. Fill vacancies in a stable rotation,
  // including recently unlocked combos and enough drinks for the service.
  const offset = session.seed % eligible.length;
  const ranked = [...new Set([...session.recipes, ...eligible.slice(offset).map(r => r.id),
    ...eligible.slice(0, offset).map(r => r.id)])].filter(id => eligible.some(r => r.id === id));
  const drinks = ranked.filter(id => getRecipe(id).kind === 'drink');
  const drinkCount = n <= 20 ? 1 : n <= 60 ? 2 : 3;
  for (const id of drinks.slice(0, drinkCount)) chosen.add(id);
  const combo = ranked.find(id => getRecipe(id).kind === 'combo');
  if (combo) chosen.add(combo);
  for (const id of [...ranked.filter(key => getRecipe(key).kind !== 'drink'), ...drinks]) {
    if (chosen.size >= target) break;
    chosen.add(id);
  }
  const recipes = openingMenus[n - 1] ?? [...chosen];
  const service = { ...session, recipes, mandatoryTutorials, maxConcurrent: n <= 5 ? 2 : n <= 30 ? 3 : n <= 75 ? 4 : 5,
    arrivalSeconds: n <= 10 ? 4 : n <= 60 ? 3 : 2.5 };
  service.stations = serviceStations(service, level.features.advancePrep);
  return service;
}

export const COOKING_LEVELS: CookingLevel[] = (shifts as CookingLevel[]).map(level => ({
  ...level, sessions: level.sessions.map(service => balance(level, service))
}));
