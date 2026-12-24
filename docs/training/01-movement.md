# 01  Movement and camera

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Reach the reception desk and look around without losing control.

**When to offer** — First playable frame after onboarding screens close.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | welcome | Welcome! Let's find your reception desk. | Mark the staff side of an accessible counter. |
| 2 | guide | Use the joystick to walk toward the marker. | On desktop show actual bound keys. Respect the selected joystick side. |
| 3 | guide | Look around, then face your counter. | Offer pinch or wheel zoom in isometric view. Show the look control in first person. |

## Completion and recovery

- [ ] Detect player movement and arrival inside the desk interaction area. Camera practice is optional.
- [ ] If already there, acknowledge arrival. Recalculate the marker after a camera switch or layout change.
- [ ] Save the last acknowledged step under `training.movement`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Verify left and right controls, portrait, landscape, keyboard and first person. The pointer never covers the joystick.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/ui/ReceptionUI.ts)
