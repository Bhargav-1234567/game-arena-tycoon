# Optional beginner missions

[Training plan](README.md)

P9 proposal only. These are examples for balancing. Tutorials work without missions. Skipping guidance must not prevent a player earning an approved mission reward.

| Milestone | Suggested one-time reward | Confirm from |
|---|---:|---|
| Serve five customers | $100 | Five distinct completed visits |
| Own a third PC | $150 | Saved station inventory |
| Upgrade a PC | 2 diamonds | First completed upgrade |
| Reach 60% popularity | $250 | Confirmed reputation |
| Hire an employee | 3 diamonds | Saved hire, excluding starting staff |
| Complete a tournament | 5 diamonds | Settled event ID |

Maximum proposed grants per save are $500 and 10 diamonds. Review the effect on early purchases before enabling. Decide how existing saves qualify before release.

- [ ] Use a stable mission ID. Persist completion and reward together via the owning save system. Use WorkshopSystem for diamond changes.
- [ ] On failed persistence roll back the grant and completion together. Verify retries, reloads, replay and repeated completion events cannot duplicate rewards.
- [ ] Keep tutorial replays informational and independent of payouts.
