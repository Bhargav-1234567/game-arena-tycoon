# Audio, music and vibration checklist

> Current implementation uses the user's own 16 recordings. See [USER_AUDIO.md](USER_AUDIO.md).
> Main BGM plays throughout the game, city traffic is District-only, and cash collection and spending play once per transferred stack.
> The older research catalog below is retained for reference and does not select runtime sounds.

## Current work

- [x] Remove the old procedural sound effects, synth BGM and tournament speech playback.
- [x] Keep visible tournament commentary captions.
- [x] Prepare the application-to-sound catalog and candidate download links.
- [x] Revert the rejected replacement playback, music, settings panel and vibration.
- [ ] Select and audition approved recordings before another implementation.
- [ ] Download and prepare approved runtime recordings.
- [ ] Implement approved playback and optional vibration.
- [ ] Manually verify audio balance on desktop and mobile.

The rejected replacement implementation was removed. A subsequent implementation now uses only the user-supplied audio described in USER_AUDIO.md.
The catalog below remains a research list, not a record of installed or approved audio.

## License policy

The primary shortlist uses **CC0**, which permits commercial reuse and modification without an attribution requirement. Preserve the source and license anyway. See the [CC0 public-domain dedication](https://creativecommons.org/publicdomain/zero/1.0/).

Sonniss is listed separately as a **custom royalty-free license**, not CC0. Its free GDC archive permits commercial game use without attribution, but its license must accompany any selection. Never treat a YouTube “no copyright” title as permission or use recognizable commercial game music and sound effects.

## Download shortlist

These pages were inspected during this task. Their license labels and download links were visible. The selected OpenGameArt files have been downloaded and converted; their source hashes are in the runtime manifest. Other entries remain candidate sources.

| Key | Collection or track | Creator | License | Download / source |
|---|---|---|---|---|
| UI | Interface Sounds, 100 files | Kenney | CC0 | [Download page](https://kenney.nl/assets/interface-sounds) |
| JINGLE | Music Jingles, 85 files | Kenney | CC0 | [Download page](https://kenney.nl/assets/music-jingles) |
| DIGITAL | Digital Audio, 60 files | Kenney | CC0 | [Download page](https://kenney.nl/assets/digital-audio) |
| IMPACT | Impact Sounds, 130 files | Kenney | CC0 | [Download page](https://kenney.nl/assets/impact-sounds) |
| FOLEY | 100 CC0 SFX, including paper, switches, doors, tools and machine loops | rubberduck | CC0 | [Source](https://opengameart.org/content/100-cc0-sfx) · [Download ZIP](https://opengameart.org/sites/default/files/100-CC0-SFX_0.zip) |
| RETRO | 512 Sound Effects, 8-bit style | SubspaceAudio / Juhani Junkala | CC0 | [Source](https://opengameart.org/content/512-sound-effects-8-bit-style) · [Download ZIP](https://opengameart.org/sites/default/files/The%20Essential%20Retro%20Video%20Game%20Sound%20Effects%20Collection%20%5B512%20sounds%5D.zip) |
| MAGIC | Magic Space, uplifting electronic ambience | CodeManu | CC0 | [Source](https://opengameart.org/content/magic-space) · [Download MP3](https://opengameart.org/sites/default/files/magic%20space.mp3) |
| ACTION | 5 Chiptunes (Action), seamless music loops | SubspaceAudio / Juhani Junkala | CC0 | [Source](https://opengameart.org/content/5-chiptunes-action) · [Download ZIP](https://opengameart.org/sites/default/files/5%20Action%20Chiptunes%20By%20Juhani%20Junkala.zip) |
| ENGINE | Racing car engine sound loops | domasx2 | CC0 | [Download page with individual WAV files](https://opengameart.org/content/racing-car-engine-sound-loops) |
| STEPS | Fantozzi's Footsteps, grass/sand and stone | Fantozzi, submitted by qubodup | CC0 | [Download page](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) |
| CITY | Scifi City, ambient loop | TinyWorlds | CC0 | [Download page with OGG and MP3](https://opengameart.org/content/scifi-city-ambient-loop) |
| REAL | Realistic audio archive, supplementary source | Various Sonniss contributors | Custom royalty-free, commercial use; not CC0 | [GDC bundle downloads and license information](https://sonniss.com/gameaudiogdc/) |

On Kenney pages use **Download**, then **Continue without donating** if desired. On OpenGameArt use the **File(s)** section. Direct links above come from that section; use the source page if a link changes.

## Application and sound catalog

### Interface, money and progression

| Listed | Application / trigger | Sound to select or design | Download source | Vibration recommendation |
|---|---|---|---|---|
| [x] | Button and tab selection | Short soft click | [UI](https://kenney.nl/assets/interface-sounds) | Optional light tap |
| [x] | Modal open / close | Soft transition or rounded click | [UI](https://kenney.nl/assets/interface-sounds) | None |
| [x] | Invalid action / insufficient funds | Low, brief negative confirmation | [UI](https://kenney.nl/assets/interface-sounds) | One short pulse |
| [x] | Cash pickup | Paper rustle plus restrained confirmation chime | [FOLEY paper](https://opengameart.org/content/100-cc0-sfx) + [UI](https://kenney.nl/assets/interface-sounds) | Group pickups into one light pulse |
| [x] | Purchase pad contributions | Quiet tick, paced with payment | [UI](https://kenney.nl/assets/interface-sounds) | None per contribution |
| [x] | Purchase pad complete | Soft installation thump and positive chime | [IMPACT](https://kenney.nl/assets/impact-sounds) + [JINGLE](https://kenney.nl/assets/music-jingles) | Medium pulse |
| [x] | Equipment upgrade | Short ascending success sting | [JINGLE](https://kenney.nl/assets/music-jingles) | Two light pulses |
| [x] | Expansion unlock | Reveal impact and short success sting | [IMPACT](https://kenney.nl/assets/impact-sounds) + [JINGLE](https://kenney.nl/assets/music-jingles) | Medium pulse |
| [x] | Part reward, common / rare | Two distinct reward chimes, longer for rare | [JINGLE](https://kenney.nl/assets/music-jingles) | Short reward pattern |
| [x] | Attach / detach PC part | Mechanical click and switch confirmation | [FOLEY switches/tools](https://opengameart.org/content/100-cc0-sfx) | Light tap |
| [x] | Store game purchase / installation | Digital confirmation | [UI](https://kenney.nl/assets/interface-sounds) | Completion only |
| [x] | Publisher invitation | Distinct premium reward sting | [JINGLE](https://kenney.nl/assets/music-jingles) | Two light pulses |

### Lounge and equipment

| Listed | Application / trigger | Sound to select or design | Download source | Vibration recommendation |
|---|---|---|---|---|
| [x] | Main player walking | Quiet alternating footsteps, stone samples softened for interior | [STEPS](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) | None |
| [x] | Exterior ambience | Low-volume futuristic street ambience | [CITY](https://opengameart.org/content/scifi-city-ambient-loop) | None |
| [x] | Door opening / closing | Restrained latch or slide; select and edit door recordings | [FOLEY doors](https://opengameart.org/content/100-cc0-sfx) | None |
| [x] | Reception check-in | Soft terminal confirmation | [UI](https://kenney.nl/assets/interface-sounds) | None |
| [x] | VIP arrival | Elegant short welcome sting | [JINGLE](https://kenney.nl/assets/music-jingles) | Two light pulses |
| [x] | PC / streaming controls | Occasional quiet switch or key clicks; audition for believable texture | [FOLEY switches](https://opengameart.org/content/100-cc0-sfx) | None |
| [x] | Console controls | Muted controller click | [UI](https://kenney.nl/assets/interface-sounds) | None for NPC sessions |
| [x] | Arcade cabinet | Original generic retro start / score tones | [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) | None for NPC sessions |
| [x] | Racing simulator | Engine idle / acceleration; crossfade the supplied pitch variants | [ENGINE](https://opengameart.org/content/racing-car-engine-sound-loops) | None for NPC sessions |
| [x] | VR activation | Quiet futuristic activation cue | [DIGITAL](https://kenney.nl/assets/digital-audio) | None |
| [x] | Basketball arcade | Rounded bounce and rim impact; audition impact samples | [IMPACT](https://kenney.nl/assets/impact-sounds) | Only a player-controlled scored shot |
| [x] | Pool | Sharp wood/ball click and pocket tap; edit appropriate impacts | [IMPACT](https://kenney.nl/assets/impact-sounds) | Only a player-controlled event |
| [x] | Air hockey | Short puck / rail impact and goal cue | [IMPACT](https://kenney.nl/assets/impact-sounds) + [UI](https://kenney.nl/assets/interface-sounds) | Only a player-controlled goal |
| [x] | Dance machine | Timing / success cues; music shares licensed minigame tracks | [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) | Only player-controlled actions |
| [x] | Claw machine | Mechanical loop and prize chime | [FOLEY machine loops](https://opengameart.org/content/100-cc0-sfx) + [JINGLE](https://kenney.nl/assets/music-jingles) | Prize win only |
| [x] | Food / drink vending | Switch, mechanism, package or can impact | [FOLEY](https://opengameart.org/content/100-cc0-sfx) + [IMPACT](https://kenney.nl/assets/impact-sounds) | None |
| [x] | Generator / server / AC | Three subtle edited machine-loop variants | [FOLEY machine loops](https://opengameart.org/content/100-cc0-sfx) | None |
| [x] | Utility failure | Short non-startling alert | [UI](https://kenney.nl/assets/interface-sounds) | One pulse, with cooldown |
| [x] | Repair | Quiet tool interaction and finish cue | [FOLEY tools](https://opengameart.org/content/100-cc0-sfx) | Completion only |
| [x] | Water refill | Edited splash / pouring texture | [FOLEY splash recordings](https://opengameart.org/content/100-cc0-sfx) | Completion only |
| [x] | Cleaning completion | Soft confirmation; realistic wiping still needs a recording | [UI](https://kenney.nl/assets/interface-sounds) | Optional light pulse |

These are candidate source packs, not promises that a perfectly realistic basketball, pool or vending recording is already present. Replace unsuitable approximations with specific verified recordings during audition.

### Tournament and Game Lab

| Listed | Application / trigger | Sound to select or design | Download source | Vibration recommendation |
|---|---|---|---|---|
| [x] | Tournament check-in / intro | Anticipation sting | [JINGLE](https://kenney.nl/assets/music-jingles) | None |
| [x] | Match countdown / round start | Three beeps and a clear start tone | [UI](https://kenney.nl/assets/interface-sounds) | Start pulse only |
| [x] | Round result | Short team-neutral result sting | [JINGLE](https://kenney.nl/assets/music-jingles) | Short pulse |
| [x] | Winner declaration | Victory fanfare | [JINGLE](https://kenney.nl/assets/music-jingles) | Short celebration pattern |
| [x] | Confetti launch | Soft paper pop / burst, not a water-spray hiss | [FOLEY paper](https://opengameart.org/content/100-cc0-sfx) + [IMPACT](https://kenney.nl/assets/impact-sounds) | Share winner pattern |
| [x] | Puzzle select / match / invalid | Three clearly distinct short cues | [UI](https://kenney.nl/assets/interface-sounds) + [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) | Select optional; invalid one pulse |
| [x] | Puzzle combo / booster | Rising combo sequence and distinctive special effect | [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) | Strong combos only |
| [x] | City Rush jump / slide / coin / shield / collision | Brief motion, pickup and impact cues | [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) + [IMPACT](https://kenney.nl/assets/impact-sounds) | Collision or major pickup only |
| [x] | Snake move / food / collision | Quiet turn, bright pickup, low failure tone | [RETRO](https://opengameart.org/content/512-sound-effects-8-bit-style) | Pickup optional; collision short pulse |
| [x] | Cooking interaction / successful order / failed order | Soft interaction and success/failure cues | [FOLEY dishes](https://opengameart.org/content/100-cc0-sfx) + [UI](https://kenney.nl/assets/interface-sounds) | Completed order / failure only |
| [x] | Minigame win / loss | Short positive / negative sting | [JINGLE](https://kenney.nl/assets/music-jingles) | Short distinct patterns |

## BGM candidates

| Listed | Application | Track / treatment | Download | Notes |
|---|---|---|---|---|
| [x] | Lounge daytime | Magic Space, low in the mix | [MP3](https://opengameart.org/sites/default/files/magic%20space.mp3) · [license/source](https://opengameart.org/content/magic-space) | Electronic sci-fi ambience; audition before approval |
| [x] | Evening / night | Magic Space at a gentler mix, or a second approved track later | [Source](https://opengameart.org/content/magic-space) | Seamless looping is not claimed; may need an edited loop |
| [x] | Game Lab hub / puzzle | Calmer selection from 5 Chiptunes (Action) | [ZIP](https://opengameart.org/sites/default/files/5%20Action%20Chiptunes%20By%20Juhani%20Junkala.zip) · [source](https://opengameart.org/content/5-chiptunes-action) | Five supplied tracks are described as seamlessly looping |
| [x] | City Rush / Snake | Energetic selection from the same collection | [Source/download](https://opengameart.org/content/5-chiptunes-action) | Pick separate tracks per mode after listening |
| [x] | Cooking | Lightest selection from the same collection | [Source/download](https://opengameart.org/content/5-chiptunes-action) | If too aggressive, keep this slot silent until a calmer track is approved |
| [x] | Tournament match | Energetic chiptune candidate, or commission an original electronic track | [Source/download](https://opengameart.org/content/5-chiptunes-action) | Candidate is retro, not a verified modern esports soundtrack |
| [x] | Tournament victory / VIP welcome | Short Music Jingles selection | [Download](https://kenney.nl/assets/music-jingles) | One-shot sting, not a continuous BGM loop |
| [x] | Store / inventory / management | Duck the current music; no competing track | Reuse current approved BGM | Avoid restarting music on every modal |

## Recordings still to source or create

These remain open rather than falsely claiming an exact verified download.

- [ ] Natural indoor crowd chatter and tournament applause/cheers. Search and audition [Sonniss free bundles](https://sonniss.com/gameaudiogdc/) if its custom license is acceptable, or obtain a specifically verified CC0 recording.
- [ ] Bus braking, pneumatic doors and diesel arrival. The CC0 racing engine above is appropriate for the simulator, not a realistic bus substitute. Candidate search source: [Sonniss](https://sonniss.com/gameaudiogdc/).
- [ ] Original anchor and analyst voices: record two performers with written commercial usage permission and original scripts. A generic voice pack cannot announce changing team and publisher names accurately. Captions remain active until an approved voice solution exists.
- [ ] Dedicated carpet footsteps, realistic wiping, basketball bounce and vending dispensing if the shortlisted foley/impact edits are unsuitable.
- [ ] A modern cozy lounge music track if Magic Space does not fit the desired mood after audition.

## Vibration plan

Vibration is generated by the device; there is no audio file to download. Values below are requested durations in milliseconds, not guaranteed vibration strength. Support and perceived strength depend on platform and hardware.

| Listed | Event | Suggested duration/pattern |
|---|---|---|
| [x] | Optional UI selection | 10 ms |
| [x] | Grouped cash collection | 15 ms, no more than once per 300 ms |
| [x] | Purchase / upgrade | 25 ms or [15, 45, 15] |
| [x] | Rare reward / VIP | [20, 60, 30] |
| [x] | Minigame collision / invalid action | 25 ms |
| [x] | Tournament win / expansion | [25, 70, 35], once per result |
| [x] | Utility warning | 20 ms, substantial alert cooldown |

- [ ] Add a separate vibration setting and platform support checks.
- [ ] Trigger feedback for player actions only, not each NPC interaction.
- [ ] Keep walking, joystick movement and ongoing machine sessions free of continuous vibration.
- [ ] Skip vibration gracefully on unsupported devices; pause it when the game is hidden.

## Future integration acceptance checklist

- [ ] Separate Music, Effects, Ambience and Vibration settings, saved locally.
- [ ] One music stream, crossfades on context changes, and music ducking for event stings.
- [ ] Reuse decoded audio, load large music on demand, and release unused tracks.
- [ ] Limit simultaneous effects and loops; use distance attenuation for nearby events.
- [ ] Rate-limit cash/check-in sounds during large customer arrivals.
- [ ] Use shared area ambience instead of individual audio loops for 100–150 customers.
- [ ] Run audio without changing simulation timers, rewards, placement, queues or character rendering.
- [ ] Store source URL, author, license, original filename and edits for every imported recording.
- [ ] Check loudness, loop seams and speaker/headphone balance manually.
- [ ] Run build and relevant unit tests before enabling replacement playback.
