# COOKING RUSH — COMPLETE GAMEPLAY AND VISUAL REDESIGN
## Side-View 2D / 2.5D Cooking Simulator

# 1. OBJECTIVE

Completely redesign the existing Cooking Rush mini-game.

The current implementation looks like a dashboard or an ingredient-selection form. This is NOT the intended gameplay experience.

We want a proper side-view cooking simulator inspired by the general gameplay style of popular mobile cooking games.

The player should feel like they are operating a small restaurant kitchen, preparing food and serving customers before their patience runs out.

**IMPORTANT: Use Option B — Side-view Cooking Simulator. Do not implement an isometric restaurant environment.**

The final game should have:

- A visible restaurant kitchen.
- Animated customer characters.
- A visible cooking counter.
- Ingredient objects.
- Cooking and preparation stations.
- Food preparation animations.
- Completed food items.
- Customer serving interactions.
- Customer patience and waiting animations.

This should feel like an actual mini-game, not a web application.

---

# 2. VISUAL REFERENCE AND ART DIRECTION

Use a colorful, stylized cartoon art style.

The visual direction should be similar to polished mobile cooking games.

### Art style

- Side-view 2D or lightweight 2.5D.
- Colorful cartoon characters.
- Stylized food illustrations.
- Attractive kitchen environment.
- Smooth character animations.
- Clean and readable objects.
- Soft shadows and layered backgrounds.
- Bright and welcoming restaurant atmosphere.

Avoid:

- Dashboard-style layouts.
- E-commerce-style cards.
- Large rectangular information panels.
- Ingredient selection forms.
- Excessive text.
- Generic emoji as the primary visual assets.

Use existing project assets where appropriate. If assets are missing, create suitable lightweight game assets using the existing asset pipeline.

Do not introduce unnecessary external dependencies.

---

# 3. GAME SCREEN LAYOUT

The game should use a side-view restaurant layout.

Divide the gameplay screen into three main visual areas.

## AREA A — CUSTOMER COUNTER

Position customers on one side of the screen.

Requirements:

- Customers arrive and stand near the counter.
- Each customer has a visible character model.
- Display a food-order bubble above the customer.
- Show the customer's patience bar.
- Customers should have waiting animations.
- Customers should react when served.
- Customers should leave after receiving their order.
- Dissatisfied customers should display an appropriate reaction before leaving.

When multiple customers arrive, they should form a visible queue.

The player must be able to identify which customer ordered which food.

## AREA B — COOKING COUNTER

The middle section should contain the actual cooking environment.

Display:

- Preparation counter.
- Chopping board.
- Cooking stove or pan.
- Food preparation area.
- Plates.
- Serving area.

Food preparation should happen visually on this counter.

For example:

- Ingredients appear on the chopping board.
- A sandwich is assembled.
- A burger is prepared.
- Fries are cooked.
- Completed food is placed on a plate.

Do not represent the entire cooking process using text and progress bars.

## AREA C — INGREDIENT STORAGE

Display ingredients as visible objects near the cooking area.

Initial ingredients:

- Bread.
- Cheese.
- Tomato.
- Onion.
- Lettuce.
- Potato.
- Patty.
- Bun.
- Sauce.
- Salt.

Each ingredient should have its own visual representation.

The player should interact with these objects through tapping or dragging.

---

# 4. CORE GAMEPLAY LOOP

The complete gameplay loop should work as follows:

1. Customer enters the restaurant.
2. Customer moves to the waiting counter.
3. Customer displays their desired food in an order bubble.
4. The player identifies the requested recipe.
5. The player selects the required ingredients.
6. Ingredients are moved to the preparation station.
7. The player performs the required preparation actions.
8. Food preparation takes the configured amount of time.
9. Completed food becomes available.
10. The player serves the correct customer.
11. Customer reacts positively and leaves.
12. The next customer is served.

The game should feel active and responsive throughout this process.

---

# 5. INGREDIENT INTERACTION

Do not use the current implementation where ingredients are simply displayed as a grid of buttons.

Instead, create visible ingredient objects.

### Interaction

Support:

- Tap to select an ingredient.
- Drag and drop where practical.
- Visual feedback when an ingredient is selected.
- Visual feedback when an ingredient is placed on the preparation area.
- Remove or reset incorrectly selected ingredients.

On mobile, interactions must work with touch input.

On desktop, mouse interaction should also work.

### Ingredient placement

When an ingredient is selected:

- Show a visual selection effect.
- Move or animate it toward the preparation area.
- Display it on the preparation counter.
- Update the current recipe state.

Use actual ingredient visuals instead of only changing text.

---

# 6. RECIPE SYSTEM

