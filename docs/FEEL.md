# OpenGames Studio Feel Guide — Framing, 5-Layer Depth, Tight HDR, Bespoke HUD, Telegraphs & Audio

Studio-grade browser games command instant visual authority at `1280×720` and hook players in the first 3 seconds through **heroic camera framing**, **5-layer lit depth**, **bespoke world-themed UI**, **fair `>= 0.5s` threat telegraphs**, **snappy controls**, and **musical WebAudio feedback**.

---

## 1. `1280×720` Framing, 5-Layer Depth & Tight HDR Bloom

### Hero & Focal Subject Scale (`>= 48 px`, `>= 64–96 px` Action/Platformers, `>= 36 px` Non-Avatar)

The single most common amateur defect in AI-generated games is zooming the camera so far out that the player becomes a `16px` ant floating in an empty void. Both `check.mjs` (`hero-scale`) and `opengames-critic` enforce strict minimum silhouette sizes at `1280×720`:
- **Top-Down Arena, Tactical Action, Flight & Bullet-Heaven**: `VisualMetrics.heroScreenSizePx >= 48` (target `52–76 px`).
- **Side-View Platformers, Brawlers & Character Action**: `VisualMetrics.heroScreenSizePx >= 64` (target `68–96 px`).
- **Non-Avatar `genreProfile`s (`pointer-puzzle`, `tactical-strategy`, `physics-builder`, `narrative-rpg`, `custom`)**: Report `VisualMetrics.focalSubjectSizePx >= 36` for primary interactive tiles, cards, chess/board pieces, or isometric units so board density stays comfortable and legible.
- **How to Fix Small Scale**: Move the 3D camera closer (`fov: 42..50` with tight follow offset) or tighten 2D visible camera bounds (`stage.fitBounds(...)` with camera follow over a larger scrolled world) rather than shrinking actors to fit the whole level on one screen.

### Visual Depth Layers (`>= 5` Avatar/3D Worlds; `>= 3` Non-Avatar Board/Card/Puzzle)

Never draw gameplay over a solid clear color or a raw debug grid (`debugGridActive` MUST be `false` in `polished` and `flagship` builds). Structure action, platformer, and 3D scenes into **5 distinct planes** (`depthLayers >= 5`), or board/card/puzzle/narrative scenes (`pointer-puzzle`, `tactical-strategy`, `physics-builder`, `narrative-rpg`, `custom`) into at least **3 layered material planes** (`depthLayers >= 3`, e.g., textured surface/tabletop, crisp interactive cards/tiles with contact shadows, foreground highlights/FX):
1. **Layer 1 — Atmospheric Sky / Distant Vista**: Painted sky gradient, deep nebula starfield (`tools/art.mjs`), sunlit clouds, or cavernous vaulted backdrop with depth fog.
2. **Layer 2 — Mid-Ground Parallax Scenery**: Architectural silhouettes, canyon ridges, industrial gantries, or floating dockyard structures scrolling at `0.25–0.6x` camera motion.
3. **Layer 3 — Textured Playfield & Ground Contact Shadows**: Surface-textured floor or terrain (`bakeTerrain` in `Stage2D`, `bakeProceduralSurface` in `StageCanvas2D`, `bakeProceduralPbrMaterial` + `tools/art.mjs` maps in `Stage3D`) with subtle wear/decals AND soft dark elliptical contact shadows beneath every grounded or low-flying entity.
4. **Layer 4 — Sculpted / Articulated Lit Actors**: Beveled `.glb.gz` meshes (`loadNormalizedGlb`), pre-rendered lit 2D sprite sheets (`tools/blender.mjs`), or `>= 6–12`-part per-pixel-lit `gouache` / `gloss` articulated rigs with directional key + rim lighting.
5. **Layer 5 — Crisp Foreground VFX & Selective HDR Accents**: Slash trails, muzzle sparks, directional hit bursts, and ground telegraph sigils.

### Intentional Lighting, `lightingMood` & Tight HDR Bloom (`bloomStrength: 0` or `threshold >= 0.88`, `strength <= 0.26`)

