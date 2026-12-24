---
name: opengames-publish
description: Pass the 20-stage OpenGames review and check gate, run multi-scene visual and WebAudio tours, obtain mandatory fresh blind opengames-critic sign-off, and export single-file, Pages, itch.io, portal, or PWA packages.
license: MIT
---

# OpenGames Publish — 20-Stage Gate, Multi-Scene Tour, Blind Critic & Packaging

Use this skill (and `docs/PUBLISH.md`) when completing **`demo`**, **`alpha`**, **`beta`**, or **`pre-release`** (and backwards-compatible **`production`**) milestone gates and exporting standalone or portal distribution packages.

## 1. 20-Stage Mechanical Gate & Review Pack (`review.mjs` / `check.mjs`)

Run the complete mechanical verification and evidence capture suite:

```bash
node tools/gallery.mjs <slug> --json
node tools/audit.mjs <slug> --json
node tools/sim.mjs <slug> --sweep 100 --bot --json
node tools/build.mjs <slug> --json
node tools/review.mjs <slug> --json
```

Confirm all **20 stages** of `check.mjs` (invoked automatically by `review.mjs`) pass cleanly:
1. **`meta` & Milestone Rules**: Valid `game.json` aligned with the chosen milestone (`alpha`: `stage` in `alpha..release`, `>= 2` `dev.tour` stops, 5-seed sweep; `beta`: `stage` in `beta..release`, `>= 3` `dev.tour` stops, `>= 2` locales, `SaveStore` persistence check, 10-seed sweep; `pre-release` / `production`: `stage` in `pre-release|release`, `>= 3` `dev.tour` stops, `>= 2` locales, `0` audit warnings, 20-seed sweep, strict portal listing `description` `80–500` chars & `<= 60` words with zero URLs/emails, `howToPlay` `2–5` steps of `20–200` chars, and `cartridge.lifecycle` hooks). Use `node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> --json` to upgrade metadata and audit readiness gaps.
2. **Code & Determinism (`audit`, `unit`, `sim`, `build`, `size`)**: `<= 900`-LOC domain modules, pure deterministic `src/sim/` & `src/content/`, `tsc --noEmit`, unit tests, deterministic simulation sweep, and reproducible single-file bundle within size budget.
3. **Studio Visual Craft Gates (`gallery-proof`, `gallery-vfx-coverage`, `hero-scale`, `anti-placeholder-and-bloom`, `progression-arc`, `i18n-hud-coverage`)**:
   - `?scene=gallery` renders non-empty studio pedestals (including bright mid-peak OpenVFX pedestals via `stage.vfx.showcase`) into `.shots/gallery.png`.
   - `VisualMetrics` confirms hero screen size `>= 48 px` (`>= 64–96 px` action/platformer) or `focalSubjectSizePx >= 36` for non-avatar `genreProfile`s (`pointer-puzzle`, `tactical-strategy`, `physics-builder`, `narrative-rpg`, `custom`), `rawPrimitiveActors === 0`, `depthLayers >= 5` (`>= 3` for non-avatar `genreProfile`s), `debugGridActive === false`, tight HDR bloom (`bloomThreshold >= 0.88`, `bloomStrength <= 0.26`, `<= 6%` white blowout) OR crisp zero-bloom (`bloomStrength === 0`, allowing up to `45%` bright paper pixels on light-paper art styles across the 36-Axis Matrix), and `bespokeHudMounted === true` with localized HUD strings (`ctx.t`).
   - `tools/build.mjs` automatically deduplicates `engine/vfx/` against `globalThis.OpenVFX` and prefers the host-scoped slim runtime (`openvfx-opengames2d.js` / `canvas2d` / `opengames3d`) for compact offline single-file HTML5 bundles (or `--cdn` for hosted `<script src>` tags).
   - 3-minute stepped progression (`film-3min.png`) demonstrates advancing waves, score, and scene/entity variety.
4. **Browser Runtime Gates (`http-boot`, `file-boot`, `blind-start`, `stepped-play`, `realtime`, `sound`, `gamepad`, `responsive`, `fuzz`, `i18n`)**: Clean HTTP + offline `file://` boot, 1-input start, 60 FPS real-time loop, non-silent/non-clipping WebAudio output, Gamepad start, 4 responsive viewports, 8s input fuzzing + `localStorage` isolation, and all configured locales.

## 2. Multi-Scene & Multi-Language Tour (`node tools/tour.mjs`)

For `alpha`, `beta`, `pre-release`, or `production` games (any multi-scene game with `dev.tour`), execute the automated visual and WebAudio RMS tour across all `dev.tour` stops and `languages`:

```bash
node tools/tour.mjs <slug> --json
```

## 3. Mandatory Fresh Blind Adversarial Critic Sign-Off (`opengames-critic`)

> **HARD GATE — NO EXCEPTIONS FOR `polished` OR `flagship`**:
> Passing the 20 mechanical checks is necessary **but not sufficient**. Before packaging or reporting completion to the user, spawn a **fresh read-only subagent** loaded with `.agents/skills/opengames-critic/SKILL.md` to inspect `games/<slug>/.shots/review/{gallery,title-1280x720,busy-play-1280x720,film-3min,lang-*}.png` against the **12-Point Automatic Rejection Rubric**.
> If the blind critic returns `VERDICT: REJECT`, execute every file-level fix order, re-run `review.mjs`, and re-run a fresh blind critic until `VERDICT: APPROVE` is earned!

## 4. Export & Multi-Target Packaging (`node tools/pack.mjs`)

Once `review.mjs` AND `opengames-critic` both approve, export offline-ready artifacts to `packages-out/<slug>/` or directly into any external target folder via `--out <target-dir>`:

```bash
# Clean standalone single-file HTML export anywhere (ideal when OpenGames is used as a builder):
node tools/pack.mjs <slug> --target single --out <target-dir> --json

# Web, itch.io, portal, and offline PWA distribution packages:
node tools/pack.mjs <slug> --target pages --out <target-dir> --json
node tools/pack.mjs <slug> --target itch --json
node tools/pack.mjs <slug> --target portal --json
node tools/pack.mjs <slug> --target pwa --json
```

| `--target` | Output Format | Best For |
| :--- | :--- | :--- |
| `single` | Self-contained `index.html` (inline JS/CSS + `<script type="application/octet-stream">` assets) | Dropping into an external repo/folder (`--out <dir>`), offline `file://` play, instant sharing |
| `pages` | Static deploy directory (GitHub Pages / Cloudflare Pages / Netlify / Vercel) | Zero-config static hosting under root or sub-paths |
| `itch` | Ready-to-upload HTML5 `.zip` with root `index.html` & relative assets | itch.io browser embeds (desktop + mobile touch) |
| `portal` | Portal-compliant `.zip` + validated `meta.json` + `GameLifecycleHooks` bridge | Open web game directories, Poki, and CrazyGames |
| `pwa` | Installable offline Progressive Web App (manifest + service worker + icons) | Offline mobile/desktop home-screen installation |
