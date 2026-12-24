# OpenGames Quick API Reference (Zero-Exploration 1-Screen Cheat Sheet)

Read this file + [`docs/OPENVFX.md`](./OPENVFX.md) instead of scanning `docs/API.md` or `engine/**/*.ts`.

## 1. Cartridge & Pure Simulation (`@engine`)
```ts
import {
  defineGame, clamp, dist2D, normalizeSafe2D, resolveTelegraphSec, getArtStyleRecipe,
  type GameMeta, type TitleLayout, type SimInitContext, type InputSnapshot, type SimTickContext,
  type WorldInspection, type InspectedEntity, type EntityTag, type MutableBotInput,
  type RenderFrameContext, type HudMountContext, type BespokeHudHandle, type GameMode,
  type AudioDirectorInterface, type SfxPresetId,
} from '@engine';

// GameCartridge (defineGame({ ... })) exact shapes:
//   meta.titleLayout?: 'center-card' | 'top-crest' | 'bottom-bar' (use top-crest/bottom-bar to keep center hero unobstructed!)
//   actions: Record<TAction, { keys?: string[]; mouseButtons?: number[]; gamepadButtons?: number[];
//            touchButton?: { label: string; slot?: number }; moveAxis?: 'left'|'right'|'up'|'down'; }> (NO top-level `label`!)
//   gallery: { id: string; label: string; category?: 'hero'|'enemy'|'boss'|'prop'|'terrain'|'vfx'; scene?: string }[]
//   setupRenderer: (canvas, overlay, meta: GameMeta) => TRenderer | null
//   render: (world: TWorld, frame: RenderFrameContext, renderer: TRenderer, events: readonly TEvent[]) => void
//   onAudio: (events: readonly TEvent[], audio: AudioDirectorInterface, world: TWorld) => void (3 args ONLY!)

// createWorld(ctx: SimInitContext): { seed, rng, godMode, scene, params }
// stepWorld(world, input: InputSnapshot<TAction>, ctx: SimTickContext<TEvent>): { tick, dt, time, seed, rng, godMode, emit(ev) }
// RngInterface: next(), range(min, max), int(minIncl, maxIncl), chance(p), pick(arr), weighted(arr), shuffle(arr), angle(), sign()
// InputSnapshot: held(a), pressed(a, buf?), released(a), axis(neg, pos), moveX/Y, pointerX/Y, pointerNormX/Y,
//   pointerDown/Pressed/Released, secondaryDown/Pressed/Released, wheelDelta, activeDevice
// botInput(world, out: MutableBotInput<TAction>, ctx: { rng, tick, time, skill }):
//   out.hold(a); out.tap(a); out.setMove(x, y); out.setPointer(nx, ny, down?); out.setSecondaryPointer?.(down);
// WorldInspection (inspect(world)): { score, wave?, level?, objective?, outcome?, bounds: { minX, maxX, minY, maxY, plane? },
//   hud?: Record<string, string|number>, entities: { id, tag: EntityTag, x, y, z?, radius?, w?, h?, hp?, maxHp? }[] }
// Valid EntityTag ONLY: 'player' | 'enemy' | 'pickup' | 'goal' | 'hazard' | 'solid' | 'projectile' | 'prop'
```