Loose bloom (`threshold < 0.7`, `strength > 0.5`) washes actors and text into a muddy radioactive white haze. Pair `meta.artStyle` (100 styles) with Axis 15 `meta.lightingMood` (32 moods via `--lighting` & `getLightingMoodRecipe`, e.g. `golden-hour`, `noir-chiaroscuro`, `overcast-mist`, `neon-night`, `candlelit-warm`, `abyssal-biolum`, `aurora-polar` — full catalog in `docs/MATRIX.md`) and choose one of two clean lighting modes:
- **Crisp Zero-Bloom (`bloomStrength: 0`)**: Used by all **54 zero-bloom art styles** (pixel/retro like `pixel-16bit`, `monochrome-1bit`, `retro-gb-4shade`; painterly/print like `hand-painted-parchment`, `watercolor-storybook`, `gouache-storybook`, `ink-cel-manga`, `comic-halftone`, `risograph-duotone`, `sumi-e-wash`, `ukiyo-woodblock`; tabletop/tactile like `tabletop-wood`, `blueprint-schematic`, `porcelain-delft`, `minimal-zen-sand` — see `docs/MATRIX.md`) where sharp outlines, paper grain, halftone dots, or pixel boundaries must never glow. Light-paper zero-bloom styles automatically allow up to `45%` bright paper pixels in `craft-stages.mjs`.
- **Tight Selective HDR (`bloomThreshold >= 0.88`, `bloomStrength <= 0.26`)**: Used by luminous/emissive styles (`neon-cyber`, `orbital-hdr`, `synthwave-vapor`, `dark-gothic`, `art-deco-gilded`, `bioluminescent-abyss`, `neon-noir-rain`, `cassette-futurism`, `obsidian-gold-lacquer`, `ceramic-kintsugi`, etc. — see `docs/MATRIX.md`) so **`<= 6%`** of viewport pixels clip near white. Keep base material albedos in the `0.08–0.78` luminance range and push only compact high-energy details (thruster cores, plasma tips, parry sparks) above `0.88`.

---

## 2. Bespoke World-Themed `mountHud` (`src/ui/hud.ts`)

Generic cookie-cutter debug pills break immersion immediately and fail both `check.mjs` and `opengames-critic`. Every `polished` and `flagship` game MUST implement `cartridge.mountHud(ctx: HudMountContext)`:

```ts
import type { BespokeHudHandle, GameMode, HudMountContext, WorldInspection } from '@engine';
import type { World } from '../sim/types.ts';

export function mountHud(ctx: HudMountContext): BespokeHudHandle<World> {
  const bar = document.createElement('div');
  bar.className = 'aegis-mfd-hud';
  bar.innerHTML = `
    <div class="aegis-crest">
      <div class="aegis-hull-label"></div>
      <div class="aegis-hull-pip-track"></div>
    </div>
    <div class="aegis-wave-banner"></div>
    <div class="aegis-controls">
      <button type="button" data-act="pause" aria-label="Pause">II</button>
      <button type="button" data-act="settings" aria-label="Settings">⚙</button>
    </div>
  `;
  // Attach scoped <style> matching the world's material fiction (cockpit MFD, brass/wood, parchment, etc.)
  // Remember pointer-events: auto ONLY on interactive buttons!
  ctx.hudRoot.appendChild(bar);
  bar.querySelector('[data-act="pause"]')?.addEventListener('click', () => ctx.openPause());
  bar.querySelector('[data-act="settings"]')?.addEventListener('click', () => ctx.openSettings());

  return {
    update(world: World, insp: WorldInspection, mode: GameMode): void {
      bar.style.display = mode === 'playing' ? 'flex' : 'none';
      // Update segmented meters, combo multipliers, and localized wave callouts via ctx.t(...)
      void world;
      void insp;
    },
    dispose(): void {
      bar.remove();
    },
  };
}
```

### Bespoke HUD Craft Rules

- **Diegetic Theme Alignment (`meta.artStyle`)**: Derive typography, radii, and surface tones from `getArtStyleRecipe(meta.artStyle)` (`docs/MATRIX.md`) — e.g., angled holographic MFD brackets for `orbital-hdr`, illuminated ink-and-vellum banners for `hand-painted-parchment`, walnut-and-brass bezels for `tabletop-wood`, crisp monochrome frames for `ink-cel-manga` / `noir-monochrome`, or chamfered cybernetic telemetry bars for `neon-cyber`.
- **Typography & Localization Headroom**: Minimum **`14–16 px`** logical font size at `1280×720`, CJK-safe font fallback stack, `30%` horizontal width headroom for localized strings (`ctx.t`), and an unobstructed center combat window.

---

## 3. Fair `>= 0.5s` Threat Telegraphs, Snappy Controls & 80/125 Hitboxes

### Mandatory `>= 0.5s` (`>= 30` Ticks at 60 Hz) Enemy Telegraphs

