# STEP 3 — CITY RUSH
## Game #3 — Low-Graphics 3D Endless Runner

### Objective

Implement City Rush as Game #3 inside the existing Gaming Zone Tycoon Game Lab.

Create a lightweight 3D endless runner inspired by the general gameplay style of Subway Surfers.

The game should feature continuous running, three-lane movement, jumping, sliding, obstacles and collectible coins.

Do not copy Subway Surfers characters, maps, branding, assets or proprietary artwork.

The goal is to create an enjoyable, polished and lightweight endless runner that works smoothly on Android devices.

---

# 1. Existing Architecture Integration

Before implementation:

1. Inspect STEP 1 — Game Lab Foundation.
2. Inspect the existing Game Lab registry.
3. Inspect STEP 2 — Snake Escape integration, if implemented.
4. Inspect existing game navigation and session handling.
5. Inspect existing save and reward systems.
6. Inspect the existing Three.js rendering architecture.
7. Identify reusable player, camera, animation, UI and asset utilities.

Register City Rush as:

```js
{
  id: "game_03",
  name: "City Rush",
  description: "Run through the city, dodge obstacles and collect coins.",
  gameType: "city_rush",
  enabled: true,
  available: true,
  rewardPoolId: "city_rush_rewards"
}
```

Adapt the configuration to the actual Game Lab registry.

Do not create a second Game Lab, navigation system, reward system or inventory.

---

# 2. Visual Direction

Create a low-poly, stylized 3D city environment.

### Art style

- Low-poly buildings.
- Simple road geometry.
- Stylized vehicles.
- Colorful obstacles.
- Simple trees and street objects.
- Clean lighting.
- Attractive but lightweight materials.

The environment should feel like a lively city without requiring expensive rendering.

### Camera

Use a third-person camera positioned behind and slightly above the player.

The camera should:

- Follow the player smoothly.
- Maintain a consistent distance.
- Keep the player visible.
- Avoid excessive camera movement.
- Provide a clear view of upcoming obstacles.

### Player character

Use an existing suitable character model or create a lightweight stylized character.

Requirements:

- Running animation.
- Jump animation.
- Sliding animation.
- Collision reaction or fall animation.
- Smooth transitions between animations.

Reuse existing character and animation utilities if appropriate.

---

# 3. Core Gameplay

The player runs forward continuously.

The player must avoid obstacles, collect coins and survive as long as possible.

The game uses three running lanes:

- Left lane.
- Center lane.
- Right lane.

### Movement

Implement:

- Move left.
- Move right.
- Jump.
- Slide.

Lane switching should be smooth and responsive.

The player should not move freely across the entire road. Movement must respect the three-lane structure.

### Controls

Mobile controls must support:

| Gesture | Action |
|---|---|
| Swipe Left | Move one lane left |
| Swipe Right | Move one lane right |
| Swipe Up | Jump |
| Swipe Down | Slide |

Also support keyboard controls for desktop development and testing:

- Arrow Left / A: Move left.
- Arrow Right / D: Move right.
- Arrow Up / W / Space: Jump.
- Arrow Down / S: Slide.

Prevent accidental repeated inputs from causing uncontrolled movement.

---

# 4. Obstacles

Create configurable obstacles.

Initial obstacle types:

1. Road barriers.
2. Traffic cones.
3. Parked cars.
4. Construction barriers.
5. Roadblocks.
6. Low overhead obstacles requiring sliding.
7. Obstacles requiring jumping.

Each obstacle must have clearly defined collision dimensions and behavior.

### Obstacle rules

- Some obstacles require lane switching.
- Some require jumping.
- Some require sliding.
- Some block an entire lane.
- Obstacle combinations must remain fair and avoid unavoidable collisions.

Do not generate impossible obstacle combinations.

Always maintain at least one reasonable path for survival.

---

# 5. Collectibles

Add coins along the running path.

Coins should be positioned across all three lanes.

The player collects coins by running through them.

Requirements:

- Coin pickup detection.
- Collection animation.
- Coin counter.
- Coin collection sound if existing audio infrastructure supports it.
- Coin despawn after collection.

Use object pooling for coins where practical.

Coins collected during City Rush should be handled according to the existing game economy.

Do not introduce a duplicate currency system.

---

# 6. Power-Ups

Implement simple temporary power-ups.

### Coin Magnet

Attract nearby coins toward the player for a limited duration.

### Shield

Protect the player from one collision.

### Speed Boost

Temporarily increase forward movement speed or provide a short protected boost.

### Coin Multiplier

Temporarily increase the value of collected coins.

Requirements:

- Power-up duration.
- Visual indicator.
- Activation feedback.
- Expiration handling.
- Correct interaction with existing gameplay state.

Power-ups should be optional enhancements, not mandatory for completing the game.

---

# 7. Difficulty Progression

The game should gradually become harder as the run continues.

Increase difficulty through:

- Running speed.
- Obstacle frequency.
- Obstacle combinations.
- Lane-switching challenges.
- Collectible placement.

Avoid sudden difficulty spikes.

The player must have enough time to understand and react to upcoming obstacles.

Use configurable difficulty parameters rather than scattering hardcoded values throughout gameplay logic.

---

# 8. Endless Track Generation

