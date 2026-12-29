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
import {
  buildHookHint,
  checkBotSkillsAlike,
  detectEscapePause,
  extractBotResult,
  findBrowserExecutable,
  parseStateSteps,
  resolvePlaytestTarget,
  resolveSkillProfile,
  runPlaytest,
} from './playtest.mjs';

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

// =============================================================================
// RC5 Job 3: Fixed decision rate (rateHz), reaction delay, and all-skills-alike warning
// =============================================================================

test('resolveSkillProfile returns distinct cadence/delay for presets, aliases, and custom skills', () => {
  const skills = ['novice', 'normal', 'skilled'];
  const nov = resolveSkillProfile('novice', 0, skills);
  const nor = resolveSkillProfile('normal', 1, skills);
  const skl = resolveSkillProfile('skilled', 2, skills);

  assert.ok(nov.rateHz > 0 && nov.rateHz < nor.rateHz && nor.rateHz < skl.rateHz, `expected monotonic rateHz: ${JSON.stringify([nov, nor, skl])}`);
  assert.ok(nov.delay > nor.delay && nor.delay > skl.delay && skl.delay > 0, `expected monotonic delay: ${JSON.stringify([nov, nor, skl])}`);
  assert.ok(nov.rateHz <= 0.6 && nov.delay >= 1.0, `novice should be slow with >=1s reaction delay: ${JSON.stringify(nov)}`);
  assert.ok(skl.rateHz >= 4.0 && skl.delay <= 0.2, `skilled should be fast with <=0.2s reaction delay: ${JSON.stringify(skl)}`);

  // Aliases
  assert.deepEqual(resolveSkillProfile('weak', 0, ['weak', 'medium', 'strong']), nov);
  assert.deepEqual(resolveSkillProfile('medium', 1, ['weak', 'medium', 'strong']), nor);
  assert.deepEqual(resolveSkillProfile('strong', 2, ['weak', 'medium', 'strong']), skl);

  // Custom names interpolate monotonically by index
  const c0 = resolveSkillProfile('tierA', 0, ['tierA', 'tierB', 'tierC']);
  const c1 = resolveSkillProfile('tierB', 1, ['tierA', 'tierB', 'tierC']);
  const c2 = resolveSkillProfile('tierC', 2, ['tierA', 'tierB', 'tierC']);
  assert.ok(c0.rateHz < c1.rateHz && c1.rateHz < c2.rateHz);
  assert.ok(c0.delay > c1.delay && c1.delay > c2.delay);
});

test('checkBotSkillsAlike flags identical/near-identical outcomes and stays silent when skills diverge', () => {
  // Identical wins -> WARN
  const alikeWin = checkBotSkillsAlike([
    { skill: 'novice', result: 'win', time: 204, health: 20, wave: 9, finalState: { score: 1200 } },
    { skill: 'normal', result: 'win', time: 202, health: 20, wave: 9, finalState: { score: 1210 } },
    { skill: 'skilled', result: 'win', time: 200, health: 20, wave: 9, finalState: { score: 1220 } },
  ]);
  assert.match(alikeWin, /all skills ended alike/i);

  // Identical timeouts -> WARN
  const alikeTimeout = checkBotSkillsAlike([
    { skill: 'novice', result: 'timeout', time: 600, health: 20, wave: 1 },
    { skill: 'skilled', result: 'timeout', time: 600, health: 20, wave: 1 },
  ]);
  assert.match(alikeTimeout, /all skills ended alike/i);

  // Different results -> null
  assert.equal(checkBotSkillsAlike([
    { skill: 'novice', result: 'lose', time: 180, health: 0, wave: 5 },
    { skill: 'skilled', result: 'win', time: 250, health: 20, wave: 9 },
  ]), null);

  // Same result but meaningful time spread (>=10%) -> null
  assert.equal(checkBotSkillsAlike([
    { skill: 'novice', result: 'lose', time: 120, health: 0, wave: 4 },
    { skill: 'skilled', result: 'lose', time: 240, health: 0, wave: 4 },
  ]), null);

  // Same result & time, meaningful HP spread -> null
  assert.equal(checkBotSkillsAlike([
    { skill: 'novice', result: 'win', time: 205, health: 6, wave: 9 },
    { skill: 'skilled', result: 'win', time: 200, health: 20, wave: 9 },
  ]), null);

  // Single skill -> null
  assert.equal(checkBotSkillsAlike([
    { skill: 'normal', result: 'win', time: 200, health: 20, wave: 9 },
  ]), null);
});

