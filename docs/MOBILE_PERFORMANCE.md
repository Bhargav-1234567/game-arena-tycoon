# Mobile performance and controls



- [x] P0 Share animation clips

- [x] P1 Reuse movement queries

- [x] P2 Cull distant customers

- [x] P3 Disable real-time shadows at every tier

- [x] P4 Keep scene resolution fixed during load changes

- [x] P5 Budget animation work

- [x] P6 Reduce badge and HUD writes

- [x] P7 Add frame monitor

- [x] P8 Raise right joystick

- [x] P9 Enable mobile fullscreen

- [x] P10 Benchmark crowds and expanded layouts



## What changed



- P0 and P1 share animation clips across independent mixers and reuse the walking obstacle index within one customer update. Each new update starts fresh. Chair checks and route searches remain independent.

- P2 through P5 skip drawing offscreen guests with a 2.5-unit margin. Ordinary offscreen poses refresh at 5 Hz and visible low-tier poses at up to 30 Hz. VIP gestures retain full updates. Simulation still receives every tick. Two slow seconds reduce decorative effects and the animation budget. Ten fast seconds restore one tier up to the device ceiling. The scene keeps its initial display pixel ratio clamped to 1-2 throughout play. Real-time shadows stay off at every tier. Q1 and Q0 skip occupied PC lighting pulses and keep the entrance sign and expansion marker steady.

- P6 and P7 avoid redundant badge writes and refresh the top bar every 100 ms. Add `?perf=1` to display FPS, p95 frame time, guest count, quality, draw calls and triangles.

- P8 and P9 put the larger right stick above gameplay overlays with safe-area spacing. Android hides system bars on focus. Installed web apps request fullscreen at launch. Browser tabs request it on the first mobile pointer release and keep playing if denied.



## P10 seeded CPU comparison



Run `node --experimental-strip-types scripts/crowd-benchmark.mjs` from the repository root. Each pair uses 1,800 updates at 60 simulated ticks per second. The reference re-enables enumerable animation data and per-guest probes. Both runs use real character geometry with stub textures and compare final guest positions and states. Spawn time is separate from update time.



| Layout | Median spawn ms | Geometry builds | p95 update ms |

| --- | ---: | ---: | ---: |

| Starter, 9 arrivals, 2 PCs | 16.017 → 2.402 | 8,804 → 1,658 | 0.572 → 0.377 |

| Maximum footprint, 18 arrivals, 24 PCs | 13.226 → 1.448 | 17,336 → 2,193 | 1.359 → 0.803 |



One desktop Node run. Timings vary. This fixture measures customer updates, activities and scene transforms. It excludes GPU rendering, the rest of the game and browser UI. Peak individual update times rose from 2.80 to 7.81 ms in the starter run and 2.90 to 3.24 ms in the expanded run. The results do not establish a phone FPS floor.



## Verification



- [x] Seeded final positions and states matched. Production build, Android debug Java compilation and unit tests passed.

- [ ] Physical device verification remains open. Compare idle, bus arrival, full queue and departure in both layouts with the monitor enabled. Check joystick reach and badge overlap in both orientations, fullscreen on launch or first touch, and camera pans across the guest visibility boundary.

