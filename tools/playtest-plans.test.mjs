import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib/cli.mjs';
import {
  DEFAULT_PLANS,
  checkBotOutcomes,
  extractBotResult,
  findBrowserExecutable,
  isNothingPlan,
  runPlaytest,
  summarizeBotState,
} from './playtest.mjs';

const PLAYTEST_CLI = fileURLToPath(new URL('./playtest.mjs', import.meta.url));
const executablePath = findBrowserExecutable();

test('extractBotResult recognizes string state.over and state.scene while preserving hp <= 0 lose', () => {
  assert.equal(extractBotResult({ over: 'win', hp: 20, mode: 'results' }), 'win');
  assert.equal(extractBotResult({ over: 'victory', hp: 15 }), 'win');
  assert.equal(extractBotResult({ over: 'lose', hp: 0, mode: 'results' }), 'lose');
  assert.equal(extractBotResult({ over: 'lose', hp: 5 }), 'lose');
  assert.equal(extractBotResult({ scene: 'win', hp: 20 }), 'win');
  assert.equal(extractBotResult({ scene: 'lose', hp: 20 }), 'lose');
  assert.equal(extractBotResult({ hp: 0, over: false }), 'lose');
  assert.equal(extractBotResult({ hp: 20, over: false, scene: 'play' }), null);
  assert.equal(extractBotResult({ hp: 20, over: '', scene: 'play' }), null);
});

test('isNothingPlan identifies idle/nothing plan aliases cleanly', () => {
  assert.deepEqual(DEFAULT_PLANS, ['good', 'poor', 'nothing']);
  for (const name of ['nothing', 'Nothing', 'none', 'idle', 'afk', 'noop']) {
    assert.equal(isNothingPlan(name), true, `expected ${name} to be a nothing plan`);
  }
  for (const name of ['good', 'poor', 'weak', 'normal', 'towersOnly', '']) {
    assert.equal(isNothingPlan(name), false, `expected ${name} NOT to be a nothing plan`);
  }
});

test('summarizeBotState extracts towers, enemies, bossHp, kills, and stars across common state shapes', () => {
  // Numeric towers/enemies/boss (g1-M1 shape)
  assert.deepEqual(
    summarizeBotState({ towers: 7, enemies: 4, boss: 420, kills: 112, stars: 3 }),
    { stars: 3, towers: 7, kills: 112, enemies: 4, bossHp: 420 },
  );
  // Sparse array towers + object array enemies + boss object (g1-P2 shape)
  assert.deepEqual(
    summarizeBotState({
      towers: [null, { kind: 'archer', lv: 2 }, null, { kind: 'frost', lv: 1 }],
      enemies: [{ type: 'goblin' }, { type: 'troll' }],
      boss: { x: 800, y: 500, hp: 185.6 },
      stars: 0,
    }),
    { stars: 0, towers: 2, kills: null, enemies: 2, bossHp: 186 },
  );
  // Full plot-object array where empty plots have type: null (g1-M2 shape)
  assert.deepEqual(
    summarizeBotState({
      towers: [{ type: null, lvl: 0 }, { type: 'archer', lvl: 1 }, { type: '', lvl: 0 }, { type: 'bell', lvl: 2 }],
      enemies: [],
    }),
    { stars: null, towers: 2, kills: null, enemies: 0, bossHp: null },
  );
});

