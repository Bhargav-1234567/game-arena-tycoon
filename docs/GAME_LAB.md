# Gaming Zone Tycoon — Game Lab & Mini-Games Expansion

## 1. Objective

Build a dedicated **Game Lab** inside Gaming Zone Tycoon.

The Game Lab will contain multiple playable mini-games. Each mini-game must have its own gameplay mechanics, levels, progression, difficulty and PC-part rewards.

The existing Puzzle game must remain functional and become **Game #1**.

### Mini-games

| Game ID | Game Name | Gameplay Type | Status |
|---|---|---|---|
| game_01 | Puzzle | Existing puzzle game | Already implemented |
| game_02 | Snake Escape | Snake movement / escape puzzle | New |
| game_03 | City Rush | 3D endless running game | New |
| game_04 | Cooking Rush | Cooking time-management simulator | New |

The architecture must allow additional mini-games to be added later without rewriting the Game Lab system.

---

# 2. Important Development Instructions

Before writing any code:

1. Inspect the existing project architecture and source code.
2. Identify how the current Puzzle game works.
3. Identify its existing reward and PC-component inventory integration.
4. Identify existing game navigation, UI, save-data and progression systems.
5. Reuse existing components and utilities wherever possible.
6. Do not duplicate the existing inventory, reward, currency or save systems.
7. Do not break the existing Puzzle game.
8. Do not replace existing working systems with newly created alternatives.
9. Follow the existing JavaScript and Three.js project conventions.
10. Do not introduce TypeScript or unnecessary external libraries.

**Important:** This is an expansion of the existing game, not a replacement of the existing mini-game system.

---

# 3. Game Lab Hub

Create a dedicated Game Lab screen.

## Game Lab UI

Display all available mini-games as individual game cards.

Each card should display:

- Game thumbnail / artwork.
- Game name.
- Game number.
- Short description.
- Current level.
- Best score or progress.
- Available / locked status.
- Play button.

### Example layout

Game Lab

- Game #1 — Puzzle
- Game #2 — Snake Escape
- Game #3 — City Rush
- Game #4 — Cooking Rush

The existing Puzzle game must be displayed first.

### Game card states

**Available**
- Display Play button.
- Display current progress.

**Locked**
- Display lock indicator.
- Display unlock requirements.
- Do not allow gameplay before unlocking.

**Completed**
- Display completion progress.
- Allow replay.
- Continue offering rewards according to the reward rules.

### Game Lab navigation

The player should be able to:

1. Open Game Lab.
2. Select a game.
3. View its description and progress.
4. Start playing.
5. Complete or fail a level.
6. Receive eligible rewards.
7. Return to Game Lab.

Every mini-game must have a proper pause, resume and exit flow.

---

# 4. Game #1 — Existing Puzzle

The current Puzzle game already exists and unlocks PC components.

### Requirements

- Keep its existing gameplay unchanged.
- Rename/display it as Game #1 — Puzzle.
- Move its entry point into the Game Lab hub.
- Preserve all existing levels and progress.
- Preserve its existing PC-component reward logic.
- Preserve existing inventory integration.
- Preserve existing animations and gameplay UI.

Do not rebuild this game.

---

# 5. Game #2 — Snake Escape

## Concept

Create a grid-based snake escape puzzle inspired by the gameplay concept of the Play Store game Snake Out.

The objective is to free all trapped snakes from a crowded grid.

The player must select the correct snake and move it through an available path to its exit.

The challenge comes from choosing the correct order of movement.

## Gameplay

Each level contains:

- A grid-based board.
- Multiple colored snakes.
- Different snake lengths.
- Walls or obstacles.
- Exit points.
- Optional special obstacles in advanced levels.

Each snake must escape through a valid path.

### Main gameplay rules

1. Display several snakes inside a grid.
2. Each snake occupies multiple connected grid cells.
3. The player selects a snake.
4. The player moves it in its permitted direction.
5. A snake cannot move through another snake.
6. A snake cannot move through a wall or blocked cell.
7. The snake must reach a valid exit.
8. Once it successfully escapes, remove it from the board.
9. The player wins when every snake has escaped.

### Controls

- Mobile-first touch controls.
- Tap or drag to select and move a snake.
- Provide clear visual feedback for valid and invalid moves.
- Keep controls responsive.

### Level progression

Start with simple levels:

- Few snakes.
- Large available paths.
- Minimal obstacles.

Gradually introduce:

- Longer snakes.
- Narrower paths.
- More intersections.
- More complicated movement orders.
- Special obstacles.
- More crowded boards.

### Difficulty

Create multiple difficulty categories:

- Easy
- Medium
- Hard
- Expert

Difficulty should increase through level design rather than simply making the controls harder.

