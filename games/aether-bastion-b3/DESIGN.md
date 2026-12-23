# Aether Bastion — Design & Studio Architecture

## Concept & Minute-1 Hook
**Aether Bastion** is a 2D WebGL2 (`Stage2D`) top-down neon-arcane arena action-survivor game. You pilot the **Arcane Vanguard**, defending the glowing **Sanctuary Core** atop a suspended runestone-slate citadel above an obsidian abyss. Within seconds of starting, flanking squads materialize through violet rift portals around the perimeter while rune conduits channel energy into the core.

## Core Loop & Controls
- **Move**: `WASD` / `Arrow Keys` / Left Stick / Left Touch Stick
- **Aim & Arcane Bolt**: Mouse pointer + Left Click / `Space` / Right Stick (smart auto-aim fallback on keyboard/touch)
- **Close-Range Blade Slash**: `Q` / `F` / auto-cleave when firing at close-range shielded foes — shatters **Shielded Sentinel** guards and cleaves swarms
- **Phase Dash**: `Shift` / Gamepad A — directional burst with `0.28s` invulnerability frames and cyan afterimage trail to dodge telegraphed slams and mortar rings
- **Overdrive (Aegis + Storm Chain)**: `E` / Right-Click / Gamepad B — activates a protective **Aegis Shield Bubble** and chains **Lightning Strikes** across nearby threats once charged to 100%

## Enemy Archetypes & Fair Telegraphs (`>= 0.58s`)
All enemy attacks route through `resolveTelegraphSec(..., 'action-survivor')` and display clear visual + audio cues before dealing damage:
1. **Swarm Wisp** (`0.58s` lunge telegraph): Fast flankers that dive toward the Vanguard or Sanctuary Core.
2. **Shielded Sentinel** (`0.68s` ground-slam telegraph): Front-armored bruisers that deflect frontal bolts into chip sparks; break their stance with Blade Slash, flanking, or Overdrive.
3. **Mortar Brute** (`0.85s` landing-zone countdown ring): Heavy siege walkers lobbing glowing mortar shells onto telegraphed impact rings.
4. **Storm Warden (Mini-Boss — Waves 3, 5, 7+)** (`0.82s` lightning strike & plasma volley telegraphs): Floating violet archon with reactive Boss HUD marquee and twin orbiting storm pylons.

## 3-Minute Escalating Wave Arc
- **Wave 1 (0–25s)**: Perimeter rift portals open with Swarm Wisps and a vanguard Shielded Sentinel.
- **Wave 2 (25–55s)**: Siege pressure ramps as Mortar Brutes join Sentinel-Wisp squads.
- **Wave 3 (55–90s)**: **Storm Warden** mini-boss descends with telegraphed lightning chains and escort squads.
- **Wave 4 (90–125s)**: Multi-angle bastion siege with overlapping mortar rings and sentinel phalanxes.
- **Wave 5+ (125s–180s+)**: **Elite Storm Warden** returns with escalating HP, faster wave cadence, and high-multiplier shard bursts.

## 5-Layer Visual Craft & 100% OpenVFX Pipeline
1. **Layer 1**: Deep midnight abyss with parallax obsidian monoliths visible in recessed outer margins.
2. **Layer 2**: Baked `runestone-slate` floor, armored bastion walls, 4 glowing corner pylons, 3D diagonal rune conduits, and Sanctuary Core plinth.
3. **Layer 3**: Soft elliptical ground contact shadows and telegraph hazard indicators.
4. **Layer 4**: Animated Aether Shards, Mend Orbs, 1:1 synced physics projectiles, and multi-part Sanctuary Core.
5. **Layer 5**: Articulated multi-part Vanguard, enemies, Storm Warden boss, and all 12 bound OpenVFX Website API effects (`muzzle.pistol-flash`, `slash.arc`, `impact.hit-spark`, `text.damage-number`, `explosion.blast`, `buff.dash-afterimage-streak`, `impact.fracture-countdown`, `pickup.coin`, `heal.aura`, `lightning.strike`, `shield.bubble`, `portal.swirl`) with tight HDR bloom (`threshold 0.90`, `strength 0.22`).
