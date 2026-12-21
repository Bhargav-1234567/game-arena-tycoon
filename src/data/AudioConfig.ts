/** Change ANY game sound here: file, volume, cooldown, event mapping and music context.
 * Replacement files belong in public/. Paths below are relative to the public root.
 * Set an event to null to silence it. Values are independent of gameplay timers.
 */
export const AUDIO_FILES = {
  cash: { src: '/assets/audio/money1.wav', volume: .4, cooldownMs: 20 },
  upgrade: { src: '/assets/audio/upgrade.wav', volume: .4, cooldownMs: 700 },
  lounge: { src: '/assets/audio/lounge.mp3', volume: .28, cooldownMs: 0 },
  main: { src: '/assets/audio/main.mp3', volume: .25, cooldownMs: 0 },
  telephone: { src: '/assets/audio/telephone.mp3', volume: .12, cooldownMs: 60000 },
  menu: { src: '/assets/audio/menu.wav', volume: .3, cooldownMs: 100 },
  crowd: { src: '/assets/audio/crowd.mp3', volume: .07, cooldownMs: 0 },
  door: { src: '/assets/audio/door.mp3', volume: .16, cooldownMs: 1600 },
  tournamentIntro: { src: '/assets/audio/tournament-intro.mp3', volume: .3, cooldownMs: 15000 },
  dayStreet: { src: '/assets/audio/day-street.mp3', volume: .1, cooldownMs: 0 },
  success: { src: '/assets/audio/success.mp3', volume: .35, cooldownMs: 900 },
  negative: { src: '/assets/audio/negative.mp3', volume: .25, cooldownMs: 600 },
  nightStreet: { src: '/assets/audio/night-street.mp3', volume: .08, cooldownMs: 0 },
  expansion: { src: '/assets/audio/expansion.mp3', volume: .4, cooldownMs: 1000 },
  powerUp: { src: '/assets/audio/power-up.mp3', volume: .2, cooldownMs: 220 },
  vip: { src: '/assets/audio/vip.mp3', volume: .3, cooldownMs: 12000 },
} as const;
export type AudioFile = keyof typeof AUDIO_FILES;
export const AUDIO_EVENTS = {
  menuSelect: 'menu', cashCollect: 'cash', cashSpend: 'cash', purchaseComplete: 'powerUp',
  equipmentUpgrade: 'upgrade', expansion: 'expansion', install: 'powerUp',
  minigameSelect: 'menu', minigameMatch: 'powerUp', minigameBooster: 'powerUp',
  minigameWin: 'success', minigameLoss: 'negative', failedAction: 'negative',
  vipArrival: 'vip', tournamentStart: 'tournamentIntro', tournamentWin: 'success',
  doorOpen: 'door', officePhone: 'telephone', keyboard: null,
} as const satisfies Record<string, AudioFile | null>;
export type AudioEvent = keyof typeof AUDIO_EVENTS;
export const AUDIO_MUSIC: Record<'lounge' | 'main' | 'tournament', AudioFile | null> = {
  lounge: 'main', main: 'main', tournament: 'main',
};
export const AUDIO_AMBIENCE: Record<'inside' | 'outsideDay' | 'outsideNight' | 'quiet', AudioFile | null> = {
  inside: 'crowd', outsideDay: 'dayStreet', outsideNight: 'nightStreet', quiet: null,
};
export const AUDIO_POLICY = {
  maxEffects: 6,
  crossfadeMs: 900,
  duckFactor: .3,
  duckMs: 4200,
  tournamentIntroDuckMs: 11500,
  backgroundCheckSeconds: .5,
  effectRange: 9,
  cashRetriggerFadeMs: 15,
  phoneIntervalSeconds: 60,
  phoneRange: 5,
  enabled: true,
};
