# 10  Understand and resolve alerts

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Read an alert, find the problem and confirm recovery.

**When to offer** — First occurrence of each actionable warning or critical alert.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | worried | A warning means you're getting close to a limit. | Show the actual reading and available capacity. |
| 2 | alert | Something needs attention. Tap the alert to find it. | On a critical event, identify the affected machine or resource. |
| 3 | guide | Here's where you can fix it. | Offer Show me where and one feasible action. Link to the matching utility or maintenance lesson. |
| 4 | relieved | That problem is fixed. Check the remaining alerts. | Confirm the selected alert cleared. Only say all clear if none remain. |

## Completion and recovery

- [ ] Track explanation and resolution separately for each alert category.
- [ ] Coalesce identical warnings. Escalate once if severity rises. Suppress stale tips when an alert clears on its own.
- [ ] Save the last acknowledged step under `training.alerts`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Test two simultaneous warnings, one clearing, recurrence, and a disabled purchase action. Do not show one prompt per affected PC.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/InfrastructureSystem.ts)
