import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

const REPLACE_PATTERN_CSS = [
  '/* replace tokens: $& $\' $` $$ $1 $01 $<name> */',
  'body { background: #101828; }',
  '.tag::after { content: "$& $\' $` $$ $1 $01 $<name>"; }',
  '.dollar::before { content: "$$42 $& $\' $`"; }',
].join('\n');

const REPLACE_PATTERN_ASSETS_JS = [
  'const price = 42;',
  "const cost = '$& $` $\\' $$ $1';",
  "const allPatternsSq = '$& $\\' $` $$ $1 $01 $<name>';",
  'const allPatternsDq = "$& $\' $` $$ $1 $01 $<name>";',
  'const allPatternsTmpl = `$& $\' \\` $$ $1 $01 $<name> $${price}`;',
  'const trailingDollarTmpl = `$`;',
  'const regexDemo = "xyabzw".replace(/(a)(?<name>b)/, "$&|$\'|$`|$$|$1|$01|$<name>");',
  'globalThis.__PACK_ASSETS = {',
  '  cost,',
  '  allPatternsSq,',
  '  allPatternsDq,',
  '  allPatternsTmpl,',
  '  trailingDollarTmpl,',
  '  regexDemo,',
  '};',
].join('\n');

const REPLACE_PATTERN_VFX_JS = [
  '// $& $\' $` $$ $1 $01 $<name>',
  'globalThis.__PACK_VFX = {',
  '  fmt: (n) => `$${n} $& $\' \\` $$ $1 $01 $<name>`,',
  '  raw: "$& $\' $` $$ $1 $01 $<name>",',
  '};',
].join('\n');

const REPLACE_PATTERN_GAME_JS = [
  'const cv = document.getElementById("game");',
  'const dollar = `$`;',
  'const priceTag = `$${100}`;',
  'globalThis.__PACK_GAME = {',
  '  canvasId: cv ? cv.id : null,',
  '  dollar,',
  '  priceTag,',
  '  summary: `${globalThis.__PACK_VFX.raw} -> ${priceTag}`,',
  '};',
].join('\n');

function extractTagBodies(html, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const bodies = [];
  let m;
  while ((m = re.exec(html)) !== null) bodies.push(m[1]);
  return bodies;
}

function assertReplacePatternsPreserved(html, { cssInBaseShell = false } = {}) {
  const styleBodies = extractTagBodies(html, 'style');
  assert.equal(styleBodies.length, 1, `expected 1 <style> block, got ${styleBodies.length}`);
  if (cssInBaseShell) {
    assert.ok(
      styleBodies[0].endsWith(`\n${REPLACE_PATTERN_CSS}`),
      'packed auto-shell <style> must end with exact unchanged CSS bytes',
    );
  } else {
    assert.equal(
      styleBodies[0],
      `\n${REPLACE_PATTERN_CSS}\n`,
      'packed <style> must contain exact unchanged CSS bytes',
    );
  }

  const scriptBodies = extractTagBodies(html, 'script');
  assert.equal(scriptBodies.length, 3, `expected 3 <script> blocks, got ${scriptBodies.length}`);
  assert.equal(scriptBodies[0], `\n${REPLACE_PATTERN_ASSETS_JS}\n`, 'assets.js bytes must be unchanged');
  assert.equal(scriptBodies[1], `\n${REPLACE_PATTERN_VFX_JS}\n`, 'vfx.js bytes must be unchanged');
  assert.equal(scriptBodies[2], `\n${REPLACE_PATTERN_GAME_JS}\n`, 'game.js bytes must be unchanged');

  const sandbox = {
    document: { getElementById: (id) => ({ id }) },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (let i = 0; i < scriptBodies.length; i++) {
    vm.runInContext(scriptBodies[i], ctx, { filename: `packed-${i}.js` });
  }

  assert.equal(ctx.__PACK_ASSETS.cost, "$& $` $' $$ $1");
  assert.equal(ctx.__PACK_ASSETS.allPatternsSq, "$& $' $` $$ $1 $01 $<name>");
  assert.equal(ctx.__PACK_ASSETS.allPatternsDq, "$& $' $` $$ $1 $01 $<name>");
  assert.equal(ctx.__PACK_ASSETS.allPatternsTmpl, "$& $' ` $$ $1 $01 $<name> $42");
  assert.equal(ctx.__PACK_ASSETS.trailingDollarTmpl, '$');
  assert.equal(ctx.__PACK_ASSETS.regexDemo, 'xyab|zw|xy|$|a|a|bzw');
  assert.equal(ctx.__PACK_VFX.raw, "$& $' $` $$ $1 $01 $<name>");
  assert.equal(ctx.__PACK_VFX.fmt(99), "$99 $& $' ` $$ $1 $01 $<name>");
  assert.equal(ctx.__PACK_GAME.canvasId, 'game');
  assert.equal(ctx.__PACK_GAME.dollar, '$');
  assert.equal(ctx.__PACK_GAME.priceTag, '$100');
  assert.equal(ctx.__PACK_GAME.summary, "$& $' $` $$ $1 $01 $<name> -> $100");
}

test('packGame preserves String.replace $ patterns in JS and CSS for clean index.html without script tags', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-dollar-clean-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'index.html'), [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><title>Clean Shell</title></head>',
    '<body><canvas id="game" width="1280" height="720"></canvas></body>',
    '</html>',
  ].join('\n'), 'utf8');
  fs.writeFileSync(path.join(dir, 'style.css'), REPLACE_PATTERN_CSS, 'utf8');
  fs.writeFileSync(path.join(dir, 'assets.js'), REPLACE_PATTERN_ASSETS_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'vfx.js'), REPLACE_PATTERN_VFX_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), REPLACE_PATTERN_GAME_JS, 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  assert.deepEqual(res.files, ['index.html', 'style.css', 'assets.js', 'vfx.js', 'game.js']);

  const html = fs.readFileSync(path.join(dir, 'dist', 'index.html'), 'utf8');
  assertReplacePatternsPreserved(html);
});

