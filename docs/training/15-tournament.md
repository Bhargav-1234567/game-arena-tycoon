# 15  Community tournaments and Tournament Plaza

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Learn how to plan a match, enter the separate hall, upgrade it and understand results.

**When to offer** — Offer community hosting at level 3. Independently reveal arena construction at level 10.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | host | You can host a local event with four working, compatible PCs. | At level 3 show community hosting and the actual prize quote. Explain reserved capacity. |
| 2 | excited | Tournament Plaza is ready across the road! | At level 10 point to the build pad. Show $4,800 as the construction price, independent of expansion or past events. |
| 3 | guide | Use the entrance to visit your arena. | Explain the loading screen, continuing lounge operations, and the return doorway. |
| 4 | manager | Build on the glowing pads. Select an installed item to upgrade it. | Show a valid pad or a specific installed item between events. |
| 5 | thinking | Choose a league and check your costs before booking. | Show prize, fees, potential income, required copies and current blockers. |
| 6 | host | Watch the show clock and the live screens. | Offer optional cues for arrivals, play and results. Never interrupt a round. |
| 7 | celebrate | The trophy ceremony is here! Check your event results. | Show actual ticket, sponsor, VIP and vending outcomes where available. |
| 8 | analyst | After cleanup, check your progress toward the next league. | Show the saved result, remaining events and cooldown. |

## Completion and recovery

- [ ] Track hosting, construction, entry, upgrades and results independently. Completing an earlier lesson is never an arena gate.
- [ ] If built already, skip construction. If an event is active, defer purchase prompts. Re-entering must resume the current phase. Do not require watching the entire show.
- [ ] Save the last acknowledged step under `training.tournament`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check level 9 versus 10 on the starter map, all league gates, no double payout, cross-venue reload, unavailable upgrades and missing game copies.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/data/TournamentArena.ts)
