# Sculta 3D Modeling Guide (Framework-Free)

> **OpenGames is retired: do not use it for new games.** Use [OpenVFX](https://openvfx.ai/llms.txt) for effects and [OpenAssets](https://openvfx.ai/assets/llms.txt) for art, models and sound. This page is kept for reference.

[Sculta](https://github.com/wrong-nebula/sculta) is a fast, pure-Rust / WASM headless 3D polyhedral & B-rep modeling engine (~5 ms per watertight `.glb` / `.glb.gz`, built-in 4-view studio PNG renders, automatic native/WASM detection). `tools/sculta.mjs` compiles `.sculta` scripts directly to **Y-up `.glb`** (or `.glb.gz`) for **Vanilla WebGL2** or **Three.js** with zero framework lock-in.

## 1. CLI Commands

```sh
# Detect local native sculta binary or npx sculta-3d WASM runtime
node tools/sculta.mjs info --json

# Print the concise Sculta-Pipe language reference (topics: deform, uv, curves, scene)
node tools/sculta.mjs spec
node tools/sculta.mjs spec --topic uv

# Compile one .sculta script -> Y-up .glb (or .glb.gz) + 4-view studio preview PNG
node tools/sculta.mjs eval games/<slug>/assets/sculta/hero.sculta --out games/<slug>/assets/models/hero.glb --render games/<slug>/.shots/sculta/hero.png --json

# Batch-compile every assets/sculta/*.sculta in any folder or games/<slug>
node tools/sculta.mjs batch games/<slug> --no-gzip --json
```

## 2. Writing Multi-Material `Sculta-Pipe` Models

Sculta models in **Z-up** meters (`tools/sculta.mjs` converts to **Y-up** automatically: `(x, y, z)_sculta -> (x, z, -y)_yup`, so **`+Y` in Sculta becomes `-Z` forward** and **`+Z` becomes `+Y` up**; `eval` and `batch` also report exact Y-up `bbox: { min, max, size }` in JSON). Always include `| smooth(35)` and `| unwrap(45)` on textured parts and name distinct PBR materials (`hull_armor`, `canopy_glass`, `thruster_glow`):

```python
hull = loft([
  (-2.2, [(-0.45,-0.22),(0.45,-0.22),(0.55,0.18),(-0.55,0.18)]),
  (-0.2, [(-0.85,-0.32),(0.85,-0.32),(0.92,0.34),(-0.92,0.34)]),
  ( 1.9, [(-0.18,-0.12),(0.18,-0.12),(0.14,0.10),(-0.14,0.10)]),
]) | bevel("sharp", 0.04) | smooth(35) | unwrap(45) | vcolor(ao=0.35, ambient=0.65)
  | mat("hull_primary", color=(0.88, 0.92, 0.97), metallic=0.68, roughness=0.32)

wing_r = extrude2d([(0.5,-0.8),(2.6,-1.6),(2.8,-1.1),(0.6,0.5)], -0.07, 0.07)
  | bevel("all", 0.025) | smooth(35) | unwrap(45)
  | mat("wing_armor", color=(0.24, 0.34, 0.48), metallic=0.72, roughness=0.30)
wing_l = wing_r | mirror("x")

canopy = sphere(0.52, segs=24) | scale(0.9, 1.8, 0.55) | move(0, 0.25, 0.32) | smooth(50)
  | mat("canopy_glass", color=(0.12, 0.78, 0.96), metallic=0.15, roughness=0.08, emissive=(0.05, 0.22, 0.35))
```

## 3. Loading `.glb` in Vanilla WebGL2 or Three.js

- **Vanilla WebGL2:** Embed the compiled `.glb` as base64 in your single-file bundler, decode the binary glTF 2.0 JSON + BIN chunks (~200 LOC), upload `POSITION` / `NORMAL` / `TEXCOORD_0` / `COLOR_0` + PBR material factors (`baseColorFactor`, `metallicFactor`, `roughnessFactor`, `emissiveFactor`) into VAOs, and pair with triplanar or UV-mapped painted albedo textures + per-world equirectangular skyboxes!
- **Three.js:** Load embedded `.glb` bytes cleanly offline with `GLTFLoader.parse(arrayBuffer, '', onLoad)` and pair with `PMREMGenerator` equirectangular skybox reflections (`scene.background` + `scene.environment`).
- **Always inspect every 4-view PNG** in `.shots/sculta/*.png` with `Read` before integrating models into gameplay!
