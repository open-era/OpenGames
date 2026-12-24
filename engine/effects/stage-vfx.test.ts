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

test('OpenVFX defaults feel to false, routes audio and opt-in impact once, and honors opt-outs', () => {
  const sounds: string[] = [];
  const audio: AudioDirectorInterface = {
    sfx(id) { sounds.push(id); }, setMusic() {}, stopMusic() {}, setVolumes() {}, unlock() {},
    getVolumes: () => ({ master: 1, music: 1, sfx: 1, muted: false }),
  };

  // Default StageVfx has feel: false so OpenVFX never double-stacks camera juice on top of game frame.juice
  {
    const { fx } = setup();
    const juice = createJuice();
    fx.beginFrame(frame(0, { audio, juice }));
    fx.cue('hit.light');
    fx.beginFrame(frame(0.03, { audio, juice }));
    assert.equal(fx.stats?.engineSounds, 1);
    assert.equal(fx.stats?.shakes, 0);
    assert.equal(juice.consumeHitstop(1 / 60), false);
    fx.dispose();
  }

  sounds.length = 0;
  for (const enabled of [true, false]) {
    const { fx } = setup(enabled ? { feel: true } : { sound: false, feel: false });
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

test('OpenVFX bridge hardens opt-in feel with hitstop cooldown, 32ms cap, and rapid shake dampening', () => {
  const shakes: number[] = [];
  const hitstops: number[] = [];
  const mockJuice = {
    ...createJuice(),
    shake(t: number) { shakes.push(t); },
    hitstop(ms: number) { hitstops.push(ms); },
  };
  const heavyFeelEffect = {
    ...EFFECTS[0]!,
    id: 'test.heavy-feel',
    duration: 0.4,
    build(fx: Parameters<typeof EFFECTS[0]['build']>[0]) {
      fx.feel({ at: 0.01, shake: 0.5, hitstop: 80 });
    },
  };
  const { fx } = setup({ feel: true, sound: false, extraEffects: [heavyFeelEffect] });
  fx.beginFrame(frame(0, { juice: mockJuice }));
  fx.play('test.heavy-feel');
  fx.beginFrame(frame(0.02, { juice: mockJuice }));
  assert.equal(hitstops.length, 1);
  assert.equal(hitstops[0], 32); // capped at 32ms
  assert.equal(shakes.length, 1);
  assert.equal(shakes[0], 0.5);

  // Rapid second trigger at +0.04s: hitstop blocked by 0.35s cooldown, shake dampened within 0.08s
  fx.play('test.heavy-feel');
  fx.beginFrame(frame(0.06, { juice: mockJuice }));
  assert.equal(hitstops.length, 1);
  assert.equal(shakes.length, 2);
  assert.ok(shakes[1]! < shakes[0]! * 0.5, `expected rapid shake dampened, got ${shakes[1]} vs ${shakes[0]}`);

  // After >= 0.35s cooldown and >= 0.08s shake window, both fire at full (capped) strength again
  fx.beginFrame(frame(0.45, { juice: mockJuice }));
  fx.play('test.heavy-feel');
  fx.beginFrame(frame(0.48, { juice: mockJuice }));
  assert.equal(hitstops.length, 2);
  assert.equal(hitstops[1], 32);
  assert.equal(shakes.length, 3);
  assert.equal(shakes[2], 0.5);
  fx.dispose();
});

test('StageVfx.prewarm mounts silently off-screen before beginFrame, draws, clears instances, and keeps host alive', () => {
  const { fx, stats } = setup({ feel: true });
  fx.prewarm();
  assert.equal(stats.mounts, 1);
  assert.ok(stats.draws >= 1);
  assert.equal(fx.active, 0);
  assert.equal(fx.stats?.shakes, 0);
  assert.equal(fx.stats?.hitstopMs, 0);
  assert.equal(fx.stats?.engineSounds, 0);
  assert.equal(fx.stats?.synthSounds, 0);
  // First beginFrame reuses the prewarmed host instead of remounting
  fx.beginFrame(frame(0));
  assert.equal(stats.mounts, 1);
  fx.dispose();

  // Safe even when host draw throws (e.g. headless/no-canvas)
  const throwingFx = new StageVfx(options => {
    const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: true }));
    return Object.assign(host, { draw() { throw new Error('no canvas'); } });
  });
  assert.doesNotThrow(() => throwingFx.prewarm());
  assert.equal(throwingFx.active, 0);
  throwingFx.dispose();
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

test('StageVfx.showcase keeps one-shot and sustained gallery VFX alive at capture time and honors peakAgeSec', () => {
  const recorded: { effect: string | { id: string }; offset?: number }[] = [];
  const customEffect = { ...EFFECTS[0]!, id: 'custom.peak-test', duration: 1.0, peakAgeSec: 0.42 };
  const fx = new StageVfx(options => {
    const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: true }));
    const origPlay = host.play.bind(host);
    return Object.assign(host, {
      play(eff: Parameters<typeof host.play>[0], o?: Parameters<typeof host.play>[1]) {
        recorded.push({ effect: eff, offset: o?.offset });
        return origPlay(eff, o);
      },
      draw() {},
    });
  }, { artStyle: 'pixel-16bit' }, { extraEffects: [customEffect] });

  const items = [
    { effect: 'slash.arc', x: 100, y: 120, period: 0.4 },
    { effect: 'shield.bubble', x: 200, y: 120, sustained: true },
    { effect: 'custom.peak-test', x: 300, y: 120 },
  ];
  fx.beginFrame(frame(0));
  fx.showcase(items, 0);
  assert.equal(fx.active, 3);
  const peakCall = recorded.find(r => r.effect === 'custom.peak-test');
  assert.equal(peakCall?.offset, 0.42);
  fx.beginFrame(frame(0.5));
  fx.showcase(items, 0.5);
  assert.ok(fx.active >= 3);
  fx.dispose();
});