// Reaction game where hazards telegraph for 0.75s every 3s: a single deterministic skill-agnostic bot
// dodges using delayed `state.hazard`, so cadence + reaction delay naturally separate novice/normal/skilled.
const reactionGameHtml = () => `<!doctype html>
<body style="margin:0;background:#091020"><canvas id="c" width="1280" height="720"></canvas><script>
const g = document.getElementById('c').getContext('2d');
let mode = 'play', paused = false, t = 0, hp = 5, wave = 1, score = 0;
let hazard = null, nextHazardAt = 2.0, playerLane = 0;
let dodges = 0, hits = 0;
function reset() {
  mode = 'play'; paused = false; t = 0; hp = 5; wave = 1; score = 0;
  hazard = null; nextHazardAt = 2.0; playerLane = 0; dodges = 0; hits = 0;
}
function simStep(dt) {
  if (mode !== 'play' || paused) return;
  t += dt;
  wave = Math.min(4, 1 + Math.floor(t / 7));
  if (!hazard && t >= nextHazardAt) {
    hazard = { lane: playerLane, strikeAt: t + 0.75, warnedAt: t };
  }
  if (hazard && t >= hazard.strikeAt) {
    if (playerLane === hazard.lane) { hp = Math.max(0, hp - 1); hits++; }
    else { dodges++; score += 100; }
    hazard = null;
    nextHazardAt = t + 2.2;
    if (hp <= 0) mode = 'lose';
  }
  if (mode === 'play' && t >= 26) mode = 'win';
}
addEventListener('keydown', (e) => { if (e.code === 'Escape') paused = !paused; });
let ax = 0;
(function loop() {
  if (!paused) ax = (ax + 5) % 900;
  g.fillStyle = '#13203b'; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd166'; g.fillRect(100 + ax, 320, 80, 80);
  if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.font = 'bold 54px sans-serif'; g.fillText('PAUSED', 500, 360); }
  requestAnimationFrame(loop);
})();
window.__game = {
  step(dt) { simStep(dt); },
  moveLane(l) { playerLane = l; },
  state() {
    return {
      mode, wave, time: +t.toFixed(3), health: hp, money: score, score,
      playerLane,
      hazard: hazard ? { lane: hazard.lane, warnedAt: +hazard.warnedAt.toFixed(3) } : null,
      dodges, hits,
      result: mode === 'win' || mode === 'lose' ? mode : null,
    };
  },
  go: {
    title() { mode = 'title'; paused = false; },
    play() { reset(); },
  },
};
</script></body>`;

