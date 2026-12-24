import type { Stage2D, Texture2DHandle } from '@engine/2d';
import {
  ARENA_BOTTOM,
  ARENA_CX,
  ARENA_CY,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  CORE_X,
  CORE_Y,
  GALLERY_ROW1_Y,
  GALLERY_ROW2_Y,
  PAL,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';
import type { GalleryFocus } from '../sim/types.ts';

export interface TerrainAssets {
  readonly deckTex: Texture2DHandle;
}

export function bakeTerrainAssets(stage: Stage2D): TerrainAssets {
  const deckTex = stage.bakeTerrain('runestone-slate', 512, 512, 42);
  return { deckTex };
}

const PYLONS: readonly [number, number][] = [
  [ARENA_LEFT + 34, ARENA_TOP + 34],
  [ARENA_RIGHT - 34, ARENA_TOP + 34],
  [ARENA_LEFT + 34, ARENA_BOTTOM - 34],
  [ARENA_RIGHT - 34, ARENA_BOTTOM - 34],
];

const MONOLITHS: readonly [number, number, number, number][] = [
  [86, 118, 34, 148],
  [128, 512, 46, 190],
  [878, 152, 42, 170],
  [848, 476, 30, 132],
  [478, 56, 76, 34],
  [478, 592, 92, 38],
  [34, 330, 20, 86],
  [928, 336, 22, 94],
];

function drawVoidBackdrop(stage: Stage2D, camX: number, camY: number, time: number): void {
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 320, WORLD_H + 320, PAL.voidTop, { mat: 'flat' });
  // Soft radial violet nebula bands baked as overlapping translucent slabs.
  const parX = (camX - ARENA_CX) * 0.12;
  const parY = (camY - ARENA_CY) * 0.12;
  stage.drawRect(WORLD_W * 0.5 + parX * 0.5, WORLD_H * 0.24 + parY * 0.5, 720, 150, 0x1a1038, { mat: 'flat', alpha: 0.42 });
  stage.drawRect(WORLD_W * 0.5 - parX * 0.4, WORLD_H * 0.82 + parY * 0.4, 820, 170, 0x082233, { mat: 'flat', alpha: 0.4 });
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 320, WORLD_H + 320, PAL.voidBot, { mat: 'flat', alpha: 0.28 });

  // Layer-1 parallax monoliths.
  const mx = (camX - ARENA_CX) * 0.24;
  const my = (camY - ARENA_CY) * 0.24;
  for (let i = 0; i < MONOLITHS.length; i += 1) {
    const m = MONOLITHS[i];
    if (!m) continue;
    const [bx, by, bw, bh] = m;
    const x = bx + mx;
    const y = by + my;
    const depth = 0.75 + (i % 3) * 0.16;
    stage.drawRect(x, y, bw * depth, bh * depth, PAL.monolith, { radius: 4, mat: 'gouache', alpha: 0.92 });
    stage.drawRect(x - bw * 0.14, y, bw * 0.18 * depth, bh * 0.86 * depth, PAL.monolithEdge, { radius: 2, mat: 'lit', alpha: 0.55 });
    const pulse = 0.55 + 0.35 * Math.sin(time * 1.4 + i * 1.3);
    stage.drawRect(x + bw * 0.12, y - bh * 0.2, 2.2, bh * 0.36 * depth, PAL.cyan, { mat: 'gloss', alpha: 0.5 * pulse });
    stage.drawRect(x, y - bh * 0.5 * depth - 2, bw * 0.5, 4, PAL.violet, { mat: 'gloss', alpha: 0.35 });
  }

  // Faint star/ember motes in the void (deterministic positions).
  for (let i = 0; i < 26; i += 1) {
    const sx = ((i * 137.5 + 41) % WORLD_W) + mx * 0.6;
    const sy = ((i * 89.3 + 23) % WORLD_H) + my * 0.6 + Math.sin(time * 0.8 + i) * 4;
    const tw = 0.25 + 0.25 * Math.sin(time * 2.1 + i * 2.7);
    stage.drawCircle(sx, sy, i % 4 === 0 ? 2.2 : 1.4, i % 3 === 0 ? PAL.violet : PAL.cyan, {
      mat: 'gloss',
      alpha: Math.max(0.08, tw),
      glow: 0.2,
    });
  }
}

export function drawBackdropLayers(stage: Stage2D, gallery: GalleryFocus, camX: number, camY: number, time: number): void {
  drawVoidBackdrop(stage, camX, camY, time);
  void gallery;
}