Players should never take unavoidable instant-hitscan or spawn-on-player damage:
- Give every enemy dash, melee cleave, sniper laser, mortar blast, and boss attack an explicit `windupTicks >= 30` (`0.5–0.9s`) state in `src/sim/` before transitioning into active damage frames.
- Render unmistakable visual + audio cues during `windupTicks`: a narrowing laser sightline, filling ground danger ring, rearing weapon animation with glowing core, and a pitched warning synth (`audio.sfx('alarm', { pitch: 1.2, volume: 0.45, rateLimitMs: 350 })`).

### Input Buffering, Coyote Grace & Snappy Movement Curves

```ts
const JUMP_BUFFER_TICKS = 6; // 100 ms at 60 Hz
const COYOTE_TICKS = 6;

if (player.grounded) {
  player.coyoteTicks = COYOTE_TICKS;
} else if (player.coyoteTicks > 0) {
  player.coyoteTicks -= 1;
}

if (input.pressed('jump', JUMP_BUFFER_TICKS) && player.coyoteTicks > 0) {
  player.vy = -JUMP_VELOCITY;
  player.grounded = false;
  player.coyoteTicks = 0;
  ctx.emit({ type: 'jump', entityId: player.id, x: player.x, y: player.y });
}

// Variable jump apex: cut upward velocity when button is released early
if (input.released('jump') && player.vy < -JUMP_VELOCITY * 0.4) {
  player.vy *= 0.5;
}
```

### Hitbox Favoritism (The 80 / 125 Rule)

- **Player hurtbox**: **`0.75–0.85x`** of rendered hero silhouette so close grazes feel thrilling rather than cheap.
- **Enemy hurtbox**: **`1.05–1.15x`** of rendered enemy silhouette so player attacks connect crisply.
- **Pickups & coins**: **`1.25x`** collection radius plus short-range magnetic attraction toward the hero.

---

## 4. Synchronized Camera & Entity Juice (`JuiceInterface`)

| Gameplay Moment | `hitstop(ms)` | `shake(trauma)` | `flash(id, hex, ms)` | `squash(id, sx, sy, ms)` | `screenFlash(hex, alpha, ms)` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Jump / Dash Launch | `0` | `0.05` | — | `(0.76, 1.28, 110)` | — |
| Land from Fall | `0` | `0.08` | — | `(1.24, 0.78, 95)` | — |
| Standard Shot Hit | `0–16` | `0.12` | `(id, 0xffffff, 70)` | `(1.18, 0.84, 85)` | — |
| Elite / Swarm Kill | `28–40` | `0.28` | `(id, 0xffffff, 90)` | `(1.32, 0.72, 120)` | — |
| Player Takes Damage | `55` | `0.50` | `(player.id, 0xff3366, 150)` | `(1.28, 0.74, 140)` | `(0xff2255, 0.24, 150)` *(skip if `reducedMotion`)* |
| Boss Phase / Kill | `90` | `0.75` | `(boss.id, 0xffffff, 220)` | `(1.42, 0.68, 200)` | `(0xffffff, 0.30, 200)` *(skip if `reducedMotion`)* |

---

## 5. Axes 17–36 Feel, Accessibility, Audio & Pacing Wiring

Axes 17–36 tune game feel, accessibility, economy, camera, mix, foley, animation, and scoring orthogonally (full ID catalogs in `docs/MATRIX.md`):

