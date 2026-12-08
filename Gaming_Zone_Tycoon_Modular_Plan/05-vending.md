# Phase 05 — Food and drink amenities

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md).

**Scope:** Split vending, preserve legacy stock and connect refill tasks.

## Original plan requirements

### 4.4 Food and drink vending

Separate food and drink machines with individual stock, models, quality, prices, service duration, condition and revenue. Food needs electricity and stock; drinks need electricity, water and stock (intentional gameplay abstraction). Preserve existing vending stock and upgrades during migration; classify legacy machines without duplicating value. Café partnership remains intact. Cooking Rush remains separate.

| Level | Stock | Service seconds | Quality |
|---|---:|---:|---|
| 1 | 20 | 12 | Basic |
| 2 | 40 | 10 | Standard |
| 3 | 75 | 8 | Good |
| 4 | 120 | 6 | Premium |
| 5 | 200 | 4 | Luxury |

Attendants refill from paid supplies; higher tiers improve variety, speed and satisfaction. Keep food and drink inventory separate.

### Food/drinks

Out-of-stock or offline machines cannot accept new customers. Hungry/thirsty guests seek alternatives, wait or leave. Do not penalize guests who do not need the unavailable product. Prevent double consumption and double payment.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Customer needs and satisfaction](06-customer-needs-mood.md).

## Game Zone implementation

New lounges start with one snack machine and one drink machine. Existing vending machines migrate to drink vending at their saved tier and exact remaining stock. Both types have five visual tiers, separate stock, wear, paid restocking, and separate daily revenue. Drink machines also draw from the water supply.

Visitors try another machine carrying the same product when their selected machine is unable to serve them. A stalled purchase times out without payment or stock loss. Continuous hunger and thirst tracking belongs to Phase 06. Manual visual verification is pending.
