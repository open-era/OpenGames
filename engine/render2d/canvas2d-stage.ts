/**
 * First-class DPR-scaled HTML5 Canvas2D Studio Stage (`createStageCanvas2D`).
 * Ideal for hand-painted watercolor/ink-wash games, crisp pixel art (`pixelArt: true`),
 * card/board/tabletop puzzles, vector/narrative UI games, and physics contraption builders
 * where custom 2D drawing beats forced HDR bloom shaders.
 */

import type { GameMeta, RenderFrameContext, VisualMetrics, WorldBounds } from '../core/types.ts';
import { hexToCss } from './palettes.ts';
import { StageVfx, type StageVfxOptions } from '../effects/stage-vfx.ts';
import { mountCanvasEffects } from '../effects/canvas.ts';

export interface StageCanvas2DOptions {
  readonly vfx?: StageVfxOptions;
  readonly pixelArt?: boolean;
  readonly viewWidth?: number;
  readonly viewHeight?: number;
  readonly clearColor?: string;
}

export interface CameraCanvas2D {
  x: number;
  y: number;
  zoom: number;
  width: number;
  height: number;
}

export class StageCanvas2D {
  readonly canvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly overlayCtx: CanvasRenderingContext2D | null;
  readonly camera: CameraCanvas2D;
  readonly vfx: StageVfx;
  pixelArt: boolean;
  clearColor: string;
  debugGrid = false;

  private cssW = 1280;
  private cssH = 720;
  private curDpr = 1;
  private shkX = 0;
  private shkY = 0;
  private shkA = 0;

  private depthLayers = 0;
  private focalSizePx = 0;
  private heroW = 0;
  private heroH = 0;
  private textureCount = 0;
  private craftedParts = 0;
  private rawPrimitives = 0;
  private drawCount = 0;
  private inWorldSpace = false;

  constructor(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    overlayCanvas: HTMLCanvasElement,
    meta?: Partial<GameMeta>,
    opts?: StageCanvas2DOptions,
  ) {
    this.ctx = ctx;
    this.canvas = canvas;
    this.overlayCanvas = overlayCanvas;
    this.overlayCtx = overlayCanvas.getContext('2d');
    this.pixelArt = Boolean(opts?.pixelArt);
    this.vfx = new StageVfx(options => mountCanvasEffects(this, options), meta, opts?.vfx);
    this.clearColor = opts?.clearColor ?? '#121826';
    const vw = opts?.viewWidth ?? meta?.viewport?.width ?? (canvas.clientWidth || canvas.width || 1280);
    const vh = opts?.viewHeight ?? meta?.viewport?.height ?? (canvas.clientHeight || canvas.height || 720);
    this.cssW = Math.max(1, vw);
    this.cssH = Math.max(1, vh);
    this.camera = { x: vw * 0.5, y: vh * 0.5, zoom: 1, width: vw, height: vh };
  }

  get scale(): number {
    const fit = Math.min(this.cssW / Math.max(1, this.camera.width), this.cssH / Math.max(1, this.camera.height));
    return Math.max(1e-4, fit * Math.max(0.02, this.camera.zoom * this.vfx.zoom));
  }

  get width(): number {
    return this.cssW;
  }

  get height(): number {
    return this.cssH;
  }

  fitBounds(bounds: WorldBounds, padding = 0): void {
    this.camera.x = (bounds.minX + bounds.maxX) * 0.5;
    this.camera.y = (bounds.minY + bounds.maxY) * 0.5;
    this.camera.width = Math.max(1, bounds.maxX - bounds.minX + padding * 2);
    this.camera.height = Math.max(1, bounds.maxY - bounds.minY + padding * 2);
    this.camera.zoom = 1;
  }

  worldToScreen(wx: number, wy: number): { readonly x: number; readonly y: number } {
    const sc = this.scale;
    const dx = (wx - (this.camera.x - this.shkX / sc)) * sc;
    const dy = (wy - (this.camera.y - this.shkY / sc)) * sc;
    const c = Math.cos(this.shkA);
    const s = Math.sin(this.shkA);
    return {
      x: this.cssW * 0.5 + (dx * c - dy * s),
      y: this.cssH * 0.5 + (dx * s + dy * c),
    };
  }

  screenToWorld(sx: number, sy: number): { readonly x: number; readonly y: number } {
    const sc = this.scale;
    const rx = sx - this.cssW * 0.5;
    const ry = sy - this.cssH * 0.5;
    const c = Math.cos(this.shkA);
    const s = Math.sin(this.shkA);
    return {
      x: this.camera.x - this.shkX / sc + (rx * c + ry * s) / sc,
      y: this.camera.y - this.shkY / sc + (-rx * s + ry * c) / sc,
    };
  }

  /** Record a visual composition layer (backdrop, board/terrain, shadows, pieces/actors, VFX). */
  markLayer(): void {
    this.depthLayers += 1;
  }

  /** Record a crafted visual element or sprite/pattern draw for VisualMetrics telemetry. */
  recordCraftedDraw(parts = 1, hasTextureOrPattern = false): void {
    this.craftedParts += Math.max(1, parts);
    this.drawCount += 1;
    if (hasTextureOrPattern) this.textureCount += 1;
  }