| Axis (`meta.*` / CLI) | Runtime Helper | Concrete Feel Rules & Engine Integration |
| :--- | :--- | :--- |
| **Pacing** (`pacing` / `--pacing`, 12) | `resolveTelegraphSec`, `getRuntimePacing` | Scales telegraph wind-ups while **enforcing the `>= 0.50s` floor**; lock `JuiceOptions.hitstopScale` & `MusicState.bpmScale` to pacing. |
| **Controls** (`controlScheme` / `--controls`, 13) | `getRuntimeControlScheme` | Feed `inputBufferSec` into `createActionBuffer`; honor `touchLayoutHint`, `oneHanded`, `autoAimAssist`, and `accessibility-one-switch` scanning. |
| **Color Palette** (`colorPaletteMood` / `--palette`, 15) | `applyColorPaletteMood2D`, `applyColorPaletteMoodTokens` | `style-native` is zero-op; `colorblind-okabe-ito` / `colorblind-deuteranopia-safe` remap roles CVD-safely; `high-contrast-accessible` maximizes WCAG separation. |
| **Fail State** (`failStateStyle` / `--fail-state`, 12) | `getRuntimeFailStateStyle` | Pair `undo-turn-rewind` / `no-fail-cozy` with `createHistoryStack`; `checkpoint-retry` for zero-latency restarts; clear stakes for `permadeath-run` / `extraction-lose-loot`. |
| **Combat Style** (`combatStyle` / `--combat`, 11) | `getRuntimeCombatStyle` | Enforces `telegraphFloorSec >= 0.50`, `hitstopMs` (e.g. `55 ms` for `melee-combo-parry`), `nonViolent` tactile cues, or `visionConeCheck2D` for `stealth-takedown`. |
| **AI Behavior** (`aiBehavior` / `--ai`, 11) | `getRuntimeAiBehavior` | Wire `steering.ts` (`flocking2D`, `visionConeCheck2D`, `patrolRoute2D`) & `director.ts` (`createWaveDirector`) per `reactionCadenceSec`. |
| **VFX Density** (`vfxDensity` / `--vfx`, 8) | `getRuntimeVfxDensity` | [OpenVFX](OPENVFX.md) reads `particleScale` automatically. Use `trailScale` for custom trails and `reduced-accessibility` to reduce motion and flashes. |
| **Session Length** (`sessionLength` / `--session`, 8) | `getRuntimeSessionLength` | Feed `targetDurationSec`, `escalationMultiplier`, and `checkpointCadenceSec` into `createWaveDirector` (`micro-2min` .. `roguelike-25min`). |
| **Economy** (`economyModel` / `--economy`, 10) | `getRuntimeEconomyModel` | Pair with `createScoreTracker`, `createInventory`, or `createMarketEconomy` (`usesCurrency`, `usesInventory`, `usesMarket`); never add paywalls/dark patterns. |
| **Narrative** (`narrativeDelivery` / `--narrative`, 9) | `getRuntimeNarrativeDelivery` | Drive non-intrusive barks, portraits, codices, or chronicles via `createQuestTracker` + `createDialogueRunner`. |
| **Physics Feel** (`physicsFeel` / `--feel`, 9) | `getRuntimePhysicsFeel` | Tune `accelScale`, `frictionScale`, `gravityScale`, `turnRateScale`, and `coyoteBonusSec` orthogonally from `meta.physicsModel`. |
| **Camera Juice** (`cameraJuice` / `--cam-juice`, 8) | `getRuntimeCameraJuice` | Scale `shakeScale`, `zoomPunchScale`, `lookaheadScale`; zero shake for `motion-safe-reduced` / `locked-static`. |
| **Progression** (`progressionCurve` / `--prog-curve`, 9) | `getRuntimeProgressionCurve` | Shape `powerScalePerWave`, `allowsPowerSpike`, `usesSidegrades`, and `usesRiskCurse` across waves/runs. |
| **World Scale** (`worldScale` / `--world-scale`, 8) | `getRuntimeWorldScale` | Match `viewportScreensSpan`, `usesCameraPan`, `usesStreamingChunks`; pair `usesMinimap` worlds with `drawMinimap2D` / `drawRadarSweep2D` & `createFogOfWar2D`. |
| **Sound Mix** (`soundMix` / `--sound-mix`, 8) | `getRuntimeSoundMix` | Auto-wired by `defineGame` (`sfxVolume`, `musicVolume`, `musicEnabled`); `streamer-safe-no-music` mutes music bus for DMCA-free streams. |
| **UI Density** (`uiDensity` / `--ui-density`, 8) | `getRuntimeUiDensity`, `applyUiDensityTokens` | Sets `--og-hud-scale`, `--og-font-scale`, `--og-touch-min`; `accessibility-large-text` applies `1.28x` font scale and `56px` min touch targets. |
| **Accessibility** (`accessibilityPreset` / `--a11y`, 9) | `getRuntimeAccessibilityPreset` | Cross-cutting defaults (`reducedMotion`, `zeroFlashing`, `simSpeedScale`: `0.92x` `one-hand-assist` / `0.75x` `slow-mo-assist`, hard zero-flash for `zero-flashing-photosensitive`). |
| **Audio Foley** (`proceduralAudioFoley` / `--foley`, 8) | `getRuntimeProceduralAudioFoley` | Wire `{ pitchScale, lowpassHz, gainScale }` into `AudioDirector.setFoleyProfile(profile)` (`wood-paper-tabletop`, `metallic-industrial`, `retro-bitcrushed`, etc.). |
| **Animation** (`animationStyle` / `--anim`, 9) | `getRuntimeAnimationStyle` | Align `stepQuantizeFps` (`15 fps` pixel / `12 fps` stop-motion), `squashScale` (`1.45x` cartoon), `tweenSpeedScale`, and `createVerletWorld2D` swing. |
| **Scoring** (`scoringStructure` / `--scoring`, 9) | `getRuntimeScoringStructure` | Drive HUD readouts via `showsNumericScore`, `showsParStars`, `showsMedalGrade`, `tracksTime`, and `unscoredCozy`. |

