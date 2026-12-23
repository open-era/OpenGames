import type { Palette2D, Stage2D, Texture2DHandle } from '@engine/2d';
import {
  ARENA_MARGIN,
  CORE_X,
  CORE_Y,
  WORLD_H,
  WORLD_W,
  type BastionWorld,
} from '../sim/types.ts';

interface MonolithSpec {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly hue: number;
}

const PARALLAX_MONOLITHS: readonly MonolithSpec[] = [
  { x: 110, y: 120, w: 72, h: 190, hue: 0x0f1d3a },
  { x: 310, y: 80, w: 54, h: 160, hue: 0x132245 },
  { x: 540, y: 105, w: 86, h: 210, hue: 0x0d1a34 },
  { x: 770, y: 90, w: 62, h: 175, hue: 0x14244a },
  { x: 960, y: 130, w: 76, h: 195, hue: 0x0f1c38 },
  { x: 160, y: 540, w: 80, h: 170, hue: 0x112040 },
  { x: 460, y: 560, w: 92, h: 185, hue: 0x0d1933 },
  { x: 840, y: 545, w: 78, h: 175, hue: 0x132245 },
];

/**
 * Layer 1: Atmospheric deep cyber-arcane vista + parallax monolith spires & conduit beams.
 */
export function drawParallaxVista(
  stage: Stage2D,
  camX: number,
  camY: number,
  time: number,
  pal: Palette2D,
): void {
  const parX = (camX - WORLD_W * 0.5) * 0.24;
  const parY = (camY - WORLD_H * 0.5) * 0.24;

  // Deep atmospheric nebula backdrop wash
  stage.drawRect(WORLD_W * 0.5 + parX * 0.5, WORLD_H * 0.5 + parY * 0.5, WORLD_W + 460, WORLD_H + 460, 0x060b18, {
    mat: 'flat',
    alpha: 0.72,
  });

  // Distant floating arcane monolith silhouettes with glowing rune strips
  for (let i = 0; i < PARALLAX_MONOLITHS.length; i += 1) {
    const m = PARALLAX_MONOLITHS[i];
    if (!m) continue;
    const mx = m.x + parX;
    const my = m.y + parY + Math.sin(time * 0.7 + i) * 3;
    stage.drawRect(mx, my, m.w, m.h, m.hue, { radius: 8, mat: 'lit', alpha: 0.55 });
    stage.drawRect(mx, my, 4, m.h * 0.72, i % 2 === 0 ? pal.accent : 0x7c3aed, {
      radius: 2,
      mat: 'emissive',
      glow: 0.28,
      alpha: 0.32,
    });
  }

  // Soft distant energy horizon lines
  stage.drawBeam(-120 + parX, CORE_Y + parY, WORLD_W + 120 + parX, CORE_Y + parY, 2.2, 0x1d4ed8, {
    mat: 'emissive',
    glow: 0.18,
    alpha: 0.22,
  });
  stage.drawBeam(CORE_X + parX, -120 + parY, CORE_X + parX, WORLD_H + 120 + parY, 2.2, 0x1d4ed8, {
    mat: 'emissive',
    glow: 0.18,
    alpha: 0.22,
  });
}

/**
 * Layer 2: Textured runestone-slate arena floor, arcane sanctuary rune inlays, and armored bastion perimeter.
 */
