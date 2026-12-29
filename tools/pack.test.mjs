import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { escapeInlineScript, escapeInlineStyle, packGame } from './pack.mjs';

const PACK_CLI = fileURLToPath(new URL('./pack.mjs', import.meta.url));

test('escapeInlineScript safely escapes </script>, <!--, and <script in strings/comments without breaking valid JS', () => {
  const src = [
    'const a = "</script>";',
    'const b = \'</SCRIPT >\';',
    'const c = `hello </script> <!-- <script> ${1 + 2}`;',
    '// comment with </script> and <!-- and <script>',
    '/* block </script> <!-- <script> */',
    'let n = 3, sum = 0; while (n --> 0) sum += n;',
    'const flag = (0 < !--n);',
    'return { a, b, c, sum, flag };',
  ].join('\n');

  const escaped = escapeInlineScript(src);
  assert.doesNotMatch(escaped, /<\/script/i, 'must not contain raw </script');
  assert.doesNotMatch(escaped, /<!--/, 'must not contain raw <!--');
  assert.doesNotMatch(escaped, /<script/i, 'must not contain raw <script');
  assert.match(escaped, /<\\\/script/, 'uses <\\/script escaping');

  // Must remain 100% valid JS with identical runtime semantics!
  const result = new Function(escaped)();
  assert.equal(result.a, '</script>');
  assert.equal(result.b, '</SCRIPT >');
  assert.equal(result.c, 'hello </script> <!-- <script> 3');
  assert.equal(result.sum, 3);
  assert.equal(typeof result.flag, 'boolean');
});

test('escapeInlineStyle escapes </style safely', () => {
  const css = 'body::after { content: "</style>"; } /* </STYLE> */';
  const out = escapeInlineStyle(css);
  assert.doesNotMatch(out, /<\/style/i);
});

test('packGame packs plain directory with assets.js, vfx.js, game.js, style.css into dist/index.html', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-plain-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'style.css'), 'body { background: #101828; }', 'utf8');
  fs.writeFileSync(path.join(dir, 'assets.js'), 'window.ASSETS = { tag: "</script>" };', 'utf8');
  fs.writeFileSync(path.join(dir, 'vfx.js'), 'window.VFX = { note: "<!-- <script>" };', 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), 'const cv = document.getElementById("c"); window.READY = Boolean(cv);', 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  assert.deepEqual(res.files, ['style.css', 'assets.js', 'vfx.js', 'game.js']);
  const outPath = path.join(dir, 'dist', 'index.html');
  assert.equal(fs.existsSync(outPath), true);

  const html = fs.readFileSync(outPath, 'utf8');
  assert.match(html, /<canvas id="c" width="1280" height="720"><\/canvas>/);
  assert.match(html, /background: #101828/);
  assert.match(html, /<\\\/script>/);
  assert.doesNotMatch(html, /<script[^>]+src=/i, 'zero external script src');
  assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet["']/i, 'zero external stylesheet links');

  // Verify the scripts appear in exact load order: assets.js -> vfx.js -> game.js
  assert.ok(html.indexOf('window.ASSETS') < html.indexOf('window.VFX'));
  assert.ok(html.indexOf('window.VFX') < html.indexOf('window.READY'));
});

test('packGame auto-discovers src/ layout when root has no JS files', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-src-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const srcDir = path.join(dir, 'src');
  fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(path.join(srcDir, 'assets.js'), 'const A = 1;', 'utf8');
  fs.writeFileSync(path.join(srcDir, 'vfx.js'), 'const V = 2;', 'utf8');
  fs.writeFileSync(path.join(srcDir, 'game.js'), 'const cv = document.getElementById("game");', 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  assert.deepEqual(res.files, ['src/assets.js', 'src/vfx.js', 'src/game.js']);
  const html = fs.readFileSync(path.join(dir, 'dist', 'index.html'), 'utf8');
  assert.match(html, /<canvas id="game" width="1280" height="720"><\/canvas>/);
  assert.match(html, /const A = 1;/);
  assert.match(html, /const V = 2;/);
});

test('packGame inlines index.html shell local scripts & stylesheets and rejects external URLs', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-shell-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'style.css'), 'canvas { border: 0; }', 'utf8');
  fs.writeFileSync(path.join(dir, 'assets.js'), 'const X = "</script>";', 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), 'const Y = X;', 'utf8');
  fs.writeFileSync(path.join(dir, 'index.html'), [
    '<!doctype html>',
    '<html><head><title>Custom Shell</title>',
    '<link rel="icon" href="data:,">',
    '<link rel="stylesheet" href="./style.css">',
    '</head><body><canvas id="stage" width="1280" height="720"></canvas>',
    '<script src="assets.js"></script>',
    '<script src="./game.js"></script>',
    '</body></html>',
  ].join('\n'), 'utf8');

  const customOut = path.join(dir, 'build', 'offline.html');
  const res = packGame(dir, { out: customOut, cwd: dir });
  assert.equal(res.ok, true);
  const html = fs.readFileSync(customOut, 'utf8');
  assert.match(html, /<title>Custom Shell<\/title>/);
  assert.match(html, /<link rel="icon" href="data:,">/);
  assert.match(html, /canvas \{ border: 0; \}/);
  assert.match(html, /const X = "<\\\/script>";/);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /href="\.\/style\.css"/);

  // External script URL must fail cleanly with EXTERNAL_REF
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><html><body><script src="https://cdn.example.com/lib.js"></script></body></html>', 'utf8');
  assert.throws(() => packGame(dir, { cwd: dir }), (err) => err?.code === 'EXTERNAL_REF');
});

test('pack CLI supports --help, 1-line summary, --out, and --json', async (t) => {
  const help = spawnSync(process.execPath, [PACK_CLI, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /tools\/pack\.mjs/);
  assert.match(help.stdout, /--out/);
  assert.match(help.stdout, /--json/);

  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-cli-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'assets.js'), 'window.A = 1;', 'utf8');
  fs.writeFileSync(path.join(dir, 'vfx.js'), 'window.V = 2;', 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), 'window.G = 3;', 'utf8');

  const textRun = spawnSync(process.execPath, [PACK_CLI, '.'], { cwd: dir, encoding: 'utf8' });
  assert.equal(textRun.status, 0, textRun.stderr);
  const lines = textRun.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 1, `expected 1-line summary, got: ${textRun.stdout}`);
  assert.match(lines[0], /dist\/index\.html/);
  assert.match(lines[0], /bytes|KB|MB/i);

  const jsonRun = spawnSync(process.execPath, [PACK_CLI, '.', '--out', 'out/packed.html', '--json'], { cwd: dir, encoding: 'utf8' });
  assert.equal(jsonRun.status, 0, jsonRun.stderr);
  const data = JSON.parse(jsonRun.stdout);
  assert.equal(data.ok, true);
  assert.equal(data.out, 'out/packed.html');
  assert.ok(data.bytes > 100);
  assert.deepEqual(data.files, ['assets.js', 'vfx.js', 'game.js']);
});
