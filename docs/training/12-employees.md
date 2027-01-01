# 12  Employee Room and automation

[Training plan](README.md) / [Alex artwork](alex-artwork.md)

**Player goal** — Match each job to a role and understand recurring wages.

**When to offer** — XP level 5 or the first opening of an already unlocked Employee Room.

## Guided moments

Show each line only when its action is relevant. If a task involves payment, let the player decide.

| Step | Alex image | Suggested dialogue | In-game guidance |
|---|---|---|---|
| 1 | manager | Your Employee Room is open. Let's meet the team. | Highlight its entrance and the staff controls. |
| 2 | thinking | Which job takes up most of your time? | Recommend one role using the current backlog. Show hiring cost and ongoing wages. |
| 3 | guide | Receptionists take available counters automatically. | Show current coverage. Never ask for manual assignment. |
| 4 | happy | Your team is helping. Check their work and wages here. | Point to the employee's real task or idle status and available raises. |

## Completion and recovery

- [ ] Complete on viewing a role and its cost. Hiring remains optional.
- [ ] If staff are already hired, show a current assignment. If no counter is available, explain the idle state without prompting another hire.
- [ ] Save the last acknowledged step under `training.employees`. Allow Later, Skip and replay without repeating any transaction.

## Acceptance checks

- [ ] Test the locked room, level 5, no funds, all counters staffed and existing employees after reload.
- [ ] Check the target remains visible on desktop and mobile, including both joystick sides and both camera modes.
- [ ] Restore midway through a lesson, then replay it with the action already complete.

[Current game reference](../../src/systems/StaffSystem.ts)
