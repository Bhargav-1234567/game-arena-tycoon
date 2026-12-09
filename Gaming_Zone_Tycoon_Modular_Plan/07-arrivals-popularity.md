# Phase 07 — Arrivals, popularity and repeat visits

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [06](06-customer-needs-mood.md).

**Scope:** Connect live satisfaction to visit settlement and shared demand budget.

## Original plan requirements

## 7. Customer arrivals and lifecycle

Extend existing street and bus systems using a shared demand budget per property. Preserve bus cadence and batch limits as baseline. Demand depends on reputation, time, pricing, frontage, property size, equipment variety, installed games, marketing and events. Infrastructure reduces service capacity, not underlying popularity instantly. Cap physical admission and NPC count; excess demand becomes recorded lost/turned-away demand without spawning unlimited NPCs.

Customer profiles: casual gamer, hardcore gamer, VR enthusiast, arcade visitor, competitive gamer, social visitor, tournament participant/spectator, VIP. Each has preferred activity, budget, expected quality, patience, hunger, thirst, session duration and satisfaction. Higher reputation can attract more demanding profiles.

Lifecycle: arrive → check availability → reception or direct facility → reserve → walk → wait/use → optional food/drink/rest → payment → departure → final visit report. Preserve existing path checks, animations and reservations. If preferred equipment unavailable, wait on sofa, purchase amenities, switch compatible activity or leave. Bound retries; never reserve multiple gaming stations simultaneously. Release reservations on failure, departure, removal or path invalidation. Preserve existing patience limits and actual wait tracking.

## 9. Popularity, demand and repeat visitors

Keep reputation distinct from live average satisfaction, demand and capacity. Preserve existing reputation update formula as starting point; apply once per finalized visit rather than repeatedly for every incidental purchase (explicit proposed change; preserve payment/XP per service). Lost visits use existing -0.35 rule once. Record primary and secondary causes. No duplicate loss and paid-visit reputation update for the same visit.

| Reputation | Demand multiplier |
|---|---:|
| 0–19 | .4 |
| 20–39 | .7 |
| 40–59 | 1 |
| 60–79 | 1.5 |
| 80–94 | 2 |
| 95–100 | 2.5 |

Use interpolation or smoothing to avoid abrupt spawn changes. Do not apply the old and new reputation demand multipliers simultaneously. Repeat visit probability by final satisfaction: 0–19: 0%; 20–39: 10%; 40–59: 30%; 60–74: 50%; 75–89: 75%; 90–100: 90%. Use bounded returning-customer pool, preferred activity and optional loyalty/VIP progression. Repeat visits draw from the same demand budget.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Maintenance, indicators and management UI](08-maintenance-ui.md).

## Game Zone implementation

Street demand and bus batches share a bounded budget. The 80% bus threshold and cadence are retained. Popularity, pricing, time, frontage, property expansion, amenities, installed titles, café partnership and a current neighborhood event affect demand. Full lounges record turnaways before building a character.

Guest profiles influence activity preference, direct-facility budget, patience and PC play time. Guests can fall back to reception or existing amenity routes. Cash and XP are posted per service. Popularity settles once per guest at departure, and the latest visit reports retain causes and final satisfaction. Repeat profiles and recent visit reports are kept in memory during the running game session. Tournament Plaza is outside this rollout.
