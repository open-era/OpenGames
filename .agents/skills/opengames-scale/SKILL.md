---
name: opengames-scale
description: Scale an OpenGames slice into a multi-world production title using ContentRegistry, headless Blender .glb.gz and lit sprite pipelines (blender.mjs, art.mjs, asset-norm.mjs), progressive streaming, SaveStore, and parallel branch.mjs subagents.
license: MIT
---

# OpenGames Scale — Multi-World Campaigns, Blender/PBR Assets & Parallel Subagents

Use this skill (and `docs/SCALING.md`) whenever:
- The user requested **`target: alpha`**, **`beta`**, **`pre-release`**, or **`production`** (prove the playable slice first, then advance cleanly through the target milestone gates!), or
- You are promoting an existing `demo` step-by-step via `node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> --json` to add multi-world `ContentRegistry` campaigns, multi-phase bosses, versioned saves, multi-language i18n, and parallel subagent worktrees.

## 1. Headless Blender & Procedural Art Pipeline (`blender.mjs`, `art.mjs`, `asset-norm.mjs`)

Never hand-stack raw primitive boxes/spheres for actors! Build real studio assets in Wave 1 and Stage 2:
1. **3D `.glb.gz` Models & Pre-Rendered 2D Lit Sprite Sheets (`node tools/blender.mjs`)**:
   - Author reusable Python generator scripts importing `tools/blender/og_blender_kit.py` (beveled hard-surface & organic sculpting helpers, subdivision/boolean/array modifiers, PBR metallic/roughness/emissive node builders, rigged multi-part hierarchies, turntable 2D sprite-sheet renderer, and **automatic 4-view proof renders**).
   - Run `node tools/blender.mjs run games/<slug>/blender/build-assets.py --json` (and `node tools/blender.mjs sheet <glbPath> --out <4view.png> --json`) to export normalized `.glb.gz` meshes (loaded via `loadNormalizedGlb` from `@engine/3d`) or crisp multi-angle/multi-frame lit 2D sprite atlases, and inspect the 4-view render sheet with `Read`.
2. **Procedural PBR Maps & Textured Backdrops (`node tools/art.mjs`)**:
   - Bake offline `1600×900` WebGL2 backdrops across **30 presets** (`twilight-sky`, `deep-nebula`, `parchment-map`, `forest-canopy`, `gothic-cathedral`, `synthwave-horizon`, `abyssal-ocean`, `watercolor-meadow`, `art-deco-sunburst`, `sumi-ink-mountains`, `blueprint-grid`, `halftone-comic`, `chalkboard-slate`, `desert-mosaic`, `vector-grid`, `aurora-glass`, `sunlit-ocean`, `neon-rain-alley`, `foggy-gaslamp`, `crystalline-cavern`, `zen-garden-mist`, `neoclassical-sky`, `submerged-sonar`, `jade-temple-mist`, `aegean-vase-sunset`, `nordic-fjord-runes`, `volcanic-caldera`, `bamboo-mist-dojo`, `coral-reef-sunbeams`, `retro-arcade-carpet`) via `node tools/art.mjs bake-backdrop (--preset <id> | --art <ArtStyleId> | --setting <SettingId>) --out <file.png> --json` (or `node tools/art.mjs image --prompt "... no text, no watermark" --out <file.png> --json`), and synthesize deterministic GPU textures at boot with `bakeTerrain` (30 terrains in `@engine/2d`), `bakeProceduralSurface` (25 surfaces in `@engine/2d`), and `bakeProceduralPbrMaterial` (28 materials in `@engine/3d`).
3. **Asset Normalization & Pedestal Proof (`asset-norm.mjs` + `gallery.mjs`)**:
   - Normalize any external/AI/Blender PNG/WebP, `.glb`/`.glb.gz`, and OGG/WAV/MP3 files into budget-compliant assets via `node tools/asset-norm.mjs <slug> ... --json`.
   - Register every new biome's actors, bosses, props, and tiles in `cartridge.gallery` (`?scene=gallery`) and verify via `node tools/gallery.mjs <slug> --json`.

