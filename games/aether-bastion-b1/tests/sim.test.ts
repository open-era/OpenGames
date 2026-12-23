import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';

test('aether-bastion deterministic simulation and bot progression', () => {
  const runA = runHeadlessSimulation(cartridge, { steps: 900, seed: 42, useBot: true });
  const runB = runHeadlessSimulation(cartridge, { steps: 900, seed: 42, useBot: true });
  assert.equal(runA.finalSnapshot.score, runB.finalSnapshot.score);
  assert.ok(runA.finalSnapshot.score > 100, 'bot should score points across combat waves');
  assert.equal(runA.warnings.length, 0);
});

test('aether-bastion gallery scene showcases hero, enemies, boss, core, and pickups', () => {
  const galleryRun = runHeadlessSimulation(cartridge, { steps: 120, seed: 7, scene: 'gallery' });
  const tags = new Set(galleryRun.finalSnapshot.entities.map((e) => e.tag));
  assert.ok(tags.has('player'), 'gallery includes Arcane Vanguard hero');
  assert.ok(tags.has('enemy'), 'gallery includes enemy & boss pedestals');
  assert.ok(tags.has('goal'), 'gallery includes Sanctuary Core');
  assert.ok(tags.has('pickup'), 'gallery includes shard & heal pickups');
  assert.equal(galleryRun.finalSnapshot.mode, 'playing');
});
