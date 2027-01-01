# Cooking Rush 2 integration

Open Game Lab → Cooking Rush → select a shift → Play. Use the Recipe book to review a meal before starting. The optional Kitchen camera shows the selected appliance beside the touch controls.

## Migration

The previous eight shifts used five recipes and one timer per order. The game still uses `game_04`, the original completed level numbers, the current level, total wins and best score. The new `miniGames.game_04.cooking` record stores version 2 results, completed attempt count, tutorial history, best scores and stars by stable shift ID. It appears on the first saved result. Existing clears count as clears of the corresponding number for reward eligibility. Players can replay those shifts to earn stars under the new rules.

| Previous shift | New result key |
| --- | --- |
| 1 Morning Opening | `cr2_shift_001` |
| 2 Snack Break | `cr2_shift_002` |
| 3 Lunch Counter | `cr2_shift_003` |
| 4 Burger Rush | `cr2_shift_004` |
| 5 Evening Crowd | `cr2_shift_005` |
| 6 Double Grill | `cr2_shift_006` |
| 7 Peak Hour | `cr2_shift_007` |
| 8 Master Chef Shift | `cr2_shift_008` |

`french_fries` maps to `fries`. The IDs `veg_sandwich`, `cheese_burger`, `veg_burger` and `special_sandwich` remain valid. These five retain their original ingredient counts and ready art. The pack supplies the new station steps. The other recipes use the supplied ingredient quantities, including duplicate patties and cheese.

## Implementation

- [Catalog and data](../src/gamelab/cooking/catalog.ts) adapts the pack's JSON into 100 shifts, 42 dishes, three combos, 15 drinks, 58 ingredients, 15 stations and six power-ups. The runtime map references 299 individual WebP files through 303 keys. The original atlas remains in the project.
- [Engine](../src/gamelab/cooking/CookingEngine.ts) handles seeded ticket bags, per-component prep and heat, station capacity, flip and stir prompts, collection, spoilage, pre-cooking, group orders, VIPs, modifiers, rush periods, stars and multi-service transitions. Each finished component occupies its own plate. Tap a guest for a handoff. Groups accept partial delivery while combos need all components. The queue reserves plate capacity for multi-item orders.
- [Counter](../src/gamelab/cooking/CookingCounter.ts), [screen controller](../src/gamelab/cooking/CookingRushUI.ts) and [landscape styles](../src/gamelab/cooking/CookingRush.css) provide the shift grid, recipe search, tutorials, illustrated controls, status bars, themes and results. The timer stops during pause, lessons, interruptions and service changes. Runs restart from the beginning after leaving the minigame.
- [WorkshopSystem](../src/systems/WorkshopSystem.ts) saves a shift result and its rewards together. First clears pay the configured 3–6 diamonds and 10 Pass XP. Replays pay one Pass XP and use the shared five-diamond UTC daily cap. The existing introductory hardware drop pool and spare credits still apply. A failed shift consumes one life unless unlimited health is active. Repeated result submissions for the same run cannot grant twice.
- [Kitchen models](../src/gamelab/cooking/KitchenModels.ts) use merged geometry with vertex colors. The [camera](../src/gamelab/cooking/CookingSceneRenderer.ts) reuses the kitchen and customers, with food sprites and a selected appliance mesh. It reports live render counts on the canvas as `data-triangles` and `data-draw-calls`.

## Session balancing

The catalog resolves the supplied session records at load time. Shift IDs, period order, targets, save format and rewards stay unchanged. The first ten shifts have curated café menus. Later menus use the supplied period lists, new unlocks and eligible combos with a stable rotation to fill vacancies. Each shift preview shows the actual dishes for each period. The Menu button reopens that list during play. The full Recipe Book remains available separately.

| Shifts | Dishes and drinks per period |
| --- | --- |
| 1–5 | 2–3 |
| 6–10 | 4–5 |
| 11–20 | 5–6 |
| 21–40 | 6–8 |
| 41–60 | 8–10 |
| 61–80 | 10–12 |
| 81–100 | 12–15 |

When fewer recipes are unlocked, the kitchen uses all available recipes. The supply rail and equipment come only from that menu, including the components of combos. The raised ledge holds plated meals above the central workstation. The café places drinks on the left. Afternoon and evening kitchens place hot equipment on the left and drinks on the right.

Mango juice unlocks at 41 and lassi at 42, each one shift earlier. The first evening service has two drinks.

Shifts 1–5 support two customers, 6–30 support three, 31–75 support four and 76–100 support five. The second guest arrives after one second of active play. From Shift 4, prep and griddle capacity are at least two each. The normal equipment upgrades still apply. Players can save a draft before a matching order arrives. Advance cooking starts at 31 and plated food can go stale from 51.

Shift 7 offers pancakes, waffles, butter toast, coffee and tea. The seed 848 unit fixture uses the real shift with tutorials already seen. Wait five simulated seconds for waffles, coffee and pancakes. Start waffles, wait four seconds, then start pancakes and coffee together. The waffle is ready three seconds later while the other two are still cooking.

## Verification

All 60 recipes completed in engine tests. A parallel-station simulation reached three stars in 10,000 runs across 100 shifts and 100 seeds per shift. This checks rule feasibility with immediate inputs. Human difficulty still needs playtesting.

Set `USE_3D_APPLIANCES` in `src/gamelab/cooking/ApplianceSettings.ts` to `true` for models or `false` for original images. This changes only appliances. The prep board, plates and food keep their existing presentation.

The counter and camera share 13 procedural models. The counter caches views per appliance and capacity using one WebGL renderer. The largest model is the three-pan wok at 4,472 triangles.

Manual verification remains open for 640×360, 740×360, 844×390, 960×540, 1280×720 and desktop. Check touch targets, keyboard focus, camera transitions, sound, artwork, device memory and frame timing during a five-guest shift. The existing browser scenario was updated for the new controls. No browser or Android device measurements were taken.
