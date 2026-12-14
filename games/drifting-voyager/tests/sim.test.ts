import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';
import { CAMPAIGN_STAGES, getStageDefinition, targetSpec } from '../src/sim/stages.ts';

test('patrol envelopes leave a visible gap in every authored and repeating layout', () => {
  // Bound the entire path including vertical bobbing, independent of phase, speed or seed.
  for (let stage = 1; stage <= CAMPAIGN_STAGES.length + 2; stage++) {
    const routes = getStageDefinition(stage).spawns.map(route => ({ ...route, ...targetSpec(route.kind) }));
    for (const [index, a] of routes.entries()) {
      for (const b of routes.slice(0, index)) {
        const dx = Math.abs(a.x - b.x) - a.patrolAmpX - b.patrolAmpX - (a.w + b.w) / 2;
        const dy = Math.abs(a.y - b.y) - a.patrolAmpY - b.patrolAmpY - a.bobAmp - b.bobAmp - (a.h + b.h) / 2;
        assert.ok(Math.max(dx, dy) >= 20, `Stage ${stage} has overlapping ${a.kind} and ${b.kind} patrols`);
      }
    }
  }
});

test('drifting-voyager simulation is deterministic across identical seeds', () => {
  const a = runHeadlessSimulation(cartridge, { steps: 600, seed: 42, useBot: true, skill: 0.9 });
  const b = runHeadlessSimulation(cartridge, { steps: 600, seed: 42, useBot: true, skill: 0.9 });
  assert.deepEqual(a.finalSnapshot, b.finalSnapshot);
  assert.equal(a.warnings.length, 0);
});

test('drifting-voyager high-skill bot clears stages and outperforms low-skill and AFK', () => {
  const high = runHeadlessSimulation(cartridge, { steps: 1800, seed: 77, useBot: true, skill: 0.92 });
  const low = runHeadlessSimulation(cartridge, { steps: 1800, seed: 77, useBot: true, skill: 0.25 });
  const afk = runHeadlessSimulation(cartridge, { steps: 1800, seed: 77, useBot: false });

  assert.equal(afk.finalSnapshot.score, 0, 'AFK should score 0');
  assert.ok(high.finalSnapshot.score > low.finalSnapshot.score, `Expected high-skill (${high.finalSnapshot.score}) > low-skill (${low.finalSnapshot.score})`);
  assert.ok(high.finalSnapshot.score >= 1200, `Expected high-skill score >= 1200, got ${high.finalSnapshot.score}`);
  assert.ok(Number(high.finalSnapshot.wave ?? 1) >= 2, `Expected high-skill bot to reach stage >= 2, got ${high.finalSnapshot.wave}`);
  assert.equal(high.warnings.length, 0);
});
