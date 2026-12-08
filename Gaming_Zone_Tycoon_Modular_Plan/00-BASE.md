# Gaming Zone Tycoon — Base implementation guide

Read this file before every phase. Implement only the requested phase; do not execute linked future phases automatically. The numbered files preserve the original plan, reorganized by dependency. All proposed numbers remain configurable.

## AI IDE workflow

1. Read this base and the requested phase. Read prerequisite files only for relevant contracts; inspect the actual repository and existing implementation.
2. Confirm prerequisites are implemented; if missing, report the blocker rather than silently implementing other phases.
3. Reuse existing systems and stable IDs. Make the smallest coherent change; keep shared contracts centralized.
4. Run existing build/tests and phase-specific acceptance checks. Report changed files, test results, remaining gaps and any deviations. Stop before the next phase.
5. Update the progress checklist only after verification.

## Phase index and progress

- [ ] [01 — Shared infrastructure foundation](01-foundation.md) — prerequisites: none
- [ ] [02 — Electricity and power allocation](02-electricity.md) — prerequisites: 01
- [ ] [03 — Water supply and cooling](03-water-cooling.md) — prerequisites: 01, 02
- [ ] [04 — Internet and server infrastructure](04-internet-server.md) — prerequisites: 01, 02, 03
- [ ] [05 — Food and drink amenities](05-vending.md) — prerequisites: 01, 02, 03
- [ ] [06 — Customer needs and satisfaction](06-customer-needs-mood.md) — prerequisites: 01, 02, 03, 04, 05
- [ ] [07 — Arrivals, popularity and repeat visits](07-arrivals-popularity.md) — prerequisites: 01, 06
- [ ] [08 — Maintenance, indicators and management UI](08-maintenance-ui.md) — prerequisites: 01, 02, 03, 04, 05, 06, 07
- [ ] [09 — Independent Tournament Plaza](09-tournament-plaza.md) — prerequisites: 01, 02, 03, 04, 05, 06, 07, 08
- [ ] [10 — Economy, reports and final regression](10-economy-testing.md) — prerequisites: 01, 02, 03, 04, 05, 06, 07, 08, 09

## Shared rules and original baseline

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

## Cross-phase integration rules

- Phase 01 defines contracts, not all resource implementations. Introduce each resource incrementally with safe defaults until its phase is complete.
- Every resource phase includes minimal build warnings, issue state, recovery, persistence, and relevant billing hooks. Phase 08 completes the polished UI; phase 10 reconciles reporting and accounting.
- Original section numbers are retained for traceability. The combined utility-room specification is intentionally repeated in phases 02 and 03; implement the room only once.
- No phase may break existing Game Lab, pass, inventory, licenses, placement or progression.
