/** Invoked inside Chromium by e2e-smoke. Read the actual drawing buffer before it is discarded. */
import type { RenderFrameContext } from '@engine';
import { createJuice } from '../../engine/core/juice.ts';
import { createStage2D, createStageCanvas2D } from '@engine/2d';
import { createStage3D, GlbInstanceGroup, type Stage3D } from '@engine/3d';
import { EFFECTS, glsl } from '@engine/vfx';
import { renderStarter3D, type StarterRenderer3D } from '../../templates/starter-3d/src/render/view.ts';
import { createInterceptorCraft3D } from '../../templates/starter-3d/src/render/actors.ts';

function changedPixels(a: Uint8Array, b: Uint8Array): number {
  if (a.length !== b.length) throw new Error('Unexpected resize');
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!) > 24) count++;
  }
  return count;
}

// Loading a custom model removes the original nozzle meshes while the craft is moving.
function probeStarterTrails(stage: Stage3D, frame: RenderFrameContext): void {
  const craft = createInterceptorCraft3D();
  stage.scene.add(craft.group);
  const renderer: StarterRenderer3D = {
    stage, craft, trailHex: 0x38bdf8, trailScale: 1, orbMeshes: new Map(), hazardMeshes: new Map(),
  };
  for (let i = 0; i <= 4; i++) {
    if (i === 1) craft.setModel(new GlbInstanceGroup([]));
    renderStarter3D({
      px: 4 + i / 2, pz: 4 + i / 4, vx: 0, vz: 0, yaw: 0, hp: 3, maxHp: 3, score: 0, wave: 1,
      boostCooldown: 0, invuln: 0, galleryScene: null, orbs: [], hazards: [],
    }, { ...frame, time: frame.time + i / 20 }, renderer, []);
  }
  const { vertCount, verts } = stage.vfx.player.frame();
  const x = [], z = [];
  for (let i = 0; i < vertCount * glsl.RIBBON_FLOATS; i += glsl.RIBBON_FLOATS) {
    x.push(verts[i]!);
    z.push(verts[i + 2]!);
  }
  if (stage.vfx.active !== 2 || !vertCount || Math.min(...x) < 3 || Math.min(...x) > 4 ||
      Math.max(...x) < 6 || Math.min(...z) < 5 || Math.max(...z) < 6) {
    throw new Error('OpenVFX trails lost the craft position or its movement history');
  }
}

export function run(mode: '2d' | 'canvas2d' | '3d') {
  const canvas = document.createElement('canvas');
  const overlay = document.createElement('canvas');
  const width = 400, height = 240;
  const meta = { mode, viewport: { width, height } };
  const vfx = { sound: false, feel: false, seed: 101 };
  const stage = mode === '3d' ? createStage3D(canvas, overlay, meta, vfx)
    : mode === '2d' ? createStage2D(canvas, overlay, meta, vfx)
    : createStageCanvas2D(canvas, overlay, meta, { vfx });
  if (!stage) throw new Error('Unable to create ' + mode);
  if ('scene' in stage) stage.setCameraLookAt({ x: 0, y: 0, z: 5 }, { x: 0, y: 0, z: 0 });
  const gl = 'gl' in stage ? stage.gl : 'renderer' in stage ? stage.renderer.getContext() : null;
  const center = mode === '3d' ? { x: 0, y: 0, z: 0 } : { x: width / 2, y: height / 2 };
  const juice = createJuice();
  const makeFrame = (time: number, options: Partial<RenderFrameContext>): RenderFrameContext => ({
    canvas, overlayCanvas: overlay, width, height, dpr: 1, alpha: 1, time, realTime: time,
    mode: 'playing', preset: 'neon-cyber', quality: 'low', reducedMotion: false, hudVisible: false,
    juice, runId: 1, lang: 'en', t: key => key, ...options,
  });
  const draw = (time: number, options: Partial<RenderFrameContext> = {}, play?: () => void) => {
    const frame = makeFrame(time, options);
    stage.beginFrame(frame);
    play?.();
    stage.endFrame(frame);
    if (!gl) return new Uint8Array(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(mode + ' WebGL error ' + error);
    return pixels;
  };

  const empty = draw(0);
  draw(0, {}, () => stage.vfx.cue('hit.crit', center));
  const hit = draw(0.055);
  const paused = draw(0.055, { mode: 'paused', realTime: 5 }, () => stage.vfx.draw());
  const restarted = draw(0.055, { runId: 2 });
  const changed = changedPixels(empty, hit);
  const frozen = changedPixels(hit, paused);
  const residue = changedPixels(empty, restarted);
  if (changed < 12 || frozen > 2 || residue > 2 || stage.vfx.active !== 0) {
    throw new Error(`${mode} changed=${changed} pause drift=${frozen} restart residue=${residue}`);
  }

  // Compile every installed effect, including scene sampling, lights and labels. Rebuild at high DPR.
  const resized = { runId: 2, dpr: 1.5, width: 320, height: 208 };
  draw(1, resized, () => {
    for (const effect of EFFECTS) stage.vfx.play(effect.id, { ...center, text: '+5' });
  });
  draw(1.12, resized);
  if ('scene' in stage && !stage.scene.getObjectByName('OpenVFX')) throw new Error('Missing OpenVFX group');
  draw(1.2, { ...resized, reducedMotion: true });
  if (stage.vfx.stats?.rebuilds !== 1 || stage.vfx.active) throw new Error('Reduced motion failed');
  if ('scene' in stage) probeStarterTrails(stage, makeFrame(2, { runId: 3 }));
  stage.dispose();
  if ('scene' in stage && stage.scene.getObjectByName('OpenVFX')) throw new Error('Leaked OpenVFX group');
  return { mode, changed, frozen, residue, effects: EFFECTS.length };
}
