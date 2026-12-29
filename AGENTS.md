# OpenGames agent guide

If the request names a game or says `[AUTO]`, start now without asking questions.

## Build

Any genre, 2D or 3D, in plain WebGL2, Canvas2D or Three.js, inside `games/<slug>/`. Ship one file, `games/<slug>/dist/index.html`, that works offline with no network requests.

## Craft

- Frame the action so it reads at 1280x720; separate player, threats and goals from the background by light and color.
- In 3D, set `scene.environment` (or an equivalent environment light) so metal is not black.
- Telegraph attacks before they land.
- In 3D, point to off-screen threats and objectives with screen-edge markers.
- Escape pauses and resumes. Give a sound toggle. Save the best score in `localStorage`.

## Check

```sh
node tools/playtest.mjs games/<slug>/dist/index.html --json
```

Needs `npm install` and Chrome or Edge; run `node tools/playtest.mjs --help` for flags, checks and JSON fields (no need to read its source). Inspect `games/<slug>/.shots/playtest/` and fix real defects in one pass.

## 3D models (optional)

Put `.sculta` scripts in `games/<slug>/assets/sculta/`, then run:

```sh
node tools/sculta.mjs batch games/<slug> --no-gzip --json
```

Axes: in `.sculta` the nose points along +Y and up is +Z. The output GLB is Y-up with the nose along -Z. Language reference: `node tools/sculta.mjs spec`. Preview images land in `.shots/sculta/`.

## Effects (optional)

Write simple sparks, flashes and rings yourself; use OpenVFX for effects that are hard to make well. Query everything in one call via MCP `find_effects` or `https://openvfx.ai/api/search?q=explosion&q=portal&format=code&look=dark+teal&engine=canvas2d` (always pass `look` and `engine`: `canvas2d`, `webgl`, `three`, `phaser`, `pixi`). Fetch runtime + effects as one offline file and inline it:

```sh
curl -fsSL --retry 3 --retry-all-errors "https://openvfx.ai/bundle.js?effects=id1,id2&engine=canvas2d" -o games/<slug>/vfx.js
```

Check effects live and fix any that clash or hide the action. Quick guide: https://openvfx.ai/llms.txt

## Assets (optional)

CC0 art, animated characters, models, sounds and music that arrive ready to draw and play. Search once by keyword with everything the game needs, or call MCP `find_assets`; never download a pack or category list:

```sh
curl -sS --retry 3 --retry-all-errors "https://openvfx.ai/api/assets/search?format=code&view=side&same_style=1&q=goblin+enemy&q=archer+tower&q=bow+shot+sound&q=battle+music"
```

`view` is `side`, `top-down`, `isometric`, `front` or `3d`. The reply has one script address (`format=js`: pictures, animations, audio and a tiny `Assets` runtime) and one ready line per item. Look at the picks and alternatives with the `Preview` address in the reply (one labelled PNG); to swap one, change its ID in the script address. Add `char=60` (your character height in pixels) to size everything. Save the script and inline it:

```sh
curl -fsSL --retry 3 --retry-all-errors "<script address>" -o games/<slug>/assets.js
```

Then use its ready lines: `await Assets.ready`, `Assets.draw(ctx, 'goblin_enemy', { x, y, height: 60, anim: 'walk', t, flip })`, `Assets.play('bow_shot')`, `Assets.music('battle')`. If the script starts with an `Omitted` comment, fetch the next script address it names too. Zip, JSON and other options: https://openvfx.ai/assets/llms.txt

## Maintainers

How OpenGames, OpenVFX, OpenAssets and the website fit together is in `MAP.md` of the private `OpenVFX-site` repository. Building a game never needs it.
