import type { Stage2D, Texture2DHandle } from '@engine/2d';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_RADIUS,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';
import type { BastionWorld } from '../sim/types.ts';

const MONOLITHS: readonly { x: number; y: number; w: number; h: number; glow: number }[] = [
  { x: 78, y: 150, w: 38, h: 96, glow: 0x38bdf8 },
  { x: 74, y: 320, w: 42, h: 122, glow: 0x818cf8 },
  { x: 80, y: 490, w: 36, h: 90, glow: 0x38bdf8 },
  { x: 882, y: 150, w: 38, h: 98, glow: 0xc084fc },
  { x: 886, y: 320, w: 44, h: 124, glow: 0x38bdf8 },
  { x: 880, y: 490, w: 36, h: 90, glow: 0x818cf8 },
  { x: 280, y: 60, w: 96, h: 30, glow: 0x38bdf8 },
  { x: 680, y: 60, w: 96, h: 30, glow: 0xc084fc },
  { x: 280, y: 580, w: 96, h: 30, glow: 0x818cf8 },
  { x: 680, y: 580, w: 96, h: 30, glow: 0x38bdf8 },
];

const CORNER_PYLONS: readonly [number, number][] = [
  [ARENA_MIN_X + 16, ARENA_MIN_Y + 16],
  [ARENA_MAX_X - 16, ARENA_MIN_Y + 16],
  [ARENA_MIN_X + 16, ARENA_MAX_Y - 16],
  [ARENA_MAX_X - 16, ARENA_MAX_Y - 16],
];

export function drawAbyssLayer(stage: Stage2D, camX: number, camY: number, time: number): void {
  const parX = (camX - ARENA_CX) * 0.24;
  const parY = (camY - ARENA_CY) * 0.24;

  // Deep midnight-indigo abyss void
  stage.drawRect(ARENA_CX + parX * 0.3, ARENA_CY + parY * 0.3, WORLD_W + 320, WORLD_H + 320, 0x040714, {
    mat: 'flat',
  });
  // Distant subterranean energy bands
  for (let i = -3; i <= 3; i += 1) {
    const gy = ARENA_CY + i * 98 + parY * 0.65;
    stage.drawRect(ARENA_CX + parX * 0.5, gy, WORLD_W + 220, 3, 0x16254a, { mat: 'flat', alpha: 0.42 });
  }
  for (let i = -4; i <= 4; i += 1) {
    const gx = ARENA_CX + i * 116 + parX * 0.65;
    stage.drawRect(gx, ARENA_CY + parY * 0.5, 3, WORLD_H + 220, 0x16254a, { mat: 'flat', alpha: 0.36 });
  }

  // Parallax floating obsidian monoliths in outer abyss margins
  for (let i = 0; i < MONOLITHS.length; i += 1) {
    const m = MONOLITHS[i]!;
    const bob = Math.sin(time * 1.4 + i * 1.1) * 4;
    const mx = m.x + parX;
    const my = m.y + parY + bob;
    stage.drawRect(mx + 4, my + 8, m.w + 4, m.h + 4, 0x02040b, { radius: 6, mat: 'shadow', alpha: 0.65 });
    stage.drawRect(mx, my, m.w, m.h, 0x0e1830, { radius: 5, mat: 'lit' });
    stage.drawRect(mx, my, m.w - 10, m.h - 14, 0x18294d, { radius: 3, mat: 'gouache' });
    stage.drawRect(mx, my, Math.min(4, m.w * 0.16), Math.max(4, m.h * 0.55), m.glow, {
      radius: 2,
      mat: 'gloss',
      alpha: 0.55 + Math.sin(time * 2.8 + i) * 0.18,
    });
  }
}