test('checkBotOutcomes warns on poor/nothing win, good loss/timeout, and all-alike runs', () => {
  // Healthy separation -> zero warnings
  assert.deepEqual(checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'win', wave: 9, time: 310, health: 20 },
    { plan: 'poor', skill: 'normal', result: 'lose', wave: 6, time: 210, health: 0 },
    { plan: 'nothing', skill: 'normal', result: 'lose', wave: 3, time: 85, health: 0 },
  ]), []);

  // Poor wins (even with lower HP so not alike) -> warn poor won
  const poorWon = checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'win', wave: 9, time: 310, health: 20 },
    { plan: 'poor', skill: 'normal', result: 'win', wave: 9, time: 340, health: 6 },
    { plan: 'nothing', skill: 'normal', result: 'lose', wave: 3, time: 85, health: 0 },
  ]);
  assert.equal(poorWon.length, 1);
  assert.match(poorWon[0], /plan "poor" won/i);

  // Nothing wins -> warn nothing won
  const nothingWon = checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'win', wave: 9, time: 300, health: 20 },
    { plan: 'poor', skill: 'normal', result: 'lose', wave: 4, time: 140, health: 0 },
    { plan: 'nothing', skill: 'normal', result: 'win', wave: 9, time: 400, health: 5 },
  ]);
  assert.equal(nothingWon.length, 1);
  assert.match(nothingWon[0], /plan "nothing" won/i);

  // Good loses -> warn good lost
  const goodLost = checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'lose', wave: 8, time: 275, health: 0 },
    { plan: 'poor', skill: 'normal', result: 'lose', wave: 5, time: 165, health: 0 },
    { plan: 'nothing', skill: 'normal', result: 'lose', wave: 2, time: 60, health: 0 },
  ]);
  assert.equal(goodLost.length, 1);
  assert.match(goodLost[0], /plan "good" lost/i);

  // Good times out -> warn good did not win
  const goodTimeout = checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'timeout', wave: 9, time: 600, health: 12 },
    { plan: 'nothing', skill: 'normal', result: 'lose', wave: 2, time: 60, health: 0 },
  ]);
  assert.equal(goodTimeout.length, 1);
  assert.match(goodTimeout[0], /plan "good" did not win/i);

  // All three plans win identically -> warns poor, nothing, AND all plans ended alike
  const allEasy = checkBotOutcomes([
    { plan: 'good', skill: 'normal', result: 'win', wave: 9, time: 300, health: 20 },
    { plan: 'poor', skill: 'normal', result: 'win', wave: 9, time: 302, health: 20 },
    { plan: 'nothing', skill: 'normal', result: 'win', wave: 9, time: 304, health: 20 },
  ]);
  assert.ok(allEasy.some((w) => /plan "poor" won/i.test(w)), `missing poor warning: ${JSON.stringify(allEasy)}`);
  assert.ok(allEasy.some((w) => /plan "nothing" won/i.test(w)), `missing nothing warning: ${JSON.stringify(allEasy)}`);
  assert.ok(allEasy.some((w) => /all plans ended alike/i.test(w)), `missing alike warning: ${JSON.stringify(allEasy)}`);

  // Multiple speeds include speed tag when warning
  const multiSpeed = checkBotOutcomes([
    { plan: 'good', skill: 'slow', result: 'lose', wave: 7, time: 220, health: 0 },
    { plan: 'good', skill: 'fast', result: 'win', wave: 9, time: 280, health: 18 },
  ]);
  assert.equal(multiSpeed.length, 1);
  assert.match(multiSpeed[0], /plan "good" \(slow\) lost/i);

  // Legacy skill-only mode preserves "all skills ended alike" wording
  const legacyAlike = checkBotOutcomes([
    { plan: null, skill: 'novice', result: 'win', wave: 9, time: 310, health: 20 },
    { plan: null, skill: 'skilled', result: 'win', wave: 9, time: 305, health: 20 },
  ]);
  assert.equal(legacyAlike.length, 1);
  assert.match(legacyAlike[0], /all skills ended alike/i);
});

