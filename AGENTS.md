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

It needs `npm install` and a local Chrome or Edge. Look at its screenshots in `games/<slug>/.shots/playtest/` and fix real defects in one pass.

## 3D models (optional)

Put `.sculta` scripts in `games/<slug>/assets/sculta/`, then run:

```sh
node tools/sculta.mjs batch games/<slug> --no-gzip --json
```

Axes: in `.sculta` the nose points along +Y and up is +Z. The output GLB is Y-up with the nose along -Z. Language reference: `node tools/sculta.mjs spec`. Preview images land in `.shots/sculta/`.

## Effects (optional)

Send every effect you need in one call to the OpenVFX MCP tool `find_effects`, or `https://openvfx.ai/api/search?q=hit+spark&q=coin+pickup&format=code&look=dark+painterly+teal`. Always give `look`: your own game's art style, mood and colors. Then look at each effect in the running game and fix any that clash or hide the action. The answer lists script files. For offline use, join them in the listed order into one local file and inline it:

```sh
curl -sS URL1 URL2 > games/<slug>/vfx.js
```

Mounting and options: https://openvfx.ai/registry/llms.txt

## Assets (optional)

CC0 art, models and audio. Ask for everything in one call; each result is one short line with its address:

```sh
curl -sS "https://openvfx.ai/api/assets/search?format=text&limit=3&q=goblin+sprite&q=arrow+icon&q=battle+music"
```

Download with `curl`, look at each picture before using it, and keep one art style. Shrink large files, then put the ones you use inside the built page.

## Maintainers

How OpenGames, OpenVFX, OpenAssets and the website fit together is in `MAP.md` of the private `OpenVFX-site` repository. Building a game never needs it.
