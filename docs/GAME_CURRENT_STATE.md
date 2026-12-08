# Game Zone Tycoon — current state

This inventory describes the systems wired into the current working tree. It is based on the game code and catalogs. The last section records the planning gaps for customer operations and amenities.

## 1. Lounge, building, and district

| Area | Implemented behavior |
| --- | --- |
| Starter lounge | The starter layout places one reception counter, two PC stations, two vending machines, an arcade cabinet, and a sofa. The entrance, reception, waiting area, and gaming floor have defined zones and passages. Waiting-area fixtures include a table, lamp, and plants. |
| Build and move | Grid placement, rotation, and previews check footprints, walls, chair approaches, service access, and paths. Furniture upgrades that change the footprint search for a nearby valid position and rotation if the current spot fails. Occupied PCs retain their guest during chair and desk upgrades. Manual moving of an occupied station remains restricted. |
| Reception | The first counter starts in the lounge. The reception inspector adds adjacent counters up to four, extending the reception area as needed. Counters have their own queues and visual upgrade tiers. A player at the counter can assign a guest to a PC, and hired receptionists can handle assigned counters. |
| Interiors | Entrance, walls, lighting, air conditioning, and display décor have five visual tiers each. The lounge uses floor finishes, posters, neon accents, fixtures, and plants. More details on what air conditioning does today appear in section 7. |
| Expansion and neighborhood | The starter property has 12 purchasable expansion stages. The wider district contains streets, buses, vehicle and pedestrian movement, nearby businesses, parking, a café, and a separate arena. The game has lounge and district cameras, lighting presets and an automatic day/night mode, façade upgrades, a café partnership, and a Neighborhood Cup objective. |

Code references — [Game setup](../src/game/Game.ts), [World layout](../src/data/world-layout.ts), [Placement](../src/systems/PlacementSystem.ts), [Interior finishes](../src/data/LoungeDesign.ts), [Neighborhood](../src/systems/NeighborhoodSystem.ts).

## 2. Customers, waiting, and popularity

1. **Arrivals.** Customers can come from street spawning or the bus. The bus starts with a 24-second countdown on a fresh district state and then runs every 30 seconds during the evening peak, 60 seconds overnight, and 45 seconds otherwise. Batch size ranges from 1 to 12 and uses time of day, reputation, pricing, and PC count. Reputation and storefront frontage feed the street arrival interval, with pricing applied by the game.
2. **Admission and queues.** Guests follow routes across the street and into the lounge. When space is limited, guests can wait outside. Guests going to reception choose the shortest reachable queue, with walking distance breaking ties. Each counter accepts up to three queued guests. Available facilities can receive direct visits, and a guest awaiting a PC can use the waiting sofa.
3. **Waiting bar.** The patience bar shows how much waiting time remains. The outside limit is 30 seconds and the check-in or PC-wait limit is 60 seconds of effective waiting. Staff assistance can slow patience drain. The game tracks actual wait separately for reporting and the service score. A guest who runs out of patience leaves and counts as lost.
4. **Use and payment.** An assigned PC guest walks to the station, sits, plays, pays on completion, stands, and leaves or routes to a bin. Facilities reserve their use point and run their own session. Vending, arcade, and VR can generate payment. Sofa use provides waiting and recreational seating. Some guests request a performance PC.
5. **Satisfaction.** Paid sessions evaluate a score starting at 88. It loses 0.5 points per recorded wait second, up to 20 points for litter, and 10 points at premium pricing compared with standard pricing. A PC contributes up to 10 points from station quality, and VR has its own equipment-based bonus. The café partnership contributes to station quality through the existing neighborhood bonus. The economy clamps the final score to 0–100.
6. **Popularity.** The HUD uses one 0–100 reputation value. Each paid service moves it 2.5% of the way toward that guest’s satisfaction score. A lost guest costs 0.35 reputation points. Business and neighborhood upgrades can also change it. Higher reputation feeds demand, which can increase waiting and pull reputation back down if service capacity falls behind.