Build an endless track using reusable road sections.

Requirements:

- Generate road sections ahead of the player.
- Remove or recycle sections behind the player.
- Maintain consistent road alignment.
- Generate obstacles and collectibles on available sections.
- Prevent gaps between road sections.
- Avoid generating impossible obstacle patterns.

Use object pooling for:

- Road sections.
- Obstacles.
- Coins.
- Power-ups.

Do not continuously create and destroy large numbers of objects.

### Environment variety

Introduce variation using:

- Different building arrangements.
- Roadside objects.
- Trees.
- Streetlights.
- Vehicles.
- Decorative elements.

Keep the environment visually interesting without expensive scene complexity.

---

# 9. Scoring System

Calculate score using meaningful gameplay metrics.

Suggested score inputs:

- Distance travelled.
- Coins collected.
- Survival milestones.

Display:

- Current score.
- Distance.
- Coins collected.
- Best score.
- Active power-up.

Best score must persist using the existing save system.

---

# 10. Collision and Game Over

Implement reliable collision detection.

Collision checks should account for:

- Player position.
- Current lane.
- Jumping state.
- Sliding state.
- Obstacle dimensions.
- Active shield.

When the player collides with an obstacle:

- Consume an active shield if available.
- Otherwise end the run.

The game-over screen should display:

- Final score.
- Distance travelled.
- Coins collected.
- Best score.
- Restart button.
- Return to Game Lab button.

Prevent multiple game-over triggers from the same collision.

---

# 11. Reward and PC-Part Integration

City Rush must use the shared reward architecture established in STEP 1.

Suggested reward categories:

- Graphics cards.
- Processors.
- PC accessories.

Use existing PC-component definitions and inventory structures.

Do not create duplicate PC parts or a separate inventory.

Possible reward milestones:

- Distance milestones.
- Coin collection milestones.
- Run completion achievements.
- Performance-based rewards.

Reward calculations should be configurable.

Rewards must enter the existing player inventory and remain compatible with the existing PC installation system.

Do not make useful PC components obtainable only through premium currency.

---

# 12. Save and Progress

Use the existing save architecture.

Persist:

- Best distance.
- Best score.
- Total coins collected where supported.
- Completed achievements.
- Reward history where supported.

Do not reset existing Puzzle or Snake Escape progress.

Do not overwrite unrelated player save data.

---

# 13. Game UI

Create a polished game interface consistent with Gaming Zone Tycoon.

### Main gameplay UI

Display:

- Score.
- Distance.
- Coin count.
- Power-up status.
- Pause button.

### Pause screen

Include:

- Resume.
- Restart.
- Return to Game Lab.

Pause must actually stop gameplay and relevant timers.

### Game-over screen

Include:

- Final score.
- Distance.
- Coins collected.
- Best score.
- Earned rewards, if any.
- Play Again.
- Return to Game Lab.

Avoid excessive UI elements that hide the gameplay.

---

# 14. Audio and Feedback

Where existing audio infrastructure is available, add suitable effects for:

- Coin collection.
- Jumping.
- Sliding.
- Shield activation.
- Collision.
- Game over.

Use lightweight sounds.

Provide appropriate mute handling if supported by the existing settings system.

---

# 15. Mobile Performance

This is a mobile-focused game.

Prioritize smooth performance on mid-range Android devices.

Requirements:

- Low-poly assets.
- Efficient materials.
- Limited dynamic lighting.
- Avoid expensive real-time shadows.
- Reuse geometry where possible.
- Object pooling.
- Efficient collision checks.
- Avoid unnecessary allocations inside animation loops.
- Limit unnecessary draw calls.
- Clean up resources when leaving the game.

Do not load unnecessary high-resolution textures.

The game should not negatively affect the performance of the main Gaming Zone Tycoon scene.

---

# 16. Implementation Order

Implement and test in this order.

### Phase A — Basic Runner

- Create the City Rush game module.
- Register it as Game #3.
- Create the player.
- Create the road.
- Implement forward movement.
- Implement three lanes.
- Implement lane switching.

### Phase B — Player Actions

- Implement jumping.
- Implement sliding.
- Add character animation transitions.
- Add mobile swipe controls.
- Add desktop keyboard controls.

### Phase C — Gameplay Objects

- Add obstacles.
- Add collision detection.
- Add coins.
- Add collection logic.
- Add power-ups.

### Phase D — Endless World

- Add reusable road sections.
- Implement endless generation.
- Implement obstacle spawning.
- Implement object pooling.
- Add environmental variation.

### Phase E — Progression

- Implement scoring.
- Implement difficulty progression.
- Implement game-over.
- Implement restart and pause.

### Phase F — Integration

- Integrate with Game Lab.
- Integrate with existing save architecture.
- Integrate rewards and PC inventory.
- Test navigation.
- Test mobile performance.

---

# 17. Acceptance Checklist

- [ ] City Rush appears as Game #3.
- [ ] City Rush launches through Game Lab.
- [ ] Player movement works.
- [ ] Three-lane system works.
- [ ] Lane switching is smooth.
- [ ] Jumping works.
- [ ] Sliding works.
- [ ] Swipe controls work.
- [ ] Keyboard controls work.
- [ ] Obstacles spawn correctly.
- [