test('runPlaytest --bot calls player at fixed rateHz with delayed state and emits botWarning when skills end alike', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-rc5-job3-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  fs.writeFileSync(htmlPath, reactionGameHtml(), 'utf8');

  // 1) Skill-agnostic deterministic reaction bot (NO skill/level check, NO rand()!)
  const reactionBotPath = path.join(dir, 'bot-react.mjs');
  fs.writeFileSync(reactionBotPath, `
let calls = 0;
let lagSum = 0;
let lagSamples = 0;
export default function play(s, api) {
  calls++;
  if (api.t > api.delay + 0.2 && typeof s.time === 'number') {
    lagSum += (api.t - s.time);
    lagSamples++;
  }
  api.game.__lastBotMeta = {
    calls,
    rateHz: api.rateHz,
    delay: api.delay,
    decisionDt: api.decisionDt,
    hasRng: typeof api.rng === 'function',
    avgLag: lagSamples > 0 ? +(lagSum / lagSamples).toFixed(3) : 0,
  };
  if (s.hazard && s.hazard.lane === s.playerLane) {
    api.game.moveLane(1 - s.hazard.lane);
  }
}
`, 'utf8');

  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    bot: reactionBotPath,
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.bot.runs.length, 3);
  const [nov, nor, skl] = res.bot.runs;

  // Verify fixed decision cadence per game second
  assert.ok(nov.rateHz < nor.rateHz && nor.rateHz < skl.rateHz);
  assert.ok(nov.delay > nor.delay && nor.delay > skl.delay);
  assert.ok(Math.abs(nov.decisions - Math.floor(nov.time * nov.rateHz)) <= 2, `novice decisions=${nov.decisions} vs time*rateHz=${nov.time * nov.rateHz}`);
  assert.ok(Math.abs(skl.decisions - Math.floor(skl.time * skl.rateHz)) <= 2, `skilled decisions=${skl.decisions} vs time*rateHz=${skl.time * skl.rateHz}`);

  // Verify reaction delay actually separates outcomes on the SAME skill-agnostic bot!
  assert.equal(nov.result, 'lose', `novice should lose due to 1.2s delay + slow cadence, got ${JSON.stringify(nov)}`);
  assert.equal(skl.result, 'win', `skilled should win due to 0.12s delay + fast cadence, got ${JSON.stringify(skl)}`);
  assert.ok(skl.health > nov.health, `skilled hp (${skl.health}) should exceed novice hp (${nov.health})`);
  assert.ok(!res.botWarning, `expected no botWarning when skills clearly diverge, got: ${res.botWarning}`);

  // 2) All-skills-alike bot triggers WARN in BOTH compact stdout and --json (botWarning)
  const noopBotPath = path.join(dir, 'bot-noop.mjs');
  fs.writeFileSync(noopBotPath, 'export default function play() {}', 'utf8');

  const textProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--bot', 'bot-noop.mjs', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(textProc.status, 0, `stderr=${textProc.stderr}\nstdout=${textProc.stdout}`);
  assert.ok(textProc.stdout.trim().split(/\r?\n/).length < 25, `too many stdout lines:\n${textProc.stdout}`);
  assert.match(textProc.stdout, /WARN:\s*all skills ended alike/i, `expected WARN in stdout:\n${textProc.stdout}`);

  const jsonProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--bot', 'bot-noop.mjs', '--duration', '2', '--json'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(jsonProc.status, 0, `stderr=${jsonProc.stderr}\nstdout=${jsonProc.stdout}`);
  const parsed = JSON.parse(jsonProc.stdout);
  assert.match(parsed.botWarning || '', /all skills ended alike/i, `expected botWarning in JSON:\n${jsonProc.stdout}`);
});

// =============================================================================
// RC5 Job 4: Arbitrary go names + clicks/keys/waits between shots on ONE sheet
// =============================================================================

