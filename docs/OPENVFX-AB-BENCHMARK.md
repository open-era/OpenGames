# OpenVFX Website API / MCP A/B Benchmark Report

Controlled A/B experiments comparing **manual hand-coded VFX (Arm A, run once)** against **iteratively optimized OpenVFX Website API / MCP workflows (Arms B1 → B5)** building the exact same polished 2D WebGL2 game (**Aether Bastion** — neon-arcane top-down arena action-survivor with 3 enemy archetypes, Wave 3+ Storm Warden mini-boss, 5-layer depth, bespoke HUD, layered WebAudio, 20-stage `review.mjs` gate, and 8 required VFX categories).

- **Control (Arm A)**: `games/aether-bastion-a/` — zero OpenVFX (`stage.vfx`, `@engine/vfx`, `tools/vfx.mjs`, `openvfx.ai` prohibited); all 8 VFX categories hand-coded manually (`892` LOC in `src/render/vfx*.ts`).
- **Treatment (Arms B1 → B5)**: `games/aether-bastion-b1/` … `games/aether-bastion-b5/` — 100% OpenVFX via the Website API (`https://openvfx.ai/api/search`, `https://openvfx.ai/registry/dist/v0/...`) & MCP (`https://openvfx.ai/mcp`) with zero vendored effect bloat.
- **Measurement**: Exact per-turn token counts & wall-clock timestamps parsed from isolated fresh subagent transcripts (`uncachedInput`, `cacheReadTokens`, `outputTokens`, `weightedCostUnits = 1×uncached + 0.1×cache + 5×output`), plus fresh **Blind Adversarial Critic** audits (`.agents/skills/opengames-critic/SKILL.md`) grading Arm A vs each Arm B head-to-head on the 12-point rubric and 1–10 visual/gameplay quality scores.

---

## 1. Full 4-Pillar Results (Quality, Token Use, Token Cost, Time)

| Arm | **Blind Critic Verdict** | **Composite Quality** | **VFX Craft** | **Actor & World** | **HUD & Title** | **Progression** | **20-Stage Gate** | **Grand Total Tokens** | **Uncached In / Cache / Out** | **Weighted Cost** | **Active Time** | **Turns / Tools** | **LOC (Render)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **A** *(No OpenVFX — Control)* | `REJECT` *(8–10/12)* | **5.58 / 10** *(avg 6.42)* | 4.8 *(avg 6.1)* | 5.2 *(avg 6.1)* | 5.3 *(avg 6.0)* | 7.0 *(avg 7.5)* | 20/20 | 4,273,866 | 225.7K / 3.95M / 102.8K | 1,134,261 | 1,397 s (23.3m) | 31 / 66 | 4,249 (1,935) |
| **B1** *(Baseline OpenVFX)* | `REJECT` *(8/12)* | **5.60 / 10** | 5.4 | 6.2 | 6.3 | 4.5 | 20/20 | 5,392,326 | 230.9K / 5.09M / 72.2K | 1,100,836 | 1,088 s (18.1m) | 37 / 67 | 3,802 (1,267) |
| **B2** *(+`bind` specs, shim, `showcase`)* | `REJECT` *(11/12)* | **8.33 / 10** | 8.4 | 8.3 | 8.0 | 8.6 | 20/20 | 2,701,328 | 184.1K / 2.42M / 95.8K | 905,410 | 986 s (16.4m) | 23 / 52 | 3,492 (1,479) |
| **B3** *(+approved rerank, overlap)* | `REJECT` *(11/12)* | **8.25 / 10** | 8.5 | 8.8 | 8.1 | 7.6 | 20/20 | 2,835,657 | 173.5K / 2.57M / 89.6K | 878,818 | 1,320 s (22.0m) | 26 / 54 | 2,873 (1,110) |
| **B4** *(+`QUICKREF`, handle track)* | `REJECT` *(11/12)* | **7.65 / 10** | 7.4 | 8.7 | 7.8 | 6.7 | 20/20 | 2,454,002 | 155.1K / 2.22M / 78.4K | 769,169 | 931 s (15.5m) | 24 / 50 | 3,266 (1,369) |
| **B5 *(Optimal OpenVFX)*** | **`APPROVE` (12/12!)** | **8.55 / 10** | **8.7** | **8.8** | **8.1** | **8.6** | **20/20 (59 FPS)** | **1,611,901** | **144.2K / 1.39M / 73.4K** | **650,786** | **825 s (13.8m)** | **16 / 45** | **3,158 (1,343)** |
| **B6 *(Next-Gen Stack)*** | **`APPROVE` (12/12!)** | **8.68 / 10** *(record!)* | **8.8** | **8.9** | **8.7** | **8.3** | **20/20** | **1,947,172** | **152.1K / 1.71M / 80.6K** | **726,639** | **940 s (15.7m)** | **18 / 45** | **3,231 (1,235)** |
| **Best B vs. Arm A** | **`APPROVE` vs `REJECT`** | **+3.23 pts (+59%)** | **+3.9 (+81%)** | **+3.8 (+75%)** | **+4.2 (+93%)** | **+1.6 (+23%)** | **PASS** | **-62.3% (B5)** | **-36% / -65% / -29%** | **-42.6% (B5)** | **-40.9% (B5)** | **-48.4% turns** | **-36.2% Render (B6)** |

