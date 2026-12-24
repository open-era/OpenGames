# Aether Bastion (`aether-bastion-ds-a`) — Game Design Document

## 1. Identity & Hook
- **Title**: Aether Bastion | **Genre**: Action Survivor (`action-survivor`) | **Profile**: `avatar-action`
- **Mode**: 2D WebGL2 (`Stage2D`) top-down twin-stick arena | **Art**: `neon-cyber` | **Quality / Target**: `polished` / `demo`
- **Pitch**: Pilot an articulated Arcane Vanguard defending a glowing Sanctuary Core inside a textured slate-and-rune arena against an escalating three-minute siege of Swarm Wisps, Shielded Sentinels and Mortar Brutes, culminating in the Storm Warden mini-boss (Wave 3) and the Storm Warden Prime (Wave 6).
- **Minute-1 Hook**: Opening wisps drift in immediately; the first shard cascade, blade slash, and dash out of a warning ring happen within the first ten seconds.

## 2. Controls
| Action | Keyboard / Mouse | Gamepad | Touch |
| :--- | :--- | :--- | :--- |
| Move | WASD / Arrows | Left Stick | Left Stick |
| Aim + Primary Arcane Bolt | Mouse + Left Click / Space (auto-aim fallback) | Right Stick + RT / X | FIRE button |
| Close-Range Blade Slash | Q / C (auto when enemy is inside blade reach) | B | SLASH button |
| Dash with brief i-frames (0.30s) | Shift | A | DASH button |
| Overdrive Lightning + Shield Pulse (full energy) | E / Right-Click | Y | OD button |
| Pause | Escape / P | Start | HUD II / gear |

## 3. Core Loop & Fair Combat Rules
- **Sanctuary Core** (`coreHp 100`): enemies adjacent to the core drain it in 4-point pulses; mortar/lightning/pulse zones overlapping the core deal core damage. Standing inside the 96-unit emerald heal ring restores vanguard HP (+5/s).
- **Player-favoring hitboxes**: the player hurtbox is `0.8×` the visual radius (`PLAYER_HURT_RADIUS = 12 * 0.8`); player bolts, slash arcs and zone strike checks use `1.25×` attack reach (80/125 rule).
- **Telegraphs**: every enemy strike (wisp bite, sentinel bash, sentinel core pulse, mortar salvo, warden lightning chain, warden pulse) enters a `windup` state with a ground warning ring that shrinks to impact for **>= 0.58s** (studio floor 0.55s) with distinct audio cues before damage resolves.
- **Enemy archetypes**:
  1. **Swarm Wisp** — fast, flocking, contact-harries the vanguard or core, short telegraphed bite.
  2. **Shielded Sentinel** — frontal aegis absorbs bolts (shieldBreak on depletion); the heavy blade slash pierces the shield; telegraphed bash/core pulse.
  3. **Mortar Brute** — slow armored artillery; telegraphs 2-plane (every third: 3-plane) mortar salvos; a heavy hit or slash during wind-up breaks the charge and stuns it.
  4. **Storm Warden (Wave 3 mini-boss)** — orbits the core, chained telegraphed lightning strikes and pulse bursts.
  5. **Storm Warden Prime (Wave 6 final boss)** — faster cadence, more HP, adds a core-targeted lightning bolt.
- **Win / Lose**: Victory when both bosses are defeated (or 200s survival). Game over when vanguard HP or core HP reaches zero.

## 4. Escalating 3-Minute Wave Arc (`src/content/waves.ts`)
| Wave | Window | Title | Content |
| :--- | :--- | :--- | :--- |
| 1 | 0–22s | First Light | Wisp packs |
| 2 | 22–52s | Shieldwall | Sentinels + wisp escorts |
| 3 | 52–88s | The Storm Warden | Mini-boss + brutes + wisps |
| 4 | 88–114s | Crossfire | Mortar Brute salvo + sentinels + wisps |
| 5 | 114–140s | Siege Chorus | All archetypes together |
| 6 | 140–180s | Warden Prime | Final boss + escorts |

## 5. Economy & Progression
- **Crystal shards** drop from kills, magnetize to the player, add score (scaled by combo) and charge **Overdrive energy** (2.6/hit, 5.5/slash, 5/shard, 6/kill, cap 100).
- **Heal relics** restore 24 HP and +4 core HP; the core aura also heals.
- **Overdrive** (3.4s): chain lightning strikes up to 4 enemies every 0.2s, faster overdrive bolts, 45-point damage shield, and an initial 124-radius Shield Burst (40 damage, knockback, +6 core HP).
- **Combo**: kills build a combo (15% score per stack to x30, 4.0s window); taking damage resets it.

## 6. Visual Direction & Craft (Arm A — Zero OpenVFX)
- **No OpenVFX**: `stage.vfx.*` is never called, `@engine/vfx` is never imported, `tools/vfx.mjs` is not run, `game.json` has no `vfx` field, and `openvfx.ai` is never referenced.
- **Manual VFX (`src/render/fx.ts`)**: pooled particles/rings/beacons + Stage2D SDF capsules/rings/polys + `stage.text` popups + `overlayCanvas` 2D overlays implementing all 8 required categories:
  1. Arcane bolt comet + muzzle flash (`drawBolt`, `bolt` event)
  2. Blade slash crescent arc (`drawFront` slash sweep, `slash` event)
  3. Light / heavy / crit sparks + floating damage & score popups
  4. Enemy death explosion + double shockwave rings + boss screen flash
  5. Dash afterimage trail marks + jet streaks
  6. Enemy attack warning telegraph ring with shrinking countdown sweep, pips and glyphs (>= 0.58s)
  7. Crystal shard pickup burst + heal aura rings/screen pulse
  8. Overdrive lightning arcs (jagged deterministic polylines + forks) + shield bubble pulse
- **Rigs (`src/render/rigs.ts`)**: multi-part lit `gouache`/`gloss` articulated rigs — hero (16+ parts, 54px tall silhouette -> ~108 px at 1280×720, exceeding 52px), wisp (10), sentinel with directional aegis (12+), mortar brute (13+), storm warden (15), sanctuary core (11), heal relic and baked 4-frame crystal shard atlas.
- **Depth layers (>= 5, measured 6)**: parallax backdrop → baked `runestone-slate` floor + `dark-metal-deck` inlay + sigil → telegraph decals → contact shadows → actors → VFX front.
- **Bloom**: `neon-cyber` recipe gives `bloomThreshold 0.89`, `bloomStrength 0.24` (within 0.88 / 0.26 limits).
- **Gallery**: `?scene=gallery` renders the full pedestal showcase (hero, 3 enemies, boss, core, pickups, 8 VFX categories with world-space labels); `gallery:<id>` isolates each exhibit.
- **HUD (`src/ui/hud.ts`)**: bespoke arcane-marquee chrome — Sanctuary Core gauge, wave crest + timer, score/combo/shards, vanguard HP + shield + Overdrive gauge, dash indicator, localized labels via `ctx.t`.

## 7. Audio (`src/audio/bastion-audio.ts`)
- SFX layer: preset weapons/hits/explosions + FM/saw tone sweeps for bolts, slashes, crits, telegraph chimes, lightning zaps, shield absorbs and Overdrive chords.
- Music layer: adaptive `synthwave-pulse` intensity raised by wave, boss presence, Overdrive and low-HP/low-core states.

## 8. Simulation Purity
- `src/sim/` and `src/content/` use only `ctx.rng`, `ctx.time`, and pure math — no `Math.random`, no wall clocks, no DOM globals. All FX is derived in the render layer from emitted events.
