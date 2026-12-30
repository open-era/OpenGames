# 30-Second Universal Playtest Verifier (`tools/playtest.mjs`)

> **OpenGames is retired: do not use it for new games.** Use [OpenVFX](https://openvfx.ai/llms.txt) for effects and [OpenAssets](https://openvfx.ai/assets/llms.txt) for art, models and sound. This page is kept for reference.

`tools/playtest.mjs` is a **framework-agnostic headless Chromium verifier** that works on **ANY** HTML5 browser game (Vanilla WebGL2, Canvas2D, Three.js, Pixi, etc.) — no `window.__GAME__` hook or proprietary engine required.

## Usage

```sh
# Test a built single-file bundle, game directory, or slug in ~25-30 seconds
node tools/playtest.mjs games/<slug>/dist/index.html --json

# Optional flags:
#   --out <dir>          Custom screenshot output folder (default: <gameDir>/.shots/playtest/)
#   --duration <sec>     Active live input duration in seconds (default: 6)
#   --lang2 <zh|ja|...>  Fallback query param (?lang=...) if no on-screen toggle button exists
#   --allow-network      Permit external HTTP requests (default: strictly blocks & fails on any external call)
```

## What It Checks Automatically (1280×720)

| Check | Requirement |
|---|---|
| **Offline Self-Containment** | `0` external HTTP/HTTPS requests |
| **Runtime Stability** | `0` console errors, `0` uncaught `pageerror`s |
| **Canvas & Real FPS** | Valid `<canvas>`, live hardware WebGL2 FPS (`meanFps`, `p95Ms`, `droppedPct`) under real input |
| **WebAudio** | Instruments `AudioContext` to confirm live running audio |
| **Live Language Toggle** | Clicks on-screen language switcher (`EN`/`中文`/etc.), screenshots lang 2, switches back, and flags **leaked mixed-language HUD strings** |
| **Interactive Playability** | Clicks Start/Play, drives `WASD` + `Space` + `Shift` + `E` + mouse movement & clicks |
| **`Escape` Pause Check** | Presses `Escape` twice. Passes on new pause text in the DOM, or on the picture: a moving scene freezes and then moves again, a still scene changes and then changes back |
| **Persistence** | Reports `localStorage` keys written during session |

## Captured Evidence Screenshots

Inspect all 5 generated PNGs with `Read` before shipping:
1. `01-title.png` — Title screen framing, crest, world select, controls
2. `02-title-lang2.png` — Secondary language localization (when present)
3. `03-play-start.png` — Opening moments of active gameplay
4. `04-play-active.png` — Mid-combat under live input (catches camera disorientation, flat floor carpets, missing VFX!)
5. `05-pause.png` — Pause overlay triggered via `Escape`
