import { lerpColorHex, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { CORE_POS, DECK, PYLON_POSITIONS, WORLD_H, WORLD_W } from '../content/catalog.ts';

export interface TerrainAssets {
  readonly slateTex: Texture2DHandle;
}

export function createTerrainAssets(stage: Stage2D): TerrainAssets {
  return {
    slateTex: stage.bakeTerrain('runestone-slate', 512, 512, 42),
  };
}

interface MonolithDef {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly depth: number;
  readonly runeHex: number;
}

const ABYSS_MONOLITHS: readonly MonolithDef[] = [
  { x: 56, y: 122, w: 46, h: 128, depth: 0.22, runeHex: 0x00e5ff },
  { x: 88, y: 318, w: 38, h: 112, depth: 0.16, runeHex: 0x38bdf8 },
  { x: 64, y: 506, w: 50, h: 132, depth: 0.24, runeHex: 0xa855f7 },
  { x: 904, y: 134, w: 48, h: 130, depth: 0.23, runeHex: 0x00e5ff },
  { x: 874, y: 326, w: 38, h: 114, depth: 0.17, runeHex: 0x38bdf8 },
  { x: 902, y: 512, w: 48, h: 128, depth: 0.25, runeHex: 0xa855f7 },
  { x: 268, y: 50, w: 58, h: 62, depth: 0.14, runeHex: 0x22d3ee },
  { x: 694, y: 52, w: 56, h: 64, depth: 0.15, runeHex: 0x22d3ee },
  { x: 252, y: 588, w: 62, h: 64, depth: 0.18, runeHex: 0x818cf8 },
  { x: 708, y: 586, w: 60, h: 66, depth: 0.19, runeHex: 0x818cf8 },
];

export function drawAbyssLayer(stage: Stage2D, camX: number, camY: number, time: number): void {
  stage.markLayer();

  // Deep midnight obsidian chasm backdrop
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 460, WORLD_H + 360, 0x040711, { mat: 'flat' });
  stage.drawCircle(CORE_POS.x, CORE_POS.y, 440, 0x091329, { mat: 'flat', alpha: 0.72 });
  stage.drawCircle(CORE_POS.x, CORE_POS.y, 290, 0x0d2140, { mat: 'flat', alpha: 0.42 });

  // Distant drifting arcane starfield & chasm energy currents
  for (let i = 0; i < 34; i++) {
    const sx = ((i * 173 + 61) % 1080) - 60;
    const sy = ((i * 97 + 43) % 740) - 50;
    const px = sx - (camX - WORLD_W * 0.5) * 0.08;
    const py = sy - (camY - WORLD_H * 0.5) * 0.08;
    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 2.1 + i * 1.7));
    const color = i % 3 === 0 ? 0x38bdf8 : i % 3 === 1 ? 0x818cf8 : 0x67e8f9;
    stage.drawCircle(px, py, i % 5 === 0 ? 2.4 : 1.5, color, { mat: 'flat', alpha: twinkle });
  }

  // Layer-1 Parallax Floating Obsidian Monoliths with vertical rune slits
  const offX = camX - WORLD_W * 0.5;
  const offY = camY - WORLD_H * 0.5;
  for (let i = 0; i < ABYSS_MONOLITHS.length; i++) {
    const m = ABYSS_MONOLITHS[i]!;
    const bob = Math.sin(time * 1.15 + i * 0.9) * 4.5;
    const mx = m.x - offX * m.depth;
    const my = m.y - offY * m.depth + bob;
    const pulse = 0.55 + 0.45 * Math.sin(time * 2.2 + i * 1.3);

    // Subtle abyssal halo behind monolith
    stage.drawRect(mx, my, m.w + 16, m.h + 16, m.runeHex, { mat: 'flat', alpha: 0.06 * pulse });
    // Obsidian stone body & beveled crown
    stage.drawRect(mx, my, m.w, m.h, 0x0d1526, { mat: 'lit' });
    stage.drawRect(mx, my - m.h * 0.42, m.w - 6, 12, 0x1a2742, { mat: 'gouache' });
    stage.drawRect(mx - m.w * 0.36, my, 4, m.h - 16, 0x162238, { mat: 'flat' });
    // Glowing vertical rune fissure
    stage.drawRect(mx, my + 2, 4, m.h * 0.58, m.runeHex, { mat: 'flat', alpha: 0.48 + 0.35 * pulse, glow: 0.6 });
    stage.drawRect(mx, my - m.h * 0.14, 14, 3, m.runeHex, { mat: 'flat', alpha: 0.55 * pulse });
    stage.drawRect(mx, my + m.h * 0.14, 14, 3, m.runeHex, { mat: 'flat', alpha: 0.45 * pulse });
  }
}

