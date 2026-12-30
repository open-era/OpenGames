# OpenGames agent guide

> **Retired: no longer useful for new games.** Coding agents now package and test games by themselves. Use [OpenVFX](https://openvfx.ai/llms.txt) for effects and [OpenAssets](https://openvfx.ai/assets/llms.txt) for art, models and sound.

If a game is named or `[AUTO]`, start immediately without asking.

## Build & Check

Build in `games/<slug>/`; ship one offline `dist/index.html` (0 network reqs). Add **from the start**:

```js
window.__game = { step(dt){}, state(){ return { wave, hp, money, over }; }, go: { title(){}, play(){}, boss(){}, win(){}, lose(){} } };
```

Pack (`assets.js`, `vfx.js`, `game.js`) & check (**replaces custom build/shot/sim scripts**):

```sh
node tools/pack.mjs games/<slug>
node tools/playtest.mjs games/<slug>/dist/index.html --states title,play,click:640x360,key:Space,shot:spell,win,lose --bot games/<slug>/bot.js --plans good,poor,nothing
```

Needs `npm install` + Chrome/Edge (`--help`). `--states`: `go.<name>`, `click:XxY`, `key:K`, `wait:S`, `shot:L` on 1 sheet. `--plans`: 1 row/plan (`--speed` sets cadence/delay; warns if `poor`/`nothing` wins, `good` loses, or runs match). Shots: `.shots/playtest/`. `bot.js` (no random):

```js
export default (s, { game, plan }) => {
  if (s.over || plan === 'nothing') return;
  if (plan === 'poor') return game.buildBasic?.(s);
  game.act?.(s); // good
};
```

## Craft

- Frame 1280x720 (contrast player/threats/goals from bg); telegraph attacks.
- Escape pauses; sound toggle; save best in `localStorage`. 3D: set `scene.environment` (no black metal) and off-screen edge markers.

## 3D models (optional)

Put `.sculta` in `games/<slug>/assets/sculta/`, run `node tools/sculta.mjs batch games/<slug> --no-gzip --json` (nose +Y, up +Z -> GLB Y-up, -Z). Spec: `sculta.mjs spec`; previews: `.shots/sculta/`.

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

Cross-repo map: `MAP.md` in `OpenVFX-site` (games never need it).
