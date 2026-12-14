# OpenGames Engine & Studio CLI API Reference

This document is the authoritative TypeScript and CLI contract reference for OpenGames (`engine/core/types.ts`, `@engine`, `@engine/2d`, `@engine/3d`, and `node tools/*.mjs`).

---

## 1. Module Imports, `<= 900` LOC Cap & TypeScript Compiler Rules

`tsconfig.base.json` defines five path aliases and strict modern TypeScript settings:

| Import Path | Target | Purpose |
| :--- | :--- | :--- |
| `@engine` | `./engine/index.ts` | Lean game runtime: `defineGame`, `startGame`, `getArtStyleRecipe`/`getAudioStyleRecipe`/`getHudStyleRecipe`/`getToneRecipe`/`getRuntimeLightingMood`/`getRuntimeMetaDefaults`/`getRuntimePacing`/`getRuntimeControlScheme`/`getRuntimeColorPaletteMood`/`getRuntimeFailStateStyle`/`getRuntimeProgressionCurve`/`getRuntimeWorldScale`/`getRuntimeSoundMix`/`getRuntimeUiDensity`, `resolveTelegraphSec`, `applyHudStyleTokens`/`applyColorPaletteMoodTokens`/`applyUiDensityTokens`, `normalizeSafe2D/3D`, `findPathGrid`/`findPathHex`/`bfsReachable`, `createDeck`/`draftWeightedUnique`, `createFsm`/`springStep`, `createTweenManager`, `createDialogueRunner`, `createTurnQueue`, `createRegistry`, `createSaveStore`/`createMetaSaveStore`, plus pure simulation primitives & shared types (§2–§5) |
| `@engine/2d` | `./engine/2d.ts` | `createStage2D` / `Stage2D`, `createStageCanvas2D` / `StageCanvas2D`, `getPalette2DForArtStyle`, `applyColorPaletteMood2D`, `bakeTerrainTexture2D` (30 terrains), `bakeProceduralSurface` (25 surfaces), `drawNineSlice`/`rasterizeSvgSprite`, `createSpriteAnimator2D`, `canvas2d-kit` (`drawRoundedRect`, `drawBeveledCard`, `drawBadge`, `drawSegmentedBar`, `drawSpeechBubble`), `drawMinimap2D`/`drawRadarSweep2D`, `CameraRig2D`, `resolveCircleCircleBounce2D`/`resolveCircleAABBBounce2D`/`computeSeparation2D` (§6) |
| `@engine/vfx` | `./engine/vfx.ts` | [OpenVFX](OPENVFX.md) definitions, handles, events, `EFFECTS`, `BINDINGS`, `defineEffect`, `StageVfx`, `neon`, `pixel` and `toon` |
| `@engine/3d` | `./engine/3d.ts` | `createStage3D` / `Stage3D` Three.js HDR stage, `applyArtStyle3D`, `loadNormalizedGlb`, `bakeProceduralPbrMaterial` (28 PBR materials), tight post-bloom, `TacticalOverlay3D`, `QualityGovernor`, asset loaders, `THREE` (§6; `kit3d-ext.ts` under `@engine/render3d/kit3d-ext.ts`) |
| `@engine/matrix` | `./engine/matrix.ts` | Design-time & CLI 36-axis matrix barrel: `composeGameBlueprint`, `suggestMatrixFromPrompt`, `listMatrixAxes`, all 36-axis `*_RECIPES` tables, and `getRuntimeCombatStyle`/`getRuntimeAiBehavior`/`getRuntimeVfxDensity`/`getRuntimeSessionLength`/`getRuntimeEconomyModel`/`getRuntimeNarrativeDelivery`/`getRuntimePhysicsFeel`/`getRuntimeCameraJuice`/`getRuntimeProgressionCurve`/`getRuntimeWorldScale`/`getRuntimeSoundMix`/`getRuntimeUiDensity`/`getRuntimeAccessibilityPreset`/`getRuntimeProceduralAudioFoley`/`getRuntimeAnimationStyle`/`getRuntimeScoringStructure` (kept separate from `@engine` so game bundles stay lean) |
| `@engine/*` | `./engine/*` | Submodule access when extending engine internals |

### Mandatory `tsconfig.base.json` & `audit.mjs` Rules

- **Domain Module Budget (`<= 900` Lines)**: Focused domain modules (`actors.ts`, `terrain.ts`, `shaders.ts`, `levels/*.ts`, `hud.ts`, `audio.ts`) may scale cleanly up to **`900` lines** per `.ts` file so articulated rigs, procedural textures, and boss phases are never cramped.
- **`verbatimModuleSyntax: true`**: Always import types with `import type { ... } from '@engine';`.
- **`erasableSyntaxOnly: true`**: Do **not** use TypeScript `enum`, `namespace`, or constructor parameter properties (`constructor(public x: number)`). Use string-literal union types and plain interfaces/objects.
- **`noUncheckedIndexedAccess: true`**: Array and record indexing returns `T | undefined`; always narrow before dereferencing (`const e = world.enemies[i]; if (!e) continue;`).
- **Pure simulation and content** — Keep `Math.random()`, wall-clock timers, DOM/storage globals and value imports from `@engine/2d`, `@engine/3d`, `@engine/vfx`, render, UI and audio out of `src/sim/` and `src/content/`. Strict TypeScript prohibits `any` and `@ts-ignore`.

---

## 2. Core Boot, Safe Vector Math & Registries (`@engine`)

### `defineGame(cartridge)` & `startGame(cartridge)`

```ts
import { defineGame, startGame } from '@engine';
import { cartridge } from './cartridge.ts';

// Pure validation wrapper safe in headless Node (`tools/sim.mjs`):
export const validated = defineGame(cartridge);

// Browser entrypoint (`src/main.ts`):
startGame(cartridge);
```

`startGame(cartridge)` owns the entire browser runtime:
- Fixed-timestep simulation accumulator (`meta.tickRate ?? 60` Hz) with interpolation factor `frame.alpha`.
- Universal 4-device input polling (Keyboard, Mouse, Gamepad, Touch virtual buttons/joystick).
- Title, Pause, Game Over, Victory, Settings, Language switcher, and Bespoke `mountHud` container (`HudMountContext.hudRoot`).
- First-gesture WebAudio unlock and `AudioDirectorInterface` routing.
- Deterministic `window.__GAME__` (`WindowGameHook`) automation interface used by `tools/gallery.mjs`, `tools/check.mjs`, `tools/review.mjs`, and `tools/tour.mjs`.

> [!IMPORTANT]
> Never write a custom `requestAnimationFrame` loop or custom `window.__GAME__` assignment in cartridge code.

### `normalizeSafe2D` & `normalizeSafe3D`