test('packGame preserves String.replace $ patterns in JS and CSS for index.html with script src and link stylesheet tags', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-dollar-tags-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'index.html'), [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><title>Tagged Shell</title>',
    '<link rel="stylesheet" href="./style.css">',
    '</head>',
    '<body><canvas id="game" width="1280" height="720"></canvas>',
    '<script src="assets.js"></script>',
    '<script src="./vfx.js"></script>',
    '<script src="game.js"></script>',
    '</body>',
    '</html>',
  ].join('\n'), 'utf8');
  fs.writeFileSync(path.join(dir, 'style.css'), REPLACE_PATTERN_CSS, 'utf8');
  fs.writeFileSync(path.join(dir, 'assets.js'), REPLACE_PATTERN_ASSETS_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'vfx.js'), REPLACE_PATTERN_VFX_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), REPLACE_PATTERN_GAME_JS, 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  assert.deepEqual(res.files, ['index.html', 'style.css', 'assets.js', 'vfx.js', 'game.js']);

  const html = fs.readFileSync(path.join(dir, 'dist', 'index.html'), 'utf8');
  assertReplacePatternsPreserved(html);
});

test('packGame preserves String.replace $ patterns in JS and CSS when auto-generating shell without index.html', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-dollar-auto-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'style.css'), REPLACE_PATTERN_CSS, 'utf8');
  fs.writeFileSync(path.join(dir, 'assets.js'), REPLACE_PATTERN_ASSETS_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'vfx.js'), REPLACE_PATTERN_VFX_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), REPLACE_PATTERN_GAME_JS, 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  assert.deepEqual(res.files, ['style.css', 'assets.js', 'vfx.js', 'game.js']);

  const html = fs.readFileSync(path.join(dir, 'dist', 'index.html'), 'utf8');
  assertReplacePatternsPreserved(html, { cssInBaseShell: true });
});

test('packGame clean shell handles CSS containing </body> alongside </style>, </script>, and $ patterns', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-pack-dollar-edge-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  fs.writeFileSync(path.join(dir, 'index.html'), [
    '<!doctype html>',
    '<html><HEAD><title>Edge</title></HEAD><BODY><canvas id="game"></canvas></BODY></html>',
  ].join('\n'), 'utf8');
  const css = '/* </body> </style> $& $\' $` $$ */\nbody::after { content: "$& $\' $` $$"; }';
  const js = [
    'const tag = "</script> $& $\' $` $$ $1 $01 $<name>";',
    'const price = `$${7}`;',
    'globalThis.__EDGE = { tag, price, solo: `$` };',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'style.css'), css, 'utf8');
  fs.writeFileSync(path.join(dir, 'game.js'), js, 'utf8');

  const res = packGame(dir, { cwd: dir });
  assert.equal(res.ok, true);
  const html = fs.readFileSync(path.join(dir, 'dist', 'index.html'), 'utf8');
  const styles = extractTagBodies(html, 'style');
  const scripts = extractTagBodies(html, 'script');
  assert.equal(styles.length, 1);
  assert.equal(scripts.length, 1);
  assert.equal(styles[0], `\n${escapeInlineStyle(css)}\n`);
  assert.equal(scripts[0], `\n${escapeInlineScript(js)}\n`);

  const ctx = vm.createContext({ globalThis: {} });
  ctx.globalThis = ctx;
  vm.runInContext(scripts[0], ctx);
  assert.equal(ctx.__EDGE.tag, "</script> $& $' $` $$ $1 $01 $<name>");
  assert.equal(ctx.__EDGE.price, '$7');
  assert.equal(ctx.__EDGE.solo, '$');
});