Keep the recipe system data-driven.

Initial recipes:

| Food | Required Ingredients | Preparation |
|---|---|---|
| Veg Sandwich | Bread, Tomato, Cheese | Assemble |
| Cheese Burger | Bun, Patty, Cheese, Sauce | Cook and assemble |
| French Fries | Potato, Salt | Cut and fry |
| Veg Burger | Bun, Patty, Lettuce, Tomato | Cook and assemble |
| Special Sandwich | Bread, Cheese, Onion, Sauce | Assemble |

Each recipe should define:

- Unique ID.
- Display name.
- Required ingredients.
- Preparation duration.
- Required cooking station.
- Preparation steps.
- Food visual asset.
- Difficulty.

Do not hardcode recipe logic into individual UI components.

---

# 7. FOOD PREPARATION ANIMATIONS

Food preparation must be visually represented.

Examples:

### Veg Sandwich

1. Bread appears on the chopping board.
2. Tomato is placed on the bread.
3. Cheese is added.
4. Sandwich is assembled.
5. Completed sandwich appears on a plate.

### Cheese Burger

1. Bun is placed on the counter.
2. Patty is placed on the cooking station.
3. Cooking animation plays.
4. Cheese is added.
5. Sauce is added.
6. Burger is assembled.
7. Completed burger appears on a plate.

### French Fries

1. Potato is placed on the preparation area.
2. Cutting animation plays.
3. Potato pieces move into the fryer.
4. Cooking animation plays.
5. Completed fries appear in a serving container.

These are visual examples. Adapt the exact steps to the available assets and gameplay architecture.

Preparation should take time.

The player should be able to see the progress of food preparation.

---

# 8. CUSTOMER SYSTEM

Customers must be actual visible characters.

Each customer should have:

- Character appearance.
- Entry animation.
- Waiting animation.
- Food order.
- Patience timer.
- Satisfaction state.
- Serving animation.
- Exit animation.

### Customer variety

Create visual variations:

- Different character appearances.
- Different clothing colors.
- Different customer reactions.

Avoid making every customer look identical.

### Customer queue

Customers should form a queue when multiple orders are active.

The player should see all waiting customers.

Display their order bubbles clearly.

Do not allow one customer to visually hide another customer's order.

---

# 9. PATIENCE AND ORDER MANAGEMENT

Every customer has a patience timer.

Display a visible patience bar above or near the customer.

The patience bar should:

- Start full.
- Gradually decrease.
- Change color when patience is low.
- Show a warning when the customer is close to leaving.

When patience reaches zero:

- Customer becomes dissatisfied.
- Customer leaves.
- Order is marked as missed.
- Score is updated.
- Existing game failure rules are applied.

Do not decrease patience while the game is paused.

---

# 10. SERVING FOOD

Completed food should be visible on the serving counter.

The player must serve the correct food to the correct customer.

Interaction:

1. Select completed food.
2. Select the matching customer or serving target.
3. Validate the order.
4. Play the serving animation.
5. Update customer satisfaction.
6. Remove the completed order.
7. Make the customer leave.

Prevent incorrect food from being served to the wrong customer.

Provide clear feedback for successful and incorrect serving.

---

# 11. GAME PROGRESSION

Preserve the existing shift and difficulty system if already implemented.

Example progression:

### Easy

- One customer at a time.
- Simple recipes.
- Longer patience.
- Short preparation times.

### Medium

- Multiple customers.
- More recipe combinations.
- Moderate patience.
- More active cooking tasks.

### Hard

- More simultaneous orders.
- Complex recipes.
- Shorter patience.
- Greater preparation workload.

### Expert

- Busy restaurant.
- Multiple cooking tasks.
- Complex orders.
- Less time to serve customers.

Difficulty must increase gradually.

Do not introduce unfair difficulty spikes.

---

# 12. GAME HUD

The HUD should be minimal and gaming-focused.

Display:

- Current shift.
- Orders completed.
- Orders missed.
- Score.
- Customer satisfaction.
- Shared Game Lab lives.
- Diamond balance.
- Pause button.

Keep HUD elements near the screen edges.

The restaurant and cooking environment must occupy most of the screen.

Do not place large dashboard panels over the kitchen.

---

# 13. GAME STATES

Implement:

- Main game state.
- Customer arrival state.
- Waiting state.
- Ingredient selection state.
- Preparation state.
- Cooking state.
- Ready-to-serve state.
- Serving state.
- Customer leaving state.
- Pause state.
- Game-over state.
- Completion state.

Ensure state transitions are reliable.

Prevent duplicate preparation, serving or failure events.

---

# 14. GAME LAB INTEGRATION

Preserve the existing Game Lab integration.

