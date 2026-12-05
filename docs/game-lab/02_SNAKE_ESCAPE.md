# STEP 2 — SNAKE ESCAPE
## Game #2 — Grid-Based Snake Escape Puzzle

### Objective

Implement a new mini-game called **Snake Escape** inside the existing Game Lab.

Gameplay inspiration: the snake escape / snake-out puzzle concept seen in the Play Store game "Snake Out".

The player must free trapped snakes from a crowded grid by moving them in the correct order.

Do not copy original game assets, branding, levels or proprietary artwork.

### 1. Mandatory Existing Architecture Integration

Before implementation:

1. Inspect STEP 1 — Game Lab Foundation.
2. Inspect the existing Game Lab registry.
3. Inspect the shared game session handling.
4. Inspect existing reward and inventory integration.
5. Inspect existing save and progress systems.

Register Snake Escape as:

```js
{
  id: "game_02",
  name: "Snake Escape",
  description: "Free trapped snakes by finding the correct escape paths.",
  gameType: "snake_escape",
  enabled: true,
  available: true,
  rewardPoolId: "snake_escape_rewards"
}
```

Adapt this configuration to the actual registry.

Do not create another Game Lab or separate game navigation system.

### 2. Core Gameplay

Create a grid-based puzzle.

The board contains:

- Multiple colored snakes.
- Different snake lengths.
- Walls and obstacles.
- Exit points.
- Empty grid cells.

Each snake occupies multiple connected cells.

The player must move snakes through valid paths until they escape.

### 3. Movement Rules

- Every snake has a defined orientation.
- Each snake moves only in its permitted direction.
- Snakes cannot pass through other snakes.
- Snakes cannot pass through walls or blocked cells.
- Snakes must reach a valid exit.
- Escaped snakes are removed from the active board.
- Every level is completed when all required snakes escape.

Movement must be deterministic and predictable.

### 4. Controls

Mobile-first controls:

- Tap a snake to select it.
- Drag or swipe in its permitted direction.
- Show selected-snake highlighting.
- Show valid movement feedback.
- Show blocked movement feedback.

The player must understand why a move is invalid.

Do not allow accidental movements to corrupt board state.

### 5. Level System

Create configurable level definitions.

Each level should define:

- Grid width and height.
- Snake positions.
- Snake lengths.
- Snake directions.
- Exit positions.
- Obstacle positions.
- Optional move limit.
- Difficulty category.

Do not hardcode every level inside the gameplay component.

Use data-driven level configuration.

### 6. Difficulty Progression

**Easy**
- Few snakes.
- Large open spaces.
- Simple escape order.
- Minimal obstacles.

**Medium**
- More snakes.
- Longer snakes.
- Restricted paths.
- More complex escape order.

**Hard**
- Crowded grids.
- Multiple intersections.
- Limited movement options.
- More complicated dependencies.

**Expert**
- Highly constrained boards.
- Long snakes.
- Difficult movement order.
- Advanced obstacles.

Every level must be solvable.

Validate generated or configured levels before making them playable.

### 7. Win and Fail Conditions

Win:
- All required snakes escape successfully.

Fail:
- Use an optional level-specific move limit.
- If a move limit is reached, allow retry.

Do not introduce arbitrary timers into every level.

The main challenge should be logical planning.

### 8. Feedback and Animations

Add simple polished animations:

- Snake selection.
- Snake movement.
- Successful escape.
- Invalid movement.
- Level completion.

Keep animations lightweight.

Do not block input for unnecessarily long durations.

### 9. Reward Integration

Snake Escape must use the shared reward and inventory system established in STEP 1.

Suggested reward categories:

- RAM.
- SSD.
- Cooling fans.
- PC accessories.

Use existing PC-part definitions, rarity and inventory formats.

Do not create new PC-part records that duplicate existing items.

Rewards should depend on level completion and difficulty.

Suggested approach:

- Easy: common component rewards.
- Medium: improved component reward chances.
- Hard: higher-tier reward chances.
- Expert: better reward opportunities.

These are reward-balance guidelines, not permission to bypass existing rarity rules.

Prevent unlimited farming of high-value rewards through easy levels.

### 10. Progression and Saving

Persist:

- Unlocked levels.
- Completed levels.
- Best results.
- Highest unlocked level.
- Reward history where supported.

Use the existing save system.

Do not reset Game #1 Puzzle progress.

### 11. UI Requirements

Every session should provide:

- Game title.
- Level number.
- Grid board.
- Move count if applicable.
- Pause button.
- Restart button.
- Level completion screen.
- Reward presentation.
- Next level button.
- Return to Game Lab.

Follow the existing Game Lab visual style.

### 12. Performance

- Use efficient grid calculations.
- Avoid unnecessary object creation.
- Keep movement animations lightweight.
- Avoid expensive per-frame calculations.
- Support different mobile screen sizes.
- Prevent input conflicts during animations.

### 13. Testing Checklist

- [ ] Snake Escape registered as Game #2.
- [ ] Game launches through Game Lab.
- [ ] Grid generation works.
- [ ] Snake selection works.
- [ ] Movement rules work.
- [ ] Collision detection works.
- [ ] Exit detection works.
- [ ] Invalid moves are handled correctly.
- [ ] Levels are solvable.
- [ ] Difficulty progression works.
- [ ] Win/fail states work.
- [ ] PC-part rewards enter existing inventory.
- [ ] Progress persists after restarting.
- [ ] Returning to Game Lab works.
- [ ] Game #1 remains unaffected.

### 14. Completion Report

Report:

1. Files created and modified.
2. Gameplay implementation.
3. Level configuration approach.
4. Reward integration.
5. Save integration.
6. Testing performed.
7. Known issues.

### IMPORTANT

Implement Snake Escape as an independent mini-game module registered in the existing Game Lab.

Do not duplicate shared systems.

Do not modify the gameplay of Game #1.

**Complete and verify STEP 2 before proceeding to STEP 3.**