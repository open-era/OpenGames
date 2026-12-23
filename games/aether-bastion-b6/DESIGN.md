# Aether Bastion — Game Design Document

## 1. Concept & Minute-1 Hook
**Aether Bastion** is a top-down neon-arcane arena action-survivor set atop a floating obsidian runestone bastion suspended over a starlit chasm. You pilot the **Arcane Vanguard**, defending the central **Sanctuary Core** against escalating waves of cyber-arcane invaders emerging from unstable perimeter rifts.

From second one, the glowing Sanctuary Core anchors the arena while four diagonal cyan rune conduits pulse beneath the bastion deck. Enemies telegraph every strike cleanly (`>= 0.58s` wind-up) before attacking, rewarding rhythmic weaving between **Arcane Bolt** fire, close-range **Blade Slash** cleaves, invulnerable **Phase Dash** dodges, and screen-turning **Overdrive Lightning Storms** paired with a tracking **Aegis Shield**.

## 2. World Framing & 5-Layer Visual Depth (`1280×720`)
- **Playable Bastion Deck**: `144..816 × 120..520` inside a `960×640` world (`camera.zoom ≈ 1.42`, hero bounding box `>= 95px` on screen).
- **Layer 1 — Obsidian Abyss & Parallax Monoliths**: Deep void starfield, chasm currents, and towering parallax runestone monoliths drifting gently around the floating bastion.
- **Layer 2 — Floating Bastion Deck**: Under-deck cyan plasma glow, beveled 3D bastion cliff ledges, midnight-tinted `runestone-slate` procedural surface, diagonal glowing cyan rune conduits, etched sanctuary wards, and 4 sculpted corner obelisk pylons.
- **Layer 3 — Ground Shadows, Telegraphs & Pickups**: Contact shadows under every actor, crisp crimson/amber enemy attack telegraphs (`impact.fracture-countdown` + directional cues), warm gold Aether Shards (`#ffd84a`) and emerald Mend Orbs (`#34d399`).
- **Layer 4 — Articulated Actors & Live 1:1 Projectiles**: Multi-part `gouache`/`gloss`-lit Arcane Vanguard, Sanctuary Core, Swarm Wisps, Shielded Sentinels, 4-legged Mortar Brutes, and the Storm Warden boss, plus live 1:1 plasma bolts and arcing mortar shells.
- **Layer 5 — OpenVFX & Atmosphere**: 100% OpenVFX combat effects (`muzzle.pistol-flash`, `slash.arc`, `impact.hit-spark`, `explosion.blast`, `buff.dash-afterimage-streak`, `impact.fracture-countdown`, `pickup.coin`, `lightning.strike`, `portal.swirl`, tracked `shield.bubble` & `heal.aura`, and engine-managed `stage.vfx.popup` numbers) with tight HDR bloom (`threshold: 0.90`, `intensity: 0.22`).

## 3. Controls & Combat Mechanics
- **Move**: `WASD` / Arrow Keys / Left Stick / Touch Pad.
- **Aim & Primary Arcane Bolt**: Mouse Aim + Left Click / `Space` (smart auto-aim fallback when using keyboard-only).
- **Close-Range Blade Slash (`Q` / `F`)**: Wide 145° cyan energy cleave (`98u` reach) that bypasses Sentinel front shields, knocks back swarmers, and erases nearby enemy bolts.
- **Phase Dash (`Shift`)**: High-speed directional blink (`0.34s` i-frames, `1.8s` cooldown) leaving a glowing afterimage wake.
- **Overdrive Storm & Aegis (`E` / Right Click)**: At 100% Storm charge, unleashes chained lightning strikes onto up to 5 high-priority threats, clears surrounding projectiles, and activates a `4.5s` tracking Aegis Shield on the Vanguard (also granting Core damage reduction).
- **80/125 Fair Hitboxes**: Player hurtbox uses `0.80×` visual radius while player projectiles/cleaves use `1.25×` target radius.

## 4. Enemy Roster & Telegraphed Patterns (`>= 0.58s`)
- **Swarm Wisp** *(Crimson)*: Fast flanker that locks on and telegraphs a `0.60s` crimson lunge before dashing.
- **Shielded Sentinel** *(Gunmetal + Gold Shield)*: Armored vanguard whose front golden shield mitigates 60% of frontal bolt damage (vulnerable to flanking, Blade Slash, and Overdrive Lightning); telegraphs a `0.68s` twin-lance burst.
- **Mortar Brute** *(Bronze-Orange 4-Legged Walker)*: Heavy siege unit that plants its legs and projects a `0.85s` fracture countdown telegraph ring before landing an explosive mortar shell.
- **Storm Warden** *(Violet-Gold Archon Boss — Waves 3, 5, 7, 9, 11+)*: High-HP floating boss with reactive HUD health bar, alternating `0.72s` radial arcane barrages and `0.90s` multi-zone rift bombardments.

## 5. Escalation, Win/Lose & Audio
- **3-Minute Escalating Wave Arc**: Continuous waves (1→11+) with 4–7+ active foes, perimeter rift portals, combo multiplier scaling, and gold/emerald pickups.
- **Fail State**: Vanguard HP reaches `0` OR Sanctuary Core HP reaches `0`.
- **Layered WebAudio (`onAudio`)**: Adaptive `synthwave-pulse` music scaling with combat threat, plus crisp layered SFX and harmonic accents for bolts, slashes, dashes, lightning storms, shield impacts, pickups, and wave clears.
