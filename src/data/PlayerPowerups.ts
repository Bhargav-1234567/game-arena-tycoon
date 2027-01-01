export const PLAYER_POWERUPS = {
  operation: { label: 'Operation Speed', step: 15, baseCost: 750 },
  movement: { label: 'Movement Speed', step: 10, baseCost: 500 },
} as const;

export type PlayerPowerup = keyof typeof PLAYER_POWERUPS;
export type PlayerPowerupLevels = Record<PlayerPowerup, number>;
export const MAX_PLAYER_POWERUP_LEVEL = 5;

export function playerSpeedMultiplier(powerup: PlayerPowerup, level: number): number {
  return 1 + (level - 1) * PLAYER_POWERUPS[powerup].step / 100;
}
