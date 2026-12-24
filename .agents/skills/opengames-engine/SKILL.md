---
name: opengames-engine
description: Build deterministic 2D and 3D games on the OpenGames GameCartridge architecture using @engine, @engine/2d, and @engine/3d, including 900-LOC domain modules, lit/GLB assets, ?scene=gallery, bespoke mountHud, and VisualMetrics.
license: MIT
---

# OpenGames Engine — Deterministic Studio `GameCartridge` Architecture

Every OpenGames title implements `GameCartridge<TWorld, TAction, TEvent, TRenderer>` (`engine/core/types.ts`) and boots via `startGame(cartridge)` from `@engine`. This separation lets `node tools/sim.mjs` simulate 30 seconds of gameplay in `< 200 ms` in pure Node while the browser runs the exact same simulation at 60/120 Hz with 5-layer HDR rendering, bespoke DOM HUDs, and WebAudio.

## 1. Studio Directory Layout & `<= 900`-Line Domain Module Cap

Focused domain modules (`actors`, `terrain`, `shaders`, `levels`, `hud`, `audio`) may scale cleanly up to **`900` lines per `.ts` file** so rich articulated rigs, shader setups, and multi-phase boss behaviors are never artificially choked:

```text
games/<slug>/
  DESIGN.md
  game.json              # quality, target, stage, build.data, dev.tour
  index.html
  assets/                # Blender .glb.gz models, lit sprite sheets, PBR/terrain maps, audio stems
  src/
    main.ts              # Only imports cartridge and calls startGame(cartridge)
    cartridge.ts         # Wires meta, actions, gallery, sim, botInput, inspect, render, mountHud, visualMetrics, onAudio
    audio.ts             # Layered procedural + custom WebAudio choreography (sfx + setMusic)
    persistence.ts       # Versioned createSaveStore(...) outside src/sim/
    ui/
      hud.ts             # Bespoke art-directed world-themed DOM HUD (cartridge.mountHud)
    content/             # Pure deterministic ContentRegistry worlds, waves, enemies, bosses
    sim/
      types.ts           # TWorld, TAction, TEvent, entity & telegraph state (zero DOM)
      world.ts           # createWorld(ctx), stepWorld(world, input, ctx), inspect(world)
      entities.ts        # Spawning, >=0.5s telegraphed AI state machines, collision resolution
      bot.ts             # Skill-scaled botInput(world, out, ctx) automated playtester
    render/
      renderer.ts        # 5-layer Stage2D or Stage3D coordinator + ?scene=gallery pedestal mode
      actors.ts          # Blender .glb.gz / sprite-atlas / >=6-12-part lit gouache/gloss rigs
      terrain.ts         # Sky backdrop, parallax scenery, bakeTerrain / bakeProceduralPbrMaterial
      vfx.ts             # Contact shadows, telegraphs, particles, tight HDR bloom accents
```

## 2. Hard TypeScript & Pure Simulation Determinism Rules

