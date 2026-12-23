# Aether Bastion — Studio Design Document

## 1. High-Concept Pitch & Minute-1 Hook
**Aether Bastion** is a 2D WebGL2 (`Stage2D`) top-down neon-arcane arena action-survivor. You pilot the **Arcane Vanguard** defending the glowing **Sanctuary Core** atop a carved runestone-slate bastion against escalating waves of corrupted constructs — **Swarm Wisps**, **Shielded Sentinels**, **Telegraphing Mortar Brutes**, and the Wave 3+ **Storm Warden** mini-boss.

- **Minute-1 Hook**: Within 5 seconds of entering the arena, arcane spawn portals erupt along the perimeter bastions, Wisps telegraph crimson plasma lunges, your twin-stick arcane bolts and close-range energy blade slash cleave through flanking foes, crystal shards magnetize into your core capacitor, and a full Overdrive gauge unleashes chain lightning and an expanding aegis shield pulse.
- **Craft Bar & Scope**: `polished` quality · `demo` (3–10 minute escalating wave/boss slice) · `1280×720` landscape WebGL2 (`Stage2D`) with **OpenVFX** (`https://openvfx.ai/` Website API manifest in `game.json`).

## 2. Core Controls & Combat Loop
- **Move**: `WASD` / Arrow Keys / Left Gamepad Stick / Touch Virtual Stick
- **Aim & Primary Arcane Bolt**: Mouse Pointer + Left Click / `Space` / `J` (automatic nearest-threat aim fallback for keyboard/gamepad play)
- **Close-Range Blade Slash**: `F` / `Q` / `K` — or automatic melee cleave when firing at enemies inside close quarters (`<= 76` world units), bypassing Shielded Sentinel frontal armor!
- **Phase Dash (i-frames)**: `Shift` / `C` / Gamepad A — `0.24s` invulnerability burst with OpenVFX `buff.dash-afterimage-streak` speed trail.
- **Overdrive Lightning & Shield Pulse**: `E` / Right-Click / `R` when Overdrive Energy reaches `100%` — calls down `lightning.strike` bolts on up to 5 priority hostiles, wraps the Vanguard in a sustained `shield.bubble` (`2.2s`), and sweeps an `arcane.dispel` shockwave that clears danger.
- **Pause**: `Escape` / `P` or HUD Pause Button.

## 3. Fair Combat Rules & 80/125 Hitboxes
- **Mandatory `>= 0.55s` Telegraphs**: Every enemy attack enters a locked wind-up state (`resolveTelegraphSec` with `>= 0.55s` floor — Wisp Lunge `0.60s`, Sentinel Shock Cleave `0.72s`, Brute Ground Mortar `0.85s`, Storm Warden Tri-Mortar & Storm Lance `0.82s`) accompanied by OpenVFX `impact.fracture-countdown` warning rings and spatial `alarm` audio cues before any damage frame activates.
- **80/125 Player-Favoring Hitboxes**:
  - Vanguard visual body: `~34×40` world units (`~64×75 px` at `1280×720`), hurtbox radius `12` (`~0.75x` visual).
  - Enemy hitboxes: `1.12x` rendered chassis radius so rapid bolts and slashes feel crisp.
  - Crystal Shard & Heal Orb pickup collection radius: `1.28x` with soft magnetic pull inside `96` units.
- **Win / Lose Conditions**: Defend both the Vanguard (`5 HP` cells) and the Sanctuary Core (`120 HP`). Every collected Crystal Shard charges Overdrive (`+9%`), builds Combo Multiplier, and restores `+2` Sanctuary Core integrity; Heal Orbs restore `+1` Vanguard HP and trigger `heal.aura`. Reaching `0` Vanguard HP or `0` Sanctuary Core HP triggers `gameover`.

