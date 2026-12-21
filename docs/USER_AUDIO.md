# User-selected audio

## Change any sound in one file

Edit **`src/data/AudioConfig.ts`**. It contains every runtime file path, individual
volume, cooldown, event assignment, music mapping and ambience mapping.

For example, replace the main BGM by copying your new recording to
`public/assets/audio/my-music.mp3`, then change:

```ts
main: { src: '/assets/audio/my-music.mp3', volume: .25, cooldownMs: 0 },
```

`AUDIO_MUSIC` currently maps every game context to `main`, so this changes the
music everywhere without editing the game, minigames or individual room code.

To silence an event, set its mapping to `null`. Collection is enabled with the supplied coin recording:

```ts
cashCollect: 'cash',
```

To change an event to another supplied recording, change its key:

```ts
equipmentUpgrade: 'powerUp',
```

Volumes use 0–1. Source recordings in the desktop folders remain unchanged.

## Current mapping

| Original supplied file | Application |
|---|---|
| `Main sound BGM.mp3` | Continuous background music throughout the game, including lounge and Game Lab |
| `lounge view.wav` | Imported and available as `lounge`, currently unassigned following the global-BGM correction |
| `coin-stack ollect and spend.mp3` | Cash collection and purchase-pad spending, once per transferred stack |
| `menu-select.mp3` | Menu/button selection |
| `level up.wav` | Equipment upgrades |
| `On expantion.mp3` | Expansion completion |
| `Success Power Up Chime.mp3` | Matches, boosters, installation and purchase completion |
| `Game Success Sound Alt.mp3` | Minigame wins and tournament victory |
| `Negative Game Over Beeps.mp3` | Minigame invalid/loss and failed-action cues |
| `VIP arrival.mp3` | VIP arrival |
| `tournament.wav` | Tournament introduction once; main BGM ducks during it |
| `mixkit-heavy-sliding-door-1523.wav` | Nearby player door crossings |
| `mixkit-city-downtown-crowd-ambience-361.wav` | Quiet indoor crowd ambience while customers are present |
| `Busy City Street Daytime.mp3` | District view only, daytime |
| `Night City Traffic India.mp3` | District view only, nighttime |
| `manager room telephone.wav` | Occasional telephone near the office in lounge view |

City traffic never follows the player walking outdoors in lounge view. Switching
between the lounge and minigames does not restart the main music. Each collected or spent stack triggers one sound and one flight animation. The
previous coin recording fades out briefly when the next stack arrives, avoiding
overlapping coin sounds. `AUDIO_POLICY.cashRetriggerFadeMs` controls that fade.
Collection saves only the transferred value, leaves remaining cash in the pile,
and stops when the player leaves pickup range.

## Runtime behavior

- Playback starts after a click, tap or key press.
- Existing Sound button controls master mute; mute is saved locally.
- Audio pauses when the application is hidden.
- Music streams instead of decoding long tracks into memory.
- Short effects are decoded once, cached and limited to six simultaneous voices.
- One ambience stream runs at a time; no individual customer audio loops.
- No synthesized sounds, speech or vibration are added.
- No queue, reward, timer, equipment placement or character-rendering rules change.

## Import and provenance

All 16 recordings come from the two supplied desktop folders. Full durations are
retained. The runtime copies are loudness-normalized MP3s, approximately 5.58 MiB
total. Original filenames, source hashes and processing details are recorded in
`public/assets/audio/manifest.json`. External author/license metadata was not
supplied and is not inferred from filenames.

`scripts/import_user_audio.py` can recreate runtime copies from the original
folders using FFmpeg. It does not edit those folders.

## Verification

- [x] Verify all configured files exist and match the user-file manifest.
- [x] Test global BGM continuity and District-only traffic selection.
- [x] Test one cue per transferred stack, partial-save rollback, gesture unlock and mute.
- [ ] Manually audition on desktop/mobile and adjust volumes in `AudioConfig.ts`.