## 2. WebGL2 `Stage2D` & `StageVfx` (`@engine/2d`, `@engine/vfx`)
```ts
import { createStage2D, lerpColorHex, type Stage2D, type Texture2DHandle, type Palette2D } from '@engine/2d';

const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false }); // StageVfx defaults feel: false (game owns frame.juice; opt in with feel: true)
stage.setPaletteOverrides({ bloomThreshold: 0.90, bloomIntensity: 0.22 }); // tight HDR bloom!
stage.vfx.prewarm(); stage.warmup?.(); // precompile shaders/VFX at boot to avoid mid-combat hitches
// Camera: stage.camera.{ x, y, width, height, zoom } | Layers: call stage.markLayer() before EACH depth layer!
// Textures: stage.bakeTerrain('runestone-slate', 512, 512, 42) (tint dark e.g. tint: 0x3b4a68 on neon/dark arenas!) | stage.bakeAtlas('items', 128, 32, (ctx, w, h) => {})
// Draw (0xRRGGBB): drawRect/drawCircle/drawRing/drawSprite(..., { mat?: 'flat'|'lit'|'gouache'|'gloss'|'shadow', alpha?, glow?, entityId? })
// Text: stage.text.drawWorldText(x, y, txt, { size, color, outlineColor?, outlineWidth?, align?, alpha? }) / drawScreenText(sx, sy, ...)
// Metrics: stage.getVisualMetrics()  (pass entityId: 'player' on hero draws so heroScreenSizePx is measured!)

// Engine-managed VFX helpers (available on Stage2D, StageCanvas2D, and Stage3D):
stage.vfx.track('hero-shield', 'shield.bubble', px, py, shieldActive, { z?, scale: 0.9, colors: '#00f5ff' });
stage.vfx.popup('-45', ex, ey - 12, { targetKey: e.id, throttleSec: 0.11, minY: hudSafeY, scatter: 18, colors: '#ffd166' });
```

## 3. Canvas2D `StageCanvas2D` (`@engine/2d`)
```ts
import { createStageCanvas2D, bakeProceduralSurface, drawNineSlice, type StageCanvas2D } from '@engine/2d';

const stage = createStageCanvas2D(canvas, overlay, meta, { pixelArt: false, clearColor: '#121826', vfx: { unit: 32, sound: false } });
const paper = bakeProceduralSurface('parchment', { width: 256, height: 256, seed: 7, baseHex: '#f1e8d4', accentHex: '#ccb896' });
stage.fitBounds(worldBounds, 24);                                    // centers camera & fits worldBounds + padding
const ctx = stage.beginFrame(frame);                                 // DPR-scaled screen space
stage.beginWorldSpace();                                             // enter camera + juice shake transform
stage.markLayer(); stage.recordCraftedDraw(6, true); stage.recordFocalSubject(64, 64);
drawNineSlice(ctx, frameCanvas, x, y, w, h, 16);                     // crisp non-distorting panel/card frames
const screenPt = stage.worldToScreen(wx, wy);                        // inverse: stage.screenToWorld(sx, sy)
stage.endFrame(frame);                                               // draws stage.vfx + restores world space
```

## 4. HDR `Stage3D` (`@engine/3d` + [Sculta `tools/sculta.mjs`](./SCULTA.md))
```ts
import { THREE, createStage3D, loadNormalizedGlb, loadTexture3D, bakeProceduralPbrMaterial, applyPreset3D, type Stage3D } from '@engine/3d';

const stage = createStage3D(canvas, overlay, meta, { unit: 1, sound: false }); // paths/matterSheets default false for offline single-file!
applyPreset3D(stage.scene, 'orbital-hdr', { sky: true, horizon: true, ground: true, lightingMood: meta.lightingMood });
stage.post.setBloom({ threshold: 0.88, strength: 0.24, exposure: 1.05 }); // tight HDR bloom (whiteBlowoutPct <= 4%)
// Sculta .glb.gz + painted PBR textures (register in game.json build.data; run `node tools/sculta.mjs batch <slug>`):
const skyTex = await loadTexture3D('textures/skybox.jpg', { srgb: true }); // optional equirectangular skybox + PMREM envMap
const deckTex = await loadTexture3D('textures/deck.jpg', { srgb: true, repeat: [6, 6] }); // or bakeProceduralPbrMaterial(...)
const shipAsset = await loadNormalizedGlb('models/hero.glb.gz', { targetSize: 2.8, pivot: 'center', castShadow: true });
const hero = shipAsset.instantiate(); stage.scene.add(hero); stage.setHeroObject(hero);
stage.warmup?.(); stage.vfx.prewarm(); // precompile PBR + VFX pipelines after asset load (zero first-spawn hitch)
stage.beginFrame(frame);
stage.setCameraLookAt({ x: hero.position.x * 0.55, y: 21, z: hero.position.z * 0.55 + 24 }, { x: hero.position.x * 0.45, y: 0, z: hero.position.z * 0.45 }); // keeps hero 95-150px + active enemies/bosses/telegraphs visibly on-screen!
stage.focusShadows({ x: hero.position.x, y: 0, z: hero.position.z }, 28);
// Tactical 2D overlay on 3D canvas: stage.overlay.project(pos, stage.camera), drawBracket(pos, opts), drawHealthBar(pos, hp, maxHp)
// Metrics: stage.getVisualMetrics() | All StageVfx helpers (play/cue/track/popup/showcase) accept 3D `{ x, y, z }`!
stage.endFrame(frame);                                               // renders scene + bloom + stage.vfx + tactical overlay
```

