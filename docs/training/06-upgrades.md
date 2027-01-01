# 06  Upgrade equipment

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Compare revenue, popularity and costs before investing.

**When to offer** — First selection of an owned, upgradable gaming item.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | thinking | Select a component to compare its next level. | Use the actual selected PC, accessory or activity upgrade. |
| 2 | guide | Compare income and popularity, then check the extra power and cooling. | Show current and proposed values with their real units. Label hourly rates separately from session estimates. |
| 3 | happy | Your upgrade is ready. Here's what changed. | After completion show actual differences and any new utility warning. |

## Completion and recovery

- [ ] Complete when the comparison has been reviewed. Show the success line only after a real upgrade finishes.
- [ ] At max level show current benefits. If unavailable, show the real blocker and allow dismissal without buying.
- [ ] Save the last acknowledged step under `training.upgrades`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Verify one PC component, one non-PC item, one capped item and a cancelled upgrade. Do not invent bonuses for unchanged stats.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/data/EquipmentBalance.ts)
