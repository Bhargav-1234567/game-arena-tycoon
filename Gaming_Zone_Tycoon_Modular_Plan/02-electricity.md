# Phase 02 — Electricity and power allocation

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md).

**Scope:** Implement generator and power portions only; water room slots may be scaffolded but water behavior belongs to phase 03.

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

### Electricity

Reserve essential infrastructure first: pumps, minimum server cooling, servers/network, reception and essential lighting. Then occupied stations, other cooling/amenities, existing unoccupied stations, new stations and decorative lighting. Within equal priority use stable commissioning order and ID. New equipment must not displace existing operational equipment merely because it was purchased later. On generator failure, shed lower-priority loads; restore automatically when capacity returns. Offline stations cannot accept guests. Existing guests become neutral initially, then angry if unresolved; offer reassignment, pause or proportional refund. Power loss to AC raises heat gradually. Prevent allocation oscillations and bootstrap deadlocks.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

## Implementation status

Game Zone electricity is implemented. Power & Water occupies the rear-right corner and the reserved Internet & Server room occupies the rear-left corner. Each room has its own entrance. Both follow their respective outer corners during expansion. Existing saves keep their furniture and receive generation capacity based on installed peak demand. If an older layout blocks the Power & Water room, its controls remain available through the HUD.

Generator condition can be restored from the panel at no charge. The electricity tariff and arena load calculation remain unchanged. Water, cooling, internet, server, and worker repair routing are deferred to their respective phases.

The production build and 139 unit tests passed. Manual layout and gameplay sign-off is pending.

**Next after approval:** [Water supply and cooling](03-water-cooling.md).
