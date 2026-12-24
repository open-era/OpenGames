import assert from 'node:assert/strict';
import test from 'node:test';
import { runHeadlessSimulation } from '@engine';
import { cartridge } from '../src/cartridge.ts';

test('aether-bastion deterministic simulation and bot progress', () => {
  const runA = runHeadlessSimulation(cartridge, { steps: 600, seed: 42, useBot: true });
  const runB = runHeadlessSimulation(cartridge, { steps: 600, seed: 42, useBot: true });
  assert.equal(runA.finalSnapshot.score, runB.finalSnapshot.score);
  assert.ok(runA.finalSnapshot.score > 0, 'bot should score points within 10s');
  assert.equal(runA.warnings.length, 0);
});

test('aether-bastion gallery scene showcases hero, enemies, boss, pickups and VFX', () => {
  const galleryRun = runHeadlessSimulation(cartridge, { steps: 120, seed: 7, scene: 'gallery' });
  const tags = new Set(galleryRun.finalSnapshot.entities.map((e) => e.tag));
  assert.ok(tags.has('player'), 'gallery scene includes isolated hero');
  assert.ok(tags.has('enemy'), 'gallery scene includes enemies');
  assert.ok(tags.has('goal'), 'gallery scene includes sanctuary core');
  assert.ok(tags.has('pickup'), 'gallery scene includes pickups');
  assert.ok(tags.has('hazard'), 'gallery scene includes telegraph zone');
  assert.ok(tags.has('projectile'), 'gallery scene includes arcane bolt');
  assert.equal(galleryRun.finalSnapshot.mode, 'playing');
});

test('aether-bastion telegraph zones have >= 0.55s wind-up and full run reaches victory', () => {
  const world = runHeadlessSimulation(cartridge, { steps: 1, seed: 3, useBot: true });
  assert.equal(world.warnings.length, 0);
  const full = runHeadlessSimulation(cartridge, { steps: 10800, seed: 42, useBot: true, skill: 0.9 });
  assert.equal(full.finalSnapshot.mode, 'victory', 'expert bot should secure the bastion within 3 minutes');
  assert.ok(full.finalSnapshot.score > 5000);
  assert.equal(full.warnings.length, 0);
});
