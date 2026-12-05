export type IngredientId =
  | 'bread'
  | 'bun'
  | 'patty'
  | 'cheese'
  | 'tomato'
  | 'onion'
  | 'lettuce'
  | 'potato'
  | 'salt'
  | 'sauce';

export interface IngredientDef {
  id: IngredientId;
  name: string;
  icon: string;
  color: string;
}

export interface RecipeDef {
  id: string;
  name: string;
  icon: string;
  ingredients: IngredientId[];
  prepTime: number;
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface CookingLevel {
  number: number;
  name: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
  targetOrders: number;
  maxMissed: number;
  maxConcurrent: number;
  spawnInterval: number;
  patienceSeconds: number;
  recipes: string[];
  rewardPartId: string;
  rewardDiamonds: number;
}

export const COOKING_INGREDIENTS: readonly IngredientDef[] = [
  { id: 'bread', name: 'Bread', icon: '🍞', color: '#f59e0b' },
  { id: 'bun', name: 'Bun', icon: '🍔', color: '#d97706' },
  { id: 'patty', name: 'Patty', icon: '🥩', color: '#b91c1c' },
  { id: 'cheese', name: 'Cheese', icon: '🧀', color: '#eab308' },
  { id: 'tomato', name: 'Tomato', icon: '🍅', color: '#ef4444' },
  { id: 'onion', name: 'Onion', icon: '🧅', color: '#a855f7' },
  { id: 'lettuce', name: 'Lettuce', icon: '🥬', color: '#22c55e' },
  { id: 'potato', name: 'Potato', icon: '🥔', color: '#ca8a04' },
  { id: 'salt', name: 'Salt', icon: '🧂', color: '#94a3b8' },
  { id: 'sauce', name: 'Sauce', icon: '🥫', color: '#dc2626' },
];

export const COOKING_RECIPES: readonly RecipeDef[] = [
  {
    id: 'french_fries',
    name: 'French Fries',
    icon: '🍟',
    ingredients: ['potato', 'salt'],
    prepTime: 1.8,
    points: 100,
    difficulty: 'easy',
  },
  {
    id: 'veg_sandwich',
    name: 'Veg Sandwich',
    icon: '🥪',
    ingredients: ['bread', 'tomato', 'cheese'],
    prepTime: 2.2,
    points: 130,
    difficulty: 'easy',
  },
  {
    id: 'cheese_burger',
    name: 'Cheese Burger',
    icon: '🍔',
    ingredients: ['bun', 'patty', 'cheese', 'sauce'],
    prepTime: 3.0,
    points: 180,
    difficulty: 'medium',
  },
  {
    id: 'veg_burger',
    name: 'Veg Burger',
    icon: '🥗',
    ingredients: ['bun', 'patty', 'lettuce', 'tomato'],
    prepTime: 3.0,
    points: 180,
    difficulty: 'medium',
  },
  {
    id: 'special_sandwich',
    name: 'Special Sandwich',
    icon: '🌯',
    ingredients: ['bread', 'cheese', 'onion', 'sauce'],
    prepTime: 3.6,
    points: 240,
    difficulty: 'hard',
  },
];

export const COOKING_LEVELS: readonly CookingLevel[] = [
  {
    number: 1,
    name: 'Morning Opening',
    difficulty: 'easy',
    targetOrders: 4,
    maxMissed: 2,
    maxConcurrent: 1,
    spawnInterval: 2.0,
    patienceSeconds: 26,
    recipes: ['french_fries', 'veg_sandwich'],
    rewardPartId: 'psu_t1',
    rewardDiamonds: 3,
  },
  {
    number: 2,
    name: 'Snack Break',
    difficulty: 'easy',
    targetOrders: 5,
    maxMissed: 2,
    maxConcurrent: 2,
    spawnInterval: 4.5,
    patienceSeconds: 24,
    recipes: ['french_fries', 'veg_sandwich'],
    rewardPartId: 'cooling_t1',
    rewardDiamonds: 3,
  },
  {
    number: 3,
    name: 'Lunch Counter',
    difficulty: 'medium',
    targetOrders: 6,
    maxMissed: 2,
    maxConcurrent: 2,
    spawnInterval: 4.0,
    patienceSeconds: 22,
    recipes: ['french_fries', 'veg_sandwich', 'cheese_burger'],
    rewardPartId: 'psu_t2',
    rewardDiamonds: 4,
  },
  {
    number: 4,
    name: 'Burger Rush',
    difficulty: 'medium',
    targetOrders: 7,
    maxMissed: 2,
    maxConcurrent: 3,
    spawnInterval: 3.8,
    patienceSeconds: 21,
    recipes: ['veg_sandwich', 'cheese_burger', 'veg_burger'],
    rewardPartId: 'ssd_t2',
    rewardDiamonds: 4,
  },
  {
    number: 5,
    name: 'Evening Crowd',
    difficulty: 'hard',
    targetOrders: 8,
    maxMissed: 2,
    maxConcurrent: 3,
    spawnInterval: 3.4,
    patienceSeconds: 19,
    recipes: ['french_fries', 'cheese_burger', 'veg_burger', 'special_sandwich'],
    rewardPartId: 'psu_t3',
    rewardDiamonds: 5,
  },
  {
    number: 6,
    name: 'Double Grill',
    difficulty: 'hard',
    targetOrders: 9,
    maxMissed: 2,
    maxConcurrent: 3,
    spawnInterval: 3.1,
    patienceSeconds: 18,
    recipes: ['veg_sandwich', 'cheese_burger', 'veg_burger', 'special_sandwich'],
    rewardPartId: 'cooling_t3',
    rewardDiamonds: 5,
  },
  {
    number: 7,
    name: 'Peak Hour',
    difficulty: 'expert',
    targetOrders: 10,
    maxMissed: 2,
    maxConcurrent: 4,
    spawnInterval: 2.8,
    patienceSeconds: 17,
    recipes: ['french_fries', 'veg_sandwich', 'cheese_burger', 'veg_burger', 'special_sandwich'],
    rewardPartId: 'psu_t4',
    rewardDiamonds: 6,
  },
  {
    number: 8,
    name: 'Master Chef Shift',
    difficulty: 'expert',
    targetOrders: 12,
    maxMissed: 2,
    maxConcurrent: 4,
    spawnInterval: 2.5,
    patienceSeconds: 16,
    recipes: ['french_fries', 'veg_sandwich', 'cheese_burger', 'veg_burger', 'special_sandwich'],
    rewardPartId: 'ssd_t4',
    rewardDiamonds: 6,
  },
];

export function getRecipe(id: string): RecipeDef {
  const r = COOKING_RECIPES.find((entry) => entry.id === id);
  if (!r) throw new Error(`Unknown recipe: ${id}`);
  return r;
}

export function getIngredient(id: IngredientId): IngredientDef {
  const ing = COOKING_INGREDIENTS.find((entry) => entry.id === id);
  if (!ing) throw new Error(`Unknown ingredient: ${id}`);
  return ing;
}

export function getCookingLevel(number: number): CookingLevel {
  const lvl = COOKING_LEVELS.find((entry) => entry.number === number);
  if (!lvl) throw new Error('Unknown Cooking Rush level.');
  return lvl;
}
