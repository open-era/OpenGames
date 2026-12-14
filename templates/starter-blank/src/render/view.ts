import { getArtStyleRecipe, type GameMeta, type RenderFrameContext } from '@engine';
import { bakeProceduralSurface, createStageCanvas2D, hexToCss, type StageCanvas2D } from '@engine/2d';
import { STAGE_H, STAGE_W, type BlankEvent, type BlankWorld } from '../sim/world.ts';

export interface BlankRenderer {
  readonly stage: StageCanvas2D;
  readonly bgTopCss: string;
  readonly bgBottomCss: string;
  readonly accentCss: string;
  readonly surfaceTile: HTMLCanvasElement | null;
}

export function setupBlankRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BlankRenderer | null {
  const art = getArtStyleRecipe(meta.artStyle);
  const useArt = Boolean(meta.artStyle && meta.artStyle !== 'custom');
  const bgTopCss = useArt ? hexToCss(art.palette2d.bgTop) : '#1e293b';
  const bgBottomCss = useArt ? hexToCss(art.palette2d.bgBottom) : '#0f172a';
  const accentCss = useArt ? hexToCss(art.palette2d.player) : '#38bdf8';
  const stage = createStageCanvas2D(canvas, overlay, meta, {
    viewWidth: STAGE_W,
    viewHeight: STAGE_H,
    clearColor: bgBottomCss,
    pixelArt: art.pixelArt,
    vfx: { sound: false },
  });
  if (!stage) return null;
  const surfaceTile = bakeProceduralSurface(art.surfaceKind, { width: 128, height: 128, seed: 42 });
  return { stage, bgTopCss, bgBottomCss, accentCss, surfaceTile };
}

export function renderBlankWorld(
  w: BlankWorld,
  frame: RenderFrameContext,
  r: BlankRenderer,
  events: readonly BlankEvent[],
): void {
  const stage = r.stage;
  stage.fitBounds({ minX: 0, maxX: STAGE_W, minY: 0, maxY: STAGE_H });
  const c = stage.beginFrame(frame);

  // Layer 1: Art-directed atmospheric studio backdrop + procedural surface grain
  stage.markLayer();
  const bg = c.createLinearGradient(0, 0, 0, stage.height);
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

  // Layer 2: Framed playfield mat
  stage.markLayer();
  const pad = 42;
  const mat = c.createLinearGradient(pad, pad, STAGE_W - pad, STAGE_H - pad);
  mat.addColorStop(0, '#273449');
  mat.addColorStop(1, '#1b2434');
  c.fillStyle = mat;
  c.fillRect(pad, pad, STAGE_W - pad * 2, STAGE_H - pad * 2);
  c.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  c.lineWidth = 2;
  c.strokeRect(pad, pad, STAGE_W - pad * 2, STAGE_H - pad * 2);
  stage.recordCraftedDraw(2, true);

  // Layer 3: Focal subject / gallery showcase piece
  stage.markLayer();
  const cx = w.galleryMode ? STAGE_W * 0.5 : w.focusX;
  const cy = w.galleryMode ? STAGE_H * 0.5 : w.focusY;
  for (const ev of events) {
    if (ev.kind === 'act') stage.vfx.cue('score.gain', { x: cx, y: cy, text: String(ev.score), colors: r.accentCss });
  }
  const radius = 44 + w.pulse * 8;
  const grad = c.createRadialGradient(cx - 12, cy - 12, 6, cx, cy, radius);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.45, r.accentCss);
  grad.addColorStop(1, '#0f172a');
  c.fillStyle = grad;
  c.beginPath();
  c.arc(cx, cy, radius, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#bae6fd';
  c.lineWidth = 2.5;
  c.stroke();
  stage.recordFocalSubject(radius * 2, radius * 2, true);
  stage.recordCraftedDraw(4, true);

  if (w.galleryMode) {
    c.fillStyle = '#e2e8f0';
    c.font = '700 16px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
    c.textAlign = 'center';
    c.fillText('CUSTOM ASSET SHOWCASE', cx, cy + radius + 30);
  }

  stage.endFrame(frame);
}