Never divide vector components directly by `Math.hypot(...)` without guarding zero length (`0 / 0 === NaN`, which fails `tools/sim.mjs`). Always use the engine's safe normalizers inside `src/sim/`:

```ts
import { normalizeSafe2D, normalizeSafe3D } from '@engine';

const dir2 = normalizeSafe2D(target.x - player.x, target.y - player.y);
player.vx = dir2.x * SPEED;
player.vy = dir2.y * SPEED;

const dir3 = normalizeSafe3D(waypoint.x - ship.x, waypoint.y - ship.y, waypoint.z - ship.z);
ship.vx = dir3.x * THRUST;
ship.vy = dir3.y * THRUST;
ship.vz = dir3.z * THRUST;
```

### `ContentRegistry`, `createSaveStore`, `createMetaSaveStore` & Pure Genre Primitives

- **`createRegistry<T>(kind)`**: Typed Stage 2 registry for modular biomes, enemy archetypes, weapons, bosses, and upgrades; throws structured `OpenGamesDiagnosticError` on missing or duplicate IDs.
- **`createSaveStore({ gameId, version, defaults, migrate })` & `createMetaSaveStore(gameId, metaProgression, extraDefaults?, opts?)`**: Versioned browser save persistence (placed in `src/persistence.ts` outside `src/sim/`) with automatic in-memory fallback in Node, `?dev=1`, and restricted portal iframes; `createMetaSaveStore` seeds canonical defaults for all **28 `MetaProgressionId` schemas** (`score-only`, `star-rating-mastery`, `meta-currency-shop`, `unlock-codex`, `skill-tree-rpg`, `deck-relic-collection`, `season-ladder-elo`, etc. — full catalog in `docs/MATRIX.md`).
- **Pure Simulation Primitives (`src/sim/`-safe)**:
  - **`createHistoryStack<T>(initial, { maxDepth?, clone? })`**: Deterministic immutable undo/redo stack (`push`, `undo`, `redo`, `canUndo`, `canRedo`, `current`) for puzzles, tactics, builders, and `undo-turn-rewind` / `no-fail-cozy` fail-state economies.
  - **`createInventory({ maxStack?, initial? })`**: Deterministic stackable inventory & atomic crafting (`add`, `remove`, `count`, `has`, `spend`, `canCraft`, `craft`, `snapshot`, `restore`).
  - **`createActionBuffer({ defaultWindowSec? })`**: Deterministic input buffering (default `0.12s`, tunable per `controlScheme` via `inputBufferSec`), coyote/i-frame/cooldown timers, and combo decay (`step(dt)`, `buffer`, `consume`, `setTimer`, `useCooldown`, `hitCombo`, `combo`).
  - **`createJuice({ scale?, hitstopScale?, reducedMotion?, seed?, maxShakePx?, maxShakeAngleRad?, traumaDecayPerSec? })`**: Deterministic camera shake, entity squash/flash, and hitstop (`JuiceOptions.scale` from `meta.tone`, `JuiceOptions.hitstopScale` from `meta.pacing`, both clamped `0.25–2.0`).
  - **`resolveTelegraphSec(baseSec, pacing?)`**: Scales enemy wind-up telegraph duration by `meta.pacing`'s `telegraphScale` while **always enforcing the `>= 0.50s` studio fairness floor**.
  - **`applyColorPaletteMoodTokens(target, colorPaletteMood?)`**: Applies runtime CSS custom properties (`--og-accent`, `--og-danger`, `--og-safe`, WCAG contrast & Okabe-Ito tokens) onto the shell root (`style-native` = zero-op).
  - **`applyUiDensityTokens(target, uiDensity?)`**: Applies `data-og-ui-density` plus runtime CSS custom properties (`--og-hud-scale`, `--og-font-scale`, `--og-touch-min`) onto the shell/root from `getRuntimeUiDensity(uiDensity)`.
  - **`noise.ts`**: Pure tileable deterministic noise & PRNG (`createMulberry32`, `wrapMod`, `hash2D`, `valueNoiseTileable2D`, `fbmTileable2D`, `worleyTileable2D`).
  - **`steering.ts` (`@engine/core/steering.ts`)**: Pure deterministic 2D Reynolds steering & AI vision utilities (`seek2D`, `flee2D`, `arrive2D`, `pursue2D`, `wander2D`, `flocking2D`, `patrolRoute2D` supporting `'loop' | 'pingpong' | 'once'`, and `visionConeCheck2D`).
  - **`status-effects.ts` (`@engine/core/status-effects.ts`)**: Pure deterministic buff/debuff, DoT/HoT, and stat-multiplier manager `createStatusEffectManager()` (`apply`, `step`, `getStatMultiplier`, `has`, `hasTag`, `stacksOf`, `get`, `list`, `setImmunity`, `isImmune`, `cleanse`, `dispel`, `clear`, `snapshot`, `restore`; `StatusStackMode`: `'stack' | 'refresh' | 'replace' | 'ignore'`).
  - **`worldgen.ts` (`@engine/core/worldgen.ts`)**: Deterministic `GridMap2D` procedural map generators aligned with `Tilemap2D` and `findPathGrid`: `generateBspDungeon(rng, opts?)` (returns `rooms`, `spawn`, `bossRoom`, `treasureRooms`), `generateCellularCave(rng, opts?)` (connected caverns with geodesic `spawn`/`goal`), and `generateIslandMap(rng, opts?)` (`IslandBiome` `0..5` with `elevation`, `moisture`, `spawn`, `peak`).
  - **`director.ts` (`@engine/core/director.ts`)**: Deterministic wave & escalation director `createWaveDirector(config?)` (`step(dt, rng?)`, `notifyBossDefeated()`, `reset()`, `snapshot()`) across `'telegraph' | 'active' | 'breather' | 'boss' | 'complete'` phases and `'linear' | 'ease-in' | 's-curve' | 'steep'` curves, emitting `'waveStart' | 'spawnBudget' | 'breather' | 'bossWarning' | 'complete'` while enforcing `resolveTelegraphSec` `>= 0.50s` wind-up floors.
  - **`economy.ts` (`@engine/core/economy.ts`)**: Pure deterministic commodity market & cost-basis simulation `createMarketEconomy(specs, opts?)` (`quote`, `quotes`, `buy`, `sell`, `adjustSupply`, `adjustDemand`, `tick(rng?)`, `history`, `holding`, `avgCost`, `netProfit`, `snapshot`, `restore`) with power-law elasticity, bid-ask spreads, mean reversion, and volatility.
  - **`quests.ts` (`@engine/core/quests.ts`)**: Pure deterministic multi-step quest & objective tracker `createQuestTracker<TReward>(specs, options?)` (`get`, `getStatus`, `list`, `listByStatus`, `canActivate`, `activate`, `advanceObjective`, `recordEvent`, `fail`, `abandon`, `step`, `snapshot`, `restore`, `reset`) across `'locked' | 'available' | 'active' | 'completed' | 'failed'` statuses with prerequisite auto-unlocking, sequential/parallel objectives, optional steps, and deterministic time limits.
  - **`grid-algo.ts` (`@engine/core/grid-algo.ts`)**: Pure deterministic 2D grid algorithms (`floodFill2D`, `lineOfSightBresenham2D`, `computeShadowcastFov2D`, `dijkstraMap2D`) using `GridPoint` / `GridCell` for 4/8-way BFS flood-fill, Bresenham LOS, 8-octant recursive shadowcast FOV, and multi-goal Dijkstra distance/downhill flow maps.
  - **`combo-score.ts` (`@engine/core/combo-score.ts`)**: Pure deterministic score, combo multiplier, decay timer, medal grading (`'S' | 'A' | 'B' | 'C' | 'D'`), par-split evaluation, and personal-best delta tracker `createScoreTracker(config?)` (`addPoints`/`add`, `step`, `recordMove`, `breakCombo`, `multiplier`, `evaluateGrade`/`rank`, `evaluatePar`, `recordSplit`, `setPersonalBest`, `bestDelta`, `reset`, `snapshot`, `restore`).
  - **`noise-3d.ts` (`@engine/core/noise-3d.ts`)**: Pure deterministic 3D volumetric noise (`hash3D`, `valueNoise3D`, `fbm3D`, `ridgeNoise3D`, `Noise3DOptions`, `RidgeNoise3DOptions`) with optional periodic `period >= 1` tiling for volumetric worlds, caves, clouds, and 3D terrain.
  - **`timeline.ts` (`@engine/core/timeline.ts`)**: Pure deterministic event & telegraph sequencer `createTimeline<TPayload>(config)` (`step`, `seek`, `pause`, `resume`, `setSpeed`, `activeTelegraphs`, `reset`) supporting `'once' | 'loop'` modes, `EASINGS`, and cue wind-ups enforced via `resolveTelegraphSec(..., config.pacing)` (`>= 0.50s` floor).
  - **`behavior-tree.ts` (`@engine/core/behavior-tree.ts`)**: Pure deterministic stateless-definition AI behavior tree runtime (`btSelector`, `btSequence`, `btParallel`, `btInvert`, `btCooldown`, `btCondition`, `btAction`, `createBehaviorTree`) with per-tree isolated `BtMemory` so static AI trees in `src/content/` share safely across entities (`'success' | 'failure' | 'running'`, reactive vs `memory: true`, `'require-all' | 'require-one'`).
  - **`loot-table.ts` (`@engine/core/loot-table.ts`)**: Pure deterministic weighted & rarity-tiered loot roller `createLootTable<T, TRarity>(entries, config?)` (`roll`, `rollMany`, `rollUniqueDraft`, `getPityCount`, `getDropCount`, `snapshot`, `restore`, `reset`) with `LootRarity` tiers, `minRoll`, `maxDrops`, tag filters, and `LootPityRule` guarantees.
  - **`spline.ts` (`@engine/core/spline.ts`)**: Pure deterministic 2D & 3D Catmull-Rom splines `createSpline2D(points, opts?)` & `createSpline3D(points, opts?)` (`sampleAtT`, `sampleAtDistance`, `tangentAtT`, `normalAtT`, `frameAtT`, `frameAtDistance`, `distanceToT`, `tToDistance`, `nearestPoint`) with uniform arc-length LUTs, stable 3D Frenet/up frames, and closed/open paths.
  - **`spatial-fog.ts` (`@engine/core/spatial-fog.ts`)**: Pure deterministic 2D Fog-of-War grid `createFogOfWar2D(width, height)` / `createFogOfWar2D(options)` (`FogCellState`: `Unseen = 0`, `Explored = 1`, `Visible = 2`, `revealCircle`, `revealFov` integrated with `computeShadowcastFov2D`, `clearVisible`, `isVisible`, `isExplored`, `exploredRatio`, compact base64url `snapshot`/`restore`, `reset`).
  - **`combat-math.ts` (`@engine/core/combat-math.ts`)**: Pure deterministic combat damage resolver `resolveDamage(packet, defense?, rng?)` (crits, armor penetration, elemental resistances, shield absorption, i-frames, directional knockback) and stateful `createHealthPool(config)` (`damage`, `heal`, `addShield`, `setIFrames`, `setMaxHp`, `setMaxShield`, `step`, `revive`, `reset`, `snapshot`, `restore`).
  - **`minimap2d.ts` (`@engine/2d` / `engine/render2d/minimap2d.ts`)**: Canvas2D tactical HUD primitives `drawMinimap2D(ctx, opts)` (aspect-preserving or stretched world bounds, terrain & 3-state fog grid compatible with `FogOfWar2D.cells` / `computeShadowcastFov2D`, camera viewport rect, directional chevrons, objective diamonds, edge-clamped blips) and `drawRadarSweep2D(ctx, opts)` (rotating sonar/ATC sweep wedge, range & pulse echo rings, decaying contact echoes).
  - **`verlet2d.ts` (`@engine/core/verlet2d.ts`)**: Pure deterministic 2D Verlet particle, rope, and cloth physics solver `createVerletWorld2D(config?)` (`addPoint`, `addLink`, `createRope`, `createClothGrid`, `pinPoint`, `applyForce`, `step`, `reset`, supporting `breakThreshold` tearing, circle colliders, and restitution `bounds`).
  - **`optics2d.ts` (`@engine/core/optics2d.ts`)**: Pure deterministic 2D geometric optics & laser beam tracer (`traceLaserBeam2D`, `createOpticsElement2D`, `reflectDirection2D`) supporting `'mirror' | 'splitter' | 'blocker' | 'receiver'`, `oneSided` backface absorption, `receiverHits` aggregation, and `maxDistance`/`maxBounces`/`maxSegments`/`minIntensity` guards.
  - **`blueprint-graph.ts` (`@engine/core/blueprint-graph.ts`)**: Pure deterministic resource/fluid/power flow graph `createFlowGraph(init?)` (`addNode`, `removeNode`, `connect`, `disconnect`, `step`, `nodeBuffer`, `totalDelivered`, `bottlenecks`, `snapshot`, `restore`) across `'item' | 'fluid' | 'power'` (`FlowMedium`), `'source' | 'processor' | 'storage' | 'sink' | 'buffer'`, priority-ordered edges, conversion ratios, and `'edge_capacity' | 'downstream_full' | 'starved'` bottleneck reporting.
  - **`card-synergy.ts` (`@engine/core/card-synergy.ts`)**: Pure deterministic card, unit, and relic synergy evaluator `evaluateSynergies(items, rules, options?)` (`SynergyItem`, `SynergyRule`, `SynergyTier`, `ActiveSynergy`, `SynergyEvalResult`) supporting `'any' | 'all'` tag matching, `'highest' | 'stacked'` multi-tier thresholds, additive chip + multiplicative mult stacking, and deterministic tie-breaking.
  - **`camera-rig-ext2d.ts` (`@engine/render2d/camera-rig-ext2d.ts`)**: Pure deterministic 2D projection & framing extensions: `worldToIso2D`, `isoToWorld2D` (matching `drawIsoTile2D` + elevation), `axialToPixelHex2D`, `pixelToAxialHex2D` (`'pointy' | 'flat'` hex rounding), `computeParallaxOffset2D` (wrapped layer scrolling), and `computeMultiTargetBounds2D` (zoom-to-fit framing clamped to `WorldBounds`).
  - **`kit3d-ext.ts` (`@engine/render3d/kit3d-ext.ts`)**: Pure Three.js + deterministic procedural 3D builders and orbit camera: `buildProceduralTree3D` (`'pine' | 'broadleaf' | 'stylized'`), `buildProceduralArch3D`, `buildProceduralCrystal3D`, `buildSplineRibbonGeometry3D(spline, options?)` (frame-aligned `Spline3D` ribbon mesh), and `stepOrbitCamera3D(camera, state, dt, input?)`.

