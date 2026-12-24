import assert from 'node:assert/strict';
import test from 'node:test';

import { assertFinite, guardEntity, OpenGamesDiagnosticError, validateCartridge } from './diagnostics.ts';
import { buildTextSnapshot, createHeadlessRunner, runHeadlessSimulation } from './harness-bridge.ts';
import { createJuice } from './juice.ts';
import { findPathGrid, findPathHex, bfsReachable } from './pathfinding.ts';
import { createDeck, draftWeightedUnique } from './deck.ts';
import { createFsm, easeInOutCubic, easeInQuad, easeOutBack, easeOutElastic, easeOutQuad, springStep } from './fsm.ts';
import { createActionBuffer } from './action-buffer.ts';
import { createHistoryStack } from './history.ts';
import { createInventory } from './inventory.ts';
import { createMulberry32, fbmTileable2D, hash2D, valueNoiseTileable2D, worleyTileable2D, wrapMod } from './noise.ts';
import { createTweenManager, EASINGS } from './tween.ts';
import { createDialogueRunner } from './dialogue.ts';
import { createTurnQueue } from './turn-queue.ts';
import { createBotInputAdapter } from '../input/input-manager.ts';
import { clamp, clamp01, clampByte, damp, dist2D, dist3D, lerp, normalizeSafe2D, normalizeSafe3D, smoothstep, wrapAngle } from './math.ts';
import { EventQueue, Pool } from './pool.ts';
import { ContentRegistry } from './registry.ts';
import { createRng } from './rng.ts';
import { createMetaSaveStore, createSaveStore, type StorageLike } from './save.ts';
import { SpatialHash2D, SpatialHash3D } from './spatial-hash.ts';
import type { GameCartridge } from './types.ts';

test('createRng is deterministic and noise2D stays in [-1, 1] without mutating stream', () => {
  const a = createRng(1337);
  const b = createRng(1337);
  const seqA = [a.next(), a.range(-5, 5), a.int(1, 10), a.angle(), a.sign()];
  const noiseSample = a.noise2D(3.25, -1.75);
  assert.ok(noiseSample >= -1 && noiseSample <= 1);
  assert.equal(noiseSample, b.noise2D(3.25, -1.75));
  const seqB = [b.next(), b.range(-5, 5), b.int(1, 10), b.angle(), b.sign()];
  assert.deepEqual(seqA, seqB);
  assert.equal(a.next(), b.next());

  const picked = a.weighted([
    { item: 'rare', weight: 0 },
    { item: 'common', weight: 10 },
  ]);
  assert.equal(picked, 'common');
  assert.equal(a.shuffle([1, 2, 3, 4]).length, 4);
});

test('math utilities and normalizeSafe2D/3D never emit NaN', () => {
  const zero2 = normalizeSafe2D(0, 0);
  assert.deepEqual(zero2, { x: 0, y: 0, len: 0 });
  assert.ok(!Number.isNaN(zero2.x) && !Number.isNaN(zero2.y));

  const zero3 = normalizeSafe3D(0, 0, 0);
  assert.deepEqual(zero3, { x: 0, y: 0, z: 0, len: 0 });

  const unit2 = normalizeSafe2D(3, 4);
  assert.equal(unit2.len, 5);
  assert.ok(Math.abs(unit2.x - 0.6) < 1e-9 && Math.abs(unit2.y - 0.8) < 1e-9);

  assert.equal(clamp(15, 0, 10), 10);
  assert.equal(clamp01(-0.5), 0);
  assert.equal(clamp01(0.42), 0.42);
  assert.equal(clamp01(1.8), 1);
  assert.equal(clampByte(-12), 0);
  assert.equal(clampByte(127.6), 128);
  assert.equal(clampByte(999), 255);
  assert.equal(lerp(10, 20, 0.5), 15);
  assert.ok(damp(0, 10, 8, 0.1) > 0);
  assert.equal(smoothstep(5, 5, 5), 1);
  assert.ok(Math.abs(wrapAngle(Math.PI * 3)) <= Math.PI);
  assert.equal(dist2D(0, 0, 3, 4), 5);
  assert.equal(dist3D(0, 0, 0, 2, 3, 6), 7);
});

test('diagnostics guardEntity and validateCartridge emit copy-pasteable suggestedFix', () => {
  assert.equal(assertFinite(42, 'speed'), 42);
  assert.throws(
    () => guardEntity({ id: 'hero', x: 10, y: 20, vx: Number.NaN }),
    (err: unknown) => {
      assert.ok(err instanceof OpenGamesDiagnosticError);
      assert.equal(err.entityId, 'hero');
      assert.equal(err.field, 'vx');
      assert.match(err.suggestedFix, /normalizeSafe2D/);
      assert.match(err.suggestedFix, /normalizeSafe3D/);
      assert.match(err.docRef, /docs\/API\.md/);
      assert.equal(err.toJSON().code, 'ENTITY_NON_FINITE_COORDINATE');
      return true;
    },
  );

  assert.throws(
    () => validateCartridge({ meta: { id: '', title: 'Bad', mode: '2d' } }),
    OpenGamesDiagnosticError,
  );
});

