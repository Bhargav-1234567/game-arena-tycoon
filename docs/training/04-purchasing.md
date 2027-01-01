# 04  Spend cash on a build pad

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Buy an item and understand partial deposits.

**When to offer** — After first pickup, when an affordable build pad is visible.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | guide | See the glowing square? That's where your next item goes. | Prefer a PC pad and show its live price. |
| 2 | thinking | Check the cost before stepping onto the pad. | Show wallet, paid amount and remaining cost. Keep the player free to decline. |
| 3 | cash | Stay on the pad to pay in stacks. Step away to pause. | Show only while real spending is underway. |
| 4 | excited | It's built! Your new equipment is ready to inspect. | Highlight the purchased model after persistence succeeds. |

## Completion and recovery

- [ ] Observe a completed, saved purchase. Offer Later if the player chooses to save cash.
- [ ] Never push the character onto a payment pad. Resume from a saved deposit. If a pad moved, target its current ID.
- [ ] Save the last acknowledged step under `training.purchasing`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Verify an interrupted deposit, insufficient cash and failed purchase save. No false success, duplicate spending or skipped progress.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/PhysicalCash.ts)