## 2. Progressive `<script type="application/octet-stream">` Streaming

- **Keep `src/sim/` and `src/content/` 100% Asset-Free**: Simulation runs purely on deterministic coordinates, hitboxes, tags, and telegraph timers so `node tools/sim.mjs` stays `< 200 ms` in Node.
- **Single-File Gzipped Asset Streams**: Declare binary assets under `build.data` in `games/<slug>/game.json`. `tools/build.mjs` packs them as gzipped `<script type="application/octet-stream">` blocks, and `loadNormalizedGlb`, `loadImageAsset`, and `loadBinaryAsset` (`@engine` / `@engine/3d`) stream and cache them identically over HTTP and offline `file://` while `QualityGovernor` maintains 60 FPS.

## 3. Modular `ContentRegistry` Campaigns (`<= 900` LOC per Domain File)

Domain files may scale cleanly up to **`900` lines** (`tools/audit.mjs` enforces pure deterministic rules across both `src/sim/` and `src/content/`). Register biomes, wave tables, enemy archetypes, weapons, and multi-phase bosses via `createRegistry` (`@engine`):

```ts
import { createRegistry } from '@engine';
import type { LevelDef } from '../sim/types.ts';

export const levelRegistry = createRegistry<LevelDef>('level')
  .register({ id: 'world-1', title: 'Sunken Drydocks', waves: 5, paletteShift: 0 })
  .register({ id: 'world-2', title: 'Magma Foundry', waves: 7, paletteShift: 1 })
  .register({ id: 'boss-core', title: 'Aegis Leviathan', waves: 1, isBoss: true, paletteShift: 2 });
```

Route `ctx.scene` inside `createWorld(ctx: SimInitContext)` (`'gallery'` for pedestal inspection, or `levelRegistry.has(ctx.scene)` for direct biome/boss boot) and list every world + boss in `game.json` under `dev.tour` (`>= 2` stops required for `alpha`; `>= 3` stops required for `beta`, `pre-release`, and `production`).

## 4. Parallel Subagent Scaling (`node tools/branch.mjs`)

Fan out multi-wave and multi-world work across parallel subagents without merge collisions:
1. Lock shared contracts in `DESIGN.md`, `src/sim/types.ts`, and `cartridge.gallery` on main first.
2. Create isolated worktrees under `.opengames/`:
   ```bash
   node tools/branch.mjs start <slug>-assets-world2 --json
   node tools/branch.mjs start <slug>-boss-sim --json
   node tools/branch.mjs start <slug>-hud-audio --json
   ```
3. Assign strictly disjoint module ownership (e.g., Worker A: `assets/` + `src/render/actors.ts`; Worker B: `src/content/levels/` + `src/sim/entities.ts`; Worker C: `src/ui/hud.ts` + `src/audio.ts`).
4. Require every worker to pass `node tools/audit.mjs <slug> --json` and `node tools/sim.mjs <slug> --steps 1800 --bot --json` before merging with `node tools/branch.mjs merge <branch> --json` and `node tools/branch.mjs clean --json`.

## 5. Milestone Promotion & Stage 3 Hardening Bridge (`promote.mjs` + `SaveStore` + `i18n` + `--sweep`)

Before entering `opengames-publish`:
- Run `node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> --json` to update `game.json` (`target`, `stage`, `dev.tour`, `languages`) and inspect the readiness checklist for remaining gaps.
- For **`beta`+**, wire versioned progression/unlock persistence in `src/persistence.ts` via `createSaveStore({ gameId, version, defaults, migrate })` or `createMetaSaveStore(gameId, metaProgression)` (28 schemas) and provide `>= 2` full UI locales (`en,zh` default).
- Verify determinism across milestone sweeps (`check.mjs` runs 5 seeds for `alpha`, 10 for `beta`, and 20 for `pre-release`/`production`; run `node tools/sim.mjs <slug> --sweep 100 --steps 3600 --bot --json` for final hardening) until every seed finishes with zero warnings, zero `NaN` states, and a clear 3-minute progression curve (`docs/HARDENING.md`).