test('Pool, EventQueue, SpatialHash2D/3D, ContentRegistry, SaveStore, and Juice', () => {
  let allocations = 0;
  const pool = new Pool(4, () => {
    allocations += 1;
    return { id: allocations, ttl: 0 };
  });
  assert.equal(allocations, 4);
  const p1 = pool.acquire();
  const p2 = pool.acquire();
  p1.ttl = 0;
  p2.ttl = 5;
  pool.forEachActive((item) => {
    if (item.ttl <= 0) pool.release(item);
  });
  assert.equal(pool.activeCount, 1);
  assert.equal(allocations, 4);
  pool.releaseAll();
  assert.equal(pool.activeCount, 0);

  const eq = new EventQueue<string>();
  eq.emit('coin');
  eq.emit('jump');
  assert.deepEqual(eq.drain(), ['coin', 'jump']);
  assert.deepEqual(eq.drain(), []);

  const hash2 = new SpatialHash2D<string>(32);
  hash2.insert('boss', 30, 30, 12);
  assert.deepEqual(hash2.query(32, 32, 8), ['boss']);
  const hash3 = new SpatialHash3D<string>(32);
  hash3.insert('orb', 10, 10, 10, 25);
  assert.deepEqual(hash3.query(20, 20, 20, 5), ['orb']);

  const reg = new ContentRegistry<{ readonly id: string; readonly hp: number }>('enemy');
  reg.register({ id: 'slime', hp: 10 });
  assert.equal(reg.has('slime'), true);
  assert.equal(reg.get('slime').hp, 10);
  assert.equal(reg.all().length, 1);
  assert.throws(() => reg.register({ id: 'slime', hp: 20 }), OpenGamesDiagnosticError);
  assert.throws(() => reg.get('dragon'), OpenGamesDiagnosticError);

  const backing = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => { backing.set(k, v); },
    removeItem: (k) => { backing.delete(k); },
  };
  backing.set('demo.save.v1', '{corrupted-json');
  const saveV1 = createSaveStore({ gameId: 'demo', version: 1, defaults: { best: 0 }, storage: mockStorage });
  assert.deepEqual(saveV1.load(), { best: 0 });
  saveV1.save({ best: 99 });
  const saveV2 = createSaveStore({
    gameId: 'demo', version: 2, defaults: { best: 0, stars: 0 }, storage: mockStorage,
    migrate: (old) => ({ best: (old as { best: number }).best, stars: 3 }),
  });
  assert.deepEqual(saveV2.load(), { best: 99, stars: 3 });

  const juice = createJuice({ seed: 7 });
  juice.hitstop(30);
  assert.equal(juice.consumeHitstop(0.016), true);
  juice.shake(0.8);
  juice.flash('p1', 0xff0000, 100);
  juice.squash('p1', 1.3, 0.7, 100);
  juice.stepVisuals(0.016);
  const shake = juice.getShakeOffset();
  assert.ok(shake.x !== 0 || shake.y !== 0);
  assert.ok(juice.getEntityModifier('p1').flashMix > 0);
  const quietJuice = createJuice({ reducedMotion: true });
  quietJuice.shake(1);
  assert.deepEqual(quietJuice.getShakeOffset(), { x: 0, y: 0, angle: 0 });

  // Tone juiceScale scaling: calmer tones reduce shake amplitude proportionally
  const softJuice = createJuice({ seed: 7, scale: 0.65 });
  const punchyJuice = createJuice({ seed: 7, scale: 1.2 });
  softJuice.shake(0.8);
  punchyJuice.shake(0.8);
  softJuice.stepVisuals(0.016);
  punchyJuice.stepVisuals(0.016);
  const softMag = Math.hypot(softJuice.getShakeOffset().x, softJuice.getShakeOffset().y);
  const punchyMag = Math.hypot(punchyJuice.getShakeOffset().x, punchyJuice.getShakeOffset().y);
  assert.ok(softMag > 0 && punchyMag > softMag * 1.5, `Expected punchy shake (${punchyMag}) > soft (${softMag})`);

  // hitstopScale scaling, [0.25, 2.0] clamping, decoupling from shake scale, maxHitstopMs cap & cooldown
  const shortStop = createJuice({ hitstopScale: 0.1 }); // clamped to 0.25 -> 100ms becomes 25ms
  shortStop.hitstop(100);
  assert.equal(shortStop.consumeHitstop(0.03), true);
  assert.equal(shortStop.consumeHitstop(0.01), false);

  const cappedStop = createJuice({ hitstopScale: 5.0, scale: 2.0 }); // hitstopScale clamped to 2.0, decoupled from scale, capped at 55ms
  cappedStop.hitstop(50); // 50 * 2.0 = 100ms -> capped to 55ms
  assert.equal(cappedStop.consumeHitstop(0.04), true); // 15ms left
  assert.equal(cappedStop.consumeHitstop(0.02), true); // 0ms left
  assert.equal(cappedStop.consumeHitstop(0.01), false);
  // Rapid repeat within 0.28s cooldown is ignored
  cappedStop.stepVisuals(0.1);
  cappedStop.hitstop(40);
  assert.equal(cappedStop.consumeHitstop(0.016), false);
  // After >= 0.28s visualTimeSec, hitstop fires again
  cappedStop.stepVisuals(0.2);
  cappedStop.hitstop(40);
  assert.equal(cappedStop.consumeHitstop(0.016), true);
  // reset() clears cooldown immediately
  cappedStop.reset();
  cappedStop.hitstop(30);
  assert.equal(cappedStop.consumeHitstop(0.016), true);

  // Explicit maxHitstopMs override & hitstop decoupled from scale
  const highScaleJuice = createJuice({ scale: 2.0, hitstopScale: 1.0, maxHitstopMs: 120 });
  highScaleJuice.hitstop(30); // stays 30ms despite scale: 2.0
  assert.equal(highScaleJuice.consumeHitstop(0.035), true);
  assert.equal(highScaleJuice.consumeHitstop(0.01), false);

  // Soft-capped additive trauma, getTrauma(), faster decay (2.6/s), and scale: 0 honored
  const softTrauma = createJuice({ seed: 7 });
  softTrauma.shake(0.5);
  assert.equal(softTrauma.getTrauma?.(), 0.5);
  softTrauma.shake(0.5); // 0.5 + 0.5 * (1 - 0.5 * 0.55) = 0.8625 < 1.0
  assert.ok((softTrauma.getTrauma?.() ?? 0) > 0.85 && (softTrauma.getTrauma?.() ?? 0) < 0.88);
  softTrauma.stepVisuals(0.2); // decays by 2.6 * 0.2 = 0.52 -> ~0.3425
  assert.ok((softTrauma.getTrauma?.() ?? 1) < 0.4);
  const zeroScaleJuice = createJuice({ seed: 7, scale: 0 });
  zeroScaleJuice.shake(1);
  zeroScaleJuice.stepVisuals(0.016);
  assert.deepEqual(zeroScaleJuice.getShakeOffset(), { x: 0, y: 0, angle: 0 });
});