`tsconfig.base.json` enforces `strict: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, and `erasableSyntaxOnly: true`:
- Always use `import type { ... } from '@engine';` for type-only imports; never use `any` or `@ts-ignore`.
- Never use TypeScript `enum` or constructor parameter properties (`constructor(public x: number)`) — use string-literal unions and plain interfaces.
- Always guard indexed lookups (`const e = world.enemies[i]; if (!e) continue;`).

Inside `src/sim/**` and `src/content/**`:
- **Never** call `Math.random()`, `Date.now()`, `performance.now()`, or reference `window`, `document`, `localStorage`, Canvas, WebGL, Three.js, or WebAudio.
- **Never** value-import from `@engine/2d`, `@engine/3d`, `src/render/`, `src/ui/`, or `src/audio.ts`.
- **Always** use `ctx.rng` (`next`, `range`, `int`, `chance`, `pick`, `weighted`, `shuffle`, `angle`, `sign`, `noise2D`) and `normalizeSafe2D(dx, dy)` / `normalizeSafe3D(dx, dy, dz)` from `@engine`.
- **Honor `ctx.godMode` and `ctx.scene`**: Clamp lethal player HP drops at `>= 1` when `ctx.godMode` is `true`, and route `ctx.scene` (`'gallery'`, `'world-2'`, `'boss-core'`) cleanly in `createWorld(ctx)`.

## 3. Studio Rendering, Custom Themes, `?scene=gallery`, `mountHud` & `VisualMetrics`

Use [OpenVFX](../../../docs/OPENVFX.md) + the 1-screen [Quick API Reference](../../../docs/QUICKREF.md) through `stage.vfx` in every renderer via the **Website API** (`https://openvfx.ai/api/search`) or **MCP server** (`https://openvfx.ai/mcp`, `.mcp.json`). In Turn 1, read ONLY `docs/QUICKREF.md` + `docs/OPENVFX.md` and run ONE command `node tools/new-game.mjs <slug> ... --clean --vfx-queries "<q1>,<q2>,..."` (or re-bind via `node tools/vfx.mjs bind <slug> --replace "<desc1>" ...`), which writes compact URLs into `games/<slug>/game.json`, prints `use`/`params`/`variants`, and prewarms `.cache/openvfx/`; `build.mjs` automatically deduplicates `engine/vfx/` and bundles the host-scoped slim runtime. Play via `stage.vfx.play`/`cue`/`sequence`/`compose`, bind moving actor auras with `stage.vfx.track(key, id, x, y, active, opts)`, emit throttled anti-overlap numbers with `stage.vfx.popup(text, x, y, { targetKey, minY, ... })`, set `meta.titleLayout: 'top-crest' | 'bottom-bar'` to keep the title screen hero unobstructed, and drive `?scene=gallery` VFX pedestals via `stage.vfx.showcase(items, frame.time)` (omitting `period`). Keep `@engine/vfx` imports out of simulation and content.

For `polished` (default) and `flagship` builds — choose the renderer and visual language that best fits the game:
- **Any Visual Style (`meta.artStyle`, `meta.lightingMood`, `meta.colorPaletteMood`, `meta.uiDensity`, `preset: 'custom'` & `themeOverrides`)**: Pick any of the **100 composable art directions**, **32 lighting moods**, and **15 color palette moods** (incl. `colorblind-okabe-ito`, `colorblind-deuteranopia-safe` & `high-contrast-accessible`) across all **36 axes** in `docs/MATRIX.md` via `meta.artStyle` / `meta.lightingMood` / `meta.colorPaletteMood` / `meta.uiDensity` / `meta.accessibilityPreset` / `meta.proceduralAudioFoley` / `meta.animationStyle` / `meta.scoringStructure` (resolved at runtime via `getArtStyleRecipe`/`getRuntimeLightingMood`/`getRuntimeMetaDefaults`/`getRuntimePacing`/`getRuntimeControlScheme`/`getRuntimeColorPaletteMood`/`getRuntimeFailStateStyle`/`getRuntimeProgressionCurve`/`getRuntimeWorldScale`/`getRuntimeSoundMix`/`getRuntimeUiDensity`/`resolveTelegraphSec`/`applyColorPaletteMoodTokens`/`applyUiDensityTokens` from `@engine`, `composeGameBlueprint`/`getRuntimeCombatStyle`/`getRuntimeAiBehavior`/`getRuntimeVfxDensity`/`getRuntimeSessionLength`/`getRuntimeEconomyModel`/`getRuntimeNarrativeDelivery`/`getRuntimePhysicsFeel`/`getRuntimeCameraJuice`/`getRuntimeAccessibilityPreset`/`getRuntimeProceduralAudioFoley`/`getRuntimeAnimationStyle`/`getRuntimeScoringStructure` from `@engine/matrix`, `getPalette2DForArtStyle`/`applyColorPaletteMood2D` from `@engine/2d`, and `applyArtStyle3D` from `@engine/3d`), or customize `meta.themeOverrides` using the exact `ShellThemeOverrides` keys: `accent`, `accent2`, `accentInk`, `fg`, `muted`, `surface`, `surfaceStrong`, `btnBg`, `border`, `backdrop`, `glow`, `radius`, `radiusSm`, `font`. Set `musicMood: 'custom' | 'none'` when driving your own WebAudio soundtrack or ambient foley.
- **`Stage2D` (`@engine/2d` WebGL2)**: Use pre-rendered lit sprite sheets/atlases (`tools/blender.mjs` / `tools/art.mjs`), `bakeTerrain` (30 terrains), `setPaletteOverrides(...)`, and multi-part (`>= 6–12` subparts) per-pixel-lit `gouache` / `gloss` articulated actor rigs with contact shadows.
- **`StageCanvas2D` (`@engine/2d` via `createStageCanvas2D`)**: First-class HTML5 Canvas2D toolkit for crisp pixel art (`pixelArt: true`), hand-drawn illustration, board/card/puzzle games, vector art, and custom 2D effects (`mode: 'canvas2d' | 'custom'`, `bloomStrength: 0`, built-in `fitBounds`, `worldToScreen`/`screenToWorld`, `juice`, and `getVisualMetrics()`).
- **`Stage3D` (`@engine/3d` Three.js)**: Build watertight multi-material beveled/sculpted `.glb.gz` models with **Sculta** (`node tools/sculta.mjs batch <slug>`, `docs/SCULTA.md` — 5ms/mesh pure-Rust/WASM with 4-view studio PNGs) or Blender (`node tools/blender.mjs`), load via `loadNormalizedGlb`, apply painted PBR textures & equirectangular skyboxes via `loadTexture3D` (or `bakeProceduralPbrMaterial` / `tools/art.mjs`), pass `overrides` to `applyPreset3D`, add contact shadows, and keep post-bloom tight (`bloomThreshold >= 0.88`, `bloomStrength <= 0.26`) or disable bloom cleanly (`bloomStrength: 0`) for matte/stylized 3D worlds.
- **Pedestal Asset Gallery (`cartridge.gallery` & `?scene=gallery`)**: Declare `gallery: readonly GalleryEntrySpec[]` (`category: 'hero' | 'enemy' | 'boss' | 'prop' | 'terrain' | 'vfx'`) and render every asset isolated on labeled studio pedestals when `ctx.scene === 'gallery'` so `node tools/gallery.mjs <slug> --json` produces `.shots/gallery.png` in Wave 1.
- **Bespoke `cartridge.mountHud(ctx: HudMountContext)`**: Mount an art-directed HUD inside `ctx.hudRoot` returning `{ update(world, inspection, mode), dispose?() }`, routing localization through `ctx.t(...)` and pause/settings through `ctx.openPause()` / `ctx.openSettings()`. Generic fallback debug chips fail `polished`/`flagship` gates!
- **`cartridge.visualMetrics(world, renderer)`**: Report accurate `VisualMetrics` (`heroScreenSizePx >= 48` [`>= 64–96` action/platformer] or `focalSubjectSizePx >= 36` for non-avatar `genreProfile`s, `rawPrimitiveActors: 0`, `depthLayers >= 5` [`>= 3` for board/puzzle/card/narrative `genreProfile`s], `bloomStrength === 0` or `bloomThreshold >= 0.88 && bloomStrength <= 0.26`, `debugGridActive: false`, `bespokeHudMounted: true`).

- **Pure Genre Primitives (`@engine` & `@engine/core/*`)**: Use `findPathGrid`/`findPathHex`/`bfsReachable` (A\* & reachability), `createDeck`/`draftWeightedUnique` (card/deck/roguelike drafts), `createFsm`/`springStep`/`easeOutBack`/`createTweenManager` (phases & tweens), `createDialogueRunner` (branching narrative), `createHistoryStack` (undo/redo), `createInventory` (stacking & crafting), `createActionBuffer({ defaultWindowSec })` (input buffer, coyote, cooldowns, combos), `createJuice({ scale, hitstopScale })`, `resolveTelegraphSec` (`>= 0.50s` floor), `createTurnQueue` (initiative scheduling), `noise.ts` (`valueNoiseTileable2D`/`fbmTileable2D`/`worleyTileable2D`), `steering.ts` (`seek2D`, `flee2D`, `arrive2D`, `pursue2D`, `wander2D`, `flocking2D`, `patrolRoute2D`, `visionConeCheck2D`), `status-effects.ts` (`createStatusEffectManager`), `worldgen.ts` (`generateBspDungeon`, `generateCellularCave`, `generateIslandMap`), `director.ts` (`createWaveDirector`), `economy.ts` (`createMarketEconomy`), `quests.ts` (`createQuestTracker`), `grid-algo.ts` (`floodFill2D`, `lineOfSightBresenham2D`, `computeShadowcastFov2D`, `dijkstraMap2D`), `combo-score.ts` (`createScoreTracker`), `noise-3d.ts` (`hash3D`, `valueNoise3D`, `fbm3D`, `ridgeNoise3D`), `timeline.ts` (`createTimeline`), `behavior-tree.ts` (`btSelector`, `btSequence`, `btParallel`, `btInvert`, `btCooldown`, `btCondition`, `btAction`, `createBehaviorTree`), `loot-table.ts` (`createLootTable`), `spline.ts` (`createSpline2D`, `createSpline3D`), `spatial-fog.ts` (`createFogOfWar2D`, `FogCellState`), `combat-math.ts` (`resolveDamage`, `createHealthPool`), `verlet2d.ts` (`createVerletWorld2D`), `optics2d.ts` (`traceLaserBeam2D`, `createOpticsElement2D`, `reflectDirection2D`), `blueprint-graph.ts` (`createFlowGraph`), `card-synergy.ts` (`evaluateSynergies`), and `createMetaSaveStore` (28 schemas in `src/persistence.ts`).
- **Rich Universal Input (`InputSnapshot`)**: Read `pointerReleased`, `pointerDeltaX/Y`, `dragStartX/Y`, `secondaryDown`/`secondaryPressed` (right-click), `wheelDelta` (zoom/cycle), and opt-in `meta.pointerLock: true` (`pointerLocked`) seamlessly across human play and `botInput`.
- **Unboxed Screens & HUD**: Implement `cartridge.mountHud(ctx)` for bespoke in-game HUDs, and optional `cartridge.mountScreen(ctx)` when you want fully custom Title, Pause, Upgrade Draft, or Victory/Game Over overlays.
- **Procedural Craft Kits**: Use `bakeProceduralSurface` (25 surfaces: `parchment`/`wood`/`stone`/`linen`/`water`/`pixel-dither`/`halftone`/`blueprint`/`chalk`/`mosaic`/`woven-felt`/`concrete`/`frosted-glass`/`porcelain`/`fresco`/`circuit`/`zen-sand`/`marble`/`copper`/`jade`/`terracotta-pottery`/`runestone`/`tatami`/`lava-crust`/`coral`), `drawNineSlice`, `rasterizeSvgSprite`, `canvas2d-kit`, `drawMinimap2D`/`drawRadarSweep2D` (`minimap2d.ts`), and `@engine/render2d/camera-rig-ext2d.ts` (`worldToIso2D`, `axialToPixelHex2D`, `computeParallaxOffset2D`, `computeMultiTargetBounds2D`) from `@engine/2d`, `@engine/render3d/kit3d-ext.ts` (`buildProceduralTree3D`, `buildProceduralArch3D`, `buildProceduralCrystal3D`, `buildSplineRibbonGeometry3D`, `stepOrbitCamera3D`) from `@engine/3d`, plus 22 arcade & tactile SFX (`cardFlip`, `woodTap`, `diceRoll`, `footstep`, `splash`, `swordClash`, `chime`, `pageTurn`), `AudioDirector.setFoleyProfile`, 29 adaptive `MusicTimbreId`s (`bpmScale`), and `audio.playTone`/`playChord` for custom procedural soundtracks.
- **Fast Iteration Loop**: Use `node tools/sim.mjs <slug> --bot --agency --json` for `< 300ms` skill/AFK balance checks, `node tools/snap.mjs <slug> --at 0,5,15 --build --json` for ~2-3s multi-moment visual checks, and `node tools/dev.mjs <slug>` for live-reload human playtesting. **55** opt-in genre playbooks live in `docs/genres/*.md`.

## 4. `inspect(world)` & Skill-Scaled `botInput(world, out, ctx)`

- Return accurate `bounds` (`plane: 'xy'` for 2D or `plane: 'xz'` for 3D ground-plane worlds), `score`, `wave`/`level`, `outcome` (`'playing' | 'gameover' | 'victory'`), and active `entities` tagged with valid `EntityTag` values (`'player' | 'enemy' | 'pickup' | 'goal' | 'hazard' | 'solid' | 'projectile' | 'prop'`) and real `w`/`h`/`radius` dimensions.
- Implement a purposeful, skill-scaled `botInput(world, out, ctx)` (`ctx.skill` in `0..1`, using `ctx.rng` for any human-like jitter) that reads enemy telegraph states, dodges hazards, collects pickups, and progresses through waves and bosses.

## 5. Studio Multi-Speed Verification Loop

1. **Wave 1 Gallery Proof**: `node tools/gallery.mjs <slug> --json` $\rightarrow$ inspect `games/<slug>/.shots/gallery.png` with `Read`.
2. **Wave 2 Fast Inner Loop (`< 200 ms` in Node — run after every sim edit)**:
   ```bash
   node tools/audit.mjs <slug> --json
   node tools/sim.mjs <slug> --steps 1800 --bot --json
   ```
3. **Wave 3 20-Stage Review Gate + Blind Critic**:
   ```bash
   node tools/build.mjs <slug> --json
   node tools/review.mjs <slug> --json
   ```
   Then spawn a **fresh read-only subagent** following `.agents/skills/opengames-critic/SKILL.md` to inspect `.shots/review/*.png` before handoff. See `docs/API.md` for complete contract signatures.
