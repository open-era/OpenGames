import type { GameMeta, RenderFrameContext, VisualMetrics, VisualPresetId, WorldBounds } from '../core/types.ts';
import { OverlayText2D } from './glyphs.ts';
import { VisualMetricsTracker2D } from './metrics2d.ts';
import { PALETTES_2D, getPalette2DForArtStyle, hexToRgba, lerpColorHex, writeHexRgba, type Palette2D } from './palettes.ts';
import { ParticleSystem2D } from './particles2d.ts';
import { StageVfx, type StageVfxOptions } from '../effects/stage-vfx.ts';
import { getRemoteOpenVfx } from '../effects/openvfx-api.ts';
import { mountOpenGames2D } from '../vfx/hosts/opengames2d.ts';
import { allocFbo2D, initGpu2D, type FboTarget2D, type GpuState2D } from './shaders2d.ts';
import {
  SpriteBatch2D,
  bakeProceduralAtlas2D,
  createTextureFromSource2D,
  type SpriteDrawOpts2D,
  type Texture2DHandle,
  type Texture2DOptions,
  type TextureSource2D,
} from './sprites2d.ts';
import { bakeTerrainTexture2D, type TerrainKind2D } from './terrain2d.ts';

export type Material2D = 'lit' | 'gouache' | 'gloss' | 'shadow' | 'emissive' | 'flat';

export interface Camera2D { x: number; y: number; zoom: number; width: number; height: number; }
export interface ShapeOpts2D {
  readonly mat?: Material2D; readonly glow?: number; readonly outline?: number;
  readonly outlineWidth?: number; readonly alpha?: number; readonly entityId?: string;
}
export interface RectOpts2D extends ShapeOpts2D {
  readonly radius?: number; readonly rotation?: number; readonly anchor?: 'center' | 'topLeft';
}
export interface PolyOpts2D extends ShapeOpts2D { readonly chevron?: boolean; }
export interface BeamOpts2D {
  readonly glow?: number; readonly alpha?: number; readonly core?: number; readonly mat?: Material2D;
}

/**
 * What a `drawCustom` callback receives. It runs inside `endFrame`, at its place in the draw order and before
 * bloom and tone mapping, with the scene target bound, the viewport set and premultiplied blending
 * (ONE, ONE_MINUS_SRC_ALPHA) on. Depth, stencil, scissor and culling are off. The stage restores those
 * settings, its viewport, colour mask, active texture unit and framebuffer. Restore any additional changes
 * in the callback and leave the stage's GL objects intact. The matrix and texture are borrowed for this call.
 */
export interface CustomDraw2D {
  readonly gl: WebGL2RenderingContext;
  /** Column-major 4x4 matrix from world units to clip space: camera, zoom and shake included, z ignored. */
  readonly viewProj: Float32Array;
  /** Scene target size in device pixels. */
  readonly width: number;
  readonly height: number;
  /** Device pixels per CSS pixel. */
  readonly dpr: number;
  /** CSS pixels per world unit (camera fit times zoom). */
  readonly scale: number;
  /** True when the scene target is RGBA16F, so values above 1 reach bloom and tone mapping. */
  readonly hdr: boolean;
  /** A copy of everything drawn before this command, for refraction and warps; null unless asked for. */
  readonly scene: WebGLTexture | null;
}
export type CustomDrawFn2D = (draw: CustomDraw2D) => void;
export interface CustomDrawOpts2D {
  /** Copy the scene drawn so far into a texture for this command (one blit). Default false. */
  readonly scene?: boolean;
}

const STRIDE = 16;
const MAT_ID: Readonly<Record<Material2D, number>> = { lit: 0, gouache: 1, gloss: 2, shadow: 3, emissive: 4, flat: 5 };

type DrawCmd2D =
  | { kind: 'sdf'; start: number; count: number }
  | { kind: 'sprite'; start: number; count: number; tex: Texture2DHandle }
  | { kind: 'custom'; fn: CustomDrawFn2D; scene: boolean };

