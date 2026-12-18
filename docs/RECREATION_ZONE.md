# Recreation zone

The game starts a separate lounge under gaming_zone_tycoon_save_v1_recreation. The former save stays in storage. No migration or refunds. Clear or reset only the current save through the existing confirmation.

| Expansion | Original rows reused | Equipment |
| --- | --- | --- |
| 7, subject to VR eligibility | VR grid Z −18 | 2 basketball, 2 dance, 2 claw, 1 boxing |
| 9 | PC grid Z −14, −17, −20 | 6 racing, 2 pool, 2 air hockey |

The temporary stage 7–8 cross-aisle runs through the future tables. At stage 9 the aisle moves north. The final layout keeps 30 normal PCs and 6 VR rigs. Premium stations are independent. Floor offers advance one per category, with five tiers per machine. Equipment prices and payments use arcade-based multipliers. Table fees are per guest, with 35 seconds to wait for a partner. The first two pool tiers use no electricity. Management totals include recreation in arcade income.

## Implementation files

- Slots, dimensions and progression — src/data/Recreation.ts, src/data/VRRoom.ts, src/systems/LayoutGeometry.ts, src/systems/PlacementSystem.ts
- Models and sessions — src/entities/RecreationModels.ts, src/entities/FacilityEntity.ts, src/entities/Customer.ts, src/characters/OriginalCharacterMotion.ts, src/systems/CustomerSystem.ts
- Gameplay and storage — src/game/Game.ts, src/main.ts, src/services/SaveManager.ts, src/data/Vip.ts, src/systems/GameZonePower.ts, src/systems/Workforce.ts
- Interface — src/ui/StationInspector.ts, src/ui/StatsModal.ts
- Tests — tests/unit/recreation.test.ts, tests/unit/vr-room.test.ts, tests/unit/characters.test.ts, tests/unit/save.test.ts

## Checks

Production build passed with a bundle size warning. All 218 tests passed. The Node fixture checked routes at expansions 7, 9 and 12, all model bounds, paired interactions and timeout, payments, rollback and saved data. With all 17 level-five models, 19,880 triangles including selection rings, the desktop CPU took 0.0162 ms at p95 for scripted prop and matrix updates over 1,800 samples after 300 warmup steps. This excludes NPCs, rendering and UI.

Manual verification remains for normal-zoom appearance, animation contact, phone touch targets, and desktop and Android FPS during customer bursts.
