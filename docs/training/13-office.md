# 13  Manager Office and advertising

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Plan advertising that the lounge can support.

**When to offer** — First Manager Office interaction. Offer again when a new campaign unlocks.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | manager | Welcome to the office. You can plan ads and tournaments here. | Highlight the two features separately. |
| 2 | thinking | Check your free stations and queues before inviting more guests. | Summarize current demand and service bottlenecks. |
| 3 | promote | Compare each campaign's cost, boost and duration. | Use the live quote after office upgrades. Highlight one eligible choice. |
| 4 | analyst | Check how many visitors arrived during the campaign. | Show remaining time, campaign arrivals and slots. Avoid claiming every arrival came from the ad. |

### Role cards

| Role | Explain when | Show |
|---|---|---|
| Receptionist | Queues grow | Counter assignment and coverage |
| Cleaner | Litter accumulates | Cleanup jobs |
| Technician | Equipment needs service | Repair status |
| Attendant | Machines need stock | Refill jobs |

## Completion and recovery

- [ ] Finish on viewing a valid quote. Follow up only when a real campaign runs.
- [ ] Handle busy slots, unavailable tiers and insufficient cash. Do not automatically start a campaign or extend its duration.
- [ ] Save the last acknowledged step under `training.office`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check all four unlock thresholds, discounted costs and a full campaign list. Confirm previewing costs nothing.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/data/OfficeBusiness.ts)
