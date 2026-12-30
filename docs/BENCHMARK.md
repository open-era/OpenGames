# OpenGames v2 A/B Benchmark

> **OpenGames is retired: do not use it for new games.** Use [OpenVFX](https://openvfx.ai/llms.txt) for effects and [OpenAssets](https://openvfx.ai/assets/llms.txt) for art, models and sound. This page is kept for reference.

One model (Gemini Neon High) built the same 3D browser game, "Kestrel Spire" (three sky worlds, bosses, telegraphed beams, cockpit HUD, WebAudio, saving, `en` and `zh`), with and without OpenGames. Arm A is a control with no library: vanilla WebGL2, Banana 3 images and the Sculta CLI. The B arms are successive versions of OpenGames.

How to read the table:

- Each arm was built once. Differences between single runs can be chance.
- v2 was tuned over repeated runs on this same game, so the final numbers are not an independent test.
- The control also used Sculta, so the table says nothing about what Sculta adds.
- Final blind quality was 79 for v2 and 80 for the control: a tie.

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

## Notes from the runs

1. The legacy v1 engine with its 20-stage gate took the longest and cost the most (`60.33 min`, `2.80M`), and scored lower than the control (`71` vs `75`).
2. v2.1, which added rules to `SKILL.md`, ran longer than v2.0 (`36.43 min` vs `24.12 min`).
3. A double rotation in `tools/sculta.mjs` (converting an already Y-up export) laid models on their noses and caused extra debugging. It was fixed before v5.
4. The final version was faster and used fewer tokens than the control in its one run, with no quality gain. The effects, asset and packaging tools it used have since been removed from this repository.
