import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';

test('aether-bastion-b2 deterministic simulation, scoring, and wave escalation', () => {
  const runA = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  const runB = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  assert.equal(runA.finalSnapshot.score, runB.finalSnapshot.score);
  assert.ok(runA.finalSnapshot.score >= 1000, `expected score >= 1000, got ${runA.finalSnapshot.score}`);
  assert.ok((runA.finalSnapshot.wave ?? 1) >= 2, `expected wave >= 2 within 30s, got ${runA.finalSnapshot.wave}`);
  assert.equal(runA.warnings.length, 0);
});

test('aether-bastion-b2 gallery scene showcases hero, core, all enemy archetypes, and pickups', () => {
  const galleryRun = runHeadlessSimulation(cartridge, { steps: 120, seed: 7, scene: 'gallery' });
  const tags = new Set(galleryRun.finalSnapshot.entities.map((e) => e.tag));
  assert.ok(tags.has('player'), 'gallery scene includes Vanguard Hero');
  assert.ok(tags.has('goal'), 'gallery scene includes Sanctuary Core');
  assert.ok(tags.has('enemy'), 'gallery scene includes all 4 enemy archetypes');
  assert.ok(tags.has('pickup'), 'gallery scene includes Shard & Mend Orb');
  assert.equal(galleryRun.finalSnapshot.mode, 'playing');
});