test('parseStateSteps parses arbitrary go names, click/rclick/move/key/wait/step, shot:, and label=combo syntax', () => {
  const plain = parseStateSteps('title,shop,spell,upgrade,wave3');
  assert.deepEqual(plain.map((s) => [s.type, s.name]), [
    ['go', 'title'],
    ['go', 'shop'],
    ['go', 'spell'],
    ['go', 'upgrade'],
    ['go', 'wave3'],
  ]);

  const seq = parseStateSteps('play,click:560x442,wait:0.3,shot:menu,move:820x360,key:Space,wait:200ms,shot:spell,rclick:700:500,step:2,shot:after');
  assert.deepEqual(seq, [
    { type: 'go', name: 'play', capture: true },
    { type: 'click', x: 560, y: 442, button: 'left', raw: 'click:560x442' },
    { type: 'wait', ms: 300, raw: 'wait:0.3' },
    { type: 'shot', name: 'menu' },
    { type: 'move', x: 820, y: 360, raw: 'move:820x360' },
    { type: 'key', key: 'Space', raw: 'key:Space' },
    { type: 'wait', ms: 200, raw: 'wait:200ms' },
    { type: 'shot', name: 'spell' },
    { type: 'click', x: 700, y: 500, button: 'right', raw: 'rclick:700:500' },
    { type: 'step', sec: 2, raw: 'step:2' },
    { type: 'shot', name: 'after' },
  ]);

  const combo = parseStateSteps('title,menu=play+click:560x442+wait:0.2,pause=key:esc');
  assert.deepEqual(combo, [
    { type: 'go', name: 'title', capture: true },
    { type: 'go', name: 'play', capture: false },
    { type: 'click', x: 560, y: 442, button: 'left', raw: 'click:560x442' },
    { type: 'wait', ms: 200, raw: 'wait:0.2' },
    { type: 'shot', name: 'menu' },
    { type: 'key', key: 'Escape', raw: 'key:esc' },
    { type: 'shot', name: 'pause' },
  ]);

  // Trailing uncaptured action auto-captures a shot so it isn't silently dropped
  const trailing = parseStateSteps('play,key:Escape');
  assert.deepEqual(trailing, [
    { type: 'go', name: 'play', capture: true },
    { type: 'key', key: 'Escape', raw: 'key:Escape' },
    { type: 'shot', name: 'key:Escape' },
  ]);
});

const interactiveMomentsHtml = () => `<!doctype html>
<body style="margin:0;background:#091020"><canvas id="c" width="1280" height="720"></canvas><script>
const cv = document.getElementById('c');
const g = cv.getContext('2d');
let mode = 'title', paused = false, menuOpen = false, spellCast = false, spellAt = null, mouse = { x: 640, y: 360 };
let ax = 0;
function toCanvas(e) {
  const r = cv.getBoundingClientRect();
  return { x: Math.round((e.clientX - r.left) * cv.width / r.width), y: Math.round((e.clientY - r.top) * cv.height / r.height) };
}
cv.addEventListener('mousemove', (e) => { mouse = toCanvas(e); });
cv.addEventListener('mousedown', (e) => {
  mouse = toCanvas(e);
  if (mode === 'play' && !paused && Math.hypot(mouse.x - 560, mouse.y - 440) < 70) {
    menuOpen = !menuOpen;
  }
});
addEventListener('keydown', (e) => {
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) { mode = 'play'; return; }
  if (e.code === 'Escape') { paused = !paused; return; }
  if (mode === 'play' && !paused && e.code === 'Space') { spellCast = true; spellAt = { ...mouse }; }
});
const bg = { title: '#1b2a4a', shop: '#3d2c1e', play: '#1e3f20', wave3: '#2e1f47' };
(function loop() {
  if (!paused) ax = (ax + 5) % 900;
  g.fillStyle = bg[mode] || '#222'; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd166'; g.fillRect(100 + ax, 560, 60, 60);
  // Clickable tower pad at (560, 440)
  g.fillStyle = '#5eead4'; g.fillRect(520, 400, 80, 80);
  if (menuOpen) { g.fillStyle = '#f59e0b'; g.fillRect(420, 220, 360, 150); g.fillStyle = '#111'; g.font = 'bold 34px sans-serif'; g.fillText('UPGRADE MENU', 460, 305); }
  if (spellCast && spellAt) { g.fillStyle = '#ef4444'; g.beginPath(); g.arc(spellAt.x, spellAt.y, 75, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff'; g.font = 'bold 48px sans-serif'; g.fillText(mode.toUpperCase(), 60, 90);
  if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.fillText('PAUSED', 500, 360); }
  requestAnimationFrame(loop);
})();
window.__game = {
  step() {},
  state() { return { mode, paused, menuOpen, spellCast, spellAt, wave: mode === 'wave3' ? 3 : 1, hp: 20, money: 250 }; },
  go: {
    title() { mode = 'title'; paused = false; menuOpen = false; spellCast = false; },
    shop() { mode = 'shop'; paused = false; menuOpen = false; spellCast = false; },
    play() { mode = 'play'; paused = false; menuOpen = false; spellCast = false; },
    wave3() { mode = 'wave3'; paused = false; menuOpen = false; spellCast = false; },
  },
};
</script></body>`;

