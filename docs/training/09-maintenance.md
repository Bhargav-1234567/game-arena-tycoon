# 09  Cleaning, repair and restocking

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Handle routine jobs manually and learn when staff can take over.

**When to offer** — First visible litter, service request or empty machine.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | disgusted | Yikes! Let's get that rubbish off the floor. | Mark the nearest reachable piece of litter and show the cleaning action. |
| 2 | guide | Move close and let the cleaning action finish. | Show the actual vacuum or pickup interaction. If a cleaner is already working, let them finish. |
| 3 | repair | That wrench means this machine needs attention. | Open its service options or show the technician assigned to it. |
| 4 | restock | This machine needs a refill. | Highlight the depleted stock and any cost. |
| 5 | happy | All clear. That spot is back in business. | Use a message specific to the completed job. |

## Completion and recovery

- [ ] Record each job type when its real completion is reported. Keep unseen job tips available independently.
- [ ] Avoid directing the player to a job that another worker has already claimed. Drop the marker when the problem disappears.
- [ ] Save the last acknowledged step under `training.maintenance`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Check manual cleaning, employee cleanup, repair during a queue and a refill with insufficient cash.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/Workforce.ts)
