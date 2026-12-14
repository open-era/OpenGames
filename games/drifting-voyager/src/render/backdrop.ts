/**
 * Layers 1–3 of Drifting Voyager: 8-bit dithered twilight sky, rotating lighthouse beacon,
 * coastal cliffs, animated 12fps torchlit ocean waves, stone-and-timber pier, and live wind flag.
 */

import { clamp } from '@engine';
import type { StageCanvas2D } from '@engine/2d';
import { PIER_Y, WATERLINE_Y, WORLD_H, WORLD_W, type DriftingWorld } from '../sim/types.ts';
import type { SpriteAtlas } from './sprites.ts';

const STAR_COORDS: readonly (readonly [number, number, number])[] = [
  [84, 52, 0], [162, 88, 1], [238, 42, 2], [326, 74, 0], [412, 36, 1],
  [488, 96, 2], [566, 48, 0], [648, 82, 1], [734, 38, 2], [816, 66, 0],
  [902, 44, 1], [984, 86, 2], [1072, 54, 0], [1156, 38, 1], [1222, 82, 2],
  [196, 144, 1], [364, 134, 2], [528, 148, 0], [712, 128, 1], [868, 142, 0],
  [1024, 132, 2], [1192, 146, 1], [124, 178, 0], [612, 174, 2], [946, 182, 1],
];

const SKY_PALETTES: readonly (readonly [string, string, string, string, string])[] = [
  // Stage 1: Cozy Harbor Dusk
  ['#0b1128', '#141d3f', '#1f2b56', '#303464', '#4d3b59'],
  // Stage 2: Shifting Squall Indigo
  ['#091024', '#12203e', '#1a3154', '#274063', '#3f4262'],
  // Stage 3: Corsair Ember Horizon
  ['#110c21', '#1e1535', '#311c45', '#4c2649', '#6b3346'],
  // Stage 4: Brigantine Spectral Storm
  ['#091220', '#102235', '#17364a', '#214858', '#35485a'],
  // Stage 5+: Sovereign Torchlit Night
  ['#0e0d24', '#1a183c', '#2c2254', '#472a57', '#6a3c48'],
];

