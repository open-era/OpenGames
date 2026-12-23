import type { Stage2D, Texture2DHandle } from '@engine/2d';
import { CORE_POS, DECK, WORLD_H, WORLD_W } from '../content/catalog';

export interface TerrainAssets {
  floorTex: Texture2DHandle;
  daisTex: Texture2DHandle;
}

const MONOLITHS = [
  { x: 54, y: 112, w: 46, h: 122, depth: 0.22, accent: 0x0ea5e9 },
  { x: 84, y: 318, w: 36, h: 96, depth: 0.18, accent: 0x38bdf8 },
  { x: 52, y: 524, w: 52, h: 128, depth: 0.24, accent: 0x6366f1 },
  { x: 904, y: 122, w: 48, h: 130, depth: 0.22, accent: 0x38bdf8 },
  { x: 878, y: 336, w: 34, h: 92, depth: 0.18, accent: 0x0ea5e9 },
  { x: 908, y: 520, w: 50, h: 124, depth: 0.24, accent: 0x6366f1 },
  { x: 268, y: 42, w: 68, h: 42, depth: 0.16, accent: 0x0284c7 },
  { x: 692, y: 44, w: 64, h: 40, depth: 0.16, accent: 0x0284c7 },
  { x: 274, y: 598, w: 72, h: 44, depth: 0.2, accent: 0x38bdf8 },
  { x: 686, y: 596, w: 68, h: 44, depth: 0.2, accent: 0x38bdf8 },
] as const;

const PYLONS = [
  { x: DECK.minX + 18, y: DECK.minY + 18 },
  { x: DECK.maxX - 18, y: DECK.minY + 18 },
  { x: DECK.minX + 18, y: DECK.maxY - 18 },
  { x: DECK.maxX - 18, y: DECK.maxY - 18 },
] as const;

export function createTerrainAssets(stage: Stage2D): TerrainAssets {
  const floorTex = stage.bakeTerrain('runestone-slate', 512, 512, 42);
  const daisTex = stage.bakeAtlas('sanctuary-dais', 256, 256, (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.clearRect(0, 0, w, h);

    // Outer octagonal stone ring
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 118);
    grad.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
    grad.addColorStop(0.55, 'rgba(15, 29, 54, 0.82)');
    grad.addColorStop(0.86, 'rgba(30, 48, 78, 0.92)');
    grad.addColorStop(1, 'rgba(10, 18, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.fill();

    // Engraved concentric arcane rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, 0, Math.PI * 2);
    ctx.stroke();

    // 8 radial rune notches
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.8)' : 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = i % 2 === 0 ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
      ctx.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
      ctx.stroke();
    }
  });
  return { floorTex, daisTex };
}

export function drawAbyssAndMonoliths(stage: Stage2D, time: number, camDx: number, camDy: number): void {
  // Layer 1: Obsidian Abyss + Parallax Monoliths + Floating Shards
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 320, WORLD_H + 260, 0x050814, { mat: 'flat' });
  stage.drawCircle(CORE_POS.x, CORE_POS.y, 430, 0x0a1936, { mat: 'flat', alpha: 0.48 });
  stage.drawCircle(CORE_POS.x, CORE_POS.y, 260, 0x0d2b4e, { mat: 'flat', alpha: 0.36 });

  for (const [i, m] of MONOLITHS.entries()) {
    const px = m.x - camDx * m.depth;
    const py = m.y - camDy * m.depth + Math.sin(time * 0.9 + i * 1.1) * 5;
    // Monolith cast silhouette & stone pillar
    stage.drawRect(px + 6, py + 12, m.w, m.h, 0x02040a, { radius: 6, mat: 'shadow', alpha: 0.65 });
    stage.drawRect(px, py, m.w, m.h, 0x111a2e, { radius: 5, mat: 'lit' });
    stage.drawRect(px, py - m.h * 0.36, m.w - 8, 12, 0x1e2c48, { radius: 3, mat: 'gloss' });
    // Glowing rune channel down spire
    const pulse = 0.45 + 0.35 * Math.sin(time * 2.2 + i);
    stage.drawRect(px, py + 4, 4, m.h * 0.58, m.accent, { radius: 2, mat: 'gloss', alpha: pulse, glow: 0.6 });
  }

  // Drifting abyssal crystal motes
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + time * 0.04;
    const rx = 435 + (i % 3) * 32;
    const ry = 278 + (i % 2) * 28;
    const sx = CORE_POS.x + Math.cos(a) * rx - camDx * 0.14;
    const sy = CORE_POS.y + Math.sin(a) * ry - camDy * 0.14;
    stage.drawRect(sx, sy, 6, 11, i % 3 === 0 ? 0x38bdf8 : 0x818cf8, {
      rotation: a + 0.6,
      radius: 2,
      mat: 'gloss',
      alpha: 0.55,
      glow: 0.45,
    });
  }
}

