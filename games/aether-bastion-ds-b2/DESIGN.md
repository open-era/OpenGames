# Aether Bastion — Design Document

**Slug:** `aether-bastion-ds-b2` · **Genre:** Action Survivor (`action-survivor`) · **Mode:** 2D WebGL2 (`Stage2D`) · **Art:** `neon-cyber` · **Quality:** `polished` · **Target:** `demo`

## Fantasy & Minute-1 Hook

You pilot an **Arcane Vanguard** on a floating runestone-slate bastion suspended over an obsidian void. At its heart pulses the **Sanctuary Core**. Enemy portals tear open along the deck rim; the first **Swarm Wisp** pack drops in within two seconds, you hold the mouse (or Q) to auto-aim arcane bolts, tap Space to carve a blade arc through a cluster, Shift to phase-dash out of a telegraphed lunge, and press E to call down Overdrive lightning while a tracking shield snaps around you.

## World & Framing

- World `960×640`; playable bastion slab is `144..816 × 120..520`, centered on the Sanctuary Core at `(480, 320)`.
- `Stage2D` camera `640×360` (2× at `1280×720`) follows the hero, so the hero renders at `>= 85 px` screen size.
- Five depth layers on both title and gameplay:
  1. Obsidian void + parallax monoliths and drifting void embers.
  2. Baked `runestone-slate` deck, under-deck cyan glow, diagonal rune conduits, four corner pylons, rim trims.
  3. Contact shadows, ground telegraph fills, core plinth.
  4. Pickups, Arcane Vanguard, enemies, Sanctuary Core, projectiles, closing warning rings.
  5. Foreground light motes, blade arcs, OpenVFX, floating combat popups, boss bar.

## Controls

| Action | Input |
| :--- | :--- |
| Move | WASD / Arrows / Left Stick / Touch stick |
| Arcane Bolt (auto-aim fallback) | Mouse Left / Q / Right Trigger |
| Close-Range Blade Slash | Space / Gamepad A |
| Phase Dash (i-frames) | Shift / Gamepad B |
| Overdrive Lightning + Tracking Shield | E / Right-Click / Gamepad X |
| Pause / Settings | Esc / P / HUD buttons |

## Systems

- **Hero:** `100 HP`, `236` move speed, `0.6s` post-hit i-frames. Bolt `13 dmg` every `0.185s`; Slash `34 dmg` in a `92u` cone every `0.82s`; Phase Dash `660` speed, `0.36s` i-frames, `1.3s` cooldown; Overdrive (7s cooldown) strikes up to 5 foes for `44 dmg` and raises a 6s Tracking Shield (50% damage reduction, destroys enemy bolts, orbiting arc zaps for `16 dmg`).
- **Sanctuary Core:** `100 HP`. Enemies hugging the core drain it in pulses; wave-clear restores `+8`, and it slowly regenerates while no enemy is near. Core or hero at 0 ends the run.
- **Enemies** (all attacks telegraphed `>= 0.58s` through `resolveTelegraphSec`):
  - *Swarm Wisp* — fast flanker; `0.62s` ring wind-up then a lunge.
  - *Shielded Sentinel* — ranged fan-bolt caster; `0.74s` aim cone, regenerating frontal shield pool.
  - *Mortar Brute* — lobs `1.5s`-telegraphed blast zones (`0.95s` charge + `0.55s` flight, radius `64`).
  - *Storm Warden* (boss, waves 3 / 5 / 7 / 9) — cycles Nova ring (`0.85s`), triple Storm strikes (`0.8s`), and Summon + radial bolts (`0.7s`); enrages under 50% HP.
- **Wave Arc:** 9 waves × `20s` max (`180s` total), each wave advances early only after `14s` if completely cleared. `4–7` active adds + boss support, 4 bosses total.
- **Economy:** Kill-chain combo multiplier up to `3×`, score popups, mote / heal / surge pickups.
- **VFX (100% OpenVFX):** `muzzle.pistol-flash`, `slash.arc`, `impact.hit-spark`, `text.damage-number` via `stage.vfx.popup`, `explosion.blast`, `buff.dash-afterimage-streak`, `impact.fracture-countdown`, `pickup.coin`, `heal.aura`, `lightning.strike`, `shield.bubble`, `portal.swirl`. Sustained auras use `stage.vfx.track`.
- **Gallery (`?scene=gallery`):** Row 1 studio pedestals for hero, 3 enemies, boss, core, pickups; Row 2 eight OpenVFX pedestals via `stage.vfx.showcase(items, frame.time)`.

## Win / Lose

- **Win:** survive the Storm Warden of Wave 9 and clear the deck → `victory`.
- **Lose:** Vanguard HP reaches 0 or the Sanctuary Core is destroyed → `gameover` (checkpoint-retry restarts the run).
