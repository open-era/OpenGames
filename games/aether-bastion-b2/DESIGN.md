# Aether Bastion — Studio Design Document

## 1. Core Concept & Minute-1 Hook
**Aether Bastion** is a 2D WebGL2 (`Stage2D`) neon-arcane top-down arena action-survivor game. You pilot an articulated **Aether Vanguard** defending a luminous **Sanctuary Core** atop an elevated runestone-slate bastion suspended above a cyber-arcane abyss. Within the first 5 seconds, portals open along the bastion perimeter, releasing waves of arcane constructs while you weave between telegraphed strikes, fire twin runic bolts, cleave shielded foes up close with a crescent energy blade, phase-dash through hazard rings, and unleash chained **Overdrive Lightning & Aegis Shield** pulses.

## 2. Controls & Core Verbs
- **Move**: `WASD` / `Arrow Keys` / Left Stick (snappy arcade velocity with tight acceleration).
- **Aim & Primary Attack**: Mouse pointer + Left Click / `Space` / auto-aim fallback when keyboard-only.
  - **Arcane Bolt** (medium/long range): Rapid glowing runic bolts (rendered 1:1 with simulation physics) with OpenVFX muzzle flash (`muzzle.pistol-flash`) and impact sparks (`impact.hit-spark`).
  - **Blade Slash** (auto-triggers at close range `<= 78u` or on `Q`/`F`): Wide `135°` melee crescent (`slash.arc`) that deals heavy damage and **shatters Shielded Sentinel barriers** with bonus stagger and critical hits.
- **Phase Dash**: `Shift` / `C` — burst evade granting `0.24s` invulnerability frames (`1.15s` cooldown) with `buff.dash-afterimage-streak` afterimage trail.
- **Overdrive Pulse**: `E` / Right Click (when energy reaches 100%) — wraps the Vanguard in a sustained `shield.bubble` aura (`2.4s`), mends core integrity, and calls down a chained sequence of `lightning.strike` bolts onto priority hostiles.

## 3. Enemy Archetypes, Bosses & Fair Telegraphs (`>= 0.55s`)
Every hostile attack uses an unmistakable `>= 0.55s` visual + audio wind-up and player-favoring 80/125 hitboxes:
1. **Swarm Wisp** (`wisp`): Agile obsidian-and-magenta skimmer. Charges for `0.60s` with a crimson lock-on ring before lunging.
2. **Shielded Sentinel** (`sentinel`): Heavy armored knight carrying a frontal amber hardlight Aegis (`75%` ranged bolt mitigation). Vulnerable to close-range **Blade Slash** (shatters shield for `3.0s` + stun). Wind-up bash telegraph: `0.65s`.
3. **Mortar Brute** (`brute`): Quad-legged siege construct with a dorsal plasma mortar. Places an `0.85s` ground warning zone (`impact.fracture-countdown`) before landing an explosive shell.
4. **Storm Warden** (`warden`, Mini-Boss on Waves 3, 5, 7+): Towering levitating archon flanked by orbiting lightning pylons. Alternates between `0.85s` triple storm-ring strikes (`impact.fracture-countdown`) and `0.70s` telegraphed radial arcane barrages.

## 4. Escalating 3-Minute Wave Arc
- **Wave 1 (0:00–0:24)**: Swarm Wisps + first Shielded Sentinel (`4–6` active hostiles).
- **Wave 2 (0:24–0:52)**: Wisps + Sentinels + Mortar Brute artillery pressure (`5–7` active).
- **Wave 3 (0:52–1:28)**: **Storm Warden Boss** + escort pack (`6–8` active).
- **Wave 4 (1:28–2:00)**: Multi-Brute siege + flanking Sentinel/Wisp squads.
- **Wave 5 (2:00–2:36)**: **Storm Warden Mk.II** + elite escort.
- **Wave 6+ (2:36+)**: Escalating bastion endurance waves with denser squads and faster tempo.

## 5. Visual Architecture (`>= 5` Depth Layers, Tight Bloom)
- **Layer 1**: Deep midnight abyss backdrop + dual-parallax monolith pillars and floating neon conduit bridges visible through recessed arena margins.
- **Layer 2**: Midnight-tinted `bakeTerrain('runestone-slate')` beveled bastion platform with diagonal arcane rune conduits linking 4 glowing corner pylons to concentric Sanctuary Core rings.
- **Layer 3**: Soft elliptical ground contact shadows & active telegraph/portal ground rings.
- **Layer 4**: Sanctuary Core crystal plinth, animated baked-atlas Aether Shards & Mend Orbs, and 1:1 synced projectiles.
- **Layer 5**: Multi-part (`7–14` parts) `gouache`/`gloss` articulated rigs (Vanguard hero `~76px` at `1280×720`) + OpenVFX layer (`stage.vfx`).
- **Lighting & Bloom**: Tight HDR bloom (`bloomThreshold: 0.90`, `bloomStrength: 0.22`) preserving razor-sharp dark ink silhouettes and crisp neon emissive accents.

## 6. OpenVFX 8-Category Manifest (Zero Manual Particle Pools)
1. **Muzzle Flash**: `muzzle.pistol-flash`
2. **Blade Slash Arc**: `slash.arc`
3. **Hit Sparks & Floating Popups**: `impact.hit-spark` + `text.damage-number` (staggered & deduplicated on lethal hits)
4. **Death Explosion Blast**: `explosion.blast`
5. **Dash Afterimage Trail**: `buff.dash-afterimage-streak`
6. **Warning Telegraph Ring**: `impact.fracture-countdown`
7. **Pickup Burst & Heal Aura**: `pickup.coin` + `heal.aura`
8. **Overdrive Lightning & Shield**: `lightning.strike` + `shield.bubble` (plus `portal.swirl` for wave spawn portals)
