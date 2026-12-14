# OpenVFX in OpenGames

[OpenVFX](https://openvfx.ai/) powers all three OpenGames stages. Its MIT-licensed TypeScript runtime, effect library, themes and host adapters are checked into [`engine/vfx/`](../engine/vfx/). Building and playing a game needs no separate checkout, account or network connection once dependencies are installed. The exporter includes the [license](../engine/vfx/LICENSE) in single-file and split bundles.

## Play an effect

Send world events from the simulation to the renderer. Play each event once after `beginFrame`. Pass world coordinates, including `z` for 3D. The stage updates and draws effects automatically.

```ts
import type { RenderFrameContext } from '@engine';
import type { StageCanvas2D } from '@engine/2d';

function render(stage: StageCanvas2D, frame: RenderFrameContext, coins: readonly { x: number; y: number }[]) {
  stage.beginFrame(frame);
  // Paint the game world here.
  for (const { x, y } of coins) {
    stage.vfx.cue('pickup.coin', { x, y, text: '+10' });
  }
  stage.endFrame(frame);
}
```

- `stage.vfx.cue('hit.light', { x, y })` resolves the [event bindings](../engine/vfx/events/bindings.ts). Override or add bindings in the stage options.
- `stage.vfx.play('impact.hit-spark', { x, y, colors: '#ee9922' })` selects an effect directly. A custom definition from `defineEffect` also works.
- `stage.vfx.compose([{ event: 'hit.crit' }, { event: 'score.gain' }], { x, y })` starts a group. `sequence` plays steps in order.
- Save the returned handle to call `moveTo(x, y, z)`, `stop()` for a release, or `kill()` for immediate removal. Check `handle.alive` before reusing it across restarts. Set a finite `hold` for a looping effect or stop it yourself.
- In 2D, call `stage.vfx.draw()` once after the world and before any foreground notices to control layering. Otherwise `endFrame` handles it. WebGL2 draws before bloom. Canvas2D composites a transparent surface. Three.js renders meshes and lights in the stage scene.
- Import the public API from `@engine/vfx` only in rendering code. Keep simulation and content independent of the renderer.

## Settings and lifetime

| Stage factory | Example configuration |
| --- | --- |
| WebGL2 | `createStage2D(canvas, overlay, meta, { unit: 32 })` |
| Canvas2D | `createStageCanvas2D(canvas, overlay, meta, { pixelArt: true, vfx: { unit: 40, sound: false } })` |
| Three.js | `createStage3D(canvas, overlay, meta, { unit: 1, maxLights: 4 })` |

`unit` sets world units per effect unit. The defaults are 48 in 2D and 1 in 3D. Games can override the automatic `neon`, `pixel` or `toon` theme, density, events and styles. A supplied `effects` array replaces the installed list. Spread `EFFECTS` into the array to extend it.

The stage mounts a host on first use. The simulation clock freezes playback during pauses and hit-stop. Starting a run, rewinding time or changing reduced motion clears old handles. The renderer uses the run seed and `meta.vfxDensity`. The host routes feedback through `frame.juice` and the audio director. Use `sound: false` if `onAudio` already plays the event, and `feel: false` if the game owns its camera feedback. Call `stage.dispose()` when the cartridge releases the renderer.

Canvas2D works without WebGL2 through a simplified painter for OpenVFX particles, rings, text and ribbons. Custom GLSL layers and scene distortion require WebGL2. Design gameplay cues so they remain legible with reduced motion or the simplified painter.

The [3D starter](../templates/starter-3d/src/render/view.ts) moves two sustained OpenVFX trails with the craft. It keeps nozzle positions in craft space when a GLB replaces the original meshes. Adjust the offsets in [the craft rig](../templates/starter-3d/src/render/actors.ts) for a different model. [Drifting Voyager](../games/drifting-voyager/src/render/effects.ts) combines event bindings with localized labels and pixel spray.

## Migrating existing games

| Earlier helper | Use in a new renderer |
| --- | --- |
| `ParticleSystem2D`, `stage.particles`, `createBurstParticles3D` | Call `stage.vfx.cue('hit.light', position)` for a burst. |
| `createCanvas2DFx` | Call `stage.vfx.cue('pickup.coin', { x, y, text: '+10' })` for a pickup and label. |
| `createTrailRibbon3D` | Define an `fx.trail` layer with `defineEffect`, play it once, then call `handle.moveTo(x, y, z)` each frame. |

The earlier burst helpers use OpenVFX for motion and lifetime. The standalone ribbon mesh remains available to games that manage each sample and its width themselves. Remove manual stepping and drawing when switching to `stage.vfx`.

## Inspect or update the library

```sh
node tools/vfx.mjs list
node tools/vfx.mjs verify
node tools/vfx.mjs search pickup
node tools/vfx.mjs info pickup.coin --json
```

`list` and `verify` are offline. The [lock file](../engine/vfx/vfx.lock.json) records the registry revision, installed sets, effects and file hashes. Search and info read the [published registry](https://openvfx.ai/registry/index.json). Use `--from <registry-folder>` to use a local registry. The wrapper defaults to `--to engine` for installation commands.

Maintainers can run `node tools/vfx.mjs update` to refresh the locked set or `node tools/vfx.mjs add <id>` to install a new effect. Review the source and lock changes together. Keep game-specific effects outside the vendored directory. The upstream [installer](https://openvfx.ai/registry/vfx.mjs) has a separate SHA-256 pin in [the verification tests](../tools/vfx.test.mjs). Preserve the original bytes on all platforms.

After updating, run `npm run vfx:verify`, `npm test`, and `npm run test:e2e`. The browser suite checks rendered pixels, pause, restart, reduced motion, all installed effects and the four starter templates.