test('buildTextSnapshot produces 24x12 asciiMinimap, priority tokens, and warnings', () => {
  const snap = buildTextSnapshot({
    gameId: 'arena',
    tick: 10,
    time: 0.166,
    seed: 1,
    stuckTicks: 185,
    inspection: {
      score: 50,
      bounds: { minX: 0, maxX: 240, minY: 0, maxY: 120, plane: 'xy' },
      entities: [
        { id: 'wall', tag: 'solid', x: 15, y: 15 },
        { id: 'enemy', tag: 'enemy', x: 15, y: 15 },
        { id: 'p1', tag: 'player', x: 15, y: 15 },
        { id: 'goal', tag: 'goal', x: 235, y: 115 },
      ],
    },
  });

  assert.equal(snap.asciiMinimap.length, 12);
  for (const row of snap.asciiMinimap) {
    assert.equal(row.length, 24);
  }
  assert.equal(snap.asciiMinimap[1]![1], 'P');
  assert.equal(snap.asciiMinimap[11]![23], 'G');
  assert.ok(snap.warnings.includes('PLAYER_STUCK_180_TICKS'));
});

test('runHeadlessSimulation determinism: 60 steps matches 2 x 30 steps identically', () => {
  interface SimWorld {
    x: number;
    y: number;
    score: number;
  }
  const cart: GameCartridge<SimWorld, 'boost', string> = {
    meta: { id: 'det-sim', title: 'Det Sim', mode: '2d', tickRate: 60 },
    actions: { boost: { keys: ['Space'] } },
    createWorld: ({ rng }) => ({ x: rng.range(10, 50), y: 20, score: 0 }),
    botInput: (_w, out, { rng, tick }) => {
      out.setMove(rng.range(-1, 1), rng.range(-1, 1));
      if (tick % 10 === 0) out.tap('boost');
    },
    stepWorld: (w, input, ctx) => {
      const mult = input.pressed('boost') ? 4 : 1;
      w.x += (input.moveX * 60 * mult + ctx.rng.range(-2, 2)) * ctx.dt;
      w.y += input.moveY * 60 * ctx.dt;
      if (input.pressed('boost')) {
        w.score += 10;
        ctx.emit(`boost@${ctx.tick}`);
      }
    },
    inspect: (w) => ({
      score: w.score,
      bounds: { minX: -200, maxX: 200, minY: -200, maxY: 200 },
      entities: [{ id: 'p', tag: 'player', x: w.x, y: w.y }],
    }),
  };

  const full60 = runHeadlessSimulation(cart, { steps: 60, seed: 2026, useBot: true, fuzz: true });
  const splitRunner = createHeadlessRunner(cart, { seed: 2026, useBot: true, fuzz: true });
  splitRunner.stepTicks(30);
  splitRunner.stepTicks(30);
  const split60 = splitRunner.summary();

  assert.equal(full60.ticksRun, 60);
  assert.equal(full60.eventsCount, split60.eventsCount);
  assert.deepEqual(full60.finalSnapshot, split60.finalSnapshot);
});

