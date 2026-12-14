# OpenGames Studio Publishing Guide — 20-Stage Gate, Blind Critic, Tours & Packaging

**Publishing (Gate 1 for `demo`, Stage 4 / Gate 2 for `production`)** verifies every asset pedestal, visual metric, 3-minute gameplay arc, locale, viewport, and WebAudio cue through the **20-stage mechanical gate (`node tools/review.mjs` / `node tools/check.mjs`)**, requires sign-off from a **fresh blind adversarial critic subagent (`.agents/skills/opengames-critic/SKILL.md`)**, and exports self-contained packages (`node tools/pack.mjs`) for **Single-File HTML (`single`)**, **Static Hosting (`pages`)**, **itch.io (`itch`)**, **Web Portals (`portal` — Poki, CrazyGames, open directories)**, and **Offline Installable PWAs (`pwa`)**.

---

## 1. Portal Metadata & Lifecycle Compliance (`game.json` & `GameLifecycleHooks`)

### Strict `game.json` / Portal `meta.json` Listing Rules

`tools/lib/game-schema.mjs` validates `games/<slug>/game.json` so portal submissions never bounce in human curation:
- **`description`**: `80–500` characters, **`<= 60` words**, and **zero URLs or email addresses**.
- **`howToPlay`**: `2–5` instructional steps, each `20–200` characters, zero URLs/emails.
- **`controls`**: `1–8` `{ "action": "...", "keys": "..." }` entries.
- **`inputs`**: Non-empty subset of `["keyboard", "mouse", "gamepad", "touch"]`.
- **`quality` & `target`**: `quality` in `["prototype", "polished", "flagship"]`; `target` in `["demo", "production"]`.
- **`stage` & `dev.tour`**: For `target: "production"`, advance `stage` to `"release"` and configure **`>= 3` stops** in `dev.tour`.

### Ant Games

