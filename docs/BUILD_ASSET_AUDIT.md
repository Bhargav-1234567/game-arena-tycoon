# Production build audit

[File inventory with paths, byte sizes and evidence](BUILD_ASSET_AUDIT.csv)

## Production cleanup

The rebuilt output contains 729 files totaling 134.20 MiB before compression, down from 1,136 files and 263.75 MiB. The [production exclusion list](../scripts/production-asset-exclusions.json) skips 312 models and 95 images. All remaining public files were verified byte for byte. The GLB dependency scan found only the character colormap in use. Character Studio remains available. Character LOD now imports the simplifier directly.

The [image inventory](BUILD_IMAGE_AUDIT.csv) covers all 711 public images. The second pass excluded 54 more files, including the 35 earlier Cooking Rush candidates. The 616 images still packaged occupy 80.74 MiB. This is a static reference audit. Dynamic icon families and appliance fallbacks were retained.

The inventory below and CSV record the original audit. These sizes measure packaged web content. Browser startup downloads and compressed APK savings will differ.

| Finding | Files | MiB |
|---|---:|---:|
| No runtime reference found for images | 35 | 0.90 |
| No runtime path found for GLB models | 312 | 126.36 |
| Character Studio only, including six full-resolution models | 9 | 24.69 |
| Cooking Rush catalog entries needing review | 35 | 1.42 |
| Additional colormap copies needing review | 6 | 0.05 |

## Images and models

The 35 image candidates comprise 22 startup assets, nine upgrade icons, three old chest images and one extra PowerCore PSU image. Preserve branding originals for native packaging. Cooking Rush artwork has a separate review list because catalog keys can be selected at runtime.

Of the 312 model candidates, 181 are under `assets/models/game creation/` (63.63 MiB), 29 are in the legacy character men and women folders (39.56 MiB), and 34 are under equipment (9.91 MiB). Several active models still use the Building Kit directory. Use individual paths in the CSV and keep the original source files.

## Bundled modules

- The production configuration in `vite.config.ts` includes `custom-characters.html`. Comparing with a game-only build isolated `src/characters/CharacterStudio.ts` and Three.js `OrbitControls.js` to this entry. They support a working standalone viewer. Exclude that entry only if the viewer is unnecessary in production. The viewer uses full-detail character paths while live gameplay loads the six `_game.glb` versions. Keep the latter.
- The previous package root import retained code from `meshopt_encoder.module.js` and `meshopt_decoder.module.js` even though Rollup removed both exports.
- The production graph showed no rendered JavaScript for ExteriorEnvironmentSystem.ts, BuildMenu.ts, DistrictControls.ts or ApplianceSettings.ts. Do not infer that these source files can be deleted. Vite can inline configuration constants.

## Method and limits

Compared public files against dist by SHA-256, searched source and emitted JS, CSS, HTML and manifest content, checked generated URLs and inspected GLB image URIs. The character colormap is explicitly marked as a dependency. Compared Rollup module lists using in-memory builds with and without the viewer. The normal build's six JavaScript chunks matched the on-disk output.

The 127.26 MiB of unreferenced files is a static estimate. External tools, old saves and dynamically constructed paths can escape static analysis. Before excluding individual files, validate a release build with existing saves, all game modes, character loading and appliance fallbacks. No browser session or APK measurement was performed.