export class Stage2D {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly isHdr: boolean;
  readonly camera: Camera2D;
  readonly vfx: StageVfx;
  private legacyParticles?: ParticleSystem2D;
  /** @deprecated Use vfx.play() or vfx.cue(). */
  get particles(): ParticleSystem2D {
    if (!this.legacyParticles) {
      this.legacyParticles = new ParticleSystem2D();
      if (this.frame) this.legacyParticles.beginFrame(this.frame);
    }
    return this.legacyParticles;
  }
  readonly text: OverlayText2D;
  readonly sprites: SpriteBatch2D;
  preset: VisualPresetId;
  debugGrid = false;
  gridAlphaScale = 0;

  private paletteOverrides: Partial<Palette2D> | null = null;
  private cachedPalette: Palette2D | null = null;
  private cachedPalettePreset: VisualPresetId | null = null;

  private readonly gpu: GpuState2D;
  private readonly textures = new Map<string, Texture2DHandle>();
  private readonly metrics = new VisualMetricsTracker2D();
  private readonly drawCmds: DrawCmd2D[] = [];
  private readonly tmpPt = { x: 0, y: 0 };
  private readonly tmpScale = { sx: 1, sy: 1 };
  private readonly tmpSpriteOpts: {
    u0?: number; v0?: number; u1?: number; v1?: number;
    rotation?: number; flipX?: boolean; flipY?: boolean;
    tint?: number; alpha?: number; glow?: number; lit?: number;
    anchor?: 'center' | 'topLeft'; entityId?: string;
  } = {};
  private readonly onContextLost = (e: Event): void => { e.preventDefault(); this.contextLost = true; };
  private readonly onContextRestored = (): void => { this.contextLost = false; };
  private contextLost = false;
  private cssW: number;
  private cssH: number;
  private fbW = 0; private fbH = 0;
  private shkX = 0; private shkY = 0; private shkA = 0;
  private lastReal = -1; private frameDt = 1 / 60;
  private frame: RenderFrameContext | null = null;
  private instCap = 4096;
  private instData = new Float32Array(4096 * STRIDE);
  private instCount = 0;
  private readonly customViewProj = new Float32Array(16);
  private sceneCopy: FboTarget2D | null = null;

