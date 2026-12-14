# OpenGames 36-Axis Composable Universal Game Matrix

OpenGames decouples **art direction**, **genre**, **play style**, **camera perspective**, **render mode / viewport orientation**, **world setting**, **progression loop**, **audio soundscape**, **physics / sim model**, **player structure**, **difficulty curve**, **world generation**, **HUD & UI presentation**, **narrative tone**, **lighting mood**, **meta-progression**, **pacing & tempo**, **control scheme & accessibility**, **color palette & accessibility mood**, **fail-state & recovery economy**, **combat & conflict resolution style**, **AI & NPC behavior**, **VFX particle & flash density**, **target session length**, **economy & resource model**, **narrative & dialogue delivery**, **physics movement & control feel**, **camera juice & motion framing**, **progression curve**, **world scale**, **sound mix**, **UI density**, **accessibility preset**, **procedural audio foley**, **animation & motion style**, and **scoring & victory structure** into thirty-six independent, composable axes (`engine/core/art-recipes.ts`, `engine/core/art-recipes-data.ts`, `engine/core/art-recipes-data-ext.ts`, `engine/core/art-recipes-data-ext2.ts`, `engine/core/genre-catalog.ts`, `engine/core/matrix-axes.ts`, `engine/core/matrix-axes-ext.ts`, `engine/core/matrix-axes-adv.ts`, `engine/core/matrix-axes-ops.ts`, `engine/core/runtime-recipes.ts`, `engine/core/runtime-recipes-ext.ts`, `engine/core/matrix-prompt.ts`, `engine/core/matrix.ts`). Pick any combination via `node tools/new-game.mjs` (or `--from-prompt "..."` / `--preview`) or compose defaults programmatically with `composeGameBlueprint(...)` from `@engine/matrix`.

Inspect the full live catalog, preview natural-language mapping, or roll a random blueprint from the CLI at any time:

```bash
node tools/new-game.mjs --list-matrix --json
node tools/new-game.mjs --auto --preview --json
```

### Natural-Language & Multilingual Mapping (No Exact IDs Needed)

You never need to memorize or type English kebab-case matrix IDs word-for-word. Describe any visual vibe, setting, or mechanic naturally in **any language** (English, 中文, 日本語, 한국어, Español, Français, Deutsch, etc.); `--from-prompt` and the agent's semantic reasoning map similar meanings to the best-fit axes automatically (or use `custom` + `themeOverrides` for bespoke styles).

### `[AUTO]` Surprise-Me Mode

Too lazy to even prompt? Include `[AUTO]` in a chat prompt — or run `node tools/new-game.mjs --auto [--seed <n>] [--preview] [--json]` — to roll a cohesive, warning-free 36-axis game blueprint automatically. Combine `--auto` with any explicit flag (such as `--mode 3d`, `--quality flagship`, or `--i18n zh,en`) to lock just the axes you care about while randomizing the rest.

---

## Axis 1 — 100 Art Directions (`--art` / `meta.artStyle`)

Every art direction defines a complete visual recipe: shell `themeOverrides` (with CJK-safe typography), `Palette2D` colors, `Preset3DConfig` overrides, procedural surface/terrain/PBR/backdrop defaults, outline & grain/dither hints, pixel-art snapping, and calibrated HDR bloom (including **`bloomStrength: 0`** for crisp pixel, ink, painterly, schematic, and tabletop aesthetics).

