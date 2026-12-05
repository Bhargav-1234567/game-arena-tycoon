# STEP 4 — COOKING RUSH
## Game #4 — Cooking Time-Management Simulator

### Objective

Implement Cooking Rush as Game #4 inside the existing Gaming Zone Tycoon Game Lab.

Create a small cooking and restaurant time-management simulator.

Customers arrive with different food orders. The player must select the correct ingredients, prepare the requested food and serve customers before their patience runs out.

The game should be easy to understand but increasingly challenging.

---

# 1. Existing Architecture Integration

Before implementation:

1. Inspect STEP 1 — Game Lab Foundation.
2. Inspect the existing Game Lab registry.
3. Inspect the completed mini-games.
4. Inspect shared game session handling.
5. Inspect existing save and progress systems.
6. Inspect existing reward and PC inventory integration.
7. Reuse existing UI, animation and audio utilities where appropriate.

Register Cooking Rush as:

```js
{
  id: "game_04",
  name: "Cooking Rush",
  description: "Prepare delicious food and serve customers before time runs out.",
  gameType: "cooking_rush",
  enabled: true,
  available: true,
  rewardPoolId: "cooking_rush_rewards"
}
```

Adapt this configuration to the existing registry.

Do not create a second Game Lab or duplicate shared systems.

---

# 2. Visual Direction

Create a small, attractive, stylized low-poly cooking counter or restaurant.

The environment should include:

- Cooking counter.
- Ingredient storage.
- Preparation area.
- Serving counter.
- Customer waiting area.
- Simple background decorations.

Use a visual style consistent with Gaming Zone Tycoon.

Reuse suitable existing assets where possible.

The game should feel like a complete mini-game, not just a collection of UI buttons.

---

# 3. Core Gameplay Loop

The gameplay loop:

1. A customer arrives.
2. The customer displays their food order.
3. The order enters the active customer queue.
4. The player selects the required ingredients.
5. The player starts food preparation.
6. Preparation takes a defined amount of time.
7. The food becomes ready.
8. The player serves the customer.
9. The customer leaves satisfied or dissatisfied.
10. The player receives a score based on performance.

The player should be able to manage multiple customers as difficulty increases.

---

# 4. Ingredient System

Create a configurable ingredient system.

Initial ingredients:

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

Each ingredient should have:

- Unique ID.
- Display name.
- Icon or visual representation.
- Optional category.

Do not hardcode ingredient logic into individual UI components.

Use reusable ingredient definitions.

---

# 5. Recipe System

Create a data-driven recipe system.

Initial recipes:

| Food | Required Ingredients | Preparation Time |
|---|---|---|
| Veg Sandwich | Bread, Tomato, Cheese | Short |
| Cheese Burger | Bun, Patty, Cheese, Sauce | Medium |
| French Fries | Potato, Salt | Short |
| Veg Burger | Bun, Patty, Lettuce, Tomato | Medium |
| Special Sandwich | Bread, Cheese, Onion, Sauce | Long |

These are initial examples.

Keep recipes configurable so additional food items can be added without rewriting the cooking engine.

Each recipe should define:

- Unique ID.
- Display name.
- Required ingredients.
- Preparation duration.
- Optional preparation steps.
- Food visual or icon.
- Difficulty category.

Validate the recipe data before starting preparation.

---

# 6. Customer System

Create a customer manager.

Each customer should have:

- Unique ID.
- Character appearance.
- Food order.
- Patience duration.
- Current patience.
- Waiting progress bar.
- Order status.
- Satisfaction result.

### Customer arrival

Customers should arrive progressively.

Start with one customer at a time.

Later introduce multiple customers with different orders.

Use a configurable arrival interval.

Avoid spawning too many customers simultaneously.

### Customer queue

Display active customers and their orders clearly.

The player should understand:

- Who ordered first.
- What each customer wants.
- How long each customer can wait.
- Which order is being prepared.
- Which order is ready to serve.

---

# 7. Customer Patience System

Every customer has a patience timer.

Display a waiting progress bar.

Patience decreases while the customer waits.

When patience reaches zero:

- The customer becomes dissatisfied.
- The customer leaves.
- The order is marked as missed.
- The player receives an appropriate penalty.