---

## 3. Preset, Quality, Scope & Tag Identifiers (`engine/core/types.ts`)

```ts
export type GameMode = 'title' | 'playing' | 'paused' | 'gameover' | 'victory';

export type VisualPresetId =
  | 'neon-cyber'
  | 'sunny-stylized'
  | 'retro-crt'
  | 'tactical-clean'
  | 'orbital-hdr'
  | 'custom';

export type MusicMoodId =
  | 'arcade-drive'
  | 'synthwave-pulse'
  | 'cozy-chiptune'
  | 'tactical-ambient'
  | 'custom'
  | 'none';

export type GenreProfile =
  | 'avatar-action'
  | 'platformer'
  | 'pointer-puzzle'
  | 'tactical-strategy'
  | 'physics-builder'
  | 'narrative-rpg'
  | 'custom';

export type GameRenderMode = '2d' | '3d' | 'canvas2d' | 'custom';

export type SfxPresetId =
  | 'jump' | 'land' | 'shoot' | 'laser' | 'hit' | 'explosion' | 'coin'
  | 'powerup' | 'dash' | 'alarm' | 'victory' | 'gameover' | 'uiClick' | 'uiHover'
  | 'cardFlip' | 'woodTap' | 'diceRoll' | 'footstep' | 'splash' | 'swordClash' | 'chime' | 'pageTurn';

export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type CraftBar = 'prototype' | 'polished' | 'flagship';
export type TargetScope = 'demo' | 'production';
export type ActiveDevice = 'keyboard' | 'mouse' | 'gamepad' | 'touch';

export type EntityTag =
  | 'player' | 'enemy' | 'pickup' | 'goal' | 'hazard' | 'solid' | 'projectile' | 'prop';

export type MusicTimbreId =
  | 'synth' | 'lofi-keys' | 'acoustic-pluck' | 'dark-drone' | 'industrial'
  | 'jazz-brush' | 'harpsichord' | 'tribal-drums' | 'fm-16bit'
  | 'synth-arp' | 'cathedral-organ' | 'electric-piano' | 'space-pad'
  | 'bowed-strings' | 'muted-twang' | 'glitch-bitcrush' | 'sonar-pulse'
  | 'koto-shamisen' | 'brass-fanfare' | 'steel-drum' | 'sub-bass-dub'
  | 'marimba-wood' | 'sitar-drone' | 'accordion-folk' | 'choir-pad'
  | 'shakuhachi-flute' | 'kalimba-thumb' | 'acid-303-bass' | 'harp-celesta'; // 29 adaptive music timbres

export interface MusicState {
  readonly mood?: MusicMoodId;
  readonly bpm?: number;
  readonly bpmScale?: number; // Scales playback tempo cleanly (e.g. from `meta.pacing`)
  readonly intensity?: number;
  readonly active?: boolean;
  readonly scaleHz?: readonly number[];
  readonly timbre?: MusicTimbreId;
}

// Composable 36-Axis Matrix IDs (full union catalogs in `engine/core/types.ts` & `docs/MATRIX.md`):
// `ArtStyleId` (100), `GenreId` (100), `PlayStyleId` (40), `CameraStyleId` (32),
// `SettingId` (58), `LoopStyleId` (35), `AudioStyleId` (45), `PhysicsModelId` (37),
// `PlayerModeId` (19), `DifficultyCurveId` (18), `WorldGenId` (24), `HudStyleId` (36),
// `ToneId` (28), `LightingMoodId` (32), `MetaProgressionId` (28), `PacingId` (12),
// `ControlSchemeId` (13), `ColorPaletteMoodId` (15), `FailStateStyleId` (12),
// `CombatStyleId` (11), `AiBehaviorId` (11), `VfxDensityId` (8), `SessionLengthId` (8),
// `EconomyModelId` (10), `NarrativeDeliveryId` (9), `PhysicsFeelId` (9), `CameraJuiceId` (8),
// `ProgressionCurveId` (9), `WorldScaleId` (8), `SoundMixId` (8), `UiDensityId` (8),
// `AccessibilityPresetId` (9), `ProceduralAudioFoleyId` (8), `AnimationStyleId` (9),
// `ScoringStructureId` (9), `ViewportOrientation`, `TouchLayoutKind`.
```