| `ArtStyleId` (`--art`) | Label | Base Preset | Bloom (`str / thresh`) | `pixelArt` | Surface | Terrain 2D | PBR Ground | Typography | Preferred Renderer |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `neon-cyber` | Neon Cyber | `neon-cyber` | `0.24 / 0.89` | `false` | `pixel-dither` | `dark-metal-deck` | `panel-armor` | `sans` | `2d` / `3d` |
| `sunny-stylized` | Sunny Stylized | `sunny-stylized` | `0.16 / 0.94` | `false` | `linen` | `meadow-grass` | `verdant-terrain` | `rounded` | `2d` / `3d` |
| `retro-crt` | Retro CRT | `retro-crt` | `0.22 / 0.90` | `true` | `pixel-dither` | `dark-metal-deck` | `weathered-basalt` | `mono` | `2d` / `3d` |
| `tactical-clean` | Tactical Clean | `tactical-clean` | `0.16 / 0.93` | `false` | `stone` | `dark-metal-deck` | `panel-armor` | `sans` | `2d` / `3d` |
| `orbital-hdr` | Orbital HDR | `orbital-hdr` | `0.24 / 0.88` | `false` | `stone` | `deep-space-nebula` | `weathered-basalt` | `sans` | `3d` / `2d` |
| `pixel-8bit` | 8-Bit Pixel | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `cobblestone` | `weathered-basalt` | `mono` | `canvas2d` |
| `pixel-16bit` | 16-Bit Pixel | `custom` | `0 / 1.0` | `true` | `pixel-dither` | `meadow-grass` | `verdant-terrain` | `mono` | `canvas2d` |
| `hand-painted-parchment` | Hand-Painted Parchment | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `terracotta-clay` | `serif` | `canvas2d` |
| `watercolor-storybook` | Watercolor Storybook | `sunny-stylized` | `0 / 1.0` | `false` | `linen` | `meadow-grass` | `verdant-terrain` | `serif` | `canvas2d` |
| `ink-cel-manga` | Ink & Cel Manga | `custom` | `0 / 1.0` | `false` | `parchment` | `halftone-paper` | `terracotta-clay` | `display` | `canvas2d` |
| `dark-gothic` | Dark Gothic | `custom` | `0.14 / 0.92` | `false` | `stone` | `cobblestone` | `weathered-basalt` | `serif` | `2d` / `3d` |
| `cozy-pastel` | Cozy Pastel | `sunny-stylized` | `0 / 1.0` | `false` | `linen` | `meadow-grass` | `verdant-terrain` | `rounded` | `canvas2d` |
| `tabletop-wood` | Tabletop Wood & Felt | `custom` | `0 / 1.0` | `false` | `wood` | `wood-planks` | `wood-planks` | `serif` | `canvas2d` |
| `noir-monochrome` | Noir Monochrome | `custom` | `0.08 / 0.94` | `false` | `stone` | `cobblestone` | `weathered-basalt` | `serif` | `2d` / `3d` |
| `synthwave-vapor` | Synthwave Outrun | `neon-cyber` | `0.25 / 0.88` | `false` | `pixel-dither` | `dark-metal-deck` | `panel-armor` | `display` | `2d` / `3d` |
| `voxel-blocky` | Voxel Blocky | `sunny-stylized` | `0.08 / 0.95` | `false` | `pixel-dither` | `voxel-grid` | `voxel-grid` | `mono` | `3d` / `2d` |
| `lowpoly-clay` | Low-Poly Clay | `sunny-stylized` | `0.06 / 0.96` | `false` | `linen` | `desert-sand` | `terracotta-clay` | `rounded` | `3d` / `2d` |
| `sci-fi-industrial` | Sci-Fi Industrial | `tactical-clean` | `0.18 / 0.91` | `false` | `stone` | `dark-metal-deck` | `brushed-alloy` | `mono` | `3d` / `2d` |
| `isometric-diorama` | Isometric Diorama | `sunny-stylized` | `0.12 / 0.94` | `false` | `stone` | `cobblestone` | `verdant-terrain` | `sans` | `3d` / `2d` |
| `minimalist-bauhaus` | Minimalist Bauhaus | `custom` | `0 / 1.0` | `false` | `linen` | `blueprint-grid` | `drafting-grid` | `sans` | `canvas2d` |
| `ukiyo-woodblock` | Ukiyo-e Woodblock | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `serif` | `canvas2d` |
| `papercraft-origami` | Papercraft Origami | `sunny-stylized` | `0 / 1.0` | `false` | `linen` | `meadow-grass` | `verdant-terrain` | `rounded` | `canvas2d` |
| `stained-glass` | Luminous Stained Glass | `custom` | `0.16 / 0.91` | `false` | `stone` | `cobblestone` | `stone-masonry` | `serif` | `2d` / `3d` |
| `monochrome-1bit` | Monochrome 1-Bit Dither | `custom` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `drafting-grid` | `mono` | `canvas2d` |
| `retro-gb-4shade` | Handheld 4-Shade Olive | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `weathered-basalt` | `mono` | `canvas2d` |
| `lowpoly-ps1` | Low-Poly 32-Bit PS1 | `custom` | `0.08 / 0.94` | `false` | `pixel-dither` | `cobblestone` | `stone-masonry` | `mono` | `3d` / `2d` |
| `comic-halftone` | Silver-Age Comic Halftone | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `terracotta-clay` | `display` | `canvas2d` |
| `rubberhose-1930s` | 1930s Rubberhose Ink | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `display` | `canvas2d` |
| `sumi-e-wash` | Sumi-e Ink Wash | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `stone-masonry` | `serif` | `canvas2d` |
| `art-deco-gilded` | Art Deco Gilded | `custom` | `0.16 / 0.91` | `false` | `stone` | `mosaic-tile` | `riveted-brass` | `display` | `2d` / `3d` |
| `blueprint-schematic` | Cyanotype Blueprint | `tactical-clean` | `0 / 1.0` | `false` | `blueprint` | `blueprint-grid` | `drafting-grid` | `mono` | `canvas2d` |
| `chalkboard-sketch` | Chalkboard Slate | `custom` | `0 / 1.0` | `false` | `chalk` | `paper-grain` | `weathered-basalt` | `rounded` | `canvas2d` |
| `bioluminescent-abyss` | Bioluminescent Abyss | `orbital-hdr` | `0.22 / 0.89` | `false` | `water` | `water-ripples` | `weathered-basalt` | `sans` | `2d` / `3d` |
| `botanical-herbarium` | Botanical Herbarium | `sunny-stylized` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `verdant-terrain` | `serif` | `canvas2d` |
| `embroidered-textile` | Embroidered Felt & Quilt | `sunny-stylized` | `0 / 1.0` | `false` | `woven-felt` | `woven-fabric` | `woven-textile` | `rounded` | `canvas2d` |
| `mosaic-byzantine` | Byzantine Ceramic Mosaic | `custom` | `0.06 / 0.95` | `false` | `mosaic` | `mosaic-tile` | `ceramic-mosaic` | `serif` | `canvas2d` |
| `steampunk-brass` | Steampunk Riveted Brass | `custom` | `0.14 / 0.92` | `false` | `wood` | `brass-rivets` | `riveted-brass` | `serif` | `2d` / `3d` |
| `analog-vhs` | Analog VHS Magnetic | `retro-crt` | `0.20 / 0.90` | `false` | `pixel-dither` | `dark-metal-deck` | `weathered-basalt` | `mono` | `2d` / `3d` |
| `y2k-liquid-chrome` | Y2K Liquid Chrome | `neon-cyber` | `0.22 / 0.89` | `false` | `frosted-glass` | `dark-metal-deck` | `brushed-alloy` | `display` | `2d` / `3d` |
| `risograph-duotone` | Risograph Duotone Print | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `terracotta-clay` | `display` | `canvas2d` |
| `cel-oceanic` | Cel-Shaded Oceanic | `sunny-stylized` | `0.12 / 0.93` | `false` | `water` | `water-ripples` | `verdant-terrain` | `rounded` | `2d` / `3d` |
| `tarot-occult` | Tarot Gold Filigree | `custom` | `0.10 / 0.93` | `false` | `parchment` | `paper-grain` | `stone-masonry` | `serif` | `canvas2d` |
| `paper-theater` | Cutout Paper Theater | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `serif` | `canvas2d` |
| `brutalist-concrete` | Brutalist Concrete | `tactical-clean` | `0.06 / 0.95` | `false` | `concrete` | `concrete-slabs` | `concrete-slabs` | `display` | `2d` / `3d` |
| `vector-wireframe` | Oscilloscope Vector | `neon-cyber` | `0.24 / 0.88` | `false` | `blueprint` | `blueprint-grid` | `drafting-grid` | `mono` | `2d` / `3d` |
| `gouache-storybook` | Gouache Storybook | `sunny-stylized` | `0 / 1.0` | `false` | `linen` | `meadow-grass` | `verdant-terrain` | `serif` | `canvas2d` |
| `kawaii-sticker` | Kawaii Die-Cut Sticker | `sunny-stylized` | `0 / 1.0` | `false` | `linen` | `paper-grain` | `terracotta-clay` | `rounded` | `canvas2d` |
| `frosted-glass` | Frosted Polar Glass | `tactical-clean` | `0.16 / 0.91` | `false` | `frosted-glass` | `snow-ice` | `snow-ice` | `sans` | `2d` / `3d` |
| `isometric-pixel` | Isometric Pixel Diorama | `custom` | `0 / 1.0` | `true` | `pixel-dither` | `voxel-grid` | `voxel-grid` | `mono` | `canvas2d` |
| `linocut-woodcut` | Linocut Woodcut Print | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `display` | `canvas2d` |
| `pastel-chalk-soft` | Soft Pastel Chalk | `sunny-stylized` | `0 / 1.0` | `false` | `chalk` | `paper-grain` | `terracotta-clay` | `rounded` | `canvas2d` |
| `neon-noir-rain` | Neon Noir Rain | `neon-cyber` | `0.22 / 0.89` | `false` | `water` | `cobblestone` | `weathered-basalt` | `sans` | `2d` / `3d` |
| `porcelain-delft` | Delft Blue Porcelain | `custom` | `0 / 1.0` | `false` | `porcelain` | `porcelain-tile` | `porcelain-tile` | `serif` | `canvas2d` |
| `retro-ega-16` | Retro 16-Color EGA | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `weathered-basalt` | `mono` | `canvas2d` |
| `terracotta-fresco` | Terracotta Wall Fresco | `custom` | `0 / 1.0` | `false` | `fresco` | `fresco-plaster` | `fresco-plaster` | `serif` | `canvas2d` |
| `hologram-wire` | Hologram Wire Projection | `orbital-hdr` | `0.24 / 0.88` | `false` | `circuit` | `circuit-trace` | `circuit-trace` | `mono` | `2d` / `3d` |
| `alchemy-manuscript` | Illuminated Alchemy Codex | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `stone-masonry` | `serif` | `canvas2d` |
| `cassette-futurism` | Cassette Futurism Hardware | `tactical-clean` | `0.12 / 0.93` | `false` | `circuit` | `circuit-trace` | `panel-armor` | `mono` | `2d` / `3d` |
| `solarpunk-ceramic` | Solarpunk Ceramic Garden | `sunny-stylized` | `0.12 / 0.94` | `false` | `porcelain` | `porcelain-tile` | `porcelain-tile` | `rounded` | `2d` / `3d` |
| `zine-collage` | DIY Punk Zine Collage | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `concrete-slabs` | `display` | `canvas2d` |
| `pico-micro-pixel` | Fantasy Console Micro-Pixel | `custom` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `voxel-grid` | `mono` | `canvas2d` |
| `nordic-tapestry` | Nordic Folk Wool Tapestry | `custom` | `0 / 1.0` | `false` | `woven-felt` | `woven-fabric` | `woven-textile` | `serif` | `canvas2d` |
| `amber-phosphor-crt` | Amber Phosphor Terminal | `retro-crt` | `0.20 / 0.90` | `true` | `circuit` | `circuit-trace` | `circuit-trace` | `mono` | `2d` / `3d` |
| `obsidian-gold-lacquer` | Obsidian & Kintsugi Gold | `custom` | `0.14 / 0.92` | `false` | `porcelain` | `mosaic-tile` | `weathered-basalt` | `serif` | `2d` / `3d` |
| `isometric-bauhaus` | Isometric Bauhaus | `custom` | `0 / 1.0` | `false` | `linen` | `blueprint-grid` | `drafting-grid` | `sans` | `canvas2d` |
| `vaporwave-mallsoft` | Vaporwave Mallsoft | `neon-cyber` | `0.20 / 0.90` | `false` | `marble` | `marble-vein` | `marble-vein` | `display` | `2d` / `3d` |
| `copperplate-etching` | Copperplate Etching | `custom` | `0 / 1.0` | `false` | `copper` | `copper-plate` | `copper-plate` | `serif` | `canvas2d` |
| `folk-paper-cutout` | Folk Paper Cutout | `sunny-stylized` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `serif` | `canvas2d` |
| `retro-cga-4color` | Retro CGA 4-Color | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `weathered-basalt` | `mono` | `canvas2d` |
| `retro-amiga-copper` | Retro Amiga Copper | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `cobblestone` | `panel-armor` | `mono` | `canvas2d` |
| `neon-synth-grid` | Neon Synth Grid | `neon-cyber` | `0.24 / 0.89` | `false` | `circuit` | `circuit-trace` | `circuit-trace` | `mono` | `2d` / `3d` |
| `pastel-crayon-sketch` | Pastel Crayon Sketch | `sunny-stylized` | `0 / 1.0` | `false` | `chalk` | `paper-grain` | `verdant-terrain` | `rounded` | `canvas2d` |
| `woodcut-grimoire` | Woodcut Grimoire | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `serif` | `canvas2d` |
| `biolum-coral-reef` | Bioluminescent Coral Reef | `orbital-hdr` | `0.22 / 0.89` | `false` | `water` | `water-ripples` | `verdant-terrain` | `rounded` | `2d` / `3d` |
| `cel-comic-noir` | Cel Comic Noir | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `concrete-slabs` | `display` | `canvas2d` |
| `marble-neoclassical` | Marble Neoclassical | `sunny-stylized` | `0.10 / 0.94` | `false` | `marble` | `marble-vein` | `marble-vein` | `serif` | `2d` / `3d` |
| `steampunk-blueprint` | Steampunk Copper Blueprint | `custom` | `0 / 1.0` | `false` | `copper` | `copper-plate` | `copper-plate` | `mono` | `canvas2d` |
| `ceramic-kintsugi` | Ceramic Kintsugi | `custom` | `0.10 / 0.94` | `false` | `porcelain` | `porcelain-tile` | `porcelain-tile` | `serif` | `canvas2d` |
| `minimal-zen-sand` | Minimal Zen Sand | `custom` | `0 / 1.0` | `false` | `zen-sand` | `sand-zen-rake` | `sand-zen-rake` | `serif` | `canvas2d` |
| `cartographic-atlas` | Cartographic Atlas | `custom` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `drafting-grid` | `serif` | `canvas2d` |
| `retro-c64-palette` | Retro C64 Palette | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `dither-matrix` | `weathered-basalt` | `mono` | `canvas2d` |
| `retro-dos-vga` | Retro DOS VGA | `retro-crt` | `0 / 1.0` | `true` | `pixel-dither` | `cobblestone` | `panel-armor` | `mono` | `canvas2d` |
| `claymation-felt-stop` | Claymation & Felt Stop-Motion | `sunny-stylized` | `0.08 / 0.94` | `false` | `woven-felt` | `woven-fabric` | `terracotta-clay` | `rounded` | `2d` / `3d` |
| `cyber-hologram-ui` | Cyber Hologram UI | `orbital-hdr` | `0.22 / 0.90` | `false` | `circuit` | `circuit-trace` | `energy-shield` | `mono` | `2d` / `3d` |
| `bauhaus-poster-bold` | Bauhaus Poster Bold | `custom` | `0 / 1.0` | `false` | `linen` | `blueprint-grid` | `drafting-grid` | `display` | `canvas2d` |
| `chinese-gongbi-silk` | Chinese Gongbi Silk | `custom` | `0 / 1.0` | `false` | `linen` | `paper-grain` | `porcelain-tile` | `serif` | `canvas2d` |
| `persian-miniature-gold` | Persian Miniature Gold | `custom` | `0.10 / 0.94` | `false` | `mosaic` | `mosaic-tile` | `ceramic-mosaic` | `serif` | `canvas2d` |
| `mayan-jade-carving` | Mayan Jade Carving | `custom` | `0.12 / 0.92` | `false` | `jade` | `jade-carving` | `jade-carving` | `serif` | `2d` / `3d` |
| `art-nouveau-mucha` | Art Nouveau Mucha | `custom` | `0.08 / 0.95` | `false` | `parchment` | `paper-grain` | `marble-vein` | `serif` | `canvas2d` |
| `noir-charcoal-sketch` | Noir Charcoal Sketch | `custom` | `0 / 1.0` | `false` | `chalk` | `paper-grain` | `concrete-slabs` | `serif` | `canvas2d` |
| `pop-art-screenprint` | Pop Art Screenprint | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `concrete-slabs` | `display` | `canvas2d` |
| `chalk-pastel-twilight` | Chalk Pastel Twilight | `custom` | `0.08 / 0.94` | `false` | `chalk` | `paper-grain` | `snow-ice` | `rounded` | `canvas2d` |
| `neon-arcade-carpet` | Neon Arcade Carpet | `neon-cyber` | `0.24 / 0.89` | `false` | `woven-felt` | `woven-fabric` | `woven-textile` | `display` | `2d` / `3d` |
| `greek-terracotta-vase` | Greek Terracotta Vase | `custom` | `0 / 1.0` | `false` | `terracotta-pottery` | `greek-terracotta` | `greek-terracotta` | `serif` | `canvas2d` |
| `nordic-runestone` | Nordic Runestone | `custom` | `0.10 / 0.93` | `false` | `runestone` | `runestone-slate` | `runestone-slate` | `serif` | `2d` / `3d` |
| `isometric-paper-craft` | Isometric Paper Craft | `sunny-stylized` | `0 / 1.0` | `false` | `parchment` | `paper-grain` | `wood-planks` | `sans` | `canvas2d` |
| `biopunk-chitin-glow` | Biopunk Chitin Glow | `orbital-hdr` | `0.22 / 0.89` | `false` | `stone` | `cobblestone` | `volcanic-rock` | `sans` | `2d` / `3d` |
| `pastel-risograph-zine` | Pastel Risograph Zine | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `woven-textile` | `rounded` | `canvas2d` |
| `monochrome-manga-tone` | Monochrome Manga Tone | `custom` | `0 / 1.0` | `false` | `halftone` | `halftone-paper` | `concrete-slabs` | `display` | `canvas2d` |
| `custom` | Custom Style | `custom` | `0.14 / 0.92` | `false` | `linen` | `dark-metal-deck` | `panel-armor` | `sans` | `any` (`2d`/`canvas2d`/`3d`/`custom`) |

> All 60 `preferCanvas2d: true` styles (`pixel-8bit`, `pixel-16bit`, `hand-painted-parchment`, `watercolor-storybook`, `ink-cel-manga`, `cozy-pastel`, `tabletop-wood`, `minimalist-bauhaus`, `ukiyo-woodblock`, `papercraft-origami`, `monochrome-1bit`, `retro-gb-4shade`, `comic-halftone`, `rubberhose-1930s`, `sumi-e-wash`, `blueprint-schematic`, `chalkboard-sketch`, `botanical-herbarium`, `embroidered-textile`, `mosaic-byzantine`, `risograph-duotone`, `tarot-occult`, `paper-theater`, `gouache-storybook`, `kawaii-sticker`, `isometric-pixel`, `linocut-woodcut`, `pastel-chalk-soft`, `porcelain-delft`, `retro-ega-16`, `terracotta-fresco`, `alchemy-manuscript`, `zine-collage`, `pico-micro-pixel`, `nordic-tapestry`, `isometric-bauhaus`, `copperplate-etching`, `folk-paper-cutout`, `retro-cga-4color`, `retro-amiga-copper`, `pastel-crayon-sketch`, `woodcut-grimoire`, `cel-comic-noir`, `steampunk-blueprint`, `ceramic-kintsugi`, `minimal-zen-sand`, `cartographic-atlas`, `retro-c64-palette`, `retro-dos-vga`, `bauhaus-poster-bold`, `chinese-gongbi-silk`, `persian-miniature-gold`, `art-nouveau-mucha`, `noir-charcoal-sketch`, `pop-art-screenprint`, `chalk-pastel-twilight`, `greek-terracotta-vase`, `isometric-paper-craft`, `pastel-risograph-zine`, `monochrome-manga-tone`) default to crisp Canvas2D surfaces (`bloomStrength: 0` on all 54 zero-bloom styles; subtle `0.06` glaze on `mosaic-byzantine`, `0.08` chalk/gilt sheen on `art-nouveau-mucha` & `chalk-pastel-twilight`, and `0.10` gold filigree/kintsugi sheen on `tarot-occult`, `ceramic-kintsugi`, & `persian-miniature-gold`) unless a 3D camera or explicit `--mode` overrides them.

