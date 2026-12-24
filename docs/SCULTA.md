# Sculta 3D Modeling & Painted PBR Asset Pipeline in OpenGames

[Sculta](https://github.com/wrong-nebula/sculta) is built into the OpenGames 3D stack (`tools/sculta.mjs`) as the primary fast, pure-Rust headless 3D polyhedral & B-rep modeling engine (~5 ms per watertight `.glb.gz`, 89× faster than Blender, built-in 4-view studio PNG previews, automatic native/WASM detection). Pair **full multi-part Sculta `.glb.gz` modeling** with **painted PBR textures, equirectangular skyboxes, and title key-art** — **Antigravity (AGY) uses Nano Banana 3 (`image-generator`)**, **Codex uses GPT Image 2.6** — and **built-in OpenVFX 3D** for AAA-grade `Stage3D` titles.

## 1. CLI Commands (`tools/sculta.mjs`)

```sh
# Print detected native binary or npx sculta-3d WASM runtime
node tools/sculta.mjs info --json

# Print the 485-token Sculta-Pipe language reference (plus topics: deform, uv, curves, scene)
node tools/sculta.mjs spec
node tools/sculta.mjs spec --topic uv

# Compile one .sculta model -> Y-up gzipped .glb.gz + 4-view studio PNG preview
node tools/sculta.mjs eval games/<slug>/assets/sculta/hero.sculta --out games/<slug>/assets/models/hero.glb.gz --render games/<slug>/.shots/sculta/hero.png --json

# Batch-compile every assets/sculta/*.sculta -> assets/models/*.glb.gz + 4-view PNGs AND auto-register in game.json build.data!
node tools/sculta.mjs batch <slug> --json
```

## 2. Writing AAA Multi-Material `Sculta-Pipe` Models

Sculta models in **Z-up** meters (`tools/sculta.mjs` automatically converts to **Y-up** for Three.js `Stage3D`!). Always include `| smooth(angle=35)` and `| unwrap(angle=45, margin=0.01)` on textured parts so Three.js PBR albedo/normal maps wrap cleanly with zero seam glitches:

```python
# games/<slug>/assets/sculta/vanguard.sculta (multi-part --scene export)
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

thrusters = pipe(0.24, 0.16, 0.55) | rot(90, 0, 0) | move(0.42, -2.15, 0.0)
  | mat("thruster_glow", color=(0.25, 0.92, 1.0), metallic=0.3, roughness=0.2, emissive=(0.35, 0.85, 1.0))
thruster_l = thrusters | mirror("x")
```

**Studio Craft Rules for Sculta Assets**:
- Inspect every 4-view `.shots/sculta/<name>.png` with `Read` BEFORE assembling gameplay!
- Use multi-part named bindings (`hull`, `wings`, `canopy`, `turrets`, `trim`, `thrusters`) with distinct PBR `mat(...)` names so Three.js can bind painted PBR textures (`hull_armor.jpg`) to armor materials while preserving emissive/glass accents!
- Never rely on single-box/sphere mashups: combine `loft`, `extrude2d`, `revolve`, `bevel`, `cut`, `smooth_add`, `radial`, and `mirror`.
- Keep combat hit-flashes subtle (`mix <= 0.35` emissive rim, never opaque `1.0` white blobs) and keep 3D OpenVFX shields translucent (`opacity <= 0.45`) so sculpted Sculta hulls stay razor-sharp in action!
- For vehicles/starfighters, avoid humanoid dash effects (`buff.dash-afterimage-streak`) — bind `vehicle.boost` / `trail.*` instead, and pair `meta.titleLayout: 'bottom-bar'` with an upper-sky painted crest for unobstructed 3D title vistas.

## 3. Loading Sculta `.glb.gz` + Painted PBR Textures & Skybox in `Stage3D`

Register assets in `games/<slug>/game.json` (`tools/sculta.mjs batch` auto-registers models; add textures under `build.data`):

```json
"build": {
  "data": {
    "models/vanguard.glb.gz": "assets/models/vanguard.glb.gz",
    "textures/skybox.jpg": "assets/textures/skybox_orbital.jpg",
    "textures/deck.jpg": "assets/textures/deck_citadel.jpg",
    "textures/hull.jpg": "assets/textures/hull_armor.jpg"
  }
}
```

Load cleanly offline in `Stage3D` (works identically over `http://` and `file://`):

```ts
import { THREE, loadNormalizedGlb, loadTexture3D } from '@engine/3d';

// 1) Equirectangular AAA skybox + real cosmic PBR reflections
const skyTex = await loadTexture3D('textures/skybox.jpg', { srgb: true });
skyTex.mapping = THREE.EquirectangularReflectionMapping;
stage.scene.background = skyTex;
const pmrem = new THREE.PMREMGenerator(stage.renderer);
stage.scene.environment = pmrem.fromEquirectangular(skyTex).texture;
pmrem.dispose();

// 2) Seamless painted orbital deck PBR material
const deckTex = await loadTexture3D('textures/deck.jpg', { srgb: true, repeat: [6, 6] });
const hullTex = await loadTexture3D('textures/hull.jpg', { srgb: true, repeat: [2, 2] });

// 3) Load Sculta .glb.gz + apply painted hull texture to armor sub-meshes
const heroAsset = await loadNormalizedGlb('models/vanguard.glb.gz', { targetSize: 3.2, pivot: 'center', castShadow: true });
const hero = heroAsset.instantiate();
hero.traverse((obj) => {
  if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
    if (!obj.material.name.includes('glass') && !obj.material.name.includes('glow')) {
      obj.material.map = hullTex;
      obj.material.needsUpdate = true;
    }
  }
});
```
