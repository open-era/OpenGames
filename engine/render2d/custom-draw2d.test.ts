import assert from 'node:assert/strict';
import test from 'node:test';

import { createJuice } from '../core/juice.ts';
import type { RenderFrameContext } from '../core/types.ts';
import { Stage2D, type CustomDraw2D } from './renderer2d.ts';

// A WebGL2 stand-in that records calls and tracks the state the 2D draw loop depends on, so the test can compare
// the state every engine draw call sees with and without a custom command in between.
interface DrawState { caps: string; blend: string; fb: unknown; viewport: string; mask: string }
interface Recorder { gl: WebGL2RenderingContext; log: string[]; draws: DrawState[]; names: Map<number, string> }

function recordingGl(): Recorder {
  const consts = new Map<string, number>();
  const names = new Map<number, string>();
  let next = 0x1000;
  const k = (name: string): number => {
    let v = consts.get(name);
    if (v === undefined) { v = next++; consts.set(name, v); names.set(v, name); }
    return v;
  };
  const caps = new Set<number>();
  let blend = '';
  let equation = 'FUNC_ADD';
  let drawFb: unknown = null;
  let viewport = '';
  let mask = 'true,true,true,true';
  const log: string[] = [];
  const draws: DrawState[] = [];
  const snapshot = (): DrawState => ({
    caps: [...caps].map((c) => names.get(c)).sort().join(','), blend: `${blend}:${equation}`, fb: drawFb, viewport, mask,
  });
  const fn = (name: string, args: readonly unknown[]): unknown => {
    log.push(name);
    switch (name) {
      case 'enable': caps.add(args[0] as number); return undefined;
      case 'disable': caps.delete(args[0] as number); return undefined;
      case 'blendFunc': blend = `${names.get(args[0] as number)}/${names.get(args[1] as number)}`; return undefined;
      case 'blendEquation': equation = names.get(args[0] as number) ?? ''; return undefined;
      case 'bindFramebuffer': if (args[0] !== k('READ_FRAMEBUFFER')) drawFb = args[1]; return undefined;
      case 'viewport': viewport = args.join(','); return undefined;
      case 'colorMask': mask = args.join(','); return undefined;
      case 'drawArrays': case 'drawArraysInstanced': draws.push(snapshot()); return undefined;
      case 'getShaderParameter': case 'getProgramParameter': return true;
      case 'checkFramebufferStatus': return k('FRAMEBUFFER_COMPLETE');
      case 'getExtension': return null;
      default: return name.startsWith('create') || name === 'getUniformLocation' ? { id: next++ } : null;
    }
  };
  const gl = new Proxy({}, {
    get: (_t, prop) => (typeof prop !== 'string' ? undefined : /^[A-Z0-9_]+$/.test(prop) ? k(prop) : (...args: unknown[]) => fn(prop, args)),
  }) as unknown as WebGL2RenderingContext;
  return { gl, log, draws, names };
}

function fakeCanvas(): HTMLCanvasElement {
  return { width: 0, height: 0, clientWidth: 640, clientHeight: 360, addEventListener() {}, removeEventListener() {}, getContext: () => null } as unknown as HTMLCanvasElement;
}

function frameContext(juice = createJuice({ seed: 7 })): RenderFrameContext {
  const canvas = fakeCanvas();
  return {
    canvas, overlayCanvas: canvas, width: 640, height: 360, dpr: 1, alpha: 1, time: 0, realTime: 0, mode: 'playing',
    preset: 'neon-cyber', quality: 'high', reducedMotion: false, hudVisible: true, juice, lang: 'en', t: (key) => key,
  };
}

function stageWith(rec: Recorder): Stage2D {
  const stage = new Stage2D(rec.gl, fakeCanvas(), fakeCanvas(), { viewport: { width: 640, height: 360 } });
  stage.camera.x = 300; stage.camera.y = 150; stage.camera.width = 320; stage.camera.height = 180; stage.camera.zoom = 1.25;
  return stage;
}

