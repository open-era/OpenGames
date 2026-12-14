# Contributing to OpenGames

Thanks for helping. OpenGames is MIT licensed, and every contribution is released under the same licence.

## Ways to help

- **Show your game.** Add it to "Made With OpenGames" in the README: one line with the name, a play link and your repository.
- **Report a bug.** Open an issue with the game slug, the command you ran, what you expected and what happened. Include the browser and OS for rendering bugs.
- **Fix or improve the engine.** Look for issues labelled `good first issue` or `help wanted`, or open an issue first for anything large.
- **Improve the docs.** Typos, unclear steps and missing examples in `README.md`, `AGENTS.md` or `docs/` are all welcome.

## Before you open a pull request

1. `npm install`
2. Run `npm test` and, for a game, `node tools/audit.mjs <slug> --json`. For rendering changes, run `npm run test:e2e` in Chromium.
3. Keep each pull request to one change, with a short title that says what it does.
4. Strict TypeScript: no `any`, no `@ts-ignore`.

## Effects and assets

The [OpenVFX runtime](docs/OPENVFX.md) is pinned in `engine/vfx/`. Keep its source bytes intact and verify updates with `npm run vfx:verify`. Put game-specific effects in `games/<slug>/src/render/`. Commit game source, metadata and tests. Builds and screenshots are generated locally.

Contribute reusable art, models, music and sounds to [OpenAssets](https://github.com/open-era/OpenAssets) (CC0 1.0). See the [search and download guide](assets/README.md).
Only add assets you made yourself or that are CC0.
