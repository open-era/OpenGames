import assert from 'node:assert/strict';
import test from 'node:test';
import type { InputSnapshot, RngInterface } from '@engine';
import { ENEMY_CATALOG, OVERDRIVE_MAX } from '../src/content/catalog.ts';
import type { ActionId, SimEvent } from '../src/sim/types.ts';
import { createWorld, inspectWorld, stepWorld } from '../src/sim/world.ts';

function makeRng(seed: number): RngInterface {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  return {
    seed,
    next,
    range: (min: number, max: number) => min + (max - min) * next(),
    int: (min: number, max: number) => Math.floor(min + (max - min + 1) * next()),
    chance: (p: number) => next() < p,
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)]!,
    weighted: <T>(items: readonly { readonly item: T; readonly weight: number }[]): T => items[0]!.item,
    shuffle: <T>(items: T[]): T[] => items,
    angle: () => next() * Math.PI * 2,
    sign: () => (next() < 0.5 ? -1 : 1),
    noise2D: () => next() * 2 - 1,
  };
}

const idleInput: InputSnapshot<ActionId> = {
  held: () => false,
  pressed: () => false,
  released: () => false,
  axis: () => 0,
  moveX: 0,
  moveY: 0,
  pointerX: 640,
  pointerY: 360,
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

test('telegraphs meet >= 0.58s fairness floor', () => {
  for (const spec of Object.values(ENEMY_CATALOG)) {
    assert.ok(spec.telegraphSec >= 0.58, `${spec.kind} telegraph ${spec.telegraphSec} < 0.58s`);
  }
});

test('simulation is deterministic for identical seeds', () => {
  const run = () => {
    const rng = makeRng(1337);
    const w = createWorld({ seed: 1337, rng, godMode: false, scene: null, params: {} });
    const events: SimEvent[] = [];
    for (let t = 1; t <= 120; t++) {
      stepWorld(w, idleInput, {
        tick: t,
        dt: 1 / 60,
        time: t / 60,
        seed: 1337,
        rng,
        godMode: false,
        emit: (e) => events.push(e),
      });
    }
    return { snap: inspectWorld(w), count: events.length };
  };
  assert.deepEqual(run(), run());
});

test('overdrive activates tracking shield & chain lightning', () => {
  const rng = makeRng(42);
  const w = createWorld({ seed: 42, rng, godMode: false, scene: null, params: {} });
  w.player.overdrive = OVERDRIVE_MAX;
  const events: SimEvent[] = [];
  const odInput: InputSnapshot<ActionId> = {
    ...idleInput,
    pressed: (a: ActionId) => a === 'overdrive',
  };
  stepWorld(w, odInput, {
    tick: 1,
    dt: 1 / 60,
    time: 1 / 60,
    seed: 42,
    rng,
    godMode: false,
    emit: (e) => events.push(e),
  });
  assert.ok(w.player.shieldTimer > 3.5);
  assert.ok(events.some((e) => e.type === 'overdriveCast'));
});