test('StageVfx.track starts, follows moveTo, stops, and clears across restarts and reduced motion', () => {
  const moves: { x: number; y: number; z: number | undefined }[] = [];
  let plays = 0;
  let stops = 0;
  const fx = new StageVfx(options => {
    const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: true }));
    const origPlay = host.play.bind(host);
    return Object.assign(host, {
      play(eff: Parameters<typeof host.play>[0], o?: Parameters<typeof host.play>[1]) {
        plays++;
        const h = origPlay(eff, o);
        const origMoveTo = h.moveTo.bind(h);
        const origStop = h.stop.bind(h);
        return {
          get id() { return h.id; },
          get alive() { return h.alive; },
          stop() { stops++; origStop(); },
          kill: () => h.kill(),
          moveTo(x: number, y: number, z?: number) { moves.push({ x, y, z }); origMoveTo(x, y, z); },
          aim: (x: number, y: number, z?: number) => h.aim(x, y, z),
          set: (n: string, v: number) => h.set(n, v),
          style: (c: Parameters<typeof h.style>[0]) => h.style(c),
        };
      },
      draw() {},
    });
  }, { artStyle: 'neon-cyber' });

  fx.beginFrame(frame(0));
  const h1 = fx.track('player-shield', 'shield.bubble', 10, 20, true, { z: 3, scale: 0.9 });
  assert.ok(h1?.alive);
  assert.equal(plays, 1);
  assert.equal(moves.length, 0);

  fx.beginFrame(frame(0.05));
  const h2 = fx.track('player-shield', 'shield.bubble', 42, 58, true, { z: 5 });
  assert.equal(h2, h1);
  assert.equal(plays, 1);
  assert.deepEqual(moves, [{ x: 42, y: 58, z: 5 }]);

  fx.beginFrame(frame(0.1));
  const stopped = fx.track('player-shield', 'shield.bubble', 42, 58, false);
  assert.equal(stopped, null);
  assert.equal(stops, 1);
  // Idempotent when already stopped.
  assert.equal(fx.track('player-shield', 'shield.bubble', 42, 58, false), null);
  assert.equal(stops, 1);

  // Re-activating starts a new handle; run restart clears it cleanly.
  fx.beginFrame(frame(0.15));
  const h3 = fx.track('player-shield', 'shield.bubble', 80, 90, true);
  assert.ok(h3?.alive);
  assert.notEqual(h3, h1);
  assert.equal(plays, 2);

  fx.beginFrame(frame(0.15, { runId: 2 }));
  assert.equal(h3.alive, false);
  const h4 = fx.track('player-shield', 'shield.bubble', 12, 16, true);
  assert.ok(h4?.alive);
  assert.equal(plays, 3);

  // Reduced-motion rebuild also clears tracked state so tracking re-spawns cleanly.
  fx.beginFrame(frame(0.2, { runId: 2, reducedMotion: true }));
  assert.equal(h4.alive, false);
  const h5 = fx.track('player-shield', 'shield.bubble', 14, 18, true);
  assert.ok(h5?.alive);
  assert.equal(plays, 4);
  fx.dispose();
});