test('runPlaytest --states captures arbitrary go names plus clicks, moves, keys, and combos on ONE contact sheet', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-rc5-job4-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  fs.writeFileSync(htmlPath, interactiveMomentsHtml(), 'utf8');

  const statesExpr = 'title,shop,play,click:560x440,wait:0.1,shot:upgrade,move:820x360,key:Space,wait:0.1,shot:spell,wave3,pause=key:Escape+wait:0.1';
  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    states: statesExpr,
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.states.count, 7);
  assert.equal(res.states.captured, 7);
  assert.deepEqual(res.states.missing, []);
  assert.deepEqual(res.states.items.map((x) => x.name), ['title', 'shop', 'play', 'upgrade', 'spell', 'wave3', 'pause']);
  assert.equal(res.states.items.find((x) => x.name === 'shop').state.mode, 'shop');
  assert.equal(res.states.items.find((x) => x.name === 'upgrade').state.menuOpen, true);
  assert.equal(res.states.items.find((x) => x.name === 'spell').state.spellCast, true);
  assert.deepEqual(res.states.items.find((x) => x.name === 'spell').state.spellAt, { x: 820, y: 360 });
  assert.equal(res.states.items.find((x) => x.name === 'wave3').state.wave, 3);
  assert.equal(res.states.items.find((x) => x.name === 'pause').state.paused, true);

  const sheetAbs = path.join(dir, '.shots', 'playtest', 'states-sheet.jpg');
  assert.equal(fs.existsSync(sheetAbs), true);
  assert.ok(fs.statSync(sheetAbs).size > 8000);

  // Also test actions + shot: work cleanly on an UNHOOKED game (no window.__game at all!)
  const plainPath = path.join(dir, 'plain.html');
  fs.writeFileSync(plainPath, canvasGame({ moving: true, pauses: true }), 'utf8');
  const unhookedRes = await runPlaytest(plainPath, {
    cwd: dir,
    duration: 2,
    states: 'key:Escape,wait:0.15,shot:paused,key:Escape,wait:0.15,shot:resumed',
  });
  assert.equal(unhookedRes.ok, true, unhookedRes.failures.join(' | '));
  assert.equal(unhookedRes.states.captured, 2);
  assert.deepEqual(unhookedRes.states.items.map((x) => x.name), ['paused', 'resumed']);
  assert.equal(unhookedRes.hookHint, undefined);
});

// =============================================================================
// RC5 Bugfix: playtest --bot must report `lose` (not `timeout`) when hp <= 0
// =============================================================================

