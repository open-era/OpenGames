# OpenVFX Standalone Guide (Vanilla WebGL2, Canvas2D & Three.js)

[OpenVFX](https://openvfx.ai/) provides 7,130+ procedural browser VFX (explosions, muzzle flashes, beams, shields, trails, lightning, floating damage/combo popups) via its **Website API** (`https://openvfx.ai/api/search`) and **MCP Server** (`https://openvfx.ai/mcp`, `.mcp.json`) — with zero repo bloat and zero proprietary engine lock-in.

## 1. CLI Commands (`tools/vfx.mjs`)

```sh
# Search up to 50 plain-language effect queries in one call
node tools/vfx.mjs api-search "muzzle flash" "fire explosion" "shield bubble" "damage number" --json

# Inspect parameters, timing, and variants for a specific effect ID
node tools/vfx.mjs api-info explosion.blast --json

# Search, download (cached in .cache/openvfx/), and bundle a single offline JS file for ANY game
node tools/vfx.mjs fetch "muzzle flash" "fire explosion" "shield bubble" "damage number" \
  --out games/<slug>/assets/vfx/openvfx-bundle.js --host canvas2d --json
```

*Host options for `--host`: `full` (default `openvfx.js`), `canvas2d` (lightweight Canvas2D overlay runtime), `3d`, or `2d` (automatically falls back to `openvfx.js` if a host-scoped build is unavailable).*

## 2. Using the Offline OpenVFX Bundle in Any Game

Embed or load `openvfx-bundle.js` in `dist/index.html` (100% offline, zero CDN requests at runtime):

```html
<script src="./assets/vfx/openvfx-bundle.js"></script>
<!-- Or inline directly inside your single-file dist/index.html build script -->
```

### Canvas2D / HUD Overlay (Works Over Both 2D & Vanilla WebGL2 / Three.js 3D!)
A lightweight transparent `<canvas id="vfx-overlay">` layered over your WebGL2 / Three.js viewport lets you trigger crisp 60 FPS OpenVFX explosions, hit flashes, shields, and floating combat/score popups (`x8 +960`, `-13`) at projected 2D screen coordinates (`project3DToScreen(worldPos)`) with zero shader conflicts:

```js
const vfxCanvas = document.getElementById('vfx-overlay');
const vfxCtx = vfxCanvas.getContext('2d');
const fx = OpenVFX.createVfx({
  effects: OpenVFX.EFFECTS,
  theme: OpenVFX.neon, // also OpenVFX.grim, OpenVFX.warm, etc.
  yDown: true,
  sceneImage: false,
  unit: 64,
});
const bridge = OpenVFX.createCanvas2dBridge();

// Trigger at any projected screen coordinate (x, y):
fx.play('explosion.cluster', { x: screenX, y: screenY, element: OpenVFX.fire, scale: 1.1 });
fx.play('text.damage-number', { x: screenX, y: screenY - 24, text: '+250' });

// Inside your main requestAnimationFrame loop:
fx.update(Math.min(dt, 0.05));
vfxCtx.clearRect(0, 0, vfxCanvas.width, vfxCanvas.height);
bridge.draw(vfxCtx, fx);
```

### Best Practices
- **Match effect archetype to theme:** Pass `--archetype vehicle|humanoid|creature|tabletop|abstract` to `fetch` so vehicle/starfighter games never pull humanoid footstep/dash silhouettes.
- **Layer with 3D geometry:** Use OpenVFX for punchy bursts, hit flashes, shields, and popups alongside custom 3D volumetric beams/trails so effects read crisply at `1280×720`.