  /** Record the screen-space dimensions of the primary focal subject (hero, tile, card, tower, bridge). */
  recordFocalSubject(worldWidth: number, worldHeight: number, isWorldUnits = true): void {
    const mult = isWorldUnits ? this.scale : 1;
    const sw = Math.max(0, worldWidth * mult);
    const sh = Math.max(0, worldHeight * mult);
    if (sw > this.heroW) this.heroW = sw;
    if (sh > this.heroH) this.heroH = sh;
    const diag = Math.max(sw, sh);
    if (diag > this.focalSizePx) this.focalSizePx = diag;
  }

  setRawPrimitiveActors(count: number): void {
    this.rawPrimitives = Math.max(0, Math.trunc(count));
  }

  beginFrame(frame: RenderFrameContext): CanvasRenderingContext2D {
    this.cssW = Math.max(1, Math.floor(frame.width));
    this.cssH = Math.max(1, Math.floor(frame.height));
    this.curDpr = Math.min(frame.dpr || 1, 2);
    const fbW = Math.max(2, Math.round(this.cssW * this.curDpr));
    const fbH = Math.max(2, Math.round(this.cssH * this.curDpr));

    if (this.canvas.width !== fbW || this.canvas.height !== fbH) {
      this.canvas.width = fbW;
      this.canvas.height = fbH;
    }
    if (this.overlayCanvas.width !== fbW || this.overlayCanvas.height !== fbH) {
      this.overlayCanvas.width = fbW;
      this.overlayCanvas.height = fbH;
    }

    const shk = frame.juice.getShakeOffset();
    this.shkX = shk.x;
    this.shkY = shk.y;
    this.shkA = shk.angle;

    this.depthLayers = 0;
    this.focalSizePx = 0;
    this.heroW = 0;
    this.heroH = 0;
    this.textureCount = 0;
    this.craftedParts = 0;
    this.rawPrimitives = 0;
    this.drawCount = 0;
    this.inWorldSpace = false;
    this.vfx.beginFrame(frame);

    const c = this.ctx;
    c.setTransform(this.curDpr, 0, 0, this.curDpr, 0, 0);
    c.imageSmoothingEnabled = !this.pixelArt;
    c.fillStyle = this.clearColor;
    c.fillRect(0, 0, this.cssW, this.cssH);

    if (this.overlayCtx) {
      this.overlayCtx.setTransform(this.curDpr, 0, 0, this.curDpr, 0, 0);
      this.overlayCtx.clearRect(0, 0, this.cssW, this.cssH);
    }

    return c;
  }

  /** Enter world-space camera transform (`camera.x/y/zoom/width/height` + `juice` shake). */
  beginWorldSpace(): CanvasRenderingContext2D {
    const c = this.ctx;
    if (this.inWorldSpace) return c;
    this.inWorldSpace = true;
    const sc = this.scale;
    c.save();
    c.translate(this.cssW * 0.5, this.cssH * 0.5);
    if (this.shkA !== 0) c.rotate(this.shkA);
    c.scale(sc, sc);
    c.translate(-(this.camera.x - this.shkX / sc), -(this.camera.y - this.shkY / sc));
    return c;
  }

  /** Restore screen-space transform after `beginWorldSpace()`. */
  endWorldSpace(): void {
    if (!this.inWorldSpace) return;
    this.ctx.restore();
    this.inWorldSpace = false;
  }

  endFrame(frame: RenderFrameContext): void {
    this.vfx.draw();
    this.endWorldSpace();
    const fl = frame.juice.getScreenFlash();
    if (fl.alpha > 0.002) {
      this.ctx.save();
      this.ctx.setTransform(this.curDpr, 0, 0, this.curDpr, 0, 0);
      this.ctx.fillStyle = hexToCss(fl.colorHex, fl.alpha);
      this.ctx.fillRect(0, 0, this.cssW, this.cssH);
      this.ctx.restore();
    }
  }

  getVisualMetrics(): Partial<VisualMetrics> {
    return {
      backend: 'custom',
      heroScreenWidthPx: +this.heroW.toFixed(1),
      heroScreenHeightPx: +this.heroH.toFixed(1),
      heroScreenSizePx: +Math.max(this.heroW, this.heroH, this.focalSizePx).toFixed(1),
      focalSubjectSizePx: +this.focalSizePx.toFixed(1),
      boundTextures: this.textureCount,
      litMaterialsOrSubparts: this.craftedParts,
      rawPrimitiveActors: this.rawPrimitives,
      depthLayers: Math.max(1, this.depthLayers),
      trianglesOrInstances: this.drawCount,
      bloomThreshold: 1.0,
      bloomStrength: 0,
      debugGridActive: this.debugGrid,
    };
  }

  dispose(): void {
    this.vfx.dispose();
    this.endWorldSpace();
  }
}

export function createStageCanvas2D(
  canvas: HTMLCanvasElement,
  overlayCanvas: HTMLCanvasElement,
  meta?: Partial<GameMeta>,
  opts?: StageCanvas2DOptions,
): StageCanvas2D | null {
  const ctx = canvas.getContext('2d');
  return ctx ? new StageCanvas2D(ctx, canvas, overlayCanvas, meta, opts) : null;
}
