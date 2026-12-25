# OpenGames v2 — Zero-Framework AI Browser Game Studio (`AGENTS.md`)

> **Zero-Framework Rule:** Build directly in **Vanilla WebGL2, Canvas2D, or Three.js** inside `games/<slug>/` and bundle into a 100% offline single-file `games/<slug>/dist/index.html` (0 external CDN calls). Everything you need is on this page — **do NOT read `docs/*.md` or `tools/*.mjs` source files**; start building immediately on Turn 1.

## 1. The 4 Fast Studio Tools (Run Asset Steps in Parallel on Turn 1)

1. **Sculta 3D (`tools/sculta.mjs`):** Multi-part watertight `.glb` models (~5 ms/mesh) + 4-view studio PNGs.
   - Model noses along **`+Y`** and up along **`+Z`** in `.sculta`; `batch` converts automatically to Y-up GLB (`+Y_sculta -> -Z_forward`, `+Z_sculta -> +Y_up`) and prints exact `bbox` sizes.
   - Always use `smooth(35) | unwrap(45)` and named `mat(...)`. Inspect `.shots/sculta/*.png` once with `Read`.
   ```sh
   node tools/sculta.mjs batch games/<slug> --no-gzip --json
   ```
2. **Painted Art, Per-World Skyboxes & Audio:**
   - Launch image generation **in parallel** on Turn 1: **1 distinct seamless 360° equirectangular skybox per world** (never re-tint 1 skybox), 2 seamless PBR textures (environment + actor/hull), and 1 title crest emblem (mask dark backgrounds with 1 line of CSS `mask-image: radial-gradient(...)` or `mix-blend-mode: screen` — never waste time writing PNG alpha-keying scripts).
   - **Antigravity:** Nano Banana 3 (`image-generator`). **Codex:** GPT Image 2.6. **Other agents / CC0 audio & art:** `node tools/assets.mjs search <words> --type <type> --json` & `fetch <id> --out games/<slug>/assets`.
3. **Standalone OpenVFX (`tools/vfx.mjs`):** 1-command offline JS bundle for explosions, hit sparks, shields, and floating damage/combo popups (`https://openvfx.ai/`):
   ```sh
   node tools/vfx.mjs fetch "fire explosion" "shield ripple" "damage number" --host canvas2d --archetype vehicle --out games/<slug>/assets/vfx/openvfx-bundle.js --json
   ```
   Inline `openvfx-bundle.js` into `dist/index.html` and mount on a transparent `<canvas id="vfx-overlay">` over your 2D/3D canvas:
   ```js
   const fx = OpenVFX.createVfx({ effects: OpenVFX.EFFECTS, theme: OpenVFX.neon, yDown: true, sceneImage: false, unit: 64 });
   const bridge = OpenVFX.createCanvas2dBridge();
   fx.play('explosion.cluster', { x: sx, y: sy, element: OpenVFX.fire });
   fx.play('text.damage-number', { x: sx, y: sy - 20, text: '+250' });
   // Each frame: fx.update(Math.min(dt, 0.05)); vfxCtx.clearRect(0, 0, w, h); bridge.draw(vfxCtx, fx);
   ```
   *(Use one-shot burst effects; avoid looping `sustained` effects unless stopped explicitly.)*
4. **Universal 15-Second Playtest Verifier (`tools/playtest.mjs`):**
   ```sh
   node tools/playtest.mjs games/<slug>/dist/index.html --json
   ```
   Open the 5 captured PNGs in `.shots/playtest/` with `Read`. Fix all real visual/runtime defects in **one** batched edit pass, rebuild, and re-run `playtest.mjs` once to confirm `ok: true` (aim for **1–2 playtest runs max**, never burn extra loops on micro-tweaks).

## 2. Non-Negotiable Craft Bar (Get Right on Pass 1)

- **3D Framing, Lighting & Spatial Readability (`1280×720`):** Show true horizon/skybox depth (never a flat floor carpet) and sculpted multi-part landmarks (avoid plain single-cone props). In Three.js, **ALWAYS** bind `scene.environment = pmrem.fromEquirectangular(skyTex).texture` + hemisphere/key/rim lights so metallic Sculta hulls shine brightly and never crush to black. In 3D aerial/chase-cam games, **ALWAYS** render color-coded off-screen directional edge arrows + primary objective pointer clamped strictly inside HUD safe margins (never overlapping corner panels or radar) + tactical radar + gentle arena return boundary. Keep wave/warning/boundary banners in separate vertical slots so they never overlap.
- **Combat & Feel:** Telegraphed attacks (`>= 0.55s` visual + audio wind-up), responsive KB + Mouse/Pointer controls, OpenVFX explosions/popups + hitstop + camera shake, layered WebAudio SFX + adaptive synth soundtrack.
- **Complete UX & Pre-Release Polish:** Unobstructed title vista with floating crest (keep UI along top/bottom so the center 3D scene shines), live-preview world select, controls, high score, audio toggle, instant live language switcher (`EN`/`中文` refreshing 100% of title, HUD, arrows, radar & pause text), **`Escape` pause modal**, and `localStorage` save. For `pre-release`, finish with `node tools/pack.mjs games/<slug> --target single,itch --json`.
- **Kickoff & Scope:** If the prompt specifies the game or `[AUTO]`, start immediately (0 questions). Scopes: `demo` (default slice) | `alpha` | `beta` | `pre-release` (multi-world campaign + bosses + save + i18n + packs).