---

## 4. `GameCartridge`, `GalleryEntrySpec`, `mountHud`, `mountScreen` & `VisualMetrics`

```ts
export interface GameMeta {
  readonly id: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly genre?: string;
  readonly genreId?: GenreId;
  readonly genreProfile?: GenreProfile;
  readonly playStyle?: PlayStyleId;
  readonly cameraStyle?: CameraStyleId;
  readonly setting?: SettingId;
  readonly loopStyle?: LoopStyleId;
  readonly audioStyle?: AudioStyleId;
  readonly physicsModel?: PhysicsModelId;
  readonly playerMode?: PlayerModeId;
  readonly difficultyCurve?: DifficultyCurveId;
  readonly worldGen?: WorldGenId;
  readonly hudStyle?: HudStyleId;
  readonly tone?: ToneId;
  readonly lightingMood?: LightingMoodId;
  readonly metaProgression?: MetaProgressionId;
  readonly pacing?: PacingId;
  readonly controlScheme?: ControlSchemeId;
  readonly colorPaletteMood?: ColorPaletteMoodId;
  readonly failStateStyle?: FailStateStyleId;
  readonly combatStyle?: CombatStyleId;
  readonly aiBehavior?: AiBehaviorId;
  readonly vfxDensity?: VfxDensityId;
  readonly sessionLength?: SessionLengthId;
  readonly economyModel?: EconomyModelId;
  readonly narrativeDelivery?: NarrativeDeliveryId;
  readonly physicsFeel?: PhysicsFeelId;
  readonly cameraJuice?: CameraJuiceId;
  readonly progressionCurve?: ProgressionCurveId;
  readonly worldScale?: WorldScaleId;
  readonly soundMix?: SoundMixId;
  readonly uiDensity?: UiDensityId;
  readonly accessibilityPreset?: AccessibilityPresetId;
  readonly proceduralAudioFoley?: ProceduralAudioFoleyId;
  readonly animationStyle?: AnimationStyleId;
  readonly scoringStructure?: ScoringStructureId;
  readonly description?: string;
  readonly mode: GameRenderMode;
  readonly artStyle?: ArtStyleId;
  readonly preset?: VisualPresetId;
  readonly themeOverrides?: ShellThemeOverrides;
  readonly musicMood?: MusicMoodId;
  readonly trackPlayerStuck?: boolean;
  readonly quality?: CraftBar;
  readonly target?: TargetScope;
  readonly tickRate?: 60 | 120;
  readonly viewport?: {
    readonly width: number;
    readonly height: number;
    readonly orientation?: 'landscape' | 'portrait' | 'any';
  };
  readonly howToPlay?: readonly string[];
  readonly controlsHint?: readonly { readonly action: string; readonly keys: string }[];
  readonly languages?: readonly string[];
  readonly strings?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly touchLayout?: 'stick-buttons' | 'dual-stick' | 'tap-only' | 'none';
  readonly pointerLock?: boolean;
}

export interface GalleryEntrySpec {
  readonly id: string;
  readonly label: string;
  readonly category?: 'hero' | 'enemy' | 'boss' | 'prop' | 'terrain' | 'vfx';
  readonly scene?: string;
}

export interface HudMountContext {
  readonly hudRoot: HTMLElement;
  readonly lang: string;
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
  openPause(): void;
  openSettings(): void;
  restart(): void;
}

export interface BespokeHudHandle<TWorld = unknown> {
  update(world: TWorld, inspection: WorldInspection, mode: GameMode): void;
  dispose?(): void;
}

export interface ScreenMountContext {
  readonly screenRoot: HTMLElement;
  readonly lang: string;
  readonly languages: readonly string[];
  t(key: string, vars?: Readonly<Record<string, string | number>>): string;
  setLang(lang: string): void;
  start(): void;
  resume(): void;
  restart(): void;
  openSettings(): void;
}

export interface CustomScreenHandle<TWorld = unknown> {
  update(world: TWorld, inspection: WorldInspection, mode: GameMode): void;
  dispose?(): void;
}

export interface VisualMetrics {
  readonly backend: '2d' | '3d' | 'custom';
  readonly heroScreenWidthPx: number;
  readonly heroScreenHeightPx: number;
  readonly heroScreenSizePx: number;       // >= 48px (>= 64-96px action/platformers) at 1280x720
  readonly focalSubjectSizePx?: number;    // >= 36px for non-avatar genreProfiles (tile/card/unit)
  readonly boundTextures: number;
  readonly litMaterialsOrSubparts: number;
  readonly rawPrimitiveActors: number;     // Must be 0 for `polished` and `flagship`!
  readonly depthLayers: number;            // >= 5 for avatar/3D worlds; >= 3 for non-avatar genreProfiles
  readonly trianglesOrInstances: number;
  readonly bloomThreshold: number;         // >= 0.88 when bloom active (ignored if bloomStrength === 0)
  readonly bloomStrength: number;          // <= 0.26 (or 0 for crisp pixel/ink/painterly/tabletop styles)
  readonly debugGridActive: boolean;       // Must be false for `polished` and `flagship`
  readonly bespokeHudMounted: boolean;     // Must be true for `polished` and `flagship`
}

export interface GameCartridge<
  TWorld = unknown,
  TAction extends string = string,
  TEvent = unknown,
  TRenderer = unknown,
> {
  readonly meta: GameMeta;
  readonly actions: Readonly<Record<TAction, ActionBinding>>;
  readonly gallery?: readonly GalleryEntrySpec[];
  createWorld(ctx: SimInitContext): TWorld;
  stepWorld(world: TWorld, input: InputSnapshot<TAction>, ctx: SimTickContext<TEvent>): void;
  botInput?(
    world: TWorld,
    out: MutableBotInput<TAction>,
    ctx: { readonly rng: RngInterface; readonly tick: number; readonly time: number; readonly skill: number }
  ): void;
  inspect(world: TWorld): WorldInspection;
  setupRenderer?(canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement, meta: GameMeta): TRenderer | null;
  render?(world: TWorld, frame: RenderFrameContext, renderer: TRenderer, events: readonly TEvent[]): void;
  disposeRenderer?(renderer: TRenderer): void;
  mountHud?(ctx: HudMountContext): BespokeHudHandle<TWorld>;
  mountScreen?(ctx: ScreenMountContext): CustomScreenHandle<TWorld>;
  visualMetrics?(world: TWorld, renderer: TRenderer): Partial<VisualMetrics>;
  onAudio?(events: readonly TEvent[], audio: AudioDirectorInterface, world: TWorld): void;
  readonly lifecycle?: GameLifecycleHooks;
}
```

