# Drifting Voyager (`drifting-voyager`) — Game Design Brief

## 1. Identity & Minute-1 Hook
- **Title**: Drifting Voyager (`drifting-voyager`)
- **Quality**: `polished` | **Target**: `demo` | **Playbook**: `docs/genres/archery-wind-range.md`
- **Minute-1 Hook**: Stand atop a torchlit stone lighthouse pier at midnight, draw your recurve bow against shifting coastal sea-gusts, snipe bobbing harbor targets and lantern skiffs, intercept telegraphed corsair sea-flares, and ring the golden Harbor Bell to **bank** your multiplier haul before a gust or flare shatters your lantern wards!

## 2. 36-Axis Composable Matrix Summary
- **Genre & Play**: `archery-wind-range` (`avatar-action`) / `bow-draw-wind-aim` / `pointer-drag-drop` + full Keyboard, Gamepad & Touch support.
- **Visuals & Lighting**: `pixel-8bit` (`canvas2d`, `pixelArt: true`, `bloomStrength: 0`) + `cozy-lighthouse-coast` + `torchlit-colosseum` (warm amber beacon & torch firelight against midnight sapphire waves) + `stepped-stopmotion-12fps` animation cadence.
- **Physics & Combat**: `arrow-wind-ballistics` + `elastic-bouncy` ricochets off closed iron gale-vanes + `projectile-ranged` + `pattern-choreographed` target lanes + `ink-calligraphic` wind-ribbon & impact VFX.
- **Risk-Reward & Pacing**: `brisk-arcade` (`resolveTelegraphSec >= 0.50s`), `extraction-lose-loot` (ringing the Harbor Bell or clearing a stage banks unbanked loot; taking a flare hit drops half of unbanked haul), `score-multiplier-chain`, `speedrun-timer-medal` (Bronze/Silver/Gold/Platinum splits), `stage-campaign`.
- **Camera, HUD & Audio**: `side-parallax-zoom` + `cinematic-dolly-zoom` on bow draw & bullseyes; bespoke `pixel-frame` HUD (`mountHud`); `chiptune-8bit` + `cozy-chiptune` adaptive music + `retro-bitcrushed` foley + `retro-mono-crunch` mix.

## 3. Framing, 5 Depth Layers & Asset Roster (`?scene=gallery`)
- **Viewport**: `1280×720` landscape (`minHeroPx >= 48px`; Voyager Archer rendered at `~78×94 px`, targets `56–164 px`).
- **5 Distinct Pixel-Art Depth Layers**:
  1. **Layer 1**: Dithered midnight twilight sky, twinkling constellations, pixel crescent moon, drifting storm clouds, and rotating warm amber lighthouse beam.
  2. **Layer 2**: Parallax sea-stack cliffs, weathered brick stone lighthouse tower, glowing lantern gallery, cliffside pines, and animated harbor wind-pennant.
  3. **Layer 3**: Animated 12fps rolling ocean waves with torchlight water reflections, driftwood & stone pier bastion, blazing iron brazier, and ground/water contact shadows.
  4. **Layer 4**: Handcrafted pre-baked 8-bit pixel sprite atlases + articulated bow-draw archer rig, Driftwood Bullseye Buoys, Lantern Skiffs, Shuttered Gale-Vanes, Storm-Flare Corsairs, Harbor Extraction Bell, and Torchlit Ghost Brigantine Boss.
  5. **Layer 5**: Calligraphic pixel-ink wind-stream ribbons, fading skill sightline, ember arrow trails, splinter/foam bursts, elastic ricochet sparks, and floating score popups.