---

## 6. Hostile vs. Hero Color & Silhouette Hierarchy

Pair every `VisualPresetId` with unmistakable shape AND hue separation so `busy-play-1280x720.png` reads in `< 0.5s`:
- **Hero & Friendly Projectiles**: Sleek forward-swept silhouette, cool/royal primary hue + crisp rim light (`#00f5ff` in `neon-cyber`, `#2563eb` in `sunny-stylized`, `#39ff14` in `retro-crt`, `#14b8a6` in `tactical-clean`, `#7dd3fc` in `orbital-hdr`).
- **Enemies, Hostile Shots & Lethal Hazards**: Angular/horned/spiked silhouettes in a dedicated high-alert warm crimson/coral/vermilion family (`#ff2a85`, `#dc2626`, `#ff5722`, `#f43f5e`, `#fb7185`)—never reuse hostile hues for scenery props or pickups!
- **Pickups & Objectives**: Rotating faceted crests/beacons in solar gold/amber/sky (`#ffe600`, `#f59e0b`, `#fff176`, `#38bdf8`, `#facc15`).

---

## 7. Layered WebAudio Choreography (`onAudio`)

Avoid silent mixes, clipping, or monotonous single-pitch beep spam. Layer all **22 `SfxPresetId` synths** (arcade + tactile foley: `cardFlip`, `woodTap`, `diceRoll`, `footstep`, `splash`, `swordClash`, `chime`, `pageTurn`), `AudioDirector.setFoleyProfile` (shaped by `meta.proceduralAudioFoley`), all **29 `MusicTimbreId` adaptive music timbres** (e.g. `synth`, `lofi-keys`, `acoustic-pluck`, `dark-drone`, `cathedral-organ`, `koto-shamisen`, `brass-fanfare`, `acid-303-bass`, `harp-celesta` — full list in `docs/API.md`) with `bpmScale` tempo pacing (honoring `meta.soundMix` such as `streamer-safe-no-music`), and `audio.playTone(freqHz, opts)` / `audio.playChord(freqsHz, opts)` for melodic combos, puzzle scales, or custom procedural music:

```ts
import type { AudioDirectorInterface } from '@engine';
import type { GameEvent, World } from './sim/types.ts';

export function handleAudio(
  events: readonly GameEvent[],
  audio: AudioDirectorInterface,
  world: World
): void {
  for (const ev of events) {
    const pan = 'x' in ev ? Math.max(-0.85, Math.min(0.85, ev.x / 520)) : 0;

    switch (ev.type) {
      case 'shoot':
        audio.sfx('shoot', { pitch: 0.94 + (world.combo % 6) * 0.025, volume: 0.58, pan, rateLimitMs: 45 });
        break;
      case 'telegraphStart':
        audio.sfx('alarm', { pitch: 1.18, volume: 0.45, pan, rateLimitMs: 320 });
        break;
      case 'enemyHit':
        audio.sfx('hit', { pitch: 0.92 + Math.min(0.28, world.combo * 0.03), volume: 0.62, pan, rateLimitMs: 35 });
        break;
      case 'enemyKill':
        audio.sfx('explosion', { pitch: ev.isElite ? 0.78 : 1.04, volume: 0.72, pan, rateLimitMs: 55 });
        break;
      case 'pickup':
        audio.sfx('coin', { pitch: Math.min(1.55, 1.0 + world.streak * 0.05), volume: 0.65, pan });
        break;
      case 'dash':
        audio.sfx('dash', { pan, rateLimitMs: 70 });
        break;
      case 'victory':
        audio.sfx('victory');
        break;
      case 'gameover':
        audio.sfx('gameover');
        break;
    }
  }

  const pressure = Math.min(1, world.enemies.length / 18 + (world.bossActive ? 0.45 : 0));
  audio.setMusic({
    mood: 'synthwave-pulse',
    bpm: world.bossActive ? 136 : 122,
    intensity: 0.32 + pressure * 0.68,
    active: world.outcome === 'playing',
  });
}
```