test('StageVfx.popup throttles per targetKey, staggers overlapping popups, clamps minY, and falls back cleanly', () => {
  const calls: { effect: string | { id: string }; x?: number; y?: number; text?: string }[] = [];
  const makeFx = (opts: StageVfxOptions = {}) => new StageVfx(options => {
    const host = createOpenGamesBridge(options, o => createVfx({ ...o, yDown: true, sceneImage: true }));
    const origPlay = host.play.bind(host);
    return Object.assign(host, {
      play(eff: Parameters<typeof host.play>[0], o?: Parameters<typeof host.play>[1]) {
        calls.push({ effect: eff, x: o?.x, y: o?.y, text: o?.text });
        return origPlay(eff, o);
      },
      draw() {},
    });
  }, { artStyle: 'neon-cyber' }, opts);

  const fx = makeFx();
  fx.beginFrame(frame(1.0));
  const p1 = fx.popup('-25', 100, 100, { targetKey: 'enemy-1' });
  assert.ok(p1?.alive);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.effect, 'pickup.coin');
  assert.equal(calls[0]!.text, '-25');
  assert.equal(calls[0]!.x, 100);
  assert.equal(calls[0]!.y, 100);

  // Same targetKey within default 0.11s throttle is dropped.
  fx.beginFrame(frame(1.05));
  assert.equal(fx.popup('-25', 100, 100, { targetKey: 'enemy-1' }), null);
  assert.equal(calls.length, 1);

  // Different targetKey at same location succeeds and staggers away from p1.
  const p2 = fx.popup('-40', 100, 100, { targetKey: 'enemy-2' });
  assert.ok(p2?.alive);
  assert.equal(calls.length, 2);
  const d12 = Math.hypot((calls[1]!.x ?? 0) - 100, (calls[1]!.y ?? 0) - 100);
  assert.ok(d12 > 10, `expected staggered distance > 10, got ${d12}`);

  // After throttle window (0.11s), enemy-1 succeeds and staggers away from both p1 and p2.
  fx.beginFrame(frame(1.12));
  const p3 = fx.popup('+100', 100, 100, { targetKey: 'enemy-1' });
  assert.ok(p3?.alive);
  assert.equal(calls.length, 3);
  const d13 = Math.hypot((calls[2]!.x ?? 0) - 100, (calls[2]!.y ?? 0) - 100);
  const d23 = Math.hypot((calls[2]!.x ?? 0) - (calls[1]!.x ?? 0), (calls[2]!.y ?? 0) - (calls[1]!.y ?? 0));
  assert.ok(d13 > 10 && d23 > 10, `expected p3 distinct from p1/p2, got d13=${d13}, d23=${d23}`);

  // Clamps y to minY while still staggering horizontally.
  const p4 = fx.popup('CRIT!', 240, 20, { minY: 64 });
  const p5 = fx.popup('CRIT!', 240, 20, { minY: 64 });
  assert.ok(p4?.alive && p5?.alive);
  assert.equal(calls[3]!.y, 64);
  assert.ok((calls[4]!.y ?? 0) >= 64);
  assert.notEqual(calls[4]!.x, calls[3]!.x);

  // After > 0.45s anti-overlap window expires, popup lands cleanly at origin again.
  fx.beginFrame(frame(2.0));
  const p6 = fx.popup('-10', 100, 100, { targetKey: 'enemy-1' });
  assert.ok(p6?.alive);
  assert.equal(calls[5]!.x, 100);
  assert.equal(calls[5]!.y, 100);

  // Run restart clears throttle & recent popup history.
  fx.beginFrame(frame(2.02, { runId: 2 }));
  const p7 = fx.popup('-10', 100, 100, { targetKey: 'enemy-1' });
  assert.ok(p7?.alive);
  assert.equal(calls[6]!.x, 100);
  assert.equal(calls[6]!.y, 100);
  fx.dispose();

  // Automatically prefers 'text.damage-number' when installed.
  calls.length = 0;
  const dmgDef = { ...EFFECTS[0]!, id: 'text.damage-number' };
  const fxDmg = makeFx({ extraEffects: [dmgDef] });
  fxDmg.beginFrame(frame(0));
  assert.ok(fxDmg.popup('-99', 50, 60)?.alive);
  assert.equal(calls[0]!.effect, 'text.damage-number');
  fxDmg.dispose();
});