function drawDeckSlab(stage: Stage2D, tex: Texture2DHandle): void {
  stage.markLayer();
  // Under-deck cyan glow halo around the floating bastion.
  stage.drawRect(ARENA_CX, ARENA_CY + 8, ARENA_RIGHT - ARENA_LEFT + 70, ARENA_BOTTOM - ARENA_TOP + 66, PAL.cyanDeep, {
    radius: 36,
    mat: 'gloss',
    alpha: 0.34,
    glow: 0.35,
  });
  stage.drawRect(ARENA_CX, ARENA_CY + 12, ARENA_RIGHT - ARENA_LEFT + 104, ARENA_BOTTOM - ARENA_TOP + 96, PAL.cyanDeep, {
    radius: 54,
    mat: 'flat',
    alpha: 0.12,
  });

  // Bevelled dark runestone-slate slab.
  stage.drawRect(ARENA_CX, ARENA_CY + 6, ARENA_RIGHT - ARENA_LEFT + 24, ARENA_BOTTOM - ARENA_TOP + 24, 0x070b16, {
    radius: 24,
    mat: 'gouache',
  });
  stage.drawRect(ARENA_CX, ARENA_CY, ARENA_RIGHT - ARENA_LEFT, ARENA_BOTTOM - ARENA_TOP, PAL.deckEdge, {
    radius: 20,
    mat: 'gouache',
  });

  // The playable central runestone-slate surface.
  const innerW = ARENA_RIGHT - ARENA_LEFT - 28;
  const innerH = ARENA_BOTTOM - ARENA_TOP - 28;
  stage.drawSprite(tex, ARENA_CX, ARENA_CY, innerW, innerH, {
    u0: 0,
    v0: 0,
    u1: innerW / 256,
    v1: innerH / 256,
    lit: 0.12,
  });
  // Slight dark glaze so neon actors read with strong contrast.
  stage.drawRect(ARENA_CX, ARENA_CY, innerW, innerH, 0x070a18, { radius: 14, mat: 'flat', alpha: 0.34 });

  // Rim trim border.
  stage.drawRect(ARENA_CX, ARENA_TOP + 6, ARENA_RIGHT - ARENA_LEFT - 12, 10, PAL.deckRim, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_CX, ARENA_BOTTOM - 6, ARENA_RIGHT - ARENA_LEFT - 12, 10, PAL.deckRim, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_LEFT + 6, ARENA_CY, 10, ARENA_BOTTOM - ARENA_TOP - 12, PAL.deckRim, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_RIGHT - 6, ARENA_CY, 10, ARENA_BOTTOM - ARENA_TOP - 12, PAL.deckRim, { radius: 4, mat: 'lit' });
}

function drawConduitsAndPylons(stage: Stage2D, time: number): void {
  const cx = ARENA_CX;
  const cy = ARENA_CY;
  const pulse = 0.55 + 0.4 * Math.sin(time * 2.4);

  // Diagonal rune conduits radiating from the Sanctuary Core to the four pylons.
  for (const [px, py] of PYLONS) {
    const dx = px - cx;
    const dy = py - cy;
    const steps = 16;
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const x = cx + dx * t;
      const y = cy + dy * t;
      const lit = i % 2 === 0;
      const w = 14 - t * 4;
      stage.drawRect(x, y, w, 4.5, lit ? PAL.cyanDeep : PAL.deckTrim, { radius: 2, mat: lit ? 'gloss' : 'lit', alpha: lit ? 0.72 + 0.2 * pulse : 0.8 });
      if (lit && i > 2) {
        stage.drawRect(x, y, 5, 5, PAL.cyanBright, { radius: 1.5, mat: 'gloss', alpha: 0.35 + 0.4 * pulse });
      }
    }
  }

  // Cardinal rune inlays framing the core.
  for (const [ox, oy] of [[0, -88], [0, 88], [-108, 0], [108, 0]] as const) {
    stage.drawRing(cx + ox, cy + oy, 14, 2.2, PAL.cyan, { mat: 'gloss', alpha: 0.42 + 0.22 * pulse });
    stage.drawCircle(cx + ox, cy + oy, 4.2, PAL.violet, { mat: 'gloss', alpha: 0.75, glow: 0.2 });
  }

  // Subtle slate seams across the deck.
  for (const gx of [240, 336, 624, 720]) {
    stage.drawRect(gx, cy, 2, 340, PAL.deckTrim, { mat: 'flat', alpha: 0.55 });
  }
  for (const gy of [190, 450]) {
    stage.drawRect(cx, gy, 620, 2, PAL.deckTrim, { mat: 'flat', alpha: 0.55 });
  }

  // Corner pylons.
  for (let i = 0; i < PYLONS.length; i += 1) {
    const p = PYLONS[i];
    if (!p) continue;
    const [x, y] = p;
    stage.drawRect(x, y + 8, 52, 16, 0x000000, { radius: 8, mat: 'shadow', alpha: 0.45 });
    stage.drawRect(x, y + 4, 46, 40, PAL.pylonBase, { radius: 8, mat: 'gouache' });
    stage.drawRect(x, y, 36, 32, PAL.pylonPlate, { radius: 6, mat: 'lit' });
    stage.drawRect(x - 10, y - 4, 10, 24, PAL.deckRim, { radius: 3, mat: 'lit' });
    stage.drawRect(x + 10, y - 4, 10, 24, PAL.deckRim, { radius: 3, mat: 'lit' });
    const glowA = 0.65 + 0.3 * Math.sin(time * 3 + i * 1.4);
    stage.drawCircle(x, y - 2, 6.5, i % 2 === 0 ? PAL.cyan : PAL.violet, { mat: 'gloss', glow: 0.4, alpha: glowA });
    stage.drawRing(x, y - 2, 12, 2, PAL.cyanBright, { mat: 'gloss', alpha: 0.55 });
  }
}

