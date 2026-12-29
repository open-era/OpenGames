import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { parseArgs } from './lib/cli.mjs';
import { buildHookHint, detectEscapePause, findBrowserExecutable, resolvePlaytestTarget, runPlaytest } from './playtest.mjs';

const PLAYTEST_CLI = fileURLToPath(new URL('./playtest.mjs', import.meta.url));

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

test('resolvePlaytestTarget resolves relative paths from process.cwd() first, then falls back to repo root', async (t) => {
  const callerDir = await mkdtemp(path.join(tmpdir(), 'og-playtest-cwd-'));
  const fakeRoot = await mkdtemp(path.join(tmpdir(), 'og-playtest-root-'));
  const origCwd = process.cwd();
  t.after(() => {
    process.chdir(origCwd);
    return Promise.all([
      rm(callerDir, { recursive: true, force: true }),
      rm(fakeRoot, { recursive: true, force: true }),
    ]);
  });

  // Set up games in both callerDir (the user's working folder) and fakeRoot (OpenGames repo fallback).
  const cwdDirect = path.join(callerDir, 'index.html');
  const cwdNested = path.join(callerDir, 'games', 'emberwick', 'dist', 'index.html');
  fs.mkdirSync(path.dirname(cwdNested), { recursive: true });
  fs.writeFileSync(cwdDirect, '<!doctype html><canvas></canvas>', 'utf8');
  fs.writeFileSync(cwdNested, '<!doctype html><canvas></canvas>', 'utf8');

  const rootDirect = path.join(fakeRoot, 'index.html');
  const rootOnly = path.join(fakeRoot, 'games', 'fallback-only', 'dist', 'index.html');
  fs.mkdirSync(path.dirname(rootOnly), { recursive: true });
  fs.writeFileSync(rootDirect, '<!doctype html><canvas></canvas>', 'utf8');
  fs.writeFileSync(rootOnly, '<!doctype html><canvas></canvas>', 'utf8');

  process.chdir(callerDir);
  const realCallerDir = fs.realpathSync(callerDir);

  // 1) Relative file in process.cwd() wins even when fakeRoot also has an index.html, and --out resolves from process.cwd().
  const resDirect = resolvePlaytestTarget('index.html', { fallbackRoot: fakeRoot, out: 'dev/playtest' });
  assert.equal(fs.realpathSync(resDirect.htmlPath), fs.realpathSync(cwdDirect));
  assert.equal(resDirect.outDir, path.resolve(realCallerDir, 'dev/playtest'));

  // 2) Relative nested path in process.cwd() (e.g. games/emberwick/dist/index.html) resolves from process.cwd().
  const resNested = resolvePlaytestTarget('games/emberwick/dist/index.html', { fallbackRoot: fakeRoot });
  assert.equal(fs.realpathSync(resNested.htmlPath), fs.realpathSync(cwdNested));
  assert.equal(fs.realpathSync(path.dirname(path.dirname(resNested.outDir))), fs.realpathSync(path.join(callerDir, 'games', 'emberwick')));

  // 3) Relative directory "." resolves from process.cwd().
  const resDot = resolvePlaytestTarget('.', { fallbackRoot: fakeRoot, out: 'shots-out' });
  assert.equal(fs.realpathSync(resDot.htmlPath), fs.realpathSync(cwdDirect));
  assert.equal(resDot.outDir, path.resolve(realCallerDir, 'shots-out'));

  // 4) Input path missing from process.cwd() falls back to fallbackRoot (OpenGames repo root), while --out still resolves from process.cwd().
  const resFallback = resolvePlaytestTarget('games/fallback-only/dist/index.html', { fallbackRoot: fakeRoot, out: 'out-shots' });
  assert.equal(fs.realpathSync(resFallback.htmlPath), fs.realpathSync(rootOnly));
  assert.equal(resFallback.outDir, path.resolve(realCallerDir, 'out-shots'));

  // 5) Bare slug still resolves via gamesDir when not present in cwd or fallbackRoot.
  const resSlug = resolvePlaytestTarget('fallback-only', { fallbackRoot: fakeRoot, gamesDir: path.join(fakeRoot, 'games') });
  assert.equal(fs.realpathSync(resSlug.htmlPath), fs.realpathSync(rootOnly));
});