  constructor(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement, meta?: Partial<GameMeta>, vfx?: StageVfxOptions) {
    this.gl = gl; this.canvas = canvas; this.overlayCanvas = overlayCanvas;
    this.preset = meta?.preset ?? 'neon-cyber';
    if (meta?.artStyle) this.paletteOverrides = getPalette2DForArtStyle(meta.artStyle, meta.lightingMood, meta.colorPaletteMood);
    else if (meta?.lightingMood || meta?.colorPaletteMood) this.paletteOverrides = getPalette2DForArtStyle(this.preset, meta.lightingMood, meta.colorPaletteMood);
    const vw = meta?.viewport?.width ?? (canvas.clientWidth || canvas.width || 1280);
    const vh = meta?.viewport?.height ?? (canvas.clientHeight || canvas.height || 720);
    this.cssW = vw; this.cssH = vh;
    this.camera = { x: vw * 0.5, y: vh * 0.5, zoom: 1, width: vw, height: vh };
    this.gpu = initGpu2D(gl, this.instData.byteLength, STRIDE * 4);
    this.isHdr = this.gpu.isHdr;
    this.sprites = new SpriteBatch2D(gl, 1024);
    this.vfx = new StageVfx(options => (getRemoteOpenVfx()?.mountOpenGames2D ?? mountOpenGames2D)(this, options), meta, vfx);
    this.text = new OverlayText2D(overlayCanvas, (wx, wy, out) => this.worldToScreen(wx, wy, out));
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  get palette(): Palette2D {
    const base = PALETTES_2D[this.preset] ?? PALETTES_2D['custom'];
    if (!this.paletteOverrides) return base;
    if (this.cachedPalette && this.cachedPalettePreset === this.preset) return this.cachedPalette;
    this.cachedPalettePreset = this.preset;
    this.cachedPalette = { ...base, ...this.paletteOverrides };
    return this.cachedPalette;
  }

  setPaletteOverrides(overrides: Partial<Palette2D> | null): void {
    this.paletteOverrides = overrides;
    this.cachedPalette = null;
  }

  private getScale(): number {
    const fit = Math.min(this.cssW / Math.max(1, this.camera.width), this.cssH / Math.max(1, this.camera.height));
    return Math.max(1e-4, fit * Math.max(0.02, this.camera.zoom * this.vfx.zoom));
  }

  fitBounds(bounds: WorldBounds, padding = 0): void {
    this.camera.x = (bounds.minX + bounds.maxX) * 0.5;
    this.camera.y = (bounds.minY + bounds.maxY) * 0.5;
    this.camera.width = Math.max(1, bounds.maxX - bounds.minX + padding * 2);
    this.camera.height = Math.max(1, bounds.maxY - bounds.minY + padding * 2);
    this.camera.zoom = 1;
  }

  worldToScreen(wx: number, wy: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
    const sc = this.getScale();
    const dx = (wx - (this.camera.x - this.shkX / sc)) * sc, dy = (wy - (this.camera.y - this.shkY / sc)) * sc;
    const c = Math.cos(this.shkA), s = Math.sin(this.shkA);
    out.x = this.cssW * 0.5 + (dx * c - dy * s);
    out.y = this.cssH * 0.5 + (dx * s + dy * c);
    return out;
  }

  screenToWorld(sx: number, sy: number, out: { x: number; y: number } = { x: 0, y: 0 }): { x: number; y: number } {
    const sc = this.getScale(), rx = sx - this.cssW * 0.5, ry = sy - this.cssH * 0.5;
    const c = Math.cos(this.shkA), s = Math.sin(this.shkA);
    out.x = this.camera.x - this.shkX / sc + (rx * c + ry * s) / sc;
    out.y = this.camera.y - this.shkY / sc + (-rx * s + ry * c) / sc;
    return out;
  }

  private registerTexture(handle: Texture2DHandle): Texture2DHandle {
    const prev = this.textures.get(handle.id);
    if (prev && prev.tex !== handle.tex) this.gl.deleteTexture(prev.tex);
    this.textures.set(handle.id, handle);
    return handle;
  }

  loadTexture(id: string, source: TextureSource2D, opts?: Texture2DOptions): Texture2DHandle {
    return this.registerTexture(createTextureFromSource2D(this.gl, id, source, opts));
  }

  bakeAtlas(id: string, w: number, h: number, painter: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, opts?: Texture2DOptions): Texture2DHandle {
    return this.registerTexture(bakeProceduralAtlas2D(this.gl, id, w, h, painter, opts));
  }

  bakeTerrain(kind: TerrainKind2D, w = 512, h = 512, seed = 1337): Texture2DHandle {
    return this.registerTexture(bakeTerrainTexture2D(this.gl, kind, w, h, seed));
  }

  markLayer(): void { this.metrics.markLayer(); }

  private trackEntity(entityId: string | undefined, cx: number, cy: number, bHw: number, bHh: number, rot: number, radial: boolean, kind: 'sprite' | Material2D): void {
    if (!entityId) return;
    let scx = 0, scy = 0, extX = 0, extY = 0;
    if (entityId === 'player') {
      const pt = this.worldToScreen(cx, cy, this.tmpPt), sc = this.getScale();
      scx = pt.x; scy = pt.y;
      if (radial) { extX = bHw * sc; extY = bHh * sc; }
      else {
        const ang = rot + this.shkA, ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang));
        extX = (ca * bHw + sa * bHh) * sc; extY = (sa * bHw + ca * bHh) * sc;
      }
    }
    this.metrics.recordEntity(entityId, scx, scy, extX, extY, kind);
  }

  private resizeFbos(fbW: number, fbH: number): void {
    if (fbW === this.fbW && fbH === this.fbH) return;
    this.fbW = fbW; this.fbH = fbH;
    this.canvas.width = fbW; this.canvas.height = fbH;
    const gl = this.gl, g = this.gpu;
    const swap = (old: FboTarget2D, w: number, h: number): FboTarget2D => {
      gl.deleteFramebuffer(old.fbo); gl.deleteTexture(old.tex);
      const next = allocFbo2D(gl, Math.max(2, w), Math.max(2, h), this.isHdr);
      if (!next) throw new Error('[Stage2D] Failed to resize FBO');
      return next;
    };
    g.sceneRt = swap(g.sceneRt, fbW, fbH);
    g.bloomARt = swap(g.bloomARt, fbW >> 1, fbH >> 1);
    g.bloomBRt = swap(g.bloomBRt, fbW >> 1, fbH >> 1);
  }

  beginFrame(frame: RenderFrameContext): void {
    this.frame = frame; this.preset = frame.preset;
    const dpr = Math.min(frame.dpr || (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2);
    this.cssW = Math.max(1, frame.width); this.cssH = Math.max(1, frame.height);
    this.resizeFbos(Math.max(2, Math.round(this.cssW * dpr)), Math.max(2, Math.round(this.cssH * dpr)));
    const rawDelta = this.lastReal >= 0 ? Math.max(0, frame.realTime - this.lastReal) : 1 / 60;
    if (rawDelta > 0.5) this.text.clearPopups();
    this.frameDt = Math.min(0.05, rawDelta);
    this.lastReal = frame.realTime;
    const shk = frame.juice.getShakeOffset();
    this.shkX = shk.x; this.shkY = shk.y; this.shkA = shk.angle;
    this.instCount = 0; this.drawCmds.length = 0;
    this.sprites.begin();
    this.metrics.resetFrame();
    this.vfx.beginFrame(frame);
    this.legacyParticles?.beginFrame(frame);
    this.text.beginFrame(this.cssW, this.cssH, dpr);
  }

  private push(x: number, y: number, rot: number, shape: number, hw: number, hh: number, p1: number, hex: number, opts?: ShapeOpts2D): void {
    const mat: Material2D = opts?.mat ?? 'lit';
    this.metrics.commitDraw(mat === 'lit' || mat === 'gouache' || mat === 'gloss');
    let col = mat === 'shadow' && hex === 0x000000 ? 0x02040a : hex;
    let glow = mat === 'shadow' ? 0 : Math.max(0, opts?.glow ?? 0);
    if (opts?.entityId && this.frame && mat !== 'shadow') {
      const m = this.frame.juice.getEntityModifier(opts.entityId);
      if (m.flashMix > 0.001) { col = lerpColorHex(col, m.flashColor, m.flashMix); glow += m.flashMix * 0.45; }
    }
    const bHw = shape === 1 ? hw + p1 : shape === 3 ? hw + hh : hw;
    const bHh = shape === 1 ? hw + p1 : shape === 0 || shape === 4 || shape === 5 ? hw : hh;
    this.trackEntity(opts?.entityId, x, y, bHw, bHh, rot, shape === 0 || shape === 1, mat);

    if (this.instCount >= this.instCap) {
      this.instCap *= 2;
      const grown = new Float32Array(this.instCap * STRIDE);
      grown.set(this.instData);
      this.instData = grown;
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.gpu.instBuf);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, this.instData.byteLength, this.gl.DYNAMIC_DRAW);
    }
    const idx = this.instCount, o = idx * STRIDE, d = this.instData;
    const alpha = Math.max(0, Math.min(1, opts?.alpha ?? (mat === 'shadow' ? 0.35 : 1)));
    const hdrGain = this.isHdr ? 1 + glow * 0.36 + (mat === 'emissive' ? 0.14 : 0) : 1 + Math.min(glow, 1) * 0.12;
    d[o] = x; d[o + 1] = y; d[o + 2] = rot; d[o + 3] = shape + (MAT_ID[mat] << 4);
    d[o + 4] = hw; d[o + 5] = hh; d[o + 6] = p1; d[o + 7] = glow;
    writeHexRgba(d, o + 8, col, alpha, hdrGain);
    const outW = (opts?.outline !== undefined || (opts?.outlineWidth ?? 0) > 0) ? (opts?.outlineWidth ?? 2) : 0;
    writeHexRgba(d, o + 12, opts?.outline ?? 0xffffff, outW, this.isHdr ? 1.08 : 1);
    this.instCount += 1;

    const tail = this.drawCmds[this.drawCmds.length - 1];
    if (tail && tail.kind === 'sdf') tail.count += 1;
    else this.drawCmds.push({ kind: 'sdf', start: idx, count: 1 });
  }

  private scaleOf(id?: string): { sx: number; sy: number } {
    if (!id || !this.frame) {
      this.tmpScale.sx = 1;
      this.tmpScale.sy = 1;
      return this.tmpScale;
    }
    const m = this.frame.juice.getEntityModifier(id);
    this.tmpScale.sx = m.scaleX;
    this.tmpScale.sy = m.scaleY;
    return this.tmpScale;
  }

  drawSprite(tex: Texture2DHandle, x: number, y: number, w: number, h: number, opts?: SpriteDrawOpts2D): void {
    this.metrics.commitDraw(true, tex.id);
    let sx = 1;
    let sy = 1;
    let tint = opts?.tint ?? 0xffffff;
    let glow = Math.max(0, opts?.glow ?? 0);
    if (opts?.entityId && this.frame) {
      const m = this.frame.juice.getEntityModifier(opts.entityId);
      sx = m.scaleX;
      sy = m.scaleY;
      if (m.flashMix > 0.001) { tint = lerpColorHex(tint, m.flashColor, m.flashMix); glow += m.flashMix * 0.45; }
    }
    const sw = w * sx, sh = h * sy;
    const cx = opts?.anchor === 'topLeft' ? x + sw * 0.5 : x, cy = opts?.anchor === 'topLeft' ? y + sh * 0.5 : y;
    this.trackEntity(opts?.entityId, cx, cy, sw * 0.5, sh * 0.5, opts?.rotation ?? 0, false, 'sprite');
    const so = this.tmpSpriteOpts;
    so.u0 = opts?.u0; so.v0 = opts?.v0; so.u1 = opts?.u1; so.v1 = opts?.v1;
    so.rotation = opts?.rotation; so.flipX = opts?.flipX; so.flipY = opts?.flipY;
    so.alpha = opts?.alpha; so.lit = opts?.lit; so.entityId = opts?.entityId;
    so.anchor = 'center'; so.tint = tint; so.glow = glow;
    const idx = this.sprites.pushInstance(tex, cx, cy, sw, sh, so);
    const tail = this.drawCmds[this.drawCmds.length - 1];
    if (tail?.kind === 'sprite' && tail.tex.tex === tex.tex) tail.count += 1;
    else this.drawCmds.push({ kind: 'sprite', start: idx, count: 1, tex });
  }

  drawCircle(x: number, y: number, radius: number, colorHex: number, opts?: ShapeOpts2D): void {
    const s = this.scaleOf(opts?.entityId);
    if (Math.abs(s.sx - 1) > 0.005 || Math.abs(s.sy - 1) > 0.005) {
      const hw = radius * s.sx, hh = radius * s.sy;
      this.push(x, y, 0, 2, hw, hh, Math.min(hw, hh), colorHex, opts);
    } else this.push(x, y, 0, 0, radius, radius, 0, colorHex, opts);
  }

  drawRing(x: number, y: number, radius: number, thickness: number, colorHex: number, opts?: ShapeOpts2D): void {
    const s = this.scaleOf(opts?.entityId);
    this.push(x, y, 0, 1, radius * ((s.sx + s.sy) * 0.5), radius, Math.max(0.5, thickness * 0.5), colorHex, opts);
  }

  drawRect(x: number, y: number, w: number, h: number, colorHex: number, opts?: RectOpts2D): void {
    const s = this.scaleOf(opts?.entityId);
    const cx = opts?.anchor === 'topLeft' ? x + w * 0.5 : x, cy = opts?.anchor === 'topLeft' ? y + h * 0.5 : y;
    this.push(cx, cy, opts?.rotation ?? 0, 2, w * 0.5 * s.sx, h * 0.5 * s.sy, opts?.radius ?? 0, colorHex, opts);
  }

  drawCapsule(x: number, y: number, length: number, radius: number, rotation: number, colorHex: number, opts?: ShapeOpts2D): void {
    const s = this.scaleOf(opts?.entityId), r = radius * s.sy;
    this.push(x, y, rotation, 3, Math.max(0, length * 0.5 * s.sx - r), r, 0, colorHex, opts);
  }

  drawPoly(x: number, y: number, radius: number, sides: number, rotation: number, colorHex: number, opts?: PolyOpts2D): void {
    const s = this.scaleOf(opts?.entityId), r = radius * ((s.sx + s.sy) * 0.5);
    this.push(x, y, rotation, sides <= 3 && (opts?.chevron ?? true) ? 4 : 5, r, r, Math.max(3, Math.round(sides)), colorHex, opts);
  }

  drawBeam(x1: number, y1: number, x2: number, y2: number, thickness: number, colorHex: number, opts?: BeamOpts2D): void {
    const dx = x2 - x1, dy = y2 - y1;
    this.push((x1 + x2) * 0.5, (y1 + y2) * 0.5, Math.atan2(dy, dx), 3, Math.hypot(dx, dy) * 0.5, Math.max(0.5, thickness * 0.5), opts?.core ?? 0.75, colorHex, { mat: opts?.mat ?? 'emissive', glow: opts?.glow ?? 0.9, alpha: opts?.alpha ?? 1 });
  }

  /**
   * Queue an outside renderer (for example OpenVFX effects) at this point of the draw order. `fn` runs in
   * `endFrame` with the scene target bound, before bloom and tone mapping; see `CustomDraw2D` for the contract.
   */
  drawCustom(fn: CustomDrawFn2D, opts?: CustomDrawOpts2D): void {
    this.drawCmds.push({ kind: 'custom', fn, scene: opts?.scene === true });
  }

  private runCustom(fn: CustomDrawFn2D, wantScene: boolean, camX: number, camY: number, sc: number): void {
    const gl = this.gl, g = this.gpu, m = this.customViewProj;
    // The same mapping as the SDF and sprite vertex shaders: world -> camera -> scale -> shake angle -> clip, y down.
    const c = Math.cos(this.shkA), s = Math.sin(this.shkA), kx = (2 * sc) / this.cssW, ky = (2 * sc) / this.cssH;
    m.fill(0);
    m[0] = c * kx; m[1] = -s * ky; m[4] = -s * kx; m[5] = -c * ky; m[15] = 1;
    m[12] = -(m[0] * camX + m[4] * camY); m[13] = -(m[1] * camX + m[5] * camY);
    let scene: WebGLTexture | null = null;
    if (wantScene) {
      const src = g.sceneRt;
      if (!this.sceneCopy || this.sceneCopy.w !== src.w || this.sceneCopy.h !== src.h) {
        if (this.sceneCopy) { gl.deleteFramebuffer(this.sceneCopy.fbo); gl.deleteTexture(this.sceneCopy.tex); }
        this.sceneCopy = allocFbo2D(gl, src.w, src.h, this.isHdr);
      }
      if (this.sceneCopy) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, src.fbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.sceneCopy.fbo);
        gl.blitFramebuffer(0, 0, src.w, src.h, 0, 0, src.w, src.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        scene = this.sceneCopy.tex;
      }
      // Allocation may have unbound the target, even when it failed.
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fbo);
    }
    const dpr = this.cssW > 0 ? g.sceneRt.w / this.cssW : 1;
    try {
      fn({ gl, viewProj: m, width: g.sceneRt.w, height: g.sceneRt.h, dpr, scale: sc, hdr: this.isHdr, scene });
    } finally {
      this.restoreDrawState();
    }
  }

  /** Reset (not query) the state the draw loop relies on, so a custom command cannot disturb later draws. */
  private restoreDrawState(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gpu.sceneRt.fbo);
    gl.viewport(0, 0, this.gpu.sceneRt.w, this.gpu.sceneRt.h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null);
  }

  getVisualMetrics(): Partial<VisualMetrics> {
    const cached = this.metrics.getLastSnapshot();
    if (cached) return cached;
    const pal = this.palette;
    const doBloom = this.frame ? this.frame.quality !== 'low' && pal.bloomIntensity > 0.001 : true;
    const gridOn = this.debugGrid || (this.gridAlphaScale > 0.01 && pal.gridAlpha > 0.01);
    return this.metrics.buildSnapshot(this.textures.keys(), this.instCount + this.sprites.count, pal, doBloom ? pal.bloomIntensity : 0, gridOn);
  }

  endFrame(frame: RenderFrameContext): void {
    const simStep = frame.mode === 'paused' ? 0 : this.frameDt;
    if (this.contextLost) {
      this.text.endFrame(simStep);
      this.frame = null;
      return;
    }
    this.legacyParticles?.endFrame();
    if (this.legacyParticles && !this.legacyParticles.wasDrawn() && this.legacyParticles.activeCount > 0) {
      this.markLayer();
      this.legacyParticles.draw(this);
    }
    this.vfx.draw();

    const gl = this.gl, g = this.gpu, pal = this.palette, sc = this.getScale();
    const camX = this.camera.x - this.shkX / sc, camY = this.camera.y - this.shkY / sc;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.sceneRt.fbo);
    gl.viewport(0, 0, g.sceneRt.w, g.sceneRt.h);
    gl.disable(gl.BLEND);

    const effGridAlpha = this.debugGrid
      ? Math.max(pal.gridAlpha, 0.24) * Math.max(this.gridAlphaScale, 1)
      : pal.gridAlpha * this.gridAlphaScale;
    gl.useProgram(g.pBack.program);
    const top = hexToRgba(pal.bgTop), bot = hexToRgba(pal.bgBottom);
    const grd = hexToRgba(pal.grid, effGridAlpha), acc = hexToRgba(pal.accent), uB = g.pBack.u;
    gl.uniform3f(uB['u_bgTop'] ?? null, top[0], top[1], top[2]);
    gl.uniform3f(uB['u_bgBottom'] ?? null, bot[0], bot[1], bot[2]);
    gl.uniform4f(uB['u_gridColor'] ?? null, grd[0], grd[1], grd[2], grd[3]);
    gl.uniform3f(uB['u_accent'] ?? null, acc[0], acc[1], acc[2]);
    gl.uniform2f(uB['u_camPos'] ?? null, camX, camY);
    gl.uniform2f(uB['u_screen'] ?? null, this.cssW, this.cssH);
    gl.uniform1f(uB['u_scale'] ?? null, sc);
    gl.uniform1f(uB['u_camAngle'] ?? null, this.shkA);
    gl.bindVertexArray(g.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (this.drawCmds.length > 0) {
      if (this.instCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, g.instBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData, 0, this.instCount * STRIDE);
      }
      this.sprites.upload();
      const uS = g.pSdf.u, strideBytes = STRIDE * 4;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const cmd of this.drawCmds) {
        if (cmd.kind === 'sdf') {
          const byteOffset = cmd.start * strideBytes;
          gl.useProgram(g.pSdf.program);
          gl.uniform2f(uS['u_camPos'] ?? null, camX, camY);
          gl.uniform2f(uS['u_screen'] ?? null, this.cssW, this.cssH);
          gl.uniform1f(uS['u_scale'] ?? null, sc);
          gl.uniform1f(uS['u_camAngle'] ?? null, this.shkA);
          gl.bindVertexArray(g.sdfVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, g.instBuf);
          for (let loc = 1; loc <= 4; loc += 1) {
            gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, strideBytes, byteOffset + (loc - 1) * 16);
          }
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cmd.count);
        } else if (cmd.kind === 'custom') {
          this.runCustom(cmd.fn, cmd.scene, camX, camY, sc);
        } else {
          this.sprites.drawRange(cmd.tex, cmd.start, cmd.count, camX, camY, this.cssW, this.cssH, sc, this.shkA, this.isHdr);
        }
      }
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }

    const doBloom = frame.quality !== 'low' && pal.bloomIntensity > 0.001;
    gl.bindVertexArray(g.quadVao);
    if (doBloom) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.bloomARt.fbo);
      gl.viewport(0, 0, g.bloomARt.w, g.bloomARt.h);
      gl.useProgram(g.pExt.program);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.sceneRt.tex);
      gl.uniform1i(g.pExt.u['u_tex'] ?? null, 0);
      gl.uniform1f(g.pExt.u['u_threshold'] ?? null, pal.bloomThreshold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.useProgram(g.pBlur.program);
      gl.uniform1i(g.pBlur.u['u_tex'] ?? null, 0);
      const passes = frame.quality === 'medium' ? 1 : 2, tx = 1 / g.bloomARt.w, ty = 1 / g.bloomARt.h;
      for (let p = 0; p < passes; p += 1) {
        const rad = p === 0 ? 1.0 : 2.0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, g.bloomBRt.fbo); gl.bindTexture(gl.TEXTURE_2D, g.bloomARt.tex);
        gl.uniform2f(g.pBlur.u['u_dir'] ?? null, tx * rad, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, g.bloomARt.fbo); gl.bindTexture(gl.TEXTURE_2D, g.bloomBRt.tex);
        gl.uniform2f(g.pBlur.u['u_dir'] ?? null, 0, ty * rad); gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    const bloomStrength = doBloom ? pal.bloomIntensity : 0;
    const uC = g.pComp.u, fl = frame.juice.getScreenFlash();
    const fc = hexToRgba(fl.colorHex, fl.alpha);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.fbW, this.fbH);
    gl.useProgram(g.pComp.program);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.sceneRt.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, g.bloomARt.tex);
    gl.uniform1i(uC['u_scene'] ?? null, 0); gl.uniform1i(uC['u_bloom'] ?? null, 1);
    gl.uniform1f(uC['u_bloomIntensity'] ?? null, bloomStrength);
    gl.uniform1f(uC['u_vignette'] ?? null, pal.vignette); gl.uniform1f(uC['u_scanlines'] ?? null, pal.scanlines);
    gl.uniform1f(uC['u_grain'] ?? null, pal.grain ?? 0); gl.uniform1f(uC['u_ditherSteps'] ?? null, pal.ditherSteps ?? 0);
    gl.uniform4f(uC['u_flash'] ?? null, fc[0], fc[1], fc[2], fc[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);

    const gridOn = this.debugGrid || (this.gridAlphaScale > 0.01 && pal.gridAlpha > 0.01);
    this.metrics.finalizeFrame(this.metrics.buildSnapshot(this.textures.keys(), this.instCount + this.sprites.count, pal, bloomStrength, gridOn));
    this.text.endFrame(simStep); this.frame = null;
  }

  dispose(): void {
    this.vfx.dispose();
    this.legacyParticles?.clear();
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    const gl = this.gl, g = this.gpu;
    for (const tex of this.textures.values()) gl.deleteTexture(tex.tex);
    this.textures.clear();
    this.sprites.dispose();
    for (const rt of [g.sceneRt, g.bloomARt, g.bloomBRt, this.sceneCopy]) { if (rt) { gl.deleteFramebuffer(rt.fbo); gl.deleteTexture(rt.tex); } }
    gl.deleteBuffer(g.quadBuf); gl.deleteBuffer(g.instBuf);
    gl.deleteVertexArray(g.quadVao); gl.deleteVertexArray(g.sdfVao);
    for (const p of [g.pBack, g.pSdf, g.pExt, g.pBlur, g.pComp]) gl.deleteProgram(p.program);
  }
}

export function createStage2D(canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement, meta?: Partial<GameMeta>, vfx?: StageVfxOptions): Stage2D | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  return gl ? new Stage2D(gl, canvas, overlayCanvas, meta, vfx) : null;
}
