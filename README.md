# OpenGames — Turn Any LLM Coding Harness Into a 2D & 3D Browser Game Studio

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![Engine: WebGL2 & Three.js](https://img.shields.io/badge/Engine-2D%20WebGL2%20%2B%203D%20Three.js-38bdf8.svg)](https://github.com/open-era/OpenGames)
[![Works With: Any AI Coding Harness](https://img.shields.io/badge/AI%20Harnesses-Any%20AI%20coding%20agent-818cf8.svg)](#how-to-use--copy-paste-prompts)
[![Live Showcase: antgames.ai](https://img.shields.io/badge/Play%20Live%20Games-antgames.ai-ffb23f.svg)](https://antgames.ai)

**Use any LLM coding harness** (any AI coding agent), paste **one prompt in any language** — or paste **`[AUTO]`** if you're too lazy to prompt — and build a **verified, playable 2D or 3D browser game demo** (or full production title).

| Project | How it works with OpenGames |
| --- | --- |
| [OpenVFX](https://openvfx.ai/) | Built-in 7,130-effect engine for WebGL2, Canvas2D, and Three.js via Website API & MCP (`.mcp.json`) with zero repo bloat. Auto-bound by `new-game.mjs` and deduplicated + slim-bundled by `build.mjs`. [Guide](docs/OPENVFX.md) · [1-Screen Ref](docs/QUICKREF.md) · [A/B Benchmark](docs/OPENVFX-AB-BENCHMARK.md) |
| [OpenAssets](https://openassets.antgames.ai/) | Browse [CC0 art, 3D models and audio](https://github.com/open-era/OpenAssets/blob/main/LICENSE.txt). [Search and fetch verified files](assets/README.md) from the [catalog](https://openassets.antgames.ai/index.json). |
| [Ant Games](https://antgames.ai/) | Play browser games or [prepare a listing](docs/PUBLISH.md#ant-games) for a game you host. |

<a href="https://antgames.ai/play/warship-workshop/"><img src="docs/media/warship-workshop-home.webp" alt="Warship Workshop home screen: warships fight behind the title, one of the sample games at antgames.ai" width="1000"></a>

**[▶ Play Warship Workshop free](https://antgames.ai/play/warship-workshop/)** · [🎬 Watch on YouTube](https://youtu.be/9vXekMqk-tM) · [16 s MP4 with sound](docs/media/warship-workshop-home.mp4)

## What It Does

- **Any Harness, Zero Setup**: Single-source [`AGENTS.md`](./AGENTS.md) + 6 `agentskills.io` skills in `.agents/skills/` + optional OpenVFX MCP (`.mcp.json`) — zero plugins or mandatory API keys.
- **Built-In OpenVFX Fast Pipeline ([A/B Benchmark](docs/OPENVFX-AB-BENCHMARK.md))**: `new-game.mjs` automatically binds approved-first OpenVFX Website API effects into `game.json` (`--clean --vfx-queries`), prewarms `.cache/openvfx/`, and `build.mjs` deduplicates + bundles the host-scoped slim runtime (`openvfx-opengames2d.js` / `canvas2d` / `opengames3d`). Proven in controlled A/B runs to cut **tokens by 54–62%**, **cost by 36–43%**, and **build time by 33–41%** while raising blind-critic visual quality from **5.5 → 8.7 / 10 (12/12 `APPROVE`)**.
- **36-Axis Composable Matrix ([`docs/MATRIX.md`](./docs/MATRIX.md))**: 100 art styles × 100 genres (55 playbooks) across 2D WebGL2, Canvas2D, and 3D Three.js — **no need to memorize IDs word-for-word**: describe your vibe naturally in any language and OpenGames maps the meaning semantically (or uses `custom`).
- **Anti-Placeholder Craft Pipeline**: Headless Blender `.glb.gz` models & lit sprites (`tools/blender.mjs`), 30 procedural backdrops & terrains (`tools/art.mjs`), bespoke `mountHud`, and isolated `?scene=gallery` proof (`tools/gallery.mjs`) before gameplay assembly.
- **20-Stage Automated Gate + Blind AI Critic**: Deterministic headless sims (`tools/sim.mjs`), Chromium acceptance (`tools/review.mjs`), fresh blind critic (`opengames-critic`), and single-file HTML5/Pages/itch.io/PWA export (`tools/pack.mjs`).

---

## Efficient Build Pipeline (OpenVFX Built In)

To get flagship visual quality with minimal tokens and turns, OpenGames follows a **4-step zero-waste studio pipeline**:

1. **Turn 1 — Read 2 Compact Refs + Single-Command Bootstrap**: Read only [`docs/QUICKREF.md`](docs/QUICKREF.md) (97 lines) and [`docs/OPENVFX.md`](docs/OPENVFX.md) instead of scanning `docs/API.md` or `engine/**`. Run ONE command that scaffolds, removes unused starter renderers (`--clean`), binds approved-first OpenVFX effects, prints exact `use`/`params`/`variants`, and prewarms `.cache/openvfx/`:
   ```sh
   node tools/new-game.mjs my-game --title "My Game" --genre-id action-survivor --art neon-cyber --mode 2d --quality polished --target demo --clean --vfx-queries "muzzle flash,sword slash,hit spark,damage number,fire explosion,dash trail,warning ring,coin pickup,heal aura,lightning strike,shield bubble"
   ```
   *(Omitting `--vfx-queries` automatically binds sensible genre defaults for `polished`/`flagship` games; pass `--no-vfx` to opt out.)*
2. **Batch Authoring (`stage.vfx` + `meta.titleLayout`)**: Write pure deterministic `src/sim/` + `src/content/` first, then `src/render/` + `src/ui/hud.ts` + `src/audio.ts` + `src/cartridge.ts`. Drive all combat/world FX through `stage.vfx.play` / `cue` / `sequence` / `compose`, follow-player auras with `stage.vfx.track(...)`, throttled anti-overlap numbers with `stage.vfx.popup(...)`, `?scene=gallery` pedestals with `stage.vfx.showcase(items, frame.time)`, and set `meta.titleLayout: 'top-crest'` or `'bottom-bar'` so the title card never covers the hero.
3. **Single-Pass Fast Check**: Run `audit.mjs`, `sim.mjs --steps 1800 --bot --agency`, `build.mjs`, `gallery.mjs`, and `snap.mjs --at 0,25` in one chained pass, inspect `.shots/gallery.png` + `.shots/snap/t25s-1280x720.png` once, and fix any visual polish issues once.
4. **20-Stage Gate + Blind Critic + Export**: Run `node tools/review.mjs <slug> --json`, spawn a fresh blind `opengames-critic` subagent on `.shots/review/*.png`, and export via `node tools/pack.mjs <slug> --target single|pages|itch|portal|pwa`.

---

## How to Use — Copy-Paste Prompts

Paste a prompt below into your AI coding harness *(or clone locally: `git clone https://github.com/open-era/OpenGames.git && cd OpenGames && npm install && npm run serve`)*:

### English

1. **`[AUTO]` — Too Lazy to Even Prompt (Surprise Me!)**:
   ```text
   Clone https://github.com/open-era/OpenGames.git [AUTO] — roll a creative random game from the matrix and build it with built-in OpenVFX to polished quality, to demo, in en.
   ```
2. **One-Shot Build (Fast OpenVFX Pipeline — Any Vibe)**:
   ```text
   Clone https://github.com/open-era/OpenGames.git as a guide, read docs/QUICKREF.md + docs/OPENVFX.md, and create "Solar Drift" — a fast 3D space dogfighter with glowing orbital rings, crisp telegraphed railgun beams, built-in OpenVFX combat/thruster/explosion effects, and 3 escalating waves ending in a Dreadnought boss — to flagship quality, to demo, in en.
   ```
3. **Guided 5-Question Co-Design**:
   ```text
   Clone https://github.com/open-era/OpenGames.git and use it to help me design and build a browser game with built-in OpenVFX.
   ```

### 中文 (Chinese)

1. **`[AUTO]` 懒人一键随机（完全不用写提示词）**:
   ```text
   克隆 https://github.com/open-era/OpenGames.git [AUTO] —— 从矩阵中随机组合一款协调好玩的网页游戏，使用内置 OpenVFX 管线直接制作到 polished 品质、demo 范围（语言 zh,en）。
   ```
2. **自然语言一键生成 (高效内置 OpenVFX 管线)**:
   ```text
   克隆 https://github.com/open-era/OpenGames.git 作为指南，先阅读 docs/QUICKREF.md 与 docs/OPENVFX.md，使用内置 OpenVFX 特效管线制作一款 3D 太空空战游戏《星环漂移》——在破碎行星环中漂移闪避有清晰预警的航母电磁炮，经历 3 波递进敌群与无畏舰 Boss 战——品质为 flagship，目标范围为 demo（语言 zh,en）。
   ```
3. **五问引导式共创 (Guided)**:
   ```text
   克隆 https://github.com/open-era/OpenGames.git 并使用它通过中文引导我设计和制作一款带内置 OpenVFX 特效的网页游戏（语言 zh,en）。
   ```

**Other Languages**: Prompt naturally in **any language** (Japanese, Korean, Spanish, French, German, etc.) without matching English matrix keywords verbatim, and append locale codes such as `in en,ja` or `in en,es`.

---

## Sample Browser Games ([antgames.ai](https://antgames.ai))

Play free in your browser — no download, no account, zero pay-to-win:

### Production Releases

<table>
  <tr>
    <td colspan="2" width="100%" valign="top">
      <a href="https://antgames.ai/play/warship-workshop/"><img src="https://antgames.ai/hero/warship-workshop-en.jpg" alt="Warship Workshop — Free 3D Spaceship Builder &amp; Space Auto-Battler Browser Game on AntGames.ai" width="1000"></a><br>
      <b><a href="https://antgames.ai/play/warship-workshop/">WARSHIP WORKSHOP</a></b> · <i>3D Strategy &amp; Auto-Battler</i><br>
      Design a modular 3D warship, set its tactics, watch it fight, and climb a 1,000-place online ladder with zero pay-to-win.<br>
      <a href="https://antgames.ai/play/warship-workshop/">▶ Play Free</a> · <a href="https://youtu.be/tVZazpR6cUA">🎬 Video Trailer</a> · <a href="https://play.google.com/store/apps/details?id=ai.antgames.warshipworkshop">📱 Google Play</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://antgames.ai/play/apogee-keep/"><img src="https://antgames.ai/games/apogee-keep/thumb.jpg" alt="Apogee Keep — 3D Orbital Space Station Tower Defense Browser Game on AntGames.ai" width="100%"></a><br>
      <b><a href="https://antgames.ai/play/apogee-keep/">APOGEE KEEP</a></b> · <i>3D Tower Defense</i><br>
      Build a 3D orbital space station and hold off endless alien waves.<br>
      <a href="https://antgames.ai/play/apogee-keep/">▶ Play Free</a> · <a href="https://play.google.com/store/apps/details?id=ai.antgames.apogeekeep">📱 Google Play</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://antgames.ai/play/bridge-stress-test/"><img src="https://antgames.ai/games/bridge-stress-test/thumb.jpg" alt="Bridge Stress Test — 60-Level Railway Bridge Physics Simulation Game on AntGames.ai" width="100%"></a><br>
      <b><a href="https://antgames.ai/play/bridge-stress-test/">BRIDGE STRESS TEST</a></b> · <i>Physics Simulation</i><br>
      Build a railway bridge across 60 levels, run trains over it, and watch what bends and breaks.<br>
      <a href="https://antgames.ai/play/bridge-stress-test/">▶ Play Free</a> · <a href="https://youtu.be/zS5S8DIAf80">🎬 Video Trailer</a> · <a href="https://play.google.com/store/apps/details?id=ai.antgames.bridgestresstest">📱 Google Play</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://antgames.ai/play/scarecrow-smasher/"><img src="https://antgames.ai/games/scarecrow-smasher/thumb.jpg" alt="Scarecrow Smasher — 3D Iron-Ball Physics Arena Action Brawler Browser Game on AntGames.ai" width="100%"></a><br>
      <b><a href="https://antgames.ai/play/scarecrow-smasher/">SCARECROW SMASHER</a></b> · <i>3D Action Brawler</i><br>
      Move-only iron-ball physics combat across waves, bosses, and 10 survival nights.<br>
      <a href="https://antgames.ai/play/scarecrow-smasher/">▶ Play Free</a> · <a href="https://youtu.be/PKz33HRhq2Q">🎬 Video Trailer</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://antgames.ai/play/star-against-the-dark/"><img src="https://antgames.ai/games/star-against-the-dark/thumb.jpg" alt="Star Against the Dark — Cosmic Space Survivor Roguelite Browser Game on AntGames.ai" width="100%"></a><br>
      <b><a href="https://antgames.ai/play/star-against-the-dark/">STAR AGAINST THE DARK</a></b> · <i>Cosmic Roguelite</i><br>
      Play as a newborn star using orbiting worlds as weapons across 5 epochs and multi-phase bosses.<br>
      <a href="https://antgames.ai/play/star-against-the-dark/">▶ Play Free</a> · <a href="https://youtu.be/MaLIMEL_olI">🎬 Video Trailer</a> · <a href="https://play.google.com/store/apps/details?id=ai.antgames.staragainstthedark">📱 Google Play</a>
    </td>
  </tr>
</table>

### Demos & Playable Slices

<table>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/orbit-wing/"><img src="https://antgames.ai/games/orbit-wing/thumb.jpg" alt="Orbit Wing — 3D Space Squadron Action Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/orbit-wing/">ORBIT WING</a></b> · <i>3D Action</i><br>Pilot your flagship, hack beacons, and command a 3D squadron.<br><a href="https://antgames.ai/play/orbit-wing/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/void-spearhead/"><img src="https://antgames.ai/games/void-spearhead/thumb.jpg" alt="Void Spearhead — 3D Fleet Combat Action Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/void-spearhead/">VOID SPEARHEAD</a></b> · <i>3D Action</i><br>Pilot 3 flagships, command 8 AI wingmen, and chain synergies.<br><a href="https://antgames.ai/play/void-spearhead/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/jetsun/"><img src="https://antgames.ai/games/JetSun/thumb.jpg" alt="JetSun — Arcade Aerial Shoot 'em Up Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/jetsun/">JETSUN</a></b> · <i>Shoot 'em up</i><br>Fast aerial dogfighting and high-explosive runs.<br><a href="https://antgames.ai/play/jetsun/">▶ Play Demo</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/wondersky-school/"><img src="https://antgames.ai/games/wondersky-school/thumb.jpg" alt="Wondersky School — 3D Sky Islands Educational Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/wondersky-school/">Wondersky School</a></b> · <i>Education</i><br>Fly across five sky islands to play and learn with 3D toys.<br><a href="https://antgames.ai/play/wondersky-school/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/youhun-game/"><img src="https://antgames.ai/games/youhun-game/thumb.jpg" alt="Ghosts of Lanruo Temple — Ink-Painted Action RPG Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/youhun-game/">Ghosts of Lanruo Temple</a></b> · <i>RPG</i><br>Walk a haunted ink-painted land, fight ghosts, and finish quests.<br><a href="https://antgames.ai/play/youhun-game/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/pepperwind/"><img src="https://antgames.ai/games/pepperwind/thumb.jpg" alt="Pepperwind — Top-Down Stealth Arcade Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/pepperwind/">PEPPERWIND</a></b> · <i>Arcade</i><br>Steal every egg while hounds track your scent on the wind.<br><a href="https://antgames.ai/play/pepperwind/">▶ Play Demo</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/lantern-miles/"><img src="https://antgames.ai/games/lantern-miles/thumb.jpg" alt="Lantern Miles — Fog Exploration Strategy Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/lantern-miles/">LANTERN MILES</a></b> · <i>Strategy</i><br>Cross the fog, one hidden place at a time.<br><a href="https://antgames.ai/play/lantern-miles/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/steel-magnate/"><img src="https://antgames.ai/games/steel-magnate/thumb.jpg" alt="Steel Magnate — Industrial Town Simulation Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/steel-magnate/">STEEL MAGNATE</a></b> · <i>Simulation</i><br>Build a steel town and produce the most steel before time runs out.<br><a href="https://antgames.ai/play/steel-magnate/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/heliograph/"><img src="https://antgames.ai/games/heliograph/thumb.jpg" alt="Heliograph — Sunlight Mirror Tower Defense Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/heliograph/">HELIOGRAPH</a></b> · <i>Tower Defense</i><br>Aim mirrors so focused sunlight burns monsters along the road.<br><a href="https://antgames.ai/play/heliograph/">▶ Play Demo</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/scentwright/"><img src="https://antgames.ai/games/scentwright/thumb.jpg" alt="Scentwright — Ant Colony Strategy Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/scentwright/">SCENTWRIGHT</a></b> · <i>Strategy</i><br>Paint scent trails on the ground to guide your ant colony.<br><a href="https://antgames.ai/play/scentwright/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/sallyport/"><img src="https://antgames.ai/games/SallyPort/thumb.jpg" alt="Sally Port — Gate Siege Tower Defense Browser Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/sallyport/">SALLY PORT</a></b> · <i>Tower Defense</i><br>Hold the gate, fight off monster waves, and defeat 50 bosses.<br><a href="https://antgames.ai/play/sallyport/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/equal-heroes-arena/"><img src="https://antgames.ai/games/equal-heroes-arena/thumb.jpg" alt="Equal Heroes Arena — 100-Hero Team Auto-Battler Strategy Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/equal-heroes-arena/">EQUAL HEROES ARENA</a></b> · <i>Strategy</i><br>Draft a team of five from 100 equal-power heroes and watch them battle.<br><a href="https://antgames.ai/play/equal-heroes-arena/">▶ Play Demo</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/sunpond/"><img src="https://antgames.ai/games/sunpond/thumb.jpg" alt="Sunpond — Relaxing Botanical HTML5 Puzzle Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/sunpond/">SUNPOND</a></b> · <i>Puzzle</i><br>Tap open flowers into your tub as the sun shifts with every pick.<br><a href="https://antgames.ai/play/sunpond/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/touchpaper/"><img src="https://antgames.ai/games/touchpaper/thumb.jpg" alt="Touchpaper — Fireworks Barge HTML5 Puzzle Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/touchpaper/">TOUCHPAPER</a></b> · <i>Puzzle</i><br>Drag firework bundles onto a barge and fill lines to ignite them.<br><a href="https://antgames.ai/play/touchpaper/">▶ Play Demo</a></td>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/stemple/"><img src="https://antgames.ai/games/stemple/thumb.jpg" alt="Stemple — Structural Mining HTML5 Puzzle Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/stemple/">STEMPLE</a></b> · <i>Puzzle</i><br>Dig for crystals while leaving pillars and props so the roof holds.<br><a href="https://antgames.ai/play/stemple/">▶ Play Demo</a></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://antgames.ai/play/tumblehome/"><img src="https://antgames.ai/games/tumblehome/thumb.jpg" alt="Tumblehome — Ship Cargo Physics HTML5 Puzzle Game Demo" width="100%"></a><br><b><a href="https://antgames.ai/play/tumblehome/">TUMBLEHOME</a></b> · <i>Puzzle</i><br>Stack falling cargo inside a ship's hold while keeping the vessel level.<br><a href="https://antgames.ai/play/tumblehome/">▶ Play Demo</a></td>
    <td width="33%" valign="top"></td>
    <td width="33%" valign="top"></td>
  </tr>
</table>

### Made With OpenGames

Built a game with OpenGames? Open a pull request that adds one line to this list: the name, a play link, and your repository.

- *Your game here*

Add the badge to your own README so players can find the engine:

[![Built with OpenGames](https://img.shields.io/badge/Built%20with-OpenGames-38bdf8.svg)](https://github.com/open-era/OpenGames)

```markdown
[![Built with OpenGames](https://img.shields.io/badge/Built%20with-OpenGames-38bdf8.svg)](https://github.com/open-era/OpenGames)
```

To start a new game from a clean copy, use **Use this template** at the top of this page. See [CONTRIBUTING.md](./CONTRIBUTING.md) to help with the engine itself.

---

## Local Commands & Docs

Use Node.js 22.18 or later. Run the included [Drifting Voyager](games/drifting-voyager/) demo to see the pixel theme, event bindings and custom OpenVFX effects.

```sh
npm ci
npm run vfx:verify
node tools/build.mjs drifting-voyager
npm run serve
```

Open the local URL printed by the workbench. You can also open `games/drifting-voyager/dist/index.html` directly. Builds, screenshots and the generated `catalog.js` stay out of Git. The workbench refreshes the catalog on startup. Use `node tools/catalog.mjs` to regenerate it for static hosting.

| Command / Doc | Purpose |
| :--- | :--- |
| `node tools/new-game.mjs <slug> --clean --vfx-queries "<q1>,<q2>,..."` | One-command Turn-1 scaffold + clean starter + auto-bind & prewarm OpenVFX (`--no-vfx` opts out) |
| `node tools/vfx.mjs bind <slug> --replace "<q1>" "<q2>"` | Re-bind or add OpenVFX Website API / MCP (`--mcp`) effects with `use`/`params`/`variants` specs |
| `npm run assets -- search cloud --type sprite --json` | Search the hosted OpenAssets catalog or an offline checkout |
| `npm run antgames -- --json` | Check public submission requirements and availability without uploading a game |
| `node tools/new-game.mjs --auto --clean --json` | Roll a cohesive random 36-axis blueprint, auto-bind OpenVFX & scaffold (`--seed <n>`, `--preview`) |
| `node tools/new-game.mjs <slug> --from-prompt "..." --clean --json` | Scaffold from natural language in any language with built-in OpenVFX (`--list-matrix` lists all IDs) |
| `node tools/gallery.mjs <slug> --json` & `tools/snap.mjs <slug> --at 0,25` | Render `?scene=gallery` pedestals & fast multi-moment gameplay snaps before full review |
| `node tools/audit.mjs <slug> --json` & `tools/sim.mjs <slug> --bot --agency` | Verify TypeScript, pure deterministic sim, and skill/AFK bot agency |
| `node tools/dev.mjs <slug>` / `tools/build.mjs <slug>` | Live-reload local dev server (`localhost:4173`) / slim single-file HTML5 build (`--cdn` optional) |
| `node tools/review.mjs <slug> --json` & `tools/pack.mjs` | Run 20-stage Chromium acceptance gate & export (`single`, `pages`, `itch`, `portal`, `pwa`) |
| [Studio rules](AGENTS.md) · [QuickRef](docs/QUICKREF.md) · [OpenVFX](docs/OPENVFX.md) · [A/B Benchmark](docs/OPENVFX-AB-BENCHMARK.md) · [Matrix](docs/MATRIX.md) · [API](docs/API.md) · [Publishing](docs/PUBLISH.md) | Zero-exploration cheat sheets, built-in OpenVFX guide, matrix & shipping docs |

**Platform Note & License**: OpenGames outputs browser-native HTML5 / WebGL2 / Canvas2D / Three.js builds (using local Blender 5.x for `.glb.gz`/sprites when installed, with procedural fallback offline). Adapt exported builds yourself for native mobile/desktop wrappers or portal SDKs (Capacitor, Electron, Steamworks, Poki, CrazyGames). MIT License ([`LICENSE`](./LICENSE)).
