# 02  Open the lounge and check in a guest

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Open for business and understand customer requests and patience.

**When to offer** — First visit to a counter, or first unserved arrival.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | guide | Choose Open lounge when you're ready. | Highlight the actual open control if closed. |
| 2 | guide | Stand behind the counter to check in your guest. | Point to the staff position. If staffed, explain automatic service instead. |
| 3 | thinking | That icon shows what the guest came to play. | Name the requested activity. Show that a full service can have its own wait. |
| 4 | happy | Checked in! Watch where your guest goes. | Highlight the assigned station briefly, then dismiss. |

## Completion and recovery

- [ ] Observe an actual successful check-in, including one by a receptionist.
- [ ] Do not spawn a guest or force the lounge open. While waiting, release controls. If the guest leaves, use the next eligible arrival.
- [ ] Save the last acknowledged step under `training.reception`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check closed, already open, automated, no power and busy PC cases. A free non-PC request must still progress normally.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/CustomerSystem.ts)
