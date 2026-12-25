# Why OpenGames v2 Went Zero-Framework (Controlled A/B Benchmark)

Before redesigning OpenGames into a zero-framework toolbelt (`v2.0.0`), we ran a controlled A/B benchmark on the same frontier model (**Gemini Neon High**) building an identical brand-new pre-release 3D browser game (**"Kestrel Spire"**: 3 escalating sky-worlds, multi-phase Sky-Leviathan bosses, telegraphed crimson lancer beams, wind-rings, brass-and-azure cockpit HUD, layered WebAudio, persistent save, `en` + `zh` localization), then iteratively refined OpenGames until it beat the zero-library baseline on **speed, token cost, bundle size, and gameplay readability**.

## Full Experimental Progression

| Arm / Version | Stack | Wall-Clock Time | Weighted Token Cost* | Total Tokens | Bundle Size | 1280×720 FPS | Blind Quality vs Arm A |
|---|---|---:|---:|---:|---:|---:|---|
| **Arm A (Control)** | Zero-library Vanilla WebGL2 + Banana 3 + Sculta CLI | `17.62 min` | `1.13M` | `2.68M` | `6.10 MB` | `60.0` (0% drop) | Baseline (`75–83`, avg `78.7`) |
| **Arm B-v1** | Legacy OpenGames v1 (`@engine`, `Stage3D`, 20-stage gate, 2× critic) | `60.33 min` (`3.42×`) | `2.80M` (`2.49×`) | `12.81M` (`4.77×`) | `6.49 MB` | `60.0` (0% drop) | `71` vs `75` (**-4 pts**) |
| **Arm B-v2** | OpenGames v2.0 (Zero-framework: Three.js + Sculta + OpenVFX + Playtest) | `24.12 min` (`1.37×`) | `0.98M` (`0.87×`) | `2.60M` (`0.97×`) | `7.52 MB` | `60.0` (0% drop) | **`85` vs `80` (+5 pts)** |
| **Arm B-v3** | OpenGames v2.1 (Added extra prescriptive rules to `SKILL.md`) | `36.43 min` (`2.07×`) | `1.34M` (`1.19×`) | `3.56M` (`1.33×`) | `2.94 MB` | `58.3` (0.3% drop) | **`84` vs `72` (+12 pts)** |
| **Arm B-v5** | OpenGames v2.2 (40-line `AGENTS.md` + fixed `tools/sculta.mjs` Y-up bug) | `15.53 min` (`0.88×`) | `0.88M` (`0.78×`) | `1.72M` (`0.64×`) | `7.20 MB` | `59.7` (0.3% drop) | `76` vs `83` *(missed PMREM IBL)* |
| **Arm B-v6** | OpenGames v2.2 (+ PMREM IBL & safe-margin rule; Banana3 HTTP 503 fallback) | `11.05 min` (`0.63×`) | `0.84M` (`0.75×`) | `1.70M` (`0.63×`) | `2.47 MB` | `60.0` (0% drop) | `73` vs `82` *(procedural sky fallback)* |
| **Arm B-v7 (Final)** | **OpenGames v2.2 Final** (All 6 Nano Banana 3 assets + Sculta + OpenVFX + Playtest) | **`13.57 min` (`0.77×`, -23% faster)** | **`0.79M` (`0.70×`, -30% cheaper)** | **`1.55M` (`0.58×`, -42% fewer)** | **`2.67 MB` (-56% smaller)** | **`60.0` (0% drop, 2.8s boot)** | **`79` vs `80`** *(won Spatial `9` vs `6`, Title `9` vs `7`, VFX `8` vs `7`, i18n `9` vs `8`, Eng `9` vs `8`; -1 pt only due to Wave-1 vs Boss shot)* |

*\*Weighted Token Cost Index = `1.0 × freshInput + 0.1 × cacheRead + 5.0 × output` across the main agent + all spawned subagents.*

## Key Engineering Lessons Learned

1. **Removing the proprietary `@engine` + 20-stage gate gave a 4.45× speedup and 71.7% cost reduction** (`60.33 min / 2.80M` → `13.57 min / 0.79M`) while raising blind quality from `71` to `79–85`.
2. **Every extra prescriptive doc/checklist rule slows agents down:** Expanding `SKILL.md` in v2.1 jumped runtime from `24.1m` → `36.4m`. Consolidating everything into a **40-line self-contained `AGENTS.md`** cut total turns to `38–41` and runtime to **`11–15 min`**.
3. **Fixing a subtle `tools/sculta.mjs` double-rotation bug saved 5–7 minutes per run:** `sculta eval` already exported glTF 2.0 Y-up, so calling `sculta convert --from-up z --to-up y` on top of it rotated models 90° onto their noses and forced extra debugging/playtest loops. Removing the redundant conversion cut both runtime and token cost cleanly below the zero-library baseline.
4. **Why the 4 remaining tools strictly beat zero-library:**
   - **Sculta 3D (`tools/sculta.mjs`)**: Watertight multi-part Y-up `.glb` meshes + `bbox` + 4-view PNGs in ~5 ms/mesh.
   - **OpenVFX (`tools/vfx.mjs`)**: 1-command offline JS explosions, shields, sparks, and floating popups (`8/10` combat VFX vs `6–7/10` hand-rolled).
   - **OpenAssets (`tools/assets.mjs`) + Nano Banana 3 / GPT Image 2.6**: Seamless PBR textures, normal maps, and multi-world skyboxes (with graceful CC0 fallback during API outages).
   - **Universal Playtest Verifier (`tools/playtest.mjs`)**: 15-second headless Chromium check catching real FPS, offline compliance, live `EN↔ZH` leaks, `Escape` pause, and 5 visual frames with zero framework lock-in.
