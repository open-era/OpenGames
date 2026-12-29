# OpenGames agent guide

If the request names a game or says `[AUTO]`, start now without asking questions.

## Build & Check

Any 2D/3D genre (WebGL2, Canvas2D, Three.js) in `games/<slug>/`; ship one offline `games/<slug>/dist/index.html` (zero network requests). Write this hook **with the game from the start**:

```js
window.__game = { step(dt){}, state(){ return { wave, hp, money, over }; }, go: { title(){}, play(){}, boss(){}, win(){}, lose(){} } };
```

Pack (`assets.js`, `vfx.js`, `game.js` -> `dist/index.html`) and verify (**replaces custom build, screenshot, and bot scripts**):

```sh
node tools/pack.mjs games/<slug>
node tools/playtest.mjs games/<slug>/dist/index.html --states title,play,boss,win,lose --bot games/<slug>/bot.js --json
```

Needs `npm install` + Chrome/Edge (`--help` lists flags/fields; skip source). Inspect `games/<slug>/.shots/playtest/` and fix defects in one pass. `games/<slug>/bot.js`:

```js
export default (s, { skill, rand, game }) => { if (!s.over && rand() < (skill === 'skilled' ? 0.9 : 0.4)) game.act?.(s); };
```

## Craft

- Frame action at 1280x720 (separate player, threats, and goals from background by light/color) and telegraph attacks.
- Escape pauses/resumes; add sound toggle; save best score in `localStorage`. In 3D, set `scene.environment` (metal not black) and add screen-edge markers for off-screen threats/objectives.

## 3D models (optional)

Put `.sculta` in `games/<slug>/assets/sculta/`, run `node tools/sculta.mjs batch games/<slug> --no-gzip --json` (nose +Y, up +Z -> GLB Y-up, -Z). Spec: `node tools/sculta.mjs spec`; previews: `.shots/sculta/`.

## Effects (optional)

Write simple sparks/flashes/rings yourself; use OpenVFX for hard effects. Query once via MCP `find_effects` or `https://openvfx.ai/api/search?q=explosion&q=portal&format=code&look=dark+teal&engine=canvas2d` (pass `look` + `engine`: `canvas2d`, `webgl`, `three`, `phaser`, `pixi`):

```sh
curl -fsSL --retry 3 --retry-all-errors "https://openvfx.ai/bundle.js?effects=id1,id2&engine=canvas2d" -o games/<slug>/vfx.js
```

Check live and fix clashes. Guide: https://openvfx.ai/llms.txt

## Assets (optional)

CC0 art, animated characters, models, sounds, and music ready to draw/play. Search once by keyword or MCP `find_assets` (never download a pack/category list):

```sh
curl -sS --retry 3 --retry-all-errors "https://openvfx.ai/api/assets/search?format=code&view=side&same_style=1&q=goblin+enemy&q=archer+tower&q=bow+shot+sound&q=battle+music"
```

`view`: `side`, `top-down`, `isometric`, `front`, `3d`. One clean set ID includes all animations and levels (no separate frame/level fetches). Reply gives one `format=js` URL, `Preview` PNG (swap ID to change; `char=60` sizes), and ready lines. Save to `games/<slug>/assets.js`:

```sh
curl -fsSL --retry 3 --retry-all-errors "<script address>" -o games/<slug>/assets.js
```

Use: `await Assets.ready`, `Assets.draw(ctx, 'goblin_enemy', { x, y, height: 60, anim: 'walk', t, flip })`, `Assets.play('bow_shot')`, `Assets.music('battle')`. `Assets.draw` supports `tint`, `tintAmount`, `shadow: true`, `level`, `scroll`; also Assets.play(name, { volume, rate, gap }), Assets.music(name, { volume, fade }), Assets.image(name, { anim, frame, level }). Guide: https://openvfx.ai/assets/llms.txt

## Maintainers

Cross-repo map: `MAP.md` in private `OpenVFX-site`. Building a game never needs it.
