# STEP 5 — SHARED GAME LIVES SYSTEM
## Global Health / Energy System for All Game Lab Mini-Games

### 1. Objective

Implement a shared Lives System for Gaming Zone Tycoon's Game Lab.

The system should work similarly to the life system in Candy Crush.

The player has a maximum of **5 lives**, shared across every mini-game.

The player does NOT receive separate lives for individual games.

The same five lives are used for:

1. Game #1 — Puzzle
2. Game #2 — Snake Escape
3. Game #3 — City Rush
4. Game #4 — Cooking Rush

The system must be centralized so future mini-games automatically use the same lives.

---

### 2. Core Rules

- Maximum lives: 5.
- Initial lives for a new player: 5.
- Every qualifying game failure consumes 1 life.
- Successful completion does not consume a life.
- Voluntarily exiting a game does not consume a life.
- Pausing a game does not consume a life.
- At zero lives, the player cannot start or continue playing any mini-game.
- Lives regenerate automatically over time.
- Each recovered life requires 30 minutes.
- Maximum lives remain capped at 5.

Make the recovery interval configurable.

Example:

```js
const LIFE_CONFIG = {
  maxLives: 5,
  initialLives: 5,
  recoveryIntervalMs: 30 * 60 * 1000
};
```

Adapt this configuration to the existing project architecture.

---

### 3. Shared Lives Architecture

Create one centralized Lives Manager.

Conceptual responsibilities:

- Current lives.
- Maximum lives.
- Life consumption.
- Automatic recovery.
- Recovery countdown.
- Game-play eligibility.
- Persistent save data.

All mini-games must use this same manager.

Do not create individual health systems inside Puzzle, Snake Escape, City Rush or Cooking Rush.

Suggested conceptual state:

```js
{
  currentLives: 5,
  maxLives: 5,
  recoveryIntervalMs: 1800000,
  nextRecoveryAt: null
}
```

Use the actual project's state management and persistence conventions.

---

### 4. Life Consumption Rules

A life should only be consumed when the player genuinely fails a game attempt.

#### Puzzle

Consume 1 life when:
- The player fails a level according to its existing failure conditions.

Do not consume a life when:
- The player completes the level.
- The player exits voluntarily.
- The player pauses the game.

#### Snake Escape

Consume 1 life when:
- The player fails a level according to its existing failure conditions.

Do not consume a life when:
- All required snakes escape successfully.
- The player exits voluntarily.
- The player pauses the game.

#### City Rush

Consume 1 life when:
- The player reaches a genuine game-over state due to collision or another existing failure condition.

Do not consume a life when:
- The player exits voluntarily before game over.
- The player pauses the game.

#### Cooking Rush

Consume 1 life when:
- The player reaches the actual game-over condition.
- The player fails the cooking session according to its existing rules.

Do not consume a life when:
- The player completes the session successfully.
- The player exits voluntarily.
- The player pauses the game.

Important:

A single failed attempt must never consume multiple lives.

Prevent duplicate life deductions caused by repeated game-over callbacks, animations or state updates.

---

### 5. Life Recovery System

Lives should regenerate automatically.

Recovery interval:

**30 minutes per life.**

Examples:

| Current Lives | Time Until Next Life |
|---|---|
| 0/5 | 30 minutes |
| 1/5 | 30 minutes |
| 2/5 | 30 minutes |
| 3/5 | 30 minutes |
| 4/5 | 30 minutes |
| 5/5 | No recovery required |

When the player loses a life:

- Start the recovery countdown if no recovery is already active.
- Recover one life after the configured interval.
- If the player has fewer than five lives, continue recovery for the next life.
- Stop recovery when the player reaches five lives.

Example:

Player starts with 5 lives.

1. Player fails: 4/5 lives.
2. After 30 minutes: 5/5 lives.

Another example:

Player starts with 5 lives.

1. Player fails: 4/5.
2. Player fails again: 3/5.
3. Player fails again: 2/5.
4. Player fails again: 1/5.
5. Player fails again: 0/5.

Recovery then works as follows:

- After 30 minutes: 1/5.
- After 60 minutes: 2/5.
- After 90 minutes: 3/5.
- After 120 minutes: 4/5.
- After 150 minutes: 5/5.

The recovery countdown must continue even when the player closes the game.

Use timestamps and calculate elapsed time when the game is opened again.

Do not depend only on JavaScript intervals running continuously.

---

### 6. Zero Lives Behaviour

This is a critical requirement.

When current lives reach zero:

- Puzzle cannot be started.
- Snake Escape cannot be started.
- City Rush cannot be started.
- Cooking Rush cannot be started.
- Future registered mini-games must also be blocked.

The player should still be able to:

- Open Game Lab.
- View all mini-games.
- View Parts Inventory.
- View diamond balance.
- View remaining recovery time.
- Exit Game Lab.