### Win condition

All snakes successfully escape.

### Lose condition

Use a limited move count or another clearly communicated level-specific challenge where appropriate.

Do not make every level dependent on an arbitrary timer. The core experience should reward planning.

### PC-part rewards

Snake Escape must have its own reward pool.

Suggested reward categories:

- RAM components.
- SSD components.
- Cooling fans.
- PC accessories.

Rewards must integrate with the existing PC-component inventory.

---

# 6. Game #3 — City Rush

## Concept

Create a simple 3D endless running game inspired by the general gameplay style of Subway Surfers.

Do not copy Subway Surfers characters, branding, maps, artwork or assets.

Use a lightweight, stylized low-poly visual style that matches the performance requirements of Gaming Zone Tycoon.

## Gameplay

The player controls a character running continuously along a road or city track.

The objective is to survive as long as possible while collecting coins and avoiding obstacles.

### Main mechanics

- Continuous forward movement.
- Three-lane running system.
- Move left.
- Move right.
- Jump.
- Slide.
- Collect coins.
- Avoid obstacles.
- Increase running speed gradually.

### Obstacles

Introduce obstacles such as:

- Road barriers.
- Traffic cones.
- Parked vehicles.
- Roadblocks.
- Construction barriers.
- Other simple environmental obstacles.

### Collectibles

- Coins.
- Special collectibles.
- Temporary power-ups.

### Power-ups

Possible power-ups:

- Coin Magnet: Collect nearby coins.
- Shield: Protect the player from one collision.
- Speed Boost: Temporarily increase running speed.
- Coin Multiplier: Increase collected coin value.

Keep power-ups simple and balanced.

### Difficulty progression

As the player survives longer:

- Increase movement speed gradually.
- Increase obstacle frequency.
- Introduce more complicated obstacle combinations.
- Increase the challenge without making it unfair.

### Controls

Support mobile controls:

- Swipe left.
- Swipe right.
- Swipe up to jump.
- Swipe down to slide.

Controls must work reliably on mobile screens.

### Game over

The run ends when the player collides with an obstacle without protection.

Display:

- Distance travelled.
- Coins collected.
- Best distance.
- Final score.
- Restart button.
- Return to Game Lab button.

### PC-part rewards

City Rush must have its own reward pool.

Suggested reward categories:

- Graphics cards.
- Processors.
- Premium PC accessories.

Rewards should depend on performance and progression, with balanced limits.

---

# 7. Game #4 — Cooking Rush

## Concept

Create a small cooking and restaurant time-management simulator.

The player operates a small food counter.

Customers arrive with different food requirements. The player must prepare the correct food before the customer's patience runs out.

The game should focus on ingredient selection, preparation time and customer satisfaction.

## Main gameplay loop

1. A customer arrives.
2. The customer displays their food order.
3. The order appears in the active customer queue.
4. The player checks the required ingredients.
5. The player prepares the food.
6. Preparation takes a certain amount of time.
7. The food is served.
8. The customer leaves satisfied or dissatisfied.
9. The player receives a score based on performance.

## Ingredients

Create a configurable ingredient system.

Example ingredients:

- Bread.
- Cheese.
- Tomato.
- Onion.
- Lettuce.
- Potato.
- Patty.
- Sauce.
- Bun.
- Vegetables.

These are initial examples. Keep the ingredient system expandable.

## Food items

Example menu:

| Food Item | Required Ingredients | Preparation Time |
|---|---|---|
| Veg Sandwich | Bread, Tomato, Cheese | Short |
| Cheese Burger | Bun, Patty, Cheese, Sauce | Medium |
| French Fries | Potato, Salt | Short |
| Veg Burger | Bun, Patty, Lettuce, Tomato | Medium |
| Special Sandwich | Bread, Cheese, Onion, Sauce | Long |

Keep recipes configurable rather than hardcoding all logic into individual UI components.

## Customer system

Each customer should have:

- Unique appearance or variation.
- Food order.
- Patience value.
- Waiting progress bar.
- Order status.
- Satisfaction result.

### Customer patience

Each customer has a waiting-time limit.

Display a clear patience bar.

The patience bar decreases while the customer waits.

If the order is not served before patience reaches zero:

- The customer becomes dissatisfied.
- The customer leaves.
- The player loses satisfaction points or receives a penalty.

### Preparation system

The player must select the correct ingredients for an order.

The preparation process should:

1. Validate the selected ingredients.
2. Compare them with the required recipe.
3. Start preparation.
4. Display a preparation progress bar.
5. Complete the food after the required preparation time.
6. Allow the player to serve the completed order.

Incorrect ingredients should not produce the requested food.

### Difficulty progression