export function drawUnderDeckPlinth(stage: Stage2D, time: number): void {
  // Layer 2: Under-deck cyan energy plinth glow + floating stone soffit
  stage.markLayer();
  const deckW = DECK.maxX - DECK.minX;
  const deckH = DECK.maxY - DECK.minY;
  const glowAlpha = 0.24 + 0.08 * Math.sin(time * 2.4);

  // Abyssal drop shadow & cyan levitation aura under the bastion
  stage.drawRect(DECK.cx, DECK.cy + 26, deckW + 34, deckH + 34, 0x02040a, { radius: 22, mat: 'shadow', alpha: 0.72 });
  stage.drawRect(DECK.cx, DECK.cy + 14, deckW + 28, deckH + 26, 0x06b6d4, {
    radius: 20,
    mat: 'gloss',
    alpha: glowAlpha,
    glow: 0.7,
  });

  // 3D terraced underside stone lip (gives bastion vertical floating thickness)
  stage.drawRect(DECK.cx, DECK.cy + 18, deckW + 10, deckH + 14, 0x0d1628, { radius: 14, mat: 'lit' });
  stage.drawRect(DECK.cx, DECK.cy + 10, deckW + 14, deckH + 10, 0x16243d, { radius: 13, mat: 'lit' });
  // Cyan levitation strip along bottom bevel
  stage.drawRect(DECK.cx, DECK.maxY + 12, deckW - 44, 5, 0x22d3ee, {
    radius: 2,
    mat: 'gloss',
    alpha: 0.65,
    glow: 0.65,
  });
}

export function drawBastionDeck(stage: Stage2D, assets: TerrainAssets, time: number, coreHitFlash: number): void {
  // Layer 3: Runestone Slate Bastion Deck, 3D Conduits, Sanctuary Dais & Corner Pylons
  stage.markLayer();
  const deckW = DECK.maxX - DECK.minX;
  const deckH = DECK.maxY - DECK.minY;

  // Beveled outer stone parapet frame
  stage.drawRect(DECK.cx, DECK.cy, deckW + 16, deckH + 16, 0x223352, { radius: 14, mat: 'lit' });
  stage.drawRect(DECK.cx, DECK.cy, deckW + 6, deckH + 6, 0x121d33, { radius: 11, mat: 'lit' });

  // Midnight-tinted baked runestone-slate deck surface
  stage.drawSprite(assets.floorTex, DECK.cx, DECK.cy, deckW, deckH, {
    tint: 0x6c8db5,
    lit: 1,
    alpha: 0.96,
  });
  // Subtle midnight atmospheric glaze for crisp figure-ground contrast
  stage.drawRect(DECK.cx, DECK.cy, deckW, deckH, 0x0a1326, { radius: 8, mat: 'flat', alpha: 0.34 });

  // Recessed stone border trim
  stage.drawRect(DECK.cx, DECK.minY + 6, deckW - 24, 5, 0x2d4368, { radius: 2, mat: 'lit' });
  stage.drawRect(DECK.cx, DECK.maxY - 6, deckW - 24, 5, 0x2d4368, { radius: 2, mat: 'lit' });
  stage.drawRect(DECK.minX + 6, DECK.cy, 5, deckH - 24, 0x2d4368, { radius: 2, mat: 'lit' });
  stage.drawRect(DECK.maxX - 6, DECK.cy, 5, deckH - 24, 0x2d4368, { radius: 2, mat: 'lit' });

  // Diagonal 3D rune conduits connecting all 4 corner pylons to the Sanctuary Core
  const conduitColor = coreHitFlash > 0 ? 0xff4d7d : 0x22d3ee;
  const conduitPulse = 0.42 + 0.22 * Math.sin(time * 3.1);
  for (const p of PYLONS) {
    const mx = (p.x + CORE_POS.x) * 0.5;
    const my = (p.y + CORE_POS.y) * 0.5;
    const len = Math.hypot(CORE_POS.x - p.x, CORE_POS.y - p.y) - 64;
    const ang = Math.atan2(CORE_POS.y - p.y, CORE_POS.x - p.x);
    // Dark stone trench + luminous cyan conduit inlay
    stage.drawRect(mx, my, len, 11, 0x0b1528, { rotation: ang, radius: 3, mat: 'lit' });
    stage.drawRect(mx, my, len - 6, 4, conduitColor, {
      rotation: ang,
      radius: 2,
      mat: 'gloss',
      alpha: conduitPulse,
      glow: 0.55,
    });
  }

  // Cardinal stone walkways
  stage.drawRect(DECK.cx, DECK.cy, deckW - 56, 18, 0x1a2a47, { radius: 4, mat: 'lit', alpha: 0.42 });
  stage.drawRect(DECK.cx, DECK.cy, 18, deckH - 56, 0x1a2a47, { radius: 4, mat: 'lit', alpha: 0.42 });

  // Central Sanctuary Dais medallion
  stage.drawSprite(assets.daisTex, CORE_POS.x, CORE_POS.y, 172, 172, { lit: 1, alpha: 0.94 });
  stage.drawRing(CORE_POS.x, CORE_POS.y, 68, 2.5, conduitColor, {
    mat: 'gloss',
    alpha: 0.45 + 0.15 * Math.sin(time * 2.8),
    glow: 0.45,
  });

  // 4 Corner Energy Pylons (sculpted multi-part pedestals)
  for (const [i, p] of PYLONS.entries()) {
    const glow = 0.65 + 0.25 * Math.sin(time * 3.5 + i * 1.4);
    stage.drawCircle(p.x, p.y + 4, 21, 0x040712, { mat: 'shadow', alpha: 0.6 });
    stage.drawRect(p.x, p.y, 32, 32, 0x1f3050, { radius: 7, mat: 'lit' });
    stage.drawRect(p.x, p.y, 24, 24, 0x334b76, { radius: 5, rotation: Math.PI * 0.25, mat: 'gouache' });
    stage.drawRect(p.x, p.y - 2, 12, 12, 0xfbbf24, { radius: 3, mat: 'gloss', alpha: 0.85 });
    stage.drawCircle(p.x, p.y - 3, 6.5, conduitColor, { mat: 'gloss', alpha: glow, glow: 0.85 });
  }
}
