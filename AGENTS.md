# OpenGames — Universal Multi-Wave Studio Rules (`AGENTS.md`)

## Reusable game assets

For original art and audio, consult [OpenAssets](https://github.com/open-era/OpenAssets), its [index](https://openassets.antgames.ai/index.json) and [agent guide](https://openassets.antgames.ai/llms.txt). For offline search, clone it beside OpenGames once with `git clone https://github.com/open-era/OpenAssets.git ../OpenAssets`. From OpenGames, run `node tools/assets.mjs search <words> --genre <genre> --type <type> --json`, inspect dimensions or model extensions, then fetch only suitable files with `node tools/assets.mjs fetch <id> --out games/<slug>/assets`. Check the [CC0 1.0 asset dedication](https://github.com/open-era/OpenAssets/blob/main/LICENSE.txt) before packaging.

The assets command can also read the hosted catalog directly. Use `--online` to override a local checkout. For [Ant Games](https://antgames.ai/), `node tools/antgames.mjs <slug> --json` checks current listing rules and prints a local draft.

## OpenVFX effects (Website API & MCP)

Use [OpenVFX](https://openvfx.ai/) ([guide](docs/OPENVFX.md), [1-screen API ref](docs/QUICKREF.md), [A/B benchmark](docs/OPENVFX-AB-BENCHMARK.md)) on all three stages via its **Website API** (`https://openvfx.ai/api/search`) or **MCP server** (`https://openvfx.ai/mcp`, `.mcp.json`) — never vendor large effect trees into git. In Turn 1, read `docs/QUICKREF.md` + `docs/OPENVFX.md` and run ONE batch bind: `node tools/vfx.mjs bind <slug> --replace "<desc1>" "<desc2>" ...` (writes a compact URL manifest into `game.json`, prints `use`/`params`/`variants`, and deduplicates the runtime in `build.mjs`). Play via `stage.vfx.play`/`cue`/`sequence`/`compose`, track sustained auras with `handle.moveTo`, and showcase gallery VFX via `stage.vfx.showcase(items, frame.time)`. Use `sound: false` when `onAudio` handles SFX.

OpenGames is a zero-server 2D & 3D TypeScript browser game engine (`@engine`, `@engine/2d`, `@engine/3d`, `@engine/vfx`) and studio toolchain. Games live in `games/<slug>/` and verify locally via `node tools/*.mjs`. Canonical prompt format:
`create <game> with <style> — <gameplay> — to <prototype|polished|flagship> quality, to <demo|production>`

## 1. Link Bootstrap, 5-Slot Prompt Parser & Kickoff

- **Link Bootstrap**: If given an OpenGames repo URL outside the workspace, run `git clone <REPO_URL> opengames`, `cd opengames`, and `npm install` (`npm.cmd install` on Windows PowerShell if `.ps1` scripts are restricted), then follow this file.
- **`[AUTO]` Surprise-Me Mode**: When the prompt includes `[AUTO]` (or "surprise me" / "too lazy to prompt" / "随机生成"), skip ALL kickoff questions, run `node tools/new-game.mjs --auto --json` (pass any partial locks like `--mode 3d`, `--quality flagship`, `--i18n zh,en`, or `--seed <n>`) to roll a cohesive warning-free matrix, invent a catchy title & minute-1 hook, and build + verify end-to-end immediately!
- **Semantic & Multilingual Prompt Mapping**: Never require users to type exact English kebab-case matrix IDs word-for-word; map natural descriptions in **any language** semantically by meaning/vibe to the best-fit axes (or `custom` + overrides), and pass requested locales via `--i18n`.
- **Parse the 5 Prompt Slots First**:
  1. `game`: `title`, kebab-case `slug`, `genreId` (100 genres in `docs/MATRIX.md`), `playStyle` (40 play styles), `cameraStyle` (32 cameras), `mode` (`2d` | `canvas2d` | `3d` | `custom`), `orientation` (`landscape` | `portrait` | `any`), and `genreProfile` (`avatar-action` | `platformer` | `pointer-puzzle` | `tactical-strategy` | `physics-builder` | `narrative-rpg` | `custom`)
  2. `style`: `artStyle` (100 art directions in `docs/MATRIX.md` via `--art`, e.g. `dark-gothic`, `hand-painted-parchment`, `pixel-16bit`, `risograph-duotone`, `gouache-storybook`, `cozy-pastel`, `ink-cel-manga`, `sumi-e-wash`, `comic-halftone`, `ukiyo-woodblock`, `art-deco-gilded`, `tarot-occult`, `neon-noir-rain`, `porcelain-delft`, `cassette-futurism`, `obsidian-gold-lacquer`, `ceramic-kintsugi`, `minimal-zen-sand`, `cartographic-atlas`, `mayan-jade-carving`, `neon-cyber`, `orbital-hdr`, `custom`) + `lightingMood` (`--lighting`, 32 moods) + `colorPaletteMood` (`--palette`, 15 moods incl. `colorblind-okabe-ito`, `colorblind-deuteranopia-safe` & `high-contrast-accessible`) + `themeOverrides` (`bloomStrength: 0` allowed for crisp pixel/ink/painterly/tabletop)
  3. `gameplay`: core verb, minute-1 hook, `pacing` (`--pacing`), `controlScheme` (`--controls`), `failStateStyle` (`--fail-state`), `combatStyle` (`--combat`), `aiBehavior` (`--ai`), `vfxDensity` (`--vfx`), `sessionLength` (`--session`), `economyModel` (`--economy`), `narrativeDelivery` (`--narrative`), `physicsFeel` (`--feel`), `cameraJuice` (`--cam-juice`), `progressionCurve` (`--prog-curve`), `worldScale` (`--world-scale`), `soundMix` (`--sound-mix`), `uiDensity` (`--ui-density`), `accessibilityPreset` (`--a11y`), `proceduralAudioFoley` (`--foley`), `animationStyle` (`--anim`), `scoringStructure` (`--scoring`), fair telegraphed hazards/clues (`resolveTelegraphSec` `>= 0.50s` floor), win/lose rules (`games/<slug>/DESIGN.md`)
  4. `quality` (`CraftBar`): `prototype` | `polished` *(default)* | `flagship`
  5. `target` (`TargetScope`): `demo` *(default, Stage 1 / Gate 1)* | `production` *(Stages 1→4 / Gate 2 full game)*
- **CRITICAL — Never Nag When Answered**: If the user already specified `game` + `style` + `gameplay` (or requested autonomous mode), **do NOT ask redundant multiple-choice questions** — fill defaults (`polished`, `demo`, `en`) for omitted minor slots and start building immediately!
- **5-Question Multiple-Choice Blueprint (Only When Major Axes Are Blank)**: Ask **at most 5 unresolved questions in ONE batch** via your native question tool (`ask_question`, `AskUserQuestion`, `request_user_input`, `AskQuestion`, `ask_followup_question`) or the 4-line Quick Blueprint Card (`1a 2c 3a 4a` / `defaults`) in plain-text terminals (`.agents/skills/opengames-kickoff/SKILL.md`):
  - **Q1 Dimension & Renderer**: `2d` WebGL2 (`Stage2D`) | `canvas2d` / `custom` (illustrated, pixel art, board/card/puzzle, custom shaders) | `3d` isometric tactical (`Stage3D`) | `3d` chase/flight/first-person
  - **Q2 Genre & Minute-1 Hook**: `Action / Survivor / Shooter` | `Precision Platformer` | `Puzzle / Card / Board` | `Strategy / Tower Defense` | `Physics / Builder / RPG / Custom`
  - **Q3 Visual Direction**: `custom` (any art direction: hand-painted, ink, watercolor, gothic, pixel, tabletop, anime) | `neon-cyber` | `sunny-stylized` | `retro-crt` | `tactical-clean` | `orbital-hdr`
  - **Q4 Controls & Audio Mood**: `Universal KB+Mouse+Gamepad+Touch` | `Pointer / Tap First` | `KB+Gamepad Precision`; `MusicMoodId`: `arcade-drive` | `synthwave-pulse` | `cozy-chiptune` | `tactical-ambient` | `custom` | `none`
  - **Q5 Scope & Language**: `demo` (3–10 min Escalating Slice) vs `production` (Multi-World/Campaign Full Game); `en` default vs `--i18n en,zh,...`

## 2. The 5 Non-Negotiable Anti-Rubbish Studio Mandates (`polished` & `flagship`)

1. **Mandate 1 — Zero Primitive Placeholder Art**:
   Never ship raw SDF circles/boxes/polygons on a wireframe grid or primitive Three.js `Box`/`Sphere`/`Cylinder`/`Cone` actor mashups. Build real beveled/sculpted 3D `.glb.gz` models (`loadNormalizedGlb`) & pre-rendered 2D lit sprite sheets via `node tools/blender.mjs` (`tools/blender/og_blender_kit.py`), textured backdrops/PBR maps via `node tools/art.mjs`, `bakeTerrain`, and `bakeProceduralPbrMaterial`, or multi-part (`>= 6–12` parts) per-pixel-lit `gouache`/`gloss` articulated rigs with ground contact shadows. (`prototype` is the *only* tier permitted to use greybox primitives.)
2. **Mandate 2 — Asset Gallery Proof First (`node tools/gallery.mjs <slug>`)**:
   Declare `cartridge.gallery` and implement `?scene=gallery` showcasing every hero, enemy, boss, prop, tile, and VFX isolated on studio pedestals. Run `node tools/gallery.mjs <slug> --json` and **open `games/<slug>/.shots/gallery.png` with `Read` BEFORE assembling gameplay**. Reject and rebuild any flat, untextured, or poorly proportioned asset immediately.
3. **Mandate 3 — Framing, Depth, Intentional Lighting & Bespoke Identity (`1280×720`)**:
   - **Focal Scale**: Hero screen size MUST be **`>= 48 px`** (`>= 64–96 px` for platformers/brawlers/action), or primary focal subject (`focalSubjectSizePx`, e.g. tile/card/unit) **`>= 36 px`** for non-avatar `genreProfile`s (`pointer-puzzle`, `tactical-strategy`, `physics-builder`, `narrative-rpg`, `custom`) — never draw tiny specks in an empty void.
   - **Depth & Lighting**: Render **`>= 5` depth layers** for action/platformer/3D worlds (`>= 3` layered surface/material/FX planes for board/card/puzzle/tabletop `genreProfile`s). When HDR bloom is used, keep it **tight (`threshold >= 0.88`, `strength <= 0.26`)** — or set `bloomStrength: 0` for crisp pixel-art, ink, painterly, or matte tabletop games.
   - **Bespoke `mountHud`**: Every `polished`/`flagship` game MUST mount its own art-directed, world-themed `src/ui/hud.ts` via `cartridge.mountHud(ctx)` (cockpit MFD, brass/wood frames, parchment banners, storybook ribbons). Generic fallback debug chips fail `audit.mjs` and `check.mjs`!
4. **Mandate 4 — Multi-Wave Studio Architecture (`900` LOC Module Cap, Never 1-Shot Toy Rush)**:
   - Domain modules (`actors`, `terrain`, `shaders`, `levels`, `hud`, `audio`) may scale cleanly up to **`900` lines** per `.ts` file so craft is never choked (strict TS, zero `any`, zero `@ts-ignore`).
   - Build in three deliberate studio waves (fan out via subagents / `node tools/branch.mjs` when available):
     - **Wave 1 (Design & Art Proof)**: `new-game.mjs` $\rightarrow$ `DESIGN.md` $\rightarrow$ Blender/PBR/Sprite/Terrain assets (`blender.mjs`, `art.mjs`, `asset-norm.mjs`) $\rightarrow$ `?scene=gallery` + `gallery.mjs` + inspect `.shots/gallery.png`.
     - **Wave 2 (Pure Sim, Telegraphs & Bots)**: Deterministic `src/sim/` & `src/content/`, telegraphed enemy attacks (**`>= 0.5s` wind-up** before damage), escalating 3-minute wave/mechanic arc, skill-scaled `botInput` (`ctx.skill`), verified via `audit.mjs` + `sim.mjs`.
     - **Wave 3 (5-Layer World, Bespoke HUD & Audio)**: Multi-layer lit stage, `src/ui/hud.ts` (`mountHud`), `visualMetrics`, event-driven `frame.juice`, and layered `onAudio` SFX + adaptive music.
5. **Mandate 5 — 20-Stage Mechanical Gate + Mandatory Fresh Blind Adversarial Critic (`opengames-critic`)**:
   - Pass `node tools/review.mjs <slug> --json` (executes all **20 stages** of `check.mjs` — including `gallery-proof`, `hero-scale`, `anti-placeholder-and-bloom`, and 3-minute `progression-arc` — and captures `.shots/review/*.png`).
   - **HARD RULE**: The agent that wrote the game code is **FORBIDDEN** from approving its own screenshots. Before reporting completion, spawn a **fresh read-only subagent** following `.agents/skills/opengames-critic/SKILL.md` to judge `.shots/review/{gallery,title-1280x720,busy-play-1280x720,film-3min,lang-xx}.png` against the **12-Point Automatic Rejection Rubric**. Rework and re-verify every `REJECT` item before handoff!

## 3. Scaffold, `quality` × `target` Matrix & Hard Engine Invariants

- **Scaffold (36-Axis Matrix — see `docs/MATRIX.md`, `--auto`, `--list-matrix`, or `--preview`)**: `node tools/new-game.mjs [<slug>] [--auto [--seed <n>]] --title "<Title>" [--from-prompt "<concept>"] [--genre-id <id>] [--art <style>] [--play <style>] [--camera <cam>] [--setting <world>] [--loop <loop>] [--audio <style>] [--physics <model>] [--players <mode>] [--difficulty <curve>] [--world-gen <gen>] [--hud-style <hud>] [--tone <tone>] [--lighting <mood>] [--meta-prog <meta>] [--pacing <id>] [--controls <id>] [--palette <id>] [--fail-state <id>] [--combat <style>] [--ai <behavior>] [--vfx <density>] [--session <len>] [--economy <id>] [--narrative <id>] [--feel <id>] [--cam-juice <id>] [--prog-curve <id>] [--world-scale <id>] [--sound-mix <id>] [--ui-density <id>] [--a11y <id>] [--foley <id>] [--anim <id>] [--scoring <id>] [--mode <2d|canvas2d|3d|custom>] [--orientation <landscape|portrait|any>] [--archetype action|pointer|blank] [--profile <GenreProfile>] [--preset <id|custom>] [--music <mood|custom|none>] --quality <prototype|polished|flagship> --target <demo|production> --description "<gameplay>" --json`
- **`quality` × `target` Execution**:
  - `prototype`: Fast greybox mechanics test (primitives allowed), procedural audio, bot + `sim.mjs` + `check.mjs --quick`.
  - `polished` *(default)*: Full Mandates 1–5 (Blender/atlas sprites or `>= 6–12`-part lit `gouache`/`gloss` rigs, baked terrain/PBR textures, `gallery.mjs` proof, 5-layer depth, tight bloom, bespoke `mountHud`, 20-stage `review.mjs`, blind `opengames-critic` `APPROVE`).
  - `flagship`: Studio Blender 3D PBR `.glb.gz` (`loadNormalizedGlb`) / pre-rendered multi-angle 2D lit sprite sheets + custom PBR shaders & audio (`blender.mjs`, `art.mjs`, `asset-norm.mjs` + `<script type="application/octet-stream">` progressive streaming), 60 FPS `QualityGovernor`, `tour.mjs`, 20-stage `review.mjs`, blind `opengames-critic` `APPROVE`.
  - `demo` *(Stage 1 / Gate 1)*: Complete 3–10 minute playable slice (`games/<slug>/dist/index.html`).
  - `production` *(Stages 1→4 / Gate 2)*: Prove Stage 1 Demo FIRST, then **continue automatically without stopping** through Stage 2 (`ContentRegistry` multi-world/boss campaigns + `branch.mjs`), Stage 3 (`sim.mjs --sweep 100` + versioned `SaveStore` + `i18n`), and Stage 4 (`tour.mjs` + `review.mjs` + blind `opengames-critic` + `pack.mjs`).
- **Pure Deterministic `src/sim/` & `src/content/`**: NO `Math.random()`, NO `Date.now()`/`performance.now()`, NO `window`/`document`/`localStorage`, and NO value imports from `@engine/2d`, `@engine/3d`, `@engine/vfx`, render, UI, or audio. Use `ctx.rng` and `normalizeSafe2D`/`normalizeSafe3D`.
- **Engine-Owned Runtime**: Import only `@engine` (`findPathGrid`/`findPathHex`, `createDeck`, `createFsm`, `createTurnQueue`, `createSaveStore`, `createRegistry`, `steering`/`status-effects`/`worldgen`/`director`), `@engine/vfx` (`defineEffect`, themes and handles) and `@engine/2d` (`Stage2D`, `StageCanvas2D`, `bakeProceduralSurface`) or `@engine/3d` (`Stage3D`). Boot exclusively via `startGame(cartridge)` (never write raw `requestAnimationFrame` or custom `window.__GAME__`). Always implement `inspect`, `botInput`, `gallery`, `mountHud`, and `visualMetrics` (plus optional `mountScreen` for custom Title/Results/Pause UI).

## 4. Verification Pipeline, Export & Skills Map

```bash
node tools/gallery.mjs <slug> --json                    # Wave 1: Render ?scene=gallery -> inspect .shots/gallery.png with Read
node tools/audit.mjs <slug> --json                      # Wave 2: <=900 LOC, pure sim/content, bespoke HUD, tsc --noEmit (<200ms)
node tools/sim.mjs <slug> --steps 1800 --bot --agency --json # Wave 2: Headless sim + skill/AFK agency probe (<300ms)
node tools/snap.mjs <slug> --at 0,5,15 --build --json   # Wave 3: Fast ~2-3s multi-moment visual & VisualMetrics inspector
node tools/dev.mjs <slug>                               # Human playtest: Live-reload esbuild dev server (localhost:4173)
node tools/build.mjs <slug> --json                      # Wave 3: Single-file HTML5 + octet-stream asset bundle
node tools/review.mjs <slug> --json                     # Gate: 20-stage check.mjs + .shots/review/*.png -> spawn opengames-critic!
node tools/pack.mjs <slug> --target single --out <dir> --json # Export: single | pages | itch | portal | pwa
```

| Stage / Gate | Skill & Reference Docs | Primary CLI Tools |
| :--- | :--- | :--- |
| **Kickoff & Wave 1 Art** | `.agents/skills/opengames-kickoff/SKILL.md`, `docs/{MATRIX,API}.md`, `docs/genres/*.md` (55 playbooks) | `new-game.mjs`, `blender.mjs`, `art.mjs`, `gallery.mjs` |
| **Wave 2–3 Sim & Feel** | `.agents/skills/opengames-{engine,feel}/SKILL.md`, `docs/FEEL.md` | `audit.mjs`, `sim.mjs --agency`, `snap.mjs`, `dev.mjs`, `build.mjs` |
| **Stage 2–3 Scale & Harden** | `.agents/skills/opengames-scale/SKILL.md`, `docs/{SCALING,HARDENING}.md` | `branch.mjs`, `asset-norm.mjs`, `sim.mjs --sweep 100` |
| **Gate 1/2 Critic & Publish** | `.agents/skills/opengames-{critic,publish}/SKILL.md`, `docs/PUBLISH.md` | `review.mjs`, `check.mjs`, `tour.mjs`, `pack.mjs` |
