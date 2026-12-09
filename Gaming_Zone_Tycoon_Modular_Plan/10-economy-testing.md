# Phase 10 — Economy, reports and final regression

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md), [04](04-internet-server.md), [05](05-vending.md), [06](06-customer-needs-mood.md), [07](07-arrivals-popularity.md), [08](08-maintenance-ui.md), [09](09-tournament-plaza.md).

**Scope:** Finalize reporting and regression; billing and transaction hooks must already be integrated incrementally in earlier phases.

## Original plan requirements

## 14. Economy and reporting

Integrate existing ledger: electricity actual kWh at existing tariff, water supplied, internet subscription, food/drink supplies, maintenance, wages and refunds. Do not double-charge old and new electricity calculations. Keep capital purchases, operating costs and bill settlements distinct. Fuel and unpaid-bill outages are future options unless explicitly enabled; avoid surprise changes to existing billing. Interrupted sessions receive proportional refund or charge only delivered service, never both. Preserve XP, VIP and coupon semantics.

Shift reports: arrivals, admitted/served/lost guests, average wait, satisfaction, mood distribution, repeat visits, revenue by service/property, resource costs, peak utilization, downtime, stockouts, refunds and primary loss reasons. One primary loss reason per visit plus secondary causes; no duplicate counts. Provide actionable recommendations based on actual bottlenecks. Combined owner ledger and individual property reports.

## 17. Edge cases and acceptance tests

- Build/upgrade beyond power capacity: preview warns, new equipment offline, existing stations retain allocation.
- Generator fails/removal: deterministic shedding, critical services prioritized, repair restores equipment automatically.
- Empty water: drinks stop, heat rises gradually; refill restores water, thermal recovery clears heat later.
- Server power loss/overload: only dependent online services degrade; offline games continue.
- AC loses power/moves or property expands: cooling recalculated, ambient temperature changes gradually.
- Empty food/drink stock: only customers with unmet needs penalized; alternatives and refill work.
- Reserved or occupied equipment fails: release/reassign/pause/refund as appropriate; no stuck NPCs.
- Multiple issues: preserve all, clear independently, avoid duplicate satisfaction penalties.
- Occupied PC cosmetic upgrade: retain existing guest behavior; manual moving restrictions preserved.
- Zero operational stations: bounded waiting/turnaways, no infinite queue or spawn loop.
- Tournament failure: no main lounge capacity change; event settlement idempotent.
- Save/reload, pause, speed changes and Game Lab: no duplicate charges, resource drain or reputation events.
- Zero capacity, exact capacity, threshold oscillation, simultaneous purchases and upgrades: no negative resources, NaN or flicker.
- No cash and no operational equipment: protect starter operations or provide limited emergency utility supply; avoid irreversible economic deadlock.
- Regression: existing Game Lab, pass, licenses, inventory, progression, staff, placement, café and arena remain functional.

## 20. Balancing target and open decisions

Ten well-managed PCs should potentially outperform thirty poorly managed PCs. Expansion must create meaningful decisions without constant micromanagement. Verify starter capacity, upgrade prices, resource units, game-time scaling, customer session lengths, recovery delays, refund policy and maximum NPC count against actual code and playtests. Server/network maximum five, numerical capacities, customer profiles, separate plaza reputation, ISP plans and visit-level reputation settlement are proposed enhancements rather than existing features. The source inventory describes the working tree but this plan does not independently verify repository code. No implementation is performed by this document.

Source baseline: user-provided `Game Zone Tycoon — current state` inventory, sections 1–7. New mechanics are design proposals from the planning discussion.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

## Game Zone implementation

The current and completed shift reports track arrivals, admissions, completed and lost visits, turnaways, returning visits, average wait, final satisfaction, mood, and primary loss reasons. Operations reports include service downtime, vending stockout time and peak power demand. Recommendations use the dominant observed bottleneck. Reports persist with the existing save format and older saves can omit the new fields.

The ledger distinguishes accrued electricity from cash bill payments, and reports supplies, water, payroll and purchases separately. New Game Zone electricity readings separate lounge power from any arena draw for the shift report. Legacy readings are carried forward as recorded. Interrupted PC visits still charge only for delivered time.

Recurring ISP and maintenance charges, emergency supply and a separate Tournament Plaza ledger remain outside the approved changes. New unit coverage verifies report round trips and midnight cost versus cash-flow accounting. Manual gameplay checks are pending for starter profitability, shop availability under prolonged outages, and visual report presentation.
