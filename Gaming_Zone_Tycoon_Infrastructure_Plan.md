# Gaming Zone Tycoon — Infrastructure, Customer Experience & Operations

## 1. Objective and implementation contract

Extend the existing game into a connected business simulation: expansion increases resource demand; infrastructure determines operational availability and performance; customer experience determines satisfaction, reputation, arrivals and revenue. Preserve existing gameplay, models, progression, economy, Game Lab, pass, inventory and licenses. Do not rewrite working systems. All new numerical values below are configurable initial balancing proposals, not verified current values. Inspect existing code before choosing exact interfaces.

## 2. Existing baseline to preserve

- Starter lounge: reception, two PCs, two vending machines, arcade and sofa; 12 expansion stages; placement, rotation, footprint and path validation.
- Reception: up to four counters, three queued guests per counter, shortest reachable queue; manual or employee assignment.
- Street and bus arrivals: first bus after 24 seconds, subsequent intervals 30 seconds evening, 60 overnight, 45 otherwise; batches 1–12. Existing demand uses reputation, pricing, frontage and PC count.
- Outside patience 30 seconds; check-in/PC waiting 60 effective seconds; assistance slows patience drain; actual waiting tracked separately.
- Existing satisfaction starts at 88, subtracts 0.5 per wait second, up to 20 for litter and 10 for premium pricing; PC quality adds up to 10; VR and café have existing bonuses. Clamp 0–100.
- Reputation 0–100: paid service moves it 2.5% toward satisfaction; lost guest costs 0.35 points. Preserve upgrade/neighborhood bonuses.
- Economy: budget/standard/premium multipliers 0.8/1/1.2; premium unlock level 2; PC service 20 XP, other paid services 8 XP, daily service bonus 50 XP. Existing electricity $0.25/kWh, rent $100/day, daily bills and outstanding balances.
- Existing staff: receptionist, technician, janitor, attendant; repair, cleaning and refill tasks.
- PC component slots: CPU, GPU, RAM, SSD, PSU, cooling; five tiers each; individual game licenses and compatibility. Preserve all transactions.
- Existing AC five visual tiers; vending and arcade five tiers; sofa four tiers.
- VR wing unlock: expansion 7, business level 8, reputation 65%; maximum 10 systems. Tournament arena unlock level 6, five venue tiers, separate district location, tickets, sponsors and prizes.
- Existing browser-local saves, migrations, shift reports, scene labels and animations must remain compatible.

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

### 4.2 Internet and server room

One combined room, independent network and server capacities. Start with basic equipment. Each has five upgrade models and individual condition.

| Level | Network | Mbps | Server | Capacity units |
|---|---|---:|---|---:|
| 1 | Basic router | 100 | Basic | 100 |
| 2 | Gaming router | 300 | Gaming | 250 |
| 3 | Commercial | 1000 | Performance | 600 |
| 4 | Advanced fiber | 2500 | Enterprise | 1500 |
| 5 | Enterprise fiber | 10000 | Super | 3000 |

Effective bandwidth = min(operational network equipment capacity, subscribed ISP plan). Server capacity is separate fictional processing units. Servers need power, water and cooling; online services also need internet. Avoid circular dependency: network equipment does not require a functioning server to supply bandwidth.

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

### Electricity

Reserve essential infrastructure first: pumps, minimum server cooling, servers/network, reception and essential lighting. Then occupied stations, other cooling/amenities, existing unoccupied stations, new stations and decorative lighting. Within equal priority use stable commissioning order and ID. New equipment must not displace existing operational equipment merely because it was purchased later. On generator failure, shed lower-priority loads; restore automatically when capacity returns. Offline stations cannot accept guests. Existing guests become neutral initially, then angry if unresolved; offer reassignment, pause or proportional refund. Power loss to AC raises heat gradually. Prevent allocation oscillations and bootstrap deadlocks.

### Water

Above 30% normal; 15–30% warning; 1–15% critical; empty at 0. Prioritize cooling over drink vending when supply is scarce. Track volume and flow separately; never negative. Drink vending stops if supply unavailable; servers and water-cooled PCs/VR heat gradually, throttle and eventually shut down. Refill restores supply; temperature must recover before heat issue clears. Water shortage alone should not instantly anger every guest.

### Internet

Below 80% smooth; 80–100% warning; >100–120% occasional lag; >120–150% frequent lag; >150% severe lag/disconnect. Allocate bandwidth fairly or by activity priority; show actual affected sessions. Offline games unaffected. Reception falls back to manual mode. Game catalog should declare online/offline requirements.

### Server

Separate server overload causes login/loading delays, multiplayer interruptions and tournament result delays even when internet is healthy. Effective capacity depends on power, condition and temperature. Show distinct server overload and connectivity issues; propagate only to dependent services.

### Temperature

Ambient: 20–25°C comfortable, 26–29 warm, 30–34 uncomfortable, 35+ extremely uncomfortable. Internal PC: below 75 normal, 75–84 warning, 85–94 throttling, 95+ protective shutdown. These are simplified gameplay thresholds, not real hardware specifications. Configure VR, arcade and server thresholds separately. Heat rises with active load and occupancy and falls with cooling. Use bounded time-based updates; high heat increases thirst and wear. Low AC capacity affects comfort; high internal heat affects gaming performance.

### Food/drinks

