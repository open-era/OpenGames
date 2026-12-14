/**
 * 5-layer 8-bit pixel-art renderer & dedicated `?scene=gallery` pedestal showcase for Drifting Voyager.
 * Implements stepped 12fps animation cadence, cinematic dolly-zoom, calligraphic ink-pixel wind ribbons,
 * and zero-bloom crisp pixel rendering (`bloomStrength: 0`, `pixelArt: true`).
 */

import { clamp, damp, getArtStyleRecipe, type GameMeta, type RenderFrameContext } from '@engine';
import {
  bakeProceduralSurface,
  createCanvas2DFx,
  createStageCanvas2D,
  type Canvas2DFx,
  type StageCanvas2D,
} from '@engine/2d';
import { sampleSightlinePreview } from '../sim/ballistics.ts';
import {
  ARCHER_H,
  ARCHER_W,
  WATERLINE_Y,
  WORLD_H,
  WORLD_W,
  type DriftingWorld,
  type TargetEntity,
  type VoyagerEvent,
} from '../sim/types.ts';
import { drawOceanAndPierLayer, drawParallaxCoastLayer, drawSkyAndBeaconLayer } from './backdrop.ts';
import { drawArticulatedBow, drawPixelArrow, getSpriteAtlas, type SpriteAtlas } from './sprites.ts';

export interface VoyagerRenderer {
  readonly stage: StageCanvas2D;
  readonly atlas: SpriteAtlas;
  readonly surfaceTile: HTMLCanvasElement | null;
  readonly fx: Canvas2DFx;
  camZoom: number;
  camFocusX: number;
  camFocusY: number;
  bossZoomTimer: number;
  lastTime: number;
  windRibbons: { x: number; y: number; len: number; speed: number; alpha: number }[];
}

export function setupVoyagerRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): VoyagerRenderer | null {
  const art = getArtStyleRecipe(meta.artStyle);
  const stage = createStageCanvas2D(canvas, overlay, meta, {
    viewWidth: WORLD_W,
    viewHeight: WORLD_H,
    clearColor: '#090d1f',
    pixelArt: true,
  });
  if (!stage) return null;

  const atlas = getSpriteAtlas();
  const surfaceTile = bakeProceduralSurface(art.surfaceKind, { width: 128, height: 128, seed: 1663 });
  const fx = createCanvas2DFx({ maxParticles: 220, maxPopups: 36, maxRings: 28, densityScale: 0.9 });

  const windRibbons = Array.from({ length: 16 }, (_, i) => ({
    x: (i * 97) % WORLD_W,
    y: 118 + ((i * 71) % 380),
    len: 44 + (i % 4) * 18,
    speed: 0.78 + (i % 5) * 0.14,
    alpha: 0.24 + (i % 3) * 0.1,
  }));

  return {
    stage,
    atlas,
    surfaceTile,
    fx,
    camZoom: 1,
    camFocusX: WORLD_W * 0.5,
    camFocusY: WORLD_H * 0.5,
    bossZoomTimer: 0,
    lastTime: 0,
    windRibbons,
  };
}