- **Gallery Roster (`cartridge.gallery`)**:
  - `hero-voyager` (Hero): Cloaked Lighthouse Archer with flexing recurve bow & fluttering scarf
  - `target-buoy` (Prop/Target): Oak Barrel Bullseye Buoy with concentric painted rings & tallow candle
  - `target-skiff` (Enemy/Target): Drifting Wooden Lantern Skiff with glowing amber harbor lamp
  - `target-vane` (Enemy/Target): Iron Shuttered Gale-Vane with brass wind-fins (elastic ricochet when shut)
  - `enemy-corsair` (Enemy): Storm-Flare Corsair Gunboat with `0.80s`-telegraphed sea-flare mortar
  - `prop-bell` (Prop): Golden Harbor Extraction Bell Buoy (banks unbanked haul + restores ward)
  - `boss-brigantine` (Boss): Torchlit Ghost Brigantine with 3 glowing lantern weakpoints
  - `prop-lighthouse` and `prop-brazier` show the stone tower and pier fire separately.
  - `sea-flare` shows the animated hazard with the same halo used in play.
  - `bullseye-sparks` and `harbor-reward` preview the pixel theme from [OpenVFX](../../docs/OPENVFX.md). The stage controls playback and the game supplies its own sound effects.

Each patrol leaves at least 20 world units between neighboring sprite bounds along one axis, including the full range of wave bobbing.

## 4. Telegraphs (`>= 0.50s` Floor) & 3-Minute Escalating Stage Arc
| Threat / Event | Telegraph Duration | Visual & Audio Cue | Player Counterplay |
| :--- | :--- | :--- | :--- |
| **Wind Gust Shift** | `0.75s` | Harbor pennant flashes cyan-amber + wind horn chime + directional chevrons | Adjust elevation & lead before gust settles |
| **Gale-Vane Shutter** | `0.65s` | Brass shutter rim glows & clanks before snapping open/shut | Shoot during open window, or bank an elastic ricochet trick-shot |
| **Corsair Sea-Flare** | `0.80s` | Crimson-gold fuse sparks grow on mortar + alarm whistle + dashed arc preview | Snipe the Corsair, shoot the flare mid-air (`INTERCEPT!`), or step along pier |
| **Brigantine Broadside** | `0.85s` | Twin deck cannons glow bright vermilion + twin alarm chimes | Step left/right on pier bastion or snipe flares mid-air |

The following times are pacing estimates. Each stage ends when its objectives are complete, so a skilled player can reach the encore earlier.

- **Stage 1 (0:00–0:26) — Calm Harbor Dusk**: Gentle sea breeze, Driftwood Buoys, Lantern Skiff, Harbor Bell.
- **Stage 2 (0:26–0:54) — Shifting Squall**: Gusting crosswinds + Shuttered Gale-Vanes (elastic ricochet armor).
- **Stage 3 (0:54–1:26) — Corsair Cove**: Storm-Flare Corsairs join moving Skiffs; intercept flares or dodge on pier.
- **Stage 4 (1:26–2:04) — Torchlit Brigantine (Boss)**: Multi-weakpoint Ghost Brigantine sails across the cove with telegraphed flare salvos.
- **Stage 5 (2:04–2:40) — Midnight Maelstrom**: High crosswinds, armored Gale-Vanes, fast Lantern Skiffs, dual Corsairs, high-stakes Extraction Bell chains.
- **Stage 6+ (2:40+) — Sovereign Gale Encore**: Escalating endless mastery storm with Encore Brigantine encounters and Platinum speedrun medal splits.

## 5. Controls & Pure Simulation Invariants
- **Mouse / Touch**: Aim & Hold Left Click (or Drag-Pull) to draw bow; Release to loose; Right Click to cancel draw.
- **Keyboard and gamepad** — Use `W/S` or `Up/Down` for vertical aim and `A/D` or `Left/Right` for movement. Hold and release `Space`, `Enter` or gamepad `A` for the primary action. Use `Shift` or `E` for Focus Breath and `P` or `Esc` to pause.
- **Determinism**: Zero `Math.random`, wall clocks, or DOM inside `src/sim/`; 100% `ctx.rng` and fixed 60 Hz steps.
