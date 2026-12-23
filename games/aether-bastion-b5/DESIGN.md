# Aether Bastion — Design Document

## 1. High Concept & Core Loop
**Aether Bastion** is a 2D WebGL2 (`Stage2D`) neon-arcane top-down arena action-survivor game. You pilot the **Arcane Vanguard**, defending a radiant **Sanctuary Core** suspended at the center of a floating midnight-slate runestone bastion above an obsidian abyss.

- **Minute-1 Hook**: Immediate twin-stick/mouse-aim Arcane Bolt volley + sweeping close-quarters **Blade Slash**, invulnerable **Phase Dash**, and **Overdrive Storm** (chained sky lightning + tracking Aegis Shield).
- **Escalating 3-Minute Arc**: Waves 1–10+ escalate from crimson Swarm Wisps to gold-shielded Sentinels, 4-legged bronze Mortar Brutes firing telegraphed fracture bombardments, and violet **Storm Warden** mini-bosses on Waves 3, 5, 7, 9+.
- **Win / Lose Rules**: Survive and rack up wave/combo score; defeat occurs if either the Vanguard's HP or the Sanctuary Core's integrity reaches 0.

## 2. Visual Direction & 5-Layer Depth
- **Art Style**: `neon-cyber` with midnight-tinted `runestone-slate` stone deck (`144..816 × 120..520` inside a `960×640` world), crisp warm-gold Aether Shards (`#ffd84a`) and emerald Mend Orbs (`#34d399`) contrasting cyan conduit lines.
- **Tight HDR Bloom**: `bloomThreshold: 0.90`, `bloomIntensity: 0.22`.
- **5 Depth Layers** (rendered on both Title and Playing scenes):
  1. Obsidian abyss gradient + parallax monolith spires & floating runic shards.
  2. Under-deck cyan energy plinth glow + cast drop shadows.
  3. Runestone bastion deck (`bakeTerrain('runestone-slate')`), beveled perimeter stonework, diagonal 3D rune conduits, corner pylons, and Sanctuary dais.
  4. Articulated multi-part (`8–12` parts) `gouache`/`gloss` actors (Vanguard, Core, 3 enemy archetypes + Boss, live projectiles, pickups) with grounded contact shadows (`heroScreenSizePx >= 90px`).
  5. OpenVFX combat layer (12 bound Website API effects via `StageVfx`) + floating banners & foreground vignettes.

## 3. Controls & Fairness
- **Move**: `WASD` / Arrow Keys / Gamepad Left Stick / Virtual Stick
- **Aim & Arcane Bolt**: Mouse Pointer + Left Click / `Space` (auto-aims nearest threat on keyboard)
- **Blade Slash**: `Q` / `J` (wide 125° cleave, shatters Sentinel front guard; also auto-cleaves on close-range fire)
- **Phase Dash**: `Shift` (invulnerable dash with afterimage streak)
- **Overdrive Storm**: `E` / Right Click (chains 3 lightning strikes + activates tracking Aegis Shield)
- **Telegraphs**: Every enemy strike, mortar landing ring, and boss slam uses `resolveTelegraphSec` with a `>= 0.58s` floor.
