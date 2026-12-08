# Phase 01 — Shared infrastructure foundation

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** None.

**Scope:** Create shared contracts, property IDs, catalogs, allocation interfaces and save migration scaffolding; later phases implement resource-specific behavior.

## Original plan requirements

## 3. Shared architecture

Create one property-scoped infrastructure engine for GAME_ZONE and TOURNAMENT_PLAZA. Each property owns providers, consumers, resource pools, zones, customers, staff assignments, issues, satisfaction, reputation and operating costs. Share owner cash, diamonds, business progression and inventory, but never share utility capacity or stock. Brand reputation influence between properties is optional and must not transfer resource capacity.

Core loop: expansion → demand → resource allocation → equipment health → customer experience → satisfaction → reputation → arrivals → revenue → reinvestment.

## 4. Facilities and upgrade catalogs

| Facility | Maximum per property | Levels |
|---|---:|---:|
| Generator | 5 | 5 |
| Water tank | 5 | 5 |
| AC | 10 | 5 |
| Server rack | 5 (proposed) | 5 |
| Network unit | 5 (proposed) | 5 |
| Food vending | Placement limited | 5 |
| Drink vending | Placement limited | 5 |



## 5. Resource dependency and consumption

| Equipment | Active kW | Water L/game-hour | Mbps | Server units | Cooling |
|---|---:|---:|---:|---:|---|
| PC | .35 | .5 | 20* | 10* | Yes |
| VR | .8 | 1 | 50* | 25* | Yes |
| Arcade | .3 | 0 | 10* | 5* | Yes |
| Reception | .15 | 0 | 5 | 2* | Ambient |
| Food vending | .25 | 0 | 0 | 0 | No |
| Drink vending | .35 | 5 | 0 | 0 | No |
| Server | .6 | 5 | 0 | 0 | Yes |
| Network | .1 | 0 | 0 | 0 | Conditional |
| Pump | .2 | 0 | 0 | 0 | No |
| AC | Catalog | 0 | 0 | 0 | Provider |
| Lighting, scoreboard, broadcast, sound | Catalog | 0 | Conditional | Conditional | Ambient |
| Sofa, passive décor | 0 | 0 | 0 | 0 | No |

*Online/connected activity only. Offline games remain playable during network outages. Reception supports degraded manual mode. Tournament stations use the same catalog rules. Server internet connectivity is required for online services, not a fixed bandwidth charge unless configured.

Tier demand multipliers: 1.0, 1.25, 1.6, 2.1, 2.8. Apply only where relevant; do not multiply catalog values twice. CPU/GPU/PSU efficiency and cooling affect PC power and heat; chairs and desks do not. Track idle vs active power (example PC .08/.35 kW, VR .15/.8, food vending .1/.25). Track reserved peak power separately from actual consumption. Billing uses actual kWh only. Build previews show incremental demand, remaining capacity and affected equipment. Building beyond capacity is allowed but equipment remains offline until supplied.

## 6. Resource allocation and shortage behavior

Capacity utilization = requested demand / effective capacity. Handle zero capacity explicitly. Suggested bands: healthy below 80%, warning 80–<100%, overloaded 100–<120%, critical >=120%. Exactly 100% can still serve all demand. Use hysteresis and recovery delay. Actual allocated demand must never exceed available capacity.



## 15. Proposed technical modules

Adapt names to existing repository conventions, not a mandatory folder rewrite.

```text
src/data/infrastructure/  generators, waterTanks, airConditioners,
                          serverRacks, networkEquipment, internetPlans,
                          resourceRequirements
src/data/customerProfiles
src/systems/infrastructure/ InfrastructureSystem, ResourceAllocationSystem,
                            ElectricitySystem, WaterSystem, TemperatureSystem,
                            NetworkSystem, ServerSystem, EquipmentHealthSystem
src/systems/customers/ CustomerNeedsSystem, CustomerMoodSystem,
                       CustomerDemandSystem, CustomerDecisionSystem
src/entities/ Generator, WaterTank, AirConditioner, ServerRack,
              NetworkEquipment, FoodVendingMachine
src/ui/ InfrastructurePanel, ResourceInspector, CustomerInspector,
        EquipmentStatusIndicator, InfrastructureOverlay, TournamentReadinessPanel
```

Integrate with existing Game.ts, CustomerSystem.ts, Customer.ts, EconomySystem.ts, LoungeOperations.ts, Workforce.ts, PlacementSystem.ts, WorkshopSystem.ts, FacilityModels.ts, LoungeDesign.ts, VRRoom.ts, TournamentArena.ts, TournamentArenaScene.ts, TopBar.ts, StatsModal.ts and SaveManager.ts. Inspect actual interfaces first.

Data contracts: Property(id,type,providers,consumers,zones,resourcePools,issues,customers,staff,metrics); Provider(id,propertyId,type,tier,condition,capacity,position); Consumer(id,propertyId,type,requirements,allocation,occupancy,health,issues); Customer(id,propertyId,profile,needs,patience,satisfaction,mood,visitId,reservation); Issue(code,severity,rootCause,affectedIds,startedAt); Visit(id,services,wait,finalScore,departureReason,settled). Centralize resource requirements and issue codes; UI reads derived state rather than independently calculating shortages.

Simulation order: update provider condition and stock → allocate power → determine water flow → update heat/cooling → derive server/network capacity → allocate service resources → derive equipment issues → customer decisions and needs → satisfaction/mood → finalize visits/economy → publish UI changes. Use previous stable thermal state where needed to avoid circular calculations. Recompute on purchase, upgrade, removal, repair and occupancy changes. Use stable IDs and deterministic allocation.

## 16. Performance and persistence

Movement/animation every frame; resource allocation on change plus 1s; equipment health 1–2s; temperature and needs 2s; satisfaction 2–3s; demand 5s; mood on threshold change; reputation on visit finalization; billing by elapsed game time; labels on issue change. Use shared game clock, bounded fixed steps, spatial zones and cached catalogs. Pause and game-speed behavior must be consistent with existing simulation; Game Lab real-time lives remain unchanged. Avoid per-frame full scans and unbounded NPC pools.

Version save schema. Persist property IDs, provider levels/condition, water volume, stock, plans, commissioning order, temperatures, relevant customer/visit state and accounting markers. If existing saves do not persist active NPCs, safely release reservations and settle or cancel interrupted visits according to existing policy; do not invent completed payments. Rebuild derived allocations and issues after load. Migration grants sufficient starter infrastructure without charging existing players or resetting progression. Test repeated migration and save/reload.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

## Implementation status

Phase 01 is implemented for `GAME_ZONE`. The infrastructure catalog, allocator, and versioned save section are additive. Older saves load with an empty provider list. Provider provisioning, live allocation, billing integration, and scene/UI changes are deferred to their resource phases. The Tournament Plaza is outside the approved scope.

The build passed. All 135 unit tests passed on rerun, including allocation limits, ordering, and save compatibility. The existing full-crew save test failed intermittently during verification. Manual gameplay sign-off is pending.

**Next after approval:** [Electricity and power allocation](02-electricity.md).
