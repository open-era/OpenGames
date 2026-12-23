import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';
import { ENEMY_SPECS } from '../src/sim/content.ts';

test('aether-bastion-a deterministic simulation and bot combat progression', () => {
  const runA = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  const runB = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  assert.equal(runA.finalSnapshot.score, runB.finalSnapshot.score);
  assert.ok(runA.finalSnapshot.score > 200, 'bot should score points via kills and crystal shards');
  assert.ok((runA.finalSnapshot.wave ?? 1) >= 2, 'bot should advance past wave 1 within 30s');
  assert.equal(runA.warnings.length, 0);
});

test('aether-bastion-a enforces >= 0.55s telegraphs across all enemy archetypes', () => {
  for (const spec of Object.values(ENEMY_SPECS)) {
    assert.ok(
      spec.telegraphSec >= 0.55,
      `${spec.kind} telegraphSec (${spec.telegraphSec}s) must be >= 0.55s`,
    );
  }
});

test('aether-bastion-a gallery scene showcases hero, core, enemies, boss, and pickups', () => {
  const galleryRun = runHeadlessSimulation(cartridge, { steps: 120, seed: 7, scene: 'gallery' });
  const tags = new Set(galleryRun.finalSnapshot.entities.map((e) => e.tag));
  assert.ok(tags.has('player'), 'gallery includes Arcane Vanguard hero');
  assert.ok(tags.has('goal'), 'gallery includes Sanctuary Core');
  assert.ok(tags.has('enemy'), 'gallery includes enemy archetypes & Storm Warden boss');
  assert.ok(tags.has('pickup'), 'gallery includes crystal shard & heal prism pickups');
  assert.equal(galleryRun.finalSnapshot.mode, 'playing');
});