---

## Axis 2 — 100 Genres (`--genre-id` / `meta.genreId`)

Each genre maps to a `GenreProfile` (controlling `VisualMetrics` framing & depth thresholds), default play style, camera, art style, render mode, orientation, and one of **55 opt-in genre playbooks** (`docs/genres/*.md`).

| `GenreId` (`--genre-id`) | `GenreProfile` | Default Play Style | Default Camera | Default Art Style | Mode | Orient | Min Focal / Layers | Playbook |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `action-survivor` | `avatar-action` | `twin-stick-aim` | `top-down` | `neon-cyber` | `2d` | `landscape` | `48px / 5` | `docs/genres/action-shooter.md` |
| `shmup-bullet-hell` | `avatar-action` | `realtime-action` | `vertical-scroll` | `synthwave-vapor` | `2d` | `portrait` | `48px / 5` | `docs/genres/action-shooter.md` |
| `brawler-beatemup` | `avatar-action` | `realtime-action` | `2.5d-oblique` | `ink-cel-manga` | `2d` | `landscape` | `64px / 5` | `docs/genres/brawler-fighting.md` |
| `platformer-metroidvania` | `platformer` | `precision-platformer` | `side-view` | `sunny-stylized` | `2d` | `landscape` | `64px / 5` | `docs/genres/platformer.md` |
| `endless-runner` | `platformer` | `precision-platformer` | `side-view` | `sunny-stylized` | `2d` | `landscape` | `64px / 5` | `docs/genres/platformer.md` |
| `puzzle-match-logic` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `cozy-pastel` | `canvas2d` | `any` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `word-trivia` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `minimalist-bauhaus` | `canvas2d` | `portrait` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `card-deckbuilder` | `pointer-puzzle` | `drag-and-drop` | `fixed-board` | `hand-painted-parchment` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/card-deckbuilder.md` |
| `board-tabletop` | `tactical-strategy` | `turn-based` | `fixed-board` | `tabletop-wood` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `tower-defense` | `tactical-strategy` | `realtime-with-pause` | `isometric` | `tactical-clean` | `3d` | `landscape` | `36px / 3` | `docs/genres/tactics-td.md` |
| `tactical-srpg` | `tactical-strategy` | `turn-based` | `isometric` | `isometric-diorama` | `2d` | `landscape` | `36px / 3` | `docs/genres/tactics-td.md` |
| `rts-4x` | `tactical-strategy` | `realtime-with-pause` | `isometric` | `tactical-clean` | `2d` | `landscape` | `36px / 3` | `docs/genres/tactics-td.md` |
| `physics-contraption` | `physics-builder` | `drag-and-drop` | `side-view` | `lowpoly-clay` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/physics-sandbox.md` |
| `city-base-builder` | `physics-builder` | `realtime-with-pause` | `isometric` | `isometric-diorama` | `3d` | `landscape` | `36px / 3` | `docs/genres/colony-management.md` |
| `tycoon-idle` | `physics-builder` | `idle-incremental` | `fixed-board` | `cozy-pastel` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/tycoon-idle.md` |
| `topdown-rpg-roguelike` | `narrative-rpg` | `realtime-action` | `2.5d-oblique` | `pixel-16bit` | `2d` | `landscape` | `36px / 3` | `docs/genres/narrative-rpg.md` |
| `visual-novel-narrative` | `narrative-rpg` | `narrative-choice` | `fixed-board` | `watercolor-storybook` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/narrative-rpg.md` |
| `racing-driving` | `avatar-action` | `vehicle-steering` | `third-person-chase` | `synthwave-vapor` | `3d` | `landscape` | `48px / 5` | `docs/genres/racing-driving.md` |
| `flight-space-sim` | `avatar-action` | `vehicle-steering` | `third-person-chase` | `orbital-hdr` | `3d` | `landscape` | `48px / 5` | `docs/genres/3d-action-flight.md` |
| `fps-tps-shooter` | `avatar-action` | `first-person-look` | `first-person` | `sci-fi-industrial` | `3d` | `landscape` | `48px / 5` | `docs/genres/3d-action-flight.md` |
| `rhythm-music` | `avatar-action` | `rhythm-timing` | `vertical-scroll` | `neon-cyber` | `2d` | `landscape` | `48px / 5` | `docs/genres/rhythm-music.md` |
| `sports-arcade` | `avatar-action` | `realtime-action` | `top-down` | `sunny-stylized` | `2d` | `landscape` | `48px / 5` | `docs/genres/action-shooter.md` |
| `sandbox-creative` | `physics-builder` | `physics-sandbox` | `orbital-3d` | `voxel-blocky` | `3d` | `landscape` | `36px / 3` | `docs/genres/physics-sandbox.md` |
| `horror-stealth` | `avatar-action` | `realtime-action` | `top-down` | `dark-gothic` | `2d` | `landscape` | `48px / 5` | `docs/genres/stealth-horror.md` |
| `fighting-duel` | `avatar-action` | `realtime-action` | `side-view` | `ink-cel-manga` | `2d` | `landscape` | `64px / 5` | `docs/genres/brawler-fighting.md` |
| `auto-battler` | `tactical-strategy` | `drag-and-drop` | `isometric` | `tactical-clean` | `3d` | `landscape` | `36px / 3` | `docs/genres/tactics-td.md` |
| `survival-crafting` | `avatar-action` | `realtime-action` | `top-down` | `pixel-16bit` | `2d` | `landscape` | `48px / 5` | `docs/genres/survival-crafting.md` |
| `mystery-detective` | `narrative-rpg` | `narrative-choice` | `fixed-board` | `noir-monochrome` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/time-loop-deduction.md` |
| `arcade-pinball-breaker` | `avatar-action` | `realtime-action` | `vertical-scroll` | `retro-crt` | `2d` | `portrait` | `48px / 5` | `docs/genres/arcade-pinball-breaker.md` |
| `factory-automation` | `physics-builder` | `realtime-with-pause` | `isometric` | `blueprint-schematic` | `2d` | `landscape` | `36px / 3` | `docs/genres/factory-automation.md` |
| `farming-life-sim` | `narrative-rpg` | `realtime-action` | `2.5d-oblique` | `botanical-herbarium` | `2d` | `landscape` | `48px / 5` | `docs/genres/farming-life-sim.md` |
| `cooking-time-mgmt` | `pointer-puzzle` | `drag-and-drop` | `top-down` | `cozy-pastel` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/cooking-time-mgmt.md` |
| `creature-collector` | `narrative-rpg` | `turn-based` | `2.5d-oblique` | `pixel-16bit` | `2d` | `landscape` | `48px / 5` | `docs/genres/creature-collector.md` |
| `escape-room-adventure` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `hand-painted-parchment` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `dungeon-crawler-fp` | `narrative-rpg` | `grid-step-turn` | `first-person-grid` | `dark-gothic` | `3d` | `landscape` | `48px / 5` | `docs/genres/dungeon-crawler-fp.md` |
| `rail-shooter` | `avatar-action` | `reticle-rail` | `rail-spline` | `orbital-hdr` | `3d` | `landscape` | `48px / 5` | `docs/genres/3d-action-flight.md` |
| `action-rpg-soulslike` | `avatar-action` | `realtime-action` | `third-person-orbit` | `dark-gothic` | `3d` | `landscape` | `64px / 5` | `docs/genres/brawler-fighting.md` |
| `mech-vehicular-combat` | `avatar-action` | `twin-stick-aim` | `third-person-chase` | `sci-fi-industrial` | `3d` | `landscape` | `48px / 5` | `docs/genres/3d-action-flight.md` |
| `party-minigame` | `avatar-action` | `one-button-timing` | `fixed-board` | `sunny-stylized` | `2d` | `landscape` | `48px / 5` | `docs/genres/action-shooter.md` |
| `fishing-foraging-cozy` | `narrative-rpg` | `one-button-timing` | `side-view` | `watercolor-storybook` | `canvas2d` | `landscape` | `48px / 3` | `docs/genres/fishing-foraging-cozy.md` |
| `casino-dice-roguelike` | `pointer-puzzle` | `turn-based` | `fixed-board` | `art-deco-gilded` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/casino-dice-roguelike.md` |
| `turn-based-jrpg` | `narrative-rpg` | `turn-based` | `side-view` | `pixel-16bit` | `2d` | `landscape` | `48px / 5` | `docs/genres/narrative-rpg.md` |
| `artillery-trajectory` | `tactical-strategy` | `turn-based` | `horizontal-scroll` | `lowpoly-clay` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/physics-sandbox.md` |
| `sokoban-push-puzzle` | `pointer-puzzle` | `grid-step-turn` | `fixed-board` | `isometric-pixel` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `falling-block-arcade` | `pointer-puzzle` | `realtime-action` | `vertical-scroll` | `retro-crt` | `canvas2d` | `portrait` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `nonogram-logic` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `risograph-duotone` | `canvas2d` | `any` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `mahjong-tile-match` | `pointer-puzzle` | `pointer-tactile` | `tabletop-tilted-3d` | `tabletop-wood` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `golf-precision` | `physics-builder` | `physics-slingshot` | `top-down` | `sunny-stylized` | `2d` | `landscape` | `36px / 3` | `docs/genres/sports-precision.md` |
| `typing-combat` | `avatar-action` | `typing-text` | `side-view` | `vector-wireframe` | `2d` | `landscape` | `48px / 5` | `docs/genres/rhythm-music.md` |
| `shopkeeper-merchant` | `narrative-rpg` | `pointer-tactile` | `fixed-board` | `gouache-storybook` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/shopkeeper-merchant.md` |
| `colony-management` | `tactical-strategy` | `realtime-with-pause` | `isometric` | `isometric-diorama` | `2d` | `landscape` | `36px / 3` | `docs/genres/colony-management.md` |
| `naval-maritime-combat` | `avatar-action` | `vehicle-steering` | `top-down-rotating` | `cel-oceanic` | `2d` | `landscape` | `48px / 5` | `docs/genres/submarine-naval-sim.md` |
| `skate-trick-arcade` | `platformer` | `precision-platformer` | `side-parallax-zoom` | `comic-halftone` | `2d` | `landscape` | `64px / 5` | `docs/genres/parkour-trick-movement.md` |
| `hidden-object-seek` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `paper-theater` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `heist-caper-tactics` | `tactical-strategy` | `stealth-line-of-sight` | `top-down` | `noir-monochrome` | `2d` | `landscape` | `48px / 5` | `docs/genres/heist-caper-tactics.md` |
| `deck-tactics-grid` | `tactical-strategy` | `deck-grid-placement` | `isometric` | `isometric-diorama` | `2d` | `landscape` | `36px / 3` | `docs/genres/card-deckbuilder.md` |
| `rhythm-runner` | `platformer` | `rhythm-lane-tap` | `side-view` | `neon-cyber` | `2d` | `landscape` | `64px / 5` | `docs/genres/music-rhythm-sandbox.md` |
| `physics-bridge-builder` | `physics-builder` | `drag-and-drop` | `side-view` | `blueprint-schematic` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/physics-sandbox.md` |
| `submarine-sonar-sim` | `tactical-strategy` | `sonar-instrument-panel` | `cockpit-dashboard` | `bioluminescent-abyss` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/submarine-naval-sim.md` |
| `taxi-delivery-arcade` | `avatar-action` | `vehicle-steering` | `top-down-rotating` | `comic-halftone` | `2d` | `landscape` | `48px / 5` | `docs/genres/racing-driving.md` |
| `music-sandbox-sequencer` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `cassette-futurism` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/music-rhythm-sandbox.md` |
| `monster-ranch-breeder` | `narrative-rpg` | `pointer-tactile` | `diorama-zoom-pan` | `gouache-storybook` | `2d` | `landscape` | `48px / 5` | `docs/genres/creature-collector.md` |
| `archeology-excavation` | `pointer-puzzle` | `pointer-tactile` | `cutaway-cross-section` | `terracotta-fresco` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/mining-dig-excavation.md` |
| `sports-management-gm` | `tactical-strategy` | `turn-based` | `fixed-board` | `tactical-clean` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/tycoon-idle.md` |
| `courtroom-debate-mystery` | `narrative-rpg` | `dialogue-cross-examine` | `split-panel-comic` | `ink-cel-manga` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/courtroom-narrative.md` |
| `hacking-netrunner-sim` | `pointer-puzzle` | `command-queue-program` | `fixed-board` | `amber-phosphor-crt` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/alchemy-hacking-sim.md` |
| `train-railroad-tycoon` | `physics-builder` | `realtime-with-pause` | `diorama-zoom-pan` | `tabletop-wood` | `2d` | `landscape` | `36px / 3` | `docs/genres/railroad-traffic-sim.md` |
| `parkour-firstperson` | `platformer` | `grapple-momentum` | `first-person` | `brutalist-concrete` | `3d` | `landscape` | `48px / 5` | `docs/genres/parkour-trick-movement.md` |
| `alchemy-potion-craft` | `pointer-puzzle` | `alchemy-mixing-drag` | `fixed-board` | `alchemy-manuscript` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/alchemy-hacking-sim.md` |
| `tower-climb-roguelike` | `tactical-strategy` | `turn-based` | `vertical-scroll` | `tarot-occult` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/card-deckbuilder.md` |
| `space-trading-freelancer` | `narrative-rpg` | `realtime-with-pause` | `orbital-planet-surface` | `orbital-hdr` | `3d` | `landscape` | `48px / 5` | `docs/genres/space-trading-sim.md` |
| `mining-drill-dig` | `avatar-action` | `realtime-action` | `subterranean-dig-follow` | `steampunk-blueprint` | `2d` | `landscape` | `48px / 5` | `docs/genres/mining-dig-excavation.md` |
| `gravity-flip-platformer` | `platformer` | `gravity-invert-switch` | `side-view` | `neon-synth-grid` | `2d` | `landscape` | `64px / 5` | `docs/genres/parkour-trick-movement.md` |
| `time-loop-puzzle` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `woodcut-grimoire` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/time-loop-deduction.md` |
| `merge-evolution-puzzle` | `pointer-puzzle` | `merge-drag-stack` | `fixed-board` | `folk-paper-cutout` | `canvas2d` | `any` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `pipe-circuit-routing` | `pointer-puzzle` | `tile-rotate-connect` | `fixed-board` | `steampunk-blueprint` | `canvas2d` | `any` | `36px / 3` | `docs/genres/pipe-circuit-optics.md` |
| `delivery-courier-3d` | `avatar-action` | `vehicle-steering` | `over-the-shoulder-3d` | `vaporwave-mallsoft` | `3d` | `landscape` | `48px / 5` | `docs/genres/delivery-courier-3d.md` |
| `air-traffic-control` | `tactical-strategy` | `airspace-vector-draw` | `radar-scope-ortho` | `blueprint-schematic` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/railroad-traffic-sim.md` |
| `photography-safari` | `narrative-rpg` | `camera-viewfinder-snap` | `viewfinder-lens-zoom` | `gouache-storybook` | `2d` | `landscape` | `48px / 5` | `docs/genres/photography-exploration.md` |
| `language-cipher-decode` | `pointer-puzzle` | `pointer-tactile` | `fixed-board` | `copperplate-etching` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/language-cipher-decode.md` |
| `pet-tamagotchi-care` | `narrative-rpg` | `pointer-tactile` | `fixed-board` | `pastel-crayon-sketch` | `canvas2d` | `portrait` | `36px / 3` | `docs/genres/pet-tamagotchi-care.md` |
| `gladiator-arena-mgmt` | `tactical-strategy` | `realtime-with-pause` | `isometric` | `marble-neoclassical` | `2d` | `landscape` | `48px / 5` | `docs/genres/gladiator-arena-mgmt.md` |
| `mech-garage-customizer` | `physics-builder` | `drag-and-drop` | `orbital-3d` | `sci-fi-industrial` | `3d` | `landscape` | `48px / 5` | `docs/genres/mech-garage-customizer.md` |
| `laser-mirror-optics` | `pointer-puzzle` | `tile-rotate-connect` | `fixed-board` | `isometric-bauhaus` | `canvas2d` | `any` | `36px / 3` | `docs/genres/pipe-circuit-optics.md` |
| `ice-sliding-puzzle` | `pointer-puzzle` | `grid-step-turn` | `fixed-board` | `frosted-glass` | `canvas2d` | `any` | `36px / 3` | `docs/genres/puzzle-board.md` |
| `balloon-physics-float` | `physics-builder` | `one-button-timing` | `side-view` | `pastel-crayon-sketch` | `2d` | `landscape` | `48px / 5` | `docs/genres/physics-sandbox.md` |
| `crowd-swarm-commander` | `tactical-strategy` | `swarm-rally-beacon` | `top-down` | `cel-comic-noir` | `2d` | `landscape` | `48px / 5` | `docs/genres/crowd-swarm-commander.md` |
| `pinball-roguelike` | `avatar-action` | `realtime-action` | `vertical-scroll` | `mayan-jade-carving` | `2d` | `portrait` | `48px / 5` | `docs/genres/pinball-roguelike.md` |
| `survivors-bullet-heaven-3d` | `avatar-action` | `realtime-action` | `third-person-orbit` | `biopunk-chitin-glow` | `3d` | `landscape` | `48px / 5` | `docs/genres/survivors-bullet-heaven-3d.md` |
| `rhythm-tactics-dungeon` | `tactical-strategy` | `beat-grid-step` | `top-down` | `mayan-jade-carving` | `2d` | `landscape` | `48px / 5` | `docs/genres/rhythm-tactics-dungeon.md` |
| `deck-city-builder` | `tactical-strategy` | `deck-grid-placement` | `isometric-rotatable-4dir` | `isometric-paper-craft` | `2d` | `landscape` | `36px / 3` | `docs/genres/deck-city-builder.md` |
| `ferry-boat-harbor-sim` | `physics-builder` | `vehicle-steering` | `top-down-rotating` | `cartographic-atlas` | `2d` | `landscape` | `48px / 5` | `docs/genres/ferry-boat-harbor-sim.md` |
| `hospital-clinic-tycoon` | `tactical-strategy` | `realtime-with-pause` | `isometric-rotatable-4dir` | `bauhaus-poster-bold` | `2d` | `landscape` | `36px / 3` | `docs/genres/hospital-clinic-tycoon.md` |
| `detective-forensics-lab` | `narrative-rpg` | `pointer-tactile` | `macro-tabletop-closeup` | `noir-charcoal-sketch` | `canvas2d` | `landscape` | `36px / 3` | `docs/genres/detective-forensics-lab.md` |
| `music-dj-turntable` | `avatar-action` | `turntable-scratch-cue` | `multi-lane-perspective` | `neon-arcade-carpet` | `2d` | `landscape` | `48px / 5` | `docs/genres/music-dj-turntable.md` |
| `domino-chain-physics` | `physics-builder` | `drag-and-drop` | `macro-tabletop-closeup` | `isometric-paper-craft` | `2d` | `landscape` | `36px / 3` | `docs/genres/domino-chain-physics.md` |
| `origami-fold-puzzle` | `pointer-puzzle` | `origami-crease-fold` | `macro-tabletop-closeup` | `chinese-gongbi-silk` | `canvas2d` | `any` | `36px / 3` | `docs/genres/origami-fold-puzzle.md` |
| `archery-wind-range` | `avatar-action` | `bow-draw-wind-aim` | `side-parallax-zoom` | `greek-terracotta-vase` | `2d` | `landscape` | `48px / 5` | `docs/genres/archery-wind-range.md` |
| `mech-tactical-squad` | `tactical-strategy` | `turn-based` | `isometric-rotatable-4dir` | `cyber-hologram-ui` | `3d` | `landscape` | `48px / 5` | `docs/genres/mech-tactical-squad.md` |
| `custom` | `custom` | `custom` | `custom` | `custom` | `canvas2d` | `landscape` | `36px / 3` | `docs/API.md` |

---

## Axis 3 — 40 Play Styles (`--play` / `meta.playStyle`)

Play styles configure active input devices, virtual touch overlay layout (`meta.touchLayout`), pointer lock (`meta.pointerLock`), and default tick rate.

| `PlayStyleId` (`--play`) | Label | Inputs | `touchLayout` | `pointerLock` | Tick Rate | Recommended Primitives |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `realtime-action` | Real-Time Action | `keyboard`, `mouse`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `createFsm`, `createJuice` |
| `precision-platformer` | Precision Platformer | `keyboard`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `CharacterMover2D`, `createJuice` |
| `twin-stick-aim` | Twin-Stick Aim | `keyboard`, `mouse`, `gamepad`, `touch` | `dual-stick` | `false` | `60` | `SpatialHash2D`, `Pool` |
| `pointer-tactile` | Pointer / Tap Tactile | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createJuice` |
| `drag-and-drop` | Drag & Drop | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createJuice` |
| `turn-based` | Turn-Based | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createTurnQueue` |
| `realtime-with-pause` | Real-Time With Pause | `mouse`, `keyboard`, `touch` | `tap-only` | `false` | `60` | `createRegistry` |
| `first-person-look` | First-Person Look | `keyboard`, `mouse`, `gamepad` | `dual-stick` | `true` | `60` | `raycastAABB3D` |
| `vehicle-steering` | Vehicle / Flight Steering | `keyboard`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `createTrailRibbon3D` |
| `rhythm-timing` | Rhythm Timing | `keyboard`, `mouse`, `touch`, `gamepad` | `tap-only` | `false` | `120` | `createAudioDirector` |
| `idle-incremental` | Idle / Incremental | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createSaveStore` |
| `narrative-choice` | Narrative Choice | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createFsm`, `createSaveStore` |
| `physics-sandbox` | Physics Sandbox | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `SpatialHash2D` |
| `one-button-timing` | One-Button Timing | `keyboard`, `mouse`, `touch`, `gamepad` | `tap-only` | `false` | `60` | `createJuice`, `createFsm` |
| `grid-step-turn` | Grid-Step Turn Crawler | `keyboard`, `gamepad`, `mouse`, `touch` | `stick-buttons` | `false` | `60` | `findPathGrid`, `createTurnQueue` |
| `reticle-rail` | On-Rails Reticle Aim | `mouse`, `touch`, `gamepad`, `keyboard` | `tap-only` | `false` | `60` | `Pool`, `createJuice` |
| `fighting-command` | Command Fighter Inputs | `keyboard`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `createFsm`, `createJuice` |
| `typing-text` | Typing & Text Parser | `keyboard`, `touch` | `none` | `false` | `60` | `createRegistry`, `createSaveStore` |
| `draw-sketch-path` | Draw & Sketch Path | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createStageCanvas2D`, `createHistoryStack` |
| `swipe-flick-gesture` | Swipe & Flick Gesture | `touch`, `mouse`, `keyboard` | `tap-only` | `false` | `60` | `createActionBuffer`, `createJuice` |
| `command-queue-program` | Command Queue / Program | `mouse`, `keyboard`, `touch` | `tap-only` | `false` | `60` | `createHistoryStack`, `createTurnQueue` |
| `stealth-line-of-sight` | Stealth Line-of-Sight | `keyboard`, `mouse`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `findPathGrid`, `createFsm` |
| `physics-slingshot` | Physics Aim & Slingshot | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `overlapCircle2D`, `createJuice` |
| `rhythm-lane-tap` | Rhythm Lane Tap | `keyboard`, `touch`, `mouse`, `gamepad` | `tap-only` | `false` | `120` | `createAudioDirector`, `createActionBuffer` |
| `sonar-instrument-panel` | Sonar Instrument Panel | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createFsm`, `createAudioDirector` |
| `deck-grid-placement` | Deck Grid Placement | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createDeck`, `createTurnQueue` |
| `grapple-momentum` | Grapple & Momentum | `keyboard`, `mouse`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `CharacterMover2D`, `springStep` |
| `alchemy-mixing-drag` | Alchemy Mixing Drag | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createInventory`, `createJuice` |
| `dialogue-cross-examine` | Dialogue Cross-Examine | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createDialogueRunner`, `createHistoryStack` |
| `gravity-invert-switch` | Gravity Invert Switch | `keyboard`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `CharacterMover2D`, `createActionBuffer` |
| `camera-viewfinder-snap` | Camera Viewfinder Snap | `mouse`, `touch`, `keyboard`, `gamepad` | `tap-only` | `false` | `60` | `createRegistry`, `createJuice` |
| `tile-rotate-connect` | Tile Rotate & Connect | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createHistoryStack`, `findPathGrid` |
| `merge-drag-stack` | Merge Drag & Stack | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createHistoryStack`, `createJuice` |
| `swarm-rally-beacon` | Swarm Rally Beacon | `mouse`, `touch`, `keyboard`, `gamepad` | `stick-buttons` | `false` | `60` | `SpatialHash2D`, `steerFlock` |
| `airspace-vector-draw` | Airspace Vector Draw | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `SpatialHash2D`, `createFsm` |
| `beat-grid-step` | Beat-Grid Step | `keyboard`, `gamepad`, `mouse`, `touch` | `stick-buttons` | `false` | `120` | `createAudioDirector`, `createActionBuffer` |
| `origami-crease-fold` | Origami Crease & Fold | `mouse`, `touch`, `keyboard` | `tap-only` | `false` | `60` | `createHistoryStack`, `createJuice` |
| `turntable-scratch-cue` | Turntable Scratch & Cue | `mouse`, `touch`, `keyboard`, `gamepad` | `tap-only` | `false` | `120` | `createAudioDirector`, `createScoreTracker` |
| `bow-draw-wind-aim` | Bow Draw & Wind Aim | `mouse`, `touch`, `keyboard`, `gamepad` | `tap-only` | `false` | `60` | `createJuice`, `createActionBuffer` |
| `custom` | Custom Play Style | `keyboard`, `mouse`, `gamepad`, `touch` | `stick-buttons` | `false` | `60` | `defineGame` |

---

## Axis 4 — 32 Camera Perspectives (`--camera` / `meta.cameraStyle`)

| `CameraStyleId` (`--camera`) | Label | Requires 3D | Prefers Portrait | World Plane | Recommended Modes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `top-down` | Top-Down | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `side-view` | Side-View | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `isometric` | Isometric | `false` | `false` | `xz` | `3d`, `2d`, `canvas2d` |
| `2.5d-oblique` | 2.5D Oblique | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `third-person-chase` | Third-Person Chase | `true` | `false` | `xz` | `3d` |
| `first-person` | First-Person | `true` | `false` | `xz` | `3d` |
| `orbital-3d` | Orbital 3D | `true` | `false` | `xz` | `3d` |
| `fixed-board` | Fixed Board / Tabletop | `false` | `false` | `xy` | `canvas2d`, `2d`, `3d` |
| `vertical-scroll` | Vertical Scroll | `false` | `true` | `xy` | `2d`, `canvas2d`, `3d` |
| `first-person-grid` | First-Person Grid Step | `true` | `false` | `xz` | `3d`, `canvas2d`, `2d` |
| `third-person-orbit` | Third-Person Orbit | `true` | `false` | `xz` | `3d` |
| `rail-spline` | On-Rails Spline Camera | `true` | `false` | `xz` | `3d`, `2d` |
| `horizontal-scroll` | Horizontal Scroll | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `split-screen-dual` | Split-Screen Dual Viewport | `false` | `false` | `xy` | `2d`, `3d`, `canvas2d` |
| `fixed-cinematic-angles` | Fixed Cinematic Angles | `true` | `false` | `xz` | `3d`, `2d` |
| `top-down-rotating` | Top-Down Rotating Heading | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `side-parallax-zoom` | Side Dynamic Parallax Zoom | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `tabletop-tilted-3d` | Tabletop Tilted Diorama | `false` | `false` | `xz` | `canvas2d`, `3d`, `2d` |
| `cockpit-dashboard` | Cockpit & Instrument Dashboard | `false` | `false` | `xz` | `3d`, `canvas2d`, `2d` |
| `cutaway-cross-section` | Cutaway Cross-Section | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `diorama-zoom-pan` | Diorama Zoom & Pan | `false` | `false` | `xz` | `3d`, `2d`, `canvas2d` |
| `split-panel-comic` | Split-Panel Comic Framing | `false` | `false` | `xy` | `canvas2d`, `2d` |
| `orbital-planet-surface` | Orbital Planet Surface | `true` | `false` | `xz` | `3d` |
| `viewfinder-lens-zoom` | Viewfinder Lens Zoom | `false` | `false` | `xy` | `2d`, `3d`, `canvas2d` |
| `subterranean-dig-follow` | Subterranean Dig Follow | `false` | `false` | `xy` | `2d`, `canvas2d` |
| `radar-scope-ortho` | Radar Scope Ortho | `false` | `false` | `xy` | `canvas2d`, `2d` |
| `over-the-shoulder-3d` | Over-The-Shoulder 3D | `true` | `false` | `xz` | `3d` |
| `isometric-rotatable-4dir` | Isometric Rotatable 4-Dir | `false` | `false` | `xz` | `3d`, `2d`, `canvas2d` |
| `first-person-cockpit-3d` | First-Person 3D Cockpit | `true` | `false` | `xz` | `3d` |
| `macro-tabletop-closeup` | Macro Tabletop Close-Up | `false` | `false` | `xy` | `canvas2d`, `2d`, `3d` |
| `multi-lane-perspective` | Multi-Lane Perspective | `false` | `false` | `xy` | `2d`, `canvas2d`, `3d` |
| `custom` | Custom Camera | `false` | `false` | `xy` | `canvas2d`, `2d`, `3d`, `custom` |

---

## Axis 5 — 4 Render Modes (`--mode`) × 3 Viewport Orientations (`--orientation`)

- **Render Modes (`GameRenderMode`)**:
  - `2d` — Hardware-accelerated WebGL2 `Stage2D` (`@engine/2d`): lit sprites, GPU `bakeTerrain` (30 terrains), `gouache`/`gloss` multi-part rigs, tight HDR bloom.
  - `canvas2d` — Crisp HTML5 Canvas2D `StageCanvas2D` (`@engine/2d`): `pixelArt: true` nearest-neighbor scaling, `bakeProceduralSurface` (25 surfaces), `drawNineSlice`, `rasterizeSvgSprite`, zero-bloom illustration/board/card/puzzle worlds.
  - `3d` — Three.js HDR `Stage3D` (`@engine/3d`): `.glb.gz` streaming (`loadNormalizedGlb`), procedural PBR (`bakeProceduralPbrMaterial`, 28 materials), PMREM IBL, `QualityGovernor`.
  - `custom` — Clean-room blank cartridge for custom WebGL/WGSL shaders, bespoke SVG/DOM boards, or hybrid renderers.
- **Viewport Orientations (`ViewportOrientation`)**:
  - `landscape` — Default `1280×720` desktop/widescreen framing.
  - `portrait` — Vertical `720×1280` arcade/mobile framing (auto-selected by `vertical-scroll`, `shmup-bullet-hell`, `word-trivia`, `arcade-pinball-breaker`, `falling-block-arcade`, and `pinball-roguelike`).
  - `any` — Fluid layout adapting cleanly across desktop landscape and mobile portrait viewports.

---

## Axes 6–16 — Universe, Loop, Audio, Physics, Players, Difficulty, World Gen, HUD, Tone, Lighting & Meta-Progression

- **Axis 6 — 58 Settings / World Universes (`--setting` / `meta.setting`)**: `sci-fi-space`, `cyberpunk-metro`, `high-fantasy`, `dark-medieval`, `modern-urban`, `post-apocalyptic`, `historical-ancient`, `steampunk-clockwork`, `cozy-pastoral`, `underwater-abyss`, `microscopic-bio`, `mythic-eastern`, `western-frontier`, `horror-eldritch`, `abstract-geometric`, `pirate-maritime`, `noir-detective-1940s`, `solarpunk-botanical`, `prehistoric-primal`, `arctic-expedition`, `dreamcore-surreal`, `feudal-edo-japan`, `ancient-egypt-desert`, `mythic-olympus`, `suburban-1990s-nostalgia`, `alpine-mountain-peak`, `floating-sky-islands`, `biopunk-organic`, `miniature-backyard-insects`, `victorian-london-fog`, `aztec-mesoamerican`, `arabian-desert-bazaar`, `retro-1970s-space-age`, `deep-cave-crystalline`, `volcanic-forge-citadel`, `haunted-mansion-estate`, `cozy-train-express`, `zen-kyoto-garden`, `roman-colosseum-arena`, `retro-1980s-mall`, `subterranean-mine-shaft`, `safari-savanna-reserve`, `airspace-control-tower`, `clockwork-observatory`, `coral-lagoon-atoll`, `mayan-jungle-temple`, `ancient-greece-aegean`, `nordic-fjord-longhouse`, `persian-palace-courtyard`, `busy-metro-hospital`, `harbor-ferry-archipelago`, `bamboo-mountain-dojo`, `coral-reef-kingdom`, `neon-arcade-1980s`, `volcanic-obsidian-caldera`, `orbital-ring-megastructure`, `cozy-lighthouse-coast`, `custom`.
- **Axis 7 — 35 Progression / Session Loops (`--loop` / `meta.loopStyle`)**: `endless-score-chase`, `wave-survival`, `roguelike-run`, `stage-campaign`, `puzzle-pack`, `match-versus`, `open-sandbox`, `narrative-chapters`, `daily-challenge`, `idle-prestige`, `boss-rush`, `extraction-expedition`, `calendar-life-cycle`, `tournament-bracket`, `time-attack-trial`, `heist-plan-execute`, `mystery-case-deduction`, `draft-then-autobattle`, `procedural-expedition-map`, `contract-gig-board`, `courtroom-trial-arc`, `delivery-shift-rush`, `breeding-generation-cycle`, `trade-route-arbitrage`, `sonar-hunt-evade`, `time-loop-reset-knowledge`, `dig-upgrade-descend`, `photo-album-expedition`, `merge-tier-ascension`, `arena-gladiator-season`, `triage-shift-survival`, `forensics-lab-case`, `fold-par-blueprint`, `dj-crowd-hype-set`, `custom`.
- **Axis 8 — 45 Audio Soundscapes (`--audio` / `meta.audioStyle`) + 29 `MusicTimbreId`s**: `arcade-synth`, `chiptune-8bit`, `synthwave-retro`, `lofi-cozy`, `acoustic-tabletop`, `dark-ambient`, `orchestral-epic`, `industrial-percussive`, `minimal-foley`, `silent-tactile`, `jazz-noir`, `baroque-harpsichord`, `folk-acoustic`, `eastern-pentatonic`, `tribal-percussive`, `chiptune-16bit-fm`, `synthwave-arp`, `cathedral-organ`, `bossa-lounge`, `celtic-tavern`, `ambient-space-drone`, `funk-groove-bass`, `chamber-strings`, `desert-oud-percussion`, `surf-rock-twang`, `glitch-idm-breaks`, `vaporwave-slowed`, `sonar-submerged-ping`, `zen-koto-chimes`, `colosseum-brass-drums`, `tropical-steel-pan`, `dub-bass-echo`, `mallsoft-muzak`, `clockwork-music-box`, `marimba-jungle-pulse`, `sitar-mystic-raga`, `accordion-harbor-waltz`, `ethereal-choir-hymn`, `turntable-breakbeat`, `shakuhachi-zen`, `kalimba-lullaby`, `acid-303-rave`, `celesta-musicbox`, `industrial-metal-riff`, `custom` — backed by 29 adaptive music timbres (`synth`, `lofi-keys`, `acoustic-pluck`, `dark-drone`, `industrial`, `jazz-brush`, `harpsichord`, `tribal-drums`, `fm-16bit`, `synth-arp`, `cathedral-organ`, `electric-piano`, `space-pad`, `bowed-strings`, `muted-twang`, `glitch-bitcrush`, `sonar-pulse`, `koto-shamisen`, `brass-fanfare`, `steel-drum`, `sub-bass-dub`, `marimba-wood`, `sitar-drone`, `accordion-folk`, `choir-pad`, `shakuhachi-flute`, `kalimba-thumb`, `acid-303-bass`, `harp-celesta`).
- **Axis 9 — 37 Physics / Simulation Models (`--physics` / `meta.physicsModel`)**: `arcade-kinematic`, `platformer-gravity`, `topdown-steering`, `grid-discrete`, `hex-tactical`, `rigid-bounce`, `vehicle-drift`, `flight-6dof`, `turn-state-machine`, `card-rule-engine`, `fighting-frame-data`, `pinball-elastic`, `ballistic-trajectory`, `belt-graph-flow`, `fluid-buoyancy`, `cellular-automata`, `golf-putting-friction`, `grapple-pendulum`, `orbital-gravity-wells`, `buoyant-ship-sailing`, `cloth-rope-verlet`, `structural-truss-stress`, `submarine-buoyancy-sonar`, `rail-track-spline`, `momentum-parkour-wallrun`, `liquid-alchemy-pour`, `gravity-inversion-2d`, `optics-ray-reflection`, `ice-zero-friction-slide`, `buoyant-balloon-wind`, `crowd-flow-field`, `domino-rigid-cascade`, `arrow-wind-ballistics`, `origami-hinge-fold`, `ferry-wake-buoyancy`, `none`, `custom`.
- **Axis 10 — 19 Player Structures (`--players` / `meta.playerMode`)**: `solo-endless`, `solo-campaign`, `vs-ai-duel`, `local-hotseat`, `local-coop-split`, `async-leaderboard`, `local-split-screen`, `local-versus-couch`, `party-squad-ai`, `one-vs-many-boss`, `asymmetric-coop-roles`, `battle-royale-ffa`, `coop-shared-screen-4p`, `turn-based-pbem-async`, `spectator-god-sim`, `coop-couch-2p-tether`, `relay-tag-team`, `twitch-crowd-poll-sim`, `custom`.
- **Axis 11 — 18 Difficulty Curves (`--difficulty` / `meta.difficultyCurve`)**: `relaxed-cozy`, `steady-ramp`, `arcade-steep`, `punishing-precision`, `adaptive-dynamic`, `sandbox-peaceful`, `ascension-tiered`, `fair-puzzle-par`, `rubber-band-arcade`, `puzzle-hint-graduated`, `risk-reward-greed`, `director-intensity-wave`, `roguelike-curse-pacts`, `iron-puzzle-no-hints`, `knowledge-gated-metroidbrainia`, `escalating-traffic-jam`, `cozy-self-paced-goals`, `custom`.
- **Axis 12 — 24 World Structures (`--world-gen` / `meta.worldGen`)**: `authored-levels`, `procedural-rooms`, `procedural-endless`, `open-chunked`, `arena-single`, `board-seeded`, `branching-nodes`, `metroidvania-interconnected`, `overworld-plus-encounters`, `procedural-track-spline`, `island-archipelago`, `vertical-tower-floors`, `solar-system-sectors`, `infinite-chunk-biome`, `cave-cellular-automata`, `railway-network-graph`, `star-lane-trade-web`, `dungeon-bsp-rooms`, `layered-dig-strata`, `mineral-vein-strata`, `circuit-logic-board`, `savanna-biome-zones`, `airway-corridor-hubs`, `custom`.
- **Axis 13 — 36 HUD & UI Styles (`--hud-style` / `meta.hudStyle`)**: `cockpit-mfd`, `parchment-ribbon`, `minimal-floating`, `arcade-marquee`, `tactical-bezel`, `pixel-frame`, `storybook-banner`, `diegetic-world`, `typewriter-dossier`, `comic-speech`, `rpg-spellbook`, `broadcast-scoreboard`, `crt-terminal`, `minimal-floating-pips`, `art-deco-marquee`, `hand-drawn-sketch`, `glass-frosted-card`, `retro-lcd-bezel`, `sonar-scope-dial`, `courtroom-evidence-bar`, `potion-shelf-ribbon`, `railroad-timetable`, `brutalist-monolith-bar`, `camera-viewfinder-hud`, `atc-radar-strip`, `zen-calligraphy-bar`, `gladiator-banner-crest`, `art-nouveau-filigree`, `medical-triage-chart`, `dj-mixer-deck`, `carved-stone-tablet`, `bamboo-scroll-strip`, `hologram-glass-arc`, `newspaper-broadsheet`, `arcade-neon-bezel`, `custom`.
- **Axis 14 — 28 Narrative Tones (`--tone` / `meta.tone`)**: `heroic-epic`, `cozy-wholesome`, `tense-suspense`, `whimsical-playful`, `gritty-tactical`, `melancholic-poetic`, `arcade-kinetic`, `satirical-absurd`, `cerebral-clinical`, `campy-pulp`, `bittersweet-nostalgic`, `mythic-solemn`, `mischievous-heist`, `surreal-dreamlike`, `hardboiled-cynical`, `cozy-pastoral-warm`, `frantic-slapstick`, `occult-esoteric`, `hopeful-solarpunk`, `serene-contemplative`, `triumphant-sporting`, `eccentric-whimsy`, `investigative-cerebral`, `reverent-ceremonial`, `playful-tactile`, `clinical-urgent`, `swagger-street-style`, `custom`.
- **Axis 15 — 32 Lighting Moods (`--lighting` / `meta.lightingMood`)**: `golden-hour`, `noir-chiaroscuro`, `overcast-mist`, `neon-night`, `candlelit-warm`, `harsh-desert`, `abyssal-biolum`, `moonlit-silver`, `storm-electric`, `dawn-pastel`, `studio-flat`, `aurora-polar`, `volcanic-ember`, `underwater-caustics`, `eclipse-crimson`, `foggy-gaslamp`, `neon-rain-wet`, `sunlit-dust-motes`, `biolum-cavern-indigo`, `zen-morning-mist`, `fluorescent-mall-haze`, `torchlit-colosseum`, `savanna-golden-dust`, `jade-canopy-dapple`, `aegean-sunset-amber`, `nordic-fjord-twilight`, `club-strobe-magenta`, `bamboo-emerald-mist`, `lighthouse-beacon-fog`, `arcade-blacklight-uv`, `celestial-starlight`, `custom` — calibrates key/ambient color temperature, exposure, contrast, fog density, and vignette deltas across 2D, Canvas2D, and 3D renderers (`getLightingMoodRecipe`).
- **Axis 16 — 28 Meta-Progressions (`--meta-prog` / `meta.metaProgression`)**: `score-only`, `star-rating-mastery`, `meta-currency-shop`, `unlock-codex`, `skill-tree-rpg`, `ability-gate-keys`, `branching-endings`, `prestige-reset`, `daily-streak-calendar`, `town-hub-rebuild`, `deck-relic-collection`, `season-ladder-elo`, `museum-artifact-gallery`, `recipe-grimoire-book`, `fleet-garage-hangar`, `photo-field-journal`, `knowledge-clue-board`, `gladiator-hall-of-fame`, `blueprint-tech-tree`, `clinic-wing-expansion`, `forensic-case-archive`, `record-crate-vinyls`, `temple-relic-pantheon`, `dojo-belt-mastery`, `lighthouse-logbook`, `arcade-cabinet-trophies`, `constellation-star-chart`, `custom` — defines cross-session persistence keys, HUD badge formats, and `createMetaSaveStore(gameId, metaProgression)` defaults across all 28 schemas (`getMetaProgressionRecipe`).

---

## Axes 17–36 — Pacing, Controls, Palette, Fail-State, Combat, AI, VFX, Session, Economy, Narrative, Feel, Camera Juice, Progression, Scale, Sound Mix, UI Density, Accessibility, Foley, Animation & Scoring

Axes 17–36 are wired directly into the engine runtime (`engine/core/runtime-recipes.ts`, `runtime-recipes-ext.ts`, `define-game.ts`, `juice.ts`, `audio-director.ts`, `palettes.ts`, `theme.ts`, `action-buffer.ts`, `shell.ts`, `steering.ts`, `status-effects.ts`, `worldgen.ts`, `director.ts`, `economy.ts`, `quests.ts`, `grid-algo.ts`, `combo-score.ts`, `timeline.ts`, `behavior-tree.ts`, `loot-table.ts`, `spline.ts`, `spatial-fog.ts`, `combat-math.ts`, `verlet2d.ts`, `optics2d.ts`, `blueprint-graph.ts`, `card-synergy.ts`, `minimap2d.ts`, `camera-rig-ext2d.ts`, `kit3d-ext.ts`):

- **Axis 17 — 12 Pacing & Tempo Profiles (`--pacing` / `meta.pacing`)**: `zen-meditative`, `contemplative-turn`, `steady-adventure`, `tactical-deliberate`, `brisk-arcade`, `frantic-bullethell`, `micro-burst-5sec`, `slow-burn-tension`, `rhythm-locked`, `escalating-crescendo`, `turn-timed-blitz`, `custom`.
  - **Runtime Wiring**: Drives music tempo (`MusicState.bpmScale`), impact freeze (`JuiceOptions.hitstopScale`), wave cadence (`waveCadenceSec`), pause ergonomics (`pauseFriendly`), and enemy wind-up scaling (`telegraphScale`) via `resolveTelegraphSec(baseSec, meta.pacing)` — which **always enforces the mandatory `>= 0.50s` telegraph floor**.
- **Axis 18 — 13 Control Schemes & Accessibility (`--controls` / `meta.controlScheme`)**: `universal-hybrid`, `one-hand-tap`, `pointer-drag-drop`, `twin-stick-aim`, `keyboard-precision`, `mouse-only-tactical`, `typing-keyboard`, `touch-gesture-swipe`, `gamepad-first`, `accessibility-one-switch`, `radial-wheel-menu`, `voice-or-macro-hotkeys`, `custom`.
  - **Runtime Wiring**: Configures primary input devices, touch overlay layout (`touchLayoutHint` / `touchLayout`), one-handed ergonomics (`oneHanded`), generous input buffering (`inputBufferSec` via `createActionBuffer({ defaultWindowSec })`), optional aim assistance (`autoAimAssist`), and single-switch scan accessibility (`accessibility-one-switch`).
- **Axis 19 — 15 Color Palette & Accessibility Moods (`--palette` / `meta.colorPaletteMood`)**: `style-native`, `high-contrast-accessible`, `colorblind-okabe-ito`, `warm-sunset-analogous`, `cool-nordic-triad`, `acid-cyber-complementary`, `sepia-archival`, `pastel-macaron`, `monochrome-accent`, `jewel-rich`, `earth-terracotta`, `colorblind-deuteranopia-safe`, `cyber-amber-terminal`, `botanical-sage-cream`, `custom`.
  - **Runtime Wiring**: Modulates 2D/3D/UI palettes cleanly via `applyColorPaletteMood2D` and `applyColorPaletteMoodTokens`. `style-native` is an exact zero-op passthrough; `colorblind-okabe-ito` applies the 7-hue Okabe-Ito colorblind-safe palette (`#E69F00`, `#56B4E9`, `#009E73`, `#F0E442`, `#0072B2`, `#D55E00`, `#CC79A7`); `colorblind-deuteranopia-safe` provides blue-amber-magenta red-green CVD separation; `high-contrast-accessible` maximizes WCAG luminance separation.
