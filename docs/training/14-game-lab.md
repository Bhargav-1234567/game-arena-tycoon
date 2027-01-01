# 14  Game Lab, parts, inventory and Store

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Follow one earned part through a PC upgrade to a compatible game.

**When to offer** — First Game Lab visit. Resume after actual wins, part rewards and installation.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | gamer | Pick a minigame. Your first five wins each earn a random PC part. | Show the remaining shared reward count. Offer rules for the chosen game. |
| 2 | excited | You earned a part! Open Inventory to see it. | Only after a saved reward. Show the real type and tier. |
| 3 | guide | Choose a PC and compare the part with what's installed. | Preview the affected slot, replacement and compatibility. |
| 4 | thinking | Check which games this PC can run. | Highlight the lowest required component and a compatible title if one exists. |
| 5 | gamer | Install a copy on this PC to add it to the library. | Explain one part or license per PC and the separate need for tournament copies. |
| 6 | proud | Completed paid sessions can attract a publisher. | Show progress for the specific game after a qualifying session. |

### Base campaign reference

| Campaign | XP level | Cost | Traffic bonus | Game days |
|---|---:|---:|---:|---:|
| Flyers | 1 | $150 | 10% | 1 |
| Newspaper | 5 | $400 | 20% | 2 |
| Web ads | 10 | $900 | 35% | 3 |
| TV ads | 20 | $2,500 | 55% | 4 |

A boost affects demand. It cannot guarantee a specific customer count. Office perks can change the quote.

## Completion and recovery

- [ ] Keep separate checkpoints for win, inventory inspection, equipment preview, license preview and session progress. Allow completion by reviewing examples.
- [ ] Do not grant tutorial items, consume copies or require a win. Handle all five rewards already claimed, no spare parts, and no eligible titles. Leave Game Pass unchanged.
- [ ] Save the last acknowledged step under `training.game-lab`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check failed saves, replay wins, ownership after replacement, uninstalled copies and expired licenses.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../docs/GAME_LIBRARY_PROGRESSION.md)