### Bespoke `mountHud` & Optional `mountScreen` (`src/ui/hud.ts`)

When `cartridge.mountHud` is defined, `startGame` suppresses generic fallback `.og-chip` debug pills, sets `VisualMetrics.bespokeHudMounted = true`, and invokes `bespokeHud.update(world, inspection, mode)` every frame. Build world-themed DOM/SVG chrome inside `ctx.hudRoot` (remembering `pointer-events: auto` only on interactive Pause/Settings buttons, `>= 14–16 px` font sizes, and `ctx.t(...)` for localized labels). Implement optional `cartridge.mountScreen(ctx)` when replacing the engine's Title, Pause, Game Over, or Victory overlays with bespoke screens.

---

## 5. Universal Input, Deterministic Context & `WorldInspection`

### `ActionBinding`, `InputSnapshot<TAction>` & `MutableBotInput<TAction>`

```ts
export interface ActionBinding {
  readonly keys?: readonly string[];
  readonly mouseButtons?: readonly number[];
  readonly gamepadButtons?: readonly number[];
  readonly gamepadAxis?: { readonly index: number; readonly dir: -1 | 1; readonly threshold?: number };
  readonly touchButton?: { readonly label: string; readonly slot?: number };
  readonly moveAxis?: 'left' | 'right' | 'up' | 'down';
}

export interface InputSnapshot<TAction extends string = string> {
  held(action: TAction): boolean;
  pressed(action: TAction, bufferTicks?: number): boolean;
  released(action: TAction): boolean;
  axis(negative: TAction, positive: TAction): number;
  readonly moveX: number;         // Normalized -1..1
  readonly moveY: number;         // Normalized -1..1
  readonly pointerX: number;
  readonly pointerY: number;
  readonly pointerNormX: number;  // Normalized 0..1
  readonly pointerNormY: number;  // Normalized 0..1
  readonly pointerDeltaX: number; // Frame pointer delta (supports mouse-look & drag)
  readonly pointerDeltaY: number;
  readonly dragStartX: number;    // Normalized drag origin X
  readonly dragStartY: number;    // Normalized drag origin Y
  readonly pointerDown: boolean;
  readonly pointerPressed: boolean;
  readonly pointerReleased: boolean;
  readonly secondaryDown: boolean;
  readonly secondaryPressed: boolean;
  readonly secondaryReleased: boolean;
  readonly wheelDelta: number;
  readonly pointerLocked: boolean;
  readonly activeDevice: ActiveDevice;
}

export interface MutableBotInput<TAction extends string = string> {
  hold(action: TAction): void;
  tap(action: TAction): void;
  setMove(x: number, y: number): void;
  setPointer(normX: number, normY: number, down?: boolean): void;
  setSecondaryPointer?(down: boolean): void;
  setWheel?(delta: number): void;
}
```