test('drawCustom runs in draw order, before the post chain, with the world-to-clip matrix of the SDF shader', () => {
  const rec = recordingGl();
  const stage = stageWith(rec);
  const juice = createJuice({ seed: 7 });
  juice.shake(1);
  juice.stepVisuals(0.1);
  const frame = frameContext(juice);
  stage.beginFrame(frame);
  stage.drawCircle(100, 100, 10, 0xff0000);
  const seen: { d: CustomDraw2D | null; drawsBefore: number } = { d: null, drawsBefore: -1 };
  stage.drawCustom((d) => { seen.d = d; seen.drawsBefore = rec.draws.length; rec.log.push('<custom>'); });
  stage.drawRect(200, 100, 10, 10, 0x00ff00);
  stage.endFrame(frame);

  const d = seen.d;
  assert.ok(d, 'custom command ran');
  // Backdrop and the circle were drawn before it; the rect, the bloom passes and the composite after it.
  assert.equal(seen.drawsBefore, 2);
  const at = rec.log.indexOf('<custom>');
  const composite = rec.log.lastIndexOf('drawArrays');
  assert.ok(at > 0 && at < composite, 'custom command runs before the final composite');
  assert.equal(d.width, 640); assert.equal(d.height, 360); assert.equal(d.dpr, 1); assert.equal(d.scene, null);
  for (const [wx, wy] of [[300, 150], [100, 100], [517, -42]] as const) {
    const s = stage.worldToScreen(wx, wy);
    const m = d.viewProj;
    const cx = (m[0] ?? 0) * wx + (m[4] ?? 0) * wy + (m[12] ?? 0);
    const cy = (m[1] ?? 0) * wx + (m[5] ?? 0) * wy + (m[13] ?? 0);
    // The matrix is Float32Array, so allow float32 rounding (1e-5 of clip space is 0.003 px here).
    assert.ok(Math.abs(cx - ((2 * s.x) / 640 - 1)) < 1e-5, `clip x of (${wx}, ${wy})`);
    assert.ok(Math.abs(cy - (1 - (2 * s.y) / 360)) < 1e-5, `clip y of (${wx}, ${wy})`);
  }
});

test('engine draws after a custom command see the same GL state whatever the command did', () => {
  // A no-op command splits the SDF batch exactly as the hostile one does, so the two runs make the same draws.
  const run = (hostile: boolean): DrawState[] => {
    const rec = recordingGl();
    const stage = stageWith(rec);
    const frame = frameContext();
    stage.beginFrame(frame);
    stage.drawCircle(100, 100, 10, 0xff0000);
    stage.drawCustom(({ gl }) => {
      if (!hostile) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, 1, 1);
      gl.disable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE); gl.blendEquation(gl.FUNC_SUBTRACT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); gl.enable(gl.CULL_FACE); gl.enable(gl.STENCIL_TEST);
      gl.colorMask(false, false, false, false);
    });
    stage.drawRect(200, 100, 10, 10, 0x00ff00);
    stage.endFrame(frame);
    return rec.draws;
  };
  const clean = run(false);
  const hostile = run(true);
  assert.equal(hostile.length, clean.length);
  // Draw state is compared by value; framebuffer handles differ between the two runs, so compare their order.
  const fbOrder = (list: DrawState[]): number[] => {
    const fbs: unknown[] = [];
    return list.map((s) => { if (!fbs.includes(s.fb)) fbs.push(s.fb); return fbs.indexOf(s.fb); });
  };
  const values = (list: DrawState[]): string[] => list.map((s) => `${s.caps}|${s.blend}|${s.viewport}|${s.mask}`);
  assert.deepEqual(values(hostile), values(clean));
  assert.deepEqual(fbOrder(hostile), fbOrder(clean));
  // And the rect drawn after the command sees what the circle drawn before it saw.
  assert.equal(values(hostile)[2], values(hostile)[1]);
  assert.equal(fbOrder(hostile)[2], fbOrder(hostile)[1]);
});

test('drawCustom with scene: true hands over a copy of the scene drawn so far', () => {
  const rec = recordingGl();
  const stage = stageWith(rec);
  const frame = frameContext();
  stage.beginFrame(frame);
  stage.drawCircle(100, 100, 10, 0xff0000);
  const seen: { scene: WebGLTexture | null } = { scene: null };
  stage.drawCustom((d) => { seen.scene = d.scene; rec.log.push('<custom>'); }, { scene: true });
  stage.endFrame(frame);
  assert.ok(seen.scene !== null, 'scene texture given');
  const at = rec.log.indexOf('<custom>');
  const blit = rec.log.lastIndexOf('blitFramebuffer', at);
  assert.ok(blit > 0 && blit < at, 'the copy is made just before the command');
  stage.dispose();
});

test('scene copies are lazy, reused between draws, resized for DPR and released', () => {
  const rec = recordingGl();
  const stage = stageWith(rec);
  const frame = frameContext();
  const copies: (WebGLTexture | null)[] = [];
  const draw = (dpr: number, scene: boolean): void => {
    const f = { ...frame, dpr };
    stage.beginFrame(f);
    stage.drawCustom((d) => {
      copies.push(d.scene);
      assert.equal(d.dpr, dpr);
      assert.equal(d.width, frame.width * dpr);
      assert.equal(d.height, frame.height * dpr);
    }, { scene });
    stage.endFrame(f);
  };
  draw(1, false);
  draw(1, true);
  draw(1, true);
  draw(2, true);
  assert.equal(copies[0], null);
  assert.ok(copies[1] && copies[3]);
  assert.equal(copies[1], copies[2]);
  assert.notEqual(copies[1], copies[3]);
  assert.equal(rec.log.filter(name => name === 'blitFramebuffer').length, 3);
  stage.dispose();
  assert.equal(rec.log.filter(name => name === 'createFramebuffer').length,
    rec.log.filter(name => name === 'deleteFramebuffer').length);
});
