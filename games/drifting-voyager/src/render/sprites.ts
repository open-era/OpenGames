/**
 * Handcrafted 8-bit pixel-art sprite bakery for Drifting Voyager (`pixel-8bit` + `torchlit-colosseum`).
 * Pre-bakes crisp offscreen pixel canvases at native art resolution for zero-blur nearest-neighbor blitting.
 */

import * as pixels from './sprite-data.ts';

export interface SpriteAtlas {
  readonly archerIdle: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly archerDraw: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly buoy: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly skiff: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly vaneOpen: HTMLCanvasElement;
  readonly vaneClosed: HTMLCanvasElement;
  readonly vaneTelegraph: HTMLCanvasElement;
  readonly corsairIdle: HTMLCanvasElement;
  readonly corsairTelegraph: HTMLCanvasElement;
  readonly bell: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly galleonHull: HTMLCanvasElement;
  readonly galleonLanternOn: HTMLCanvasElement;
  readonly galleonLanternOff: HTMLCanvasElement;
  readonly lighthouse: HTMLCanvasElement;
  readonly brazier: readonly [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  readonly seaFlare: readonly [HTMLCanvasElement, HTMLCanvasElement];
}

const PALETTE: Readonly<Record<string, string>> = {
  '.': '',
  // Outlines & deep shadows
  k: '#0b0e1c',
  d: '#151c33',
  // Hero coat & sea-teal scarf
  n: '#1e3557',
  b: '#315d8f',
  c: '#38bdf8',
  l: '#7dd3fc',
  // Skin & parchment ivory (no pure #fff blowout)
  s: '#e8b994',
  h: '#c78c66',
  i: '#f4e4c1',
  // Wood & oak planks
  w: '#4a2b1c',
  o: '#7c4a2d',
  t: '#b37547',
  // Brass, gold, torchlight fire
  g: '#9a5f1f',
  y: '#e6a02e',
  a: '#ffd15c',
  f: '#ff7a29',
  e: '#ff4929',
  // Crimson targets & corsair banners
  r: '#a61c31',
  m: '#e63956',
  p: '#fb7185',
  // Iron, stone masonry & mortar
  u: '#3b4861',
  v: '#64748b',
  x: '#94a3b8',
  z: '#cbd5e1',
  // Ghost ship spectral teal & maroon sails
  q: '#2d1628',
  j: '#5c223c',
  T: '#14b8a6',
  C: '#5eead4',
};

function bakePixelGrid(rows: readonly string[], scale = 3): HTMLCanvasElement {
  const h = rows.length;
  const w = rows.reduce((acc, r) => Math.max(acc, r.length), 0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w * scale);
  canvas.height = Math.max(1, h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const color = PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;
  cachedAtlas = {
    archerIdle: [bakePixelGrid(pixels.ARCHER_IDLE_0, 3), bakePixelGrid(pixels.ARCHER_IDLE_1, 3)],
    archerDraw: [bakePixelGrid(pixels.ARCHER_DRAW_0, 3), bakePixelGrid(pixels.ARCHER_DRAW_1, 3)],
    buoy: [bakePixelGrid(pixels.BUOY_0, 3), bakePixelGrid(pixels.BUOY_1, 3)],
    skiff: [bakePixelGrid(pixels.SKIFF_0, 3), bakePixelGrid(pixels.SKIFF_1, 3)],
    vaneOpen: bakePixelGrid(pixels.VANE_OPEN, 3),
    vaneClosed: bakePixelGrid(pixels.VANE_CLOSED, 3),
    vaneTelegraph: bakePixelGrid(pixels.VANE_TELEGRAPH, 3),
    corsairIdle: bakePixelGrid(pixels.CORSAIR_IDLE, 3),
    corsairTelegraph: bakePixelGrid(pixels.CORSAIR_TELEGRAPH, 3),
    bell: [bakePixelGrid(pixels.BELL_0, 3), bakePixelGrid(pixels.BELL_1, 3)],
    galleonHull: bakePixelGrid(pixels.GALLEON_HULL, 3),
    galleonLanternOn: bakePixelGrid(pixels.GALLEON_LANTERN_ON, 3),
    galleonLanternOff: bakePixelGrid(pixels.GALLEON_LANTERN_OFF, 3),
    lighthouse: bakePixelGrid(pixels.LIGHTHOUSE, 3),
    brazier: [bakePixelGrid(pixels.BRAZIER_0, 3), bakePixelGrid(pixels.BRAZIER_1, 3), bakePixelGrid(pixels.BRAZIER_2, 3)],
    seaFlare: [bakePixelGrid(pixels.FLARE_0, 3), bakePixelGrid(pixels.FLARE_1, 3)],
  };
  return cachedAtlas;
}

/** Draw an articulated 8-bit recurve bow, bowstring, and nocked flaming arrow over the archer rig. */
export function drawArticulatedBow(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  aimAngle: number,
  drawCharge: number,
  isDrawing: boolean,
  focused: boolean,
): void {
  const px = 3;
  const pull = isDrawing ? 6 + drawCharge * 16 : 3;
  const flex = isDrawing ? drawCharge * 6 : 0;

  ctx.save();
  ctx.translate(Math.round(shoulderX), Math.round(shoulderY));
  ctx.rotate(aimAngle);

  // Back aiming arm (pixel-snapped)
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(0, -5, 24, 10);
  ctx.fillStyle = '#315d8f';
  ctx.fillRect(2, -3, 18, 6);
  ctx.fillStyle = '#e8b994';
  ctx.fillRect(19, -3, 5, 6);

  // Bow limbs (upper and lower curved oak + brass tips)
  const tipX = 24 - flex;
  const gripX = 28;
  ctx.strokeStyle = '#0b0e1c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(tipX, -28);
  ctx.quadraticCurveTo(gripX + 7, -14, gripX, 0);
  ctx.quadraticCurveTo(gripX + 7, 14, tipX, 28);
  ctx.stroke();

  ctx.strokeStyle = '#b37547';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(tipX, -27);
  ctx.quadraticCurveTo(gripX + 6, -13, gripX, 0);
  ctx.quadraticCurveTo(gripX + 6, 13, tipX, 27);
  ctx.stroke();

  // Brass bow tips & grip wrap
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(Math.round(tipX - 2), -30, px * 2, px * 2);
  ctx.fillRect(Math.round(tipX - 2), 25, px * 2, px * 2);
  ctx.fillStyle = '#e6a02e';
  ctx.fillRect(gripX - 2, -4, 5, 8);

  // Bowstring pulled back to nock point
  const nockX = tipX - pull;
  ctx.strokeStyle = focused ? '#7dd3fc' : '#f4e4c1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tipX, -27);
  ctx.lineTo(nockX, 0);
  ctx.lineTo(tipX, 27);
  ctx.stroke();

  // Nocked ember arrow shaft + fletching + glowing arrowhead
  const arrowLen = 36;
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(Math.round(nockX - 1), -3, arrowLen + 2, 6);
  ctx.fillStyle = '#e6c28b';
  ctx.fillRect(Math.round(nockX), -1, arrowLen - 4, 3);
  // Teal/crimson fletching
  ctx.fillStyle = focused ? '#38bdf8' : '#e63956';
  ctx.fillRect(Math.round(nockX), -4, 7, 3);
  ctx.fillRect(Math.round(nockX), 2, 7, 3);
  // Glowing broadhead (brightens at full draw)
  ctx.fillStyle = drawCharge >= 0.85 ? '#ffd15c' : '#ff7a29';
  ctx.fillRect(Math.round(nockX + arrowLen - 7), -3, 7, 7);
  ctx.fillStyle = '#f4e4c1';
  ctx.fillRect(Math.round(nockX + arrowLen - 3), -1, 4, 3);

  ctx.restore();
}

/** Draw a flying crisp pixel-art ember arrow aligned with velocity. */
export function drawPixelArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  powered: boolean,
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  // Outline
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(-19, -3, 38, 6);
  // Shaft
  ctx.fillStyle = '#e6c28b';
  ctx.fillRect(-17, -1, 30, 3);
  // Fletching feathers
  ctx.fillStyle = powered ? '#38bdf8' : '#e63956';
  ctx.fillRect(-18, -4, 8, 3);
  ctx.fillRect(-18, 2, 8, 3);
  // Ember broadhead
  ctx.fillStyle = powered ? '#7dd3fc' : '#ff7a29';
  ctx.fillRect(10, -4, 8, 8);
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(14, -2, 5, 4);
  ctx.restore();
}
