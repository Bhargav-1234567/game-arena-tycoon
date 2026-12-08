# Phase 09 — Independent Tournament Plaza

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md), [04](04-internet-server.md), [05](05-vending.md), [06](06-customer-needs-mood.md), [07](07-arrivals-popularity.md), [08](08-maintenance-ui.md).

**Scope:** Instantiate the same engine for the plaza; preserve event lifecycle.

## Original plan requirements

## 13. Tournament Plaza

Use the same engine/catalogs and facility limits, but separate utility room, server/internet room, ACs, vending stock, customers, staff, temperatures, reputation and reports. Preserve existing arena unlock, venue tiers, match phases, teams, tickets, sponsors and prizes. Additional consumers: tournament PCs, scoreboard, lighting, sound and broadcasting. Spectators generate heat, litter, hunger and thirst.

Before event start, check operational stations, power reserve, bandwidth, server capacity, cooling, water and expected audience supplies. Critical power/network/server/station failures block start; food shortage is a warning. Check predicted peak demand, not only idle load. During event: minor degradation → warning; severe interruption → pause, repair grace period, resume or cancel; record audience dissatisfaction, refunds and configurable sponsor penalties. Settle ticket/prize/refund transactions exactly once. Main lounge remains unaffected by plaza utility failures. Preserve existing tournament coupon behavior.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Economy, reports and final regression](10-economy-testing.md).
