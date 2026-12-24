# 08  Utilities and supplies

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Read capacity versus stock and choose a remedy.

**When to offer** — First Utilities visit or first warning, whichever occurs first.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | guide | Open Utilities to check what your lounge needs. | Focus the affected card or start with power. |
| 2 | alert | Your equipment needs more power than you supply. | Only on overload. Point to the eligible generator or upgrade. |
| 3 | sweating | It's getting hot! Check which cooling meter is high. | Distinguish equipment cooling from people cooling and show the appropriate capacity options. |
| 4 | thirsty | Water is getting low. Check your tank. | Show remaining litres and available refill or expansion action. |
| 5 | restock | Check snacks and drinks separately. | Point to the relevant vending stock and refill action. |

### Demand reference

| Popularity | 0 | 20 | 40 | 60 | 80 | 95+ |
|---|---|---|---|---|---|---|
| Demand factor | 0.4x | 0.7x | 1x | 1.5x | 2x | 2.5x |

Interpolate between anchors. Traffic also depends on capacity, time and advertising. Satisfaction of 70+ improves the visit adjustment, 45 to 69 holds it steady, and below 45 reduces it. A lost customer costs 0.35 points. Use the live values from [EconomySystem](../../src/systems/EconomySystem.ts).

## Completion and recovery

- [ ] Track each card independently. Finish the introduction on inspection. Resolve each warning only from live status.
- [ ] Do not require all shortages to occur. If a build pad is unavailable show a current alternative. Keep hidden network and server systems out of training.
- [ ] Save the last acknowledged step under `training.utilities`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Verify healthy, warning and overload states, both cooling categories and declining water. Never display an unavailable action.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/InfrastructureSystem.ts)
