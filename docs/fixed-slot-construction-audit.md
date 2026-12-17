# Fixed-slot construction audit and coordinate map

This is the first implementation deliverable for the fixed-unlock plan. Coordinates are in game-world units. Grid anchors are listed as `(x, z, rotationIndex)`; each rotation step is 90°. Existing coordinates and proposed allocations are labeled below. Proposed allocations require collision and navigation validation before they can become purchase slots.

## Construction entry points

| Catalog or system | Current player entry | Runtime path and change required |
| --- | --- | --- |
| Gaming Station | Build Menu → Add PC | `BuildMenu.onBuyStation → PlacementSystem.buyStation`. Already chooses a row slot and persists before charging. Replace the menu trigger with the floor purchase transaction. Standard and Performance are layout groups; the catalog currently has one station bundle. |
| Arcade, drink vending, snack vending, sofa | Build Menu → Buy | `BuildMenu.selectItem → PlacementSystem.setBuildItem → Game canvas confirmation → tryPlace`. Replace ghost placement with a fixed slot. Preserve product variants, tiers and facility behavior. |
| Waste bin, plant, neon sign, straight wall | Build Menu → Buy | Same ghost path. `wall_straight` is listed as `structure`, so filtering only `building` leaves it available today. |
| Building-kit floor, wall, window, doorway, door and column variants | Hidden by the current Build Menu filter | All entries in `src/data/assets.ts` classified as `building` still need a deliberate slot policy. Include every variant from `floor_full` through `column_corner_s` and preserve saved variants. A shared compatible slot can accept several variants, but the plan still needs a way to select the variant without a direct menu purchase. |
| Reception counter | Reception inspector → Add counter | `Game.addReceptionCounter → PlacementSystem.addReceptionCounter`. Preserve the four-counter cap, lobby extension checks and save transaction. |
| VR System | Reception / VR Wing → Add system | `Game.addVRSystem → PlacementSystem.addVRSystem`. Preserve the existing ten bays and progression checks. Property links to the VR controls. |
| Generator, tank, router, server, AC | Utilities → Add equipment | `Game` utility action handler commits infrastructure and charges cash. Redirect the Add actions to floor purchases. AC also has a separate move action to retire. ISP, condition restore, tier upgrades and water refill are operating controls. |
| Lounge expansion | Build controls, Property, and existing floor marker | All three routes call `ExpansionSystem.tryExpand`. Retain the marker and existing unlock gate, and give the marker the shared payment transaction. |
| Tournament Arena | Tournament Plaza → Build arena | `NeighborhoodUI → NeighborhoodSystem.buildArena`. Preserve the build price, level requirement and saved tournament state. Arena and component tier upgrades remain in management. |
| Manual movement and previews | Build rotation/cancel controls, Move in inspectors, keyboard M/R and canvas/pointer placement | Remove gameplay entry points after the replacement is available. Keep model creation and starter/save reconstruction helpers. The reviewed placement system has no general player-facing removal action. |

The Store and Hardware Exchange handle software, parts and other non-construction inventory. They remain outside this replacement. A drinking-water filter has no buildable catalog entry today.

## Expansion bounds

Front edge remains `z = 8`. These are current zoned bounds with room edges inclusive for the layout, subject to collision margins. The legacy profiles use their original bounds from `ROOM_FOOTPRINTS`, including the smaller initial footprint.

| Expansion count | X extent | Rear Z |
| ---: | --- | ---: |
| 0 | -6 to 8 | -4 |
| 1 | -6 to 8 | -6 |
| 2 | -6 to 10 | -6 |
| 3 | -6 to 10 | -10 |
| 4 | -6 to 14 | -10 |
| 5 | -10 to 14 | -10 |
| 6 | -10 to 14 | -14 |
| 7 | -10 to 14 | -18 |
| 8 | -12 to 14 | -18 |
| 9 | -12 to 14 | -22 |
| 10 | -12 to 16 | -22 |
| 11 | -12 to 16 | -28 |
| 12 | -12 to 16 | -36 |

Use `ExpansionSystem` as the source for stage prices and requirements. The images' four layout levels are illustrative.

## Existing anchors and reservations

- **Chill and Gaming split:** The glass divider at x = -1.1 connects the Game Zone entry to the current rear wall until the VR room opens. It then meets the VR front wall at z = -6. The Tournament room starts at z = -23 when at least four tiles of depth are available. Its interior remains empty.