- **Axis 20 — 12 Fail-State & Recovery Economies (`--fail-state` / `meta.failStateStyle`)**: `permadeath-run`, `checkpoint-retry`, `lives-arcade`, `hp-respawn-penalty`, `no-fail-cozy`, `undo-turn-rewind`, `extraction-lose-loot`, `time-over-score`, `ironman-hardcore`, `bankruptcy-debt-bailout`, `narrative-branch-consequence`, `custom`.
  - **Runtime Wiring**: Controls `canGameOver`, `allowRewind` (automatically adds `createHistoryStack` to blueprint primitives), `resetsRun`, `defaultLives`, `penaltyKind` (`none` | `score` | `loot` | `checkpoint` | `run-reset` | `save-wipe`), and shell Game Over recovery hints.
- **Axis 21 — 11 Combat & Conflict Resolution Styles (`--combat` / `meta.combatStyle`)**: `non-violent-puzzle`, `melee-combo-parry`, `projectile-ranged`, `turn-tactical-grid`, `card-synergy-combo`, `stealth-takedown`, `physics-collision-knockback`, `tower-automated`, `economy-trade-outbid`, `dodge-graze-survival`, `custom`.
  - **Runtime Wiring (`getRuntimeCombatStyle` / `COMBAT_STYLE_RECIPES`)**: Provides `telegraphFloorSec` (`>= 0.50s`), `hitstopMs`, `usesProjectiles`, `usesMeleeArc`, and `nonViolent`. `composeGameBlueprint` automatically pairs `'stealth-takedown'` with `visionConeCheck2D` and `'card-synergy-combo'` / `'turn-tactical-grid'` with `createStatusEffectManager`.
