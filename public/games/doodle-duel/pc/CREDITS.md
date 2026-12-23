# Doodle Duel 3D — PlayCanvas renderer assets

| Asset | Used for | Source | Licence |
|---|---|---|---|
| PlayCanvas Engine 2.24.4 (npm `playcanvas`, bundled) | 3D engine | https://github.com/playcanvas/engine | MIT — `licenses/playcanvas-MIT.txt` |
| `env/sunset.rgbe.png` | Image-based lighting at dusk | `@pmndrs/assets` 1.7.0 `hdri/sunset.exr.js`, originally Poly Haven "Venice Sunset" (https://polyhaven.com/a/venice_sunset) | CC0 1.0 — `licenses/pmndrs-assets-CC0.txt` |
| `env/park.rgbe.png` | Image-based lighting by day | `@pmndrs/assets` 1.7.0 `hdri/park.exr.js`, originally Poly Haven "Rooitou Park" (https://polyhaven.com/a/rooitou_park) | CC0 1.0 |
| `env/night.rgbe.png` | Image-based lighting at night | `@pmndrs/assets` 1.7.0 `hdri/night.exr.js`, originally Poly Haven "Dikhololo Night" (https://polyhaven.com/a/dikhololo_night) | CC0 1.0 |
| `env/sky.rgbe.png` | Lighting for the beach (open midday sky) | `@pmndrs/assets` 1.7.0 `hdri/sky.exr.js` (a Poly Haven HDRI, https://polyhaven.com/hdris — the package does not name which) | CC0 1.0 |
| `env/forest.rgbe.png` | Lighting for the pine hill | `@pmndrs/assets` 1.7.0 `hdri/forest.exr.js` (Poly Haven, https://polyhaven.com/hdris) | CC0 1.0 |
| `env/dawn.rgbe.png` | Lighting for the Tết street at dawn | `@pmndrs/assets` 1.7.0 `hdri/dawn.exr.js` (Poly Haven, https://polyhaven.com/hdris) | CC0 1.0 |

The HDRIs were decoded from EXR, downsampled to 256×128 and re-encoded as RGBE PNG (still CC0).

## Original work made for this game (no third-party content)

- `tex/*.webp` — stone floor, wall, roof, wood, grass and cloth-weave PBR maps, generated procedurally (noise + Worley cells) and exported as WebP albedo / normal / ORM.
- `tex/{terracotta,brick,sand,snow,asphalt,concrete,plaster,needles}_*.webp` and `tex/water_normal.webp` — the arenas' ground and wall maps, generated procedurally the same way (GLSL noise / cells baked to WebP).
- The eight arena sets (rooftop, night market, beach, pine hill, Noel, schoolyard, Tết street, Mid-Autumn yard) are built in code in `components/games/doodle-duel/pc/arenas/`; their signs, scrolls and chalkboard are drawn on canvases at load time (original lettering and abstract brush strokes).
- Every 3D model (the academy courtyard, the wizard "Pháp sư Orin", the glove, stand-in weapons, the stone tablets) is built in code in `components/games/doodle-duel/pc/`.
- Runtime canvas textures (FX sprites, banner crest, rune circle, carved tablet faces) are drawn in code at load time.

No franchise characters, logos or names.
