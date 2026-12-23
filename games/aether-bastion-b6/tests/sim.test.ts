import assert from 'node:assert/strict';
import test from 'node:test';
import { createRng, type InputSnapshot, type MutableBotInput } from '@engine';
import { cartridge } from '../src/cartridge.ts';
import { ENEMY_SPECS } from '../src/content/catalog.ts';
import type { AetherAction, AetherEvent } from '../src/sim/types.ts';

function runSim(seed: number, steps: number, skill: number) {
  const rng = createRng(seed);
  const botRng = createRng(seed + 101);
  const world = cartridge.createWorld({ seed, rng, godMode: false, scene: 'play', params: {} });
  const dt = 1 / 60;

  for (let tick = 1; tick <= steps; tick++) {
    const time = tick * dt;
    const heldSet = new Set<AetherAction>();
    const tappedSet = new Set<AetherAction>();
    let moveX = 0;
    let moveY = 0;
    let pointerNormX = 0.5;
    let pointerNormY = 0.5;
    let pointerDown = false;

    const out: MutableBotInput<AetherAction> = {
      hold(a) { heldSet.add(a); },
      tap(a) { tappedSet.add(a); heldSet.add(a); },
      setMove(x, y) { moveX = x; moveY = y; },
      setPointer(nx, ny, down) { pointerNormX = nx; pointerNormY = ny; pointerDown = Boolean(down); },
    };
    cartridge.botInput?.(world, out, { rng: botRng, tick, time, skill });

    const input: InputSnapshot<AetherAction> = {
      held: (a) => heldSet.has(a),
      pressed: (a) => tappedSet.has(a),
      released: () => false,
      axis: (neg, pos) => (heldSet.has(pos) ? 1 : 0) - (heldSet.has(neg) ? 1 : 0),
      moveX,
      moveY,
      pointerX: pointerNormX * 1280,
      pointerY: pointerNormY * 720,
      pointerDeltaX: 0,
      pointerDeltaY: 0,
      dragStartX: 0,
      dragStartY: 0,
      pointerLocked: false,
      pointerNormX,
      pointerNormY,
      pointerDown,
      pointerPressed: pointerDown,
      pointerReleased: false,
      secondaryDown: false,
      secondaryPressed: false,
      secondaryReleased: false,
      wheelDelta: 0,
      activeDevice: 'mouse',
    };

    const events: AetherEvent[] = [];
    cartridge.stepWorld(world, input, {
      tick,
      dt,
      time,
      seed,
      rng,
      godMode: false,
      emit: (ev) => events.push(ev),
    });
  }
  return { world, inspection: cartridge.inspect(world) };
}

test('Aether Bastion deterministic replay matches score and wave', () => {
  const runA = runSim(42, 900, 0.85);
  const runB = runSim(42, 900, 0.85);
  assert.equal(runA.inspection.score, runB.inspection.score);
  assert.equal(runA.inspection.wave, runB.inspection.wave);
  assert.ok(runA.inspection.score > 500, 'Expected active combat score');
});

test('All enemy telegraphs enforce >= 0.58s wind-up floor', () => {
  for (const spec of Object.values(ENEMY_SPECS)) {
    assert.ok(spec.baseTelegraphSec >= 0.58, `${spec.kind} telegraph below 0.58s`);
  }
  const world = cartridge.createWorld({
    seed: 7,
    rng: createRng(7),
    godMode: false,
    scene: 'play',
    params: {},
  });
  assert.ok(world.minTelegraphSec >= 0.58);
});

test('Skilled bot survives escalating waves and triggers Overdrive', () => {
  const run = runSim(1337, 3600, 0.9);
  assert.equal(run.world.outcome, 'playing', 'Skilled bot should survive 60s smoothly');
  assert.ok(run.world.wave >= 3, `Expected wave >= 3, got ${run.world.wave}`);
  assert.ok(run.world.overdriveCasts >= 1, 'Expected Overdrive storm activation');
});