- **Axis 22 — 11 AI & NPC Behavior Architectures (`--ai` / `meta.aiBehavior`)**: `pattern-choreographed`, `swarm-flocking`, `tactical-flanking`, `stealth-patrol-alert`, `adaptive-director`, `utility-colony-needs`, `card-heuristic-bot`, `racing-spline-rival`, `boss-phase-scripted`, `passive-ambient-wildlife`, `custom`.
  - **Runtime Wiring (`getRuntimeAiBehavior` / `AI_BEHAVIOR_RECIPES`)**: Exposes `usesSteering`, `usesPathfinding`, `usesVisionCone`, `usesDirector`, and `reactionCadenceSec`. `composeGameBlueprint` automatically adds `flocking2D` (`'swarm-flocking'`), `visionConeCheck2D` (`'stealth-patrol-alert'` / `'tactical-flanking'`), and `createWaveDirector` (`'adaptive-director'`).
- **Axis 23 — 8 VFX Particle & Flash Densities (`--vfx` / `meta.vfxDensity`)**: `minimal-clean`, `crisp-tactile`, `juicy-arcade`, `cinematic-atmospheric`, `retro-pixel-burst`, `ink-calligraphic`, `reduced-accessibility`, `custom`.
  - [OpenVFX](OPENVFX.md) reads `getRuntimeVfxDensity(meta.vfxDensity).particleScale` on all stages and caps it at 1. The engine applies `flashScale` to juice. Use `trailScale` and `maxParticlesHint` to size custom effects. The `reduced-accessibility` profile enables reduced motion by default.
