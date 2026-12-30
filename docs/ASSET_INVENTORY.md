# Asset Inventory & Progression Tracker

The main menu uses `continue.svg`, `settings.svg` and `credits.svg` under `public/assets/startup/icons/`.
The lounge menu shares the Settings gear and uses the Home glyph in `src/ui/ArcadeArt.ts`.

Production packaging excludes [407 audited files](../scripts/production-asset-exclusions.json).
Development and asset processing still use the full public directory. Remove an
entry from that list when reactivating an asset. See the [build audit](BUILD_ASSET_AUDIT.md).

## Audio status

User-supplied audio is installed under `public/assets/audio/`: 16 MP3 recordings,
approximately 5.58 MiB total. The original desktop files are unchanged.
See [USER_AUDIO.md](USER_AUDIO.md) and the per-file `manifest.json`.
All runtime mappings and tuning live in `src/data/AudioConfig.ts`.
The previous rejected third-party sound selection remains removed.

The imported equipment/environment records below cover the earlier Kenney and
Quaternius assets. Current people are original project assets; see Section 5.

## 1. Gaming PCs (Quaternius Actual Assets)
| Asset ID | Tier | Name | Pack Source | File Size | Status |
|---|---|---|---|---|---|
| `pc_basic` | T1 | Office Micro Tower | Modular Sci-Fi (`Props_ComputerSmall.glb`) | 42.1 KB | Active |
| `pc_gaming` | T2 | RGB Mid-Tower Glass | Cyberpunk (`Computer.glb`) | 36.1 KB | Active |
| `pc_premium` | T3 | Liquid Dual-Chamber Rig | Modular Sci-Fi (`Props_Computer.glb`) | 42.1 KB | Active |
| `pc_ultimate` | T4 | Cyber Custom Super-Tower | Cyberpunk (`Computer_Large.glb`) | 105.7 KB | Active |

## 2. Chairs (Kenney Furniture Kit)
| Asset ID | Tier | Name | Pack Source | File Size | Status |
|---|---|---|---|---|---|
| `chair_basic` | T1 | Swivel Desk Chair | Furniture Kit (`chairDesk.glb`) | 39.0 KB | Active |
| `chair_racing` | T2 | Modern Frame Racing Chair | Furniture Kit (`chairModernFrameCushion.glb`) | 18.6 KB | Active |

## 3. Monitors (Kenney & Quaternius)
| Asset ID | Tier | Name | Pack Source | File Size | Status |
|---|---|---|---|---|---|
| `monitor_basic` | T1 | 24" Flat Desktop Monitor | Kenney (`computerScreen.glb`) | 6.4 KB | Active |
| `monitor_ultrawide` | T2 | Curved Ultrawide Display | Quaternius (`TV_2.glb`) | 28.1 KB | Active |

