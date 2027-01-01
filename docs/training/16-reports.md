# 16  Daily report and profitability

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Distinguish revenue, collected cash, operating expenses and profit.

**When to offer** — First completed day when the player opens results.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | analyst | Let's see how your day went. | Highlight the actual report period and revenue sources. |
| 2 | cash | Earnings and cash in your wallet can differ. | Point to uncollected piles and the report's income totals. |
| 3 | thinking | Check wages, supplies and purchases before expanding. | Use the report's own categories and totals. Do not subtract a cost twice. |
| 4 | worried | Some guests left. Let's check what slowed service. | Only if losses are recorded. Show a measured cause if available. |
| 5 | proud | Choose one improvement for tomorrow. | Suggest one relevant action or show the strongest positive result. |

### Event reference

The arena construction pad requires XP level 10 alone. Hosting a specific league is separate. Local opens first. Each next league requires ten completed events in the preceding league. Country and International require the arena. A named game requires four permanent uninstalled copies. See [booking rules](../../src/systems/OfficeActions.ts).

| League | VIP arrivals |
|---|---|
| Local | 10% chance of one |
| Street | 30% chance of one |
| City | One guaranteed |
| Country | Two guaranteed |
| International | Three guaranteed |

### Eight-minute arena show

| Clock | What the player sees |
|---|---|
| 0:00 to 1:30 | Queue, then admission at 0:40 |
| 1:30 to 3:00 | VIPs or pre-show, team introductions and setup |
| 3:00 to 6:15 | Round 1, intermission, round 2, deciding round or highlights |
| 6:15 to 7:05 | Victory, then trophy ceremony at 6:35 |
| 7:05 to 8:00 | Departure, then cleanup at 7:40 |

Use live show phases. Do not run a separate tutorial clock.

## Completion and recovery

- [ ] Complete after the player reviews and closes the report. Do not block the next day.
- [ ] If no customers were served, suggest opening the lounge or checking power. When figures are missing, omit them. Use the latest complete report on replay.
- [ ] Save the last acknowledged step under `training.reports`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check profit, loss, no sales, uncollected money, tournament income, and rollover while reading. Do not close the lounge at night.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/ui/StatsModal.ts)