function drawPixelPedestal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  tag: string,
): void {
  const px = Math.round(x - w * 0.5);
  const py = Math.round(y - h * 0.5);

  // Outer pixel shadow
  ctx.fillStyle = 'rgba(7, 10, 22, 0.72)';
  ctx.fillRect(px + 6, py + 6, w, h);

  // Brass & twilight navy 2px stepped pixel double-border card
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(px - 3, py - 3, w + 6, h + 6);
  ctx.fillStyle = '#e6a02e';
  ctx.fillRect(px, py, w, h);
  ctx.fillStyle = '#151e38';
  ctx.fillRect(px + 3, py + 3, w - 6, h - 6);
  ctx.fillStyle = '#25355c';
  ctx.fillRect(px + 6, py + 6, w - 12, 3);

  // Warm torchlit spotlight behind specimen
  const spot = ctx.createRadialGradient(x, y - 16, 8, x, y - 16, w * 0.42);
  spot.addColorStop(0, 'rgba(255, 209, 92, 0.22)');
  spot.addColorStop(1, 'rgba(255, 209, 92, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(px + 6, py + 6, w - 12, h - 54);

  // Oak pedestal plinth
  const plinthY = Math.round(y + h * 0.21);
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(Math.round(x - 62), plinthY - 2, 124, 20);
  ctx.fillStyle = '#7c4a2d';
  ctx.fillRect(Math.round(x - 59), plinthY, 118, 15);
  ctx.fillStyle = '#b37547';
  ctx.fillRect(Math.round(x - 59), plinthY, 118, 4);
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(Math.round(x - 52), plinthY + 6, 6, 4);
  ctx.fillRect(Math.round(x + 46), plinthY + 6, 6, 4);

  // Crisp labels (>= 14px Studio Legibility Floor)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 14px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#ffd15c';
  ctx.fillText(tag, x, py + 20);

  ctx.font = '800 15px "Courier New", Consolas, monospace';
  ctx.fillStyle = '#f4e4c1';
  ctx.fillText(title, x, py + h - 22);
}

/** Dedicated `?scene=gallery` Asset Proof Showcase displaying all 8 handcrafted 8-bit assets. */
function renderGalleryScene(
  w: DriftingWorld,
  frame: RenderFrameContext,
  r: VoyagerRenderer,
): void {
  const { stage, atlas } = r;
  stage.fitBounds({ minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H });
  const c = stage.beginFrame(frame);
  const stepTime = Math.floor(frame.time * 12) / 12;

  // Layer 1: Twilight studio backdrop + dither grain
  stage.markLayer();
  const bg = c.createLinearGradient(0, 0, 0, WORLD_H);
  bg.addColorStop(0, '#0a0f24');
  bg.addColorStop(0.55, '#162144');
  bg.addColorStop(1, '#0e152b');
  c.fillStyle = bg;
  c.fillRect(0, 0, stage.width, stage.height);
  if (r.surfaceTile) {
    const pat = c.createPattern(r.surfaceTile, 'repeat');
    if (pat) {
      c.save();
      c.globalAlpha = 0.12;
      c.fillStyle = pat;
      c.fillRect(0, 0, stage.width, stage.height);
      c.restore();
    }
  }
  stage.recordCraftedDraw(4, true);

  stage.beginWorldSpace();

  // Layer 2: Gallery header banner
  stage.markLayer();
  c.fillStyle = '#0b0e1c';
  c.fillRect(280, 18, 720, 56);
  c.strokeStyle = '#e6a02e';
  c.lineWidth = 3;
  c.strokeRect(283, 21, 714, 50);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 22px "Courier New", Consolas, monospace';
  c.fillStyle = '#ffd15c';
  c.fillText('DRIFTING VOYAGER — 8-BIT PIXEL ASSET GALLERY', WORLD_W * 0.5, 46);
  stage.recordCraftedDraw(3, true);

  // Layer 3 & 4: 2x4 Studio Pedestal Grid
  stage.markLayer();
  const cols = 4;
  const cardW = 278;
  const cardH = 264;
  const gapX = 24;
  const gapY = 26;
  const startX = (WORLD_W - (cols * cardW + (cols - 1) * gapX)) * 0.5 + cardW * 0.5;
  const startY = 232;
  const f2 = Math.floor(stepTime * 4) % 2;
  const f3 = Math.floor(stepTime * 8) % 3;

  const entries: readonly { title: string; tag: string; draw: (cx: number, cy: number) => void }[] = [
    {
      title: 'VOYAGER ARCHER',
      tag: 'HERO RIG',
      draw: (cx, cy) => {
        const sp = atlas.archerDraw[f2]!;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5 - 8), Math.round(cy - sp.height + 54));
        drawArticulatedBow(c, cx + 2, cy + 8, -0.18 + Math.sin(stepTime * 2) * 0.08, 0.72, true, false);
        stage.recordFocalSubject(ARCHER_W, ARCHER_H, true);
      },
    },
    {
      title: 'BULLSEYE BUOY',
      tag: 'TARGET PROP',
      draw: (cx, cy) => {
        const sp = atlas.buoy[f2]!;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height + 52));
      },
    },
    {
      title: 'LANTERN SKIFF',
      tag: 'MOVING TARGET',
      draw: (cx, cy) => {
        const sp = atlas.skiff[f2]!;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height + 52));
      },
    },
    {
      title: 'GALE-VANE SHUTTER',
      tag: 'RICOCHET ARMOR',
      draw: (cx, cy) => {
        const sp = f2 === 0 ? atlas.vaneOpen : atlas.vaneTelegraph;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height + 54));
      },
    },
    {
      title: 'FLARE CORSAIR',
      tag: 'ENEMY TURRET',
      draw: (cx, cy) => {
        const sp = f2 === 0 ? atlas.corsairIdle : atlas.corsairTelegraph;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height + 52));
      },
    },
    {
      title: 'EXTRACTION BELL',
      tag: 'BANK LOOT',
      draw: (cx, cy) => {
        const sp = atlas.bell[f2]!;
        c.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height + 52));
      },
    },
    {
      title: 'GHOST BRIGANTINE',
      tag: 'STAGE BOSS',
      draw: (cx, cy) => {
        const sp = atlas.galleonHull;
        const bx = Math.round(cx - sp.width * 0.5);
        const by = Math.round(cy - sp.height + 54);
        c.drawImage(sp, bx, by);
        const lan = atlas.galleonLanternOn;
        c.drawImage(lan, Math.round(cx - 56), Math.round(cy - 6));
        c.drawImage(lan, Math.round(cx - 14), Math.round(cy - 20));
        c.drawImage(lan, Math.round(cx + 28), Math.round(cy - 6));
      },
    },
    {
      title: 'LIGHTHOUSE & BRAZIER',
      tag: 'WORLD LANDMARK',
      draw: (cx, cy) => {
        const lh = atlas.lighthouse;
        c.drawImage(lh, Math.round(cx - 58), Math.round(cy - 92), Math.round(lh.width * 0.92), Math.round(lh.height * 0.92));
        const br = atlas.brazier[f3]!;
        c.drawImage(br, Math.round(cx + 22), Math.round(cy - br.height + 52));
      },
    },
  ];

  stage.markLayer();
  for (let i = 0; i < entries.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = startX + col * (cardW + gapX);
    const cy = startY + row * (cardH + gapY);
    const ent = entries[i]!;
    drawPixelPedestal(c, cx, cy, cardW, cardH, ent.title, ent.tag);
    ent.draw(cx, cy);
    stage.recordCraftedDraw(8, true);
  }

  // Layer 5: Subtle studio corner torch glow & footer spec (>= 14px)
  stage.markLayer();
  c.font = '700 14px "Courier New", Consolas, monospace';
  c.fillStyle = '#94a3b8';
  c.textAlign = 'center';
  c.fillText(
    `MODE: CANVAS2D PIXEL-8BIT | ZERO-BLOOM | WIND: ${Math.round(w.wind.current)} KT | 12FPS STEPPED`,
    WORLD_W * 0.5,
    WORLD_H - 18,
  );
  stage.recordCraftedDraw(2, true);

  stage.endFrame(frame);
}