Cooking Rush must remain:

- Game #04.
- Registered in the existing Game Lab.
- Launchable through the existing game navigation.
- Compatible with shared game-session management.

Do not create a separate game-launching system.

---

# 15. SHARED LIVES SYSTEM

Continue using the existing shared five-life system.

Do not introduce individual Cooking Rush lives.

Rules:

- Genuine game failure consumes one shared life.
- Successful completion consumes no life.
- Voluntary exit consumes no life.
- Pause consumes no life.
- Zero shared lives prevents starting Cooking Rush.

Use the centralized Lives Manager.

Do not implement duplicate life deduction logic.

---

# 16. REWARD AND INVENTORY INTEGRATION

Preserve existing reward integration.

Cooking Rush should continue using the shared reward architecture.

Suggested reward categories:

- Power supplies.
- Cooling systems.
- Storage devices.
- PC accessories.

Use existing PC-part definitions and inventory structures.

Do not create a separate inventory.

Do not break reward calculations or saved player progress.

---

# 17. TECHNICAL REQUIREMENTS

First inspect the existing project architecture.

Identify:

- Current Cooking Rush implementation.
- Existing game rendering system.
- Available character assets.
- Available food assets.
- Animation utilities.
- Input handling.
- Game state management.
- Save system.
- Reward integration.
- Shared lives integration.

Use the existing technology and conventions.

If the game uses React and Three.js, determine whether a lightweight 2D/2.5D implementation can be integrated cleanly without affecting the main Tycoon scene.

Do not introduce a large framework just for this mini-game.

Optimize for mobile:

- Efficient rendering.
- Lightweight assets.
- Reusable animations.
- Limited simultaneous effects.
- Proper cleanup.
- Responsive touch controls.

---

# 18. IMPLEMENTATION ORDER

### Phase 1 — Visual Environment

- Remove the dashboard-style cooking layout.
- Create the side-view restaurant background.
- Create cooking counters.
- Create ingredient storage.
- Create the customer counter.

### Phase 2 — Characters

- Add customer characters.
- Implement customer arrival.
- Implement waiting animation.
- Implement customer queue.
- Implement leaving animation.

### Phase 3 — Ingredients

- Create ingredient visual assets.
- Implement tap interaction.
- Implement drag-and-drop interaction where practical.
- Implement ingredient placement.
- Implement selection feedback.

### Phase 4 — Cooking

- Implement recipe validation.
- Implement food preparation.
- Implement cooking animations.
- Implement preparation timers.
- Implement completed food visuals.

### Phase 5 — Serving

- Implement serving counter.
- Implement customer-food matching.
- Implement serving animations.
- Implement satisfaction updates.

### Phase 6 — Integration

- Integrate the existing scoring system.
- Integrate difficulty progression.
- Integrate shared lives.
- Integrate rewards.
- Integrate save system.
- Test pause, restart and Game Lab navigation.

---

# 19. ACCEPTANCE CRITERIA

- [ ] Cooking Rush uses a side-view visual layout.
- [ ] No isometric restaurant environment.
- [ ] No dashboard-style ingredient selection form.
- [ ] Restaurant background is visible.
- [ ] Cooking stations are visible.
- [ ] Ingredients are visual objects.
- [ ] Ingredients can be interacted with.
- [ ] Customer characters are visible.
- [ ] Customers have different orders.
- [ ] Customer queue works.
- [ ] Order bubbles work.
- [ ] Patience bars work.
- [ ] Food preparation is visually represented.
- [ ] Cooking animations work.
- [ ] Completed food is visible.
- [ ] Food can be served to the correct customer.
- [ ] Customer reactions work.
- [ ] Scoring works.
- [ ] Difficulty progression works.
- [ ] Pause and resume work.
- [ ] Game-over handling works.
- [ ] Shared lives integration works.
- [ ] Reward integration works.
- [ ] Save data remains intact.
- [ ] Mobile touch controls work.
- [ ] Existing Game Lab functionality remains intact.

---

# 20. FINAL INSTRUCTIONS

The current Cooking Rush implementation must be treated as an incomplete prototype.

Do not merely improve its colors, cards or buttons.

Redesign the actual gameplay presentation.

The target is a colorful side-view cooking game where customers visibly arrive, place orders, wait, react and leave, while the player interacts with real visual ingredients and prepares food on a cooking counter.

**The restaurant must be the game. The UI must support the restaurant gameplay, not replace it.**

First inspect the current code and identify reusable logic. Preserve working systems, but replace the dashboard-style presentation with the intended side-view gameplay experience.

Do not mark the task complete until the player can complete an entire customer order through visual ingredient selection, preparation and serving.