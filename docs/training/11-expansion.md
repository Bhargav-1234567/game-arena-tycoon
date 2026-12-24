# 11  New items, XP and expansion

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Understand why an item has appeared and how to unlock more floor space.

**When to offer** — First newly visible purchase pad or first XP unlock.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | excited | You unlocked something new! Let's find it. | Use the actual item name and location. |
| 2 | guide | Look for the glowing build pad. | Highlight an unobstructed route. A new unlock does not spend cash. |
| 3 | thinking | Check what your next expansion still needs. | Show only unmet requirements using the current progression rules. |
| 4 | proud | More space! Check the new paths and rooms. | After a successful expansion refresh all pointers. |

### Show me where

| Problem | Destination | Alex |
|---|---|---|
| Power overload | Power card and available supply upgrade | alert |
| Equipment or people cooling | Matching cooling meter and eligible AC option | sweating |
| Water low | Tank and available refill action | thirsty |
| Food or drinks low | Specific vending machine | restock |
| Litter | Accessible dirty spot or cleaner | disgusted |
| Breakdown | Affected machine and service action | repair |
| Long reception wait | Unstaffed desk or staffing panel | worried |

Example with illustrative values only: "You need 42 kW and have 36 kW. Find 6 kW more capacity." Replace all three numbers with the live reading. Offer Show me where and Got it.

## Completion and recovery

- [ ] Complete after viewing the new item or requirement list. Record expansion help separately.
- [ ] Bundle multiple unlocks into one summary. Ignore debug unlocks. Empty Coming Soon rooms have no equipment purchase instructions.
- [ ] Save the last acknowledged step under `training.expansion`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check counters at levels 5 and 15, a utility warning and an expansion with missing requirements. Test a saved partial payment.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/data/PurchaseProgression.ts)