function drawTargetActor(
  ctx: CanvasRenderingContext2D,
  t: TargetEntity,
  atlas: SpriteAtlas,
  stepTime: number,
  archerX: number,
  archerY: number,
  bankLabel: string,
  showPlaques: boolean,
): void {
  const f2 = Math.floor(stepTime * 6 + t.phase) % 2;
  const cx = Math.round(t.x);
  const cy = Math.round(t.y);

  // Ground/water dark contact shadow beneath floating target
  const shadowY = Math.min(WATERLINE_Y + 12, Math.max(WATERLINE_Y - 2, cy + Math.round(t.h * 0.36)));
  ctx.fillStyle = 'rgba(7, 10, 22, 0.45)';
  ctx.fillRect(cx - Math.round(t.w * 0.42), shadowY, Math.round(t.w * 0.84), 8);

  // Subtle tethered rope when elevated above waterline (buoy / bell / vane)
  if (cy + t.h * 0.45 < WATERLINE_Y - 4) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
    for (let ry = cy + Math.round(t.h * 0.36); ry < WATERLINE_Y + 4; ry += 8) {
      ctx.fillRect(cx - 1, ry, 2, 5);
    }
  }

  ctx.save();
  if (t.flashSec > 0) {
    ctx.globalAlpha = 0.85;
  }

  if (t.kind === 'buoy') {
    const sp = atlas.buoy[f2]!;
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));
  } else if (t.kind === 'skiff') {
    const sp = atlas.skiff[f2]!;
    // Warm amber lantern glow halo
    const gl = ctx.createRadialGradient(cx + 22, cy - 12, 4, cx + 22, cy - 12, 44);
    gl.addColorStop(0, 'rgba(255, 209, 92, 0.36)');
    gl.addColorStop(1, 'rgba(255, 209, 92, 0)');
    ctx.fillStyle = gl;
    ctx.fillRect(cx - 24, cy - 56, 92, 92);
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));
  } else if (t.kind === 'vane') {
    const sp =
      t.shutterTelegraph > 0 && Math.floor(stepTime * 12) % 2 === 0
        ? atlas.vaneTelegraph
        : t.shutterClosed
          ? atlas.vaneClosed
          : atlas.vaneOpen;
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));
    // Clear telegraph ring when about to toggle shutter
    if (t.shutterTelegraph > 0) {
      ctx.strokeStyle = '#ffd15c';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 34, cy - 36, 68, 52);
    }
  } else if (t.kind === 'corsair') {
    const telegraphing = t.telegraphSec > 0;
    const sp = telegraphing && Math.floor(stepTime * 12) % 2 === 0 ? atlas.corsairTelegraph : atlas.corsairIdle;
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));

    if (telegraphing) {
      // Unmistakable >= 0.79s crimson telegraph ring + warning arc toward pier
      const prog = 1 - t.telegraphSec / Math.max(0.1, t.telegraphTotal);
      const rGlow = 12 + prog * 24;
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 28, cy - 10, rGlow, 0, Math.PI * 2);
      ctx.stroke();

      // Dashed preview of incoming mortar warning
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy - 10);
      ctx.quadraticCurveTo((cx + archerX) * 0.5, Math.min(cy, archerY) - 180, archerX, archerY - 38);
      ctx.stroke();
      ctx.restore();
    }
  } else if (t.kind === 'bell') {
    const bellFrame = t.ringCooldown > 0.6 ? 1 : 0;
    const sp = atlas.bell[bellFrame]!;
    // Golden pulsing radial aura inviting player to bank loot
    const aura = 0.24 + Math.sin(stepTime * 6) * 0.08;
    const bellGlow = ctx.createRadialGradient(cx, cy - 4, 6, cx, cy - 4, 46);
    bellGlow.addColorStop(0, `rgba(255, 209, 92, ${aura.toFixed(3)})`);
    bellGlow.addColorStop(1, 'rgba(255, 209, 92, 0)');
    ctx.fillStyle = bellGlow;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));
    // Crisp >= 14px localized "BANK" plaque beneath bell (only during active play, never cluttering Title vista)
    if (showPlaques) {
      ctx.font = '800 14px "Courier New", Consolas, "PingFang SC", "Microsoft YaHei", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const plateW = Math.max(58, Math.ceil(ctx.measureText(bankLabel).width) + 16);
      ctx.fillStyle = '#0b0e1c';
      ctx.fillRect(Math.round(cx - plateW * 0.5), cy + 34, plateW, 20);
      ctx.strokeStyle = '#e6a02e';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(cx - plateW * 0.5), cy + 34, plateW, 20);
      ctx.fillStyle = '#ffd15c';
      ctx.fillText(bankLabel, cx, cy + 44);
    }
  } else if (t.kind === 'galleon') {
    const sp = atlas.galleonHull;
    ctx.drawImage(sp, Math.round(cx - sp.width * 0.5), Math.round(cy - sp.height * 0.5));

    // 3 destroyable glowing deck lanterns (weakpoints)
    const offsets: readonly (readonly [number, number])[] = [[-46, 2], [0, -14], [46, 2]];
    for (let li = 0; li < 3; li++) {
      const lit = t.bossLanterns[li as 0 | 1 | 2];
      const off = offsets[li]!;
      const lx = Math.round(cx + off[0]);
      const ly = Math.round(cy + off[1]);
      if (lit) {
        const lg = ctx.createRadialGradient(lx, ly, 4, lx, ly, 30);
        lg.addColorStop(0, 'rgba(94, 234, 212, 0.45)');
        lg.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx - 30, ly - 30, 60, 60);
      }
      const lanSp = lit ? atlas.galleonLanternOn : atlas.galleonLanternOff;
      ctx.drawImage(lanSp, Math.round(lx - lanSp.width * 0.5), Math.round(ly - lanSp.height * 0.5));
    }

    // Boss HP pips above top mast
    for (let p = 0; p < t.maxHp; p++) {
      const px = cx - 32 + p * 24;
      const py = cy - 72;
      ctx.fillStyle = '#0b0e1c';
      ctx.fillRect(px - 2, py - 2, 20, 10);
      ctx.fillStyle = p < t.hp ? '#5eead4' : '#334155';
      ctx.fillRect(px, py, 16, 6);
    }

    if (t.telegraphSec > 0) {
      const prog = 1 - t.telegraphSec / Math.max(0.1, t.telegraphTotal);
      ctx.strokeStyle = '#ff4929';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 26, cy - 12, 16 + prog * 30, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Hit flash highlight bar
  if (t.flashSec > 0) {
    ctx.strokeStyle = '#ffd15c';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - Math.round(t.w * 0.42), cy - Math.round(t.h * 0.42), Math.round(t.w * 0.84), Math.round(t.h * 0.84));
  }

  ctx.restore();
}

