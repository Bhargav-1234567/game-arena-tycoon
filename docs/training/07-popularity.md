# 07  Popularity and demand

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Connect the star meter to business growth and service quality.

**When to offer** — First meaningful change in popularity, after the initial cash lesson.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | proud | Great visits build your reputation. | Highlight the star meter and the actual change. |
| 2 | thinking | More popularity can attract more guests. Can your lounge serve them? | Compare service capacity with demand. |
| 3 | worried | Guests who leave unserved cost you popularity. | On a real loss, identify the relevant queue, outage or service issue. |
| 4 | guide | Check your busiest counter before advertising. | Offer a link to the relevant report. |

## Completion and recovery

- [ ] Complete when the player reviews the meter. Show the first loss tip separately on a real loss.
- [ ] Do not imply that night reduces popularity. At 100% explain the cap. Avoid guessing why a rating changed.
- [ ] Save the last acknowledged step under `training.popularity`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check gain, neutral visit, loss and cap. Separate the visit satisfaction adjustment from activity rewards.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/GuestDemand.ts)