export function drawBastionDeckLayer(
  stage: Stage2D,
  assets: TerrainAssets,
  time: number,
  corePulse: number,
): void {
  stage.markLayer();

  const deckW = DECK.maxX - DECK.minX;
  const deckH = DECK.maxY - DECK.minY;
  const cx = DECK.centerX;
  const cy = DECK.centerY;
  const glowPulse = 0.72 + 0.28 * Math.sin(corePulse);

  // Under-deck cyan plasma levitation glow
  stage.drawRect(cx, cy + 16, deckW + 42, deckH + 38, 0x00d8ff, { mat: 'flat', alpha: 0.10 * glowPulse });
  stage.drawRect(cx, cy + 12, deckW + 18, deckH + 18, 0x22d3ee, { mat: 'flat', alpha: 0.15 * glowPulse });

  // 3D extruded floating bastion cliff facade underneath the deck
  stage.drawRect(cx, DECK.maxY + 14, deckW - 6, 28, 0x0b1222, { mat: 'lit' });
  stage.drawRect(cx, DECK.maxY + 26, deckW - 32, 10, 0x070d1a, { mat: 'flat' });
  // Vertical structural ribs along underside cliff
  for (let i = -3; i <= 3; i++) {
    const rx = cx + i * 90;
    stage.drawRect(rx, DECK.maxY + 14, 10, 26, 0x16243d, { mat: 'lit' });
    stage.drawRect(rx, DECK.maxY + 16, 3, 18, 0x00e5ff, { mat: 'flat', alpha: 0.38 * glowPulse });
  }

  // Outer armored bastion rim
  stage.drawRect(cx, cy, deckW + 14, deckH + 14, 0x142038, { mat: 'lit' });
  stage.drawRect(cx, cy, deckW + 4, deckH + 4, 0x243b5e, { mat: 'gouache' });

  // Midnight-tinted baked runestone-slate surface (2 crisp tiles covering deck)
  const halfW = deckW * 0.5;
  stage.drawSprite(assets.slateTex, cx - halfW * 0.5, cy, halfW, deckH, {
    tint: 0x3b4f73,
    alpha: 0.96,
  });
  stage.drawSprite(assets.slateTex, cx + halfW * 0.5, cy, halfW, deckH, {
    tint: 0x3b4f73,
    alpha: 0.96,
  });

  // Subtle dark slate bevel inset & glowing perimeter filigree
  stage.drawRect(cx, DECK.minY + 3, deckW - 8, 4, 0x22d3ee, { mat: 'flat', alpha: 0.42 });
  stage.drawRect(cx, DECK.maxY - 3, deckW - 8, 4, 0x22d3ee, { mat: 'flat', alpha: 0.42 });
  stage.drawRect(DECK.minX + 3, cy, 4, deckH - 8, 0x22d3ee, { mat: 'flat', alpha: 0.38 });
  stage.drawRect(DECK.maxX - 3, cy, 4, deckH - 8, 0x22d3ee, { mat: 'flat', alpha: 0.38 });

  // Recessed 3D diagonal rune conduits linking all 4 corner pylons to Sanctuary Core
  for (let i = 0; i < PYLON_POSITIONS.length; i++) {
    const [px, py] = PYLON_POSITIONS[i]!;
    const dx = CORE_POS.x - px;
    const dy = CORE_POS.y - py;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const mx = (px + CORE_POS.x) * 0.5;
    const my = (py + CORE_POS.y) * 0.5;

    // Dark recessed stone channel + beveled metallic borders + luminous cyan core vein
    stage.drawRect(mx, my, len, 14, 0x0b1324, { rotation: ang, mat: 'flat', alpha: 0.82 });
    stage.drawRect(mx, my, len, 8, 0x132844, { rotation: ang, mat: 'lit', alpha: 0.9 });
    stage.drawRect(mx, my, len, 3.2, 0x00e5ff, { rotation: ang, mat: 'flat', alpha: 0.52 + 0.25 * glowPulse, glow: 0.5 });

    // Traveling cyan energy packet moving from pylon into Sanctuary Core
    const t = (time * 0.42 + i * 0.25) % 1;
    const ex = px + dx * t;
    const ey = py + dy * t;
    stage.drawRect(ex, ey, 22, 4.5, 0x99f6e4, { rotation: ang, mat: 'flat', alpha: 0.85, glow: 0.75 });
  }

  // Concentric etched sanctuary ward circles around Core
  stage.drawRing(CORE_POS.x, CORE_POS.y, 166, 2.2, 0x1e3a5f, { mat: 'flat', alpha: 0.7 });
  stage.drawRing(CORE_POS.x, CORE_POS.y, 114, 2.6, 0x22d3ee, { mat: 'flat', alpha: 0.34 + 0.14 * glowPulse });
  stage.drawRing(CORE_POS.x, CORE_POS.y, 64, 3.2, 0x38bdf8, { mat: 'flat', alpha: 0.54 });

  // Cardinal stone ward inlay bars
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tx = CORE_POS.x + Math.cos(a) * 140;
    const ty = CORE_POS.y + Math.sin(a) * 140;
    stage.drawRect(tx, ty, 34, 6, 0x162640, { rotation: a, mat: 'lit' });
    stage.drawRect(tx, ty, 24, 2.2, 0x38bdf8, { rotation: a, mat: 'flat', alpha: 0.48 });
  }

  // 4 Sculpted Corner Obelisk Pylons
  for (let i = 0; i < PYLON_POSITIONS.length; i++) {
    const [px, py] = PYLON_POSITIONS[i]!;
    const pPulse = 0.65 + 0.35 * Math.sin(time * 3.1 + i * 1.5);
    const crystalHex = lerpColorHex(0x00d8ff, 0xbae6fd, pPulse * 0.6);

    stage.drawCircle(px, py + 4, 21, 0x050812, { mat: 'shadow', alpha: 0.55 });
    stage.drawRect(px, py, 32, 32, 0x152238, { rotation: Math.PI / 4, mat: 'gouache' });
    stage.drawRect(px, py, 22, 22, 0x243b5e, { mat: 'lit' });
    stage.drawRect(px, py, 16, 16, 0xd4a138, { rotation: Math.PI / 4, mat: 'gloss', alpha: 0.85 });
    stage.drawRect(px, py, 11, 11, crystalHex, { rotation: Math.PI / 4 + time * 0.8, mat: 'gloss', glow: 0.72 });
    stage.drawRing(px, py, 19 + pPulse * 2, 1.8, 0x22d3ee, { mat: 'flat', alpha: 0.48 * pPulse });
  }
}

