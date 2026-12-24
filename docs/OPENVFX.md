# OpenVFX in OpenGames (Website API, MCP & Stage Bridge)

[OpenVFX](https://openvfx.ai/) powers all three OpenGames stages (`Stage2D`, `StageCanvas2D`, `Stage3D`) via its **Website API** (`https://openvfx.ai/api/search`, `https://openvfx.ai/registry/dist/v0/...`) and **MCP Server** (`https://openvfx.ai/mcp`, configured in [`.mcp.json`](../.mcp.json)). Never vendor large effect files into git — bind compact URLs into `games/<slug>/game.json` so `tools/build.mjs` bundles ONLY the requested effects (and deduplicates the runtime automatically).

## 1. One-Command Turn-1 Bootstrap & Binding (Zero Repo Bloat)

**Best practice (single Turn-1 command)**: Read [`docs/QUICKREF.md`](./QUICKREF.md) + this file, then scaffold, clean unused starter render files, bind all OpenVFX effects, AND prewarm `.cache/openvfx/` in ONE command:

```sh
node tools/new-game.mjs <slug> --title "<Title>" --genre-id action-survivor --art neon-cyber --mode 2d --quality polished --target demo --clean --vfx-queries "muzzle flash,sword slash,hit spark,damage number,red explosion,warning telegraph ring,coin pickup,lightning strike,shield bubble,heal aura,dash trail"
```

*(OpenVFX is always auto-bound by `new-game.mjs` using sensible genre defaults even when `--vfx-queries` is omitted.)*

To bind or swap effects on an existing game in ONE batch command (up to 50 queries):

```sh
node tools/vfx.mjs bind <slug> --replace "sword slash" "red explosion" "warning telegraph ring" "coin pickup" "lightning strike" "shield bubble" "heal aura" "dash trail"
```

This single call:
1. Queries `https://openvfx.ai/api/search` (preferring `approved` matches, filtering novelty props, and applying `subjectArchetype`-aware semantic negative filtering derived from `game.json` — e.g. skipping humanoid silhouettes on `vehicle`/`tabletop`/`abstract` games and skipping firearms/blood on `pointer-puzzle`/`non-violent-puzzle`; pass `--archetype <id>` to override),
2. Fetches each matched effect's `use`, `timing`, `duration`, `params`, and `variants` in parallel (so you NEVER need extra `api-info` calls or to read `engine/vfx/core/types.ts`!),
3. Prewarms the runtime and effect dist scripts in gitignored `.cache/openvfx/` and writes ONLY a compact `vfx` URL manifest into `games/<slug>/game.json`!

Alternative commands:
- `node tools/vfx.mjs bind <slug> --ids explosion.blast,slash.arc,impact.fracture-countdown` (bind exact IDs directly)
- `node tools/vfx.mjs api-search "<q1>" "<q2>" --mcp` / `api-info <id> --mcp` (via MCP `find_effects` / `get_effect`)
- `node tools/build.mjs <slug>` (deduplicates `engine/vfx/` against `globalThis.OpenVFX` and automatically prefers the host-scoped slim runtime `openvfx-opengames2d.js` / `openvfx-canvas2d.js` / `openvfx-opengames3d.js` with fallback to `openvfx.js`; pass `--full-runtime` to force full runtime or `--cdn` for external `<script src="https://openvfx.ai/...">` tags)

## 2. Zero-Exploration `StageVfx` TypeScript Cheat Sheet

Do NOT read `engine/vfx/core/types.ts` or `compose.ts` — everything you need is below:

```ts
// Stage creation: `sound: false` when `onAudio` handles SFX; `unit: 24..48` in 2D, `1` in 3D.
// `StageVfx` defaults `feel: false` so VFX never double-stack shake/hitstop on top of `frame.juice` (opt in with `feel: true`).
const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
// Call once after init / asset load to compile shaders & warm VFX pipelines (zero mid-combat stutter):
stage.vfx.prewarm();
stage.warmup?.();

// Play any bound effect or built-in cue AFTER `stage.beginFrame(frame)`:
const h: Handle = stage.vfx.play('explosion.blast', {
  x, y,                 // world coordinates (add `z` in 3D)
  element: 'fire',      // string shorthand: fire|ice|lightning|water|earth|wind|poison|holy|shadow|arcane|nature|blood
  colors: '#00f5ff',    // or ['#00f5ff', '#ff2a85'] or { primary: '#00f5ff', core: '#ffffff' }
  scale: 1.0,           // size multiplier
  rotation: angleRad,   // orientation in radians (e.g. slash or muzzle direction)
  intensity: 1.0,       // 0.2..2.0
  speed: 1.0,           // playback speed
  hold: 1.2,            // finite duration for sustained/looping effects (or call h.stop() manually)
  text: '+50',          // floating label text (for pickup.coin / text.damage-number)
  shake: 0, hitstop: 0, // override built-in feel per play
  params: { sparks: 18 }, // effect-specific numeric params printed by `bind`
});

// Built-in semantic cues (work out of the box):
// hit.light | hit.heavy | hit.crit | bullet.impact | attack.slash | attack.heavy |
// attack.shoot | spell.lightning | explode.small | explode.large | death.enemy |
// pickup.coin | pickup.gem | score.gain | heal | shield.on | spawn.portal | graze | weather.rain
stage.vfx.cue('hit.heavy', { x, y, colors: '#ff2a85' });

// Sequence / Compose: Step fields are FLAT (no nested `options` wrapper!):
stage.vfx.sequence([
  { effect: 'lightning.strike', x: x1, y: y1, element: 'lightning', delay: 0 },
  { effect: 'explosion.blast',  x: x2, y: y2, element: 'arcane',    delay: 0.08, scale: 0.8 },
]);
stage.vfx.compose([
  { effect: 'shield.bubble', x: px, y: py, hold: 1.4, colors: '#00f5ff' },
  { effect: 'explosion.blast', x: px, y: py, scale: 1.1, element: 'lightning' },
]);

// Engine-managed actor-bound sustained tracking (auto starts, calls moveTo(x,y,z) every frame,
// stops when `active` turns false, and clears automatically on run restart or reduced motion):
stage.vfx.track('hero-shield', 'shield.bubble', px, py, hero.shieldActive, {
  z: 0, scale: 0.9, colors: '#00f5ff',
});

// Engine-managed floating combat/score popups (auto per-targetKey throttle, deterministic 0.45s / 32u
// radial+vertical anti-overlap stagger, optional minY HUD clamp, defaults to 'text.damage-number' -> 'pickup.coin'):
stage.vfx.popup('-45', ex, ey - 12, {
  targetKey: enemy.id, throttleSec: 0.11, minY: hudSafeY, scatter: 18, colors: '#ffd166',
});

// Manual sustained handles (check `h.alive` across restarts if not using `track()`):
if (h?.alive) h.moveTo(x, y); // or h.stop() / h.kill()

// ?scene=gallery VFX pedestals (auto-uses duration * 0.52 overlap cadence so short effects like
// 0.18s muzzle flashes & 0.40s slashes/trails are ALWAYS bright & mid-peak at capture time!):
stage.vfx.showcase([
  { effect: 'muzzle.pistol-flash', x: p1.x, y: p1.y, options: { scale: 0.9, colors: '#00f5ff' } },
  { effect: 'slash.arc', x: p2.x - 16, y: p2.y, options: { rotation: -0.25, scale: 0.72, colors: '#00f5ff' } },
  { effect: 'buff.dash-afterimage-streak', x: p3.x + 18, y: p3.y, options: { colors: ['#67e8f9', '#e0f2fe'], intensity: 1.4 } },
  { effect: 'shield.bubble', x: p4.x, y: p4.y, sustained: true, options: { scale: 0.8 } },
], frame.time);

stage.vfx.draw(); // Optional explicit draw call before foreground overlay text; else endFrame() draws it.
```

## 3. Five Golden Rules for Studio-Quality OpenVFX in Games

1. **Always check each bound effect's `use` description** printed by `tools/vfx.mjs bind`: never place a horizontal bar/strip effect on a circular object; use `--replace` with an alt ID if swapping a binding.
2. **Never desync moving physics projectiles**: render every active projectile's body cleanly in `actors.ts` synced 1:1 with `sim`, and use OpenVFX for muzzle flashes, impact bursts, slash arcs, dash trails, and short beam accents.
3. **Always use `stage.vfx.showcase(items, frame.time)` in `?scene=gallery`**: omit `period` so `StageVfx` uses each effect's `duration * 0.52` overlap cadence automatically. Offset forward-sweeping arcs slightly left (`x - 16`, compact `scale`) and trailing streaks slightly right (`x + 18`, bright colors) so every pedestal stays centered and bright!
4. **Use `stage.vfx.popup(...)` for floating combat/score popups**: handles per-`targetKey` throttling (`0.11s` default), deterministic radial/vertical anti-overlap staggering, and `minY` top-HUD clamping automatically (skip duplicate hit numbers on the lethal frame).
5. **Keep `@engine/vfx` imports inside `src/render/` only**: never import `@engine/vfx` inside `src/sim/` or `src/content/`. Use `sound: false` when `onAudio` handles SFX (note: `audio.playTone?.(...)` and `audio.playChord?.(...)` are optional on `AudioDirectorInterface`).
6. **Use `stage.vfx.track(...)` for moving actor auras**: bind sustained effects (`shield.bubble`, `heal.aura`) by actor key so the engine auto-starts, calls `moveTo(x, y, z)` every frame, calls `stop()` when `active` turns false, and cleans up on restarts — never fire-and-forget a static aura at cast coordinates!
7. **Prevent hitstop spam & shader hitches (`feel: false` + `prewarm()`)**: `StageVfx` defaults `feel: false` so VFX never double-stack camera trauma or freeze ticks over `frame.juice` (Stage 11 `realtime` fails if `simFrozenPct > 12%` or `meanTrauma > 0.55`). Call `stage.vfx.prewarm()` and `stage.warmup?.()` at boot to prevent mid-combat compilation hitches.

## 4. Offline Core Verification

```sh
node tools/vfx.mjs list
node tools/vfx.mjs verify
```