test('extractBotResult maps hp/health/lives/baseHp <= 0 to lose without breaking win, timeout, or non-finite states', () => {
  // hp/health/lives/baseHp <= 0 -> lose (with or without over)
  assert.equal(extractBotResult({ hp: 0, over: true }), 'lose');
  assert.equal(extractBotResult({ hp: 0, over: false }), 'lose');
  assert.equal(extractBotResult({ hp: 0 }), 'lose');
  assert.equal(extractBotResult({ hp: -3 }), 'lose');
  assert.equal(extractBotResult({ health: 0, over: false }), 'lose');
  assert.equal(extractBotResult({ lives: 0 }), 'lose');
  assert.equal(extractBotResult({ baseHp: 0 }), 'lose');
  assert.equal(extractBotResult({ hp: 10, baseHp: 0 }), 'lose');
  assert.equal(extractBotResult({ hp: 10, lives: 0 }), 'lose');
  assert.equal(extractBotResult({ gate: 0, over: true }), 'lose');
  assert.equal(extractBotResult({ hp: 0, lives: 2, over: true }), 'lose');

  // Explicit win takes precedence even if hp === 0
  assert.equal(extractBotResult({ hp: 0, won: true }), 'win');
  assert.equal(extractBotResult({ hp: 0, result: 'win' }), 'win');
  assert.equal(extractBotResult({ hp: 0, mode: 'victory' }), 'win');
  assert.equal(extractBotResult({ hp: 10, won: true }), 'win');
  assert.equal(extractBotResult({ hp: 10, result: 'clear' }), 'win');

  // Explicit lose still works when hp > 0
  assert.equal(extractBotResult({ hp: 5, over: true, won: false }), 'lose');
  assert.equal(extractBotResult({ hp: 5, mode: 'game_over' }), 'lose');
  assert.equal(extractBotResult({ hp: 5, result: 'defeat' }), 'lose');

  // Still-running / non-fatal states -> null (allow stepping or timeout)
  assert.equal(extractBotResult({ hp: 5, over: false }), null);
  assert.equal(extractBotResult({ hp: 0.04, over: false }), null);
  assert.equal(extractBotResult({ hp: 0, lives: 2, over: false }), null);
  assert.equal(extractBotResult({ gate: 0, over: false }), null);
  assert.equal(extractBotResult({ shield: 0, hp: 5 }), null);
  assert.equal(extractBotResult({ hp: NaN, health: null, lives: '0', baseHp: undefined }), null);
  assert.equal(extractBotResult(null), null);
});

const hpOutcomeScenariosHtml = () => `<!doctype html>
<body style="margin:0;background:#091020"><canvas id="c" width="1280" height="720"></canvas><script>
const g = document.getElementById('c').getContext('2d');
let paused = false, ax = 0;
addEventListener('keydown', (e) => { if (e.code === 'Escape') paused = !paused; });
(function loop() {
  if (!paused) ax = (ax + 5) % 900;
  g.fillStyle = '#13203b'; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd166'; g.fillRect(100 + ax, 320, 80, 80);
  if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.font = 'bold 54px sans-serif'; g.fillText('PAUSED', 500, 360); }
  requestAnimationFrame(loop);
})();

const SCENARIOS = [
  'over-hp0',        // hp -> 0, over = true, no won/result/mode
  'noover-hp0',      // hp -> 0, over = false (game forgot to set over)
  'basehp0',         // baseHp -> 0, over = false
  'lives0',          // lives -> 0, over = false
  'health0-final',   // health -> 0 right at maxTime boundary (over = false)
  'survive-timeout', // hp stays > 0 until maxTime -> timeout
  'win-won',         // won: true (even with hp: 0) -> win
  'win-result',      // result: 'win' (even with hp: 0) -> win
];
let runIdx = -1;
let scenario = SCENARIOS[0];
let t = 0, hp = 5, over = false, won = undefined, result = undefined;

window.__game = {
  step(dt) {
    t += dt;
    if (scenario === 'over-hp0' && t >= 2) { hp = 0; over = true; }
    else if (scenario === 'noover-hp0' && t >= 2) { hp = 0; over = false; }
    else if (scenario === 'basehp0' && t >= 2) { hp = 0; over = false; }
    else if (scenario === 'lives0' && t >= 2) { hp = 0; over = false; }
    else if (scenario === 'health0-final' && t >= 5 - 1e-6) { hp = 0; over = false; }
    else if (scenario === 'win-won' && t >= 2) { hp = 0; over = true; won = true; }
    else if (scenario === 'win-result' && t >= 2) { hp = 0; over = true; result = 'win'; }
  },
  state() {
    const base = { wave: 1, time: +t.toFixed(2), money: 100, over };
    if (scenario === 'basehp0') return { ...base, baseHp: hp };
    if (scenario === 'lives0') return { ...base, lives: hp };
    if (scenario === 'health0-final') return { ...base, health: hp };
    if (won !== undefined) return { ...base, hp, won };
    if (result !== undefined) return { ...base, hp, result };
    return { ...base, hp };
  },
  go: {
    play() {
      runIdx++;
      scenario = SCENARIOS[runIdx] || 'survive-timeout';
      t = 0; hp = 5; over = false; won = undefined; result = undefined;
    },
  },
};
</script></body>`;

