# 03  Collect earnings

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Recognize the difference between recorded earnings and spendable cash.

**When to offer** — First positive, reachable cash pile in the current venue.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | cash | Your guest paid! Follow the green bills. | Highlight the actual pile that received the payment. |
| 2 | guide | Stand by the stack to collect it. | Point to the collection spot. Show the remaining balance as stacks transfer. |
| 3 | happy | Check your balance. That cash is ready to spend. | Briefly highlight the wallet and the real collected amount. |

## Completion and recovery

- [ ] Observe a successful pile-to-wallet transfer. Count the tutorial once per collection, not per animated stack.
- [ ] If the pile disappears, select another valid pile or defer. A VIP payment may be the first pile.
- [ ] Save the last acknowledged step under `training.collection`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check partial pickup, leaving mid-stack, reload and repeated collection. Never credit money from tutorial code.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/PhysicalCash.ts)