Code references — [Customer routing and scoring](../src/systems/CustomerSystem.ts), [Customer animation and visits](../src/entities/Customer.ts), [Bus and street demand](../src/game/Game.ts), [Reputation and billing](../src/systems/EconomySystem.ts).

## 3. Operations, progression, and money

| System | Implemented behavior |
| --- | --- |
| Business level | Paid PC sessions award 20 XP and other paid lounge services award 8 XP. A day with paid service awards 50 XP at rollover. Normal level is determined by cumulative XP with thresholds that rise each level. Vite dev mode displays and uses level 100 while the business still tracks actual XP. |
| Pricing and revenue | Budget, standard, and premium multiply service prices by 0.8, 1, and 1.2. Premium pricing requires business level 2. Completed service payments credit cash and track PC, vending, arcade, and VR separately. The arena also tracks ticket and sponsor revenue. Other income such as certain rewards has separate accounting. |
| Expenses and electricity | The ledger tracks purchases, wages, supplies, rent, electricity, bill payments, and arena prizes. Base rent accrues at $100 per game day. Electricity accrues at $0.25/kWh from baseline load plus PC, vending, arcade, VR, and arena usage. Rent and power become due at day rollover and outstanding amounts are paid as cash allows. Daily operating costs, capital purchases, and bill settlements are separate entries. |
| Shift results | Management reports service counts, lost guests, wait, and revenue alongside the financial ledger and operating controls. The completed-shift report rolls over with the in-game day. |
| Staff and maintenance | Receptionists, technicians, janitors, and attendants cover counter service, assistance and repairs, cleaning, and refills. Wages and raises affect operating costs. Wear, service tasks, vending stock, litter, spills, and bins already give the staff work to do. |

Code references — [Economy](../src/systems/EconomySystem.ts), [Shift operations](../src/systems/LoungeOperations.ts), [Workforce](../src/systems/Workforce.ts), [Management UI](../src/ui/StatsModal.ts).

## 4. Equipment, parts, and Game Store

- **PC battle stations** have independent upgrades for the tower, monitor, chair, desk, keyboard, mouse, speakers, and headphones. Tier models change their visual appearance. The inspector groups internal parts, installed games, and station upgrades into tabs.
- **Internal components** are separate inventory items across six slots — CPU, GPU, RAM, SSD, PSU, and cooling. Each slot has five part tiers and catalog images. The inventory tracks copies, and a specific owned component can be assigned to only one station at a time.
- **Game Store** is a separate entry point with a games catalog, cover artwork, tiered prices, and hardware requirements. High-tier eligibility checks a complete compatible build on one PC. A game license installs on one compatible PC at a time. Additional PCs require additional copies, and unused licenses remain in inventory. Game Lab rewards and timed rentals use the same license model.
- **Facilities** have tier-specific models. Sofas have four tiers, and vending machines and arcade cabinets each have five. Arcade tiers include seated racing equipment. Vending uses finite stock and can be refilled. Arcade cabinets can require repair.

Code references — [PC models](../src/entities/StationModels.ts), [Parts catalog](../src/data/parts.ts), [Store catalog](../src/data/GameStore.ts), [Inventory and license transactions](../src/systems/WorkshopSystem.ts), [Facility models](../src/entities/FacilityModels.ts).

## 5. Game Lab and the free and premium pass

| Feature | Implemented behavior |
| --- | --- |
| Build & Boot | Match-3 hardware puzzles across 100 levels with targets, move limits, hazards, and lifelines. |
| Snake Escape | A 12-level snake untangling puzzle. A snake exits if its forward path is clear. Other snakes can block the path. Boards vary in shape and arrangement. |
| City Rush | A 3D endless runner with obstacles and score-based progression. |
| Cooking Rush | A kitchen time-management game with timed orders, food preparation, cooking, and serving. |
| Shared lives | Five lives, with one life recovered every 30 real minutes. Refill coupons restore the pool and an unlimited-health coupon protects lives for 30 minutes. |
| Pass progression | A vertical, 50-level reward track with Free and Premium lanes, claim states, and increasing cumulative XP requirements. First clears award 10 Pass XP and 3 spare credits. Replays award 1 Pass XP and 1 spare credit. Part exchanges use credits and unlock requirements, with expert milestones for the highest tiers. |
| Free track | Cash, diamonds, and health-refill rewards, one Tier 3 SSD at level 26, and the Far Sky game license at level 50. |
| Premium track | Costs 250 diamonds. Includes larger currency rewards, three high-tier components, two game licenses, and the rental, VIP, unlimited-health, VR upgrade, tournament, and max-component-upgrade coupons. Eligible premium rewards can be claimed after buying the upgrade, including earlier levels. |

