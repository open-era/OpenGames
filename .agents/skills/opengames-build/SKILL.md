---
name: opengames-build
description: Build and verify flagship 2D/3D browser games directly in Vanilla WebGL2, Canvas2D, or Three.js using Sculta 3D, OpenVFX, Nano Banana 3 / GPT Image 2.6 / OpenAssets, and tools/playtest.mjs.
---

# OpenGames v2 Quick Build & Verify

Follow root `AGENTS.md` directly — it contains the full 4-tool workflow, verified OpenVFX standalone snippet, and Sculta Y-up axis rules.

## Fast Turn Budget (Target ~12–16 min End-to-End)
1. **Turn 1 (Parallel):** Launch all Nano Banana 3 / GPT Image 2.6 image prompts + `node tools/vfx.mjs fetch ...` + write all `.sculta` scripts in one turn.
2. **Turn 2:** Run `node tools/sculta.mjs batch games/<slug> --no-gzip --json`, inspect `.shots/sculta/*.png` + generated images once.
3. **Turns 3–5:** Write clean modular game code (`src/*.js` + `build.mjs`), bundle `games/<slug>/dist/index.html` (100% offline, 0 external URLs), and run `node tools/playtest.mjs games/<slug>/dist/index.html --json`.
4. **Turn 6 (If Needed):** Inspect the 5 `.shots/playtest/*.png` frames, fix any real bugs/framing issues in a single batched pass, rebuild, re-run `playtest.mjs`, and pack with `node tools/pack.mjs games/<slug> --target single,itch --json`.