### `RngInterface`, `SimInitContext`, `SimTickContext` & `WorldInspection`

- **`RngInterface`**: `seed`, `next()`, `range(min, max)`, `int(minIncl, maxIncl)`, `chance(p)`, `pick(items)`, `weighted(items)`, `shuffle(items)`, `angle()`, `sign()`, `noise2D(x, y)`.
- **`SimInitContext`**: `{ seed, rng, godMode, scene, params }` — support `ctx.scene === 'gallery'` for pedestal asset showcase as well as campaign level IDs!
- **`SimTickContext<TEvent>`**: `{ tick, dt, time, seed, rng, godMode, emit(event) }`.
- **`WorldInspection`**: `{ score, wave?, level?, objective?, outcome?, bounds, hud?, entities, extra? }`. Populate `w` / `h` (or `radius`) accurately on the `'player'` entity so `window.__GAME__.visualMetrics()` computes `heroScreenSizePx` accurately alongside stage metrics. For 3D `XZ` ground-plane arenas, set `bounds.plane = 'xz'` and populate `entity.z`.

---

## 6. Studio 2D & 3D Rendering APIs (`@engine/2d` & `@engine/3d`)

### [OpenVFX](OPENVFX.md) on all stages

Between `stage.beginFrame(frame)` and `stage.endFrame(frame)`, call `stage.vfx.cue('score.gain', { x, y, text: '+10' })` for an event or `stage.vfx.play('pickup.coin', { x, y })` for a specific effect. Supply `z` in 3D. The stage handles the simulation clock, audio, camera feedback, reduced motion and disposal. Pass `sound: false` in VFX options for sounds the cartridge already plays. Enduring effects return handles with `moveTo`, `stop` and `kill`. Use `stage.vfx.draw()` to place a 2D effect layer beneath foreground UI.

WebGL2 supports `stage.drawCustom(callback, { scene: true })` for renderers that need to sample the scene before bloom. The callback receives the active GL context, camera matrix, framebuffer size, DPR and an optional scene copy. See [the renderer contract](../engine/render2d/renderer2d.ts) for state restoration.

### `Stage2D` (`@engine/2d`) — Sprites, Atlases, `bakeTerrain` & Lit `gouache` / `gloss` Materials

`createStage2D(canvas, overlayCanvas, meta)` provides a dependency-free WebGL2 studio 2D renderer:
- **Sprites & Texture Atlases**: Load pre-rendered multi-angle/multi-frame lit sprite sheets generated by `node tools/blender.mjs` or `node tools/art.mjs` via `loadImageAsset`, bind textures/atlases onto `Stage2D`, and draw textured sprites with normal/rim lighting, rotation, tint, and automatic `frame.juice.getEntityModifier(entityId)` squash/flash modifiers.
- **Palettes & Accessibility Modulation (`getPalette2DForArtStyle` & `applyColorPaletteMood2D`)**: Derive a full `Palette2D` from any of the **100 `ArtStyleId`s** + **32 `LightingMoodId`s**, then pass it through `applyColorPaletteMood2D(palette, colorPaletteMood)` (`style-native` = zero-op; `colorblind-okabe-ito`, `colorblind-deuteranopia-safe` & `high-contrast-accessible` remap actor/hazard/safe contrast cleanly).
- **Procedural Textured Playfields (`stage.bakeTerrain` / `bakeTerrainTexture2D`)**: Bake multi-octave noise, normal-lit tiles, and ambient occlusion into cached GPU textures across **30 terrain kinds** (`'meadow-grass'`, `'cobblestone'`, `'dark-metal-deck'`, `'desert-sand'`, `'deep-space-nebula'`, `'wood-planks'`, `'water-ripples'`, `'snow-ice'`, `'paper-grain'`, `'halftone-paper'`, `'blueprint-grid'`, `'mosaic-tile'`, `'woven-fabric'`, `'brass-rivets'`, `'dither-matrix'`, `'voxel-grid'`, `'concrete-slabs'`, `'porcelain-tile'`, `'fresco-plaster'`, `'circuit-trace'`, `'sand-zen-rake'`, `'marble-vein'`, `'copper-plate'`, `'jade-carving'`, `'greek-terracotta'`, `'runestone-slate'`, `'bamboo-tatami'`, `'lava-basalt'`, `'coral-reef'`, `'stained-cathedral'`).
- **Canvas2D Tactile Surfaces & UI Kit (`bakeProceduralSurface`, `canvas2d-kit`, `minimap2d` & `camera-rig-ext2d`)**: Synthesize **25 procedural surfaces** (`'parchment'`, `'wood'`, `'stone'`, `'linen'`, `'water'`, `'pixel-dither'`, `'halftone'`, `'blueprint'`, `'chalk'`, `'mosaic'`, `'woven-felt'`, `'concrete'`, `'frosted-glass'`, `'porcelain'`, `'fresco'`, `'circuit'`, `'zen-sand'`, `'marble'`, `'copper'`, `'jade'`, `'terracotta-pottery'`, `'runestone'`, `'tatami'`, `'lava-crust'`, `'coral'`), plus `drawNineSlice`, `rasterizeSvgSprite`, `canvas2d-kit` primitives, `drawMinimap2D` / `drawRadarSweep2D`, and `@engine/render2d/camera-rig-ext2d.ts` (`worldToIso2D`, `isoToWorld2D`, `axialToPixelHex2D`, `pixelToAxialHex2D`, `computeParallaxOffset2D`, `computeMultiTargetBounds2D`).
- **5-Layer Depth, Camera Rig, Tilemap Renderer & Lit `gouache` / `gloss` Materials**: Call `stage.markLayer()` for each depth plane (sky/parallax, terrain, contact shadows, actors, VFX), use `CameraRig2D` + `computeSpriteFrameUV` + `drawTilemap2D`, and construct articulated rigs from **`>= 6–12` subparts** shaded with `gouache` or `gloss` plus soft dark ground contact shadows—never flat unlit SDF circles or boxes!
- Use tight selective bloom (`bloomThreshold >= 0.88`, `bloomStrength <= 0.26`) with `stage.vfx` and `OverlayText2D`. Existing `ParticleSystem2D` and `createCanvas2DFx` calls use OpenVFX internally.