export function drawArenaFloorAndWalls(
  stage: Stage2D,
  slateTex: Texture2DHandle,
  w: BastionWorld,
  time: number,
  pal: Palette2D,
): void {
  // Baked seamless runestone-slate floor texture (deep twilight obsidian-slate tint so neon VFX pop!)
  stage.drawSprite(slateTex, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 40, WORLD_H + 40, {
    u0: 0,
    v0: 0,
    u1: (WORLD_W + 40) / 220,
    v1: (WORLD_H + 40) / 220,
    lit: 0.06,
    tint: 0x56688c,
  });

  if (w.galleryFocus !== null) return;

  // Subtle recessed arcane conduit channels radiating from Sanctuary Core to bastion corners
  const pulse = 0.16 + Math.sin(time * 2.4) * 0.05;
  const corners: readonly [number, number][] = [
    [ARENA_MARGIN + 22, ARENA_MARGIN + 22],
    [WORLD_W - ARENA_MARGIN - 22, ARENA_MARGIN + 22],
    [ARENA_MARGIN + 22, WORLD_H - ARENA_MARGIN - 22],
    [WORLD_W - ARENA_MARGIN - 22, WORLD_H - ARENA_MARGIN - 22],
  ];
  for (const [cx, cy] of corners) {
    stage.drawBeam(CORE_X, CORE_Y, cx, cy, 3.2, 0x0ea5e9, {
      mat: 'emissive',
      glow: 0.16,
      alpha: pulse * 0.65,
    });
    stage.drawBeam(CORE_X, CORE_Y, cx, cy, 1.1, 0x38bdf8, {
      mat: 'emissive',
      glow: 0.25,
      alpha: pulse,
    });
  }

  // Concentric carved sanctuary rune circles in the center of the arena
  const coreHealthy = w.core.hp / Math.max(1, w.core.maxHp);
  const runeCol = coreHealthy < 0.35 ? 0xf43f5e : pal.player;
  stage.drawRing(CORE_X, CORE_Y, 168, 2.5, runeCol, { mat: 'emissive', glow: 0.25, alpha: 0.26 });
  stage.drawRing(CORE_X, CORE_Y, 114, 3.2, 0x6366f1, { mat: 'lit', alpha: 0.45 });
  stage.drawRing(CORE_X, CORE_Y, 76, 2.2, runeCol, { mat: 'emissive', glow: 0.32, alpha: 0.36 });

  // 8 octagonal floor sigil nodes around the sanctuary ring
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + time * 0.08;
    const rx = CORE_X + Math.cos(a) * 114;
    const ry = CORE_Y + Math.sin(a) * 114;
    stage.drawPoly(rx, ry, 7.5, 4, a + Math.PI * 0.25, 0x1e293b, { mat: 'gouache' });
    stage.drawCircle(rx, ry, 2.6, runeCol, { mat: 'emissive', glow: 0.4, alpha: 0.72 });
  }

  // Beveled armored bastion perimeter walls
  const wallT = ARENA_MARGIN;
  stage.drawRect(WORLD_W * 0.5, wallT * 0.5, WORLD_W, wallT, 0x111a2e, { mat: 'gouache' });
  stage.drawRect(WORLD_W * 0.5, WORLD_H - wallT * 0.5, WORLD_W, wallT, 0x111a2e, { mat: 'gouache' });
  stage.drawRect(wallT * 0.5, WORLD_H * 0.5, wallT, WORLD_H, 0x111a2e, { mat: 'gouache' });
  stage.drawRect(WORLD_W - wallT * 0.5, WORLD_H * 0.5, wallT, WORLD_H, 0x111a2e, { mat: 'gouache' });

  // Inner luminous energy trim strips along the bastion border
  stage.drawBeam(wallT, wallT, WORLD_W - wallT, wallT, 2.6, pal.accent, { mat: 'emissive', glow: 0.35, alpha: 0.65 });
  stage.drawBeam(wallT, WORLD_H - wallT, WORLD_W - wallT, WORLD_H - wallT, 2.6, pal.accent, {
    mat: 'emissive',
    glow: 0.35,
    alpha: 0.65,
  });
  stage.drawBeam(wallT, wallT, wallT, WORLD_H - wallT, 2.6, pal.accent, { mat: 'emissive', glow: 0.35, alpha: 0.65 });
  stage.drawBeam(WORLD_W - wallT, wallT, WORLD_W - wallT, WORLD_H - wallT, 2.6, pal.accent, {
    mat: 'emissive',
    glow: 0.35,
    alpha: 0.65,
  });

  // 4 sculpted corner Bastion Aether Pylons
  for (const [cx, cy] of corners) {
    stage.drawPoly(cx, cy, 22, 8, Math.PI * 0.125, 0x1e293b, { mat: 'gouache' });
    stage.drawPoly(cx, cy, 14, 6, time * 0.4, 0x334155, { mat: 'lit' });
    stage.drawCircle(cx, cy, 6.2, pal.player, { mat: 'gloss' });
    stage.drawCircle(cx, cy, 3.0, 0xe0f2fe, { mat: 'emissive', glow: 0.65 });
  }
}

export function drawStudioPedestal(
  stage: Stage2D,
  x: number,
  y: number,
  label: string,
  accentHex: number,
  width = 80,
): void {
  stage.drawRect(x, y + 34, width + 10, 20, 0x000000, { radius: 10, mat: 'shadow', alpha: 0.48 });
  stage.drawRect(x, y + 30, width, 16, 0x111a2e, { radius: 8, mat: 'gouache' });
  stage.drawRect(x, y + 27, width - 10, 10, 0x1e2e4d, { radius: 5, mat: 'lit' });
  stage.drawRect(x, y + 30, width - 16, 3.2, accentHex, {
    radius: 1.6,
    mat: 'emissive',
    glow: 0.5,
    alpha: 0.9,
  });
  stage.text.drawWorldText(x, y + 53, label, {
    size: 12,
    weight: 800,
    color: '#e2e8f0',
    outlineColor: 'rgba(4, 8, 18, 0.96)',
    outlineWidth: 3.6,
  });
}
