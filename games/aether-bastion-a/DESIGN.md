# Aether Bastion — Studio Design Document

## 1. High-Concept & Visual Direction
- **Title**: Aether Bastion (`aether-bastion-a`)
- **Genre**: Top-Down 2D Neon-Arcane Arena Action-Survivor (`action-survivor`, `avatar-action`, `2d` WebGL2 `Stage2D`)
- **Art Direction**: `neon-cyber` with `neon-night` lighting mood — carved runestone-slate bastion floor (`bakeTerrain('runestone-slate')`), deep indigo-obsidian abyss vista with parallax arcane monoliths, electric cyan hero vanguard (`#00f5ff`), hot crimson-magenta hostile constructs (`#ff2a85`), and acid-gold crystal shards (`#ffe600`).
- **Framing & Lighting**: `1280×720` viewport tracking a `640×360` world camera (2.0 CSS px per world unit), framing the articulated Arcane Vanguard at `~72–88 px` height (`>= 52 px`), across **5 distinct depth layers** with tight selective HDR bloom (`bloomThreshold: 0.90`, `bloomStrength: 0.22`).
- **Manual VFX Policy (Arm A Control)**: Zero OpenVFX (`@engine/vfx` / `stage.vfx` unused). All 8 VFX categories are handcrafted using `Stage2D` instanced SDF/beam primitives, custom particle/afterimage/lightning pools, `stage.text.spawnPopup`, and `stage.text.drawDecal` on `overlayCanvas`.

## 2. Core Gameplay Loop & Controls
- **Objective**: Pilot the Arcane Vanguard to defend the central **Sanctuary Core** inside the runestone bastion against escalating enemy waves while weaving through telegraphed attacks, chaining kills for score multipliers, harvesting Crystal Shards, and unleashing Overdrive surges.
- **Controls**:
  - **Move**: `WASD` / `Arrow Keys` / Gamepad Left Stick / Touch Stick
  - **Aim & Primary Fire (Arcane Bolt + Auto/Close Blade Slash)**: Mouse Aim + Left Click / `Space` / Gamepad RT (falls back to nearest-threat auto-aim on keyboard-only input). Close enemies (`<= 92` units) automatically trigger an Arcane Blade Slash cleave alongside bolts; `F` / `Q` / `J` also triggers Blade Slash directly.
  - **Phase Dash**: `Shift` / Gamepad A — high-speed dash with `0.26s` invulnerability frames and speed afterimages (`1.15s` cooldown).
  - **Overdrive Surge**: `E` / Right-Click / Gamepad B — when Overdrive energy reaches `100%`, fires chain lightning strikes into nearby foes and expands an Aegis Shield Bubble pulse that knocks back enemies, clears active mortar shells, shields the Vanguard, and restores Sanctuary Core integrity.

## 3. Enemy Archetypes, Boss & Fair Telegraphs (`>= 0.55s`)
Every hostile attack enforces a `>= 0.55s` visual + audio wind-up via `resolveTelegraphSec`:
1. **Swarm Wisp (`wisp`)**: Agile hovering drone that flanks and telegraphs a `0.58s` crimson lunge corridor before dashing.
2. **Shielded Sentinel (`sentinel`)**: Armored hexagonal lancer with a frontal energy shield (reduces frontal bolt damage by 60%; pierced by close-range Blade Slash, flanking bolts, or Overdrive lightning) and a `0.66s` spear thrust wind-up.
3. **Telegraphing Mortar Brute (`brute`)**: Siege construct firing plasma mortar shells with an unmistakable `0.88s` shrinking ground warning ring and radial countdown arc before impact.
4. **Storm Warden (`boss`, Wave 3+)**: Multi-phase mini-boss colossus cycling between `0.80s` Tempest Ring Volleys, `0.92s` Triple Thunder Mortar Barrages, and `0.74s` Storm Surge Charges.

## 4. 80/125 Hitboxes & 3-Minute Escalation Arc
- Player hurtbox radius `11.5` (~0.75x rendered silhouette); enemy hitboxes `1.12x` visual size; pickup radius `1.25x` with magnetic shard draw.
- **Wave 1 (0–26s)**: Swarm Wisps & initial Shielded Sentinels.
- **Wave 2 (26–54s)**: Mixed formations introducing Telegraphing Mortar Brutes.
- **Wave 3 (54–92s)**: Storm Warden Mini-Boss arrival with Wisp escorts.
- **Wave 4–5+ (92–180s+)**: Escalating elite phalanxes, dual Brutes, and empowered Storm Warden rematches every 2 waves.

## 5. Manual VFX Showcase Checklist (Gameplay + `?scene=gallery`)
1. Arcane projectile bolt + starburst muzzle flash
2. Sweeping melee blade slash crescent arc + edge sparks
3. Light / heavy / critical directional hit sparks + floating damage/score popups
4. Enemy death explosion blast + dual shockwave rings + faceted debris
5. Dash speed trail streaks + fading ghost afterimages
6. Enemy attack warning telegraph ring (`>= 0.55s` countdown arc + shrinking reticle)
7. Crystal shard pickup burst + ascending emerald-cyan heal aura
8. Overdrive jagged chain-lightning strikes + hexagonal Aegis shield bubble pulse