test('playtest CLI resolves relative target and --out when invoked from an outside working directory', { skip: !findBrowserExecutable() }, async (t) => {
  const callerDir = await mkdtemp(path.join(tmpdir(), 'og-playtest-cli-cwd-'));
  t.after(() => rm(callerDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(callerDir, 'index.html'), canvasGame({ moving: true, pauses: true }), 'utf8');

  const proc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--out', 'dev/shots', '--duration', '2', '--json'],
    { cwd: callerDir, encoding: 'utf8', timeout: 60000 },
  );
  assert.equal(proc.status, 0, `stderr=${proc.stderr}\nstdout=${proc.stdout}`);
  const parsed = JSON.parse(proc.stdout);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.target, 'index.html');
  assert.equal(parsed.shots.title, 'dev/shots/01-title.png');
  assert.equal(fs.existsSync(path.join(callerDir, 'dev', 'shots', '01-title.png')), true);
});

test('findBrowserExecutable returns string or undefined without throwing', () => {
  const exe = findBrowserExecutable();
  assert.ok(exe === undefined || typeof exe === 'string');
});

test('playtest CLI --help and -h exit 0 with complete self-contained help', () => {
  const longHelp = spawnSync(process.execPath, [PLAYTEST_CLI, '--help'], { encoding: 'utf8' });
  const shortHelp = spawnSync(process.execPath, [PLAYTEST_CLI, '-h'], { encoding: 'utf8' });
  assert.equal(longHelp.status, 0, longHelp.stderr);
  assert.equal(shortHelp.status, 0, shortHelp.stderr);
  assert.equal(longHelp.stderr, '');
  assert.equal(shortHelp.stderr, '');
  assert.equal(longHelp.stdout, shortHelp.stdout);
  assert.ok(longHelp.stdout.length >= 1500 && longHelp.stdout.length <= 2100, `Unexpected help length: ${longHelp.stdout.length}`);

  for (const token of [
    '--out',
    '--duration',
    '--lang2',
    '--allow-network',
    '--json',
    '-h, --help',
    'games/<slug>/.shots/playtest',
    '01-title.png',
    '02-title-lang2.png',
    '03-play-start.png',
    '04-play-active.png',
    '05-pause.png',
    'bundleMB',
    'escapePaused',
    'pauseDetectedBy',
    'CHROME_BIN',
    'PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH',
    'findBrowserExecutable',
    'runPlaytest',
    'detectEscapePause',
    'resolvePlaytestTarget',
  ]) {
    assert.ok(longHelp.stdout.includes(token), `Help text missing "${token}"`);
  }
});

