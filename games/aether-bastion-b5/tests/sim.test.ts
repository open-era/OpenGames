import assert from 'node:assert/strict';
import { createRng, type InputSnapshot } from '@engine';
import { createWorld, inspectWorld, stepWorld } from '../src/sim/world';
import type { ActionId, SimEvent } from '../src/sim/types';

function makeInput(overrides?: Partial<{ moveX: number; moveY: number; fire: boolean; slash: boolean; dash: boolean; overdrive: boolean }>): InputSnapshot<ActionId> {
  const heldSet = new Set<ActionId>();
  const pressedSet = new Set<ActionId>();
  if (overrides?.fire) heldSet.add('fire');
  if (overrides?.slash) pressedSet.add('slash');
  if (overrides?.dash) pressedSet.add('dash');
  if (overrides?.overdrive) pressedSet.add('overdrive');
  return {
    moveX: overrides?.moveX ?? 0,
    moveY: overrides?.moveY ?? 0,
    pointerX: 480,
    pointerY: 200,
    pointerNormX: 0.5,
    pointerNormY: 0.31,
    pointerDown: Boolean(overrides?.fire),
    pointerPressed: Boolean(overrides?.fire),
    pointerReleased: false,
    secondaryDown: Boolean(overrides?.overdrive),
    secondaryPressed: Boolean(overrides?.overdrive),
    held: (a: ActionId) => heldSet.has(a),
    pressed: (a: ActionId) => pressedSet.has(a),
    released: () => false,
    axis: () => 0,
  } as unknown as InputSnapshot<ActionId>;
}

// 1. Determinism test: identical seeds produce identical world state
const w1 = createWorld({ seed: 42, rng: createRng(42), godMode: false, scene: null, params: {} });
const w2 = createWorld({ seed: 42, rng: createRng(42), godMode: false, scene: null, params: {} });
const rng1 = createRng(101);
const rng2 = createRng(101);
const ev1: SimEvent[] = [];
const ev2: SimEvent[] = [];

for (let t = 0; t < 180; t++) {
  const inp = makeInput({ moveX: t % 60 < 30 ? 1 : -1, fire: true, slash: t === 50, dash: t === 70, overdrive: t === 90 });
  stepWorld(w1, inp, { tick: t, dt: 1 / 60, time: t / 60, seed: 42, rng: rng1, godMode: false, emit: (e) => ev1.push(e) });
  stepWorld(w2, inp, { tick: t, dt: 1 / 60, time: t / 60, seed: 42, rng: rng2, godMode: false, emit: (e) => ev2.push(e) });
}

assert.equal(w1.score, w2.score, 'Deterministic score mismatch');
assert.equal(w1.player.x, w2.player.x, 'Deterministic player X mismatch');
assert.equal(w1.enemies.length, w2.enemies.length, 'Deterministic enemy count mismatch');
assert.ok(ev1.some((e) => e.type === 'muzzle'), 'Should fire arcane bolts');
assert.ok(ev1.some((e) => e.type === 'slash'), 'Should execute blade slash');
assert.ok(ev1.some((e) => e.type === 'dash'), 'Should execute phase dash');
assert.ok(ev1.some((e) => e.type === 'shield_on'), 'Should trigger overdrive shield');

const insp = inspectWorld(w1);
assert.equal(insp.bounds.maxX, 960);
assert.ok(insp.entities.some((e) => e.tag === 'player'));
assert.ok(insp.entities.some((e) => e.tag === 'goal'));
console.log('sim.test.ts passed!');