- **Axis 24 — 8 Target Session Lengths & Arcs (`--session` / `meta.sessionLength`)**: `micro-2min`, `coffee-break-5min`, `arcade-10min`, `roguelike-25min`, `campaign-episodic`, `endless-chill`, `daily-one-shot`, `custom`.
  - **Runtime Wiring (`getRuntimeSessionLength` / `SESSION_LENGTH_RECIPES`)**: Exposes `targetDurationSec`, `escalationMultiplier`, `checkpointCadenceSec`, and `sessionSummary`, plugging straight into `createWaveDirector({ targetDurationSec, escalationRate })` (`director.ts`).
- **Axis 25 — 10 Economy & Resource Models (`--economy` / `meta.economyModel`)**: `none-pure-skill`, `score-multiplier-chain`, `single-gold-shop`, `multi-resource-gather`, `energy-action-points`, `ammo-scarcity-survival`, `deck-mana-curve`, `market-supply-demand`, `gacha-loot-drops`, `custom`.
  - **Runtime Wiring (`getRuntimeEconomyModel` / `ECONOMY_MODEL_RECIPES`)**: Exposes `usesCurrency`, `usesInventory`, `usesMarket`, `currencyLabel`, and `economyNote`. `composeGameBlueprint` automatically wires `createMarketEconomy` (`@engine/core/economy.ts`) for `'market-supply-demand'` and `createScoreTracker` (`@engine/core/combo-score.ts`) for `'score-multiplier-chain'`.