export function drawArenaLayer(stage: Stage2D, floorTex: Texture2DHandle, w: BastionWorld, time: number): void {
  const arenaW = ARENA_MAX_X - ARENA_MIN_X;
  const arenaH = ARENA_MAX_Y - ARENA_MIN_Y;

  // Drop shadow of suspended runestone platform over the abyss
  stage.drawRect(ARENA_CX, ARENA_CY + 14, arenaW + 30, arenaH + 30, 0x000000, {
    radius: 18,
    mat: 'shadow',
    alpha: 0.68,
  });

  // Armored outer bastion ledge
  stage.drawRect(ARENA_CX, ARENA_CY, arenaW + 20, arenaH + 20, 0x16223e, { radius: 14, mat: 'lit' });
  stage.drawRect(ARENA_CX, ARENA_CY, arenaW + 10, arenaH + 10, 0x22365d, { radius: 11, mat: 'gouache' });

  // Baked runestone-slate arena floor (midnight-tinted)
  stage.drawSprite(floorTex, ARENA_CX, ARENA_CY, arenaW, arenaH, {
    u0: 0,
    v0: 0,
    u1: arenaW / 240,
    v1: arenaH / 240,
    tint: 0x3b4d78,
    lit: 0.18,
  });
  // Subtle midnight atmospheric glaze over floor
  stage.drawRect(ARENA_CX, ARENA_CY, arenaW, arenaH, 0x091228, { mat: 'flat', alpha: 0.44 });

  // 3D diagonal rune conduits feeding energy from corners into the Sanctuary Core
  const pulse = 0.62 + Math.sin(time * 3.2) * 0.18;
  for (const [cx, cy] of CORNER_PYLONS) {
    const dx = ARENA_CX - cx;
    const dy = ARENA_CY - cy;
    const len = Math.hypot(dx, dy) - CORE_RADIUS - 26;
    const ang = Math.atan2(dy, dx);
    const midX = cx + Math.cos(ang) * (len * 0.5 + 16);
    const midY = cy + Math.sin(ang) * (len * 0.5 + 16);
    // Recessed channel bevel
    stage.drawRect(midX, midY, len, 13, 0x0a1326, { rotation: ang, radius: 4, mat: 'lit' });
    // Glowing inner conduit rail
    stage.drawRect(midX, midY, len - 8, 4.5, 0x22d3ee, {
      rotation: ang,
      radius: 2,
      mat: 'gloss',
      alpha: pulse * 0.72,
    });
    // Traveling energy node along conduit
    const t = ((time * 0.42) % 1);
    const nx = cx + Math.cos(ang) * (20 + len * t);
    const ny = cy + Math.sin(ang) * (20 + len * t);
    stage.drawCircle(nx, ny, 4.2, 0x67e8f9, { mat: 'gloss', alpha: 0.85 });
  }

  // Concentric Sanctuary Core runestone rings
  stage.drawRing(ARENA_CX, ARENA_CY, CORE_RADIUS + 46, 2.5, 0x1e3a5f, { mat: 'lit', alpha: 0.8 });
  stage.drawRing(ARENA_CX, ARENA_CY, CORE_RADIUS + 30, 3.0, 0x38bdf8, { mat: 'gloss', alpha: 0.45 + pulse * 0.25 });
  stage.drawRing(ARENA_CX, ARENA_CY, CORE_RADIUS + 14, 2.0, 0x818cf8, { mat: 'gloss', alpha: 0.6 });

  // Armored perimeter bastion walls
  const wallT = 12;
  stage.drawRect(ARENA_CX, ARENA_MIN_Y - wallT * 0.5, arenaW + 24, wallT, 0x1e2e4f, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_CX, ARENA_MAX_Y + wallT * 0.5, arenaW + 24, wallT, 0x1e2e4f, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_MIN_X - wallT * 0.5, ARENA_CY, wallT, arenaH + 24, 0x1e2e4f, { radius: 4, mat: 'lit' });
  stage.drawRect(ARENA_MAX_X + wallT * 0.5, ARENA_CY, wallT, arenaH + 24, 0x1e2e4f, { radius: 4, mat: 'lit' });
  // Cyan edge trim lines
  stage.drawRect(ARENA_CX, ARENA_MIN_Y + 1, arenaW - 36, 2, 0x38bdf8, { mat: 'gloss', alpha: 0.48 });
  stage.drawRect(ARENA_CX, ARENA_MAX_Y - 1, arenaW - 36, 2, 0x38bdf8, { mat: 'gloss', alpha: 0.48 });
  stage.drawRect(ARENA_MIN_X + 1, ARENA_CY, 2, arenaH - 36, 0x38bdf8, { mat: 'gloss', alpha: 0.48 });
  stage.drawRect(ARENA_MAX_X - 1, ARENA_CY, 2, arenaH - 36, 0x38bdf8, { mat: 'gloss', alpha: 0.48 });

  // 4 Corner Energy Pylons
  for (let i = 0; i < CORNER_PYLONS.length; i += 1) {
    const [px, py] = CORNER_PYLONS[i]!;
    stage.drawRect(px, py + 4, 30, 30, 0x000000, { radius: 8, mat: 'shadow', alpha: 0.5 });
    stage.drawRect(px, py, 26, 26, 0x1c2b4a, { radius: 6, mat: 'lit' });
    stage.drawRect(px, py, 18, 18, 0x334e7d, { radius: 4, mat: 'gouache' });
    stage.drawCircle(px, py, 6.2, 0x38bdf8, { mat: 'gloss', alpha: 0.85 });
    stage.drawCircle(px, py, 3.0, 0xe0f2fe, { mat: 'gloss' });
  }

  // Active spawn portal anchor glows on floor
  for (const pt of w.portals) {
    const a = Math.min(1, pt.life / 0.5);
    stage.drawRing(pt.x, pt.y, 24, 2.6, 0xc084fc, { mat: 'gloss', alpha: a * 0.7 });
  }
}