Do not allow gameplay to start through direct game-navigation routes that bypass the Game Lab UI.

The restriction must be enforced by the shared game-session entry logic, not only by disabling buttons.

---

### 7. Lives UI in Game Lab

Display the shared lives balance prominently in the Game Lab header.

Example:

❤️ 3/5

Also display the next recovery countdown.

Example:

❤️ 3/5
Next life in 18:42

Use attractive gaming-style heart icons.

The lives indicator should match the new gaming arcade UI design.

Do not make it look like a dashboard statistic.

### Visual states

**Full lives**
- Display all five hearts.
- No countdown needed.

**Partially depleted**
- Filled hearts represent remaining lives.
- Empty hearts represent lost lives.
- Display recovery countdown.

**Zero lives**
- Display all hearts as empty.
- Display a clear recovery message.
- Make it obvious why games cannot be started.

---

### 8. Zero Lives Screen / Message

When a player tries to start a game with zero lives, display a gaming-style modal or overlay.

Suggested content:

**OUT OF LIVES!**

You've used all your energy.

Your next life will be ready in:

**29:45**

Come back when your energy is restored.

The player should have a clear button to return to Game Lab.

Do not allow the player to bypass the restriction by restarting the game.

---

### 9. Individual Game UI Integration

Show the same shared lives balance inside every mini-game.

Examples:

- Puzzle: Display lives in its HUD.
- Snake Escape: Display lives near the level information.
- City Rush: Display lives in the gameplay HUD or pause interface.
- Cooking Rush: Display lives in the game header.

All displays must read from the same centralized Lives Manager.

A life lost in one game must immediately update the balance everywhere.

Do not maintain separate counters.

---

### 10. Persistence and Time Calculation

Persist the following:

- Current lives.
- Maximum lives.
- Timestamp of the next recovery.
- Recovery configuration if required.

When the application starts:

1. Load saved life data.
2. Calculate elapsed time since the last recovery checkpoint.
3. Restore all lives earned during the elapsed time.
4. Update the next recovery timestamp.
5. Cap lives at five.
6. Save the updated state.

Use the existing save system.

Handle cases where:

- The player closes the application.
- The device restarts.
- The player remains offline.
- The player returns after several hours.
- The player returns after several days.
- The player already has maximum lives.

Use defensive handling for invalid or missing timestamps.

Do not create duplicate save systems.

Note: Client-side clocks can be changed. Keep the implementation robust against accidental time changes, and do not treat a local timestamp as secure server-authoritative time.

---

### 11. Game Failure Integration

Create one shared API or callback for consuming a life.

Conceptual example:

```js
consumeLife({
  gameId: "game_03",
  reason: "game_over"
});
```

The actual API should follow the existing architecture.

Requirements:

- Validate that a life can be consumed.
- Prevent duplicate deductions.
- Update the shared balance.
- Start or continue recovery.
- Persist the updated state.
- Notify the Game Lab and active UI.

Each game must call the shared life-consumption mechanism only when its actual failure state is confirmed.

Do not place independent life-deduction logic throughout multiple components.

---

### 12. Implementation Requirements

Before implementation:

1. Inspect Game Lab Foundation.
2. Inspect all existing mini-game failure conditions.
3. Identify existing save and state-management systems.
4. Identify existing Game Lab navigation.
5. Design the centralized Lives Manager.

Implement the system without rewriting gameplay.

Do not modify existing game mechanics unnecessarily.

Do not introduce new premium currencies or payment requirements.

Do not make the life system game-specific.

---

### 13. Testing Checklist

- [ ] New player starts with 5 lives.
- [ ] All four games show the same balance.
- [ ] Failing Puzzle consumes exactly 1 life.
- [ ] Failing Snake Escape consumes exactly 1 life.
- [ ] City Rush game over consumes exactly 1 life.
- [ ] Failing Cooking Rush consumes exactly 1 life.
- [ ] Successful completion consumes no life.
- [ ] Voluntary exit consumes no life.
- [ ] Pause consumes no life.
- [ ] Duplicate game-over events cannot consume multiple lives.
- [ ] Recovery happens after 30 minutes.
- [ ] Recovery continues while the application is closed.
- [ ] Multiple missing lives recover sequentially.
- [ ] Recovery stops at 5 lives.
- [ ] All games are blocked at zero lives.
- [ ] Direct navigation cannot bypass zero-life restriction.
- [ ] Remaining recovery time is displayed correctly.
- [ ] Life balance persists after application restart.
- [ ] Existing game progress remains unaffected.

---

### 14. Final Instruction

Implement a centralized shared Lives System for the entire Game Lab.

All current and future mini-games must use the same five lives.

The life system must be reliable, persistent, visually clear and integrated into the existing Game Lab UI.

Do not rewrite individual game mechanics.

Do not create separate health systems.

Complete implementation and test all four mini-games before marking the feature complete.