test('Phase 1-2 primitives: pathfinding, deck, FSM/spring, turn-queue, and rich pointer/wheel input', () => {
  // Grid A* + BFS reachability
  const wall = new Set(['2,0', '2,1', '2,2']);
  const path = findPathGrid({ x: 0, y: 1 }, { x: 4, y: 1 }, { width: 5, height: 4, isWalkable: (x, y) => !wall.has(`${x},${y}`) });
  assert.ok(path !== null && path.length > 5);
  assert.deepEqual(path[0], { x: 0, y: 1 });
  assert.deepEqual(path[path.length - 1], { x: 4, y: 1 });
  const reach = bfsReachable({ x: 0, y: 0 }, 2, { width: 5, height: 5, isWalkable: () => true });
  assert.ok(reach.some((c) => c.x === 2 && c.y === 0) && !reach.some((c) => c.x === 3 && c.y === 0));

  // Hex A*
  const hexPath = findPathHex({ q: 0, r: 0 }, { q: 2, r: -1 }, {
    isWalkable: (q, r) => !(q === 1 && r === 0) && Math.abs(q) <= 3 && Math.abs(r) <= 3,
  });
  assert.ok(hexPath !== null && hexPath[0]!.q === 0 && hexPath[hexPath.length - 1]!.q === 2);

  // Deck + weighted unique draft
  const rng = createRng(99);
  const deck = createDeck(['strike', 'defend', 'spark', 'mend'], rng);
  assert.equal(deck.draw(3, rng).length, 3);
  deck.discardHand();
  assert.equal(deck.draw(3, rng).length, 3);
  assert.equal(deck.totalCount(), 4);
  const draft = draftWeightedUnique([{ item: 'a', weight: 3 }, { item: 'b', weight: 2 }, { item: 'c', weight: 1 }], 2, rng);
  assert.equal(draft.length, 2);
  assert.notEqual(draft[0], draft[1]);

  // FSM + easing + spring
  const fsm = createFsm<'idle' | 'windup' | 'strike'>('idle', {
    idle: { onStep: (_c, _dt, t) => (t >= 0.2 ? 'windup' : undefined) },
    windup: { onStep: (_c, _dt, t) => (t >= 0.5 ? 'strike' : undefined) },
  });
  fsm.step(0.25, undefined);
  assert.equal(fsm.state, 'windup');
  fsm.step(0.55, undefined);
  assert.equal(fsm.state, 'strike');
  assert.ok(easeOutBack(0.7) > 1);
  const sp = springStep({ value: 0, velocity: 0 }, 10, 0.016);
  assert.ok(sp.value > 0 && sp.velocity > 0);

  // TurnQueue
  const tq = createTurnQueue([{ id: 'fast', speed: 20 }, { id: 'slow', speed: 10 }]);
  const preview = tq.peekOrder(3);
  assert.deepEqual(preview, ['fast', 'fast', 'slow']);
  assert.equal(tq.nextTurn(), 'fast');
  assert.equal(tq.nextTurn(), 'fast');
  assert.equal(tq.nextTurn(), 'slow');

  // Rich pointer release, drag, secondary button, and wheel on bot input adapter
  const bot = createBotInputAdapter({ act: { keys: ['Space'] } });
  bot.beginTick();
  bot.setPointer(0, 0, true);
  bot.setSecondaryPointer?.(true);
  bot.setWheel?.(120);
  const s1 = bot.commitTick(1000, 500);
  assert.equal(s1.pointerPressed, true);
  assert.equal(s1.secondaryPressed, true);
  assert.equal(s1.wheelDelta, 120);
  assert.equal(s1.dragStartX, 500);

  bot.beginTick();
  bot.setPointer(0.5, 0, false);
  bot.setSecondaryPointer?.(false);
  const s2 = bot.commitTick(1000, 500);
  assert.equal(s2.pointerReleased, true);
  assert.equal(s2.secondaryReleased, true);
  assert.equal(s2.pointerDeltaX, 250);
  assert.equal(s2.wheelDelta, 0);
});

