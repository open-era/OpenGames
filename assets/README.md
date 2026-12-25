# [OpenAssets](https://openvfx.ai/assets/) for OpenGames

> **Deprecation notice:** `https://openassets.antgames.ai/` is deprecated and redirects to [https://openvfx.ai/assets/](https://openvfx.ai/assets/).

[Browse previews](https://openvfx.ai/assets/) · [Pack index](https://openvfx.ai/assets/index.json) · [Full catalog](https://openvfx.ai/assets/catalog.json) · [Agent guide](https://openvfx.ai/assets/llms.txt) · [CC0 1.0](https://github.com/open-era/OpenAssets/blob/main/LICENSE.txt)

[Ant Games](https://antgames.ai/) releases the library under [CC0 1.0 Universal](https://github.com/open-era/OpenAssets/blob/main/LICENSE.txt). The [OpenAssets repository](https://github.com/open-era/OpenAssets) maintains the catalog and pack guides.

## Use from OpenGames

Run these commands from the OpenGames root. A fresh checkout searches the hosted catalog. Search, packs and show read metadata only.

```sh
node tools/assets.mjs packs --genre fantasy --json
node tools/assets.mjs search fox --genre casual --type model --json
node tools/assets.mjs show casual-models/fox --json
node tools/assets.mjs fetch casual-models/fox --out games/my-game/assets
```

Replace `my-game` with your game's folder name. Check dimensions, transparency, model extensions, duration and file size before downloading. Use `--no-draco` to filter out Draco-compressed models. Fetch verifies size and SHA-256, keeps matching files and refuses to overwrite changed files. Keep only the files your game uses in its own `assets/` directory.

## Offline search

Run `git clone https://github.com/open-era/OpenAssets.git ../OpenAssets` once, or set `OPENASSETS_DIR` to the root of an existing checkout. OpenGames prefers that checkout for the CLI and synchronous search API. Pass `--online` to query the hosted catalog explicitly. New file downloads still need a network connection.

For visual effects, see [OpenVFX](https://openvfx.ai/) and the [stage API](../docs/OPENVFX.md).
