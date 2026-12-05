# Puzzle Lab — Complete Technical & Gameplay Reference

This document captures the exact implementation details of **Puzzle Lab** (and its connected **Parts Inventory** / **Hardware Workshop**) across simulation, board rules, level catalog, lifelines, persistence, UI/animations, audio, and 3D lounge integration.

---

## 1. File Map

| Layer | File | Responsibility |
| --- | --- | --- |
| **Catalog** | [catalog.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/puzzle/catalog.ts) | 6 tile piece types, 10 build paths, 20 hand-authored levels, procedural formula for levels 21–100. |
| **Board Engine** | [MatchBoard.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/puzzle/MatchBoard.ts) | 7×7 match-3 rules, xorshift32 PRNG, specials, hazards, boosters, cascades, gravity, deadlock rerouting, snapshot validation. |
| **Presentation** | [presentation.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/puzzle/presentation.ts) | CSS-art HTML generators (`partIcon`, `lifelineIcon`) and `LIFELINES` UI copy. |
| **System & Economy** | [WorkshopSystem.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/systems/WorkshopSystem.ts) | Atomic transactional state (`WorkshopState`), diamonds, parts inventory, PC slot attachments, active `PuzzleSession`, lifeline charge rotation. |
| **Parts Data** | [parts.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/data/parts.ts) | 24 hardware parts across 6 slots (`cpu`, `gpu`, `ram`, `ssd`, `psu`, `cooling`) × 4 tiers. |
| **Modal UI** | [WorkshopUI.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/ui/WorkshopUI.ts) | Topbar launcher, Puzzle Lab & Inventory modal views, Build Paths map, How-to-Play guide, swipe/click/keyboard input, step-by-step animation player. |
| **Styles** | [puzzle.css](file:///d:/Bhargav/My%20Projects/GameDev/src/puzzle.css), [workshop.css](file:///d:/Bhargav/My%20Projects/GameDev/src/workshop.css) | Tile silhouettes, hazard overlays, special glows, keyframe animations, responsive breakpoints (`1000px`, `600px`), reduced-motion overrides. |
| **Game Wiring** | [Game.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/game/Game.ts) | Instantiates `WorkshopSystem` & `WorkshopUI`, pauses 3D render loop when modal is open, wires `CustomerSystem.hasPerformancePart`, handles cross-tab `storage` lockouts. |
| **Persistence** | [SaveManager.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/services/SaveManager.ts) | Stores `workshop` in `gaming_zone_tycoon_save_v1` (version 2), migrates v1 saves, validates `WorkshopState` and part `stationId` references. |
| **Audio** | [SoundManager.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/services/SoundManager.ts) | Web Audio `playPuzzle(cue)` synthesizer for 10 puzzle sound cues. |
| **PC Inspector** | [StationInspector.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/ui/StationInspector.ts) | Per-PC `Rig Loadout Slots` (`Puzzle Lab Gear`) UI for equipping, replacing, and detaching parts. |
| **Customer Effect** | [CustomerSystem.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/systems/CustomerSystem.ts) | Uses `hasPerformancePart(stationId)` (`cpu` or `gpu` equipped) to prioritize/dispatch `wantsPerformance` guests. |
| **3D Neighborhood** | [NeighborhoodScene.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/systems/NeighborhoodScene.ts), [NeighborhoodUI.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/ui/NeighborhoodUI.ts) | 3D `BUILD & BOOT / PUZZLE LAB • HARDWARE WORKSHOP` building at `x = -18, z = 2`; `workshop` hotspot opens `workshopUI.open('puzzle')`. |
| **Tests** | [puzzle.test.ts](file:///d:/Bhargav/My%20Projects/GameDev/tests/unit/puzzle.test.ts), [workshop.test.ts](file:///d:/Bhargav/My%20Projects/GameDev/tests/unit/workshop.test.ts), [puzzle-input.spec.ts](file:///d:/Bhargav/My%20Projects/GameDev/tests/browser/puzzle-input.spec.ts), [workshop.spec.ts](file:///d:/Bhargav/My%20Projects/GameDev/tests/browser/workshop.spec.ts), [build-and-boot.spec.ts](file:///d:/Bhargav/My%20Projects/GameDev/tests/browser/build-and-boot.spec.ts) | Unit and Playwright browser E2E suites. |

---

## 2. Catalog & Level Progression (`src/puzzle/catalog.ts`)

### 2.1 Tile Pieces & Labels
- `PIECES = ['cpu', 'ram', 'gpu', 'ssd', 'power', 'fan'] as const` (`PieceKind`)
- `PIECE_LABELS`: `cpu: 'CPU'`, `ram: 'RAM'`, `gpu: 'GPU'`, `ssd: 'SSD'`, `power: 'PSU'`, `fan: 'FAN'`
- `ObstacleKind`: `'none' | 'dust' | 'cable' | 'heat' | 'virus'`
- `BoosterKind`: `'gpu' | 'cpu' | 'mouse' | 'cooling'`

### 2.2 Build Paths (`BUILD_PATHS`)
10 builds of 10 levels each (100 levels total):
1. **Gaming Rig** (`STARTER`, `BYTEFORGE`) — Levels 1–10
2. **Creator Station** (`CREATOR`, `ARC STUDIO`) — Levels 11–20
3. **Streaming Tower** (`BROADCAST`, `STREAM CORE`) — Levels 21–30
4. **Esports Machine** (`VELOCITY`, `VOLT ARENA`) — Levels 31–40
5. **VR Reactor** (`IMMERSION`, `NEXUS VR`) — Levels 41–50
6. **AI Developer Box** (`NEURAL`, `NEURAL LAB`) — Levels 51–60
7. **Simulation Forge** (`SIMULATION`, `SIM FORGE`) — Levels 61–70
8. **Cyber Command Rig** (`FORTRESS`, `CYBER OPS`) — Levels 71–80
9. **Quantum Lab PC** (`QUANTUM`, `Q-LAB`) — Levels 81–90
10. **Ultimate ByteCore** (`ULTIMATE`, `BYTECORE X`) — Levels 91–100

### 2.3 Level Definitions (`PUZZLE_LEVELS`)
- **Levels 1–20**: Hand-authored in `FIRST_LEVELS` (synchronized from `BuildAndBoot.Game/GameCatalog.cs`).
- **Levels 21–100**: Generated from `index` (`0..99`), `number = index + 1`, `buildNumber = Math.floor(index / 10) + 1`, `slot = index % 10`:
  - `targetCount = 20 + buildNumber * 4 + slot * 2`
  - `moves = 22 + buildNumber + slot`
  - `target = ['power', 'cpu', 'fan', 'ram', 'ssd', 'gpu', 'power', 'fan', 'ram', 'cpu'][slot]`
  - `obstacle = ['dust', 'cable', 'heat', 'virus'][(buildNumber + slot) % 4]`
  - `obstacleCount = Math.min(20, 8 + buildNumber + Math.floor(slot / 2))`
  - `rewardBooster = ['mouse', 'cpu', 'cooling', 'mouse', 'gpu', 'gpu', 'cpu', 'cooling', 'mouse', 'gpu'][slot]`
- **Reward Tier (`rewardTier`)** for all 100 levels:
  - `Math.min(4, Math.ceil(buildNumber / 3))` → Tier 1 (Levels 1–30), Tier 2 (31–60), Tier 3 (61–90), Tier 4 (91–100).

---

## 3. Match-3 Board Engine (`src/puzzle/MatchBoard.ts`)

### 3.1 Board Geometry & PRNG
- `BOARD_SIZE = 7`, `CELL_COUNT = 49` (row-major `0..48`, `row = Math.floor(index / 7)`, `col = index % 7`).
- Each `PuzzleCell` has `{ piece: PieceKind, special: 'none' | 'line' | 'rgb', obstacle: ObstacleKind }`.
- Deterministic **xorshift32** PRNG stored in `randomState` (`(seed >>> 0) || 1`):
  ```ts
  state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
  this.randomState = state >>> 0;
  return this.randomState / 0x100000000;
  ```
- `BoardSnapshot` persists `{ cells, randomState, paidMoves, virusPauseTurns, hazardKind? }` for exact resume.
- `MatchBoard.validate(snapshot)` enforces: 49 valid cells, `randomState` integer in `[1, 0xffffffff]`, `paidMoves >= 0`, `virusPauseTurns` integer in `[0, 3]`, valid `hazardKind` if present.

### 3.2 Initial Board Generation
1. `generatePieces()` fills 0..48 while filtering out any piece that would form a horizontal (`index % 7 >= 2`) or vertical (`index >= 14`) 3-in-a-row immediately.
2. `level.obstacleCount` random shuffled positions receive `level.obstacle`.
3. `ensurePlayable()` guarantees at least 1 legal move and 0 initial matches.

### 3.3 Swaps & Legal Moves
- `findMatches()` scans all 7 rows and 7 columns for contiguous runs of `>= 3` identical `piece` values (specials/obstacles do not change `piece` matching).
- `legalMoves()` checks every orthogonal neighbor pair `(a, b)` where neither cell has `obstacle === 'cable'`.
- `swap(a, b, free = false)`:
  - Rejects out-of-bounds or `a === b` (`'Choose two different tiles.'`).
  - If `!free`, rejects non-orthogonal tiles (`'Choose neighboring tiles.'`).
  - Rejects if either `a` or `b` has `obstacle === 'cable'` (`'Cable locked. Match beside this tile first.'`), even when `free === true` (Free Move).
  - Swaps `piece` and `special` (obstacles stay fixed to the grid cell!).
  - If `!free` and `findMatches().length === 0`, swaps back and returns `valid: false` (`'That swap creates no match. No move used.'`).
  - Calls `resolve(b)`, sets `consumesMove = !free`.
  - If `!free`, calls `advanceHazards()`.
  - Calls `ensurePlayable()` (shuffling if hazard growth or resolution left no legal moves).

### 3.4 Resolution, Specials & Cascades
- `resolve(preferred)` loops while `findMatches()` is non-empty and `result.cascades < 20`:
  1. Increments `result.cascades`.
  2. Snapshots `before`.
  3. **Special Creation**: For every match group of length `>= 4`:
     - Placement index is `preferred` (the swap destination `b` on cascade 1) if `group.includes(preferred)`, otherwise `group[Math.floor(group.length / 2)]`.
     - Length `>= 5` creates `'rgb'` (RGB core); length `4` creates `'line'` (Line blaster). An existing `'rgb'` in `retained` is not overwritten by `'line'`.
  4. **Special Expansion (`expandSpecials`)**: Runs BFS over `positions` *before* newly created specials are placed.
     - `'line'`: adds all cells in the same row (`Math.floor(i / 7) === Math.floor(index / 7)`) and same column (`i % 7 === index % 7`).
     - `'rgb'`: adds all cells with `cell.piece === cell.piece` (the RGB core's own piece type).
     - Chained specials encountered in the expanded set are queued and expanded recursively.
  5. **Retention**: Cells in `retained` are removed from `positions` (not cleared), receive their new `special`, and have `obstacle = 'none'`.
  6. **Clearing & Gravity (`clear`)**:
     - Each cleared cell increments `result.pieces[cell.piece]` and clears its own `obstacle = 'none'`.
     - Orthogonal neighbors of any cleared cell clear `'cable'` or `'virus'` obstacles (`'dust'` and `'heat'` only clear on direct hits).
     - Score added: `positions.size * 100 * multiplier` (where `multiplier = result.cascades`).
     - Per column, surviving non-cleared cells drop down to the bottom; empty top slots are filled with `pickPiece()` and `special: 'none'`.
     - Records a `ResolutionStep` (`cascade`, `before`, `after`, `cleared`, `created`, `activations`, `falling`).
  7. Resets `preferred = -1` and re-checks `findMatches()`.
- Finally calls `ensurePlayable(groups.length > 0)`.

### 3.5 Hazards & Virus Spread
- `advanceHazards()` runs only on normal paid moves (`!free`):
  - Increments `paidMoves`.
  - If `virusPauseTurns > 0`, decrements `virusPauseTurns` and returns.
  - Otherwise, if `this.hazardKind === 'virus'` and `paidMoves % 3 === 0`, picks a random `'virus'` cell and spreads `'virus'` to one random orthogonal neighbor with `obstacle === 'none'`.
- Note on `hazardKind`: Active boards store `hazardKind` on `BoardSnapshot` (falling back to any existing obstacle on legacy boards, then `level.obstacle`) so catalog updates never break in-progress saves.

### 3.6 Boosters / Lifelines (`useBooster`)
All boosters have `consumesMove = false` and do **not** call `advanceHazards()`:
- **`cooling`** (`Cooling Wave`): Clears all `'heat'` obstacles on the board and sets `virusPauseTurns = 3`. Does not clear tiles or trigger cascades.
- **`cpu`** (`CPU Chain`): Shuffles all cells matching `cells[target].piece`, selects up to 6, expands any specials on those cells, clears them, applies gravity, and runs `resolve(-1)` for cascades.
- **`gpu`** (`GPU Render`): Selects the clipped 3×3 square around `target` (`|row - targetRow| <= 1 && |col - targetCol| <= 1`), expands specials, clears, applies gravity, and runs `resolve(-1)`.
- **`mouse`** (`Free Move`): Handled via `swap(a, b, true)`. Swaps any two distinct non-cable tiles anywhere on the board without requiring a match or consuming a move.

### 3.7 Deadlock Rerouting (`ensurePlayable`)
- If `legalMoves().length === 0` (or `force === true`), collects all indices with `special === 'none'`.
- Attempts up to 400 shuffles of existing ordinary pieces, then up to 800 regenerations of ordinary pieces, until `findMatches().length === 0 && legalMoves().length > 0`.
- **Specials and all hazards are preserved in place** during rerouting.

---

## 4. Workshop System, Economy & Parts (`src/systems/WorkshopSystem.ts`, `src/data/parts.ts`)

### 4.1 Hardware Parts (`HARDWARE_PARTS`)
24 parts total: 6 slots × 4 tiers (`id: "${slot}_t${tier}"`):
- `cpu`: `4 cores` / `8 cores` / `12 cores` / `16 cores`
- `gpu`: `4 GB VRAM` / `8 GB VRAM` / `16 GB VRAM` / `24 GB VRAM`
- `ram`: `8 GB kit` / `16 GB kit` / `32 GB kit` / `64 GB kit`
- `ssd`: `256 GB` / `512 GB` / `1 TB` / `2 TB`
- `psu`: `450 W` / `650 W` / `850 W` / `1000 W`
- `cooling`: `Air cooler` / `Tower cooler` / `240 mm AIO` / `360 mm AIO`
- Names follow `['Starter', 'Gaming', 'High-end', 'Ultimate'][tier - 1] + ' ' + SLOT_LABELS[slot]`.

### 4.2 State & Transactions
`WorkshopState`:
- `diamonds`: starts at `STARTING_DIAMONDS = 100`; `+5` (`WIN_DIAMONDS`) per win.
- `highestUnlocked`: `1..100` (starts at `1`).
- `completed`: unique array of completed level numbers (`1..100`).
- `wins`: total wins counter (also used to pick initial reward: `pool[draft.wins % pool.length].id`).
- `parts`: array of `OwnedPart` (`{ id, partId, stationId: string | null }`), max `100000`.
- `boosters`: `{ gpu: 2, cpu: 2, mouse: 2, cooling: 2 }` initially.
- `charge`: `0..5` match charge meter.
- `lifelinesEarned`: rotation counter for earned lifelines.
- `session`: `PuzzleSession | null` (`{ id, level, rewardPartId, changeCount, board, movesLeft, collected, score, status: 'playing' | 'won' | 'lost' }`).

**Atomic Persistence (`transact`)**:
Every mutation clones `this.value` into `draft`, mutates `draft`, runs `WorkshopSystem.validate(draft)`, and calls `this.persist(draft)` (which writes the full game save to `localStorage`). If `persist` returns `false`, an error is thrown and `this.value` is untouched.

### 4.3 Match Charge & Lifeline Rewards
On every valid normal move (`result.consumesMove === true`):
1. `session.movesLeft--`
2. `chargeGained = 1 + Math.min(2, Math.max(0, result.cascades - 1))` (1 for single match, 2 for 2× cascade, 3 for 3×+ cascade).
3. `draft.charge += chargeGained`.
4. When `draft.charge >= 6`:
   - `draft.charge -= 6`
   - Awards 1 lifeline in fixed rotation: `['mouse', 'cpu', 'cooling', 'gpu'][(draft.lifelinesEarned ?? 0) % 4]`, and increments `lifelinesEarned`.

### 4.4 Win / Loss & Reward Changes
- **Win condition**: `session.collected >= level.targetCount && board.remainingObstacles() === 0`.
  - Sets `session.status = 'won'`.
  - Adds `{ id: crypto.randomUUID(), partId: session.rewardPartId, stationId: null }` to `draft.parts`.
  - Adds `WIN_DIAMONDS` (`5`) to `draft.diamonds` and increments `draft.wins`.
  - If `!draft.completed.includes(session.level)`: pushes level to `completed`, grants `+1` `level.rewardBooster`, and sets `result.firstClearReward`.
  - Advances `highestUnlocked = Math.max(highestUnlocked, Math.min(100, session.level + 1))`.
- **Loss condition**: `!won && session.movesLeft === 0` → `session.status = 'lost'`. `retry()` resets the board/moves/collected/score while preserving `rewardPartId` and `changeCount`.
- **Reward Change (`changeReward(partId)`)**:
  - Only allowed while `session.status === 'playing'` and `partId` is a different part in the same `level.rewardTier`.
  - Cost: `rewardChangeCost(changeCount) = [5, 10, 20, 25][Math.min(3, changeCount)]` diamonds (5, 10, 20, then 25 for all subsequent changes in that session).
- **Equipment (`attach`, `detach`)**:
  - `attach(instanceId, stationId, slot)` verifies `stationExists(stationId)`, unassigns any existing part in that `stationId` + `slot` back to `stationId = null`, and sets `part.stationId = stationId`.
  - `hasPerformancePart(stationId)` returns `true` if the station has an attached `'cpu'` or `'gpu'` part.

---

## 5. UI, Input & Animation Pipeline (`src/ui/WorkshopUI.ts`, `src/puzzle.css`)

### 5.1 Views & Navigation
- **Topbar Launcher**: Renders diamond pill (`data-diamonds`), `Puzzle Lab` button (`data-open="puzzle"`), and `Inventory` button (`data-open="inventory"`) with unequipped count badge.
- **Puzzle Lab Views**:
  - Welcome screen (when `session === null`)
  - Active puzzle layout: Left aside (`puzzle-objectives` — level, target progress, moves, score, hazard info, build tip, hint button), Center (`puzzle-board-wrap` — optional lifeline banner, 7×7 grid, status line), Right aside (`puzzle-lifelines` — 0–6 charge meter, 4 lifeline cards).
  - Win/Loss result banner (`puzzle-result`) with Next Puzzle / Open Inventory / Replay level selector / Retry puzzle.
  - Sub-panels: `Build paths` (`showMap`) showing all 10 builds × 10 level nodes; `How to play` (`showGuide`) showing tile legend & rules.
- **Inventory View**: Summary stats (Total, Available, Installed) and per-part cards with station dropdown, `Attach part` / `Replace installed part` dynamic button label, and `Detach` buttons for installed copies.

### 5.2 Input Handling
- **Click / Tap**: Tap tile A (`selected = A`), tap neighbor B → `play(A, B)` (or anywhere unlocked if `Free Move` active). Tapping `A` again deselects.
- **Pointer Swipe**: `pointerdown` records `{ index, x, y }`; `pointerup` with `max(|dx|, |dy|) >= 20px` triggers swap in the dominant cardinal direction and sets `suppressClick = true` for that tick.
- **Keyboard**: Window-level capture listener (`stopImmediatePropagation()` while modal is open) handles:
  - `Escape`: cancels active booster → closes guide/map → closes reward picker → closes modal.
  - `Tab` / `Shift+Tab`: traps focus inside `.workshop-backdrop`.
  - `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight`: moves focus between `[data-cell]` gridcells without wrapping rows.
  - `Enter` / `Space` on focused `<button>` activates tiles or lifelines; keyboard-selecting a lifeline moves focus to center cell `24`.

### 5.3 Visual Resolution Sequence (`resolveMove`)
`WorkshopSystem` commits the move **atomically before** animations play. `WorkshopUI` then replays `result.steps` visually (unless `prefers-reduced-motion: reduce`, where `wait` uses `0 ms`):
1. If booster (`gpu` / `cpu` / `cooling`): phase `'charge'` or `'cooling'` (`440 ms`), plays `SoundManager.playPuzzle(kind)`.
2. Else if 2-tile swap: phase `'swap'` (`150 ms`), plays `'mouse'` or `'select'`.
3. For each `ResolutionStep` in `result.steps`:
   - `'match'` (`140 ms`): highlights `step.cleared` with `CIRCUIT MATCH` / `CASCADE ×N`, plays `'match'`.
   - If `step.activations.length`: `'special'` (`320 ms`), renders `.power-beam` (row/col) or `.rgb-burst`/`.rgb-hit`, plays `'rgb'` or `'line'`.
   - `'clear'` (`140 ms`): shrinks/fades matched parts, hazards, and specials.
   - `'drop'` (`340 ms`): swaps `visualCells` to `step.after` and animates `.falling-tile` with `--fall-rows` and `--fall-delay: column * 8ms`.
4. Plays `'reward'` if a lifeline was earned, first-clear bonus triggered, or `status === 'won'`. On error, plays `'invalid'`.

---

## 6. Lounge & World Integration

- **3D Pause Optimization ([Game.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/game/Game.ts))**: When `workshopUI.isOpen` is `true`, `Game.animate()` skips simulation updates and renders the 3D scene only when `pausedBackgroundDirty` is `true` (on open and on window resize), avoiding redundant WebGL draw calls behind the modal.
- **Camera & Modals**: Opening `WorkshopUI` disables `cameraController`, closes `NeighborhoodUI`, `StatsModal`, `BuildMenu`, and `StationInspector`, and cancels any active furniture placement.
- **Save & Cross-Tab Safety ([SaveManager.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/services/SaveManager.ts), [Game.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/game/Game.ts))**:
  - `SaveManager` validates `workshop` on load and rejects saves where an `OwnedPart.stationId` points to a non-existent PC.
  - Version 1 saves are migrated with `newWorkshopState()`.
  - A `window` `storage` event on `gaming_zone_tycoon_save_v1` locks the older tab (`this.ready = false`) and prompts a reload so stale tabs cannot overwrite newer progress.
- **Customer Gameplay Link ([CustomerSystem.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/systems/CustomerSystem.ts))**: Stations with an attached `cpu` or `gpu` part satisfy `hasPerformancePart(station.id)`, which prioritizes them for `wantsPerformance` customers and passes the performance flag to `head.dispatch(station, ...)`.
- **PC Inspector ([StationInspector.ts](file:///d:/Bhargav/My%20Projects/GameDev/src/ui/StationInspector.ts))**: Clicking any PC in the lounge shows its 6 `Rig Loadout Slots` (`Puzzle Lab Gear`), allowing direct equip, replace, or detach without opening the Workshop modal.