test('TweenManager and DialogueRunner operate deterministically with SaveStore snapshots', () => {
  // TweenManager: easing, delay, sequence, and cancel-by-tag
  const tweens = createTweenManager();
  let val = 0;
  let seqHits = 0;
  tweens.to(0, 100, 0.5, (v) => { val = v; }, { ease: 'cubicOut', tag: 'move' });
  tweens.sequence([
    { durationSec: 0.25, onComplete: () => { seqHits += 1; } },
    { from: 10, to: 20, durationSec: 0.25, onUpdate: (v) => { if (v >= 20) seqHits += 10; } },
  ], 'seq');
  assert.equal(tweens.activeCount, 3);
  tweens.step(0.25);
  assert.ok(val > 50 && val < 100);
  assert.equal(seqHits, 1);
  tweens.step(0.25);
  assert.equal(val, 100);
  assert.equal(seqHits, 11);
  assert.equal(tweens.activeCount, 0);
  assert.equal(EASINGS.bounceOut(1), 1);
  assert.equal(EASINGS.elasticOut(0), 0);
  tweens.delay(1, () => { seqHits += 99; }, 'cancel-me');
  tweens.cancel('cancel-me');
  tweens.step(2);
  assert.equal(seqHits, 11);

  // DialogueRunner: conditional choices, flag mutations, snapshot/restore
  const dlg = createDialogueRunner({
    start: 'intro',
    nodes: {
      intro: { id: 'intro', speaker: 'Archivist', text: 'Inspect the seal?', next: 'choice' },
      choice: {
        id: 'choice',
        speaker: 'Archivist',
        text: 'Choose your lead.',
        choices: [
          { label: 'Secret Key', next: 'secret', requireFlags: { hasKey: true } },
          { label: 'Inspect Ledger', next: 'ledger', setFlags: { inspected: true } },
        ],
      },
      ledger: { id: 'ledger', text: 'Found a hidden key.', onEnterFlags: { hasKey: true }, next: 'choice' },
      secret: { id: 'secret', text: 'Vault unlocked!', next: null },
    },
  });
  assert.equal(dlg.current()?.id, 'intro');
  dlg.advance();
  assert.equal(dlg.current()?.id, 'choice');
  assert.equal(dlg.availableChoices().length, 1);
  dlg.choose(0);
  assert.equal(dlg.current()?.id, 'ledger');
  assert.equal(dlg.getFlag('hasKey'), true);
  const snap = dlg.snapshot();
  dlg.advance();
  assert.equal(dlg.availableChoices().length, 2);
  dlg.choose(0);
  assert.equal(dlg.current()?.id, 'secret');
  dlg.advance();
  assert.equal(dlg.isEnded, true);
  dlg.restore(snap);
  assert.equal(dlg.current()?.id, 'ledger');
  assert.equal(dlg.isEnded, false);
});

test('noise.ts: deterministic Mulberry32, hash2D, and tileability at period wrap', () => {
  const r1 = createMulberry32(42);
  const r2 = createMulberry32(42);
  for (let i = 0; i < 8; i++) {
    const a = r1();
    const b = r2();
    assert.equal(a, b);
    assert.ok(a >= 0 && a < 1);
  }

  assert.equal(wrapMod(-1, 8), 7);
  assert.equal(wrapMod(9, 8), 1);
  assert.equal(wrapMod(0, 8), 0);

  const h = hash2D(3, -5, 1337);
  assert.equal(h, hash2D(3, -5, 1337));
  assert.ok(h >= 0 && h < 1);

  const period = 8;
  const x = 2.35;
  const y = 5.65;
  const vBase = valueNoiseTileable2D(x, y, period, 99);
  assert.ok(vBase >= 0 && vBase <= 1);
  assert.ok(Math.abs(vBase - valueNoiseTileable2D(x + period, y, period, 99)) < 1e-12);
  assert.ok(Math.abs(vBase - valueNoiseTileable2D(x, y + period, period, 99)) < 1e-12);
  assert.ok(Math.abs(vBase - valueNoiseTileable2D(x - period, y + period * 2, period, 99)) < 1e-12);

  const fBase = fbmTileable2D(x, y, period, 99, 4);
  assert.ok(fBase >= 0 && fBase <= 1);
  assert.ok(Math.abs(fBase - fbmTileable2D(x + period, y, period, 99, 4)) < 1e-12);
  assert.ok(Math.abs(fBase - fbmTileable2D(x, y + period, period, 99, 4)) < 1e-12);

  const wBase = worleyTileable2D(x, y, period, 99);
  const wWrap = worleyTileable2D(x + period, y + period, period, 99);
  assert.ok(wBase.f1 >= 0 && wBase.f2 >= wBase.f1);
  assert.ok(Math.abs(wBase.f1 - wWrap.f1) < 1e-12);
  assert.ok(Math.abs(wBase.f2 - wWrap.f2) < 1e-12);
  assert.equal(wBase.cellId, wWrap.cellId);

  // Delegated FSM easings match EASINGS exactly
  assert.equal(easeInQuad(0.5), EASINGS.quadIn(0.5));
  assert.equal(easeOutQuad(0.5), EASINGS.quadOut(0.5));
  assert.equal(easeInOutCubic(0.25), EASINGS.cubicInOut(0.25));
  assert.equal(easeOutBack(0.6), EASINGS.backOut(0.6));
  assert.equal(easeOutElastic(0.4), EASINGS.elasticOut(0.4));
});

