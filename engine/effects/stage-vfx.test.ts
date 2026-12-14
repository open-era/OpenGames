import assert from 'node:assert/strict';
import test from 'node:test';
import type { AudioDirectorInterface, RenderFrameContext } from '../core/types.ts';
import { createJuice } from '../core/juice.ts';
import { BINDINGS, createVfx, EFFECTS, pixel, StageVfx, type StageVfxOptions } from '../vfx.ts';
import { createOpenGamesBridge } from '../vfx/hosts/opengames2d.ts';
import { ParticleSystem2D } from '../render2d/particles2d.ts';
import { MARK_FLOATS } from '../vfx/core/glsl.ts';

function frame(time: number, override: Partial<RenderFrameContext> = {}): RenderFrameContext {
  return {
    canvas: {} as HTMLCanvasElement, overlayCanvas: {} as HTMLCanvasElement,
    runId: 1, seed: 91, time, realTime: time, juice: createJuice(), width: 640, height: 360, alpha: 1,
    dpr: 1, mode: 'playing', quality: 'high', preset: 'custom', reducedMotion: false, hudVisible: true,
    lang: 'en', t: key => key, ...override,
  };
}

function setup(opts: StageVfxOptions = {}) {
  const stats = { mounts: 0, draws: 0 };
  const fx = new StageVfx(options => {
    stats.mounts++;
    const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: true }));
    return Object.assign(host, { draw() { stats.draws++; } });
  }, { artStyle: 'pixel-16bit', vfxDensity: 'minimal-clean' }, opts);
  return { fx, stats };
}

function marks(fx: StageVfx): Float32Array {
  const { marks, markCount } = fx.player.frame();
  assert.ok(markCount > 0);
  return marks.slice(0, markCount * MARK_FLOATS);
}

test('OpenVFX is lazy, draws once per frame and uses the game clock and seed', () => {
  const { fx, stats } = setup();
  fx.beginFrame(frame(9));
  fx.draw();
  assert.equal(fx.active, 0);
  assert.equal(fx.stats, null);
  assert.equal(stats.mounts, 0);
  const hit = fx.cue('hit.heavy', { x: 30, y: 50 });
  assert.ok(hit.alive);
  assert.equal(fx.player.options.theme, pixel);
  assert.equal(fx.player.options.density, 0.45);
  assert.equal(fx.player.options.seed, 91);
  fx.draw();
  fx.draw();
  assert.equal(stats.draws, 1);
  fx.beginFrame(frame(9.08));
  const before = marks(fx);
  fx.beginFrame(frame(9.08, { mode: 'paused', realTime: 120 }));
  assert.deepEqual(marks(fx), before);
  fx.beginFrame(frame(9.08, { runId: 2 }));
  assert.equal(hit.alive, false);
  assert.equal(fx.active, 0);
  fx.beginFrame(frame(9, { runId: 2 }));
  fx.cue('hit.heavy', { x: 30, y: 50 });
  fx.beginFrame(frame(9.08, { runId: 2 }));
  assert.deepEqual(marks(fx), before);
  fx.beginFrame(frame(10, { runId: 2 }));
  assert.equal(fx.active, 0);
  assert.equal(stats.mounts, 2);
  fx.dispose();
});

test('OpenVFX bindings resolve and custom cues augment the defaults', () => {
  const warnings: string[] = [];
  const { fx } = setup({ events: { collect: { effect: 'pickup.coin' } }, on: { warn: m => warnings.push(m) } });
  fx.beginFrame(frame(0));
  const ids = new Set(EFFECTS.map(e => e.id));
  for (const [event, binding] of Object.entries(BINDINGS)) {
    assert.ok(ids.has(binding.effect), event);
    assert.ok(fx.cue(event).alive, event);
  }
  assert.ok(fx.cue('collect').alive);
  assert.deepEqual(warnings, []);
  assert.equal(fx.cue('unknown.event').alive, false);
  assert.equal(warnings.length, 1);
  fx.dispose();
});

test('OpenVFX releases grouped effects on reduced motion, clock rollback and disposal', () => {
  const { fx } = setup();
  fx.beginFrame(frame(2));
  const group = fx.compose([{ effect: 'weather.rain' }, { event: 'spawn.portal' }]);
  const chain = fx.sequence([{ event: 'hit.light' }, { event: 'pickup.coin' }]);
  assert.equal(fx.active, 3);
  fx.beginFrame(frame(2.02, { reducedMotion: true }));
  assert.equal(fx.active, 0);
  assert.equal(group.alive || chain.alive, false);
  assert.equal(fx.stats?.rebuilds, 1);
  assert.equal(fx.player.options.reducedMotion, true);
  assert.equal(fx.zoom, 1);
  const rain = fx.play('weather.rain');
  fx.beginFrame(frame(0));
  assert.equal(rain.alive, false);
  const portal = fx.cue('spawn.portal');
  fx.dispose();
  assert.equal(portal.alive, false);
  assert.equal(fx.active, 0);
});

test('OpenVFX routes audio and impact to the engine once and honors opt-outs', () => {
  const sounds: string[] = [];
  const audio: AudioDirectorInterface = {
    sfx(id) { sounds.push(id); }, setMusic() {}, stopMusic() {}, setVolumes() {}, unlock() {},
    getVolumes: () => ({ master: 1, music: 1, sfx: 1, muted: false }),
  };
  for (const enabled of [true, false]) {
    const { fx } = setup(enabled ? {} : { sound: false, feel: false });
    const juice = createJuice();
    fx.beginFrame(frame(0, { audio, juice }));
    fx.cue('hit.light');
    fx.beginFrame(frame(0.03, { audio, juice }));
    fx.beginFrame(frame(0.03, { audio, juice }));
    assert.equal(fx.stats?.engineSounds, enabled ? 1 : 0);
    assert.equal(fx.stats?.shakes, enabled ? 1 : 0);
    assert.equal(juice.consumeHitstop(1 / 60), enabled);
    fx.dispose();
  }
  assert.deepEqual(sounds, ['hit']);
});

test('legacy particle calls use OpenVFX without double stepping or leaking across runs', () => {
  const particles = new ParticleSystem2D(64);
  particles.beginFrame(frame(0));
  particles.burst('ring', 1, 2);
  particles.endFrame();
  particles.beginFrame(frame(0.35));
  particles.step(0.02);
  particles.endFrame();
  assert.equal(particles.activeCount, 1);
  particles.beginFrame(frame(0.71));
  particles.endFrame();
  assert.equal(particles.activeCount, 0);
  particles.burst('sparks', 0, 0, { count: 200 });
  assert.equal(particles.activeCount, particles.capacity);
  particles.beginFrame(frame(0.71, { runId: 2 }));
  assert.equal(particles.activeCount, 0);
});