Start with:

- One customer at a time.
- Simple recipes.
- Longer patience.
- Short preparation times.

Later introduce:

- Multiple customers.
- More complicated recipes.
- Shorter patience.
- Longer preparation times.
- More ingredient combinations.
- Multiple active orders.

### Game over

The session can end when:

- Too many customers leave dissatisfied.
- The player reaches a defined failure limit.

Display:

- Orders completed.
- Orders missed.
- Total score.
- Customer satisfaction.
- Best score.
- Restart button.
- Return to Game Lab button.

### PC-part rewards

Cooking Rush must have its own reward pool.

Suggested reward categories:

- Power supplies.
- PC cooling systems.
- Storage devices.
- PC accessories.

---

# 8. Shared PC-Part Reward System

This is one of the most important requirements.

The current Puzzle game already unlocks PC components.

All new mini-games must also unlock different PC components through the existing inventory and reward system.

## Reward separation

Each mini-game should have its own reward configuration.

| Mini-game | Suggested reward categories |
|---|---|
| Puzzle | Existing rewards — preserve them |
| Snake Escape | RAM, SSD, fans, accessories |
| City Rush | GPU, processor, accessories |
| Cooking Rush | PSU, cooling, storage, accessories |

These are suggested reward categories, not permission to create duplicate inventory systems.

## Reward rules

1. Rewards must be stored in the existing player inventory.
2. Rewards must be compatible with the existing PC installation system.
3. A rewarded component must be usable in the appropriate PC slot.
4. Preserve existing component levels and rarity rules.
5. Prevent duplicate or invalid inventory entries.
6. Do not create a separate inventory for each mini-game.
7. Each mini-game should have configurable reward probabilities.
8. Higher difficulty and better performance may improve reward quality.
9. Do not make premium currency mandatory to obtain useful PC parts.

## Reward balance

Rewards should depend on meaningful gameplay achievements.

Examples:

- Complete a level.
- Reach a distance milestone.
- Complete a certain number of cooking orders.
- Achieve a high customer satisfaction score.
- Complete a difficult stage.

Avoid giving unlimited high-value PC parts through repeatedly replaying easy levels.

---

# 9. Shared Mini-Game Architecture

Create a clean architecture where every mini-game can be developed independently but uses common Game Lab services.

Suggested conceptual structure:

```text
GameLab/
│
├── GameLabHub
│
├── Core/
│   ├── GameRegistry
│   ├── GameProgressManager
│   ├── GameRewardManager
│   ├── GameSessionManager
│   └── GameSaveManager
│
├── Games/
│   ├── Puzzle/
│   │   └── Existing Puzzle Implementation
│   │
│   ├── SnakeEscape/
│   │   ├── SnakeEscapeGame
│   │   ├── GridManager
│   │   ├── SnakeManager
│   │   ├── SnakeMovement
│   │   ├── ExitManager
│   │   └── LevelManager
│   │
│   ├── CityRush/
│   │   ├── CityRushGame
│   │   ├── PlayerController
│   │   ├── LaneManager
│   │   ├── ObstacleManager
│   │   ├── CollectibleManager
│   │   └── RunManager
│   │
│   └── CookingRush/
│       ├── CookingRushGame
│       ├── CustomerManager
│       ├── RecipeManager
│       ├── IngredientManager
│       ├── PreparationManager
│       └── OrderManager
│
└── Shared/
    ├── ExistingInventoryIntegration
    ├── ExistingRewardIntegration
    ├── ExistingSaveIntegration
    └── CommonGameUI
```

This is a conceptual structure. Adapt it to the actual repository architecture rather than forcing these exact folders into the project.

## Game registration

Every mini-game should be registered through a central configuration.

Example conceptual configuration:

```js
{
  id: "game_02",
  name: "Snake Escape",
  description: "Free trapped snakes by finding the correct escape paths.",
  enabled: true,
  unlocked: true,
  rewardPool: "snake_escape_rewards"
}
```

The Game Lab hub should read game information from the registry instead of requiring manually duplicated UI code for every game.

---

# 10. Save Data and Progression

All mini-game progress must persist.

Save:

- Game unlock status.
- Current level.
- Completed levels.
- Best score.
- Best distance.
- Total completed sessions.
- Reward history where supported by the existing save architecture.

Important:

- Do not reset existing Puzzle progress.
- Do not overwrite existing player inventory.
- Do not lose progress when leaving a mini-game.
- Handle game interruption and returning to the main game safely.
- Use the existing save system wherever possible.

---

# 11. Performance Requirements

Gaming Zone Tycoon is a mobile-focused game.

All new mini-games must be optimized for mobile performance.

### Snake Escape

