import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildGame } from './build.mjs';
import { ROOT } from './lib/cli.mjs';
import { scaffoldNewGame } from './new-game.mjs';
import { main } from './vfx.mjs';
import { EFFECTS } from '../engine/vfx/effects/index.ts';

test('the bundled OpenVFX installer and runtime match the published registry offline', async () => {
  // https://openvfx.ai/registry/vfx.mjs as of registry revision d3dc36c2517c2cbd.
  const cli = await readFile(path.join(ROOT, 'engine/vfx/installer.mjs'));
  assert.equal(createHash('sha256').update(cli).digest('hex'),
    '2ca71c00bdb11d418cfd3459ac0e82235e4d4e11d0244bb16d5fa0abaeae7175');
  let lock, check;
  assert.equal(await main(['list', '--json'], value => { lock = JSON.parse(value); }), 0);
  assert.equal(lock.registry.source, 'https://openvfx.ai/registry/');
  for (const host of ['opengames2d', 'opengames-canvas', 'opengames3d']) {
    assert.ok(lock.sets.includes('host:' + host));
  }
  assert.deepEqual(EFFECTS.map(e => e.id).sort(), Object.keys(lock.effects).sort());
  const status = await main(['verify', '--json'], value => { check = JSON.parse(value); });
  assert.deepEqual(check.problems, []);
  assert.equal(status, 0);
  assert.equal(check.files, Object.keys(lock.files).length);
});

test('single and split games bundle OpenVFX and its MIT notice for offline play', async t => {
  const gamesDir = await mkdtemp(path.join(tmpdir(), 'og-vfx-test-'));
  t.after(() => rm(gamesDir, { recursive: true, force: true }));
  const slug = 'vfx-example';
  scaffoldNewGame({ slug, archetype: 'blank', gamesDir, writeCatalog: false });
  for (const split of [false, true]) {
    await buildGame(slug, { gamesDir, split, updateCatalog: false });
    const source = await readFile(path.join(gamesDir, slug, 'dist', split ? 'bundle.js' : 'index.html'), 'utf8');
    assert.match(source, /Copyright \(c\) 2026 OpenVFX Contributors/);
    assert.match(source, /Permission is hereby granted, free of charge/);
    assert.match(source, /pickup\.coin/);
    assert.doesNotMatch(source, /openvfx\.ai\/registry\//);
  }
});
