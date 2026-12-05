# STEP 1 — GAME LAB FOUNDATION
## Rename Puzzle Lab to Game Lab & Establish Mini-Game Architecture

### Objective

Transform the existing Puzzle Lab into a central **Game Lab** hub inside Gaming Zone Tycoon.

The existing Puzzle game will become Game #1. The Game Lab must support multiple independent mini-games, with a shared progression, reward, inventory and save architecture.

This is the foundation for:
- Game #1 — Puzzle (existing)
- Game #2 — Snake Escape
- Game #3 — City Rush
- Game #4 — Cooking Rush

### 1. Inspect Existing Implementation First

Before modifying code, inspect:

1. Existing Puzzle Lab UI and navigation.
2. Existing Puzzle gameplay implementation.
3. Existing PC-part reward generation.
4. Existing inventory and PC installation systems.
5. Existing game progress and save system.
6. Existing currency and reward handling.
7. Existing UI components and game scene management.

Do not assume how these systems work. Read the actual source code.

### 2. Rename Puzzle Lab to Game Lab

Update all relevant user-facing references:

- Puzzle Lab → Game Lab.
- Puzzle game → Game #1 — Puzzle, wherever appropriate.
- Update navigation labels, screen titles and buttons.
- Update relevant descriptions and icons if necessary.

Do not unnecessarily rename internal systems or database fields if doing so risks breaking existing saves.

### 3. Game Lab Hub UI

Create a central Game Lab screen.

Display game cards with:

- Game number.
- Game name.
- Thumbnail.
- Description.
- Unlock status.
- Current progress.
- Best score, where applicable.
- Play button.

Initial registered games:

| ID | Name | Status |
|---|---|---|
| game_01 | Puzzle | Existing / Available |
| game_02 | Snake Escape | Coming Soon |
| game_03 | City Rush | Coming Soon |
| game_04 | Cooking Rush | Coming Soon |

Coming Soon games must not start placeholder gameplay.

### 4. Shared Game Registry

Create a central registration mechanism compatible with the existing project architecture.

Suggested conceptual configuration:

```js
{
  id: "game_01",
  name: "Puzzle",
  description: "Solve puzzles and unlock PC components.",
  gameType: "puzzle",
  enabled: true,
  available: true,
  rewardPoolId: "puzzle_rewards"
}
```

Each game must have a unique ID.

Future games should be registerable without rewriting the Game Lab hub.

The registry should support:

- Game identification.
- Display name.
- Description.
- Availability.
- Unlock status.
- Game-specific reward configuration.
- Progress information.
- Game entry/navigation.

Adapt the structure to existing project conventions.

### 5. Shared Game Session Handling

Establish a consistent lifecycle for mini-games:

1. Open Game Lab.
2. Select a game.
3. Start a game session.
4. Pause/resume where supported.
5. Complete or fail the session.
6. Calculate the result.
7. Process eligible rewards.
8. Save progress.
9. Return to Game Lab.

Do not force all mini-games to use identical gameplay components. Each game must retain its own mechanics.

### 6. Existing Puzzle Integration

The existing Puzzle game becomes Game #1.

Requirements:

- Preserve its gameplay.
- Preserve its existing levels.
- Preserve player progress.
- Preserve existing PC-part rewards.
- Preserve its inventory integration.
- Preserve existing animations and interactions.
- Launch it through the new Game Lab hub.

Do not rebuild the Puzzle game.

### 7. Shared Reward Integration

All mini-games must use the existing PC-part inventory and reward systems.

Do not create:
- A separate inventory for each game.
- A separate premium currency.
- A second PC-part database.
- A duplicate reward delivery system.

Each mini-game may have its own reward configuration, but the actual rewards must enter the same existing player inventory.

### 8. Save Compatibility

Preserve all existing player data.

The Game Lab migration must not reset:

- Puzzle progress.
- Player inventory.
- Installed PC components.
- Existing currencies.
- Existing game-related save data.

Use safe migration or backward-compatible defaults if needed.

### 9. UI Requirements

Game Lab should feel like an integrated part of Gaming Zone Tycoon.

Use the existing design language and UI components.

Provide:
- Game cards.
- Available and Coming Soon states.
- Game details.
- Play navigation.
- Return navigation.

Avoid unnecessary visual redesign of unrelated screens.

### 10. Testing Checklist

- [ ] Puzzle Lab successfully becomes Game Lab.
- [ ] Existing Puzzle appears as Game #1.
- [ ] Puzzle launches correctly.
- [ ] Existing Puzzle progress is preserved.
- [ ] Existing Puzzle rewards still work.
- [ ] Game registry works.
- [ ] Games #2, #3 and #4 appear as Coming Soon.
- [ ] Navigation works correctly.
- [ ] Game progress saves correctly.
- [ ] Existing inventory is unchanged.
- [ ] No existing game functionality is broken.

### 11. Completion Report

After implementation, report:

1. Files created.
2. Files modified.
3. Existing systems reused.
4. How the registry works.
5. How new games should register.
6. Testing performed.
7. Any remaining issues.

### IMPORTANT

This step establishes the shared foundation for the next three implementation documents.

Do not start implementing Snake Escape, City Rush or Cooking Rush in this step.

**Complete and verify this foundation before proceeding to STEP 2.**    