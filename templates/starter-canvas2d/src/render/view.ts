import { getArtStyleRecipe, type GameMeta, type RenderFrameContext } from '@engine';
import { bakeProceduralSurface, createStageCanvas2D, hexToCss, type StageCanvas2D } from '@engine/2d';
import {
  BOARD_H,
  BOARD_W,
  boardOrigin,
  TILE_STEP,
  type PointerBoardWorld,
  type PointerEvent,
} from '../sim/world.ts';

export interface PointerRenderer {
  readonly stage: StageCanvas2D;
  readonly bgTopCss: string;
  readonly bgBottomCss: string;
  readonly surfaceTile: HTMLCanvasElement | null;
}

const TILE_PALETTE = {
  1: { fill: '#d97706', rim: '#fde68a', deep: '#92400e', label: 'AMBER SEAL' },
  2: { fill: '#2f855a', rim: '#bbf7d0', deep: '#1c4532', label: 'BOTANICAL LEAF' },
  3: { fill: '#2b6cb0', rim: '#bfdbfe', deep: '#1e3a5f', label: 'COBALT CREST' },
} as const;

export function setupPointerRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): PointerRenderer | null {
  const art = getArtStyleRecipe(meta.artStyle);
  const useArt = Boolean(meta.artStyle && meta.artStyle !== 'custom');
  const bgTopCss = useArt ? hexToCss(art.palette2d.bgTop) : '#3e3326';
  const bgBottomCss = useArt ? hexToCss(art.palette2d.bgBottom) : '#17120d';
  const stage = createStageCanvas2D(canvas, overlay, meta, {
    viewWidth: BOARD_W,
    viewHeight: BOARD_H,
    clearColor: bgBottomCss,
    pixelArt: art.pixelArt,
    vfx: { unit: 35, sound: false },
  });
  if (!stage) return null;
  const surfaceTile = bakeProceduralSurface(art.surfaceKind, { width: 128, height: 128, seed: 42 });
  return { stage, bgTopCss, bgBottomCss, surfaceTile };
}

function drawRoundedRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawHandcraftedTile(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  kind: 1 | 2 | 3,
  selected: boolean,
  pulse: number,
): void {
  const p = TILE_PALETTE[kind];
  const half = size * 0.5;
  const s = 1 + pulse * 0.08;
  c.save();
  c.translate(cx, cy);
  c.scale(s, s);

  // Drop shadow
  c.fillStyle = 'rgba(20, 14, 8, 0.36)';
  drawRoundedRect(c, -half + 3, -half + 6, size, size, 12);
  c.fill();

  // Beveled ceramic body
  const grad = c.createLinearGradient(-half, -half, half, half);
  grad.addColorStop(0, p.rim);
  grad.addColorStop(0.28, p.fill);
  grad.addColorStop(1, p.deep);
  c.fillStyle = grad;
  drawRoundedRect(c, -half, -half, size, size, 12);
  c.fill();

  // Inner embossed medallion
  c.strokeStyle = selected ? '#fffbeb' : 'rgba(255, 251, 235, 0.42)';
  c.lineWidth = selected ? 3.2 : 1.5;
  drawRoundedRect(c, -half + 5, -half + 5, size - 10, size - 10, 8);
  c.stroke();

  // Distinct motif per tile kind (silhouette + color coding)
  c.fillStyle = '#fffbeb';
  c.beginPath();
  if (kind === 1) {
    c.moveTo(0, -14); c.lineTo(13, 0); c.lineTo(0, 14); c.lineTo(-13, 0); c.closePath();
  } else if (kind === 2) {
    c.ellipse(0, 0, 13, 8, -0.5, 0, Math.PI * 2);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const rx = Math.cos(a) * 12;
      const ry = Math.sin(a) * 12;
      if (i === 0) c.moveTo(rx, ry);
      else c.lineTo(rx, ry);
    }
    c.closePath();
  }
  c.fill();

  c.restore();
}