- **Axis 26 — 9 Narrative & Dialogue Delivery Modes (`--narrative` / `meta.narrativeDelivery`)**: `none-pure-arcade`, `environmental-props`, `bark-floating-bubbles`, `visual-novel-portraits`, `codex-lore-entries`, `radio-codec-comms`, `branching-choice-tree`, `procedural-chronicle-log`, `custom`.
  - **Runtime Wiring (`getRuntimeNarrativeDelivery` / `NARRATIVE_DELIVERY_RECIPES`)**: Exposes `usesDialogue`, `usesSpeechBubbles`, `usesCodex`, `usesBranching`, and `deliveryNote`. `composeGameBlueprint` automatically pairs `'branching-choice-tree'` and `'procedural-chronicle-log'` with `createQuestTracker` (`@engine/core/quests.ts`) alongside `createDialogueRunner`.
- **Axis 27 — 9 Physics Movement & Control Feels (`--feel` / `meta.physicsFeel`)**: `snappy-instant`, `weighty-momentum`, `floaty-low-gravity`, `drifty-ice-arc`, `tank-heavy-turn`, `elastic-bouncy`, `grid-step-crisp`, `tactile-board-snap`, `custom`.
  - **Runtime Wiring (`getRuntimePhysicsFeel` / `PHYSICS_FEEL_RECIPES`)**: Exposes `accelScale`, `frictionScale`, `gravityScale`, `turnRateScale`, and `coyoteBonusSec` so movement, drift, air control, and board snapping tune orthogonally from `meta.physicsModel`.
- **Axis 28 — 8 Camera Juice & Motion Framing Profiles (`--cam-juice` / `meta.cameraJuice`)**: `locked-static`, `gentle-follow`, `dynamic-lookahead`, `cinematic-dolly-zoom`, `punched-impact-shake`, `tactical-pan-zoom`, `motion-safe-reduced`, `custom`.
  - **Runtime Wiring (`getRuntimeCameraJuice` / `CAMERA_JUICE_RECIPES`)**: Exposes `shakeScale`, `zoomPunchScale`, `lookaheadScale`, and `reducedMotionDefault` to drive `CameraRig2D`, `Stage3D`, and `createJuice` trauma/shake scaling (including zero-shake `motion-safe-reduced`).
- **Axis 29 — 9 Progression & Power Curves (`--prog-curve` / `meta.progressionCurve`)**: `flat-skill-pure`, `linear-steady`, `exponential-power-fantasy`, `horizontal-sidegrades`, `rock-paper-scissors-counter`, `diminishing-mastery`, `risk-curse-tradeoff`, `seasonal-prestige-reset`, `custom`.
  - **Runtime Wiring (`getRuntimeProgressionCurve` / `PROGRESSION_CURVE_RECIPES`)**: Exposes `powerScalePerWave`, `allowsPowerSpike`, `usesSidegrades`, `usesRiskCurse`, and `curveNote` (exported from `@engine` and `@engine/matrix`; shell sets `data-og-prog-curve`) to calibrate wave scaling, upgrade drafts, and `createLootTable` / `createWaveDirector` curves.
- **Axis 30 — 8 World Scales & Spatial Scopes (`--world-scale` / `meta.worldScale`)**: `single-screen-board`, `compact-arena`, `multi-room-dungeon`, `scrolling-corridor`, `open-zone-region`, `planetary-archipelago`, `cosmic-star-sector`, `custom`.
  - **Runtime Wiring (`getRuntimeWorldScale` / `WORLD_SCALE_RECIPES`)**: Exposes `viewportScreensSpan`, `usesCameraPan`, `usesMinimap`, `usesStreamingChunks`, and `scaleNote` (`@engine` / `@engine/matrix`; shell sets `data-og-world-scale`). `composeGameBlueprint` automatically pairs `usesMinimap` worlds (`multi-room-dungeon`, `open-zone-region`, `planetary-archipelago`, `cosmic-star-sector`) with `drawMinimap2D` (`@engine/2d`).
- **Axis 31 — 8 Sound Mix & Bus Balances (`--sound-mix` / `meta.soundMix`)**: `balanced-studio`, `punchy-sfx-forward`, `music-driven-groove`, `atmospheric-reverb-bed`, `asmr-tactile-quiet`, `retro-mono-crunch`, `streamer-safe-no-music`, `custom`.
  - **Runtime Wiring (`getRuntimeSoundMix` / `SOUND_MIX_RECIPES`)**: Exposes `sfxVolume`, `musicVolume`, `musicEnabled`, and `mixNote`. `defineGame` / `startGame` applies `sfxVolume` & `musicVolume` directly onto `AudioDirectorInterface` at boot (muting music completely when `streamer-safe-no-music` is active; shell sets `data-og-sound-mix`).
- **Axis 32 — 8 UI Density & Chrome Scales (`--ui-density` / `meta.uiDensity`)**: `zero-chrome-diegetic`, `minimal-corner-chips`, `balanced-arcade-bar`, `tactical-multi-panel`, `spreadsheet-strategy-rich`, `mobile-thumb-large`, `accessibility-large-text`, `custom`.
  - **Runtime Wiring (`getRuntimeUiDensity` / `UI_DENSITY_RECIPES` & `applyUiDensityTokens`)**: Exposes `hudScale`, `fontScale`, `minTouchPx`, `compactBadges`, and `densityNote`. `createGameShell` calls `applyUiDensityTokens(target, meta.uiDensity)` (`@engine` / `engine/ui/theme.ts`) to set `data-og-ui-density` plus CSS custom properties `--og-hud-scale`, `--og-font-scale`, and `--og-touch-min` (enforcing `56px` touch targets and `1.28x` typography on `accessibility-large-text`).
- **Axis 33 — 9 Accessibility Presets (`--a11y` / `meta.accessibilityPreset`)**: `standard`, `reduced-motion-safe`, `colorblind-assisted`, `high-visibility-large`, `one-hand-assist`, `slow-mo-assist`, `audio-captions-visual`, `zero-flashing-photosensitive`, `custom`.
  - **Runtime Wiring (`getRuntimeAccessibilityPreset` / `RUNTIME_ACCESSIBILITY_PRESETS` from `@engine/matrix`)**: Exposes `reducedMotion`, `zeroFlashing`, `simSpeedScale`, `visualCaptions`, `preferLargeUi`, `preferColorblindPalette`, and `a11yNote` (clamping flashes on `zero-flashing-photosensitive`, dialing sim speed to `0.75x` on `slow-mo-assist`, and pairing `colorblind-assisted` / `high-visibility-large` with CVD-safe palettes & large UI).
