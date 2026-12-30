# OpenGames build rules (old, kept for reference)

> **Retired.** Do not use this for new games. See [AGENTS.md](../AGENTS.md).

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

## Maintainers

Cross-repo map: `MAP.md` in `OpenVFX-site` (games never need it).
