---
name: opengames-kickoff
description: Bootstrap from a repo link, handle [AUTO] surprise-me rolls, semantically map multilingual prompts across the 5 slots, ask at most 5 questions only for blank axes, write DESIGN.md, and launch the 3-wave OpenGames workflow.
license: MIT
---

# OpenGames Kickoff — Link Bootstrap, 5-Slot Prompt Parser & Multi-Wave Studio Plan

Use this skill whenever the user pastes an OpenGames link or asks to design, scaffold, or remix a 2D or 3D browser game. Canonical one-shot prompt grammar:

```text
create <game> with <style> — <gameplay> — to <prototype|polished|flagship> quality, to <demo|alpha|beta|pre-release|production>
```

## 1. Link Bootstrap (If Not Already Inside `OpenGames`)

If the user pasted an OpenGames repository URL outside the workspace:
1. Clone into `opengames` (or the current empty directory): `git clone <REPO_URL> opengames` and `cd opengames`.
2. Install dependencies: `npm install` (on Windows PowerShell where `.ps1` scripts are restricted, run `npm.cmd install`).
3. Read `AGENTS.md` and proceed immediately to Section 2.

## 2. `[AUTO]` Surprise-Me Mode (Zero-Prompt Roll)

When the user includes **`[AUTO]`** (or asks "surprise me", "too lazy to prompt", "random game", "懒人一键随机", "随机生成"):
1. **Skip ALL kickoff questions immediately.**
2. Run `node tools/new-game.mjs --auto --json` (pass `--seed <n>` for deterministic rerolls, `--preview` for dry-run inspection, or partial locks like `--mode 3d`, `--quality flagship`, `--i18n zh,en` if specified by the user) to roll a cohesive, warning-free 36-axis blueprint.
3. Invent a vivid, memorable title and minute-1 hook tailored to the rolled axes, write `games/<slug>/DESIGN.md`, print a concise 3-line blueprint summary, and execute Waves 1 → 3 + the blind critic gate end-to-end.

## 3. Parse the 5 Prompt Slots — Semantic & Multilingual Mapping (Skip Questions Already Answered!)

**No Exact Matrix IDs Required**: Users never need to memorize English kebab-case IDs word-for-word. Interpret natural-language descriptions in **any language** (English, 中文, 日本語, 한국어, Español, Français, Deutsch, etc.) semantically by vibe and gameplay meaning — mapping to the closest matrix axes (or `custom` + `themeOverrides`) and passing requested UI locales via `--i18n`.

Extract every design choice already stated in the user's prompt across these 5 canonical slots:

1. **`game`**: `title`, kebab-case `slug`, `genreId` (100 genres in `docs/MATRIX.md`), `playStyle` (40 play styles), `cameraStyle` (32 cameras), `mode` (`2d` | `canvas2d` | `3d` | `custom`), `orientation` (`landscape` | `portrait` | `any`), and `genreProfile` (`avatar-action` | `platformer` | `pointer-puzzle` | `tactical-strategy` | `physics-builder` | `narrative-rpg` | `custom`)
2. **`style`**: `artStyle` (100 art directions in `docs/MATRIX.md` via `--art`, e.g. `dark-gothic`, `hand-painted-parchment`, `pixel-16bit`, `risograph-duotone`, `gouache-storybook`, `sumi-e-wash`, `comic-halftone`, `cozy-pastel`, `ink-cel-manga`, `ukiyo-woodblock`, `art-deco-gilded`, `tarot-occult`, `neon-noir-rain`, `porcelain-delft`, `cassette-futurism`, `obsidian-gold-lacquer`, `ceramic-kintsugi`, `minimal-zen-sand`, `cartographic-atlas`, `mayan-jade-carving`, `neon-cyber`, `orbital-hdr`, `custom`) + `lightingMood` (`--lighting`, 32 moods) + `colorPaletteMood` (`--palette`, 15 moods incl. `colorblind-okabe-ito`, `colorblind-deuteranopia-safe` & `high-contrast-accessible`) + `themeOverrides` and bloom intent (`bloomStrength: 0` allowed for crisp pixel-art/ink/painterly/schematic/tabletop)
3. **`gameplay`**: core verb, minute-1 hook, `pacing` (`--pacing`, 12 profiles), `controlScheme` (`--controls`, 13 schemes), `failStateStyle` (`--fail-state`, 12 economies), `combatStyle` (`--combat`, 11 styles), `aiBehavior` (`--ai`, 11 behaviors), `vfxDensity` (`--vfx`, 8 densities), `sessionLength` (`--session`, 8 arcs), `economyModel` (`--economy`, 10 models), `narrativeDelivery` (`--narrative`, 9 deliveries), `physicsFeel` (`--feel`, 9 feels), `cameraJuice` (`--cam-juice`, 8 profiles), `progressionCurve` (`--prog-curve`, 9 curves), `worldScale` (`--world-scale`, 8 scales), `soundMix` (`--sound-mix`, 8 mixes), `uiDensity` (`--ui-density`, 8 densities), `accessibilityPreset` (`--a11y`, 9 presets), `proceduralAudioFoley` (`--foley`, 8 profiles), `animationStyle` (`--anim`, 9 styles), `scoringStructure` (`--scoring`, 9 structures), telegraphed enemies/hazards (`resolveTelegraphSec` `>= 0.50s` floor for action) or clear turn/puzzle affordances, progression arc, win/lose rules (recorded in `games/<slug>/DESIGN.md`)
4. **`quality`** (`CraftBar`): `prototype` | `polished` *(default)* | `flagship`
5. **`target`** (`TargetScope`): `demo` *(default, vertical slice)* | `alpha` *(multi-world core)* | `beta` *(campaign + save + i18n)* | `pre-release` *(release candidate)* | `production` *(backwards-compatible full-release alias)*

> **CRITICAL ANTI-NAGGING RULE**:
> If the user already specified **`game` + `style` + `gameplay`** in their prompt (or asked for autonomous / zero-questions mode), **do NOT ask redundant multiple-choice questions**! Fill sensible defaults (`quality = polished`, `target = demo`, `lang = en`, matching `MusicMoodId`) for any minor omitted slot, print a concise 3-line studio blueprint summary, and start building Wave 1 immediately.

## 4. 5-Question Multiple-Choice Blueprint (Only When Major Axes Are Blank)

When major axes (`game`, `style`, or `gameplay`) are left open, ask **only the unresolved questions (up to 5) in ONE single batch**:
- Prefer your harness's native interactive question tool (`ask_question`, `AskUserQuestion`, `request_user_input`, `AskQuestion`, `ask_followup_question`), placing your recommended option first.
- In plain-text terminals without a question tool, print the **4-Line Quick Blueprint Card** accepting shorthand replies like `1a 2a 3a 4a 5a` (or `1a 2c 3a 4a` / `defaults`):

```text
Quick Blueprint — reply with codes (e.g. `1a 2a 3a 4a`) or `defaults`:
1. Dimension & Camera: (a*) 2D top-down arena  (b) 2D side-view platformer  (c) 3D isometric tactical  (d) 3D chase/flight
2. Genre & Visuals:    (a*) Swarm Action [neon-cyber]  (b) Platformer [sunny-stylized]  (c) Defense [tactical-clean]  (d) Puzzle [retro-crt]  (e) Space [orbital-hdr]
3. Controls & Music:   (a*) Universal + arcade-drive  (b) One-Hand + cozy-chiptune  (c) Precision + synthwave-pulse
4. Scope & Quality:    (a*) Demo [polished]  (b) Alpha [multi-world]  (c) Beta [campaign+save+i18n]  (d) Pre-Release [RC]  (e) Flagship [Sculta/PBR]
```

### Full 5-Question Axis Options

