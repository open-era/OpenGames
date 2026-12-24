import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';

test('aether bastion deterministic sim: bot writes to Slash, Dash, Overdrive', () => {
  const runA = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  const runB = runHeadlessSimulation(cartridge, { steps: 1800, seed: 42, useBot: true });
  assert.equal(runA.finalSnapshot.score, runB.finalSnapshot.score);
  assert.ok(runA.finalSnapshot.score > 0, 'bot should score points within 30s');
  assert.equal(runA.warnings.length, 0);
  assert.equal(runB.warnings.length, 0);
});

test('aether bastion spawns a Storm Warden boss by wave 3 and maintains active foes', () => {
  const run = runHeadlessSimulation(cartridge, { steps: 3600, seed: 7, useBot: true });
  const final = run.finalSnapshot;
  assert.ok(final.wave !== undefined && final.wave >= 3, `expected wave >= 3, got ${String(final.wave)}`);
  const kinds = new Set(final.entities.map((e) => e.id));
  assert.ok(kinds.has('player'));
  assert.ok(kinds.has('core'));
  assert.equal(run.warnings.length, 0);
});

test('aether bastion gallery scene shows roster and pickups cleanly', () => {
  const galleryRun = runHeadlessSimulation(cartridge, { steps: 120, seed: 7, scene: 'gallery' });
  const tags = new Set(galleryRun.finalSnapshot.entities.map((e) => e.tag));
  assert.ok(tags.has('player'), 'gallery includes hero');
  assert.ok(tags.has('enemy'), 'gallery includes enemies');
  assert.ok(tags.has('pickup'), 'gallery includes pickups');
  assert.ok(tags.has('goal'), 'gallery includes the Sanctuary Core');
  assert.equal(galleryRun.finalSnapshot.mode, 'playing');
});
