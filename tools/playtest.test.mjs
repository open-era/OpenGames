import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { findBrowserExecutable, resolvePlaytestTarget } from './playtest.mjs';
import { packGame } from './pack.mjs';

test('resolvePlaytestTarget resolves direct HTML file and game directory cleanly', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-target-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const distDir = path.join(dir, 'demo', 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const html = path.join(distDir, 'index.html');
  fs.writeFileSync(html, '<!doctype html><canvas></canvas>', 'utf8');

  const byFile = resolvePlaytestTarget(html, { cwd: dir });
  assert.equal(byFile.htmlPath, html);
  assert.equal(byFile.entryFile, 'index.html');
  assert.match(byFile.outDir.replace(/\\/g, '/'), /demo\/\.shots\/playtest$/);

  const byDir = resolvePlaytestTarget(path.join(dir, 'demo'), { cwd: dir });
  assert.equal(byDir.htmlPath, html);
});

test('findBrowserExecutable returns string or undefined without throwing', () => {
  const exe = findBrowserExecutable();
  assert.ok(exe === undefined || typeof exe === 'string');
});

test('packGame packages any standalone HTML5 game directory into single + itch.zip without game.json', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-free-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gameDir = path.join(dir, 'sky-test');
  fs.mkdirSync(path.join(gameDir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'dist', 'index.html'), '<!doctype html><html><body>ok</body></html>', 'utf8');
  const outDir = path.join(dir, 'out');

  const packed = await packGame(gameDir, { target: 'single,itch', out: outDir });
  assert.equal(packed.count, 2);
  assert.ok(fs.existsSync(path.join(outDir, 'single', 'index.html')));
  assert.ok(fs.existsSync(path.join(outDir, 'itch', 'sky-test-itch.zip')));
});