test('parseArgs treats --allow-network as a boolean flag before the target path', () => {
  const before = parseArgs(['--allow-network', 'games/demo/dist/index.html', '--json']);
  assert.equal(before['allow-network'], true);
  assert.equal(before.json, true);
  assert.deepEqual(before._, ['games/demo/dist/index.html']);

  const explicitFalse = parseArgs(['--allow-network=false', 'games/demo/dist/index.html']);
  assert.equal(explicitFalse['allow-network'], false);
  assert.deepEqual(explicitFalse._, ['games/demo/dist/index.html']);

  const mixed = parseArgs(['--duration', '10', '--allow-network', '--out', 'shots', 'my-game']);
  assert.equal(mixed['allow-network'], true);
  assert.equal(mixed.duration, '10');
  assert.equal(mixed.out, 'shots');
  assert.deepEqual(mixed._, ['my-game']);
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

test('parseArgs parses --bot, --states, and --skills with values cleanly', () => {
  const parsed = parseArgs([
    'games/demo/dist/index.html',
    '--states', 'title,play,boss,win,lose',
    '--bot', 'bot.js',
    '--skills', 'weak,medium,strong',
    '--json',
  ]);
  assert.deepEqual(parsed._, ['games/demo/dist/index.html']);
  assert.equal(parsed.states, 'title,play,boss,win,lose');
  assert.equal(parsed.bot, 'bot.js');
  assert.equal(parsed.skills, 'weak,medium,strong');
  assert.equal(parsed.json, true);
});

test('playtest CLI --help documents --states, --bot, --skills, window.__game, and tools/pack.mjs', () => {
  const help = spawnSync(process.execPath, [PLAYTEST_CLI, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  for (const token of ['--states', '--bot', '--skills', 'window.__game', 'states-sheet.jpg', 'tools/pack.mjs']) {
    assert.ok(help.stdout.includes(token), `Help text missing "${token}"`);
  }
});

// Hooked canvas game with window.__game = { step(dt), state(), go: { title, play, boss, win, lose } }
const hookedGameHtml = () => `<!doctype html>
<body style="margin:0;background:#091020"><canvas id="game" width="1280" height="720"></canvas><script>
const cv = document.getElementById('game');
const g = cv.getContext('2d');
let mode = 'title', paused = false, wave = 1, t = 0, hp = 20, money = 100, dmgPower = 1, waveTimer = 0;
let rendersDuringStep = 0;
let stepping = false;
function resetPlay() {
  mode = 'play'; paused = false; wave = 1; t = 0; hp = 20; money = 100; dmgPower = 1; waveTimer = 0;
}
function simStep(dt) {
  stepping = true;
  if (mode !== 'play' || paused) { stepping = false; return; }
  t += dt;
  waveTimer += dt;
  if (waveTimer >= 10) {
    waveTimer -= 10;
    const pressure = wave * 3;
    const leak = Math.max(0, pressure - dmgPower * 2);
    hp = Math.max(0, hp - leak);
    money += 50;
    if (hp <= 0) { mode = 'lose'; }
    else if (wave >= 4) { mode = 'win'; }
    else { wave++; }
  }
  stepping = false;
}
addEventListener('keydown', (e) => {
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) resetPlay();
  else if (e.code === 'Escape') paused = !paused;
});
const colors = { title: '#1b2a4a', play: '#1e3f20', boss: '#4a1b2b', win: '#1b4a42', lose: '#3a1a1a' };
let animX = 0;
function render() {
  if (stepping) rendersDuringStep++;
  if (!paused) animX = (animX + 6) % 1000;
  g.fillStyle = colors[mode] || '#222';
  g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd166';
  g.fillRect(100 + animX, 420, 80, 80);
  g.fillStyle = '#fff';
  g.font = 'bold 54px sans-serif';
  g.fillText(mode.toUpperCase() + ' W' + wave + ' HP:' + hp + ' $' + money, 80, 140);
  if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.fillText('PAUSED', 500, 360); }
}
(function loop() { render(); requestAnimationFrame(loop); })();
window.__game = {
  step(dt) { simStep(dt); },
  state() { return { mode, wave, time: +t.toFixed(2), health: hp, money, result: mode === 'win' || mode === 'lose' ? mode : null, rendersDuringStep }; },
  upgrade() { if (money >= 60) { money -= 60; dmgPower += 2; return true; } return false; },
  go: {
    title() { mode = 'title'; paused = false; },
    play() { resetPlay(); },
    boss() { resetPlay(); wave = 4; hp = 15; money = 260; mode = 'boss'; },
    win() { resetPlay(); wave = 4; hp = 18; money = 340; mode = 'win'; },
    lose() { resetPlay(); wave = 3; hp = 0; money = 80; mode = 'lose'; },
  },
};
</script></body>`;

const sampleBotEsm = `
const TARGET_UPGRADES = { weak: 0, medium: 2, strong: 5 };
let bought = 0;
export default function play(state, api) {
  const cap = TARGET_UPGRADES[api.skill] ?? Math.round(api.level * 5);
  if (bought < cap && state.money >= 60) {
    if (api.game.upgrade()) bought++;
  }
}
`;

const sampleBotCjs = `
module.exports = function step(state, api) {
  if (api.level >= 0.5 && state.money >= 60) api.game.upgrade();
};
`;

test('runPlaytest --states + --bot runs in one command, creates labelled states-sheet.jpg and skill table', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-hooked-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  const botPath = path.join(dir, 'bot.mjs');
  const cjsBotPath = path.join(dir, 'bot.cjs');
  fs.writeFileSync(htmlPath, hookedGameHtml(), 'utf8');
  fs.writeFileSync(botPath, sampleBotEsm, 'utf8');
  fs.writeFileSync(cjsBotPath, sampleBotCjs, 'utf8');

  const t0 = Date.now();
  const proc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--states', 'title,play,boss,win,lose', '--bot', 'bot.mjs', '--skills', 'weak,medium,strong', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  const elapsedMs = Date.now() - t0;
  assert.equal(proc.status, 0, `stderr=${proc.stderr}\nstdout=${proc.stdout}`);
  assert.ok(elapsedMs < 30000, `expected <30s, took ${elapsedMs}ms`);

  const outLines = proc.stdout.trim().split(/\r?\n/);
  assert.ok(outLines.length < 25, `expected <25 stdout lines, got ${outLines.length}:\n${proc.stdout}`);
  assert.match(proc.stdout, /states-sheet\.jpg/);
  assert.match(proc.stdout, /\bweak\b/);
  assert.match(proc.stdout, /\bmedium\b/);
  assert.match(proc.stdout, /\bstrong\b/);

  const sheetAbs = path.join(dir, '.shots', 'playtest', 'states-sheet.jpg');
  assert.equal(fs.existsSync(sheetAbs), true, 'states-sheet.jpg must exist');
  const sheetBytes = fs.readFileSync(sheetAbs);
  assert.equal(sheetBytes[0], 0xff);
  assert.equal(sheetBytes[1], 0xd8);
  assert.ok(sheetBytes.length > 5000, `sheet too small: ${sheetBytes.length}`);

  // Also test JSON output + CJS bot + missing state graceful handling
  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    states: ['title', 'play', 'missingState'],
    bot: cjsBotPath,
    skills: ['weak', 'strong'],
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.states.captured, 2);
  assert.deepEqual(res.states.missing, ['missingState']);
  assert.equal(res.bot.runs.length, 2);
  assert.equal(res.bot.runs[0].skill, 'weak');
  assert.equal(res.bot.runs[0].result, 'lose');
  assert.equal(res.bot.runs[1].skill, 'strong');
  assert.equal(res.bot.runs[1].result, 'win');
  assert.ok(res.bot.runs[1].waves.length >= 2, 'per-wave snapshots recorded');
  assert.equal(res.bot.runs[1].finalState.rendersDuringStep, 0, 'no rendering during headless step');
});

test('runPlaytest --states and --bot report cleanly without crashing on unhooked game', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-unhooked-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  const botPath = path.join(dir, 'bot.js');
  fs.writeFileSync(htmlPath, canvasGame({ moving: true, pauses: true }), 'utf8');
  fs.writeFileSync(botPath, 'export default function play() {}', 'utf8');

  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    states: ['title', 'boss'],
    bot: botPath,
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.states.captured, 0);
  assert.deepEqual(res.states.missing, ['title', 'boss']);
  assert.equal(res.bot.skipped, true);
  assert.ok(res.warnings.length >= 1);
  assert.match(res.hookHint, /^window\.__game = \{.*step\(dt\).*state\(\).*go: \{ title\(\) \{\}, boss\(\) \{\} \} \};$/);
});