The tournament coupon covers one winner’s prize. VIP doubles the next paying guest’s bill. A game rental lasts 30 minutes, the VR coupon covers one equipment upgrade, and Max Upgrade raises one owned internal component to Tier 5.

Code references — [Game Lab registry](../src/gamelab/registry.ts), [Pass reward schedule](../src/data/GameLabPass.ts), [Progress, lives, and coupons](../src/systems/WorkshopSystem.ts).

## 6. VR, tournaments, UI, and saves

- **VR wing.** Unlock requires expansion stage 7, business level 8, and 65% reputation. The fixed wing starts with one system and grows as systems are purchased, up to 10 in a four-column arrangement of 4×4 bays. VR systems have five tiers, with independently upgradable equipment that changes the visuals. Guests use a circular treadmill with a headset and controller animation. Sessions generate revenue and draw power.
- **Tournament arena.** A separate, ticketed district venue with team stations, audience seating, equipment upgrades, and five venue tiers. It unlocks at business level 6. Matches progress through check-in, rounds, winner announcement and confetti, then a walkout phase. Generated teams have names and colors. Tickets, sponsors, and winner payouts feed the financial ledger.
- **Interface and characters.** The HUD shows key currencies and progression and provides access to management, district controls, Game Lab, inventory, and the Store. Scene labels show guest and equipment activity, including waiting, gaming, refill, and repair. Animated characters walk, sit, interact with stations, and use VR.
- **Persistence.** Browser-local saves cover economy, property, facilities, upgrades, workforce, district, Game Lab, parts, and game licenses. Workshop transactions handle rewards, claims, inventory, and license changes. Existing save migrations preserve station IDs and convert older inventory records.

Code references — [VR catalog](../src/data/VRRoom.ts), [Arena catalog](../src/data/TournamentArena.ts), [Arena scene](../src/systems/TournamentArenaScene.ts), [HUD](../src/ui/TopBar.ts), [Save manager](../src/services/SaveManager.ts).

## 7. Baseline for the next planning phase

| Topic | Existing foundation | Gap to plan |
| --- | --- | --- |
| Arrivals and capacity | Street arrivals, bus batches, reception queues, outside waiting, station reservation, and route checks. | Model visit intent, expected waits, repeat visits, and what guests do when their preferred activity is full. Decide how walk-ins and buses draw from the same demand. |
| Satisfaction and popularity | One service score and one reputation percentage with a demand feedback loop. | Decide which needs guests evaluate and when. Define how the player sees causes of lost guests and reputation changes, and separate service quality from any future marketing or demand boosts. |
| Food and water | Stocked, refillable vending machines, a café perk, and litter from consumption. Cooking Rush is a separate minigame. | Lounge-side food preparation or sales, drinking-water fixtures, hydration or hunger needs, product-specific stock, and their effect on guests. |
| Cooling | Five visual AC tiers and separate PC cooling components. | Room temperature, cooling zones and capacity, equipment heat, comfort effects, AC power draw, and breakdown behavior. |
| Server and internet | Per-PC game compatibility and a general technician role. | Server room, network equipment, plans, capacity, latency, outages, and how they affect different activities. |
| Electricity and backup | Metered consumption, daily bills, outstanding balances, and cash collection. | Electrical capacity, outages, consequences for unpaid bills, backup generation, automatic recovery, and priorities for critical equipment. |

The current simulation already links arrivals, wait, service, payments, reputation, staffing, and power costs. Future planning can define the new inputs to those existing systems and specify which outcomes the player should see in the HUD and shift report.