## 4. Furniture & Infrastructure
| Asset ID | Category | Model File | Pack Source | File Size | Status |
|---|---|---|---|---|---|
| `desk_single` | Furniture | `furniture/desks/desk_single.glb` | Kenney Furniture (`desk.glb`) | 15.0 KB | Active |
| `desk_rgb` | Furniture | `furniture/desks/desk_rgb.glb` | Kenney Furniture (`deskCorner.glb`) | 18.0 KB | Active |
| `reception_counter`| Counter | `furniture/counters/reception_counter.glb` | Kenney Arcade (`cash-register.glb`) | 25.1 KB | Active |
| `arcade_machine` | Arcade | `business/arcade_machine.glb` | Kenney Arcade (`arcade-machine.glb`) | 38.9 KB | Active |
| `vending_machine`| Service | `business/vending_machine.glb` | Kenney Arcade (`vending-machine.glb`) | 16.2 KB | Active |
| `air_hockey` | Arcade | `business/air_hockey.glb` | Kenney Arcade (`air-hockey.glb`) | 42.1 KB | Active |
| `pinball` | Arcade | `business/pinball.glb` | Kenney Arcade (`pinball.glb`) | 58.8 KB | Active |
| `sofa_lounge` | Furniture | `furniture/sofas/sofa_lounge.glb` | Kenney Furniture (`loungeSofa.glb`) | 9.6 KB | Active |
| `bean_bag` | Furniture | `furniture/sofas/bean_bag.glb` | Kenney Furniture (`loungeChair.glb`) | 9.6 KB | Active |
| `plant_indoor` | Decor | `decorations/plant_indoor.glb` | Kenney Furniture (`pottedPlant.glb`) | 7.6 KB | Active |
| `trash_bin` | Decor | `decorations/trash_bin.glb` | Kenney Furniture (`trashcan.glb`) | 6.5 KB | Active |
| `neon_sign_game`| Decor | `decorations/neon_sign_game.glb` | Quaternius Cyberpunk (`Sign_1.glb`) | 6.7 KB | Active |
| `floor_tile` | Modular | `environment/floors/floor_tile.glb` | Kenney Arcade (`floor.glb`) | 3.9 KB | Active |
| `wall_straight` | Modular | `environment/walls/wall_straight.glb` | Kenney Arcade (`wall.glb`) | 5.1 KB | Active |
| `wall_corner` | Modular | `environment/walls/wall_corner.glb` | Kenney Arcade (`wall-corner.glb`) | 7.6 KB | Active |
| `character_customer` | Character | `characters/character_customer.glb` | Kenney Arcade (`character-gamer.glb`) | 211.9 KB | Retired from runtime |
| `character_employee` | Character | `characters/character_employee.glb` | Kenney Arcade (`character-employee.glb`) | 216.5 KB | Retired from runtime |

## 5. Original People

Five customers (`customer_aarav`, `customer_kabir`, `customer_rohan`,
`customer_meera`, `customer_anaya`) and receptionist `receptionist_isha` are authored
from original source in `source-assets/characters/create_characters.py`. Runtime
uses their `_game.glb` versions; the character studio uses the detailed `.glb`
versions. All 12 files live in `public/assets/models/characters/original/` beside
a manifest with their exact size, triangle/joint count, animation list and hash.
Each file includes interchangeable hair, clothes, shoes, glasses, hats, headphones and scarves.
Female wardrobes also include a wrap blouse and two skirt cuts. The manifest lists every
module and the maximum visible combination (up to 16,570 triangles per game character).

See [Original Character Upgrade](ORIGINAL_CHARACTERS.md) for the source, preview,
motion/furniture contracts and validation commands.

## Lounge staff and cleaning equipment

Employees reuse the project-authored modular human rigs with seeded uniforms and original task poses in `src/entities/EmployeeAvatar.ts`. The bin, litter, mop, tool case, crate, bag, scanner and vending access panel are project-authored Three.js geometry in `src/entities/StaffProps.ts`.

## Interface icons

Recolored Game-icons.net SVGs, including the maintenance water-bottle icon, are stored in public/assets/icons/game-icons/. Creator credits and license information are in [Asset Licenses](ASSET_LICENSES.md).

## VR booth

The five VR booth tiers, treadmill, headset, controllers, and accessories are original procedural meshes built in src/data/VRRoom.ts. The headset fitting and running motion use the existing customer rig.
The Tournament Arena uses original procedural architecture, seating, stations, and scoreboard art from src/systems/TournamentArenaScene.ts. Attendees reuse the original lounge character models and clips.

- UI storefront icon — public/assets/icons/game-icons/store.svg (original SVG).
- Resource HUD icons — public/assets/icons/game-icons/electricity.svg and network.svg (original SVGs).
- Repair warning icon — public/assets/icons/game-icons/repair-light.svg (original SVG).