export function renderDriftingWorld(
  w: DriftingWorld,
  frame: RenderFrameContext,
  r: VoyagerRenderer,
  events: readonly VoyagerEvent[],
): void {
  if (w.galleryMode) {
    renderGalleryScene(w, frame, r);
    return;
  }

  const { stage, atlas, fx } = r;
  // Stepped 12fps animation cadence (`stepped-stopmotion-12fps`)
  const stepTime = Math.floor(frame.time * 12) / 12;
  const rawDt = frame.time >= r.lastTime ? frame.time - r.lastTime : 1 / 60;
  r.lastTime = frame.time;
  const dt = clamp(rawDt > 0 ? rawDt : 1 / 60, 1 / 120, 0.05);

  // Process simulation events into juice + ink-calligraphic pixel VFX (stagger simultaneous popups >= 44px)
  let popupLane = 0;
  const emitPopup = (
    text: string,
    x: number,
    y: number,
    opts: { color: string; fontSize: number; lifeSec: number; riseSpeed?: number },
  ): void => {
    const laneOffset = popupLane * 44;
    popupLane += 1;
    fx.popup(text, x, Math.max(92, y - laneOffset), opts);
  };

  for (const ev of events) {
    if (ev.kind === 'shoot') {
      fx.burst(ev.x, ev.y, { count: 6, color: ev.focused ? '#7dd3fc' : '#ffd15c', speedMin: 40, speedMax: 120, sizeMin: 3, sizeMax: 5, lifeSec: 0.28, shape: 'square', gravity: 40 });
    } else if (ev.kind === 'bullseye') {
      frame.juice.hitstop(38);
      frame.juice.shake(0.28);
      fx.ring(ev.x, ev.y, { color: '#ffd15c', startRadius: 10, endRadius: 68, lineWidth: 4, lifeSec: 0.36 });
      fx.burst(ev.x, ev.y, { count: 16, color: '#ffd15c', speedMin: 80, speedMax: 240, sizeMin: 4, sizeMax: 7, lifeSec: 0.48, shape: 'square', gravity: 180 });
      fx.burst(ev.x, ev.y, { count: 10, color: '#e63956', speedMin: 60, speedMax: 180, sizeMin: 3, sizeMax: 6, lifeSec: 0.42, shape: 'spark', gravity: 140 });
      emitPopup(frame.t('popupBullseye', { pts: ev.points }), ev.x, ev.y - 24, { color: '#ffd15c', fontSize: 19, lifeSec: 0.92 });
    } else if (ev.kind === 'hit') {
      frame.juice.hitstop(22);
      frame.juice.shake(0.16);
      fx.ring(ev.x, ev.y, { color: '#f4e4c1', startRadius: 8, endRadius: 44, lineWidth: 3, lifeSec: 0.28 });
      fx.burst(ev.x, ev.y, { count: 10, color: '#b37547', speedMin: 60, speedMax: 170, sizeMin: 3, sizeMax: 6, lifeSec: 0.4, shape: 'square', gravity: 220 });
      emitPopup(`+${ev.points}`, ev.x, ev.y - 18, { color: '#f4e4c1', fontSize: 16, lifeSec: 0.72 });
    } else if (ev.kind === 'ricochet') {
      frame.juice.shake(0.14);
      fx.ring(ev.x, ev.y, { color: '#94a3b8', startRadius: 6, endRadius: 38, lineWidth: 3, lifeSec: 0.24 });
      fx.burst(ev.x, ev.y, { count: 10, color: '#ffd15c', speedMin: 90, speedMax: 210, sizeMin: 3, sizeMax: 5, lifeSec: 0.32, shape: 'spark', gravity: 160 });
      emitPopup(frame.t('popupClang'), ev.x, ev.y - 18, { color: '#cbd5e1', fontSize: 15, lifeSec: 0.6 });
    } else if (ev.kind === 'splash') {
      fx.burst(ev.x, ev.y, { count: 9, color: '#7dd3fc', speedMin: 40, speedMax: 145, sizeMin: 3, sizeMax: 6, lifeSec: 0.42, shape: 'square', gravity: 280 });
    } else if (ev.kind === 'bank') {
      frame.juice.shake(0.22);
      fx.ring(ev.x, ev.y, { color: '#ffd15c', startRadius: 12, endRadius: 82, lineWidth: 4, lifeSec: 0.44 });
      fx.burst(ev.x, ev.y, { count: 18, color: '#ffd15c', speedMin: 70, speedMax: 220, sizeMin: 4, sizeMax: 7, lifeSec: 0.55, shape: 'square', gravity: 120 });
      emitPopup(frame.t('popupBanked', { pts: ev.amount }), ev.x, ev.y - 26, { color: '#ffd15c', fontSize: 20, lifeSec: 1.0 });
    } else if (ev.kind === 'intercept') {
      frame.juice.hitstop(32);
      frame.juice.shake(0.24);
      fx.ring(ev.x, ev.y, { color: '#38bdf8', startRadius: 10, endRadius: 62, lineWidth: 4, lifeSec: 0.34 });
      fx.burst(ev.x, ev.y, { count: 14, color: '#fb7185', speedMin: 80, speedMax: 230, sizeMin: 4, sizeMax: 7, lifeSec: 0.45, shape: 'spark', gravity: 100 });
      emitPopup(frame.t('popupIntercept', { pts: ev.points }), ev.x, ev.y - 20, { color: '#7dd3fc', fontSize: 18, lifeSec: 0.88 });
    } else if (ev.kind === 'playerHit') {
      frame.juice.hitstop(44);
      frame.juice.shake(0.42);
      if (!frame.reducedMotion) frame.juice.screenFlash(0xe63956, 0.24, 210);
      fx.burst(ev.x, ev.y, { count: 18, color: '#fb7185', speedMin: 80, speedMax: 240, sizeMin: 4, sizeMax: 7, lifeSec: 0.52, shape: 'square', gravity: 180 });
      const msg = ev.lostLoot > 0 ? frame.t('popupWardLost', { lost: ev.lostLoot }) : frame.t('popupWardShattered');
      emitPopup(msg, ev.x + 28, ev.y - 34, { color: '#fb7185', fontSize: 18, lifeSec: 0.98 });
    } else if (ev.kind === 'stageClear') {
      if (!frame.reducedMotion) frame.juice.screenFlash(0xffd15c, 0.16, 220);
      fx.ring(WORLD_W * 0.5, 248, { color: '#ffd15c', startRadius: 14, endRadius: 76, lineWidth: 4, lifeSec: 0.42 });
      const medalLabel = frame.t(`medal${ev.medal}`);
      emitPopup(frame.t('popupStageClear', { n: ev.stage, medal: medalLabel, bonus: ev.bonus }), WORLD_W * 0.5, 248, { color: '#ffd15c', fontSize: 22, lifeSec: 0.92, riseSpeed: 24 });
    } else if (ev.kind === 'bossReveal') {
      r.bossZoomTimer = 1.1;
      frame.juice.shake(0.28);
      emitPopup(frame.t('popupBossReveal'), WORLD_W * 0.58, 246, { color: '#5eead4', fontSize: 22, lifeSec: 1.05, riseSpeed: 24 });
    }
  }

  fx.step(dt);

  // Cinematic Dolly-Zoom camera (`cinematic-dolly-zoom`): subtle zoom on full draw & boss reveal
  if (r.bossZoomTimer > 0) r.bossZoomTimer = Math.max(0, r.bossZoomTimer - dt);
  const drawActive = w.archer.bowState === 'draw' || w.archer.bowState === 'fullDraw';
  const targetZoom = frame.reducedMotion
    ? 1
    : r.bossZoomTimer > 0
      ? 1.07
      : drawActive
        ? 1 + w.archer.drawCharge * 0.05
        : 1;
  const targetFx = r.bossZoomTimer > 0 ? WORLD_W * 0.56 : drawActive ? WORLD_W * 0.49 : WORLD_W * 0.5;
  const targetFy = r.bossZoomTimer > 0 ? WORLD_H * 0.48 : WORLD_H * 0.5;
  r.camZoom = damp(r.camZoom, targetZoom, 6, dt);
  r.camFocusX = damp(r.camFocusX, targetFx, 5, dt);
  r.camFocusY = damp(r.camFocusY, targetFy, 5, dt);

  stage.fitBounds({ minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H });
  stage.camera.zoom = r.camZoom;
  stage.camera.x = r.camFocusX;
  stage.camera.y = r.camFocusY;

  const c = stage.beginFrame(frame);
  stage.beginWorldSpace();

  // LAYERS 1, 2, 3: Twilight Sky & Beacon, Coastal Cliffs & Lighthouse, Torchlit Waves & Pier
  drawSkyAndBeaconLayer(c, stage, w, r.surfaceTile, stepTime);
  drawParallaxCoastLayer(c, stage, w, atlas, stepTime);
  drawOceanAndPierLayer(c, stage, w, atlas, stepTime);

  // LAYER 4: Handcrafted 8-bit Actors (Archer Rig, Targets, Boss, Arrows, Sea-Flares)
  stage.markLayer();

  // 4a. Targets & Boss
  const bankLabel = frame.t('bankLabel');
  const showPlaques = frame.mode === 'playing';
  for (const t of w.targets) {
    if (!t.alive) continue;
    drawTargetActor(c, t, atlas, stepTime, w.archer.x, w.archer.y, bankLabel, showPlaques);
    stage.recordCraftedDraw(t.kind === 'galleon' ? 12 : 6, true);
  }

  // 4b. Voyager Archer Hero Rig on the stone pier
  const a = w.archer;
  const archX = Math.round(a.x);
  const archY = Math.round(a.y);
  const archSp = drawActive ? atlas.archerDraw[a.stepFrame % 2]! : atlas.archerIdle[a.stepFrame % 2]!;
  // Contact shadow on oak pier deck
  c.fillStyle = 'rgba(11, 14, 28, 0.58)';
  c.fillRect(archX - 24, archY - 3, 48, 7);

  c.save();
  if (a.invulnSec > 0 && Math.floor(frame.time * 16) % 2 === 0) {
    c.globalAlpha = 0.45;
  }
  // Focus Breath subtle floating pixel wind-motes (no box around character!)
  if (a.focusActive) {
    for (let m = 0; m < 4; m++) {
      const ang = stepTime * 4.5 + m * (Math.PI * 0.5);
      const mx = Math.round(archX + Math.cos(ang) * 34);
      const my = Math.round(archY - 46 + Math.sin(ang) * 26);
      c.fillStyle = '#7dd3fc';
      c.fillRect(mx, my, 4, 4);
    }
  }
  c.drawImage(archSp, Math.round(archX - archSp.width * 0.5), Math.round(archY - archSp.height + 2));
  const recoilShift = a.recoilSec > 0 ? -4 : 0;
  drawArticulatedBow(
    c,
    archX + 10 + recoilShift,
    archY - 48,
    a.aimAngle,
    a.drawCharge,
    drawActive,
    a.focusActive,
  );
  c.restore();

  stage.recordFocalSubject(ARCHER_W, ARCHER_H, true);
  stage.recordCraftedDraw(10, true);

  // 4c. Flying Ember Arrows with ink-calligraphic taper trails
  for (const ar of w.arrows) {
    if (!ar.active) continue;
    if (ar.trail.length >= 2) {
      c.save();
      c.strokeStyle = ar.powered ? 'rgba(125, 211, 252, 0.75)' : 'rgba(255, 209, 92, 0.65)';
      c.lineWidth = ar.powered ? 4 : 3;
      c.beginPath();
      for (let ti = 0; ti < ar.trail.length; ti++) {
        const pt = ar.trail[ti]!;
        if (ti === 0) c.moveTo(pt.x, pt.y);
        else c.lineTo(pt.x, pt.y);
      }
      c.stroke();
      c.restore();
    }
    drawPixelArrow(c, ar.x, ar.y, ar.angle, ar.powered);
    stage.recordCraftedDraw(4, true);
  }

  // 4d. Hostile Sea-Flare Mortars arcing toward pier
  const flareFrame = Math.floor(stepTime * 10) % 2;
  for (const fl of w.flares) {
    if (!fl.active) continue;
    const sp = atlas.seaFlare[flareFrame]!;
    const fg = c.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, 34);
    fg.addColorStop(0, 'rgba(255, 73, 41, 0.45)');
    fg.addColorStop(1, 'rgba(255, 73, 41, 0)');
    c.fillStyle = fg;
    c.fillRect(Math.round(fl.x - 34), Math.round(fl.y - 34), 68, 68);
    c.drawImage(sp, Math.round(fl.x - sp.width * 0.5), Math.round(fl.y - sp.height * 0.5));
    stage.recordCraftedDraw(4, true);
  }

  // LAYER 5: Ink-Calligraphic Wind Ribbons, Fading Aim Sightline, Draw Tension Gauge, & FX
  stage.markLayer();

  // 5a. Animated calligraphic pixel wind ribbons streaming in live crosswind
  const windVel = w.wind.current * 1.45;
  const windDir = windVel >= 0 ? 1 : -1;
  const windMag = Math.max(24, Math.abs(windVel));
  for (const rb of r.windRibbons) {
    rb.x = (rb.x + windDir * windMag * rb.speed * dt + WORLD_W + 120) % (WORLD_W + 120) - 60;
    const waveY = Math.round(rb.y + Math.sin(stepTime * 3 + rb.x * 0.02) * 5);
    c.fillStyle = w.wind.telegraphSec > 0
      ? `rgba(255, 209, 92, ${(rb.alpha * 1.5).toFixed(3)})`
      : `rgba(125, 211, 252, ${rb.alpha.toFixed(3)})`;
    c.fillRect(Math.round(rb.x), waveY, rb.len, 3);
    c.fillRect(Math.round(rb.x + (windDir > 0 ? rb.len - 10 : 0)), waveY - 2, 10, 2);
  }

  // 5b. Fading dotted sightline preview + draw tension bar beside archer
  if (drawActive || w.arrows.length === 0) {
    const previewCharge = drawActive ? Math.max(0.45, a.drawCharge) : 0.72;
    const pts = sampleSightlinePreview(
      archX + 14,
      archY - 50,
      a.aimAngle,
      previewCharge,
      w.wind.current,
      a.focusActive,
    );
    for (let pi = 0; pi < pts.length; pi++) {
      const pt = pts[pi]!;
      const fade = (1 - pi / Math.max(1, pts.length)) * (drawActive ? 0.9 : 0.42);
      c.fillStyle = a.focusActive
        ? `rgba(125, 211, 252, ${fade.toFixed(3)})`
        : `rgba(255, 209, 92, ${fade.toFixed(3)})`;
      const sz = pi < 3 ? 5 : 4;
      c.fillRect(Math.round(pt.x - sz * 0.5), Math.round(pt.y - sz * 0.5), sz, sz);
    }
  }

  // Compact pixel tension bar next to archer while drawing (hidden on title screen)
  if (frame.mode === 'playing' && drawActive) {
    const bx = archX - 34;
    const by = archY - 104;
    c.fillStyle = '#0b0e1c';
    c.fillRect(bx - 2, by - 2, 72, 12);
    c.fillStyle = '#1e293b';
    c.fillRect(bx, by, 68, 8);
    const fillW = Math.round(68 * a.drawCharge);
    c.fillStyle = a.drawCharge >= 0.86 ? '#ffd15c' : '#38bdf8';
    c.fillRect(bx, by, fillW, 8);
  }

  // Wind-shift telegraph warning banner at upper cove sky (localized)
  if (frame.mode === 'playing' && w.wind.telegraphSec > 0) {
    const arrowTxt = w.wind.target >= 0 ? '>>>' : '<<<';
    const nextKt = Math.abs(Math.round(w.wind.target * 0.15));
    const gustTxt = frame.t('gustShift', { dir: arrowTxt, kt: nextKt });
    c.font = '800 15px "Courier New", Consolas, "PingFang SC", "Microsoft YaHei", monospace';
    const gw = Math.max(296, Math.ceil(c.measureText(gustTxt).width) + 36);
    c.fillStyle = 'rgba(11, 14, 28, 0.86)';
    c.fillRect(Math.round(WORLD_W * 0.5 - gw * 0.5), 84, gw, 32);
    c.strokeStyle = '#ffd15c';
    c.lineWidth = 2;
    c.strokeRect(Math.round(WORLD_W * 0.5 - gw * 0.5), 84, gw, 32);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffd15c';
    c.fillText(gustTxt, WORLD_W * 0.5, 100);
  }

  // Stage transition / title ribbon (only during active play, 100% localized)
  if (frame.mode === 'playing' && w.stageBannerSec > 0) {
    const alpha = clamp(w.stageBannerSec / 0.8, 0, 1);
    const locName =
      w.stage >= 1 && w.stage <= 5
        ? frame.t(`stage${w.stage}`)
        : w.bossActive
          ? frame.t('stageBoss', { n: w.stage })
          : frame.t('stageTempest', { n: w.stage });
    const bannerTxt = frame.t('stageBanner', { n: w.stage, name: locName });
    c.save();
    c.globalAlpha = alpha;
    c.font = '800 18px "Courier New", Consolas, "PingFang SC", "Microsoft YaHei", monospace';
    const bw = Math.max(380, Math.ceil(c.measureText(bannerTxt).width) + 44);
    c.fillStyle = 'rgba(11, 14, 28, 0.86)';
    c.fillRect(Math.round(WORLD_W * 0.5 - bw * 0.5), 124, bw, 42);
    c.strokeStyle = w.bossActive ? '#5eead4' : '#e6a02e';
    c.lineWidth = 3;
    c.strokeRect(Math.round(WORLD_W * 0.5 - bw * 0.5), 124, bw, 42);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = w.bossActive ? '#5eead4' : '#ffd15c';
    c.fillText(bannerTxt, WORLD_W * 0.5, 145);
    c.restore();
  }

  // Render pooled particle bursts, rings & popups
  fx.render(c);
  stage.recordCraftedDraw(8, true);

  stage.endFrame(frame);
}
