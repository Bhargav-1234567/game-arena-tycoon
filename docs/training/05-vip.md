# 05  Welcome a VIP

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Recognize the crown, serve the visitor and locate the VIP payout.

**When to offer** — First organic or invited VIP arrival in the Game Zone.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | vip | That crown means a VIP has arrived. | Point to the VIP when visible. Keep the queue readable. |
| 2 | guide | Keep reception running and a station available. | Show the visit status. Do not instruct players to move guests manually. |
| 3 | cash | Your VIP left a bonus. Look for the special cash stack. | Use the credited counter and actual payout. |
| 4 | proud | Check the stars you gained from the visit. | Use the actual change after the popularity cap. |

## Completion and recovery

- [ ] Mark the visit explained after payment or departure. Offer pickup help separately if the pile remains.
- [ ] If the visitor leaves early, explain the actual outcome. Never require an ad, invitation or a second visit to dismiss.
- [ ] Save the last acknowledged step under `training.vip`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Verify a saved VIP visit, unsuccessful service, capped popularity and one payment. Arena VIPs use lesson 15.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/VipVisits.ts)