1. **Q1 — Dimension & Renderer**: `2d` WebGL2 (`Stage2D`) | `canvas2d` / `custom` (illustrated, pixel art, board/card/puzzle, custom shaders) | `3d` isometric tactical | `3d` chase/flight/first-person
2. **Q2 — Genre & Minute-1 Hook**: `Action / Survivor / Shooter` | `Precision Platformer` | `Puzzle / Card / Board` | `Strategy / Tower Defense` | `Physics / Builder / Narrative RPG / Custom`
3. **Q3 — Visual Direction (`VisualPresetId`)**: `custom` (any art direction via `themeOverrides` + custom palette) | `neon-cyber` | `sunny-stylized` | `retro-crt` | `tactical-clean` | `orbital-hdr`
4. **Q4 — Controls & Audio Mood**: `Universal KB+Mouse+Gamepad+Touch` | `Pointer / Tap First` | `KB+Gamepad Precision`; `MusicMoodId`: `arcade-drive` | `synthwave-pulse` | `cozy-chiptune` | `tactical-ambient` | `custom` | `none`
5. **Q5 — Scope, Quality & Language**: `demo` (Vertical Slice) | `alpha` (Multi-World Core) | `beta` (Campaign + Save + i18n) | `pre-release` (Release Candidate; `production` alias), `polished` or `flagship`; `en` default (`en,zh` for `beta+`) vs `--i18n en,zh,...`

## 5. Scaffold & Execute the 3-Wave OpenVFX-First Studio Pipeline (`quality` × `target`)

1. **Turn-1 Zero-Waste Bootstrap (Read 2 Compact Docs + One Command)**:
   - Read ONLY `docs/QUICKREF.md` and `docs/OPENVFX.md` — **NEVER pre-read, grep, `sed`, or inspect `engine/**`, `tools/**`, `docs/API.md`, or `.cache/**`!** Start authoring immediately after scaffolding and fix any TypeScript or audit error directly from compiler output.
   - Scaffold AND auto-bind OpenVFX in ONE command using the **36-Axis Composable Game Matrix** (`docs/MATRIX.md`, 55 playbooks; `--list-matrix --json`, `--auto [--seed <n>]`, `--preview`, or `--from-prompt "<concept>"`):
   ```bash
   node tools/new-game.mjs [<slug>] [--auto [--seed <n>]] --title "<Title>" [--from-prompt "<concept>"] [--genre-id <100-genres>] [--art <100-art-styles>] [--mode <2d|canvas2d|3d|custom>] [--quality <prototype|polished|flagship>] [--target <demo|alpha|beta|pre-release|production>] [--i18n en,zh] --clean [--vfx-queries "<q1>,<q2>,..."] --description "<gameplay>" --json
   ```
   - `--clean` removes unused starter renderers (`sprites.ts`, `view.ts`). `new-game.mjs` always auto-binds approved-first OpenVFX effects (`--vfx-queries` or blueprint defaults), prints `use`/`params`/`variants`, and prewarms `.cache/openvfx/` as the sole VFX pipeline.