- **Entry and reception:** Entry is `(0, 8)`; the inside navigation anchor is `(0, 7)`. Keep the entrance clearance rectangle at `x = -1.1…1.1`, `z = 6.65…8.2`. Starter counter `(-3, 4, 1)`; subsequent zoned counter anchors are `(-3, 3, 1)`, `(-3, 2, 1)`, and `(-3, 1, 1)`. The Game Zone doorway stays at `(0, .95)` for all four counters. The waiting-room portal is centered at `(2.55, 6.4)`. Cash-collection marker placement still needs a player-route check against the live queue.
- **Starter PCs:** `(2, -1, 2)` and `(4, -1, 2)`. Each uses a 2 × 1 catalog anchor and a 2 × 2 desk/chair reservation, with the separate approach defined by `LayoutGeometry.geometryFor`. On load, an identifiable original pair in the old starter slots can move to these anchors together if the new footprints and routes pass validation.
- **Starter facilities:** Drink `(-6, 0, 1)`, snack `(-6, 2, 1)`, arcade `(-6, 4, 1)`, sofa `(6, 5, 3)`. Existing facility geometry defines the service side and approach. Reserve later additional arcade/vending positions on the front-left and sofa/decor sites off the entrance and side aisles; exact new anchors require the layout validator.
- **VR:** The room appears with expansion 7. Ten 3-by-4 bays fill rows of four, four and two from the back left, leaving an entrance aisle. Buying a system still requires level 8 and 65% reputation or an already-owned system. Old layouts migrate together when the destination is clear.
- **Utility annex:** Let `E = lounge.maxX` and `N = max(1, generator, tank, router, server counts)`. Both rooms occupy `x = E + 1 … E + N + 3`. Power/water is `z = 2…8`; internet/server is `z = -4…2`. Preserve the one-unit annex aisle and the access door. For index `i = 0…4`, room-local anchors are generator/server `(1.95, 1.5 + i)` and tank/router `(4.82, 1.5 + i)`. Use the existing model transforms and annex growth function to obtain the world anchors. AC has ten existing mounts computed by `acMount(bounds, index)`; place its purchase marker on the floor at a reachable approach, using the existing wall-mounted model position after purchase.
- **Tournament:** Existing exterior footprint `x = 5…19, z = 20…30`, scene center `(12,25)`. The shell is 14 × 10. Current construction requires player level 6 and $4,800. Its existing audience animation and game camera rely on the exterior layout. Move the model group and update location/camera/entry references together.

## PC row direction and proposed arena allocations

New PC purchases scan the starter row from the Game Zone doorway toward the utility end, then scan subsequent rows as floor space unlocks. New slots require at least two clear tiles from the end of the station footprint to the east wall. Other legacy placements retain their existing coordinates.

| Zone | Candidate anchors or reservation | Earliest floor fit |
| --- | --- | --- |
| Initial PC row | Two starter PCs fill the first row within the wall setback | Zoned starter floor. |
| Next PC row | Starts at `(2,-4,2)` and proceeds toward the utility end | Zoned expansion 1, with the same two-tile wall setback. |
| East PC pod | Start at `x = 9, 11` on `z = -1, -4`, rotation 2. Keep a cross aisle between this pod and the starter pod. | Zoned expansion 4 for the complete four-PC pod; later expansion may expose other eligible slots before this pod fits. |
| Performance PC area | Test `(9,-10,2)`, `(11,-10,2)`, `(9,-13,2)`, `(11,-13,2)` outside the final VR reservation. | Geometric floor fit by expansion 6. There is no separate performance-station purchase SKU or progression gate today. Existing PC hardware controls performance matching. |
| Indoor arena | Candidate shell `x = 0…14, z = -35…-25` centered at `(7,-30)`, rotated 180° so its current entry faces toward reception. Reserve approach space at the front before mapping further PC pods. | Zoned expansion 12 for this position. This is a footprint fit only; camera, audience and exit paths remain to be validated. |

## Conflicts to resolve during the registry phase

1. The current PC search is formula-based and already sells along `x = 2, 4, 6, …` for rows at `z = -1, -4, -7, …`. On old saves those PCs may occupy the proposed cross aisles or indoor arena. Validate the complete migration before moving any owned item. Keep the original ID and all tier and inventory links; report item-by-item overflow.
2. Building-kit variants do not have authored attachment slots. Floors must use surface slots; structural pieces must attach only at locations whose equipped variants preserve door and aisle clearance. The hidden catalog cannot be considered covered until those slots and variant selection are defined.
3. Both facility and PC furniture upgrades can currently search for a new position. The registry needs to reserve maximum supported upgrade clearance or reject the upgrade before payment with a specific space error.
4. Customer revenue currently credits spendable cash inside `EconomySystem.revenue`. Collection must move a previously recorded amount from uncollected to spendable cash without replaying revenue, reputation, session counts or XP. Save each partial payment and final ownership/expansion commit with the corresponding wallet delta.
5. A fixed slot requires both a valid model footprint and a reachable player standing point. Verify these with existing collision and navigation queries for every expansion before showing its marker. A geometrically empty tile can still be unusable if it is on the wrong side of a partition.

This audit changes documentation only. In-game navigation and mobile visual/performance checks remain pending for the implementation phases.
