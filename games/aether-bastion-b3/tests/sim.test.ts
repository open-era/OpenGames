import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng, type InputSnapshot, type MutableBotInput } from '@engine';
import { runBastionBot } from '../src/sim/bot.ts';
import type { BastionEvent } from '../src/sim/types.ts';
import { createBastionWorld, inspectBastionWorld, stepBastionWorld, type BastionAction } from '../src/sim/world.ts';

function makeMockPair(): { bot: MutableBotInput<BastionAction>; snap: InputSnapshot<BastionAction> } {
  const heldSet = new Set<BastionAction>();
  const tapSet = new Set<BastionAction>();
  let mx = 0;
  let my = 0;
  const bot: MutableBotInput<BastionAction> = {
    hold(a) { heldSet.add(a); },
    tap(a) { tapSet.add(a); heldSet.add(a); },
    setMove(x, y) { mx = x; my = y; },
    setPointer() { /* noop */ },
  };
  const snap: InputSnapshot<BastionAction> = {
    held: (a) => heldSet.has(a),
    pressed: (a) => tapSet.has(a),
    released: () => false,
    axis: (n, p) => (heldSet.has(p) ? 1 : 0) - (heldSet.has(n) ? 1 : 0),
    get moveX() { return mx; },
    get moveY() { return my; },
    pointerX: 0,
    pointerY: 0,
    pointerNormX: 0.5,
    pointerNormY: 0.5,
    pointerDeltaX: 0,
    pointerDeltaY: 0,
    dragStartX: 0,
    dragStartY: 0,
    pointerDown: false,
    pointerPressed: false,
    pointerReleased: false,
    secondaryDown: false,
    secondaryPressed: false,
    secondaryReleased: false,
    wheelDelta: 0,
    pointerLocked: false,
    activeDevice: 'keyboard',
  };
  return { bot, snap };
}

test('deterministic simulation and bot wave progression', () => {
  const rngA = createRng(1337);
  const rngB = createRng(1337);
  const wA = createBastionWorld({ rng: rngA });
  const wB = createBastionWorld({ rng: rngB });

  for (let i = 0; i < 600; i += 1) {
    const pA = makeMockPair();
    const pB = makeMockPair();
    runBastionBot(wA, pA.bot, 1);
    runBastionBot(wB, pB.bot, 1);
    stepBastionWorld(wA, pA.snap, { tick: i, dt: 1 / 60, time: i / 60, seed: 1337, rng: rngA, godMode: false, emit: (_e: BastionEvent) => {} });
    stepBastionWorld(wB, pB.snap, { tick: i, dt: 1 / 60, time: i / 60, seed: 1337, rng: rngB, godMode: false, emit: (_e: BastionEvent) => {} });
  }

  assert.deepEqual(inspectBastionWorld(wA), inspectBastionWorld(wB));
  assert.ok(wA.score > 0, 'Bot should score points within 10s');
});

test('all enemy telegraphs enforce >= 0.50s floor', () => {
  const rng = createRng(42);
  const w = createBastionWorld({ rng });
  for (const e of w.enemies) {
    assert.ok(e.telegraphDuration >= 0.5, `Telegraph duration too short: ${e.telegraphDuration}`);
  }
});