2. **Author `games/<slug>/DESIGN.md`**: Lock down the minute-1 hook, focal scale (`>= 48 px`, `>= 64–96 px` action/platformers, or `focalSubjectSizePx >= 36 px` for non-avatar `genreProfile`s at `1280×720`), depth layers (`>= 5` for action/3D worlds or `>= 3` for non-avatar board/puzzle/card/narrative worlds), `meta.titleLayout` (`'top-crest'` or `'bottom-bar'` to keep the hero unobstructed on title), lighting mood & bloom budget (`bloomStrength: 0` for crisp pixel/ink/painterly/tabletop, or tight `threshold >= 0.88`, `strength <= 0.26`), actor + OpenVFX roster (`GalleryEntrySpec[]`), bespoke `mountHud` theme, `>= 0.5s` enemy telegraph table, 3-minute wave/biome progression arc, and 4-device `ActionBinding` controls.
3. **Execute Wave-by-Wave (`polished` & `flagship` NEVER ship primitive shapes or throwaway manual particle pools!)**:
   - **Wave 1 — Real Assets & Pedestal Gallery Proof**:
     For 3D titles, sculpt watertight multi-material `.glb.gz` models with **Sculta** (`node tools/sculta.mjs batch <slug>`, `docs/SCULTA.md` — inspect 4-view `.shots/sculta/*.png` before wiring!) or Blender (`node tools/blender.mjs`), paired with painted PBR textures & equirectangular skyboxes (`loadTexture3D`, `bakeProceduralPbrMaterial`, `tools/art.mjs`); for 2D titles, use pre-rendered lit sprite sheets, `bakeTerrain`, or `>= 6–12`-part per-pixel-lit `gouache`/`gloss` articulated rigs with contact shadows. Implement `?scene=gallery` (driving VFX pedestals via `stage.vfx.showcase(items, frame.time)`), run `node tools/gallery.mjs <slug> --json`, and **open `games/<slug>/.shots/gallery.png` with `Read` BEFORE finalizing gameplay**.
   - **Wave 2 — Pure Deterministic Sim, Telegraphed AI & Skill Bots**:
     Batch-write pure `src/sim/` & `src/content/` (`<= 900` LOC per domain module, zero `tsc` errors), `>= 0.5s` enemy attack wind-up telegraphs, 3-minute progression escalation, and multi-skill `botInput` (`ctx.skill`). Pass `node tools/audit.mjs <slug> --json` and `node tools/sim.mjs <slug> --steps 1800 --bot --agency --json`.
   - **Wave 3 — 5-Layer World, Built-In OpenVFX, Bespoke `mountHud`, Single-Pass Snap & Blind Critic Gate**:
     Assemble the 5-layer lit renderer using `stage.vfx.play`/`cue`/`sequence`/`compose`/`track`/`popup` (`sound: false` when `onAudio` handles SFX), `meta.titleLayout`, world-themed `src/ui/hud.ts` (`cartridge.mountHud`, 100% `ctx.t`), `visualMetrics`, and layered `onAudio`. Run ONE chained check (`audit.mjs`, `sim.mjs --bot --agency`, `build.mjs`, `gallery.mjs`, `snap.mjs --at 0,25`), inspect `.shots/gallery.png` + `.shots/snap/t25s-1280x720.png` once, fix any visual flaw once, then run `node tools/review.mjs <slug> --json` (20-stage `check.mjs`) and **spawn a fresh read-only subagent with `.agents/skills/opengames-critic/SKILL.md`** to audit `.shots/review/*.png` against the 12-Point Rejection Rubric!
4. **Target Scope, Step-by-Step Promotion & External Export**:
   - **`prototype`**: Greybox mechanics test only (`sim.mjs` + `check.mjs --quick`).
   - **`target = demo`** *(Stage 1 / Gate 1)*: Deliver the blind-critic-approved 3–10 minute playable vertical slice (`games/<slug>/dist/index.html`, <= 12MB / 25MB flagship).
   - **`target = alpha`** *(Stage 2)*: Multi-world `ContentRegistry` (`src/content/`), `>= 2` `dev.tour` stops, 5-seed `sim` sweep, <= 18MB (30MB flagship).
   - **`target = beta`** *(Stage 3)*: Full campaign + `SaveStore` (`src/persistence.ts`), `>= 2` locales (`en,zh` default), `>= 3` `dev.tour` stops, 10-seed `sim` sweep, <= 25MB (35MB flagship).
   - **`target = pre-release`** *(Stage 4 / RC Gate; `production` is a backwards-compatible full-release alias)*: Strict portal metadata, `0` audit warnings, 20-seed `sim` sweep (<= 25MB / 40MB flagship), `tour.mjs`, `review.mjs`, fresh blind `opengames-critic`, and `pack.mjs`.
   - **Promote Any Existing Game**: Advance step-by-step via `node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> [--i18n en,zh] [--dry-run] --json` to update `game.json` and inspect exact readiness gaps.
   - **Export Anywhere**: `node tools/pack.mjs <slug> --target single --out <target-dir> --json` (or `--target pages|itch|portal|pwa`).