export function renderPointerBoard(
  w: PointerBoardWorld,
  frame: RenderFrameContext,
  r: PointerRenderer,
  events: readonly PointerEvent[],
): void {
  const stage = r.stage;
  stage.fitBounds({ minX: 0, maxX: BOARD_W, minY: 0, maxY: BOARD_H });
  const c = stage.beginFrame(frame);
  const origin = boardOrigin(w);

  for (const ev of events) {
    if (ev.kind === 'pick') {
      stage.vfx.cue('score.gain', {
        x: origin.x + (ev.col + 0.5) * TILE_STEP,
        y: origin.y + (ev.row + 0.5) * TILE_STEP,
        colors: '#fef3c7', text: `+${ev.points}`, params: { numberSize: 1.4 },
      });
    } else if (ev.kind === 'clear') {
      frame.juice.screenFlash(0xfde68a, 0.25, 220);
    }
  }

  // Layer 1: Art-directed studio tabletop gradient + cached procedural surface grain
  stage.markLayer();
  const bg = c.createRadialGradient(stage.width * 0.5, stage.height * 0.45, 40, stage.width * 0.5, stage.height * 0.5, stage.width * 0.72);
  bg.addColorStop(0, r.bgTopCss);
  bg.addColorStop(1, r.bgBottomCss);
  c.fillStyle = bg;
  c.fillRect(0, 0, stage.width, stage.height);
  if (r.surfaceTile) {
    const pat = c.createPattern(r.surfaceTile, 'repeat');
    if (pat) {
      c.save();
      c.globalAlpha = 0.14;
      c.fillStyle = pat;
      c.fillRect(0, 0, stage.width, stage.height);
      c.restore();
    }
  }
  stage.recordCraftedDraw(2, true);

  stage.beginWorldSpace();

  if (w.galleryMode) {
    // Layer 2: Studio mat + showcase pedestals
    stage.markLayer();
    const kinds: readonly (1 | 2 | 3)[] = [1, 2, 3];
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[i]!;
      const px = BOARD_W * (0.26 + i * 0.24);
      const py = BOARD_H * 0.52;
      c.fillStyle = 'rgba(245, 232, 208, 0.1)';
      drawRoundedRect(c, px - 86, py - 86, 172, 184, 18);
      c.fill();
      c.strokeStyle = 'rgba(245, 210, 145, 0.35)';
      c.lineWidth = 2;
      c.stroke();
      drawHandcraftedTile(c, px, py - 12, 92, k, i === 0, Math.sin(frame.time * 3 + i) * 0.08);
      stage.recordFocalSubject(92, 92, true);
      stage.recordCraftedDraw(4, true);
      c.fillStyle = '#f8f0dc';
      c.font = '700 15px Georgia, "PingFang SC", "Microsoft YaHei", serif';
      c.textAlign = 'center';
      c.fillText(TILE_PALETTE[k].label, px, py + 72);
    }
    stage.markLayer();
    stage.endFrame(frame);
    return;
  }

  // Layer 2: Handcrafted wooden board tray
  stage.markLayer();
  const trayW = w.cols * TILE_STEP + 32;
  const trayH = w.rows * TILE_STEP + 32;
  const trayGrad = c.createLinearGradient(origin.x - 16, origin.y - 16, origin.x + trayW, origin.y + trayH);
  trayGrad.addColorStop(0, '#5a432d');
  trayGrad.addColorStop(1, '#362619');
  c.fillStyle = trayGrad;
  drawRoundedRect(c, origin.x - 16, origin.y - 16, trayW, trayH, 20);
  c.fill();
  c.strokeStyle = 'rgba(253, 230, 138, 0.32)';
  c.lineWidth = 2.5;
  c.stroke();
  stage.recordCraftedDraw(3, true);

  // Layer 3: Tile pieces
  stage.markLayer();
  for (const t of w.tiles) {
    if (t.kind === 0) continue;
    const cx = origin.x + (t.col + 0.5) * TILE_STEP;
    const cy = origin.y + (t.row + 0.5) * TILE_STEP;
    const isSel = t.col === w.cursorCol && t.row === w.cursorRow;
    drawHandcraftedTile(c, cx, cy, TILE_STEP - 12, t.kind, isSel, t.pulse);
    stage.recordFocalSubject(TILE_STEP - 12, TILE_STEP - 12, true);
    stage.recordCraftedDraw(4, true);
  }

  // Layer 4: OpenVFX pickup rings and points, over the tiles.
  stage.markLayer();
  stage.vfx.draw();
  stage.endFrame(frame);
}
