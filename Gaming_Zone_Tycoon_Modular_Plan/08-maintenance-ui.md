# Phase 08 — Maintenance, indicators and management UI

**Required:** [Base guide](00-BASE.md).

**Prerequisites:** [01](01-foundation.md), [02](02-electricity.md), [03](03-water-cooling.md), [04](04-internet-server.md), [05](05-vending.md), [06](06-customer-needs-mood.md), [07](07-arrivals-popularity.md).

**Scope:** Complete staff integration and UI; earlier phases should already expose minimal operational status.

## Original plan requirements

## 10. Equipment states and visual feedback

Separate occupancy (available/reserved/occupied), operational health (healthy/degraded/offline/broken/maintenance/upgrading) and stock status. Maintain multiple issue reasons simultaneously. Derive assignability from these states. Degraded equipment may accept guests if service is viable; offline/broken/empty equipment cannot.

| Issue | Icon | Display above |
|---|---|---|
| NO_ELECTRICITY | ⚡ | All affected electrical equipment including reception, server, AC, vending, arcade, PC, VR, tournament equipment |
| LOW_WATER | 💧 | Tank, drink vending, server; other directly affected water consumers in inspector |
| HIGH_TEMPERATURE | 🌡️ | PC, VR, arcade, server |
| HIGH_AMBIENT_HEAT | ☀️ | Room/zone |
| LOW_CONNECTIVITY | 📶 | PC, VR, connected arcade, reception |
| SERVER_OVERLOAD | 🖥️ | Server and affected online stations |
| FOOD_OUT_OF_STOCK | 🍔 | Food vending |
| DRINK_OUT_OF_STOCK | 🥤 | Drink vending |
| HUNGRY / THIRSTY | 🍔 / 💧 | Customer |
| EQUIPMENT_BROKEN / MAINTENANCE_REQUIRED | 🔧 | Equipment |
| DIRTY | 🧹 | Affected location |
| LONG_WAIT | ⏳ | Customer |
| Mood | 😡 / 😐 / 😊 | Customer |

Show highest severity issue prominently; additional icons/inspector list. Clear each issue automatically only when resolved. Do not permanently show healthy icons. Mood appears on change, selection or customer overlay. Use existing scene label system, camera-facing indicators, distance culling and pooling to avoid clutter.

## 11. Infrastructure management UI

Add game-styled Infrastructure HUD entry, not an e-commerce dashboard. Property switcher: Game Zone / Tournament Plaza. Show live satisfaction, reputation, electricity demand/capacity, water remaining/refill, internet bandwidth, server load, room temperature, food/drink stock, active issues and affected equipment counts. Resource inspector: installed units, tier, condition, upgrade price, capacity gain, actual/reserved/peak demand, operating cost and recommended action. Build preview warns about resource deficits and projected impacts. Scene overlay highlights affected equipment; selecting issue focuses relevant room/item. Customer inspector shows mood, needs, current activity, patience and reasons. Provide clear upgrade/repair/refill navigation.

## 12. Staff and maintenance

Receptionist: admission, assignment, queues, complaints. Technician: PC/VR/arcade and infrastructure repairs. Janitor: litter/spills/bins. Attendant: food/drink refill and assistance. Optional later roles: network engineer and utility engineer. Existing technicians can handle infrastructure initially. Reuse workforce task scheduling, service paths and animations. Staff repair faults but cannot create missing installed capacity. Tasks have priority, reservation and cancellation; prevent two workers servicing same issue. Property assignment prevents simultaneous work in both venues.

Condition model: excellent 100% effective capacity, worn 90%, poor 70%, broken 0%; suggested condition thresholds >=80, 40–79, 1–39, 0. Overload and heat accelerate wear; preventive maintenance restores condition. High-tier equipment can be more reliable and efficient. Keep manual player repairs available. Do not make capacity shortage itself a repair task.

## Completion gate

- Verify all requirements in this phase and relevant cases in [final acceptance tests](10-economy-testing.md).
- Build and run applicable tests; verify existing behavior and save compatibility.
- Record completed work, test results, and unresolved blockers in the implementation report.
- Do not start the next phase automatically.

**Next:** [Independent Tournament Plaza](09-tournament-plaza.md).

## Game Zone implementation

The Infrastructure panel combines live utility readings with popularity, guest satisfaction, stock and issue locations. The scene reuses the activity badges and manual service markers. Guest badge tooltips expose mood, hunger, thirst and patience.

Technicians and the player can service worn generators, routers, servers and ACs. Jobs use existing reservation and repair progress. Worn assets lose capacity and severe server conditions increase wear. Capacity shortages use upgrade guidance. Visual and live route verification remains manual.