function drawGalleryPlinths(stage: Stage2D, time: number): void {
  // Row 1 pedestals sit slightly above the top-row actor feet; Row 2 beneath VFX anchors.
  void time;
  const ped = (x: number, y: number, accent: number, w = 84): void => {
    stage.drawRect(x, y + 30, w, 26, 0x000000, { radius: 13, mat: 'shadow', alpha: 0.46 });
    stage.drawRect(x, y + 24, w - 10, 20, 0x131c33, { radius: 10, mat: 'gouache' });
    stage.drawRect(x, y + 19, w - 18, 13, 0x2b3a60, { radius: 6.5, mat: 'lit' });
    stage.drawRing(x, y + 19, 26, 2.4, accent, { mat: 'gloss' });
    stage.drawCircle(x, y + 19, 5, accent, { mat: 'gloss', alpha: 0.8, glow: 0.3 });
  };
  const accents = [PAL.cyan, PAL.magenta, PAL.gold, PAL.orange, PAL.violet, PAL.cyanBright, PAL.green];
  const row1 = [84, 194, 304, 414, 548, 678, 806];
  for (let i = 0; i < row1.length; i += 1) {
    const x = row1[i] ?? 0;
    ped(x, GALLERY_ROW1_Y, accents[i] ?? PAL.cyan, i === 4 ? 104 : 84);
  }
  const row2 = [66, 184, 302, 420, 538, 656, 774, 892];
  for (let i = 0; i < row2.length; i += 1) {
    const x = row2[i] ?? 0;
    stage.drawRect(x, GALLERY_ROW2_Y + 44, 104, 34, 0x000000, { radius: 17, mat: 'shadow', alpha: 0.46 });
    stage.drawRect(x, GALLERY_ROW2_Y + 36, 94, 26, 0x101a30, { radius: 13, mat: 'gouache' });
    stage.drawRect(x, GALLERY_ROW2_Y + 31, 82, 15, 0x26365a, { radius: 7.5, mat: 'lit' });
    stage.drawRing(x, GALLERY_ROW2_Y + 31, 34, 2.2, i % 2 === 0 ? PAL.cyan : PAL.violet, { mat: 'gloss', alpha: 0.85 });
  }
  // Divider rail between row 1 and row 2.
  stage.drawRect(ARENA_CX, 300, 860, 3, PAL.cyanDeep, { radius: 1.5, mat: 'gloss', alpha: 0.55 });
  stage.drawRect(ARENA_CX, 304, 860, 1.5, PAL.cyanBright, { radius: 1, mat: 'gloss', alpha: 0.25 });
}

export function drawDeckLayer(stage: Stage2D, r: TerrainAssets, gallery: GalleryFocus, time: number): void {
  drawDeckSlab(stage, r.deckTex);
  drawConduitsAndPylons(stage, time);
  if (gallery !== null) {
    drawGalleryPlinths(stage, time);
  }
  // Sanctuary core plinth ring (decorative base under the core).
  if (gallery === null) {
    stage.drawRect(CORE_X, CORE_Y + 20, 92, 40, 0x000000, { radius: 20, mat: 'shadow', alpha: 0.5 });
    stage.drawRect(CORE_X, CORE_Y + 12, 84, 34, 0x111a31, { radius: 16, mat: 'gouache' });
    stage.drawRect(CORE_X, CORE_Y + 6, 70, 20, 0x243457, { radius: 10, mat: 'lit' });
  }
}

export function drawCornerShadows(stage: Stage2D, time: number): void {
  // Layer 5 vignette frame bars (screen-space world bands) to focus the eye on the deck.
  const a = 0.32;
  stage.drawRect(ARENA_CX, 4, WORLD_W, 60, 0x02030a, { mat: 'flat', alpha: a });
  stage.drawRect(ARENA_CX, WORLD_H - 4, WORLD_W, 60, 0x02030a, { mat: 'flat', alpha: a });
  stage.drawRect(4, ARENA_CY, 44, WORLD_H, 0x02030a, { mat: 'flat', alpha: a });
  stage.drawRect(WORLD_W - 4, ARENA_CY, 44, WORLD_H, 0x02030a, { mat: 'flat', alpha: a });
  void time;
}