test('createHistoryStack: push/undo/redo, maxDepth eviction, and snapshot isolation', () => {
  const initial = { pos: { x: 0, y: 0 }, tags: ['start'] };
  const hist = createHistoryStack(initial, { maxDepth: 3 });

  // Mutating input after init does not corrupt stack
  initial.pos.x = 999;
  initial.tags.push('mutated');
  assert.deepEqual(hist.current(), { pos: { x: 0, y: 0 }, tags: ['start'] });
  assert.equal(hist.canUndo(), false);
  assert.equal(hist.canRedo(), false);
  assert.equal(hist.depth(), 1);

  hist.push({ pos: { x: 1, y: 0 }, tags: ['a'] });
  hist.push({ pos: { x: 2, y: 0 }, tags: ['b'] });
  hist.push({ pos: { x: 3, y: 0 }, tags: ['c'] }); // evicts initial due to maxDepth=3
  assert.equal(hist.depth(), 3);

  const u1 = hist.undo();
  assert.deepEqual(u1, { pos: { x: 2, y: 0 }, tags: ['b'] });
  assert.equal(hist.canRedo(), true);
  // Mutating returned snapshot does not corrupt stored state
  if (u1) u1.pos.x = -50;
  assert.deepEqual(hist.current(), { pos: { x: 2, y: 0 }, tags: ['b'] });

  assert.deepEqual(hist.undo(), { pos: { x: 1, y: 0 }, tags: ['a'] });
  assert.equal(hist.canUndo(), false);
  assert.equal(hist.undo(), null);

  assert.deepEqual(hist.redo(), { pos: { x: 2, y: 0 }, tags: ['b'] });
  // Pushing after undo truncates redo branch
  hist.push({ pos: { x: 9, y: 9 }, tags: ['branch'] });
  assert.equal(hist.canRedo(), false);
  assert.equal(hist.redo(), null);
  assert.deepEqual(hist.current(), { pos: { x: 9, y: 9 }, tags: ['branch'] });

  hist.clear({ pos: { x: 5, y: 5 }, tags: ['reset'] });
  assert.equal(hist.depth(), 1);
  assert.equal(hist.canUndo(), false);
  assert.deepEqual(hist.current(), { pos: { x: 5, y: 5 }, tags: ['reset'] });
});

test('createInventory: stack caps, atomic spend/craft, and snapshot/restore', () => {
  const inv = createInventory({ maxStack: 10, initial: { wood: 8, ore: 3 } });
  assert.equal(inv.count('wood'), 8);
  assert.equal(inv.add('wood', 5), 2); // capped at maxStack=10
  assert.equal(inv.count('wood'), 10);
  assert.equal(inv.remove('wood', 4), 4);
  assert.equal(inv.count('wood'), 6);

  // Atomic spend: fails without mutating any stack when one resource is short
  assert.equal(inv.has({ wood: 5, ore: 4 }), false);
  assert.equal(inv.spend({ wood: 5, ore: 4 }), false);
  assert.equal(inv.count('wood'), 6);
  assert.equal(inv.count('ore'), 3);

  assert.equal(inv.spend({ wood: 2, ore: 1 }), true);
  assert.equal(inv.count('wood'), 4);
  assert.equal(inv.count('ore'), 2);

  // Atomic craft: succeeds when inputs & stack headroom are sufficient
  const pickaxeRecipe = { id: 'pickaxe', inputs: { wood: 2, ore: 2 }, outputs: { pickaxe: 1 } };
  assert.equal(inv.canCraft(pickaxeRecipe), true);
  assert.equal(inv.craft(pickaxeRecipe), true);
  assert.equal(inv.count('wood'), 2);
  assert.equal(inv.count('ore'), 0);
  assert.equal(inv.count('pickaxe'), 1);

  // Atomic craft refuses if output would exceed maxStack
  inv.add('plank', 9);
  const overflowRecipe = { inputs: { wood: 1 }, outputs: { plank: 2 } };
  assert.equal(inv.canCraft(overflowRecipe), false);
  assert.equal(inv.craft(overflowRecipe), false);
  assert.equal(inv.count('wood'), 2);

  const snap = inv.snapshot();
  assert.deepEqual(inv.entries(), [
    { id: 'pickaxe', qty: 1 },
    { id: 'plank', qty: 9 },
    { id: 'wood', qty: 2 },
  ]);
  inv.clear();
  assert.equal(inv.entries().length, 0);
  inv.restore(snap);
  assert.equal(inv.count('pickaxe'), 1);
  assert.equal(inv.count('plank'), 9);
  assert.equal(inv.count('wood'), 2);
});