### `Stage3D` (`@engine/3d`) — `loadNormalizedGlb`, `bakeProceduralPbrMaterial`, IBL & Tight HDR

`createStage3D(canvas, overlayCanvas, meta)` wraps Three.js with studio lighting, procedural PMREM environment IBL, asset streaming, and dynamic quality control:
- **`loadNormalizedGlb(assetIdOrUrl, opts?)`, `createInstancedGlbBatch`, `createAnimationController3D`**: Stream `.glb` / `.glb.gz` 3D models seamlessly across HTTP servers and single-file `file://` builds, render swarms with single-draw-call instanced batches, and drive `THREE.AnimationMixer` clip crossfades.
- **`bakeProceduralPbrMaterial(kind, opts?)`**: Generates deterministic GPU/Canvas `MeshStandardMaterial` texture sets (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`, optional `emissiveMap`) across **28 PBR materials**: `'panel-armor'`, `'weathered-basalt'`, `'verdant-terrain'`, `'brushed-alloy'`, `'energy-shield'`, `'wood-planks'`, `'stone-masonry'`, `'snow-ice'`, `'volcanic-rock'`, `'terracotta-clay'`, `'ceramic-mosaic'`, `'riveted-brass'`, `'woven-textile'`, `'drafting-grid'`, `'voxel-grid'`, `'concrete-slabs'`, `'porcelain-tile'`, `'fresco-plaster'`, `'circuit-trace'`, `'sand-zen-rake'`, `'marble-vein'`, `'copper-plate'`, `'jade-carving'`, `'greek-terracotta'`, `'runestone-slate'`, `'bamboo-tatami'`, `'lava-basalt'`, and `'coral-reef'`.
- **Extended 3D Kit (`@engine/render3d/kit3d-ext.ts`)**: `buildProceduralTree3D` (`'pine' | 'broadleaf' | 'stylized'`), `buildProceduralArch3D`, `buildProceduralCrystal3D`, `buildSplineRibbonGeometry3D(spline, options?)`, and damped `stepOrbitCamera3D(camera, state, dt, input?)`.
- **Hero Tracking & Shadow Focus (`stage.setHeroObject(obj)`, `stage.focusShadows(target, radius)`)**: Register the hero mesh for `VisualMetrics.heroScreenSizePx` telemetry and keep directional shadow frustums crisp around the player.
- **Tight HDR Post-Pipeline (`PostPipeline3D` / `BloomSettings3D`)**: Keep `threshold >= 0.88` and `strength <= 0.26` so metallic speculars and engine plumes sparkle without washing out scene contrast.
- Use `TacticalOverlay3D` for projected brackets and telegraphs, `stage.vfx` for effects and trails, `disposeObject3D` for cleanup and `QualityGovernor` for adaptive rendering. The older `BurstParticles3D` API keeps its instanced mesh interface.

---

## 7. Procedural & Custom WebAudio (`AudioDirectorInterface`) & `WindowGameHook`

- **`AudioDirectorInterface` & `AudioDirector.setFoleyProfile`**: `sfx(preset, { pitch, volume, pan, rateLimitMs })` across all 22 `SfxPresetId` presets, `playTone(freqHz, opts?)` and `playChord(freqsHz, opts?)` (`ToneOptions`: `wave`, `duration`, `attack`, `release`, `volume`, `pan`, `detune`, `bus`), `loadSfxBuffer(id, data)`, `playBuffer(id, opts)`, `startLoop(id, presetOrBufferId, opts)`, `stopLoop(id, fadeSec)`, `setFoleyProfile(profile: FoleyProfile | null | undefined)` (shapes `sfx()` buffer pitch/lowpass/gain via `{ pitchScale?, lowpassHz?, gainScale? }`; pass `null` to reset), `setMusic({ mood, bpm, bpmScale, intensity, active, scaleHz, timbre })` across all **29 `MusicTimbreId`s**, `stopMusic()`, `suspend()`, `resume()`, `setVolumes(...)`, `getVolumes()`, `unlock()`.
- **`window.__GAME__` (`WindowGameHook`)**:
  ```ts
  export interface WindowGameHook {
    ready: boolean;
    step(seconds: number): Record<string, unknown>;
    info(): Record<string, unknown>;
    renderToText(): TextRenderSnapshot;
    visualMetrics(): VisualMetrics;
    dispatchAction(action: string, durationMs?: number): void;
    restart(seed?: number): void;
    setBot(enabled: boolean): void;
    setGod(enabled: boolean): void;
    setPaused(paused: boolean): void;
    setScene(scene: string): void;
    world(): unknown;
  }
  ```

---

## 8. CLI Studio Tooling Reference (`node tools/*.mjs`)

Every CLI tool accepts `--json` for structured machine-readable diagnostics:

| Command | Speed | Purpose |
| :--- | :--- | :--- |
| `node tools/vfx.mjs list` / `verify` | Offline | Inspect the installed effects and verify every locked OpenVFX file |
| `node tools/vfx.mjs search <words>` / `info <id>` | Registry | Find effects, variants, parameters and event bindings |
| `node tools/assets.mjs search <words> [--json]` | Hosted or offline | [OpenAssets search and verified downloads](../assets/README.md) |
| `node tools/antgames.mjs [<slug>] [--json]` | Public API | Check availability and [prepare an Ant Games listing locally](PUBLISH.md#ant-games) |
| `node tools/new-game.mjs <slug> [--title "..."] [--from-prompt "..."] [--<36-axis-flags>] [--mode <2d\|canvas2d\|3d\|custom>] [--orientation <landscape\|portrait\|any>] [--preset <id>] [--music <mood>] [--quality prototype\|polished\|flagship] [--target demo\|production] [--i18n en,zh] [--preview] [--list-matrix] [--json]` | `< 100 ms` | Scaffolds `games/<slug>/` (`game.json`, `DESIGN.md`, `src/`) from the 36-Axis Matrix (all 36 CLI flags in `docs/MATRIX.md`), dry-runs blueprints via `--preview`, or lists all valid IDs via `--list-matrix` |
| `node tools/blender.mjs <probe\|run\|sheet> ... [--json]` | `1–6 s` | Runs headless Blender Python scripts importing `tools/blender/og_blender_kit.py` to build beveled `.glb.gz` 3D assets, pre-rendered multi-angle lit 2D sprite sheets, and `2048×512` 4-view proof renders |
| `node tools/art.mjs <status\|bake-backdrop\|image> ... [--json]` | `< 1 s` | Bakes `1600×900` offline WebGL2 FBM backdrops across **30 presets** (`twilight-sky`, `deep-nebula`, `parchment-map`, `forest-canopy`, `gothic-cathedral`, `synthwave-horizon`, `abyssal-ocean`, `watercolor-meadow`, `art-deco-sunburst`, `sumi-ink-mountains`, `blueprint-grid`, `halftone-comic`, `chalkboard-slate`, `desert-mosaic`, `vector-grid`, `aurora-glass`, `sunlit-ocean`, `neon-rain-alley`, `foggy-gaslamp`, `crystalline-cavern`, `zen-garden-mist`, `neoclassical-sky`, `submerged-sonar`, `jade-temple-mist`, `aegean-vase-sunset`, `nordic-fjord-runes`, `volcanic-caldera`, `bamboo-mist-dojo`, `coral-reef-sunbeams`, `retro-arcade-carpet`, or auto-matched via `--art` / `--setting`) and supports optional BYOK image synthesis with anti-copycat prompt hygiene |
| `node tools/gallery.mjs <slug> [--build] [--json]` | `1–3 s` | Auto-builds if missing/stale, boots `?scene=gallery` at `1600×900`, and captures `games/<slug>/.shots/gallery.png` + `gallery.meta.json` |
| `node tools/audit.mjs <slug\|--all> [--quality ...] [--skip-tsc] [--json]` | `< 150 ms` | Enforces `<= 900`-line domain module cap, TS-scanner `src/sim/` & `src/content/` determinism purity, bespoke `mountHud` rules, and `tsc --noEmit` |
| `node tools/sim.mjs <slug> [--steps 1800] [--bot] [--agency] [--skill 0.85] [--seed 42] [--scene <id>] [--sweep 100] [--json]` | `< 200 ms` | Deterministic headless Node simulation, `--agency` AFK vs. low/high-skill balance probe, `1x60` vs `2x30` determinism proof, and 24×12 `asciiMinimap` |
| `node tools/snap.mjs <slug> [--at 0,5,15] [--scene <id>] [--viewport 1280x720] [--thumb] [--build] [--json]` | `2–4 s` | Fast multi-moment Chromium visual inspector capturing stepped PNGs, optional `640×360` `thumb.jpg` (`--thumb`), `VisualMetrics`, and `renderToText()` |
| `node tools/dev.mjs <slug> [--port 4173] [--host 127.0.0.1]` | Daemon | Zero-config live-reload esbuild dev server watching `src/**`, `game.json`, and `assets/**` with SSE auto-reload |
| `node tools/build.mjs <slug\|--all> [--dev] [--split] [--out dist/index.html] [--json]` | `< 500 ms` | Bundles single-file (or split) HTML5 artifact via `esbuild` + gzipped `<script type="application/octet-stream">` asset streams |
| `node tools/review.mjs <slug> [--json]` | `3–8 s` | Runs all **20 stages** of `check.mjs` AND captures `.shots/review/{gallery,title-1280x720,busy-play-1280x720,film-3min,lang-*}.png` + `review-packet.json` for the blind `opengames-critic` subagent |
| `node tools/check.mjs <slug\|--all> [--quick] [--quality ...] [--target ...] [--gpu auto\|gpu\|swiftshader] [--json]` | `3–7 s` | 20-stage headless Chromium acceptance gate (`gallery-proof`, `hero-scale`, `anti-placeholder-and-bloom`, `progression-arc`, FPS, WebAudio, gamepad, 4 viewports, fuzz, i18n) |
| `node tools/asset-norm.mjs <file.glb\|slug> [--gzip] [--out <dir>] [--json]` | `< 1 s` | Inspects GLB v2 headers, node-transformed bounds/pivots, and writes deterministic `.glb.gz` streams + `build.data` descriptors |
| `node tools/branch.mjs <start\|list\|merge\|discard\|clean> ... [--json]` | `< 500 ms` | Manages isolated `.opengames/` git worktrees for parallel subagent multi-wave & multi-world development |
| `node tools/e2e-smoke.mjs [--gpu auto\|gpu\|swiftshader] [--json]` | `6–15 s` | Opt-in browser E2E smoke test (`npm run test:e2e`): scaffolds, builds, and boots all 4 starters (2D, Canvas2D, 3D, Blank) with 36-axis flags in isolated `os.tmpdir()` via headless Chromium |
| `node tools/tour.mjs <slug> [--lang en,zh] [--json]` | `4–10 s` | Multi-scene & multi-language visual + WebAudio RMS tour (`game.json` `dev.tour`) |
| `node tools/pack.mjs <slug> --target <all\|single\|pages\|itch\|portal\|pwa> [--out <dir>] [--allow-prototype] [--json]` | `< 2 s` | Exports standalone single-file HTML, static site, itch.io zip, portal bundle, or offline PWA + zip |
| `node tools/catalog.mjs [--json]` | `< 100 ms` | Scans `games/*/game.json` and regenerates root `catalog.js` |
| `node tools/test-all.mjs` | `2–20 s` | Runs all `engine/**/*.test.ts`, `tools/**/*.test.mjs`, and `games/*/tests/**/*.test.*` suites |
| `node tools/serve.mjs` | Daemon | Local HTTP dev server for root arcade gallery (`index.html`) and all `games/<slug>/` cartridges |
| `node tools/sync-rules.mjs [--verify] [--json]` | `< 100 ms` | Validates single-source `AGENTS.md` line budget and `.agents/skills/*/SKILL.md` frontmatter |
