# Asset Inventory & Progression Tracker

The main menu uses `continue.svg`, `settings.svg` and `credits.svg` under `public/assets/startup/icons/`.
The lounge menu shares the Settings gear and uses the Home glyph in `src/ui/ArcadeArt.ts`.

Production packaging excludes [90 audited files](../scripts/production-asset-exclusions.json).
Development and asset processing still use the full public directory. Remove an
entry from that list when reactivating an asset. See the [build audit](BUILD_ASSET_AUDIT.md).

## Audio status

User-supplied audio is installed under `public/assets/audio/`: 16 MP3 recordings,
approximately 5.58 MiB total. The original desktop files are unchanged.
See [USER_AUDIO.md](USER_AUDIO.md) and the per-file `manifest.json`.
All runtime mappings and tuning live in `src/data/AudioConfig.ts`.
The previous rejected third-party sound selection remains removed.

## Procedural models

The only GLBs in public are the 12 original character assets. The [model audit](3D_MODEL_AUDIT.csv) records removals, including archived copies. The previous build audit predates this change.

- `src/entities/SceneryModels.ts` builds four sofa tiers, the planter, the double-sided GAME ON sign, three neighborhood facades, six vehicles including bicycle and bus, and City Rush street props.
- `src/entities/BuildWallModel.ts` handles partitions and saved modular construction.
- `src/entities/Storefront.ts` adds striped awnings, window planters and illuminated entrance trim to the lounge across three upgrade levels.
- `src/entities/PropertyTerminal.ts` builds the reception touchscreen. `src/systems/WallFinishes.ts` generates FPS wall panels, lighting and poster frames from the current room layout.
- `src/entities/ReceptionDesk.ts`, `StationModels.ts` and `FacilityModels.ts` supply the existing original counters, computers and machines.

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

## Playful Arcade startup
The main menu uses `public/assets/startup/branding/alex-main-menu.png`, a 480 × 720 transparent full-body Alex pose based on the existing training character.

The Playful Arcade kit provides the backgrounds and control icons. The current neon branding uses separate user-supplied masters in `source-assets/branding/`.

- `game-icon.png` supplies the 16, 32 and 48 px favicons, 180 px Apple touch icon, 192 and 512 px web app icons, 512 px maskable icon and five Android launcher densities (standard, round and adaptive).
- `game-logo.png` supplies the transparent 960 × 640 web logo and 480 × 320 Android launch logo.
- Run `./scripts/export-branding.ps1` on Windows after replacing either master. Outputs go to `public/assets/startup/branding/` and `android/app/src/main/res/`.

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
