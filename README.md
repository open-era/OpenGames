# OpenGames — Zero-Framework AI Browser Game Studio Toolbelt

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![Stack: Vanilla WebGL2 / Canvas2D / Three.js](https://img.shields.io/badge/Stack-WebGL2%20%7C%20Canvas2D%20%7C%20Three.js-38bdf8.svg)](https://github.com/open-era/OpenGames)
[![Tools: Sculta 3D · OpenVFX · OpenAssets · Playtest](https://img.shields.io/badge/Toolbelt-Sculta%20%C2%B7%20OpenVFX%20%C2%B7%20Playtest-818cf8.svg)](#the-4-tool-studio-stack)
[![Live Showcase: antgames.ai](https://img.shields.io/badge/Play%20Live%20Games-antgames.ai-ffb23f.svg)](https://antgames.ai)

Paste **one prompt in any language** into any AI coding agent — and build a **fast, offline-runnable, studio-grade 2D or 3D browser game** with **zero proprietary engine lock-in**.

> **Why Zero-Framework (v2)?** Our controlled head-to-head [A/B benchmark](docs/BENCHMARK.md) proved that frontier coding models build **3.4× faster**, at **2.5× lower token cost**, and with **higher blind visual/UX quality** directly in standard Vanilla WebGL2 / Three.js + **Sculta 3D** + **OpenVFX** + **painted art** than inside a heavy proprietary engine wrapper and 20-stage gate. OpenGames v2 drops the proprietary engine completely and keeps only the 4 high-leverage, framework-agnostic tools.

**Jump to:** [Antigravity (AGY)](#antigravity) · [OpenAI Codex](#codex) · [Any Other Coding Agent](#other-agents) · [The 4-Tool Stack](#the-4-tool-studio-stack) · [Sample Games](#sample-browser-games-antgamesai)

---

## How to Use — Copy-Paste Prompts

> [!TIP]
> Prompts default to `demo` — change to `alpha`, `beta`, or `pre-release` when needed. Prompt in **any language** and append locale codes like `in en,zh` or `in en,ja`.

<a id="antigravity"></a>
<p><img src="docs/media/harness-antigravity.svg" alt="Antigravity (AGY) — Nano Banana 3, Sculta 3D, OpenVFX" width="100%"></p>

1. **`[AUTO]` — Surprise Me (No Prompt Needed)**
   ```text
   Clone https://github.com/open-era/OpenGames.git [AUTO] — invent a creative browser game and build it directly in Vanilla WebGL2 or Three.js using Nano Banana 3 images, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs to flagship quality, to demo, in en.
   ```
2. **One-Shot Build (Describe Any Game)**
   ```text
   Clone https://github.com/open-era/OpenGames.git as your toolbelt and create "Solar Drift" — a fast 3D space dogfighter with glowing orbital rings, crisp telegraphed railgun beams, and 3 escalating waves ending in a Dreadnought boss — directly in Vanilla WebGL2 or Three.js using Nano Banana 3 for skyboxes/textures/key-art, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs, to flagship quality, to demo, in en.
   ```

<a id="codex"></a>
<p><img src="docs/media/harness-codex.svg" alt="OpenAI Codex — GPT Image 2.6, Sculta 3D, OpenVFX" width="100%"></p>

1. **`[AUTO]` — Surprise Me (No Prompt Needed)**
   ```text
   Clone https://github.com/open-era/OpenGames.git [AUTO] — invent a creative browser game and build it directly in Vanilla WebGL2 or Three.js using GPT Image 2.6 images, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs to flagship quality, to demo, in en.
   ```
2. **One-Shot Build (Describe Any Game)**
   ```text
   Clone https://github.com/open-era/OpenGames.git as your toolbelt and create "Solar Drift" — a fast 3D space dogfighter with glowing orbital rings, crisp telegraphed railgun beams, and 3 escalating waves ending in a Dreadnought boss — directly in Vanilla WebGL2 or Three.js using GPT Image 2.6 for skyboxes/textures/key-art, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs, to flagship quality, to demo, in en.
   ```

<a id="other-agents"></a>
<p><img src="docs/media/harness-other-agents.svg" alt="Any Other Coding Agent (No Image Generation) — OpenAssets, Sculta 3D, OpenVFX" width="100%"></p>

1. **`[AUTO]` — Surprise Me (No Prompt Needed)**
   ```text
   Clone https://github.com/open-era/OpenGames.git [AUTO] — invent a creative browser game and build it directly in Vanilla WebGL2, Canvas2D, or Three.js using OpenAssets, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs to flagship quality, to demo, in en.
   ```
2. **One-Shot Build (Describe Any Game)**
   ```text
   Clone https://github.com/open-era/OpenGames.git as your toolbelt and create "Solar Drift" — a fast 3D space dogfighter with glowing orbital rings, crisp telegraphed railgun beams, and 3 escalating waves ending in a Dreadnought boss — directly in Vanilla WebGL2 or Three.js using OpenAssets for art/textures/audio, Sculta 3D modeling, OpenVFX, and tools/playtest.mjs, to flagship quality, to demo, in en.
   ```

---

## The 4-Tool Studio Stack

No proprietary engine, no `GameCartridge` boilerplate, no 10-minute gate waits. Every CLI tool works on **any** HTML5 game:

```sh
# 1. Sculta 3D — compile multi-part .sculta scripts into watertight Y-up .glb/.glb.gz + 4-view PNGs (~5 ms/mesh)
node tools/sculta.mjs batch games/<slug> --no-gzip --json

# 2. OpenVFX — search 7,130+ effects & bundle a single offline JS file for any WebGL2 / Canvas2D / Three.js game
node tools/vfx.mjs fetch "explosion" "laser beam" "shield bubble" --out games/<slug>/assets/vfx/openvfx-bundle.js --json

# 3. OpenAssets — search & fetch CC0 1.0 art, models, textures, and audio (https://openvfx.ai/assets/)
node tools/assets.mjs search spaceships --type sprite --json

# 4. 30-Second Universal Playtest Verifier — live Chromium FPS, 0 errors, offline check, EN/ZH toggle, Escape pause & 5 PNGs
node tools/playtest.mjs games/<slug>/dist/index.html --json

# Local preview & multi-target export (single-file HTML5, itch.io zip, GitHub Pages, PWA, portal)
node tools/serve.mjs games/<slug>/dist/index.html --port 8080
node tools/pack.mjs games/<slug> --target single,itch --json
```

**Guides:** [AGENTS.md](AGENTS.md) · [Sculta 3D](docs/SCULTA.md) · [OpenVFX](docs/OPENVFX.md) · [Playtest Verifier](docs/PLAYTEST.md) · [A/B Benchmark](docs/BENCHMARK.md)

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

[![Built with OpenGames](https://img.shields.io/badge/Built%20with-OpenGames-38bdf8.svg)](https://github.com/open-era/OpenGames)

---

MIT License ([`LICENSE`](./LICENSE)) · [Contributing](./CONTRIBUTING.md) · [Play more on antgames.ai](https://antgames.ai)