test('buildHookHint generates exact copyable snippets for every missing-hook case', () => {
  assert.equal(buildHookHint({ hookInfo: { hasGame: true, hasGo: true, hasStep: true, hasState: true }, statesList: ['title'], missingStates: [], wantBot: true, missingStep: false, missingState: false }), null);

  const noGame = buildHookHint({ hookInfo: { hasGame: false }, statesList: ['title', 'play', 'boss'], missingStates: ['title', 'play', 'boss'], wantBot: false });
  assert.equal(noGame, 'window.__game = { step(dt) { ... }, state() { return { wave, hp, money, over }; }, go: { title() {}, play() {}, boss() {} } };');

  const noGo = buildHookHint({ hookInfo: { hasGame: true, hasGo: false, hasStep: true, hasState: true }, statesList: ['title', 'boss'], missingStates: ['title', 'boss'] });
  assert.equal(noGo, 'go: { title() {}, boss() {} }');

  const noBotHooks = buildHookHint({ hookInfo: { hasGame: true, hasGo: true, hasStep: false, hasState: false }, wantBot: true, missingStep: true, missingState: true });
  assert.equal(noBotHooks, 'step(dt) { ... }, state() { return { wave, hp, money, over }; }');
});

test('playtest CLI prints exact copyable go: { ... } hint when window.__game exists without go', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-nogo-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const noGoGame = canvasGame({ moving: true, pauses: true })
    + '<script>window.__game = { step(dt) {}, state() { return { wave: 1, hp: 10, money: 0, over: false }; } };</script>';
  fs.writeFileSync(path.join(dir, 'index.html'), noGoGame, 'utf8');

  const textProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--states', 'title,play,boss', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(textProc.status, 0, `stderr=${textProc.stderr}\nstdout=${textProc.stdout}`);
  const lines = textProc.stdout.trim().split(/\r?\n/);
  assert.ok(lines.length < 25, `expected <25 stdout lines, got ${lines.length}:\n${textProc.stdout}`);
  assert.ok(
    textProc.stdout.includes('go: { title() {}, play() {}, boss() {} }'),
    `expected exact go: { ... } snippet in stdout:\n${textProc.stdout}`,
  );
  assert.ok(!textProc.stdout.includes('window.__game = {'), 'should suggest adding go: { ... } instead of redefining window.__game');

  const jsonProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--states', 'title,play,boss', '--duration', '2', '--json'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(jsonProc.status, 0, `stderr=${jsonProc.stderr}\nstdout=${jsonProc.stdout}`);
  const parsed = JSON.parse(jsonProc.stdout);
  assert.equal(parsed.hookHint, 'go: { title() {}, play() {}, boss() {} }');
});