/** Layer 1: Dithered 8-bit twilight sky, crescent moon, pixel stars, storm clouds & lighthouse beam. */
export function drawSkyAndBeaconLayer(
  ctx: CanvasRenderingContext2D,
  stage: StageCanvas2D,
  world: DriftingWorld,
  surfaceTile: HTMLCanvasElement | null,
  stepTime: number,
): void {
  stage.markLayer();
  const pal = SKY_PALETTES[(Math.max(1, world.stage) - 1) % SKY_PALETTES.length] ?? SKY_PALETTES[0]!;
  const bandH = 92;

  // 5 stepped 8-bit sky bands + checkerboard pixel dither seams
  for (let i = 0; i < pal.length; i++) {
    const y0 = i * bandH;
    const h = i === pal.length - 1 ? WATERLINE_Y - y0 : bandH;
    ctx.fillStyle = pal[i]!;
    ctx.fillRect(0, y0, WORLD_W, h);
    if (i > 0) {
      ctx.fillStyle = pal[i]!;
      for (let x = 0; x < WORLD_W; x += 12) {
        ctx.fillRect(x, y0 - 6, 6, 6);
        ctx.fillRect(x + 6, y0 - 12, 6, 6);
      }
    }
  }

  // Subtle baked pixel-dither texture grain
  if (surfaceTile) {
    const pat = ctx.createPattern(surfaceTile, 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, WORLD_W, WATERLINE_Y);
      ctx.restore();
    }
  }

  // Stepped 12fps twinkling pixel stars
  const twinkleTick = Math.floor(stepTime * 4);
  for (let i = 0; i < STAR_COORDS.length; i++) {
    const [sx, sy, phase] = STAR_COORDS[i]!;
    const bright = (twinkleTick + phase) % 3 === 0;
    ctx.fillStyle = bright ? '#ffd15c' : '#94a3b8';
    const sz = bright ? 4 : 3;
    ctx.fillRect(sx, sy, sz, sz);
    if (bright) {
      ctx.fillStyle = 'rgba(255, 209, 92, 0.35)';
      ctx.fillRect(sx - 3, sy + 1, 10, 2);
      ctx.fillRect(sx + 1, sy - 3, 2, 10);
    }
  }

  // Sculpted 8-bit pixel-art crescent moon with soft radial halo (zero harsh square boxes)
  const moonX = 1046;
  const moonY = 104;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 64);
  moonGlow.addColorStop(0, 'rgba(255, 209, 92, 0.24)');
  moonGlow.addColorStop(0.55, 'rgba(255, 209, 92, 0.08)');
  moonGlow.addColorStop(1, 'rgba(255, 209, 92, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 64, 0, Math.PI * 2);
  ctx.fill();

  const moonGrid: readonly string[] = [
    '.....yyyyy......',
    '...yyiiiiiyy....',
    '..yiiiiiiiy.....',
    '.yiiiiiy........',
    '.yiiiiy.........',
    'yiiiiy..........',
    'yiiiiy..........',
    'yiiiiy..........',
    'yiiiiy..........',
    'yiiiiy..........',
    '.yiiiiy.........',
    '.yiiiiiy........',
    '..yiiiiiiiyy....',
    '...yyiiiiiiiy...',
    '.....yyyyyyy....',
  ];
  const mScale = 3;
  const mOffX = moonX - Math.floor((16 * mScale) / 2);
  const mOffY = moonY - Math.floor((15 * mScale) / 2);
  for (let my = 0; my < moonGrid.length; my++) {
    const row = moonGrid[my]!;
    for (let mx = 0; mx < row.length; mx++) {
      const ch = row[mx];
      if (ch === 'i') {
        ctx.fillStyle = '#f4e4c1';
        ctx.fillRect(mOffX + mx * mScale, mOffY + my * mScale, mScale, mScale);
      } else if (ch === 'y') {
        ctx.fillStyle = '#ffd15c';
        ctx.fillRect(mOffX + mx * mScale, mOffY + my * mScale, mScale, mScale);
      }
    }
  }

  // Drifting pixel storm clouds reacting to wind direction
  const cloudDrift = (stepTime * (14 + world.wind.current * 0.14)) % (WORLD_W + 280);
  ctx.fillStyle = 'rgba(24, 34, 68, 0.72)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 360 + cloudDrift + WORLD_W + 280) % (WORLD_W + 280)) - 140;
    const cy = 92 + (i % 2) * 58;
    const rw = 114 + (i % 3) * 28;
    ctx.fillRect(Math.round(cx), cy, rw, 18);
    ctx.fillRect(Math.round(cx + 18), cy - 12, rw - 36, 12);
    ctx.fillStyle = 'rgba(255, 191, 71, 0.14)';
    ctx.fillRect(Math.round(cx + 10), cy + 14, rw - 20, 4);
    ctx.fillStyle = 'rgba(24, 34, 68, 0.72)';
  }

  // Rotating warm amber lighthouse beacon beam sweeping across the harbor sky
  const lhLanternX = 94;
  const lhLanternY = 304;
  const sweepAngle = -0.22 + Math.sin(stepTime * 0.65) * 0.24;
  const beamLen = 1240;
  const spread = 0.12;
  ctx.save();
  const beamGrad = ctx.createLinearGradient(
    lhLanternX,
    lhLanternY,
    lhLanternX + Math.cos(sweepAngle) * beamLen,
    lhLanternY + Math.sin(sweepAngle) * beamLen,
  );
  beamGrad.addColorStop(0, 'rgba(255, 209, 92, 0.28)');
  beamGrad.addColorStop(0.35, 'rgba(255, 174, 66, 0.11)');
  beamGrad.addColorStop(1, 'rgba(255, 174, 66, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(lhLanternX, lhLanternY);
  ctx.lineTo(
    lhLanternX + Math.cos(sweepAngle - spread) * beamLen,
    lhLanternY + Math.sin(sweepAngle - spread) * beamLen,
  );
  ctx.lineTo(
    lhLanternX + Math.cos(sweepAngle + spread) * beamLen,
    lhLanternY + Math.sin(sweepAngle + spread) * beamLen,
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  stage.recordCraftedDraw(8, true);
}

/** Layer 2: Distant coastal sea-stacks, stone lighthouse headland, pines, and animated wind pennant. */
export function drawParallaxCoastLayer(
  ctx: CanvasRenderingContext2D,
  stage: StageCanvas2D,
  world: DriftingWorld,
  atlas: SpriteAtlas,
  stepTime: number,
): void {
  stage.markLayer();

  // Sculpted jagged coastal sea-stacks & nostalgic far-shore harbor cottages
  const farPeaks: readonly (readonly [number, number, number, boolean])[] = [
    [250, 456, 150, false],
    [455, 474, 118, true],
    [660, 444, 174, true],
    [892, 464, 126, false],
    [1066, 428, 224, true],
  ];
  for (const [fx, fy, fw, hasCottage] of farPeaks) {
    // Terraced stepped cliff silhouette
    ctx.fillStyle = '#141e3b';
    ctx.fillRect(fx, fy + 24, fw, WATERLINE_Y - (fy + 24));
    ctx.fillRect(fx + 14, fy + 10, fw - 28, 18);
    ctx.fillRect(fx + 28, fy - 4, fw - 56, 16);
    ctx.fillRect(fx + 44, fy - 16, Math.max(24, fw - 88), 14);
    ctx.fillRect(fx + 56, fy - 24, Math.max(14, fw - 116), 10);
    // Moonlight ridge rim highlights
    ctx.fillStyle = '#25365e';
    ctx.fillRect(fx + 56, fy - 24, Math.max(14, fw - 116), 3);
    ctx.fillRect(fx + 28, fy - 4, 18, 3);
    ctx.fillRect(fx + fw - 46, fy + 10, 16, 3);
    // Tiny warm-lit distant harbor cottage silhouette
    if (hasCottage) {
      const cx = Math.round(fx + fw * 0.52);
      const cy = fy - 14;
      ctx.fillStyle = '#0d1428';
      ctx.fillRect(cx - 10, cy - 10, 20, 12);
      ctx.fillRect(cx - 12, cy - 14, 24, 4);
      ctx.fillRect(cx - 6, cy - 18, 12, 4);
      // Warm nostalgic glowing cottage windows
      ctx.fillStyle = '#ffd15c';
      ctx.fillRect(cx - 6, cy - 6, 4, 4);
      ctx.fillRect(cx + 2, cy - 6, 4, 4);
    }
  }

  // Left rocky headland supporting the stone lighthouse
  ctx.fillStyle = '#1a233d';
  ctx.fillRect(0, 420, 210, 140);
  ctx.fillRect(0, 392, 158, 28);
  ctx.fillStyle = '#2b395c';
  ctx.fillRect(0, 392, 158, 8);
  ctx.fillRect(158, 420, 52, 8);
  // Stone brickwork highlights on crag
  ctx.fillStyle = '#3b4861';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(14 + i * 28, 410 + (i % 2) * 18, 16, 6);
  }

  // Handcrafted Stone Lighthouse sprite perched on the headland
  const lhX = 58;
  const lhY = 264;
  ctx.drawImage(atlas.lighthouse, lhX, lhY);
  // Pulsing warm lantern core halo
  const pulse = 0.72 + Math.sin(stepTime * 5) * 0.22;
  ctx.fillStyle = `rgba(255, 209, 92, ${(0.24 * pulse).toFixed(3)})`;
  ctx.fillRect(lhX + 12, lhY + 18, 48, 30);

  // Pixel coastal pines flanking the lighthouse
  const drawPine = (px: number, py: number, h: number): void => {
    ctx.fillStyle = '#0d1528';
    ctx.fillRect(px - 3, py, 6, 14);
    ctx.fillStyle = '#183345';
    for (let row = 0; row < h; row++) {
      const rw = 6 + row * 6;
      ctx.fillRect(px - Math.floor(rw / 2), py - (h - row) * 7, rw, 7);
    }
    ctx.fillStyle = '#275266';
    ctx.fillRect(px - 4, py - h * 7, 8, 6);
  };
  drawPine(32, 394, 5);
  drawPine(156, 418, 4);
  drawPine(184, 424, 3);

  // Live animated Harbor Wind-Pennant Mast on the pier edge
  const mastX = 248;
  const mastTopY = 398;
  const mastBotY = PIER_Y + 6;
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(mastX - 4, mastTopY - 2, 10, mastBotY - mastTopY + 4);
  ctx.fillStyle = '#7c4a2d';
  ctx.fillRect(mastX - 2, mastTopY, 6, mastBotY - mastTopY);
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(mastX - 4, mastTopY - 6, 10, 6);

  // Pennant flag strips bending & waving in real wind direction
  const windNorm = clamp(world.wind.current / 180, -1, 1);
  const dir = windNorm >= 0 ? 1 : -1;
  const strength = Math.max(0.22, Math.abs(windNorm));
  const isTelegraphing = world.wind.telegraphSec > 0;
  const flashOn = isTelegraphing && Math.floor(stepTime * 10) % 2 === 0;
  const segCount = 6;
  for (let s = 0; s < segCount; s++) {
    const sx = mastX + dir * (4 + s * (4 + strength * 5));
    const waveY = Math.round(Math.sin(stepTime * (8 + strength * 8) - s * 0.9) * (2 + strength * 3));
    const droop = Math.round((1 - strength) * s * 2.2);
    const sy = mastTopY + 4 + droop + waveY;
    const sh = Math.max(4, 14 - s * 2);
    ctx.fillStyle = '#0b0e1c';
    ctx.fillRect(Math.round(sx) - 1, sy - 1, 9, sh + 2);
    ctx.fillStyle = flashOn ? '#ffd15c' : s % 2 === 0 ? '#e63956' : '#f4e4c1';
    ctx.fillRect(Math.round(sx), sy, 7, sh);
  }

  stage.recordCraftedDraw(10, true);
}