test('parseArgs and --help support --plans and --speed cleanly within help length bounds', () => {
  const parsed = parseArgs([
    'games/td/dist/index.html',
    '--bot', 'bot.js',
    '--plans', 'good,poor,nothing',
    '--speed', 'fast',
    '--json',
  ]);
  assert.equal(parsed.plans, 'good,poor,nothing');
  assert.equal(parsed.speed, 'fast');
  assert.equal(parsed.bot, 'bot.js');

  const help = spawnSync(process.execPath, [PLAYTEST_CLI, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  assert.ok(help.stdout.includes('--plans'), 'Help missing --plans');
  assert.ok(help.stdout.includes('--speed'), 'Help missing --speed');
  assert.ok(help.stdout.length >= 1500 && help.stdout.length <= 2100, `Unexpected help length: ${help.stdout.length}`);
});

// Configurable tower-defence fixture where choices (mix/upgrade/spell) matter more than click speed,
// and state.over uses 'win'/'lose' strings (like real ab6 games g1-P2 and g1-M2).
const tdFixtureHtml = ({ wavePressure = [3, 7, 11, 16] } = {}) => `<!doctype html>
<body style="margin:0;background:#0b1022"><canvas id="c" width="1280" height="720"></canvas><script>
const g = document.getElementById('c').getContext('2d');
const PRESSURE = ${JSON.stringify(wavePressure)};
let paused = false, ax = 0;
let wave = 0, t = 0, waveT = 0, hp = 20, money = 180, kills = 0, over = '', stars = 0;
let towers = [null, null, null, null];
let enemies = [];
let boss = null;
let spellBoost = 0;

function reset() {
  paused = false; wave = 1; t = 0; waveT = 0; hp = 20; money = 180; kills = 0; over = ''; stars = 0;
  towers = [null, null, null, null];
  enemies = [{ type: 'goblin', hp: 20 }];
  boss = null;
  spellBoost = 0;
}
function power() {
  let p = spellBoost;
  const kinds = new Set();
  for (const tw of towers) {
    if (!tw) continue;
    p += tw.kind === 'frost' ? 2 * tw.lv : 3 * tw.lv;
    kinds.add(tw.kind);
  }
  if (kinds.size >= 2) p += 3; // synergy bonus for mixing towers
  return p;
}
function simStep(dt) {
  if (paused || over) return;
  t += dt;
  waveT += dt;
  spellBoost = Math.max(0, spellBoost - dt * 0.4);
  if (wave === PRESSURE.length && !boss) boss = { hp: Math.max(0, PRESSURE[wave - 1] * 25 - power() * 18) };
  if (waveT >= 10) {
    waveT -= 10;
    const req = PRESSURE[wave - 1] ?? 10;
    const p = power();
    const leak = Math.max(0, Math.round(req - p));
    hp = Math.max(0, hp - leak);
    kills += Math.max(0, Math.round(Math.min(req, p) * 2));
    money += 90;
    if (wave === PRESSURE.length && boss) {
      boss.hp = Math.max(0, Math.round(boss.hp - p * 15));
      if (boss.hp === 0) boss = null;
    }
    if (hp <= 0) {
      over = 'lose';
      enemies = Array.from({ length: Math.max(1, leak) }, () => ({ type: 'raider', hp: 40 }));
    } else if (wave >= PRESSURE.length) {
      over = 'win';
      stars = hp >= 18 ? 3 : hp >= 10 ? 2 : 1;
      enemies = [];
      boss = null;
    } else {
      wave++;
      enemies = [{ type: 'goblin', hp: 20 * wave }, { type: 'orc', hp: 35 * wave }];
      if (wave === PRESSURE.length) boss = { hp: req * 30 };
    }
  }
}
addEventListener('keydown', (e) => { if (e.code === 'Escape') paused = !paused; });
(function loop() {
  if (!paused) ax = (ax + 5) % 900;
  g.fillStyle = '#142038'; g.fillRect(0, 0, 1280, 720);
  g.fillStyle = '#ffd166'; g.fillRect(100 + ax, 320, 80, 80);
  if (paused) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.font = 'bold 54px sans-serif'; g.fillText('PAUSED', 500, 360); }
  requestAnimationFrame(loop);
})();
reset();
window.__game = {
  step(dt) { simStep(dt); },
  build(slot, kind) {
    if (over || towers[slot] || money < 70) return false;
    money -= 70; towers[slot] = { kind, lv: 1 }; return true;
  },
  upgrade(slot) {
    if (over || !towers[slot] || towers[slot].lv >= 3 || money < 80) return false;
    money -= 80; towers[slot].lv++; return true;
  },
  spell() { if (!over) spellBoost = 3; },
  state() {
    return {
      mode: over ? 'results' : 'play',
      wave, time: +t.toFixed(2), hp, money, over, stars, kills,
      towers: towers.map((tw) => tw && { kind: tw.kind, lv: tw.lv }),
      enemies,
      boss,
      planCheck: window.__game?.__botPlanCheck || null,
    };
  },
  go: {
    title() { reset(); },
    play() { reset(); if (window.__game) window.__game.__botPlanCheck = null; },
  },
};
</script></body>`;

// Bot intentionally omits explicit `plan === 'nothing'` check so we ALSO verify built-in nothing handling!
const choiceBotJs = `
const seen = [];
export default function play(s, api, thirdPlan) {
  if (s.over) return;
  if (seen.length === 0) {
    api.game.__botPlanCheck = { apiPlan: api.plan, statePlan: s.plan, argPlan: thirdPlan, speed: api.speed };
  }
  seen.push(api.plan);
  if (api.plan === 'poor') {
    // Only builds one basic archer and never upgrades or casts spells
    if (!s.towers[0]) api.game.build(0, 'archer');
    return;
  }
  // Default / 'good' plan: build mixed towers, upgrade, cast spell
  const buildOrder = [[0, 'archer'], [1, 'frost'], [2, 'archer'], [3, 'frost']];
  for (const [i, k] of buildOrder) {
    if (!s.towers[i]) { api.game.build(i, k); return; }
  }
  for (let i = 0; i < s.towers.length; i++) {
    if (s.towers[i] && s.towers[i].lv < 3) { api.game.upgrade(i); return; }
  }
  api.game.spell();
}
`;

test('runPlaytest --plans runs one row per plan with separate speed, built-in nothing, and wave/balance telemetry', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-plans-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const htmlPath = path.join(dir, 'index.html');
  const botPath = path.join(dir, 'bot.mjs');
  fs.writeFileSync(htmlPath, tdFixtureHtml(), 'utf8');
  fs.writeFileSync(botPath, choiceBotJs, 'utf8');

  // 1) CLI text output with --plans good,poor,nothing (default single speed = normal)
  const proc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'index.html', '--bot', 'bot.mjs', '--plans', 'good,poor,nothing', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(proc.status, 0, `stderr=${proc.stderr}\nstdout=${proc.stdout}`);
  const lines = proc.stdout.trim().split(/\r?\n/);
  assert.ok(lines.length < 25, `expected <25 stdout lines, got ${lines.length}:\n${proc.stdout}`);
  assert.match(proc.stdout, /3 plan\(s\), speed normal/i, `expected speed shown separately:\n${proc.stdout}`);
  assert.match(proc.stdout, /^\s+good\s+win\b/m, `expected good win row:\n${proc.stdout}`);
  assert.match(proc.stdout, /^\s+poor\s+lose\b/m, `expected poor lose row:\n${proc.stdout}`);
  assert.match(proc.stdout, /^\s+nothing\s+lose\b/m, `expected nothing lose row:\n${proc.stdout}`);
  assert.match(proc.stdout, /3\*/, `expected stars in detail column:\n${proc.stdout}`);
  assert.match(proc.stdout, /\btw\b|\d+tw/, `expected tower count in detail column:\n${proc.stdout}`);
  assert.match(proc.stdout, /\d+@\d+:\d+\/\d+/, `expected w@t:hp/$ wave trace:\n${proc.stdout}`);
  assert.ok(!/WARN:/i.test(proc.stdout), `expected 0 warnings for balanced plans:\n${proc.stdout}`);

  // 2) Programmatic JSON + separate --speed fast
  const res = await runPlaytest(htmlPath, {
    cwd: dir,
    duration: 2,
    bot: botPath,
    plans: ['good', 'poor', 'nothing'],
    speed: 'fast',
  });
  assert.equal(res.ok, true, res.failures.join(' | '));
  assert.deepEqual(res.botWarnings, []);
  assert.equal(res.botWarning, undefined);
  assert.deepEqual(res.bot.plans, ['good', 'poor', 'nothing']);
  assert.deepEqual(res.bot.speeds, ['fast']);
  assert.equal(res.bot.runs.length, 3);

  const [good, poor, nothing] = res.bot.runs;
  assert.equal(good.plan, 'good');
  assert.equal(good.speed, 'fast');
  assert.equal(good.rateHz, 5);
  assert.equal(good.result, 'win');
  assert.deepEqual(good.finalState.planCheck, { apiPlan: 'good', statePlan: 'good', argPlan: 'good', speed: 'fast' });
  assert.equal(good.summary.stars, 3);
  assert.equal(good.summary.towers, 4);
  assert.ok(good.summary.kills > 0);
  assert.ok(good.waves.length >= 4);
  assert.equal(typeof good.waves[0].time, 'number');

  assert.equal(poor.plan, 'poor');
  assert.equal(poor.speed, 'fast');
  assert.equal(poor.result, 'lose');
  assert.deepEqual(poor.finalState.planCheck, { apiPlan: 'poor', statePlan: 'poor', argPlan: 'poor', speed: 'fast' });
  assert.equal(poor.summary.towers, 1);
  assert.ok(poor.summary.leaksWaves.length >= 1, `expected leak waves recorded: ${JSON.stringify(poor.summary)}`);

  // Built-in nothing plan did NOT call botFn even though choiceBotJs didn't check for 'nothing'
  assert.equal(nothing.plan, 'nothing');
  assert.equal(nothing.speed, 'fast');
  assert.equal(nothing.decisions, 0);
  assert.equal(nothing.result, 'lose');
  assert.equal(nothing.summary.towers, 0);
});

test('runPlaytest --plans warns when poor/nothing wins or good loses, and supports plan x speed grid', { skip: !executablePath }, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-playtest-plan-warns-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const botPath = path.join(dir, 'bot.mjs');
  fs.writeFileSync(botPath, choiceBotJs, 'utf8');

  // 1) Too-easy game: zero pressure -> poor and nothing BOTH win!
  const easyHtml = path.join(dir, 'easy.html');
  fs.writeFileSync(easyHtml, tdFixtureHtml({ wavePressure: [0, 0, 0, 0] }), 'utf8');
  const easyProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'easy.html', '--bot', 'bot.mjs', '--plans', 'good,poor,nothing', '--duration', '2', '--json'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(easyProc.status, 0, `stderr=${easyProc.stderr}\nstdout=${easyProc.stdout}`);
  const easyRes = JSON.parse(easyProc.stdout);
  assert.ok(Array.isArray(easyRes.botWarnings), 'expected botWarnings array in JSON');
  assert.ok(easyRes.botWarnings.some((w) => /plan "poor" won/i.test(w)), `expected poor win warn: ${JSON.stringify(easyRes.botWarnings)}`);
  assert.ok(easyRes.botWarnings.some((w) => /plan "nothing" won/i.test(w)), `expected nothing win warn: ${JSON.stringify(easyRes.botWarnings)}`);

  // 2) Too-hard game: impossible pressure -> good loses!
  const hardHtml = path.join(dir, 'hard.html');
  fs.writeFileSync(hardHtml, tdFixtureHtml({ wavePressure: [50, 80, 120, 200] }), 'utf8');
  const hardProc = spawnSync(
    process.execPath,
    [PLAYTEST_CLI, 'hard.html', '--bot', 'bot.mjs', '--plans', 'good,poor,nothing', '--duration', '2'],
    { cwd: dir, encoding: 'utf8', timeout: 45000 },
  );
  assert.equal(hardProc.status, 0, `stderr=${hardProc.stderr}\nstdout=${hardProc.stdout}`);
  assert.match(hardProc.stdout, /WARN:.*plan "good" lost/i, `expected WARN for good loss:\n${hardProc.stdout}`);

  // 3) Multiple speeds with plans: 2 plans x 2 speeds = 4 rows
  const normHtml = path.join(dir, 'norm.html');
  fs.writeFileSync(normHtml, tdFixtureHtml(), 'utf8');
  const gridRes = await runPlaytest(normHtml, {
    cwd: dir,
    duration: 2,
    bot: botPath,
    plans: ['good', 'poor'],
    speed: 'slow,fast',
  });
  assert.equal(gridRes.ok, true, gridRes.failures.join(' | '));
  assert.equal(gridRes.bot.runs.length, 4);
  assert.deepEqual(
    gridRes.bot.runs.map((r) => `${r.plan}@${r.speed}`),
    ['good@slow', 'good@fast', 'poor@slow', 'poor@fast'],
  );
});