## 5. Bespoke HUD (`mountHud`) & WebAudio (`onAudio`)
```ts
// mountHud(ctx: HudMountContext): BespokeHudHandle<TWorld>
// ctx: { hudRoot, lang, t(key, vars?), openPause(), openSettings(), restart() } -> { update(world, insp, mode), dispose?() }
// Hide HUD on title: root.style.display = mode === 'playing' || mode === 'paused' ? '' : 'none';
// All HUD labels >= 14px, `white-space: nowrap`, wire Settings/Pause buttons to ctx.openSettings()/ctx.openPause().
// Register EVERY `ctx.t('key')` label in `meta.i18n` (all configured locales) so zero raw camelCase keys leak!

// onAudio(events, audio: AudioDirectorInterface, world): (3 args ONLY!)
// audio.sfx(preset, { pitch?, volume?, pan?, rateLimitMs? })
//   Presets: 'hit'|'explosion'|'laser'|'dash'|'shoot'|'coin'|'chime'|'powerup'|'alarm'|'swordClash'|'victory'|'gameover'
// Optional melodic methods — ALWAYS optional-chain (`duration`, NOT `durationSec`!):
//   audio.playTone?.(freqHz, { duration?, wave?, volume?, pan?, attack?, release? });
//   audio.playChord?.(freqsHz, { duration?, wave?, volume?, pan? });
// Adaptive music: audio.setMusic({ mood: 'synthwave-pulse', intensity: 0.35 + danger * 0.65, active: true });
```

## 6. Universal 4 Visual Slots, Runtime Feel Gate & Closed-Loop QA
- **4 Abstract Visual Slots (any genre/theme/backend)**:
  1. **Backdrop / Environment**: Equirectangular skybox, parallax vista, or atmospheric canvas wash.
  2. **Playfield Surface**: Baked procedural terrain, painted PBR deck/arena, or textured board/parchment/felt.
  3. **Actor / Prop Material or Sculta `.glb.gz`**: Normalized Sculta multi-part 3D models + painted PBR, or articulated/lit 2D rigs & sprite sheets.
  4. **Title Emblem**: Art-directed title crest / key-art via `meta.titleLayout: 'top-crest' | 'bottom-bar'` or `mountScreen`.
- **Smooth Feel & Locale Purity (Stage 11 & Stage 16)**: `StageVfx` defaults `feel: false` so hitstop & camera trauma never double-stack on `frame.juice`; call `stage.vfx.prewarm()` / `stage.warmup?.()` at boot. `check.mjs` fails if `simFrozenPct > 12%`, `meanTrauma > 0.55`, or raw dot-separated i18n keys (`hud.score`, `popup.dmg`) leak into visible DOM text.
- **Closed-Loop Release Bar**: Run `node tools/review.mjs <slug> --json` → spawn fresh blind `opengames-critic` → repair every P0 / rubric rejection → re-run `review.mjs` + critic until **`12/12 APPROVE`**.
