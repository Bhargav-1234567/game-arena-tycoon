# Phase 03 — Water supply and cooling

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md).

**Scope:** Implement water tanks, pumps, ACs and thermal behavior; reuse phase 02 utility room and generator implementation.

## Original plan requirements

### 4.1 Water and electricity room

One combined room with one starter Level 1 generator and tank. Buy additional slots individually; each unit has a distinct model, capacity, condition and upgrade. Show electrical panels, pipes, pumps and status displays. Starter capacity must cover the migrated starter layout; adjust starter provisioning if necessary.

| Level | Generator | kW | Water tank | Litres |
|---|---|---:|---|---:|
| 1 | Basic | 5 | Basic | 500 |
| 2 | Standard | 12 | Standard | 1200 |
| 3 | Industrial | 25 | Commercial | 2500 |
| 4 | Advanced | 50 | Industrial | 5000 |
| 5 | Mega | 100 | Reservoir | 10000 |

Maximum 500 kW and 50,000 L. Electricity is capacity, water is stored consumable volume. Water has paid automatic refill and configurable flow/refill rate. Cooling water recirculates with small net consumption (gameplay abstraction). Initially generators represent supply capacity, not fuel-powered simulation; fuel is future scope.

### 4.3 Cooling

Convert existing decorative AC tiers into functional independently placeable units. Preserve existing visuals and migrate installed ACs. Maximum 10 per property. Coverage, room area, people, equipment heat, outdoor temperature and condition affect cooling.

| Level | AC | Cooling tons | Power kW |
|---|---|---:|---:|
| 1 | Basic split | 1 | 1 |
| 2 | Advanced split | 1.5 | 1.4 |
| 3 | Commercial | 2 | 1.8 |
| 4 | Ceiling | 3 | 2.6 |
| 5 | Industrial | 5 | 4 |

Maximum 50 tons. Maintain ambient zone temperature and separate equipment internal temperature. Internal PC cooling parts reduce equipment heat; ACs reduce ambient heat. Moving ACs or expanding rooms recalculates coverage. Avoid instantaneous temperature jumps.

### Water

Above 30% normal; 15–30% warning; 1–15% critical; empty at 0. Prioritize cooling over drink vending when supply is scarce. Track volume and flow separately; never negative. Drink vending stops if supply unavailable; servers and water-cooled PCs/VR heat gradually, throttle and eventually shut down. Refill restores supply; temperature must recover before heat issue clears. Water shortage alone should not instantly anger every guest.

### Temperature

Ambient: 20–25°C comfortable, 26–29 warm, 30–34 uncomfortable, 35+ extremely uncomfortable. Internal PC: below 75 normal, 75–84 warning, 85–94 throttling, 95+ protective shutdown. These are simplified gameplay thresholds, not real hardware specifications. Configure VR, arcade and server thresholds separately. Heat rises with active load and occupancy and falls with cooling. Use bounded time-based updates; high heat increases thirst and wear. Low AC capacity affects comfort; high internal heat affects gaming performance.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

## Water implementation status

Game Zone water is implemented. The Power & Water room starts with a full 500 L tank. Each property can install up to five tanks, with five tiers per tank. The powered pump supplies drink vending and refills tanks below 30% to 80% at $0.05 per litre delivered. Water costs have a separate ledger row. Empty storage or a power interruption pauses vending without consuming machine stock or charging guests. Temperature, cooling, and other water consumers are deferred.

## Cooling implementation status

The Game Zone has up to ten wall-mounted ACs with five visual tiers. The utilities panel lists units and allows purchases, upgrades and moves between available mounts. Legacy AC tiers migrate to individual units. Mounts follow the lounge bounds as it expands.

Cooling uses spare generator capacity in the thermal simulation. The panel reports supplied units, projected draw, average ambient temperature and peak equipment temperature. Occupancy, active equipment, outdoor temperature, AC position and installed PC cooling parts influence these readings.

Pending approval: adding AC draw to billed power and applying heat effects to customer needs, equipment wear and service availability. Water-cooled equipment and cooling-water priority also remain pending. Manual visual verification is pending.