- Cooking Rush 2 — `public/assets/cooking/` contains 299 individual WebP assets mapped by 303 keys in `src/gamelab/cooking/data/art.json`. The pack includes 71 ingredient sprites, 114 dish states, 38 drinks and vessels, 16 equipment pieces, 48 icons and 12 theme illustrations. The original 15-sprite `food-atlas.webp` remains available. Procedural appliance models live in `src/gamelab/cooking/KitchenModels.ts`.
- City Rush — `public/assets/city-rush/` contains 18 PNG icons and nine PNG illustrations for the launcher, seven districts and results. Road props and new hazards use procedural geometry in `CityRushRenderer.ts`.
- City Rush runner — `src/gamelab/cityrush/CityRunner.ts` builds 13 articulated meshes with 1,092 triangles and procedural running, jumping and sliding poses.

`public/assets/models/characters/playable-custom.glb` is the rigged main player model generated by `scripts/build_playable_avatar.py` from the user-supplied `Untitled.glb` and the existing Aarav game asset.

## Playful Arcade startup
The main menu uses `public/assets/startup/branding/alex-main-menu.png`, a 480 × 720 transparent full-body Alex pose based on the existing training character.

public/assets/startup/backgrounds: SVG originals and WebP runtime splash, home and loading backgrounds. public/assets/startup/branding: logo, app and adaptive icon variants. public/assets/startup/icons: startup control icons. Source: user-supplied Gaming_Zone_Tycoon_Playful_Arcade_Kit. Startup UI uses HTML/CSS, without an additional WebGL scene.

## Character expression textures
public/assets/characters/faces: neutral, happy, excited, angry, sad, sleeping, surprised (PNG). Shared cached skin/expression textures on the existing cylindrical head UVs; no additional face mesh. Character Studio exposes all seven expressions. Original character generator removes raised nose, eyes, lids, brows and lips while retaining head, ears, wardrobe, joints and clips.

Face images updated from user-supplied clean_cartoon_faces/PNG: 13 expressions/styles including thinking, worried, love_vip, minimal_clean, bold_cartoon and square_pixel. All available in Character Studio's Expression selector; enlarged UV layout retained.

Cordless vacuum cleaner: original procedural low-poly geometry in src/entities/StaffProps.ts, used by manual and staff dry-litter cleaning animations. Spills retain the mop animation.


## Alex training portraits

`public/assets/training/alex-*.png` contains 22 transparent 256 x 256 portraits. The guide selects individual images from the lesson catalog in `src/data/Training.ts`. See [the art checklist](training/alex-artwork.md).

## Landscape Store and HUD

`public/assets/store/premium/` contains 11 opaque WebP illustrations. The Store uses the diamond packs, VIP ticket, gift, pass and No Ads illustrations. The three original chest illustrations remain in the kit. `src/entities/ChestMesh.ts` builds six procedural game and spare chests, and `src/ui/ChestPreview.ts` renders transparent thumbnails and the hinged opening animation. `src/ui/ArcadeArt.ts` contains the vector controls and references the existing Alex portrait. Product text and controls are rendered separately.

## Upgrade menu icons

The Cash Collector portrait uses a 192 px transparent PNG at `public/assets/icons/upgrades/employee_cash_collector.png`. Its original is archived in `source-assets/generated-icons/`.

The 171 PNG originals in `source-assets/upgrade-icons/` produce 24 lossless tab icons up to 96 px and 147 item, action and metric icons up to 192 px in `public/assets/icons/upgrades/` (1,722,910 bytes). Run `python scripts/prepare_upgrade_icons.py` with Pillow installed to regenerate the WebPs. The UI mappings live in `src/ui/UpgradeIcons.ts`. Internet and server assets remain available for their hidden features.

## Cooking Rush counter sprites

The service view uses two transparent 1536 × 1024 PNG sheets with 512 px square cells. `public/assets/cooking/art/guests.png` contains Alex, Maya, Leo, Zoe, Sam and Kai in row order. `public/assets/cooking/art/kitchen.png` contains the espresso machine, griddle, oven, juicer, plate and chopping board. CSS selects the cells and positions live food separately.
