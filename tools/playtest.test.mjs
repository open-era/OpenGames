import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright-core';
import { detectEscapePause, findBrowserExecutable, resolvePlaytestTarget, runPlaytest } from './playtest.mjs';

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

// A canvas game loop with optional Escape handling; `moving` animates the scene, `overlay` draws the pause.
const canvasGame = ({ moving, pauses, overlay = true, hint = '' }) => `<!doctype html>
<body style="margin:0;background:#000"><canvas width="1280" height="720"></canvas>${hint}<script>
const g = document.querySelector('canvas').getContext('2d');
let x = 0, paused = false;
addEventListener('keydown', (e) => { if (${pauses} && e.code === 'Escape') paused = !paused; });
(function frame() {
  if (!paused && ${moving}) x = (x + 7) % 1100;
  g.fillStyle = '#246'; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#fc4'; g.fillRect(x + 40, 300, 100, 100);
  if (paused && ${overlay}) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.font = '60px sans-serif'; g.fillText('PAUSED', 520, 200); }
  requestAnimationFrame(frame);
})();
</script>`;

const DOM_PAUSE = `<div id="p" hidden style="position:fixed;top:0;left:0;color:#fff">Paused</div>
<script>addEventListener('keydown', (e) => { if (e.code === 'Escape') p.hidden = !p.hidden; });</script>`;
const HINT = '<div style="position:fixed;top:0;left:0;color:#fff">Esc: pause / menu</div>';

const executablePath = findBrowserExecutable();

test('detectEscapePause accepts canvas and DOM pauses and rejects games without one', { skip: !executablePath }, async (t) => {
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  // browser.close() can hang for minutes on Windows, so do not wait on it for long
  t.after(() => Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]));
  const cases = [
    ['moving scene, canvas overlay', { moving: true, pauses: true }, 'picture-froze'],
    ['moving scene, freeze only', { moving: true, pauses: true, overlay: false }, 'picture-froze'],
    ['still scene, canvas overlay', { moving: false, pauses: true }, 'picture-overlay'],
    ['still scene, DOM pause', { moving: false, pauses: false, hint: DOM_PAUSE }, 'text'],
    ['moving scene, no pause', { moving: true, pauses: false }, null],
    ['still scene, no pause', { moving: false, pauses: false }, null],
    ['only an always-visible Esc hint', { moving: true, pauses: false, hint: HINT }, null],
  ];
  for (const [name, game, by] of cases) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); // fresh script globals
    await page.setContent(canvasGame(game));
    assert.deepEqual(await detectEscapePause(page), { paused: by !== null, by }, name);
    await page.close();
  }
});

test('runPlaytest checks a standalone game folder that has no game.json', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-run-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const distDir = path.join(dir, 'sky-test', 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(path.join(distDir, 'index.html'), canvasGame({ moving: true, pauses: true }), 'utf8');

  const res = await runPlaytest('sky-test', { gamesDir: dir, cwd: dir, duration: 2 });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.escapePaused, true);
  assert.equal(Object.keys(res.shots).length, 4);
});