- Efficient grid-based movement.
- Avoid unnecessary object creation.
- Reuse visual objects where appropriate.
- Keep animations lightweight.

### City Rush

- Low-poly 3D assets.
- Object pooling for obstacles and collectibles.
- Reuse track sections.
- Avoid unnecessary physics calculations.
- Limit draw calls and expensive materials.
- Optimize shadows and lighting.
- Avoid excessive particle effects.

### Cooking Rush

- Lightweight customer animations.
- Efficient timers.
- Avoid unnecessary scene updates.
- Reuse customer and food assets.

All mini-games should work smoothly on mid-range Android devices.

---

# 12. UI / UX Requirements

Maintain visual consistency with Gaming Zone Tycoon's existing design.

Each mini-game must have:

- Main game screen.
- Score / progress display.
- Pause button.
- Resume option.
- Restart option.
- Game-over screen where applicable.
- Level-completion screen.
- Reward presentation.
- Return-to-Game-Lab option.

Do not make the mini-games feel like unrelated external applications.

They should feel like games available inside the Gaming Zone Tycoon world.

---

# 13. Implementation Phases

Do not attempt to implement every mini-game in one untested development step.

## Phase 1 — Inspect and Plan

- Inspect the existing Puzzle game.
- Inspect inventory and rewards.
- Inspect game navigation.
- Inspect save architecture.
- Prepare the Game Lab integration plan.
- Identify any conflicts with existing systems.

## Phase 2 — Game Lab Hub

- Create Game Lab UI.
- Register the existing Puzzle game as Game #1.
- Integrate navigation.
- Verify existing Puzzle gameplay and progress remain intact.

## Phase 3 — Snake Escape

- Implement grid generation and level configuration.
- Implement snake selection and movement.
- Implement collision and path validation.
- Implement exits and win conditions.
- Implement difficulty progression.
- Integrate PC-part rewards.
- Test multiple levels.

## Phase 4 — City Rush

- Implement player movement.
- Implement three-lane controls.
- Implement jumping and sliding.
- Implement obstacles and collectibles.
- Implement difficulty progression.
- Implement scoring and game-over.
- Integrate PC-part rewards.
- Test mobile performance.

## Phase 5 — Cooking Rush

- Implement customers and order queue.
- Implement recipes and ingredients.
- Implement preparation timers.
- Implement patience and satisfaction.
- Implement scoring and game-over.
- Integrate PC-part rewards.
- Test multiple simultaneous customers.

## Phase 6 — Final Integration

- Verify all four games appear in Game Lab.
- Verify navigation and pause/resume.
- Verify rewards enter the correct inventory.
- Verify existing PC installation functionality.
- Verify saved progress.
- Verify no duplicate inventory entries.
- Verify Android performance.
- Fix integration and gameplay bugs.

---

# 14. Acceptance Criteria

The implementation is complete only when:

- [ ] Game Lab hub is accessible.
- [ ] Existing Puzzle appears as Game #1.
- [ ] Existing Puzzle gameplay is not broken.
- [ ] Existing Puzzle progress is preserved.
- [ ] Snake Escape is playable.
- [ ] Snake movement and collision rules work correctly.
- [ ] Snake Escape levels become progressively harder.
- [ ] City Rush is playable.
- [ ] Three-lane movement works correctly.
- [ ] Jumping and sliding work correctly.
- [ ] Obstacles and collectibles work correctly.
- [ ] Cooking Rush is playable.
- [ ] Customers display their orders.
- [ ] Customer patience decreases correctly.
- [ ] Ingredient selection validates recipes.
- [ ] Preparation timers work correctly.
- [ ] Customer satisfaction and scoring work correctly.
- [ ] Every game has its own reward configuration.
- [ ] PC parts enter the existing inventory correctly.
- [ ] PC parts can be installed through the existing PC system.
- [ ] Game progress persists after restarting.
- [ ] All games work on mobile.
- [ ] No existing Gaming Zone Tycoon functionality is broken.

---

# 15. Final Instruction to AI IDE

First inspect the existing project and report:

1. How the current Puzzle game is implemented.
2. How PC-part rewards are generated.
3. How inventory is stored and updated.
4. How game progress is saved.
5. How mini-game navigation currently works.
6. Which existing components can be reused.
7. Any technical risks or conflicts.

Then implement the feature in phases.

**Do not start by rewriting the existing Puzzle game.**

**Do not create duplicate inventory, reward, currency or save systems.**

**Do not implement placeholder gameplay and mark it as complete.**

Every mini-game must be genuinely playable, with working controls, game rules, progression, completion conditions and PC-part rewards.

Prioritize correctness, modularity, mobile performance and integration with the existing Gaming Zone Tycoon systems.