[Ant Games](https://antgames.ai/) lists games by their public HTTPS play links. After exporting and hosting your game, use the read-only listing command to check availability and prepare a local draft.

```sh
node tools/antgames.mjs --json
node tools/antgames.mjs drifting-voyager --genre Arcade --url https://example.org/play/ --json
```

Replace the example URL with the game page. The first command reads the [public API](https://antgames.ai/api/v1/) for the submission status, queue, genres and supported inputs. The second checks `game.json` against those requirements, formats control rows and reports any issues. The only network request is a GET for the public rules. Your URL, game and draft stay local.

Review the [submission guide](https://antgames.ai/submit.md) and complete the contact details and terms yourself on the [submission page](https://antgames.ai/submit/). Exporting a portal ZIP and preparing a draft are separate from submitting a listing.

### Lifecycle Hooks (`GameLifecycleHooks`)

```ts
lifecycle: {
  onGameplayStart() {
    // Invoked when player enters or resumes active gameplay ('playing')
  },
  onGameplayStop() {
    // Invoked on pause, title return, gameover, or victory
  },
  async onBreak() {
    // Invoked at stage transitions or restarts inside portal wrappers;
    // startGame automatically pauses simulation ticks and mutes AudioDirector until resolved.
  },
}
```

---

## 2. The 20-Stage Mechanical Gate (`check.mjs` & `review.mjs`)

Run `node tools/review.mjs <slug> --json` to execute all **20 stages** of `check.mjs` AND generate the complete `.shots/review/` visual evidence pack (`gallery.png`, `title-1280x720.png`, `busy-play-1280x720.png`, `film-3min.png`, `lang-<code>.png`, `lang-xx.png`, and `review-packet.json`):

```bash
# Fast smoke gate ONLY for explicit `prototype` greybox builds:
node tools/check.mjs <slug> --quick --json

# Full 20-stage studio gate + critic evidence pack for `polished` (default) and `flagship` builds:
node tools/review.mjs <slug> --json
```

### All 20 Verification Stages

| # | Stage ID | What It Enforces |
| :--- | :--- | :--- |
| 1 | `meta` | `game.json` schema, `quality`/`target` validity, portal `meta.json` rules, and `>= 3` `dev.tour` stops for `production` |
| 2 | `audit` | `<= 900`-line domain module cap, pure deterministic `src/sim/` & `src/content/`, bespoke `mountHud` check, zero `any`/`@ts-ignore`, `tsc --noEmit` |
| 3 | `unit` | Cartridge unit tests (`games/<slug>/**/*.test.ts`) |
| 4 | `sim` | Headless Node `1x60` vs `2x30` determinism proof, zero warnings, non-zero bot score (+ multi-seed sweep) |
| 5 | `build` | Reproducible single-file `dist/index.html` + `<script type="application/octet-stream">` bundle |
| 6 | `size` | Bundle & compressed streaming asset budget compliance |
| 7 | `http-boot` | Zero console/page errors booting over HTTP |
| 8 | `file-boot` | Offline `file://` single-file boot & progressive asset decode |
| 9 | `blind-start` | Initial `title` mode + immediate 1-click / 1-key transition into `playing` |
| 10 | `stepped-play` | Active 45s stepped bot playtest + 3×3 `.shots/contact-sheet.png` |
| 11 | `realtime` | Live `requestAnimationFrame` frame-pacing and `QualityGovernor` stability |
| 12 | `sound` | First-gesture WebAudio unlock + non-silent (`RMS >= 0.002`), non-clipping (`peak < 0.99`) output |
| 13 | `gamepad` | Standard W3C Gamepad `A` / `Start` boot and navigation (automatically skipped when `'gamepad'` is omitted from `game.json` `inputs`, e.g., pointer-first puzzles) |
| 14 | `responsive` | 4 desktop/mobile landscape & portrait viewports with zero scroll overflow |
| 15 | `fuzz` | Seeded multi-device input fuzzing + `localStorage` `<slug>.` namespace isolation |
| 16 | `i18n` | `lang=xx` pseudolocale + every language in `GameMeta.languages` verified |
| 17 | `gallery-proof` | Boots `?scene=gallery` at `1600×900`, verifies `cartridge.gallery` pedestals render cleanly into `.shots/gallery.png` |
| 18 | `hero-scale` | `VisualMetrics.heroScreenSizePx >= 48` (`>= 64` for platformers/brawlers) or `focalSubjectSizePx >= 36` for non-avatar `genreProfile`s & `<= 82%` dominant background bucket |
| 19 | `anti-placeholder-and-bloom` | `rawPrimitiveActors === 0`, `depthLayers >= 5` (`>= 3` for non-avatar `genreProfile`s), `debugGridActive === false`, `bespokeHudMounted === true`, zero-bloom (`bloomStrength === 0`) or tight HDR bloom (`bloomThreshold >= 0.88`, `bloomStrength <= 0.26`, `<= 6%` white blowout) |
| 20 | `progression-arc` | 3-minute (`0s → 180s`) stepped bot run (`film-3min.png`) proving wave/level/mechanic escalation and visual progression (`>= 3` signatures for action/platformer, `>= 2` for non-avatar `genreProfile`s) |

---

## 3. Mandatory Fresh Blind Adversarial Critic (`opengames-critic`)

> [!IMPORTANT]
> **Hard Studio Rule**: The agent that wrote the game code is **forbidden** from approving its own screenshots.

Immediately after `node tools/review.mjs <slug> --json` passes:
1. Spawn a **fresh read-only subagent** and instruct it to follow **`.agents/skills/opengames-critic/SKILL.md`**.
2. The blind critic opens `.shots/review/{gallery,title-1280x720,busy-play-1280x720,film-3min,lang-*}.png` with `Read` and grades every item of the **12-Point Automatic Rejection Rubric** (primitive actors, muddy `> 6%` bloom washout, `< 48–64 px` tiny hero, bare grid/void backdrop, generic debug HUD pills, muddled enemy color hierarchy, `< 14 px` / clipped text, static 3-minute film, missing gallery / 4-view Blender proof, mute/clipping/single-beep audio, untelegraphed `< 0.5s` instant damage or dark patterns, unfinished title screen).
3. If the critic returns **`VERDICT: REJECT`**, execute every file-level fix order, re-run `gallery.mjs` + `build.mjs` + `review.mjs`, and spawn a fresh blind critic until **`VERDICT: APPROVE`** is achieved.

---

## 4. Multi-Stop Tour (`tour.mjs`) & Multi-Target Packaging (`pack.mjs`)

### `node tools/tour.mjs`

Configure campaign tour stops in `games/<slug>/game.json` under `dev.tour`:

```json
{
  "dev": {
    "playQuery": "dev=1&auto=1&bot=1",
    "tour": [
      { "scene": "sunken-docks", "listen": true },
      { "scene": "magma-foundry", "listen": true },
      { "scene": "aegis-boss", "listen": true }
    ]
  }
}
```

Run `node tools/tour.mjs <slug> --json` to capture per-language multi-biome contact sheets and WebAudio RMS/peak telemetry across every stop.

### `node tools/pack.mjs`

Export offline-ready artifacts to `packages-out/<slug>/` or directly into any external project directory via `--out <target-dir>`:

```bash
node tools/pack.mjs <slug> --target single --out <target-dir> --json
node tools/pack.mjs <slug> --target pages --out <target-dir> --json
node tools/pack.mjs <slug> --target itch --json
node tools/pack.mjs <slug> --target portal --json
node tools/pack.mjs <slug> --target pwa --json
```

| `--target` | Output | Deployment Notes |
| :--- | :--- | :--- |
| `single` | Self-contained `index.html` (all JS, CSS, and `<script type="application/octet-stream">` assets embedded) | Works offline even over `file://`; drop straight into any external folder (`--out <dir>`). |
| `pages` | Static folder (`index.html`, cached assets, catalog metadata) | Deploy directly to GitHub Pages, Cloudflare Pages, Vercel, Netlify, or S3. |
| `itch` | `<slug>-itch.zip` | Upload to itch.io (*Kind of project: HTML*), enable browser play, fullscreen, and mobile touch. |
| `portal` | `<slug>-portal.zip` + validated `meta.json` | Ready for Poki, CrazyGames, and web portals with zero external CDN calls and `GameLifecycleHooks` break muting. |
| `pwa` | Offline PWA folder + zip (`manifest.webmanifest`, `sw.js`, icons) | Host over HTTPS for one-tap desktop & mobile home-screen installation with full offline play. |

---

## 5. Complete Production (`target: production`) Release Sequence

```bash
node tools/gallery.mjs <slug> --json
node tools/audit.mjs <slug> --json
node tools/sim.mjs <slug> --sweep 100 --bot --json
node tools/build.mjs <slug> --json
node tools/tour.mjs <slug> --json
node tools/review.mjs <slug> --json
# -> Spawn fresh read-only subagent with .agents/skills/opengames-critic/SKILL.md -> earn VERDICT: APPROVE!
node tools/pack.mjs <slug> --target single --out <target-dir> --json
```
