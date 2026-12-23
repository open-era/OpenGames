# Aether Bastion — Design Blueprint

## 1. Concept & Minute-1 Hook
**Aether Bastion** is a 2D WebGL2 (`Stage2D`) top-down neon-arcane arena action-survivor game. You pilot the **Arcane Vanguard**, defending the glowing **Sanctuary Core** atop an elevated runestone bastion floating over an obsidian abyss. Within seconds of Wave 1, arcane portals crackle open at the deck gates: fire rapid plasma bolts, cleave close-range threats with sweeping cyan blade slashes, phase-dash through telegraphed mortar rings, and unleash Storm Overdrive (chain lightning + tracking Aegis Shield + Mend Aura) when enemies converge.

## 2. World Layout & 5-Layer Depth Architecture
- **World Bounds**: `960 × 640` with playable bastion deck `144..816 × 120..520` (`672 × 400`).
- **Layer 1 (Parallax Abyss)**: Deep midnight chasm (`#050814`), parallax obsidian monolith pillars, subtle vertical void rifts.
- **Layer 2 (Bastion Substructure)**: Recessed deck drop-walls, under-deck energy struts, corner buttresses.
- **Layer 3 (Elevated Runestone Deck)**: Midnight-tinted `runestone-slate` procedural terrain (`bakeTerrain`), beveled parapet rim, diagonal glowing cyan rune conduits feeding the central dais, 4 corner energy pylons, and outer gate pads.
- **Layer 4 (Articulated Actors & Projectiles)**: Ground contact shadows, 10–14 part `gouache`/`gloss` articulated Arcane Vanguard (`>= 90px` screen height at `1280×720`), Sanctuary Core crystal assembly, Swarm Wisps, Shielded Sentinels, 4-legged Mortar Brutes, Storm Warden bosses, live 1:1 projectiles, and glowing Aether Shard / Mend Orb pickups.
- **Layer 5 (OpenVFX & Atmospheric Framing)**: 12 Website API OpenVFX effects (`muzzle.pistol-flash`, `slash.arc`, `impact.hit-spark`, `text.damage-number`, `explosion.blast`, `buff.dash-afterimage-streak`, `impact.fracture-countdown`, `pickup.coin`, `heal.aura`, `lightning.strike`, `shield.bubble`, `portal.swirl`), tight HDR bloom (`threshold: 0.90`, `intensity: 0.22`), and subtle edge vignette.

## 3. Controls & Combat Mechanics
- **Move**: `WASD` / `Arrow Keys`
- **Aim & Primary Arcane Bolt**: `Mouse` + `Left-Click` or `Space` (auto-aim fallback when keyboard-only)
- **Close-Range Blade Slash**: `Q` (or automatic cleave when firing with foes inside `108px`)
- **Phase Dash**: `Shift` (high-speed burst + `0.30s` i-frames + afterimage streak)
- **Storm Overdrive**: `E` or `Right-Click` at `100%` charge (tracking Aegis Shield bubble + 5-target chain lightning + Mend Aura)
- **Fairness**: All enemy lunges, slams, mortar landings, and boss volleys telegraph for `>= 0.58s` (`resolveTelegraphSec`); 80/125 generous hitboxes.

## 4. Escalation & Scoring (3-Minute Arc)
- **Waves 1–8+**: Smooth `18–25s` waves keeping `4–8` active foes on screen.
- **Boss Cadence**: **Storm Warden** spawns on Waves `3`, `5`, `7` (and every odd wave thereafter) with a reactive violet Boss HUD bar.
- **Sustain**: Core heals on wave clear; Mend Orbs drop from elites/brutes/bosses and every 5th kill to replenish both Vanguard and Core HP.
- **Lose State**: Vanguard HP reaches `0` or Sanctuary Core HP reaches `0`.