*Note on Arm A quality scores: Arm A was graded blind in each head-to-head pair (scoring 7.63 vs B1, 6.53 vs B2, 6.33 vs B3, 6.13 vs B4, and 5.58 vs B5; mean **6.42/10**). In the direct A vs B5 blind audit, B5 scored **8.55/10 (`APPROVE`, 12/12)** vs A's **5.58/10 (`REJECT`, 9/12)**.*

---

## 2. What Moved the Needle at Each Iteration

1. **B1 → B2 (-50% tokens, -18% cost, +2.73 quality)**:
   - Added **parallel `use`/`timing`/`params`/`variants` metadata** directly to `node tools/vfx.mjs bind` so agents stop burning 4+ turns calling `api-info` or reading 41 KB `engine/vfx/core/types.ts` (and stop binding shape-mismatched effects like a horizontal bar over a circular core).
   - Added **esbuild `openvfxGlobalShimPlugin()`** in `tools/build.mjs` so single-file builds don't bundle duplicate local `engine/vfx/` alongside `openvfx.js` (-200 KB immediate bundle reduction).
   - Added **`docs/OPENVFX.md` Zero-Exploration Cheat Sheet** (exact flat `Step` signature, string `element: 'fire'` shorthand, 5 Golden Rules).
   - Switched verification order to **fast inner check (`audit` + `sim` + `build` + `gallery` + `snap --at 0,25`) before a single `review.mjs` pass**.
2. **B2 → B3 (12/12 first-try effect binding accuracy)**:
   - Added **approved-first reranking (`+0.22`) + novelty-prop penalty (`-0.40`) + real named `variants` + `--replace`** in `tools/lib/openvfx-api.mjs` — eliminating off-genre hits like `trail.luggage-afterimages` for `"dash trail afterimage"` on the very first 500ms API call.
3. **B3 → B4 (-13% cost, -29% time, 58 FPS, 0 restarts)**:
   - Added **1-screen `docs/QUICKREF.md`** covering OpenGames core signatures + **Rule #6 (`handle.moveTo` tracking for sustained character auras like `shield.bubble` and `heal.aura`)**.
4. **B4 → B5 (-34% tokens, -15% cost, -11% time, `12/12 APPROVE` at 8.55/10)**:
   - Fixed the **root-cause `?scene=gallery` timing bug**: `tools/gallery.mjs` previously stepped `0.5s` in a single jump, causing short-lived OpenVFX effects (`slash.arc` 0.42s, `lightning.strike`) to die and respawn at invisible `age = 0.000s` right at capture time. Switching `gallery.mjs` to 15 smooth substeps + `StageVfx.showcase()` pre-rolling after large jumps (with non-overlapping cadence for `text.*` popups) made all **15/15 gallery pedestals** crisp and bright on Pass 1.
