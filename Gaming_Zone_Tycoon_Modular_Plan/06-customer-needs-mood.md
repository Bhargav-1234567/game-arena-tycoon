# Phase 06 — Customer needs and satisfaction

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md), [04](04-internet-server.md), [05](05-vending.md).

**Scope:** Extend existing customer lifecycle without replacing arrival scheduling yet.

## Original plan requirements

## 8. Customer needs and mood

Individual needs: hunger, thirst, comfort, cleanliness, gaming performance, service quality, entertainment, value, rest and personal space. Randomize initial hunger/thirst; increase with game time, thirst faster in heat. For both hunger and thirst: 0–39 no need, 40–69 optional purchase, 70–89 actively seek, 90–100 strong dissatisfaction if unmet. Satisfy need after successful service. Do not repeatedly seek inaccessible machines. Restrooms are future scope.

Live satisfaction starts from existing 88 baseline and existing pricing/wait/quality/litter rules. Add bounded condition penalties and bonuses, not repeated full deductions every tick. Maintain current conditions and historical interruption impact; recover gradually when fixed. Avoid double-counting one root cause (e.g. water → server heat → lag) in the same gaming-performance category.

| Factor | Suggested points |
|---|---:|
| Long wait | -5 to -20 (existing wait formula retained) |
| Power interruption | -10 to -35 |
| Minor/severe lag | -5 / -25 |
| Server interruption | -10 to -25 |
| Equipment overheating | -10 to -25 |
| Ambient heat | -5 to -20 |
| Unmet hunger | -10 to -20 |
| Unmet thirst | -10 to -25 |
| Dirt | -5 to -20 (existing litter rule) |
| Crowding | -5 to -15 |
| Breakdown | -15 to -30 |
| Poor value | -15 (avoid duplicate premium penalty) |
| Excellent gameplay | +10 |
| Comfortable room | +5 |
| Quick service | +5 |
| Premium food/drink | +5 |
| Equipment quality | up to +10 (existing PC rule) |
| Helpful employee | +5 |
| Resolved problem | +5 to +15 bounded recovery |

Mood: angry 0–39, neutral 40–74, happy 75–100. Use delayed threshold transitions. Severe lag/heat should drive angry mood if sustained; power interruption initially neutral, escalating if unresolved. These are effects on satisfaction, not unconditional global mood overrides. Example: 88 → 63 lag → 38 overheating → 65 after repair → 80 after successful completion. Clamp all scores 0–100. Customers can complain, switch, cancel or leave based on patience and mood.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Arrivals, popularity and repeat visits](07-arrivals-popularity.md).

## Game Zone implementation

Guests track individual hunger, thirst, satisfaction and delayed mood. Heat accelerates thirst. Guests can seek refreshments after PC play and try another vending machine when service fails. Severe unmet needs and angry customers affect refreshment feedback and queue patience.

Satisfaction uses existing prices, waiting, PC quality and litter with additional temperature, crowding, service and interruption effects. Concurrent equipment interruptions use the strongest penalty, which fades as service recovers. This phase uses existing arrival, check-in, payment and utility systems. Visual verification of badges and guest routing is manual.
