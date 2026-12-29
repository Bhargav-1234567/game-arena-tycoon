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