Out-of-stock or offline machines cannot accept new customers. Hungry/thirsty guests seek alternatives, wait or leave. Do not penalize guests who do not need the unavailable product. Prevent double consumption and double payment.

## 7. Customer arrivals and lifecycle

Extend existing street and bus systems using a shared demand budget per property. Preserve bus cadence and batch limits as baseline. Demand depends on reputation, time, pricing, frontage, property size, equipment variety, installed games, marketing and events. Infrastructure reduces service capacity, not underlying popularity instantly. Cap physical admission and NPC count; excess demand becomes recorded lost/turned-away demand without spawning unlimited NPCs.

Customer profiles: casual gamer, hardcore gamer, VR enthusiast, arcade visitor, competitive gamer, social visitor, tournament participant/spectator, VIP. Each has preferred activity, budget, expected quality, patience, hunger, thirst, session duration and satisfaction. Higher reputation can attract more demanding profiles.

Lifecycle: arrive → check availability → reception or direct facility → reserve → walk → wait/use → optional food/drink/rest → payment → departure → final visit report. Preserve existing path checks, animations and reservations. If preferred equipment unavailable, wait on sofa, purchase amenities, switch compatible activity or leave. Bound retries; never reserve multiple gaming stations simultaneously. Release reservations on failure, departure, removal or path invalidation. Preserve existing patience limits and actual wait tracking.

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

## 13. Tournament Plaza

Use the same engine/catalogs and facility limits, but separate utility room, server/internet room, ACs, vending stock, customers, staff, temperatures, reputation and reports. Preserve existing arena unlock, venue tiers, match phases, teams, tickets, sponsors and prizes. Additional consumers: tournament PCs, scoreboard, lighting, sound and broadcasting. Spectators generate heat, litter, hunger and thirst.

Before event start, check operational stations, power reserve, bandwidth, server capacity, cooling, water and expected audience supplies. Critical power/network/server/station failures block start; food shortage is a warning. Check predicted peak demand, not only idle load. During event: minor degradation → warning; severe interruption → pause, repair grace period, resume or cancel; record audience dissatisfaction, refunds and configurable sponsor penalties. Settle ticket/prize/refund transactions exactly once. Main lounge remains unaffected by plaza utility failures. Preserve existing tournament coupon behavior.

## 14. Economy and reporting

Integrate existing ledger: electricity actual kWh at existing tariff, water supplied, internet subscription, food/drink supplies, maintenance, wages and refunds. Do not double-charge old and new electricity calculations. Keep capital purchases, operating costs and bill settlements distinct. Fuel and unpaid-bill outages are future options unless explicitly enabled; avoid surprise changes to existing billing. Interrupted sessions receive proportional refund or charge only delivered service, never both. Preserve XP, VIP and coupon semantics.

Shift reports: arrivals, admitted/served/lost guests, average wait, satisfaction, mood distribution, repeat visits, revenue by service/property, resource costs, peak utilization, downtime, stockouts, refunds and primary loss reasons. One primary loss reason per visit plus secondary causes; no duplicate counts. Provide actionable recommendations based on actual bottlenecks. Combined owner ledger and individual property reports.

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

## 18. Implementation roadmap

1. Foundation: property IDs, shared resource engine, catalogs, migrations, tests.
2. Electricity: utility room, five generators/five tiers, allocation, build previews, offline/recovery and billing integration.
3. Water and cooling: tanks, refill, AC placement, ambient/internal temperature, heat effects.
4. Internet/server: room, plans, racks, game-specific requirements, overload and lag.
5. Amenities: separate food/drink vending, stock, dependencies and attendant tasks.
6. Customer needs/mood: hunger, thirst, comfort, live satisfaction, recovery and decisions.
7. Demand/reputation: shared bus/street budget, profiles, repeat visits and loss reasons.
8. UI: infrastructure panel, inspectors, overlays, scene labels and reports. Add minimal debugging/status UI in earlier phases as needed.
9. Tournament Plaza: independent instance, spectators, readiness, interruptions and accounting.
10. Balance and regression: economy, progression, performance, migration, edge cases and playtesting.

Each phase must compile, pass relevant tests and preserve previous behavior before starting the next. Keep balancing constants centralized. Do not implement all phases in one uncontrolled refactor.

## 19. Priority and future scope

Essential: resource dependencies, power priority, separate server/network capacity, water/cooling, individual needs, mood recovery, automatic recovery, multiple issues, build previews, maintenance and independent plaza resources. High priority: online/offline game classification, repeat customers, refunds, crowding, plans, complaints and readiness checks. Future: restrooms, fuel, seasonal heatwaves, solar/battery backup, VIP amenities, emergency events and specialized staff. Do not introduce future mechanics in initial phases without approval.

## 20. Balancing target and open decisions

Ten well-managed PCs should potentially outperform thirty poorly managed PCs. Expansion must create meaningful decisions without constant micromanagement. Verify starter capacity, upgrade prices, resource units, game-time scaling, customer session lengths, recovery delays, refund policy and maximum NPC count against actual code and playtests. Server/network maximum five, numerical capacities, customer profiles, separate plaza reputation, ISP plans and visit-level reputation settlement are proposed enhancements rather than existing features. The source inventory describes the working tree but this plan does not independently verify repository code. No implementation is performed by this document.

Source baseline: user-provided `Game Zone Tycoon — current state` inventory, sections 1–7. New mechanics are design proposals from the planning discussion.
