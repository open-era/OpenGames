// Host for an OpenGames Canvas 2D game (StageCanvas2D). Effects are drawn with WebGL2 on a hidden canvas, then
// copied into the stage's 2D context at the point of the game's draw order where draw() is called; warps bend the
// stage's canvas as drawn up to that point. Positions are the stage's world units: the camera (position, zoom,
// shake) is read from the stage on every draw, so effects stay put in the world while the camera moves. That is
// why this is not hosts/canvas2d.ts, which draws in the canvas's CSS pixels. Clock, feel, sound, density and
// reduced motion are the shared bridge in opengames2d.ts.
//
//   import { mountOpenGamesCanvas } from '../../vfx/hosts/opengames-canvas.ts';
//   const fx = mountOpenGamesCanvas(stage, { theme: toon, effects: EFFECTS, events: BINDINGS, unit: 40,
//                                            density: getRuntimeVfxDensity(meta.vfxDensity) });
//   // in render(world, frame, r, events):
//   fx.update(frame);
//   const c = stage.beginFrame(frame);
//   for (const ev of events) if (ev.kind === 'match') fx.cue('pickup.coin', { x: ev.x, y: ev.y });
//   ...draw the board...
//   fx.draw();                                          // effects over the board, under the HUD
//   stage.endFrame(frame);
//
// `target`, what `follow()` returns, a `clip` box or circle and a `floor` are in the same world units, so a clip stays
// on the board while the camera moves. `fx.sequence`, `fx.compose` and `fx.preload` are the shared bridge's.
import { createVfx } from '../core/player.ts';
import { createGl2Renderer, createSceneTexture, hasWarp } from '../render/gl2/renderer.ts';
import type { Gl2Renderer } from '../render/gl2/renderer.ts';
import { createOpenGamesBridge } from './opengames2d.ts';
import type { OpenGamesBridge, OpenGamesOptions } from './opengames2d.ts';

/** The part of an OpenGames StageCanvas2D this host uses. */
export interface StageCanvas2DLike {
  readonly ctx: CanvasRenderingContext2D;
  readonly canvas: HTMLCanvasElement;
  /** CSS size of the stage. */
  readonly width: number;
  readonly height: number;
  /** World to CSS pixels, camera and shake included. */
  worldToScreen(wx: number, wy: number): { readonly x: number; readonly y: number };
}

export interface OpenGamesCanvasHost extends OpenGamesBridge {
  /** Copy this frame's effects into the stage's context now. Call between beginFrame and endFrame. */
  draw(): void;
  readonly renderer: Gl2Renderer;
}

export function mountOpenGamesCanvas(stage: StageCanvas2DLike, options: OpenGamesOptions): OpenGamesCanvasHost {
  const glCanvas = document.createElement('canvas');
  const gl = glCanvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('OpenVFX needs WebGL2, which this browser or device does not provide.');
  const renderer = createGl2Renderer(gl);
  const scene = createSceneTexture(gl);
  const viewProj = new Float32Array(16);
  const pan = (x: number, y: number): number => Math.max(-1, Math.min(1, (2 * stage.worldToScreen(x, y).x) / Math.max(1, stage.width) - 1)) * 0.7;
  const bridge = createOpenGamesBridge(options, (o) => createVfx({ ...o, yDown: true, sceneImage: true }), pan);

  /** World to clip space, read from the stage's own projection: it is affine, so three points give all of it. */
  const camera = (cssW: number, cssH: number): Float32Array => {
    const o = stage.worldToScreen(0, 0);
    const ax = stage.worldToScreen(1, 0);
    const ay = stage.worldToScreen(0, 1);
    viewProj.fill(0);
    viewProj[0] = (2 * (ax.x - o.x)) / cssW; viewProj[4] = (2 * (ay.x - o.x)) / cssW; viewProj[12] = (2 * o.x) / cssW - 1;
    viewProj[1] = (-2 * (ax.y - o.y)) / cssH; viewProj[5] = (-2 * (ay.y - o.y)) / cssH; viewProj[13] = 1 - (2 * o.y) / cssH;
    viewProj[15] = 1;
    return viewProj;
  };

  return {
    get vfx() { return bridge.vfx; },
    play: bridge.play,
    cue: bridge.cue,
    sequence: bridge.sequence,
    compose: bridge.compose,
    preload: bridge.preload,
    update: bridge.update,
    useAudio: bridge.useAudio,
    get zoom() { return bridge.zoom; },
    stats: bridge.stats,
    renderer,
    draw() {
      const vfx = bridge.vfx;
      if (vfx.active === 0) return;
      const frame = vfx.frame();
      if (frame.items.length === 0) return;
      const cssW = Math.max(1, stage.width);
      const cssH = Math.max(1, stage.height);
      const w = Math.max(1, stage.canvas.width);
      const h = Math.max(1, stage.canvas.height);
      if (glCanvas.width !== w) glCanvas.width = w;
      if (glCanvas.height !== h) glCanvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // A warp bends the game's picture: the stage's canvas as drawn so far, which holds no effects yet.
      const picture = hasWarp(frame) ? scene.upload(stage.canvas) : null;
      renderer.draw(frame, { viewProj: camera(cssW, cssH), width: w, height: h, pixelRatio: w / cssW, scene: picture });
      if (renderer.calls === 0) return;
      // A plain copy whatever the game left set on its context: transform, alpha, blend mode, filter and shadow.
      const ctx = stage.ctx;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.filter = 'none';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.shadowColor = 'rgba(0, 0, 0, 0)';
      ctx.drawImage(glCanvas, 0, 0);
      ctx.restore();
    },
    dispose() {
      bridge.dispose();
      renderer.dispose();
      scene.dispose();
    },
  };
}