- **Axis 34 — 8 Procedural Audio Foley Profiles (`--foley` / `meta.proceduralAudioFoley`)**: `arcade-crisp`, `wood-paper-tabletop`, `metallic-industrial`, `organic-nature-water`, `retro-bitcrushed`, `orchestral-resonant`, `sci-fi-laser-synth`, `custom`.
  - **Runtime Wiring (`getRuntimeProceduralAudioFoley` / `RUNTIME_PROCEDURAL_AUDIO_FOLEYS` + `AudioDirector.setFoleyProfile`)**: Exposes `pitchScale`, `lowpassHz`, `gainScale`, and `foleyNote` to filter and pitch-shape `AudioDirector.sfx(...)` synthesized buffers via `audio.setFoleyProfile({ pitchScale, lowpassHz, gainScale })`.
- **Axis 35 — 9 Animation & Motion Styles (`--anim` / `meta.animationStyle`)**: `smooth-60fps`, `snappy-2frame-pixel`, `stepped-stopmotion-12fps`, `squash-stretch-cartoon`, `procedural-ik-spring`, `card-flip-slide-tween`, `physics-ragdoll-pendulum`, `minimal-fade-cut`, `custom`.
  - **Runtime Wiring (`getRuntimeAnimationStyle` / `RUNTIME_ANIMATION_STYLES`)**: Exposes `stepQuantizeFps` (`12` for stop-motion, `15` for 2-frame pixel, `0` continuous), `squashScale`, `tweenSpeedScale`, `usesPhysicsSwing`, and `animNote`. `composeGameBlueprint` automatically pairs `'physics-ragdoll-pendulum'` with `createVerletWorld2D` (`@engine/core/verlet2d.ts`).
- **Axis 36 — 9 Scoring & Victory Structures (`--scoring` / `meta.scoringStructure`)**: `raw-points-highscore`, `par-stars-3tier`, `speedrun-timer-medal`, `survival-time-waves`, `completion-percentage`, `story-endings-collected`, `elo-rank-ladder`, `cozy-unscored-sandbox`, `custom`.
  - **Runtime Wiring (`getRuntimeScoringStructure` / `RUNTIME_SCORING_STRUCTURES`)**: Exposes `showsNumericScore`, `showsParStars`, `showsMedalGrade`, `tracksTime`, `unscoredCozy`, and `scoringNote` to calibrate `mountHud` telemetry, `createScoreTracker` grading, and end-of-run screens.

---

## CLI Examples

```bash
# 1. Inspect every valid ID across all 36 orthogonal axes
node tools/new-game.mjs --list-matrix --json

# 2. [AUTO] Roll a cohesive random 36-axis blueprint (dry-run preview or scaffold with optional locks)
node tools/new-game.mjs --auto --preview --json
node tools/new-game.mjs --auto --seed 42 --mode 3d --quality polished --json

# 3. Dry-run preview from natural language in any language — no exact matrix IDs required!
node tools/new-game.mjs --from-prompt "cozy underwater watercolor puzzle with undo rewind and colorblind-safe colors" --preview --json
node tools/new-game.mjs --from-prompt "水墨武侠格斗，竹林山道，节奏明快，支持中文" --preview --json

# 4. Auto-compose and scaffold all 36 axes directly from a natural-language prompt
node tools/new-game.mjs crypt-cards --title "Crypt Cards" --from-prompt "dark gothic turn-based eldritch card deckbuilder with branching map, tarot filigree, and permadeath run" --json

# 4. Risograph Duotone Nonogram Logic Puzzle (Colorblind-Safe Okabe-Ito + Undo Rewind + One-Hand Tap)
node tools/new-game.mjs ink-grid --title "Ink Grid" --genre-id nonogram-logic --art risograph-duotone --pacing contemplative-turn --controls one-hand-tap --palette colorblind-okabe-ito --fail-state undo-turn-rewind --meta-prog daily-streak-calendar --json

# 5. Cel-Shaded Oceanic Naval Maritime Combat (Island Archipelago + Buoyant Sailing + Extraction Loot)
node tools/new-game.mjs gale-corsair --title "Gale Corsair" --genre-id naval-maritime-combat --art cel-oceanic --setting pirate-maritime --camera top-down-rotating --physics buoyant-ship-sailing --world-gen island-archipelago --lighting underwater-caustics --pacing steady-adventure --fail-state extraction-lose-loot --json

# 6. Oscilloscope Vector Typing Combat Arcade (Brisk Arcade + Typing Keyboard + High-Contrast Accessible)
node tools/new-game.mjs pulse-lexicon --title "Pulse Lexicon" --genre-id typing-combat --art vector-wireframe --audio synthwave-arp --pacing brisk-arcade --controls typing-keyboard --palette high-contrast-accessible --fail-state lives-arcade --json

# 7. Gouache Storybook Alpine Shopkeeper Sim (Town Hub Rebuild + Cozy No-Fail + Celtic Tavern Audio)
node tools/new-game.mjs hearth-ledger --title "Hearth Ledger" --genre-id shopkeeper-merchant --art gouache-storybook --setting alpine-mountain-peak --audio celtic-tavern --lighting aurora-polar --meta-prog town-hub-rebuild --pacing zen-meditative --controls mouse-only-tactical --fail-state no-fail-cozy --json

# 8. Brutalist Concrete 3D Heist Caper Tactics (Slow-Burn Tension + Stealth LOS + Eclipse Crimson)
node tools/new-game.mjs vault-zero --title "Vault Zero" --genre-id heist-caper-tactics --art brutalist-concrete --play stealth-line-of-sight --loop heist-plan-execute --lighting eclipse-crimson --pacing slow-burn-tension --controls universal-hybrid --fail-state extraction-lose-loot --combat stealth-takedown --ai stealth-patrol-alert --vfx minimal-clean --session arcade-10min --mode 3d --quality flagship --json

# 9. Mayan Jade Rhythm-Tactics Dungeon (Beat-Grid Step + Streamer-Safe Audio + Large Text Accessibility)
node tools/new-game.mjs jade-tempo --title "Jade Tempo" --genre-id rhythm-tactics-dungeon --art mayan-jade-carving --setting mayan-jungle-temple --play beat-grid-step --lighting jade-canopy-dapple --prog-curve diminishing-mastery --world-scale multi-room-dungeon --sound-mix streamer-safe-no-music --ui-density accessibility-large-text --json

# 10. Bamboo Mountain Dojo Brawler (36-Axis Flags: Zero-Flashing A11y + Wood/Nature Foley + 12fps Stop-Motion + 3-Tier Stars)
node tools/new-game.mjs bamboo-duel --title "Bamboo Duel" --genre-id brawler-beatemup --art sumi-e-wash --setting bamboo-mountain-dojo --audio shakuhachi-zen --hud-style bamboo-scroll-strip --lighting bamboo-emerald-mist --meta-prog dojo-belt-mastery --a11y zero-flashing-photosensitive --foley organic-nature-water --anim stepped-stopmotion-12fps --scoring par-stars-3tier --json
```

---

## Runtime Composition Helpers

```ts
import {
  getArtStyleRecipe,
  getLightingMoodRecipe,
  getMetaProgressionRecipe,
  getRuntimeProgressionCurve,
  getRuntimeSoundMix,
  getRuntimeUiDensity,
  getRuntimeWorldScale,
  resolveTelegraphSec,
  applyColorPaletteMoodTokens,
  applyUiDensityTokens,
} from '@engine';
import {
  composeGameBlueprint,
  getRuntimeAccessibilityPreset,
  getRuntimeAiBehavior,
  getRuntimeAnimationStyle,
  getRuntimeCameraJuice,
  getRuntimeCombatStyle,
  getRuntimeEconomyModel,
  getRuntimeNarrativeDelivery,
  getRuntimePhysicsFeel,
  getRuntimeProceduralAudioFoley,
  getRuntimeScoringStructure,
  getRuntimeSessionLength,
  getRuntimeVfxDensity,
} from '@engine/matrix';
import { getPalette2DForArtStyle, applyColorPaletteMood2D } from '@engine/2d';
import { applyArtStyle3D } from '@engine/3d';

// Resolve all 36 axes + shell theme overrides + audio palette + lighting + Axes 17-36 runtime knobs:
const bp = composeGameBlueprint({
  genre: 'heist-caper-tactics',
  art: 'brutalist-concrete',
  play: 'stealth-line-of-sight',
  camera: 'top-down',
  setting: 'modern-urban',
  loop: 'heist-plan-execute',
  audio: 'jazz-noir',
  physics: 'grid-discrete',
  players: 'solo-campaign',
  hudStyle: 'tactical-bezel',
  tone: 'mischievous-heist',
  lightingMood: 'noir-chiaroscuro',
  metaProgression: 'town-hub-rebuild',
  pacing: 'slow-burn-tension',
  controlScheme: 'universal-hybrid',
  colorPaletteMood: 'colorblind-okabe-ito',
  failStateStyle: 'extraction-lose-loot',
  combatStyle: 'stealth-takedown',
  aiBehavior: 'stealth-patrol-alert',
  vfxDensity: 'minimal-clean',
  sessionLength: 'arcade-10min',
  economyModel: 'ammo-scarcity-survival',
  narrativeDelivery: 'radio-codec-comms',
  physicsFeel: 'grid-step-crisp',
  cameraJuice: 'tactical-pan-zoom',
  progressionCurve: 'horizontal-sidegrades',
  worldScale: 'multi-room-dungeon',
  soundMix: 'punchy-sfx-forward',
  uiDensity: 'tactical-multi-panel',
  accessibilityPreset: 'zero-flashing-photosensitive',
  proceduralAudioFoley: 'wood-paper-tabletop',
  animationStyle: 'smooth-60fps',
  scoringStructure: 'par-stars-3tier',
});

// Inspect recipes & enforce the >= 0.50s telegraph floor for any pacing:
const art = getArtStyleRecipe('risograph-duotone');
const lighting = getLightingMoodRecipe('aurora-polar');
const metaProg = getMetaProgressionRecipe('town-hub-rebuild');
const combat = getRuntimeCombatStyle(bp.combatStyle);
const ai = getRuntimeAiBehavior(bp.aiBehavior);
const vfx = getRuntimeVfxDensity(bp.vfxDensity);
const session = getRuntimeSessionLength(bp.sessionLength);
const economy = getRuntimeEconomyModel(bp.economyModel);
const narrative = getRuntimeNarrativeDelivery(bp.narrativeDelivery);
const feel = getRuntimePhysicsFeel(bp.physicsFeel);
const camJuice = getRuntimeCameraJuice(bp.cameraJuice);
const progCurve = getRuntimeProgressionCurve(bp.progressionCurve);
const worldScale = getRuntimeWorldScale(bp.worldScale);
const soundMix = getRuntimeSoundMix(bp.soundMix);
const uiDensity = getRuntimeUiDensity(bp.uiDensity);
const a11y = getRuntimeAccessibilityPreset(bp.accessibilityPreset);
const foley = getRuntimeProceduralAudioFoley(bp.proceduralAudioFoley);
const animStyle = getRuntimeAnimationStyle(bp.animationStyle);
const scoring = getRuntimeScoringStructure(bp.scoringStructure);
const telegraphSec = resolveTelegraphSec(0.65, bp.pacing); // guaranteed >= 0.50s

// 2D renderer: derive a full Palette2D from any of the 100 ArtStyleIds + apply ColorPaletteMoodId:
const palette2d = applyColorPaletteMood2D(
  getPalette2DForArtStyle('risograph-duotone', 'aurora-polar'),
  'colorblind-okabe-ito',
);

// 3D renderer: apply lighting, sky, fog, ground PBR, and bloom from any ArtStyleId:
applyArtStyle3D(stage3d.scene, 'brutalist-concrete');
```