## 4. Enemy Roster & 3-Minute Escalating Wave Arc
1. **Swarm Wisp (`wisp`)** — Agile obsidian-and-magenta flanking construct. Telegraphs `0.60s` crimson charge before lunging.
2. **Shielded Sentinel (`sentinel`)** — Heavy frontline warder with a directional energy aegis (`55%` frontal bolt reduction; full damage + crit bonus from close-range Blade Slash or flank shots). Telegraphs `0.72s` shock cleave.
3. **Telegraphing Mortar Brute (`brute`)** — Siege engine locking onto Vanguard or Core positions with `0.85s` `impact.fracture-countdown` AoE mortar strikes.
4. **Storm Warden (`warden` — Wave 3, 6, 9... Mini-Boss)** — Towering 16-part arcane colossus with 3 orbiting storm pylons, alternating tri-mortar fracture barrages, storm-lance charges, and Wisp reinforcements.

**3-Minute Escalation Arc**:
- **Wave 1 (0:00–0:25)**: Swarm Wisps introduce telegraphed lunges, shard loops, and primary bolt/slash rhythm.
- **Wave 2 (0:25–0:55)**: Shielded Sentinels + Mortar Brutes join, demanding flanking/blade cleaves and fracture-ring dashes.
- **Wave 3 (0:55–1:40)**: **Storm Warden** mini-boss enters with storm-pylon barrages and minion support; boss defeat triggers massive score + overdrive surge.
- **Waves 4–6+ (1:40–3:00+)**: Faster multi-portal escalations, mixed Sentinel/Brute siege squads, and enhanced Storm Warden rematches.

## 5. Studio 5-Layer Rendering & OpenVFX Pipeline
- **5 Depth Layers (`Stage2D` WebGL2, `unit: 24`, `sound: false`)**:
  1. Deep neon-arcane abyss backdrop + `0.25x` parallax monolith conduits.
  2. Baked `runestone-slate` textured arena floor (`stage.bakeTerrain`) + octagonal Sanctuary Core dais + armored corner bastions.
  3. Soft dark elliptical ground contact shadows anchoring every actor, pickup, and the Sanctuary Core.
  4. Multi-part (`8–16` subparts) per-pixel-lit `gouache`/`gloss` articulated actor rigs + 4-frame painterly Crystal Shard & Heal Orb sprite atlas (`stage.bakeAtlas`).
  5. **OpenVFX** Website API effect layer (`stage.vfx`, tight HDR bloom `bloomThreshold: 0.90`, `bloomStrength: 0.22`) covering all 8 required categories:
     1. `projectile.bolt` + `muzzle.pistol-flash` (arcane bolts & muzzle flash)
     2. `slash.arc` (melee blade slash arc)
     3. `impact.hit-spark` + `text.damage-number` (light/heavy/crit hit sparks & floating combat popups)
     4. `explosion.blast` + `arcane.dispel` (enemy death explosion + rune shockwave)
     5. `buff.dash-afterimage-streak` (dash speed trail / afterimage)
     6. `impact.fracture-countdown` (enemy `>= 0.55s` warning telegraph ring)
     7. `pickup.gem` / `pickup.coin` + `heal.aura` (crystal shard pickup burst + heal aura)
     8. `lightning.strike` + `shield.bubble` (Overdrive chain lightning + sustained shield bubble pulse)
     - Plus `portal.swirl` (wave spawn portals) and `energy.timing-loop-pulse` (Sanctuary Core harmonic ring).

## 6. Bespoke HUD (`src/ui/hud.ts`) & Layered WebAudio (`src/audio.ts`)
- **Bespoke HUD**: Chamfered neon-arcane command telemetry displaying Vanguard HP cells, Sanctuary Core integrity meter, Overdrive capacitor with ready pulse, Dash bar, Wave/Boss alert banner, tabular Score & Combo badge, plus interactive Settings and Pause controls.
- **Layered WebAudio**: Spatial panning, combo pitch ladders, `rateLimitMs` throttling, distinct synth choreography for bolts, slashes, hit tiers, telegraphs (`alarm`), explosions, pickups, heal chords, and Overdrive thunder, underscored by adaptive `synthwave-pulse` music that intensifies with wave danger and Storm Warden boss phases.