export interface GalleryLayout {
  readonly actorSlots: ReadonlyArray<{ readonly x: number; readonly y: number; readonly label: string }>;
  readonly vfxSlots: ReadonlyArray<{ readonly x: number; readonly y: number; readonly label: string }>;
}

export const GALLERY_LAYOUT: GalleryLayout = {
  actorSlots: [
    { x: 124, y: 212, label: 'ARCANE VANGUARD' },
    { x: 242, y: 212, label: 'SANCTUARY CORE' },
    { x: 360, y: 212, label: 'SWARM WISP' },
    { x: 478, y: 212, label: 'SHIELD SENTINEL' },
    { x: 596, y: 212, label: 'MORTAR BRUTE' },
    { x: 714, y: 212, label: 'STORM WARDEN' },
    { x: 832, y: 212, label: 'SHARD & MEND' },
  ],
  vfxSlots: [
    { x: 116, y: 444, label: 'MUZZLE FLASH' },
    { x: 220, y: 444, label: 'BLADE SLASH' },
    { x: 324, y: 444, label: 'HIT & BLAST' },
    { x: 428, y: 444, label: 'PHASE DASH' },
    { x: 532, y: 444, label: 'TELEGRAPH' },
    { x: 636, y: 444, label: 'STORM BOLT' },
    { x: 740, y: 444, label: 'AEGIS & MEND' },
    { x: 844, y: 444, label: 'RIFT & LOOT' },
  ],
};

export function drawGalleryStudioBackdrop(stage: Stage2D, assets: TerrainAssets, time: number): void {
  // Layer 1: Obsidian gallery backdrop
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 300, WORLD_H + 220, 0x050914, { mat: 'flat' });
  stage.drawCircle(WORLD_W * 0.5, 220, 380, 0x0c1933, { mat: 'flat', alpha: 0.65 });
  stage.drawCircle(WORLD_W * 0.5, 460, 380, 0x0a162d, { mat: 'flat', alpha: 0.6 });

  // Layer 2: Runestone gallery stage strips
  stage.markLayer();
  stage.drawSprite(assets.slateTex, WORLD_W * 0.5, 230, 840, 148, { tint: 0x263552, alpha: 0.72 });
  stage.drawSprite(assets.slateTex, WORLD_W * 0.5, 456, 864, 152, { tint: 0x202e48, alpha: 0.72 });
  stage.drawRect(WORLD_W * 0.5, 156, 840, 3, 0x22d3ee, { mat: 'flat', alpha: 0.45 });
  stage.drawRect(WORLD_W * 0.5, 304, 840, 3, 0x22d3ee, { mat: 'flat', alpha: 0.45 });
  stage.drawRect(WORLD_W * 0.5, 380, 864, 3, 0x818cf8, { mat: 'flat', alpha: 0.45 });
  stage.drawRect(WORLD_W * 0.5, 532, 864, 3, 0x818cf8, { mat: 'flat', alpha: 0.45 });

  // Layer 3: Crisp horizontal plinth strips & ground contact shadows
  stage.markLayer();
  const pulse = 0.65 + 0.35 * Math.sin(time * 2.4);
  for (const slot of GALLERY_LAYOUT.actorSlots) {
    stage.drawRect(slot.x, slot.y + 42, 94, 12, 0x101c34, { mat: 'gouache' });
    stage.drawRect(slot.x, slot.y + 36, 90, 3, 0x22d3ee, { mat: 'flat', alpha: 0.58 * pulse });
    stage.drawCircle(slot.x, slot.y + 26, 25, 0x040710, { mat: 'shadow', alpha: 0.58 });
  }
  for (const slot of GALLERY_LAYOUT.vfxSlots) {
    stage.drawRect(slot.x, slot.y + 48, 86, 11, 0x111a32, { mat: 'gouache' });
    stage.drawRect(slot.x, slot.y + 42, 82, 3, 0xa855f7, { mat: 'flat', alpha: 0.56 * pulse });
    stage.drawCircle(slot.x, slot.y + 18, 22, 0x050914, { mat: 'shadow', alpha: 0.42 });
  }
}