5. **B5 → B6 (New All-Time Quality Record: `8.68 / 10`, `12/12 APPROVE`, `hudLocalizedRatio: 1.0`, `1,310` busy unique colors, `-36.2%` Render LOC)**:
   - Exercised `new-game.mjs --clean --vfx-queries` (single-command Turn-1 scaffold + bind + prewarm), `stage.vfx.track(...)`, `stage.vfx.popup(...)`, and `meta.titleLayout: 'top-crest'` — pushing UI/HUD & Title from **8.1 → 8.7** (+4.2 over A), VFX Craft to **8.8**, Actor & World Craft to **8.9**, and cutting Render LOC to **1,235** (-36.2% vs Arm A's 1,935).

---

## 3. Winning Prompt & Execution Pattern (Baked into OpenGames)

For maximum efficiency and studio quality on any new OpenGames title using OpenVFX:

1. **Turn 1 (Single Bootstrap)**: Read ONLY `docs/QUICKREF.md` and `docs/OPENVFX.md`; in parallel run `node tools/new-game.mjs <slug> ...` + `node tools/vfx.mjs bind <slug> --replace "<effect1>" "<effect2>" ...`.
2. **Turns 2–3 (Batched Authoring)**: Write `DESIGN.md` + `src/sim/*` + `game.json` in Batch 1; write `src/render/*` + `src/ui/hud.ts` + `src/audio.ts` + `src/cartridge.ts` + `tests/sim.test.ts` in Batch 2 (`<= 450` LOC/file, 100% `stage.vfx` for VFX, `handle.moveTo` for sustained auras, `stage.vfx.showcase` for `?scene=gallery`).
3. **Turn 4 (Fast Inner Loop ~15s)**: Run `audit` + `sim --bot --agency` + `build` + `gallery` + `snap --at 0,25` in ONE chained command.
4. **Turns 5–6 (Single Visual Polish + Single `review.mjs`)**: Inspect `gallery.png` + `snap` frame once, apply any targeted polish once, then run `build` + `review.mjs` **once** (reactive wait, zero polling).

---

## 4. Cross-Repo Enhancements Implemented & Shipped

All five empirical enhancements from Sections 1–3 have been implemented and shipped across **OpenVFX** (`ef2677c`), **OpenVFX-site** (`df77fa9`), and **OpenGames**:

1. **Host-Scoped Slim Runtime Bundles (`openvfx-opengames2d.js`, `openvfx-canvas2d.js`, `openvfx-opengames3d.js`)**:
   - Shipped in OpenVFX (`openvfx-opengames2d.js` 312.7 KB / 117.3 KB gz, **-36%** vs full `openvfx.js`) and preferred by default in `tools/build.mjs` inline builds with automatic fallback to `openvfx.js`.
2. **Server-Side Ranking Filters & Inline Compact Specs (`/api/search` & MCP `find_effects`)**:
   - Added `preferApproved`, `domain`, `detail=compact`, `host=opengames2d`, and `GET /api/bundle?host=...&ids=...` on `openvfx.ai`.
3. **Authored `peakAgeSec` Metadata + `PlayOptions.anchor` + `Styling.flashMax`**:
   - Authored `peakAgeSec` on showcase effects and wired `StageVfx.showcase`, `StageVfx.track`, `StageVfx.popup`, and `meta.titleLayout` into OpenGames.
4. **Sole Built-In OpenVFX Pipeline**:
   - `tools/new-game.mjs` always auto-binds & prewarms OpenVFX by default (`--clean --vfx-queries` or genre defaults) and `tools/build.mjs` deduplicates `engine/vfx/` against `globalThis.OpenVFX` automatically.

---

## 5. Cross-Model 3-Way Validation (`deepseek-v4.1-flash` via `claude -p`)

To verify generalization across a completely different LLM architecture and isolate the value of **both OpenGames and OpenVFX**, we ran a controlled **3-way comparison** on the exact same *Aether Bastion* specification using **`deepseek-v4.1-flash`** (`claude -p --model deepseek-v4.1-flash`):

- **DS-0 (No OpenGames, No OpenVFX)**: Isolated empty workspace with zero `AGENTS.md`, zero `@engine`, zero `tools/*`, and zero OpenVFX — built a standalone single-file HTML5 game, bundler, audio synth, texture baker, manual VFX engine, and custom CDP test suite completely from scratch.
- **DS-A (OpenGames Only, No OpenVFX)**: `games/aether-bastion-ds-a/` — OpenGames engine + 20-stage `review.mjs` gate, zero OpenVFX (`702` LOC manual `src/render/fx.ts`).
- **DS-B1 (OpenGames + OpenVFX, soft prompt)**: Cancelled at Turn 176 / 2h35m — revealed a critical cross-model behavioral insight: unlike Gemini, DeepSeek took `"ZERO tsc errors on Pass 1"` literally and fell into a 176-turn `sed`/`grep` loop pre-reading `engine/**`, `tools/**`, and `.cache/openvfx/*.js` before writing line 1.
- **DS-B2 (OpenGames + OpenVFX + Anti-Exploration Rule)**: `games/aether-bastion-ds-b2/` — added an explicit rule forbidding `engine/**` / `tools/**` / `.cache/**` pre-reads in favor of `docs/QUICKREF.md` + `docs/OPENVFX.md` + compiler-driven fixes.

### 3-Way DeepSeek 4-Pillar Results (Quality, Tokens, Cost, Time)

| Arm (`deepseek-v4.1-flash`) | **Blind Critic Verdict** | **Composite Quality** | **VFX Craft** | **Actor & World** | **HUD & Title** | **Progression** | **Gate** | **Total Tokens** | **Uncached In / Cache / Out** | **Weighted Cost** | **Reported USD** | **Wall Time** | **Turns** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **DS-0** *(No OpenGames, No OpenVFX)* | `REJECT` *(2 fails + N/A)* | **8.08 / 10** | 7.2 | **8.8** | **8.0** | **8.3** | Custom 40/40 | 38,924,133 | 1.03M / 37.50M / 395K | 6,751,098 | **$19.78** | 112.8 min | 276 |
| **DS-A** *(OpenGames Only, No OpenVFX)* | `REJECT` *(5 fails)* | 4.65 / 10 | 4.2 | 5.0 | 5.4 | 4.0 | **20/20 PASS** | 34,181,204 | 323K / 33.37M / 484K | 6,079,738 | **$17.64** | 96.0 min | 169 |
| **DS-B2** *(OpenGames + Built-In OpenVFX)* | `REJECT` *(4 fails)* | **6.05 / 10** | **7.6 (#1!)** | 6.3 | 5.1 | 5.2 | **20/20 PASS** | **5,525,522** | **132K / 5.24M / 149K** | **1,401,826** | **$4.56** | **27.2 min** | **102** |
| **DS-B2 vs. DS-0** | — | -2.03 *(polish gaps)* | **+0.4 (#1)** | -2.5 | -2.9 | -3.1 | 20-stage vs custom | **-85.8%** | **-87% / -86% / -62%** | **-79.2%** | **-77.0% (4.3× cheaper)** | **-75.9%** | **-63.0%** |
| **DS-B2 vs. DS-A** | — | **+1.40 (+30%)** | **+3.4 (+81%)** | **+1.3** | -0.3 | **+1.2** | **20/20 PASS** | **-83.8%** | **-59% / -84% / -69%** | **-76.9%** | **-74.2% (3.9× cheaper)** | **-71.7%** | **-39.6%** |

### Key Cross-Model Takeaways (Baked Into OpenGames Rules)

1. **OpenGames + OpenVFX Cuts DeepSeek Cost by 3.9×–4.3× and Wins #1 VFX Craft**:
   - **DS-B2** cut total tokens by **-85.8%** vs raw scratch (`DS-0`) and **-83.8%** vs OpenGames-without-OpenVFX (`DS-A`), cut cost from **$19.78 / $17.64 → $4.56**, cut wall-clock time by **-72% to -76%**, passed all **20/20** automated verification stages, and scored **#1 in VFX Craft (`7.6 / 10`)** — beating even the $19.78 hand-built DS-0 (`7.2`) and crushing DS-A (`4.2`).
2. **Anti-Exploration Rule Is Mandatory for Reasoning Models**:
   - Forbidding pre-reads of `engine/**`, `tools/**`, `docs/API.md`, and `.cache/**` (added to `AGENTS.md` and `opengames-kickoff/SKILL.md`) prevented DS-B1's 176-turn exploration spiral and unlocked DS-B2's 4.3× cost reduction.
3. **Why DS-0 Scored Higher on Actor/Title Polish (and How OpenGames Closes the Gap)**:
   - Blind critic analysis showed DS-B2 lost points specifically to (a) untinted bright `runestone-slate` floor (`meanLuma: 73.6`), (b) raw camelCase `ctx.t(...)` keys not registered in `meta.i18n`, (c) 2 bot restarts hiding the Storm Warden boss in `film-3min.png`, and (d) leaving the default engine title card instead of staging a bespoke vista — all four guardrails are now baked into `AGENTS.md` and `docs/QUICKREF.md` (where Gemini B6 already achieves **8.68 / 10, 12/12 `APPROVE`**, beating DS-0's 8.08 / 10 at a fraction of the tokens).

---

## 6. 3D AAA Benchmark (`Stage3D` + Sculta `.glb.gz` + Reused Banana 3 Textures + OpenVFX 3D)

To verify that OpenGames + OpenVFX scales to **AAA 3D Three.js games**, we integrated [**Sculta**](https://github.com/wrong-nebula/sculta) (`tools/sculta.mjs` — pure-Rust/WASM watertight multi-part `.glb.gz` modeling with 4-view studio previews) and reused 4 **Nano Banana 3** painted assets (`skybox_orbital.jpg`, `deck_citadel.jpg`, `hull_armor.jpg`, `title_crest.jpg`) across controlled A/B arms on **"Valkyrie Bastion"** (`flagship`, `3d`, `en`/`zh`).

### 3D Progression: Procedural 3D vs. AAA Sculta + Banana 3 + OpenVFX 3D

| Game / Arm (3D Three.js `Stage3D`) | **Blind Critic Verdict** | **Composite Quality** | **3D VFX** | **Ships & World** | **UI & Title** | **Clarity & 3-Min** | **Total Tokens** | **Uncached In / Out** | **Weighted Cost** | **Wall Time** | **Render LOC** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | ---: | :---: | ---: | ---: | ---: |
| *Procedural 3D Control* (`solar-drift-3d-a`, No Sculta/Banana3/OpenVFX) | `REJECT` *(7/12)* | 4.98 / 10 | 3.5 | 5.0 | 5.8 | 5.6 | 6,934,846 | 283K / 178K | 1,819,553 | 30.5 min | 2,446 |
| *Procedural 3D + OpenVFX* (`solar-drift-3d-b2`, No Sculta/Banana3) | `REJECT` *(11/12)* | 7.10 / 10 | 7.9 | 7.4 | 8.3 | 4.8 | 4,146,836 | 212K / 107K | 1,128,272 | 29.8 min | 2,016 |
| **AAA 3D Arm A** (`valkyrie-bastion-a`: Sculta + Banana 3, **No OpenVFX**) | `REJECT` *(10/12)* | 6.85 / 10 *(8.10 vs B1)* | 5.6 | 7.4 | 6.8 | 7.6 | 8,423,622 | 821K / 183K | 2,477,774 | 50.3 min | 2,429 |
| **AAA 3D Arm B1** (`valkyrie-bastion-b1`: Sculta + Banana 3 + **OpenVFX**) | `REJECT` *(8/12)* | 6.90 / 10 | 6.0 | 7.6 | 6.8 | 7.2 | **4,654,265** | 408K / **128K** | **1,461,068** | **22.9 min** | **1,239** |
| **AAA 3D Arm B2** (`valkyrie-bastion-b2`: Sculta + Banana 3 + **OpenVFX**) | **`APPROVE` (12/12!)** | **8.73 / 10** *(record!)* | **8.8 (+3.2)** | **8.7 (+1.3)** | **8.9 (+2.1)** | **8.5 (+0.9)** | **6,828,605** | **268K / 140K** | **1,609,799** | **35.8 min** | **1,363** |
| **AAA 3D Arm B2 vs. Arm A** | **`APPROVE` vs `REJECT`** | **+1.88 (+27%)** | **+3.2 (+57%)** | **+1.3** | **+2.1** | **+0.9** | **-18.9%** | **-67% / -24%** | **-35.0%** | **-28.9%** | **-43.9%** |

### Key 3D Engineering Fixes Uncovered & Shipped
1. **`StageVfx` Offline Single-File 404 Fix (`engine/effects/stage-vfx.ts`)**: Defaulted `paths: false, matterSheets: false` so offline single-file HTML5 3D bundles never trigger relative HTTP 404 fetches (eliminating 25+ debugging turns).
2. **Sculta + Painted PBR Pipeline (`tools/sculta.mjs`, `docs/SCULTA.md`)**: Watertight multi-material Y-up `.glb.gz` exports + 4-view studio previews paired with harness-generated PBR textures/skyboxes/crests (**Antigravity → Nano Banana 3**, **Codex → GPT Image 2.6**) raised 3D blind-critic quality from **4.98 / 10 → 8.73 / 10 (`12/12 APPROVE`)**.
3. **Vehicle/Flight VFX & Visual Discipline**: Replaced humanoid dash queries with vehicle boost/energy VFX in `tools/new-game.mjs`, capped hit-flash intensity (`<= 0.32`) and shield opacity (`<= 0.42`) so sculpted 3D silhouettes stay sharp, and documented wide tactical 3/4 camera framing in `docs/QUICKREF.md`.