test('createActionBuffer: input buffer, coyote/cooldown timers, and combo decay', () => {
  const ab = createActionBuffer();

  // Consumable buffer
  ab.buffer('jump', 0.15);
  assert.equal(ab.hasBuffered('jump'), true);
  ab.step(0.05);
  assert.equal(ab.consume('jump'), true);
  assert.equal(ab.hasBuffered('jump'), false);
  assert.equal(ab.consume('jump'), false);

  ab.buffer('dash', 0.1);
  ab.step(0.12);
  assert.equal(ab.hasBuffered('dash'), false);

  // Timers & cooldowns
  ab.setTimer('coyote', 0.12);
  assert.equal(ab.active('coyote'), true);
  assert.equal(ab.ready('coyote'), false);
  assert.ok(ab.remaining('coyote') > 0.1);
  ab.step(0.15);
  assert.equal(ab.active('coyote'), false);
  assert.equal(ab.ready('coyote'), true);

  assert.equal(ab.useCooldown('fireball', 0.5), true);
  assert.equal(ab.useCooldown('fireball', 0.5), false);
  ab.step(0.5);
  assert.equal(ab.useCooldown('fireball', 0.5), true);

  // Combo decay
  assert.equal(ab.hitCombo(1.0), 1);
  ab.step(0.6);
  assert.equal(ab.hitCombo(1.0), 2);
  assert.equal(ab.combo(), 2);
  assert.ok(ab.comboRemaining() > 0.9);
  ab.step(1.05);
  assert.equal(ab.combo(), 0);
  assert.equal(ab.comboRemaining(), 0);

  ab.hitCombo(2.0);
  ab.resetCombo();
  assert.equal(ab.combo(), 0);

  ab.buffer('attack', 0.2);
  ab.setTimer('invuln', 0.5);
  ab.hitCombo(2.0);
  ab.reset();
  assert.equal(ab.hasBuffered('attack'), false);
  assert.equal(ab.active('invuln'), false);
  assert.equal(ab.combo(), 0);

  // Default windowSec (0.12 fallback & custom defaultWindowSec option)
  ab.buffer('parry');
  ab.step(0.10);
  assert.equal(ab.hasBuffered('parry'), true);
  ab.step(0.03);
  assert.equal(ab.hasBuffered('parry'), false);

  const wideAb = createActionBuffer({ defaultWindowSec: 0.25 });
  wideAb.buffer('dodge');
  wideAb.step(0.20);
  assert.equal(wideAb.hasBuffered('dodge'), true);
  wideAb.step(0.06);
  assert.equal(wideAb.hasBuffered('dodge'), false);
});

