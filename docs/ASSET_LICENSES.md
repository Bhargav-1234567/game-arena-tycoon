# Asset Licenses & Attribution Log

## User-provided audio

The 16 recordings under `public/assets/audio/` were supplied in the user's `BGM`
and `New folder` directories. The manifest records original filenames, source
checksums and conversion steps. External authors and licenses were not supplied;
no CC0 or other license is inferred. Runtime copies preserve full duration and
have been loudness-normalized and encoded as MP3. The original files are unchanged.
See [USER_AUDIO.md](USER_AUDIO.md) for mappings and configuration.

The rejected third-party replacement audio is not included.

## Game-icons.net interface icons

The icons in public/assets/icons/game-icons/ are adapted from the user-provided
Game-icons.net archive. Icons made by **Delapouite** and **Lorc**, from
[Game-icons.net](https://game-icons.net), licensed under
[Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/).
The original white backgrounds were removed and the foregrounds recolored.
The maintenance refill marker uses Delapouite’s **Water Bottle** icon, recolored with a transparent background.
The shared `star.svg` uses the game's original HUD popularity artwork.

The archive's contributor and license notice is in game-icons.net.svg/icons/license.txt.

## City Rush

The project owner supplied the CityRush AI Implementation Pack. The PNG files in `public/assets/city-rush/` come from its asset manifest. The pack includes no separate redistribution license. The new district props and hazards are original procedural Three.js geometry.

The original City Rush runner uses procedural geometry and joint animation in `CityRunner.ts`, with the supplied launcher illustration as a costume reference.

## Original characters

The active customers, receptionist and street pedestrians use original project
assets under `public/assets/models/characters/original/`. All human geometry,
rigging, skin weights, procedural face/fabric textures and seven animation clips
are authored in `source-assets/characters/create_characters.py`; no third-party
human mesh, rig, motion or texture is incorporated into this family. See
[`ORIGINAL_CHARACTERS.md`](ORIGINAL_CHARACTERS.md) and the generated manifest for
the two detail versions of all six fictional identities and reproducible hashes.
The same generator authors all wardrobe items, including the caps, beanies,
headphones, scarves, wrap blouse, A-line skirt and pleated skirt. Instance colour palettes
and random wardrobe selection use original project code in `CharacterAppearance.ts`.

## Earlier assets and imported environment

The eight PC station components, from towers and monitors to chairs and headsets,
use four original procedural Three.js variants each in `src/entities/StationModels.ts`.
The active station catalogs use these 32 built-in models and do not load the earlier
downloaded station meshes.

The five vending machines and five arcade cabinets are original procedural models
with original screen and marquee artwork in `src/entities/FacilityModels.ts`.
The VR wing, neon treadmill rigs, training display, and tracking hardware are also
original procedural geometry and Canvas artwork in `src/data/VRRoom.ts` and
`src/systems/VRWing.ts`.

The project owner supplied `Neon Gaming Zone Tycoon Icon-2.png` and `Neon Gaming Zone Tycoon Logo-1.png`. Originals are preserved in `source-assets/branding/`. Web, PWA and Android branding assets are resized exports of those files.

Puzzle component silhouettes and hazard styling in `src/puzzle/presentation.ts` and `src/puzzle.css` are adapted from the user-provided local Build & Boot project's `Home.razor.cs` and `wwwroot/css/app.css`. Level/build descriptions and tips are synchronized from its `GameCatalog.cs`. These are local project sources; no external image, font or asset pack was downloaded for the puzzle artwork.

The Pixel District storefronts, roofs, signs, streets, trees, plaza, lighting fixtures and map controls are original procedural geometry, Canvas text and CSS. The neighborhood, City Rush props, sofas, planter and neon sign use original Three.js geometry authored for this project in `src/entities/SceneryModels.ts`. Building pieces use original geometry in `src/entities/BuildWallModel.ts`. No external model or texture pack is required for these assets.

The lounge storefront upgrades in `src/entities/Storefront.ts` are original procedural Three.js geometry and materials created for this project.

The reception property touchscreen and first-person wall finishes use original Three.js geometry, Canvas lettering and the project's existing procedural poster designs.

The historical imported-asset records below identify assets sourced from **Kenney**
and **Quaternius**. They do not describe the new original character family.

| Asset ID | File | Creator / Source | Original Pack | License | Attribution Required | Download Date |
|---|---|---|---|---|---|---|
| `pc_basic` | `equipment/pcs/pc_basic.glb` | Quaternius | Modular Sci-Fi Kit (`Props_ComputerSmall.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `pc_gaming` | `equipment/pcs/pc_gaming.glb` | Quaternius | Cyberpunk Pack (`Computer.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `pc_premium` | `equipment/pcs/pc_premium.glb` | Quaternius | Modular Sci-Fi Kit (`Props_Computer.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `pc_ultimate` | `equipment/pcs/pc_ultimate.glb` | Quaternius | Cyberpunk Pack (`Computer_Large.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `chair_basic` | `equipment/chairs/chair_basic.glb` | Kenney | Furniture Kit (`chairDesk.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `chair_racing` | `equipment/chairs/chair_racing.glb` | Kenney | Furniture Kit (`chairModernFrameCushion.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `desk_single` | `furniture/desks/desk_single.glb` | Kenney | Furniture Kit (`desk.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `desk_rgb` | `furniture/desks/desk_rgb.glb` | Kenney | Furniture Kit (`deskCorner.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `monitor_basic` | `equipment/monitors/monitor_basic.glb` | Kenney | Furniture Kit (`computerScreen.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `monitor_ultrawide` | `equipment/monitors/monitor_ultrawide.glb` | Quaternius | Cyberpunk Pack (`TV_2.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `keyboard_mouse` | `equipment/accessories/keyboard_mouse.glb` | Kenney | Furniture Kit (`computerKeyboard.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `reception_counter` | `furniture/counters/reception_counter.glb` | Kenney | Mini Arcade Kit (`cash-register.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `arcade_machine` | `business/arcade_machine.glb` | Kenney | Mini Arcade Kit (`arcade-machine.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `vending_machine` | `business/vending_machine.glb` | Kenney | Mini Arcade Kit (`vending-machine.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `air_hockey` | `business/air_hockey.glb` | Kenney | Mini Arcade Kit (`air-hockey.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `pinball` | `business/pinball.glb` | Kenney | Mini Arcade Kit (`pinball.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `sofa_lounge` | `furniture/sofas/sofa_lounge.glb` | Kenney | Furniture Kit (`loungeSofa.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `bean_bag` | `furniture/sofas/bean_bag.glb` | Kenney | Furniture Kit (`loungeChair.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `plant_indoor` | `decorations/plant_indoor.glb` | Kenney | Furniture Kit (`pottedPlant.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `trash_bin` | `decorations/trash_bin.glb` | Kenney | Furniture Kit (`trashcan.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `neon_sign_game` | `decorations/neon_sign_game.glb` | Quaternius | Cyberpunk Pack (`Sign_1.glb`) | CC0 (Public Domain) | No (Credited) | 2026-11-10 |
| `floor_tile` | `environment/floors/floor_tile.glb` | Kenney | Mini Arcade Kit (`floor.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `wall_straight` | `environment/walls/wall_straight.glb` | Kenney | Mini Arcade Kit (`wall.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `wall_corner` | `environment/walls/wall_corner.glb` | Kenney | Mini Arcade Kit (`wall-corner.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `character_customer` | `characters/character_customer.glb` | Kenney | Mini Arcade Kit (`character-gamer.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |
| `character_employee` | `characters/character_employee.glb` | Kenney | Mini Arcade Kit (`character-employee.glb`) | CC0 1.0 Universal | No (Credited) | 2026-11-10 |

## Lounge staff and cleaning equipment

Employees reuse the project-authored modular human rigs with seeded uniforms and original task poses in `src/entities/EmployeeAvatar.ts`. The bin, litter, mop, tool case, crate, bag, scanner and vending access panel are project-authored Three.js geometry in `src/entities/StaffProps.ts`.

The storefront icon (public/assets/icons/game-icons/store.svg) is original project artwork.

The electricity bolt and network signal icons (public/assets/icons/game-icons/electricity.svg and network.svg) are original project artwork.
The illuminated repair wrench (public/assets/icons/game-icons/repair-light.svg) is original project artwork.

### Cooking Rush food art

The project owner supplied `CookingRush_2_Full_Implementation_Pack/CookingRush_2`. The runtime uses the individual WebP files listed in its `config/asset-manifest.json` and preserves the original food atlas. The pack describes project-generated artwork and original atlas crops. Source sheets, PNG masters and previews stay outside runtime assets. The appliance models are original procedural Three.js geometry.

`public/assets/cooking/food-atlas.webp` was generated for this project using the built-in ImageGen tool. The original transparent sprite sheet was resized and encoded as WebP for runtime use.

Generation prompt:

> Use case: stylized-concept. Create a single square sprite atlas for a polished hand-painted mobile cooking game, 4 columns by 4 rows of evenly spaced square cells, on a genuinely transparent background. Original food game art. Soft upper-left kitchen lighting, real food textures, mildly exaggerated volume, three-quarter overhead angle, clean silhouettes. Exactly one isolated food object per cell, centered with clear transparent gutters, fully contained in its own cell; no grid lines, no props outside specified items, no words or labels. Row 1 left to right: two overlapping toasted bread slices; a golden sesame burger bun with its two halves; seared round burger patty with grill marks; two overlapping triangular yellow cheese slices. Row 2: stack of juicy tomato slices with visible seeds; sliced purple onion rings; crisp green lettuce leaves; a russet potato. Row 3: small glass salt shaker; a red squeeze bottle of sauce; golden French fries in a red paper carton; a complete vegetable toast sandwich with visible lettuce, cheese and tomato layers. Row 4: a finished sesame cheeseburger with beef patty and melted cheese; a finished vegetable burger with lettuce and tomato; a finished deluxe grilled sandwich with onion and cheese; one empty cell.

The playable avatar at `public/assets/models/characters/playable-custom.glb` uses the user-supplied `Untitled.glb` mesh and the project-authored Aarav rig, animations, and accessories. The supplied mesh has no embedded license metadata.

### Playful Arcade startup kit
The main-menu Alex pose at `public/assets/startup/branding/alex-main-menu.png` was generated with OpenAI ImageGen using the project owner's `alex-guide.png` as the character reference. The generated transparent artwork was resized for runtime.

Startup artwork in public/assets/startup was supplied by the user from Gaming_Zone_Tycoon_Playful_Arcade_Kit. Its ASSET_LICENSES.md describes original programmatically authored mascot, logo, room illustrations and layouts; reused controls/icons from the earlier kit; system fonts only and no included audio. No external stock or third-party brand logos are declared. No trademark clearance is supplied.

### Cartoon facial expressions
public/assets/characters/faces/*.png: seven transparent expression images supplied by the user from cartoon_face_expressions. No license or author metadata was supplied; retained as user-provided assets. Head meshes remain project-authored.

Facial PNG replacements supplied from clean_cartoon_faces/PNG by the user. No separate license/author metadata accompanied the images.

The cordless vacuum cleaner is original project-authored procedural geometry; no external assets.


## Alex training portraits

The user supplied the Alex_Expressions pack for Gaming Zone Tycoon. The 22 runtime PNGs under `public/assets/training/` were resized from the supplied 1024 x 1024 portraits with bicubic resampling. The pack README identifies six individual generations and sixteen enlarged contact-sheet crops. No separate third-party redistribution license was supplied. The source contact sheet is excluded from the build.

## Landscape Store artwork

The project owner supplied the GZT_UI_Kit artwork. The 11 WebP files in `public/assets/store/premium/` are unchanged copies of `temp/GZT_UI_Kit/assets/`. The kit contains no separate redistribution license. Reference screenshots are excluded from runtime assets. The HUD uses the existing Alex portrait and original inline SVG controls.

The Store chest meshes are original procedural geometry in `src/entities/ChestMesh.ts`. They use the project's Three.js dependency and existing game, part and currency artwork for the rewards.

## Gaming Zone Tycoon upgrade icons

The project owner supplied the Gaming_Zone_Tycoon_Icons pack for this game. Originals are archived in `source-assets/upgrade-icons/`. Runtime WebP files are resized derivatives. No separate redistribution license is asserted.

OpenAI ImageGen generated the Cash Collector portrait for this project using the supplied Technician portrait as a style reference. The generated original is archived in `source-assets/generated-icons/`.

## Cooking Rush kitchen and guest art

OpenAI ImageGen generated the original transparent six-portrait sheet and the six-cell equipment sheet for this project. They are used directly from `public/assets/cooking/art/`. The supplied kitchen screenshots guided composition only.
The Home glyph in `src/ui/ArcadeArt.ts` and the revised Continue, Settings and Credits SVGs in `public/assets/startup/icons/` are original project vector artwork.