/** Layer 3: Animated 12fps torchlit ocean waves, stone-and-timber pier bastion, and pier brazier. */
export function drawOceanAndPierLayer(
  ctx: CanvasRenderingContext2D,
  stage: StageCanvas2D,
  world: DriftingWorld,
  atlas: SpriteAtlas,
  stepTime: number,
): void {
  stage.markLayer();

  // Deep ocean base gradient bands (4 stepped 8-bit tiers)
  const seaBands: readonly [number, number, string, string][] = [
    [WATERLINE_Y - 12, 34, '#11264a', '#234a7c'],
    [WATERLINE_Y + 22, 42, '#0e2040', '#1d3e6b'],
    [WATERLINE_Y + 64, 52, '#0a1833', '#163158'],
    [WATERLINE_Y + 116, WORLD_H - (WATERLINE_Y + 116), '#071126', '#102546'],
  ];

  const waveTick = Math.floor(stepTime * 12);
  for (let b = 0; b < seaBands.length; b++) {
    const [by, bh, fill, crest] = seaBands[b]!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, by, WORLD_W, bh);

    // Animated stepped pixel wave crests moving with wind
    const speed = (b + 1) * 4;
    const shift = Math.floor((waveTick * speed + world.wind.current * stepTime * 0.08) % 96);
    ctx.fillStyle = crest;
    for (let x = -96; x < WORLD_W + 96; x += 48) {
      const wx = Math.round(x + shift);
      const wy = by + ((Math.abs(x) + b * 17) % 10);
      ctx.fillRect(wx, wy, 26, 4);
      ctx.fillRect(wx + 6, wy - 3, 12, 3);
    }
  }

  // Warm amber moonlight & lighthouse shimmer reflections on the cove water
  const shimmerX = 1046;
  for (let row = 0; row < 10; row++) {
    const ry = WATERLINE_Y + 4 + row * 15;
    const sway = Math.round(Math.sin(waveTick * 0.45 + row * 1.3) * 10);
    const rw = Math.max(18, 66 - row * 4);
    ctx.fillStyle = row % 2 === 0 ? 'rgba(255, 209, 92, 0.24)' : 'rgba(244, 228, 193, 0.16)';
    ctx.fillRect(shimmerX - Math.floor(rw / 2) + sway, ry, rw, 4);
  }
  // Brazier fire reflection near the pier
  for (let row = 0; row < 6; row++) {
    const ry = WATERLINE_Y + 12 + row * 18;
    const sway = Math.round(Math.cos(waveTick * 0.6 + row) * 6);
    ctx.fillStyle = 'rgba(255, 122, 41, 0.22)';
    ctx.fillRect(236 + sway, ry, 42 - row * 4, 4);
  }

  // Stone-and-timber Pier Bastion on the left (x: 0..268, y: PIER_Y..WORLD_H)
  // Support pilings plunging into the waves
  const pilings = [28, 96, 164, 232];
  for (const px of pilings) {
    ctx.fillStyle = '#0b0e1c';
    ctx.fillRect(px - 2, PIER_Y + 16, 28, WORLD_H - PIER_Y);
    ctx.fillStyle = '#382218';
    ctx.fillRect(px, PIER_Y + 18, 24, WORLD_H - PIER_Y);
    ctx.fillStyle = '#5c3824';
    ctx.fillRect(px + 3, PIER_Y + 18, 8, WORLD_H - PIER_Y);
    // Water foam collar around piling base
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(px - 6, WATERLINE_Y + 4, 36, 4);
  }

  // Cobblestone pier foundation wall
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(0, PIER_Y + 14, 266, 52);
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(0, PIER_Y + 18, 262, 44);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      const bx = col * 34 + (row % 2) * 14 - 8;
      const by = PIER_Y + 20 + row * 14;
      ctx.fillStyle = (col + row) % 2 === 0 ? '#475569' : '#3b4861';
      ctx.fillRect(Math.max(0, bx), by, 28, 10);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(Math.max(0, bx), by, 28, 2);
    }
  }

  // Heavy oak pier top decking planks
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(0, PIER_Y - 2, 272, 22);
  ctx.fillStyle = '#7c4a2d';
  ctx.fillRect(0, PIER_Y, 268, 16);
  ctx.fillStyle = '#b37547';
  ctx.fillRect(0, PIER_Y, 268, 5);
  for (let x = 22; x < 264; x += 30) {
    ctx.fillStyle = '#4a2b1c';
    ctx.fillRect(x, PIER_Y, 3, 16);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x + 6, PIER_Y + 6, 3, 3);
  }

  // Pier Torch Brazier casting warm torchlit colosseum pool across the archer!
  const brazierX = 204;
  const brazierY = PIER_Y - 54;
  const bFrame = Math.floor(stepTime * 10) % 3;
  const glowR = 96 + (bFrame === 1 ? 8 : 0);
  const glow = ctx.createRadialGradient(brazierX + 21, brazierY + 12, 8, brazierX + 21, brazierY + 12, glowR);
  glow.addColorStop(0, 'rgba(255, 168, 54, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 106, 38, 0.12)');
  glow.addColorStop(1, 'rgba(255, 106, 38, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(brazierX + 21 - glowR, brazierY + 12 - glowR, glowR * 2, glowR * 2);

  // Brazier contact shadow on pier deck
  ctx.fillStyle = 'rgba(11, 14, 28, 0.52)';
  ctx.fillRect(brazierX + 2, PIER_Y - 2, 38, 6);
  ctx.drawImage(atlas.brazier[bFrame]!, brazierX, brazierY);

  // Subtle range distance markers on distant horizon buoys (300m / 600m / 900m)
  ctx.fillStyle = 'rgba(244, 228, 193, 0.18)';
  for (const mx of [480, 760, 1040]) {
    ctx.fillRect(mx, WATERLINE_Y - 4, 3, 10);
  }

  stage.recordCraftedDraw(14, true);
}
