import { GAME_BONUS_PERCENT, GAMES_BY_ID } from '../data/GameStore.ts';
import { recreation } from '../data/Recreation.ts';
import type { Activity } from '../systems/LoungeOperations.ts';
import { SPORT_ART, STATION_ART, upgradeUrl, type UpgradeIcon } from './UpgradeIcons.ts';

const equipment: Record<Exclude<NonNullable<Activity['requested']>, keyof typeof recreation>, [string, UpgradeIcon]> = {
  pc: ['Gaming Station', STATION_ART.pc[0]],
  console: ['Console Bay', STATION_ART.console[0]],
  stream: ['Streaming Studio', STATION_ART.stream[0]],
  arcade: ['Arcade Cabinet', 'arcade_cabinet'],
  vr: ['VR System', 'vr_system'],
  sofa: ['Lounge Sofa', 'lounge_sofa'],
  food: ['Snack Vending Machine', 'vending_snacks'],
  drink: ['Drink Vending Machine', 'vending_drinks']
};

export function customerActivity(row: Pick<Activity, 'requested' | 'playingGameId' | 'label'>) {
  const key = row.requested;
  if (key) {
    const [name, icon] = key in equipment ? equipment[key as keyof typeof equipment]
      : [recreation[key as keyof typeof recreation][0], SPORT_ART[key as keyof typeof recreation]] as const;
    const prefix = row.label.startsWith('Waiting for partner') ? 'Waiting for partner · '
      : row.label.startsWith('Awaiting check-in') || row.label.startsWith('Check-in paused') ? row.label + ' · ' : 'Waiting for ';
    return { image: upgradeUrl(icon), title: prefix + name, subtitle: '' };
  }
  const game = row.playingGameId && GAMES_BY_ID.get(row.playingGameId);
  if (game) return { image: game.poster, title: game.name,
    subtitle: 'Tier ' + game.tier + ' · +' + GAME_BONUS_PERCENT[game.tier] + '% session earnings' };
}
