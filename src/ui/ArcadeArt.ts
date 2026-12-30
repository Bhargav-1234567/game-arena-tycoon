import { avatarUrl } from '../data/TycoonJourney.ts';
// Small vector controls stay sharp at Android WebView display densities.
const glyphs = {
  home: '<path fill="#80dfff" stroke="#e2fbff" stroke-width="1.5" d="M5 14v14h8v-9h6v9h8V14L16 5Z"/><path stroke="#ffcf38" stroke-linecap="round" stroke-width="4" fill="none" d="M2.5 15 16 3l13.5 12"/>',
  gem: '<path fill="#04baff" stroke="#a1fbff" d="M2 11 8 4h16l6 7-14 17Z"/><path fill="#2278ed" d="m3 12 13 16 13-16Z"/><path fill="#82ffff" d="M8 4h16l-3 7H11Z"/><path fill="#00e8ff" d="M11 11h10l-5 17Z"/><path fill="none" stroke="#efffff" d="M2 11h28M8 4l8 24 8-24M11 11l5-7 5 7"/>',
  cash: '<path fill="#36b922" stroke="#a9ff72" d="m2 13 17-10 11 6v10L13 29 2 23Z"/><path fill="#93f820" d="m2 13 17-10 11 6-17 10Z"/><path fill="#138232" d="M13 19 30 9v10L13 29Z"/><path fill="#fff9a2" d="m9 9 4-2 11 6v10l-4 2V15Z"/>',
  bell: '<circle cx="16" cy="26" r="4" fill="#ff9520"/><path fill="#ffcb23" stroke="#fff39b" stroke-width="1.5" d="M4 25c0-4 4-3 4-13a8 8 0 0 1 16 0c0 10 4 9 4 13Z"/><path stroke="white" stroke-width="2" d="m11 12 2-4"/><circle cx="16" cy="4" r="3" fill="#ffe049"/>',
  games: '<path fill="#a676ff" stroke="#ecc3ff" d="M3 24Q0 20 6 9q2-5 10-2 8-3 10 2 6 11 3 15-3 4-9-4h-8q-6 8-9 4Z"/><path stroke="#281c61" stroke-width="3" d="M6 14h8m-4-4v8m10-2h3m0-4h3"/>',
  chests: '<rect x="2" y="6" width="28" height="21" rx="5" fill="#bc4630" stroke="#ffce3a" stroke-width="2"/><path stroke="#ffbb18" stroke-width="3" d="M2 16h28M7 6v21M25 6v21"/><rect x="12" y="13" width="8" height="8" rx="2" fill="#ffe45f"/>',
  coupons: '<g transform="rotate(-25 16 16)"><rect x="2" y="8" width="28" height="17" rx="3" fill="#ffb71b" stroke="#fff098" stroke-width="2"/><text x="16" y="20" text-anchor="middle" fill="#92260d" font-size="10" font-weight="900">VIP</text></g>',
  upgrades: '<path fill="#ffcc28" stroke="#fff087" d="M16 1 27 13h-7v16h-8V13H5Z"/><path fill="#77f348" d="m5 17 5 6H7v6H3v-6H0ZM27 17l5 6h-3v6h-4v-6h-3Z"/>',
  premium: '<path fill="#ffbd17" stroke="#fff492" stroke-width="2" d="m2 8 8 7 6-11 6 11 8-7-4 18H6Z"/><path stroke="#b85f18" stroke-width="2" d="M6 23h20"/><circle cx="16" cy="17" r="3" fill="#ff366e"/>',
  rewards: '<rect x="3" y="12" width="26" height="17" rx="3" fill="#b548ff" stroke="#f1bbff"/><path stroke="#ffce34" stroke-width="4" d="M16 10v19M2 14h28"/><path fill="none" stroke="#ffe674" stroke-width="2" d="M16 11C-3 8 10-7 16 11c19-3 6-18 0 0Z"/>',
  cart: '<path stroke="#ffcf26" stroke-width="3" fill="none" d="M2 4h5l4 17h15M9 8h20l-3 8H10"/><path stroke="#ffcf26" stroke-width="5" d="M13 27h1m9 0h1"/>',
  menu: '<path stroke="white" stroke-width="3.5" stroke-linecap="round" d="M6 8h20M6 16h20M6 24h20"/>',
  back: '<path stroke="white" stroke-width="5" stroke-linecap="round" fill="none" d="M20 6 10 16l10 10"/>',
};

export function arcadeIcon(name: keyof typeof glyphs | 'star'): string {
  if (name === 'star') return '<img class="gzt-icon" src="/assets/icons/game-icons/star.svg" alt="" aria-hidden="true">';
  return `<svg class="gzt-icon" aria-hidden="true" viewBox="0 0 32 32" stroke-linejoin="round">${glyphs[name]}</svg>`;
}

export const playerPortrait = (avatar?: string) => '<span class="gzt-portrait" aria-hidden="true"><img src="' + avatarUrl(avatar) + '" alt=""></span>';
export const coachPortrait = playerPortrait();
