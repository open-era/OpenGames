import type { Stage2D, Texture2DHandle } from '@engine/2d';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_X,
  CORE_Y,
  SPAWN_GATES,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';

export interface TerrainAssets {
  floorTex: Texture2DHandle;
}

export function createTerrainAssets(stage: Stage2D): TerrainAssets {
  const floorTex = stage.bakeTerrain('runestone-slate', 512, 512, 42);
  return { floorTex };
}

interface MonolithDef {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly accent: number;
}

const MONOLITHS: readonly MonolithDef[] = [
  { x: 58, y: 145, w: 54, h: 122, accent: 0x0ea5e9 },
  { x: 76, y: 365, w: 46, h: 148, accent: 0x6366f1 },
  { x: 64, y: 558, w: 58, h: 96, accent: 0x06b6d4 },
  { x: 902, y: 148, w: 54, h: 126, accent: 0x0ea5e9 },
  { x: 886, y: 372, w: 48, h: 144, accent: 0x818cf8 },
  { x: 896, y: 560, w: 56, h: 94, accent: 0x22d3ee },
  { x: 292, y: 44, w: 96, h: 48, accent: 0x38bdf8 },
  { x: 668, y: 44, w: 96, h: 48, accent: 0x38bdf8 },
  { x: 292, y: 596, w: 92, h: 48, accent: 0x6366f1 },
  { x: 668, y: 596, w: 92, h: 48, accent: 0x6366f1 },
];

const CORNER_PYLONS: readonly { x: number; y: number }[] = [
  { x: ARENA_MIN_X + 18, y: ARENA_MIN_Y + 18 },
  { x: ARENA_MAX_X - 18, y: ARENA_MIN_Y + 18 },
  { x: ARENA_MIN_X + 18, y: ARENA_MAX_Y - 18 },
  { x: ARENA_MAX_X - 18, y: ARENA_MAX_Y - 18 },
];