test('playtest CLI prints exact copyable window.__game = { ... } hint when window.__game is missing for --states or --bot', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-nogame-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'index.html'), canvasGame({ moving: true, pauses: true }), 'utf8');
  fs.writeFileSync(path.join(dir, 'bot.js'), 'export default function play() {}', 'utf8');

  // 1) --states on game with NO window.__game
  const statesProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--states', 'title,boss', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(statesProc.status, 0, `stderr=${statesProc.stderr}\nstdout=${statesProc.stdout}`);
  assert.ok(statesProc.stdout.trim().split(/\r?\n/).length < 25, `too many lines:\n${statesProc.stdout}`);
  assert.ok(
    statesProc.stdout.includes('window.__game = { step(dt) { ... }, state() { return { wave, hp, money, over }; }, go: { title() {}, boss() {} } };'),
    `expected exact window.__game = { ... } snippet for --states:\n${statesProc.stdout}`,
  );

  // 2) --bot on game with NO window.__game
  const botProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--bot', 'bot.js', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(botProc.status, 0, `stderr=${botProc.stderr}\nstdout=${botProc.stdout}`);
  assert.ok(botProc.stdout.trim().split(/\r?\n/).length < 25, `too many lines:\n${botProc.stdout}`);
  assert.ok(
    botProc.stdout.includes('window.__game = { step(dt) { ... }, state() { return { wave, hp, money, over }; }, go: { title() {}, play() {}, boss() {}, win() {}, lose() {} } };'),
    `expected exact window.__game = { ... } snippet for --bot:\n${botProc.stdout}`,
  );

  // 3) --bot --json includes hookHint field
  const botJsonProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--bot', 'bot.js', '--duration', '2', '--json'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(botJsonProc.status, 0, `stderr=${botJsonProc.stderr}\nstdout=${botJsonProc.stdout}`);
  const parsed = JSON.parse(botJsonProc.stdout);
  assert.equal(
    parsed.hookHint,
    'window.__game = { step(dt) { ... }, state() { return { wave, hp, money, over }; }, go: { title() {}, play() {}, boss() {}, win() {}, lose() {} } };',
  );
});
