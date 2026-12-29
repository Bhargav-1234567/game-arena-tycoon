export interface StoreGame {
  id: string;
  name: string;
  group: string;
  tier: number;
  price: number;
  poster: string;
  requiresOnline: boolean;
}

// Permanent business milestones. Never include these in random or paid pools.
export const JOURNEY_GAMES: StoreGame[] = [
  'SPIDER-MAIN', 'FORZA HIGHRIZON', 'GRAND TURISMO', 'BATMAN - ARKHAM NIGHT', 'GAT',
  'RED HAT REDEMPTION', 'THE LAST OF THEM', 'ELDER RING', 'GOD OF WARLORDS', 'CYBERPUNK 2078'
].map((name, index) => ({
  id: 'journey-' + (index + 1), name, group: 'Tycoon Journey', tier: index < 5 ? 3 : index < 9 ? 4 : 5,
  price: 0, poster: encodeURI('/game posters/' + name + '.png'), requiresOnline: false
}));

const GROUPS: [number, string, ...string[]][] = [
  [1, 'Block & Life', 'MINECRAFTERS', 'FITMAN'],
  [1, 'Casual Action', 'PBG', 'FREE FLYER'],
  [1, 'Competitive Arena', 'COUNTER-STRIKE - FORCE', 'VALOROUS'],
  [1, 'Online Battle Zone', 'FORTNIGHT', 'LEAGU OF LEADERS'],
  [2, 'Racing & Driving', 'NEED FOR STEED', 'WATCH HOGS'],
  [2, 'Military Combat', 'CALL OF BOOTY', 'METAL SOLDIER'],
  [2, 'Fighting Arena', 'MORTAL COMBAT', 'BATTLE SHIELD'],
  [2, 'Cartoon Action', 'JUST CLAWS', 'SLEEPING HOGS'],
  [3, 'Adventure World', 'FAR SKY', 'OUTCAST'],
  [3, 'Stealth & Exploration', 'TOMB INVADER', "ASSASSIN'S GREED"],
  [3, 'Survival Horror', 'RESIDENT EVILLE', 'DEAD BASE'],
  [3, 'Tactical Shooter', 'SNIPER DELETE', 'GHOST REGION'],
  [4, 'Open World Adventure', 'BORDERLINES', 'DYING NIGHT'],
  [4, 'Survival Experience', 'DAYS ALONE', 'THE WATCHER'],
  [4, 'Dark Mystery', 'DARK ROLES'],
  [4, 'Crime & Strategy', 'MAFIOSO', 'THE DERISION'],
  [5, 'Mythical Battles', 'DOOMED', 'DRAGON RAGE'],
  [5, 'Fantasy Kingdom', 'LIFE IS CHANGE', 'SKYREALM'],
  [5, 'Legendary Fantasy', 'THE ELDER STROLLS'],
  [5, 'Ultimate Challenge', 'UNCHARGED'],
];

const BUILD_PRICES = [250, 1250, 5000, 18000, 55000];
const ONLINE_TITLES = new Set(['PBG', 'FREE FLYER', 'COUNTER-STRIKE - FORCE', 'VALOROUS', 'FORTNIGHT', 'LEAGU OF LEADERS']);

export const STORE_GAMES: StoreGame[] = GROUPS.flatMap(([tier, group, ...names]) =>
  names.map((name, index) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name, group, tier,
    price: Math.round(BUILD_PRICES[tier - 1] * (index === 0 ? 1 : 1.4)),
    poster: encodeURI(`/game posters/${name}.png`),
    requiresOnline: ONLINE_TITLES.has(name),
  }))
);
export const LIBRARY_GAMES = [...STORE_GAMES, ...JOURNEY_GAMES];
export const GAMES_BY_ID = new Map(LIBRARY_GAMES.map(game => [game.id, game]));
export const GAME_BONUS_PERCENT = [0, 5, 10, 20, 35, 50] as const;
const TIER_WEIGHTS = [0, 35, 27, 20, 12, 6];

/** Roll once per dispatch. Each installed tier shares its weight equally among its titles. */
export function selectSessionGame(titles: readonly string[], random = Math.random) {
  const groups: StoreGame[][] = TIER_WEIGHTS.map(() => []);
  let total = 0, count = 0;
  for (const id of new Set(titles)) {
    const game = GAMES_BY_ID.get(id);
    if (!game) continue;
    if (!groups[game.tier].length) total += TIER_WEIGHTS[game.tier];
    groups[game.tier].push(game);
    count++;
  }
  if (!total) return;
  let roll = random() * total;
  for (const group of groups) {
    if (!group.length) continue;
    const weight = TIER_WEIGHTS[group[0].tier];
    if (roll >= weight) { roll -= weight; continue; }
    const game = group[Math.floor(roll / weight * group.length)];
    const variety = Math.min(1, Math.log2(1 + count) / 4);
    return { ...game, libraryBonus: 1 + variety * .25 + GAME_BONUS_PERCENT[game.tier] / 100,
      popularity: .02 + variety * .06 + (game.tier - 1) * .01 };
  }
}