export function drawShadowsAndTelegraphsLayer(stage: Stage2D, w: BastionWorld): void {
  // Core shadow
  stage.drawRect(ARENA_CX, ARENA_CY + 22, 68, 26, 0x000000, { radius: 13, mat: 'shadow', alpha: 0.46 });

  // Telegraphed floor warning zones (synced with impact.fracture-countdown)
  for (const h of w.hazards) {
    const prog = Math.min(1, h.elapsed / Math.max(0.01, h.duration));
    const ringCol = h.kind === 'warden-strike' ? 0xc084fc : h.kind === 'sentinel-slam' ? 0xf43f5e : 0xfb923c;
    stage.drawCircle(h.x, h.y, h.radius, ringCol, { mat: 'flat', alpha: 0.1 + prog * 0.14 });
    stage.drawRing(h.x, h.y, h.radius, 2.4, ringCol, { mat: 'gloss', alpha: 0.72 + prog * 0.25 });
    stage.drawRing(h.x, h.y, Math.max(4, h.radius * (1 - prog * 0.92)), 2.0, 0xfef3c7, {
      mat: 'gloss',
      alpha: 0.65,
    });
  }

  // Pickups shadows
  for (const pk of w.pickups) {
    stage.drawRect(pk.x, pk.y + 11, 18, 7, 0x000000, { radius: 3.5, mat: 'shadow', alpha: 0.35 });
  }

  // Enemy contact shadows
  for (const e of w.enemies) {
    stage.drawRect(e.x, e.y + e.radius * 0.82, e.radius * 2.15, e.radius * 0.85, 0x000000, {
      radius: e.radius * 0.42,
      mat: 'shadow',
      alpha: 0.42,
      entityId: e.id,
    });
  }

  // Hero contact shadow
  stage.drawRect(w.px, w.py + 19, 36, 13, 0x000000, {
    radius: 6.5,
    mat: 'shadow',
    alpha: 0.44,
    entityId: 'player',
  });
}

export function drawGalleryBackdropAndPedestals(
  stage: Stage2D,
  floorTex: Texture2DHandle,
  row1Items: readonly { x: number; y: number; label: string; accent: number }[],
  row2Items: readonly { x: number; y: number; label: string; accent: number }[],
): void {
  // Layer 1: Dark obsidian studio backdrop
  stage.markLayer();
  stage.drawRect(320, 180, 680, 400, 0x060b18, { mat: 'flat' });
  stage.drawRect(320, 180, 624, 344, 0x0b1428, { radius: 12, mat: 'lit' });

  // Layer 2: Subtle runestone studio floor texture & horizontal plinth accent strips
  stage.markLayer();
  stage.drawSprite(floorTex, 320, 180, 616, 336, {
    u0: 0,
    v0: 0,
    u1: 2.6,
    v1: 1.4,
    tint: 0x334770,
    lit: 0.14,
  });
  stage.drawRect(320, 180, 616, 336, 0x070e1f, { mat: 'flat', alpha: 0.58 });

  // Studio header bar
  stage.drawRect(320, 22, 592, 24, 0x0f1c36, { radius: 6, mat: 'lit' });
  stage.drawRect(320, 34, 588, 2, 0x38bdf8, { mat: 'gloss', alpha: 0.65 });
  stage.text.drawWorldText(320, 22, 'AETHER BASTION  —  ACTORS & OPENVFX STUDIO GALLERY', {
    size: 13,
    weight: 800,
    color: '#e0f2fe',
    outlineColor: 'rgba(4, 8, 20, 0.95)',
    outlineWidth: 3,
  });

  // Row divider
  stage.drawRect(320, 184, 584, 1.5, 0x1e3a5f, { mat: 'flat', alpha: 0.75 });

  // Row 1 Pedestals (Actors & Pickups — horizontal plinth strips cleanly below actors)
  for (const item of row1Items) {
    stage.drawRect(item.x, item.y + 32, 68, 9, 0x02050d, { radius: 4.5, mat: 'shadow', alpha: 0.55 });
    stage.drawRect(item.x, item.y + 29, 64, 7, 0x162442, { radius: 3.5, mat: 'lit' });
    stage.drawRect(item.x, item.y + 26, 56, 2.6, item.accent, { radius: 1.3, mat: 'gloss', alpha: 0.9 });
    stage.text.drawWorldText(item.x, item.y + 46, item.label, {
      size: 11,
      weight: 800,
      color: '#e2e8f0',
      outlineColor: 'rgba(4, 8, 20, 0.95)',
      outlineWidth: 3,
    });
  }

  // Row 2 Pedestals (OpenVFX Showcase)
  for (const item of row2Items) {
    stage.drawRect(item.x, item.y + 38, 62, 8, 0x02050d, { radius: 4, mat: 'shadow', alpha: 0.55 });
    stage.drawRect(item.x, item.y + 35, 58, 6, 0x162442, { radius: 3, mat: 'lit' });
    stage.drawRect(item.x, item.y + 32, 50, 2.4, item.accent, { radius: 1.2, mat: 'gloss', alpha: 0.9 });
    stage.text.drawWorldText(item.x, item.y + 52, item.label, {
      size: 10.5,
      weight: 800,
      color: '#cbd5e1',
      outlineColor: 'rgba(4, 8, 20, 0.95)',
      outlineWidth: 3,
    });
  }
}