export function drawArenaEnvironment(
  stage: Stage2D,
  assets: TerrainAssets,
  time: number,
  camX: number,
  camY: number,
): void {
  const deckW = ARENA_MAX_X - ARENA_MIN_X;
  const deckH = ARENA_MAX_Y - ARENA_MIN_Y;
  const deckCx = (ARENA_MIN_X + ARENA_MAX_X) * 0.5;
  const deckCy = (ARENA_MIN_Y + ARENA_MAX_Y) * 0.5;

  // === LAYER 1: Recessed Midnight Abyss & Parallax Obsidian Monoliths ===
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 240, WORLD_H + 200, 0x040712, {
    mat: 'flat',
  });

  // Subtle deep abyssal rift glow lines
  const parX = (camX - CORE_X) * -0.18;
  const parY = (camY - CORE_Y) * -0.18;
  stage.drawRect(110 + parX, 320 + parY, 4, 560, 0x0c4a6e, { alpha: 0.35, glow: 0.4 });
  stage.drawRect(850 + parX, 320 + parY, 4, 560, 0x0c4a6e, { alpha: 0.35, glow: 0.4 });
  stage.drawRect(480 + parX, 62 + parY, 720, 3, 0x1e1b4b, { alpha: 0.5 });
  stage.drawRect(480 + parX, 582 + parY, 720, 3, 0x1e1b4b, { alpha: 0.5 });

  for (let i = 0; i < MONOLITHS.length; i++) {
    const m = MONOLITHS[i]!;
    const mx = m.x + parX;
    const my = m.y + parY;
    const pulse = 0.45 + 0.35 * Math.sin(time * 1.9 + i * 1.1);
    // Drop shadow & obsidian body
    stage.drawRect(mx + 4, my + 8, m.w + 4, m.h + 4, 0x02040a, { radius: 6, mat: 'shadow', alpha: 0.7 });
    stage.drawRect(mx, my, m.w, m.h, 0x0b1024, { radius: 6, mat: 'lit' });
    stage.drawRect(mx, my - 3, m.w - 10, m.h - 14, 0x131c38, { radius: 4, mat: 'gouache' });
    // Vertical glowing rune vein
    stage.drawRect(mx, my, 4, m.h * 0.62, m.accent, { radius: 2, alpha: pulse, glow: 0.75 });
    stage.drawRect(mx, my - m.h * 0.24, m.w * 0.45, 3, m.accent, { alpha: pulse * 0.8, glow: 0.6 });
  }

  // === LAYER 2: Elevated Bastion Drop-Wall & Substructure Buttresses ===
  stage.markLayer();
  // Deep shadow under floating citadel deck
  stage.drawRect(deckCx + 4, deckCy + 24, deckW + 46, deckH + 44, 0x010308, {
    radius: 18,
    mat: 'shadow',
    alpha: 0.85,
  });
  // Recessed stone drop-wall (3D elevation thickness)
  stage.drawRect(deckCx, deckCy + 14, deckW + 26, deckH + 28, 0x0e152b, {
    radius: 14,
    mat: 'lit',
  });
  // Glowing underside conduit strips
  stage.drawRect(deckCx, ARENA_MAX_Y + 18, deckW - 40, 4, 0x0284c7, { alpha: 0.65, glow: 0.6 });
  stage.drawRect(deckCx, ARENA_MIN_Y - 8, deckW - 60, 3, 0x1e3a8a, { alpha: 0.55 });
  // Outer beveled parapet frame
  stage.drawRect(deckCx, deckCy, deckW + 18, deckH + 18, 0x1e2948, {
    radius: 12,
    mat: 'lit',
  });

  // === LAYER 3: Runestone-Slate Deck, 3D Rune Conduits & Corner Pylons ===
  stage.markLayer();
  // Seamless midnight-tinted procedural runestone-slate deck (single stretch = zero center seam)
  stage.drawSprite(assets.floorTex, deckCx, deckCy, deckW, deckH, {
    tint: 0x455785,
    alpha: 0.96,
    lit: 1,
  });

  // Inner midnight atmospheric glaze for high figure-ground contrast
  stage.drawRect(deckCx, deckCy, deckW - 6, deckH - 6, 0x0a1228, {
    radius: 8,
    alpha: 0.34,
    mat: 'flat',
  });

  // Crisp inner deck trim & tactical sector lines
  stage.drawRect(deckCx, ARENA_MIN_Y + 2, deckW - 14, 3, 0x38bdf8, { alpha: 0.42, glow: 0.5 });
  stage.drawRect(deckCx, ARENA_MAX_Y - 2, deckW - 14, 3, 0x38bdf8, { alpha: 0.42, glow: 0.5 });
  stage.drawRect(ARENA_MIN_X + 2, deckCy, 3, deckH - 14, 0x38bdf8, { alpha: 0.42, glow: 0.5 });
  stage.drawRect(ARENA_MAX_X - 2, deckCy, 3, deckH - 14, 0x38bdf8, { alpha: 0.42, glow: 0.5 });

  // 4 Diagonal 3D Rune Conduits connecting corner pylons to Sanctuary Core dais
  for (let i = 0; i < CORNER_PYLONS.length; i++) {
    const py = CORNER_PYLONS[i]!;
    const dx = CORE_X - py.x;
    const dy = CORE_Y - py.y;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const mx = (py.x + CORE_X) * 0.5;
    const my = (py.y + CORE_Y) * 0.5;

    // Recessed stone channel trench
    stage.drawRect(mx, my, len - 36, 13, 0x0b1329, { rotation: angle, mat: 'lit', alpha: 0.85 });
    // Glowing cyan arcane conduit vein
    stage.drawRect(mx, my, len - 42, 4, 0x0ea5e9, { rotation: angle, alpha: 0.55, glow: 0.6 });
    // Travelling energy pulse bead along each conduit
    const t = (time * 0.42 + i * 0.25) % 1;
    const bx = py.x + dx * (0.12 + t * 0.72);
    const by = py.y + dy * (0.12 + t * 0.72);
    stage.drawCircle(bx, by, 4.5, 0x67e8f9, { alpha: 0.85, glow: 0.9 });
  }

  // Central Sanctuary Core octagonal runestone dais
  stage.drawCircle(CORE_X, CORE_Y, 84, 0x0f1a36, { mat: 'lit', alpha: 0.88 });
  stage.drawRing(CORE_X, CORE_Y, 84, 4, 0x38bdf8, { alpha: 0.45, glow: 0.5 });
  stage.drawRing(CORE_X, CORE_Y, 56, 3, 0x0ea5e9, { alpha: 0.5, glow: 0.5 });

  // Spawn gate inlaid rune pads
  for (let i = 0; i < SPAWN_GATES.length; i++) {
    const g = SPAWN_GATES[i]!;
    const pulse = 0.28 + 0.16 * Math.sin(time * 2.4 + i);
    stage.drawCircle(g.x, g.y, 24, 0x161230, { mat: 'lit', alpha: 0.7 });
    stage.drawRing(g.x, g.y, 22, 2.5, 0xa855f7, { alpha: pulse, glow: 0.5 });
  }

  // Corner energy pylons (beveled pedestals with glowing crystal tips)
  for (let i = 0; i < CORNER_PYLONS.length; i++) {
    const p = CORNER_PYLONS[i]!;
    const glowPulse = 0.65 + 0.3 * Math.sin(time * 3 + i * 1.4);
    stage.drawRect(p.x + 2, p.y + 4, 30, 30, 0x03060f, { radius: 6, mat: 'shadow', alpha: 0.65 });
    stage.drawRect(p.x, p.y, 28, 28, 0x1e2b4d, { radius: 6, mat: 'lit' });
    stage.drawRect(p.x, p.y, 18, 18, 0x334873, { radius: 4, mat: 'gouache' });
    stage.drawCircle(p.x, p.y, 6.5, 0x22d3ee, { mat: 'gloss', alpha: glowPulse, glow: 0.95 });
  }
}

export function drawGalleryBackdrop(stage: Stage2D, assets: TerrainAssets, time: number): void {
  // Layer 1: Studio midnight backdrop
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 160, WORLD_H + 140, 0x060a18, {
    mat: 'flat',
  });

  // Layer 2: Subtle runestone studio floor texture
  stage.markLayer();
  stage.drawSprite(assets.floorTex, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 40, WORLD_H + 20, {
    tint: 0x253254,
    alpha: 0.38,
    lit: 1,
  });

  // Layer 3: Section divider rails & studio framing
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, 118, 860, 2, 0x38bdf8, { alpha: 0.35, glow: 0.4 });
  stage.drawRect(WORLD_W * 0.5, 326, 860, 2, 0x818cf8, { alpha: 0.35, glow: 0.4 });

  // Subtle ambient corner accents
  const p = 0.4 + 0.2 * Math.sin(time * 2);
  stage.drawRect(44, 320, 4, 440, 0x0ea5e9, { alpha: p, glow: 0.5 });
  stage.drawRect(916, 320, 4, 440, 0x0ea5e9, { alpha: p, glow: 0.5 });
}