test('runPlaytest --bot stops and reports lose (not timeout) when hp/health/lives/baseHp <= 0, while preserving timeout and win', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-hp0-lose-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  const botPath = path.join(dir, 'bot.mjs');
  fs.writeFileSync(htmlPath, hpOutcomeScenariosHtml(), 'utf8');
  fs.writeFileSync(botPath, 'export default function play() {}', 'utf8');

  const skills = [
    'over-hp0',
    'noover-hp0',
    'basehp0',
    'lives0',
    'health0-final',
    'survive-timeout',
    'win-won',
    'win-result',
  ];
  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    bot: botPath,
    skills,
    botMaxTime: 5,
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.equal(res.bot.runs.length, skills.length);
  const bySkill = Object.fromEntries(res.bot.runs.map((r) => [r.skill, r]));

  // 1) hp = 0, over = true (no won/result) -> lose, stops immediately
  assert.equal(bySkill['over-hp0'].result, 'lose', `over-hp0: ${JSON.stringify(bySkill['over-hp0'])}`);
  assert.equal(bySkill['over-hp0'].health, 0);
  assert.ok(bySkill['over-hp0'].time < 3, `expected early stop on over-hp0, got ${bySkill['over-hp0'].time}s`);

  // 2) hp = 0, over = false (game forgot to set over) -> lose, stops immediately
  assert.equal(bySkill['noover-hp0'].result, 'lose', `noover-hp0: ${JSON.stringify(bySkill['noover-hp0'])}`);
  assert.equal(bySkill['noover-hp0'].health, 0);
  assert.ok(bySkill['noover-hp0'].time < 3, `expected early stop on noover-hp0, got ${bySkill['noover-hp0'].time}s`);

  // 3) baseHp = 0 without over -> lose, stops immediately
  assert.equal(bySkill['basehp0'].result, 'lose', `basehp0: ${JSON.stringify(bySkill['basehp0'])}`);
  assert.equal(bySkill['basehp0'].health, 0);
  assert.ok(bySkill['basehp0'].time < 3, `expected early stop on basehp0, got ${bySkill['basehp0'].time}s`);

  // 4) lives = 0 without over -> lose, stops immediately
  assert.equal(bySkill['lives0'].result, 'lose', `lives0: ${JSON.stringify(bySkill['lives0'])}`);
  assert.equal(bySkill['lives0'].health, 0);
  assert.ok(bySkill['lives0'].time < 3, `expected early stop on lives0, got ${bySkill['lives0'].time}s`);

  // 5) health = 0 right at maxTime loop termination (over = false) -> lose, NOT timeout
  assert.equal(bySkill['health0-final'].result, 'lose', `health0-final: ${JSON.stringify(bySkill['health0-final'])}`);
  assert.equal(bySkill['health0-final'].health, 0);

  // 6) Survives with hp > 0 until maxTime -> still timeout
  assert.equal(bySkill['survive-timeout'].result, 'timeout', `survive-timeout: ${JSON.stringify(bySkill['survive-timeout'])}`);
  assert.equal(bySkill['survive-timeout'].health, 5);
  assert.ok(bySkill['survive-timeout'].time >= 4.9);

  // 7) Explicit win via won: true or result: 'win' -> still win (even if hp === 0)
  assert.equal(bySkill['win-won'].result, 'win', `win-won: ${JSON.stringify(bySkill['win-won'])}`);
  assert.equal(bySkill['win-result'].result, 'win', `win-result: ${JSON.stringify(bySkill['win-result'])}`);
});