Customer patience should be configurable.

Use clear visual feedback:

- Normal patience.
- Low patience warning.
- Critical patience.
- Customer leaving.

Do not make patience decrease while the game is paused.

---

# 8. Ingredient Selection and Preparation

The player must select the correct ingredients for the customer's order.

### Preparation flow

1. Select a customer order.
2. Display the required recipe.
3. Display available ingredients.
4. Player selects ingredients.
5. Validate the selected ingredients.
6. Start preparation when the recipe is correct.
7. Display preparation progress.
8. Complete preparation.
9. Display ready food.
10. Allow the player to serve it.

### Validation rules

- All required ingredients must be selected.
- Missing ingredients prevent preparation.
- Incorrect ingredient combinations must not produce the requested food.
- Prevent accidental duplicate ingredient selection unless a recipe requires multiple quantities.
- Give clear feedback for incorrect combinations.

### Preparation timer

Every recipe has a preparation duration.

During preparation:

- Show a progress bar.
- Prevent invalid repeated preparation starts.
- Track the associated customer order.
- Complete the order when the timer finishes.

The player must be able to manage other customers while an order is being prepared if the gameplay design supports multiple active orders.

Do not freeze the entire game during one preparation.

---

# 9. Serving System

Once the food is prepared:

- Display the completed food.
- Show which customer ordered it.
- Allow the player to serve it.
- Update the customer's satisfaction.
- Remove the completed order from the active queue.
- Trigger the customer's leaving animation.

Prevent serving food to the wrong customer.

---

# 10. Scoring and Satisfaction

Track:

- Orders completed.
- Orders missed.
- Correct ingredients.
- Preparation efficiency.
- Customer satisfaction.
- Total score.

Suggested scoring:

- Correct order: positive score.
- Fast service: bonus score.
- Customer leaving: penalty.
- Incorrect preparation: penalty or wasted time.

Make scoring configurable.

The player should be rewarded for efficient order management, not simply clicking quickly.

---

# 11. Difficulty Progression

Start with:

**Easy**
- One customer at a time.
- Simple recipes.
- Longer patience.
- Short preparation times.

**Medium**
- Multiple customers.
- More recipe combinations.
- Moderate patience.
- Longer preparation times.

**Hard**
- More simultaneous orders.
- More ingredients.
- Complicated recipes.
- Shorter patience.
- Greater preparation workload.

**Expert**
- Busy customer queue.
- Complex recipes.
- Multiple preparation tasks.
- Less time to serve customers.

Difficulty should increase gradually and remain fair.

Use configurable parameters.

---

# 12. Game Session and Game Over

A cooking session should have a defined objective.

Possible session objectives:

- Complete a target number of orders.
- Reach a target score.
- Survive a defined service period.

Use a configurable session mode.

Game over can occur when:

- The player misses too many orders.
- The player reaches the session failure limit.
- The service period ends.

The result screen should display:

- Total orders.
- Completed orders.
- Missed orders.
- Customer satisfaction.
- Total score.
- Best score.
- Earned rewards, if any.
- Restart button.
- Return to Game Lab button.

---

# 13. Reward and PC-Part Integration

Cooking Rush must use the shared reward architecture established in STEP 1.

Suggested reward categories:

- Power supplies.
- Cooling systems.
- Storage devices.
- PC accessories.

Use existing PC-component definitions and inventory formats.

Do not create duplicate PC-part records or a separate inventory.

Possible reward milestones:

- Complete a session.
- Complete a target number of orders.
- Maintain high customer satisfaction.
- Reach score milestones.
- Complete difficult sessions.

Rewards must enter the existing player inventory and remain compatible with the existing PC installation system.

Do not make useful PC components obtainable only through premium currency.

---

# 14. Save and Progress

Use the existing save architecture.

Persist:

- Highest unlocked level, if applicable.
- Completed sessions.
- Best score.
- Total completed orders where supported.
- Achievements.
- Reward history where supported.

Do not overwrite progress from Game #1, Game #2 or Game #3.

---

# 15. UI Requirements

Create a clean cooking interface.

### Main screen

Display:

- Customer queue.
- Customer orders.
- Patience bars.
- Available ingredients.
- Recipe details.
- Preparation progress.
- Serve controls.
- Current score.
- Pause button.

### Pause screen

Include:

- Resume.
- Restart.
- Return to Game Lab.

Pause must stop all relevant gameplay timers, including:

- Customer patience.
- Preparation timers.
- Session timer.
- Customer arrival scheduling.

### Completion screen

Display:

- Orders completed.
- Orders missed.
- Customer satisfaction.
- Final score.
- Best score.
- Rewards.
- Play Again.
- Return to Game Lab.

---

# 16. Audio and Animations

Where existing infrastructure supports audio, add suitable effects:

- Customer arrival.
- Ingredient selection.
- Cooking completion.
- Food serving.
- Customer satisfaction.
- Customer leaving.
- Game over.

Add simple animations:

- Customer arrival and departure.
- Ingredient selection feedback.
- Food preparation.
- Completed food presentation.
- Customer reaction.

Keep animations lightweight and responsive.

---

# 17. Performance Requirements

- Use efficient customer spawning.
- Reuse customer assets where possible.
- Avoid unnecessary scene updates.
- Avoid excessive particle effects.
- Keep timers manageable.
- Clean up completed customer objects.
- Prevent duplicate timer execution.
- Ensure pausing and resuming works correctly.

The game must run smoothly on mid-range Android devices.

---

# 18. Implementation Order

### Phase A — Game Foundation

- Create Cooking Rush module.
- Register as Game #4.
- Create cooking environment.
- Create basic UI.
- Implement game session lifecycle.

### Phase B — Ingredients and Recipes

- Create ingredient definitions.
- Create recipe definitions.
- Implement ingredient selection.
- Implement recipe validation.

### Phase C — Customers

- Implement customer spawning.
- Implement order generation.
- Implement customer queue.
- Implement patience timers.
- Implement customer leaving.

### Phase D — Cooking

- Implement preparation logic.
- Implement preparation timers.
- Implement ready-food state.
- Implement serving system.

### Phase E — Progression

- Implement scoring.
- Implement customer satisfaction.
- Implement difficulty progression.
- Implement session completion.
- Implement game-over conditions.

### Phase F — Integration

- Integrate with Game Lab.
- Integrate save system.
- Integrate reward system.
- Integrate existing PC inventory.
- Test navigation and Android performance.

---

# 19. Acceptance Checklist

- [ ] Cooking Rush appears as Game #4.
- [ ] Game launches through Game Lab.
- [ ] Cooking environment renders correctly.
- [ ] Customers arrive correctly.
- [ ] Customers display different orders.
- [ ] Ingredients can be selected.
- [ ] Recipe validation works.
- [ ] Preparation timers work.
- [ ] Multiple orders can be managed.
- [ ] Customer patience decreases correctly.
- [ ] Customers leave when patience expires.
- [ ] Completed food can be served.
- [ ] Serving updates customer satisfaction.
- [ ] Scoring works.
- [ ] Difficulty progression works.
- [ ] Game-over conditions work.
- [ ] Pause and resume work correctly.
- [ ] All gameplay timers pause correctly.
- [ ] Restart works.
- [ ] Best score persists.
- [ ] Reward integration works.
- [ ] PC parts enter existing inventory.
- [ ] Returning to Game Lab works.
- [ ] Previous mini-games remain functional.

---

# 20. Final Instructions

First inspect the existing codebase and the Game Lab architecture.

Implement Cooking Rush as an independent mini-game module.

Reuse existing navigation, session handling, save architecture, reward handling and inventory integration.

Do not rebuild these shared systems.

Do not implement placeholder gameplay and mark it complete.

The cooking simulator must be genuinely playable with customers, orders, ingredients, preparation, patience, serving, scoring and game-over handling.

Prioritize responsive controls, understandable gameplay, visual feedback and mobile performance.

After completion, provide:

1. Files created.
2. Files modified.
3. Gameplay systems implemented.
4. Shared systems reused.
5. Testing performed.
6. Remaining bugs or limitations.

**Complete and verify STEP 4. Then perform a final integration test of all four mini-games inside Game Lab.**