test('createMetaSaveStore: canonical schema defaults and typed extra fields', () => {
  const mem = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => { mem.set(k, v); },
    removeItem: (k) => { mem.delete(k); },
  };

  const shop = createMetaSaveStore('meta-shop-game', 'meta-currency-shop', { musicVol: 0.8 }, { storage });
  const shopData = shop.load();
  assert.equal(shopData.schema, 'meta-currency-shop');
  assert.equal(shopData.bestScore, 0);
  assert.equal(shopData.currency, 0);
  assert.deepEqual(shopData.upgrades, {});
  assert.equal(shopData.musicVol, 0.8);

  shop.update((d) => ({ ...d, bestScore: 420, currency: 55, upgrades: { speed: 2 } }));
  assert.equal(shop.load().currency, 55);
  assert.equal(shop.load().upgrades?.speed, 2);

  assert.deepEqual(createMetaSaveStore('g1', 'star-rating-mastery', undefined, { storage }).load().stageStars, {});
  assert.deepEqual(createMetaSaveStore('g2', 'unlock-codex', undefined, { storage }).load().unlockedIds, []);
  assert.equal(createMetaSaveStore('g3', 'skill-tree-rpg', undefined, { storage }).load().level, 1);
  assert.deepEqual(createMetaSaveStore('g4', 'ability-gate-keys', undefined, { storage }).load().abilities, []);
  assert.deepEqual(createMetaSaveStore('g5', 'branching-endings', undefined, { storage }).load().endingsSeen, []);
  assert.equal(createMetaSaveStore('g6', 'prestige-reset', undefined, { storage }).load().prestigeMultiplier, 1);
  assert.equal(createMetaSaveStore('g7', 'score-only', undefined, { storage }).load().schema, 'score-only');
  assert.equal(createMetaSaveStore('g8', 'unknown-schema', undefined, { storage }).load().schema, 'custom');

  const daily = createMetaSaveStore('g9', 'daily-streak-calendar', undefined, { storage }).load();
  assert.deepEqual(
    { schema: daily.schema, cur: daily.currentStreak, best: daily.bestStreak, days: daily.completedDays, last: daily.lastCompletedDay },
    { schema: 'daily-streak-calendar', cur: 0, best: 0, days: [], last: null },
  );
  const town = createMetaSaveStore('g10', 'town-hub-rebuild', undefined, { storage }).load();
  assert.deepEqual(
    { schema: town.schema, tier: town.hubTier, b: town.buildings, r: town.resources, res: town.residents },
    { schema: 'town-hub-rebuild', tier: 1, b: {}, r: {}, res: [] },
  );
  const deck = createMetaSaveStore('g11', 'deck-relic-collection', undefined, { storage }).load();
  assert.deepEqual(
    { schema: deck.schema, c: deck.unlockedCards, rel: deck.unlockedRelics, d: deck.activeDeckIds, m: deck.masteryCounts },
    { schema: 'deck-relic-collection', c: [], rel: [], d: [], m: {} },
  );
  const ladder = createMetaSaveStore('g12', 'season-ladder-elo', undefined, { storage }).load();
  assert.deepEqual(
    { schema: ladder.schema, elo: ladder.elo, peak: ladder.peakElo, tier: ladder.rankTier, w: ladder.wins, l: ladder.losses },
    { schema: 'season-ladder-elo', elo: 1000, peak: 1000, tier: 'bronze', w: 0, l: 0 },
  );
  const museum = createMetaSaveStore('g13', 'museum-artifact-gallery', undefined, { storage }).load();
  assert.deepEqual([museum.schema, museum.artifacts, museum.wingsUnlocked, museum.exhibitionScore], ['museum-artifact-gallery', [], [], 0]);
  const grimoire = createMetaSaveStore('g14', 'recipe-grimoire-book', undefined, { storage }).load();
  assert.deepEqual([grimoire.schema, grimoire.discoveredRecipes, grimoire.recipeMastery, grimoire.ingredientsSeen], ['recipe-grimoire-book', [], {}, []]);
  const hangar = createMetaSaveStore('g15', 'fleet-garage-hangar', undefined, { storage }).load();
  assert.deepEqual([hangar.schema, hangar.ownedVessels, hangar.activeVesselId, hangar.loadouts, hangar.hangarSlots], ['fleet-garage-hangar', [], null, {}, 1]);
  const journal = createMetaSaveStore('g16', 'photo-field-journal', undefined, { storage }).load();
  assert.deepEqual([journal.schema, journal.photosTaken, journal.speciesCatalog, journal.albumScore], ['photo-field-journal', [], {}, 0]);
  const clueBoard = createMetaSaveStore('g17', 'knowledge-clue-board', undefined, { storage }).load();
  assert.deepEqual([clueBoard.schema, clueBoard.discoveredClues, clueBoard.solvedLoops, clueBoard.deductionLinks], ['knowledge-clue-board', [], [], {}]);
  const hall = createMetaSaveStore('g18', 'gladiator-hall-of-fame', undefined, { storage }).load();
  assert.deepEqual([hall.schema, hall.champions, hall.trophies, hall.seasonPrestige, hall.arenaRenown], ['gladiator-hall-of-fame', [], [], 0, 0]);
  const techTree = createMetaSaveStore('g19', 'blueprint-tech-tree', undefined, { storage }).load();
  assert.deepEqual([techTree.schema, techTree.unlockedBlueprints, techTree.techTiers, techTree.researchPoints], ['blueprint-tech-tree', [], {}, 0]);
  const clinic = createMetaSaveStore('g20', 'clinic-wing-expansion', undefined, { storage }).load();
  assert.deepEqual([clinic.schema, clinic.clinicWings, clinic.patientsCured, clinic.staffRoster, clinic.clinicReputation], ['clinic-wing-expansion', [], 0, {}, 0]);
  const forensics = createMetaSaveStore('g21', 'forensic-case-archive', undefined, { storage }).load();
  assert.deepEqual([forensics.schema, forensics.solvedCases, forensics.evidenceCatalog, forensics.labTools, forensics.detectiveRank], ['forensic-case-archive', [], [], {}, 1]);
  const vinyls = createMetaSaveStore('g22', 'record-crate-vinyls', undefined, { storage }).load();
  assert.deepEqual([vinyls.schema, vinyls.ownedVinyls, vinyls.setlistRatings, vinyls.venueUnlocks, vinyls.crowdFame], ['record-crate-vinyls', [], {}, [], 0]);
  const pantheon = createMetaSaveStore('g23', 'temple-relic-pantheon', undefined, { storage }).load();
  assert.deepEqual([pantheon.schema, pantheon.enshrinedRelics, pantheon.blessingRanks, pantheon.pantheonTiers, pantheon.devotionPoints], ['temple-relic-pantheon', [], {}, [], 0]);
  const dojo = createMetaSaveStore('g24', 'dojo-belt-mastery', undefined, { storage }).load();
  assert.deepEqual([dojo.schema, dojo.beltRank, dojo.katasMastered, dojo.sparRecord, dojo.dojoHonor], ['dojo-belt-mastery', 'white', [], {}, 0]);
  const lighthouse = createMetaSaveStore('g25', 'lighthouse-logbook', undefined, { storage }).load();
  assert.deepEqual([lighthouse.schema, lighthouse.loggedVessels, lighthouse.beaconLevel, lighthouse.coastalCharts, lighthouse.stormsWeathered], ['lighthouse-logbook', [], 1, {}, 0]);
  const arcade = createMetaSaveStore('g26', 'arcade-cabinet-trophies', undefined, { storage }).load();
  assert.deepEqual([arcade.schema, arcade.cabinetTrophies, arcade.highScoreTables, arcade.ticketsEarned, arcade.unlockedCabinets], ['arcade-cabinet-trophies', [], {}, 0, []]);
  const starChart = createMetaSaveStore('g27', 'constellation-star-chart', undefined, { storage }).load();
  assert.deepEqual([starChart.schema, starChart.chartedStars, starChart.constellationsLit, starChart.starMapNodes, starChart.celestialDust], ['constellation-star-chart', [], [], {}, 0]);
});
