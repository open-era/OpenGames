#!/usr/bin/env node
/**
 * OpenGames 30-Second Universal Framework-Agnostic Playtest & Visual Verifier (`tools/playtest.mjs`).
 *
 * Works on ANY HTML5 browser game (Vanilla WebGL2, Canvas2D, Three.js, Pixi, etc.) — ZERO engine ABI required.
 * Launches headless Chrome/Edge at 1280x720 over a local offline HTTP server, tests real user interactions
 * (title, live language toggle + return-toggle leak check, start, live KB+mouse gameplay, isolated FPS, WebAudio,
 * Escape pause, localStorage persistence), and saves screenshots for visual inspection.
 *
 * Optional `window.__game` hook unlocks one-command visual state contact sheets (`--states`) and fast
 * zero-render multi-skill headless bot runs (`--bot`), executed in parallel after isolated FPS capture.
 *
 * Usage:
 *   node tools/playtest.mjs <path/to/dist/index.html | path/to/game-dir | slug>
 *     [--out <shots-dir>] [--duration <sec, default 6>] [--lang2 <zh|ja|es|...>]
 *     [--states title,play,boss,win,lose] [--bot bot.js] [--plans good,poor,nothing]
 *     [--speed normal | --skills novice,normal,skilled] [--allow-network] [--json] [-h|--help]
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { chromium } from 'playwright-core';
import {
  ROOT, GAMES_DIR, resolveGame, toRelPath, parseArgs, emitResult, failResult, codedError, isMainModule,
} from './lib/cli.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.gz': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

const DEFAULT_SKILLS = ['novice', 'normal', 'skilled'];
export const DEFAULT_PLANS = Object.freeze(['good', 'poor', 'nothing']);

const NOTHING_PLAN_RE = /^(nothing|none|idle|afk|noop)$/i;
const POOR_PLAN_RE = /^(poor|weak|bad|naive|dumb|worst)$/i;
const GOOD_PLAN_RE = /^(good|strong|best|optimal|smart|full)$/i;

/** Return true if a named plan represents an idle / do-nothing baseline. */
export function isNothingPlan(plan) {
  return typeof plan === 'string' && NOTHING_PLAN_RE.test(plan.trim());
}

/** Extract concise balance telemetry (`stars`, `towers`, `kills`, `enemies`, `bossHp`) from a game state snapshot. */
export function summarizeBotState(s) {
  if (!s || typeof s !== 'object') {
    return { stars: null, towers: null, kills: null, enemies: null, bossHp: null };
  }
  const intOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

  let towers = intOrNull(s.towers);
  if (towers === null && Array.isArray(s.towers)) {
    let n = 0;
    for (const t of s.towers) {
      if (!t) continue;
      if (typeof t === 'object') {
        if (t.type !== undefined) { if (t.type) n++; }
        else if (t.kind !== undefined) { if (t.kind) n++; }
        else n++;
      } else {
        n++;
      }
    }
    towers = n;
  } else if (towers === null) {
    towers = intOrNull(s.towerCount);
  }

  let enemies = intOrNull(s.enemies);
  if (enemies === null && Array.isArray(s.enemies)) enemies = s.enemies.length;

  let bossHp = intOrNull(s.boss);
  if (bossHp === null && s.boss && typeof s.boss === 'object') bossHp = intOrNull(s.boss.hp);
  if (bossHp === null) bossHp = intOrNull(s.bossHp);

  return {
    stars: intOrNull(s.stars),
    towers,
    kills: intOrNull(s.kills),
    enemies,
    bossHp,
  };
}

export const DEFAULT_SKILL_PROFILES = Object.freeze({
  novice: Object.freeze({ rateHz: 0.4, delay: 1.2 }),
  normal: Object.freeze({ rateHz: 1.5, delay: 0.45 }),
  skilled: Object.freeze({ rateHz: 5.0, delay: 0.12 }),
});

const SKILL_PROFILE_ALIASES = Object.freeze({
  novice: DEFAULT_SKILL_PROFILES.novice,
  beginner: DEFAULT_SKILL_PROFILES.novice,
  weak: DEFAULT_SKILL_PROFILES.novice,
  easy: DEFAULT_SKILL_PROFILES.novice,
  casual: DEFAULT_SKILL_PROFILES.novice,
  slow: DEFAULT_SKILL_PROFILES.novice,
  normal: DEFAULT_SKILL_PROFILES.normal,
  medium: DEFAULT_SKILL_PROFILES.normal,
  average: DEFAULT_SKILL_PROFILES.normal,
  mid: DEFAULT_SKILL_PROFILES.normal,
  standard: DEFAULT_SKILL_PROFILES.normal,
  skilled: DEFAULT_SKILL_PROFILES.skilled,
  expert: DEFAULT_SKILL_PROFILES.skilled,
  strong: DEFAULT_SKILL_PROFILES.skilled,
  hard: DEFAULT_SKILL_PROFILES.skilled,
  pro: DEFAULT_SKILL_PROFILES.skilled,
  fast: DEFAULT_SKILL_PROFILES.skilled,
});

/**
 * Resolve decision cadence (`rateHz`, decisions per game second) and reaction delay (`delay`, game seconds)
 * for a named skill level, supporting standard presets, aliases, overrides, and smooth interpolation for custom names.
 */
export function resolveSkillProfile(skill, skillIndex = 0, skills = DEFAULT_SKILLS, overrides = null) {
  const key = String(skill ?? '').trim();
  const lower = key.toLowerCase();
  const custom = overrides && typeof overrides === 'object' ? (overrides[key] ?? overrides[lower]) : null;
  if (custom && Number.isFinite(custom.rateHz) && custom.rateHz > 0 && Number.isFinite(custom.delay) && custom.delay >= 0) {
    return { rateHz: +Number(custom.rateHz).toFixed(3), delay: +Number(custom.delay).toFixed(3) };
  }
  const preset = SKILL_PROFILE_ALIASES[lower];
  if (preset) return { rateHz: preset.rateHz, delay: preset.delay };

  const count = Array.isArray(skills) ? skills.length : 0;
  const level = count > 1 ? Math.max(0, Math.min(1, skillIndex / (count - 1))) : 0.5;
  const logLerp = (a, b, t) => a * ((b / a) ** t);
  const nov = DEFAULT_SKILL_PROFILES.novice;
  const nor = DEFAULT_SKILL_PROFILES.normal;
  const skl = DEFAULT_SKILL_PROFILES.skilled;
  if (level <= 0.5) {
    const u = level / 0.5;
    return {
      rateHz: +logLerp(nov.rateHz, nor.rateHz, u).toFixed(2),
      delay: +logLerp(nov.delay, nor.delay, u).toFixed(2),
    };
  }
  const u = (level - 0.5) / 0.5;
  return {
    rateHz: +logLerp(nor.rateHz, skl.rateHz, u).toFixed(2),
    delay: +logLerp(nor.delay, skl.delay, u).toFixed(2),
  };
}

/**
 * Warn when >= 2 simulated skills end alike (same result, <10% finish-time spread, same wave,
 * and negligible HP/score spread). Returns a plain warning string or `null` when skills diverge.
 */
export function checkBotSkillsAlike(runs) {
  if (!Array.isArray(runs) || runs.length < 2) return null;
  if (runs.some((r) => !r || !r.result || r.result === 'error')) return null;

  const firstResult = runs[0].result;
  if (!runs.every((r) => r.result === firstResult)) return null;

  const times = runs.map((r) => r.time).filter((v) => typeof v === 'number' && Number.isFinite(v));
  let minT = 0;
  let maxT = 0;
  if (times.length >= 2) {
    minT = Math.min(...times);
    maxT = Math.max(...times);
    const timeDiff = maxT - minT;
    const relTime = maxT > 0 ? timeDiff / maxT : 0;
    if (timeDiff > 1 && relTime >= 0.10) return null;
  }

  const waves = runs.map((r) => r.wave).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (waves.length >= 2 && (Math.max(...waves) - Math.min(...waves)) >= 1) return null;

  const hps = runs.map((r) => r.health).filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (hps.length >= 2) {
    const minHp = Math.min(...hps);
    const maxHp = Math.max(...hps);
    const hpDiff = maxHp - minHp;
    if (hpDiff > Math.max(1, maxHp * 0.10)) return null;
  }

  const scores = runs
    .map((r) => r.finalState?.score)
    .filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (scores.length >= 2) {
    const minS = Math.min(...scores);
    const maxS = Math.max(...scores);
    if (maxS > 0 && (maxS - minS) / maxS >= 0.15) return null;
  }

  const parts = [firstResult];
  if (times.length >= 2) {
    const lo = Math.round(minT);
    const hi = Math.round(maxT);
    parts.push(lo === hi ? `${lo}s` : `${lo}-${hi}s`);
  }
  if (waves.length >= 2) parts.push(`w${Math.round(waves[0])}`);
  if (hps.length >= 2) {
    const lo = Math.round(Math.min(...hps));
    const hi = Math.round(Math.max(...hps));
    parts.push(lo === hi ? `hp ${lo}` : `hp ${lo}-${hi}`);
  }
  const hasPlans = runs.some((r) => Boolean(r?.plan));
  const noun = hasPlans ? 'plans' : 'skills';
  const hint = hasPlans ? 'check bot choices or game difficulty' : 'check bot actions/cadence or game difficulty';
  return `all ${noun} ended alike (${parts.join(', ')}) — ${hint}`;
}

function formatRunBrief(r) {
  const parts = [];
  if (r.wave !== null && r.wave !== undefined) parts.push(`w${r.wave}`);
  if (typeof r.time === 'number' && Number.isFinite(r.time)) parts.push(`${Math.round(r.time)}s`);
  if (typeof r.health === 'number' && Number.isFinite(r.health)) parts.push(`hp ${Math.round(r.health)}`);
  return parts.join(', ') || String(r.result || '');
}

/**
 * Evaluate completed bot runs for balance warnings:
 * - "poor" (or weak/bad) plan won
 * - "nothing" (or none/idle) plan won
 * - "good" (or strong/best/full) plan lost or failed to win
 * - all plans or skills ended alike
 */
export function checkBotOutcomes(runs) {
  if (!Array.isArray(runs) || runs.length === 0) return [];
  const warnings = [];
  const distinctSpeeds = new Set(runs.map((r) => r?.speed ?? r?.skill).filter(Boolean)).size > 1;

  for (const r of runs) {
    if (!r || !r.plan || !r.result || r.result === 'error') continue;
    const plan = String(r.plan).trim();
    const speedLabel = distinctSpeeds && (r.speed || r.skill) ? ` (${r.speed || r.skill})` : '';
    const tag = `plan "${plan}"${speedLabel}`;
    const brief = formatRunBrief(r);

    if (NOTHING_PLAN_RE.test(plan) && r.result === 'win') {
      warnings.push(`${tag} won (${brief}) — game can be won by doing nothing`);
    } else if (POOR_PLAN_RE.test(plan) && r.result === 'win') {
      warnings.push(`${tag} won (${brief}) — game may be too easy or choices may not matter`);
    } else if (GOOD_PLAN_RE.test(plan) && r.result !== 'win') {
      if (r.result === 'lose') {
        warnings.push(`${tag} lost (${brief}) — game may be too hard or bot needs better play`);
      } else {
        warnings.push(`${tag} did not win (${r.result}, ${brief}) — game may be too hard, too slow, or missing win hook`);
      }
    }
  }

  const alike = checkBotSkillsAlike(runs);
  if (alike) warnings.push(alike);
  return warnings;
}

/**
 * Determine a bot run's terminal outcome (`'win'`, `'lose'`, or `null` if still running) from
 * a `window.__game.state()` snapshot. Explicit win/lose flags take precedence; otherwise any
 * finite lethal health field (`hp`, `health`, `lives`, `baseHp`, or `gate` when `over` is truthy)
 * at or below `0` counts as `'lose'` (unless the player still has `lives > 0` and `over` is not set).
 */
export function extractBotResult(s) {
  if (!s || typeof s !== 'object') return null;
  for (const field of [s.result, s.over, s.outcome]) {
    if (typeof field === 'string' && field) {
      if (/^(win|victory|clear|cleared|won)$/i.test(field)) return 'win';
      if (/^(lose|loss|defeat|gameover|game_over|dead|fail|failed|lost)$/i.test(field)) return 'lose';
    }
  }
  if (s.won === true || s.win === true) return 'win';
  if (s.lose === true || s.lost === true) return 'lose';
  const m = String(s.mode ?? s.scene ?? s.phase ?? s.screen ?? '').toLowerCase();
  if (m === 'win' || m === 'victory' || m === 'clear' || m === 'cleared') return 'win';
  if (m === 'lose' || m === 'loss' || m === 'defeat' || m === 'gameover' || m === 'game_over' || m === 'dead') return 'lose';
  if ((Boolean(s.over) || m === 'results') && s.won === false) return 'lose';

  const finiteNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const lives = finiteNum(s.lives);
  if (lives !== null && lives <= 0) return 'lose';
  const baseHp = finiteNum(s.baseHp);
  if (baseHp !== null && baseHp <= 0) return 'lose';
  const gate = finiteNum(s.gate);
  if (Boolean(s.over) && gate !== null && gate <= 0) return 'lose';
  const hp = finiteNum(s.hp);
  const health = finiteNum(s.health);
  if ((hp !== null && hp <= 0) || (health !== null && health <= 0)) {
    if (Boolean(s.over) || lives === null || lives <= 0) return 'lose';
  }

  return null;
}

const KEY_ALIASES = Object.freeze({
  esc: 'Escape',
  escape: 'Escape',
  space: 'Space',
  spacebar: 'Space',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  backspace: 'Backspace',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
});

function normalizeKeyName(rawKey) {
  const k = String(rawKey ?? '').trim();
  if (!k) return k;
  return KEY_ALIASES[k.toLowerCase()] ?? k;
}

function parseActionOrGoToken(token, defaultCapture) {
  const raw = String(token ?? '').trim();
  if (!raw) return null;

  const shotM = /^shot:(.+)$/i.exec(raw);
  if (shotM) {
    const name = shotM[1].trim();
    return name ? { type: 'shot', name } : null;
  }

  const ptrM = /^(click|rclick|move|hover):(-?\d+(?:\.\d+)?)[x:](-?\d+(?:\.\d+)?)(?::(left|right|middle))?$/i.exec(raw);
  if (ptrM) {
    const kind = ptrM[1].toLowerCase();
    const x = Number(ptrM[2]);
    const y = Number(ptrM[3]);
    if (kind === 'move' || kind === 'hover') {
      return { type: 'move', x, y, raw };
    }
    const button = kind === 'rclick' ? 'right' : (ptrM[4]?.toLowerCase() || 'left');
    return { type: 'click', x, y, button, raw };
  }

  const keyM = /^key:(.+)$/i.exec(raw);
  if (keyM) {
    const key = normalizeKeyName(keyM[1]);
    return key ? { type: 'key', key, raw } : null;
  }

  const waitM = /^wait:(\d+(?:\.\d+)?)(ms|s)?$/i.exec(raw);
  if (waitM) {
    const num = Number(waitM[1]);
    const unit = (waitM[2] || 's').toLowerCase();
    const ms = Math.min(10000, Math.max(0, Math.round(unit === 'ms' ? num : num * 1000)));
    return { type: 'wait', ms, raw };
  }

  const stepM = /^step:(\d+(?:\.\d+)?)(ms|s)?$/i.exec(raw);
  if (stepM) {
    const num = Number(stepM[1]);
    const unit = (stepM[2] || 's').toLowerCase();
    const sec = Math.min(120, Math.max(0, unit === 'ms' ? num / 1000 : num));
    return { type: 'step', sec, raw };
  }

  return { type: 'go', name: raw, capture: defaultCapture };
}

/**
 * Parse `--states` specification into ordered steps supporting ANY `window.__game.go` name,
 * interactive actions (`click:XxY`, `rclick:XxY`, `move:XxY`, `key:K`, `wait:S`, `step:S`),
 * explicit captures (`shot:label`), and inline labelled combos (`label=action1+action2`).
 */
export function parseStateSteps(statesInput) {
  const tokens = parseCsvList(statesInput);
  const steps = [];
  let hasPendingActions = false;
  let lastActionLabel = 'shot';

  for (const token of tokens) {
    const eqIdx = token.indexOf('=');
    const hasPrefix = /^(?:shot|click|rclick|move|hover|key|wait|step):/i.test(token);
    if (eqIdx > 0 && !hasPrefix) {
      const label = token.slice(0, eqIdx).trim();
      const expr = token.slice(eqIdx + 1).trim();
      const subTokens = expr.split(/\+(?=[A-Za-z_])/).map((s) => s.trim()).filter(Boolean);
      for (const sub of subTokens) {
        const parsed = parseActionOrGoToken(sub, false);
        if (parsed) steps.push(parsed);
      }
      if (label) {
        steps.push({ type: 'shot', name: label });
        hasPendingActions = false;
      }
      continue;
    }

    const parsed = parseActionOrGoToken(token, true);
    if (!parsed) continue;
    steps.push(parsed);
    if (parsed.type === 'shot' || (parsed.type === 'go' && parsed.capture)) {
      hasPendingActions = false;
    } else {
      hasPendingActions = true;
      lastActionLabel = parsed.raw || parsed.name || lastActionLabel;
    }
  }

  if (hasPendingActions) {
    steps.push({ type: 'shot', name: lastActionLabel });
  }
  return steps;
}

/** Locate a local Chromium / Chrome / Edge binary across Windows, macOS, and Linux. */
export function findBrowserExecutable(explicit = '') {
  const cwd = process.cwd();
  const candidates = [
    explicit,
    process.env.CHROME_BIN,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) {
    if (path.isAbsolute(c)) {
      if (fs.existsSync(c)) return c;
      continue;
    }
    const fromCwd = path.resolve(cwd, c);
    if (fs.existsSync(fromCwd)) return fromCwd;
    const fromRoot = path.resolve(ROOT, c);
    if (fromRoot !== fromCwd && fs.existsSync(fromRoot)) return fromRoot;
  }
  return undefined;
}

/** Resolve target HTML file, static root directory, and default screenshot output folder.
 * Relative paths resolve against `opts.cwd ?? process.cwd()` first; input paths fall back
 * to `opts.fallbackRoot ?? ROOT` (OpenGames repo root) and then `games/<slug>`.
 * Output paths (`--out`) always resolve against `opts.cwd ?? process.cwd()`.
 */
export function resolvePlaytestTarget(targetArg, opts = {}) {
  if (!targetArg) {
    throw Object.assign(new Error('Missing target path or game slug.'), { code: 'MISSING_TARGET' });
  }
  const cwd = opts.cwd ?? process.cwd();
  const fallbackRoot = opts.fallbackRoot ?? ROOT;
  const cwdAbs = path.resolve(cwd, targetArg);
  const rootAbs = path.isAbsolute(targetArg) ? cwdAbs : path.resolve(fallbackRoot, targetArg);
  const directAbs = fs.existsSync(cwdAbs)
    ? cwdAbs
    : (rootAbs !== cwdAbs && fs.existsSync(rootAbs) ? rootAbs : null);
  let htmlPath;
  let rootDir;
  let defaultOut;

  if (directAbs) {
    if (fs.statSync(directAbs).isFile()) {
      htmlPath = directAbs;
      rootDir = path.dirname(directAbs);
      const baseParent = path.basename(rootDir) === 'dist' ? path.dirname(rootDir) : rootDir;
      defaultOut = path.join(baseParent, '.shots', 'playtest');
    } else {
      const distHtml = path.join(directAbs, 'dist', 'index.html');
      const rawHtml = path.join(directAbs, 'index.html');
      if (fs.existsSync(distHtml)) {
        htmlPath = distHtml;
        rootDir = path.dirname(distHtml);
      } else if (fs.existsSync(rawHtml)) {
        htmlPath = rawHtml;
        rootDir = directAbs;
      } else {
        throw Object.assign(new Error(`No dist/index.html or index.html found in ${directAbs}`), { code: 'MISSING_HTML' });
      }
      defaultOut = path.join(directAbs, '.shots', 'playtest');
    }
  } else {
    const slug = resolveGame(targetArg, opts.gamesDir ?? GAMES_DIR);
    const gDir = path.join(opts.gamesDir ?? GAMES_DIR, slug);
    const distHtml = path.join(gDir, 'dist', 'index.html');
    const rawHtml = path.join(gDir, 'index.html');
    htmlPath = fs.existsSync(distHtml) ? distHtml : rawHtml;
    if (!fs.existsSync(htmlPath)) {
      throw Object.assign(new Error(`No dist/index.html or index.html found for game "${slug}"`), { code: 'MISSING_HTML' });
    }
    rootDir = path.dirname(htmlPath);
    defaultOut = path.join(gDir, '.shots', 'playtest');
  }

  return {
    htmlPath,
    entryFile: path.basename(htmlPath),
    rootDir,
    outDir: opts.out ? path.resolve(cwd, opts.out) : defaultOut,
  };
}

function parseCsvList(val) {
  if (!val) return [];
  const arr = Array.isArray(val) ? val : String(val).split(',');
  return arr.map((s) => String(s).trim()).filter(Boolean);
}

function resolveBotPath(botArg, cwd, targetRootDir) {
  if (!botArg || typeof botArg !== 'string') {
    throw codedError('MISSING_BOT', 'Missing bot file path for --bot.', 'Pass --bot <path/to/bot.js>.');
  }
  const parentRoot = path.basename(targetRootDir) === 'dist' ? path.dirname(targetRootDir) : targetRootDir;
  const candidates = path.isAbsolute(botArg)
    ? [botArg]
    : [
        path.resolve(cwd, botArg),
        path.resolve(targetRootDir, botArg),
        path.resolve(parentRoot, botArg),
        path.resolve(ROOT, botArg),
      ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  throw codedError('MISSING_BOT', `Bot file not found: ${botArg}`, 'Check the path passed to --bot.');
}

async function compileBotBundle(botAbsPath) {
  try {
    const res = await esbuild.build({
      entryPoints: [botAbsPath],
      bundle: true,
      write: false,
      format: 'iife',
      globalName: '__OG_BOT_MOD',
      platform: 'browser',
      target: 'es2022',
      logLevel: 'silent',
    });
    return res.outputFiles[0].text;
  } catch (err) {
    throw codedError('BOT_COMPILE_ERROR', `Failed to load bot ${botAbsPath}: ${err?.message || err}`);
  }
}

function startLocalServer(rootDir, entryFile) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = cleanPath === '/' ? entryFile : cleanPath.replace(/^\/+/, '');
      const abs = path.resolve(rootDir, rel);
      if (!abs.startsWith(path.resolve(rootDir)) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(abs).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(abs).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function attachOfflineRoute(page, allowNetwork, externalList) {
  return page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1') || url.startsWith('data:') || url.startsWith('blob:')) {
      route.continue();
    } else {
      if (externalList) externalList.push(url);
      if (allowNetwork) route.continue();
      else route.abort();
    }
  });
}

async function waitForGameBoot(page, waitHookMs = 2500, opts = {}) {
  const framesTarget = opts.frames ?? 6;
  if (opts.hookFirst && waitHookMs > 0) {
    const gotHook = await page.waitForFunction(() => Boolean(window.__game), null, { timeout: waitHookMs }).catch(() => null);
    if (gotHook) return;
  }
  await page.waitForSelector('canvas', { timeout: 12000 });
  if (framesTarget > 0) {
    await page.evaluate((nTarget) => new Promise((r) => {
      let frames = 0;
      const timer = setTimeout(r, 3000);
      const step = () => { if (++frames >= nTarget) { clearTimeout(timer); r(); } else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }), framesTarget);
  }
  if (!opts.hookFirst && waitHookMs > 0) {
    await page.waitForFunction(() => Boolean(window.__game), null, { timeout: waitHookMs }).catch(() => null);
  }
}

const SILENT_AUDIO_INIT = () => {
  const nop = () => {};
  const fakeParam = () => ({
    value: 0,
    setValueAtTime: nop,
    linearRampToValueAtTime: nop,
    exponentialRampToValueAtTime: nop,
    setTargetAtTime: nop,
    setValueCurveAtTime: nop,
    cancelScheduledValues: nop,
  });
  const fakeNode = () => ({
    connect() { return this; },
    disconnect: nop,
    start: nop,
    stop: nop,
    gain: fakeParam(),
    frequency: fakeParam(),
    detune: fakeParam(),
    Q: fakeParam(),
    playbackRate: fakeParam(),
    pan: fakeParam(),
    threshold: fakeParam(),
    knee: fakeParam(),
    ratio: fakeParam(),
    attack: fakeParam(),
    release: fakeParam(),
    type: 'sine',
    buffer: null,
    loop: false,
    onended: null,
  });
  const MockAC = function () {
    return {
      state: 'running',
      currentTime: 0,
      sampleRate: 44100,
      destination: fakeNode(),
      resume: () => Promise.resolve(),
      suspend: () => Promise.resolve(),
      close: () => Promise.resolve(),
      createGain: fakeNode,
      createOscillator: fakeNode,
      createBiquadFilter: fakeNode,
      createBufferSource: fakeNode,
      createDynamicsCompressor: fakeNode,
      createStereoPanner: fakeNode,
      createPanner: fakeNode,
      createConvolver: fakeNode,
      createWaveShaper: fakeNode,
      createAnalyser: () => ({ ...fakeNode(), fftSize: 256, frequencyBinCount: 128, getByteFrequencyData: nop, getByteTimeDomainData: nop }),
      createBuffer: (ch, len, sr) => ({
        numberOfChannels: ch,
        length: len,
        sampleRate: sr,
        duration: len / (sr || 44100),
        getChannelData: () => new Float32Array(len),
      }),
      decodeAudioData: (_buf, ok) => {
        const b = { duration: 0.1, length: 4410, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(4410) };
        if (typeof ok === 'function') ok(b);
        return Promise.resolve(b);
      },
    };
  };
  if (window.AudioContext || window.webkitAudioContext) {
    window.AudioContext = MockAC;
    if (window.webkitAudioContext) window.webkitAudioContext = MockAC;
  }
  if (typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype) {
    HTMLMediaElement.prototype.play = () => Promise.resolve();
  }
};

const HEADLESS_SIM_INIT = () => {
  window.__OG_SIM_PAUSED_RAF = false;
  window.__OG_SIM_NO_RENDER = true;
  window.__noAutoPause = true;
  window.__nopause = true;
  const origRaf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    if (window.__OG_SIM_PAUSED_RAF) return 0;
    return origRaf(cb);
  };
  if (typeof CanvasRenderingContext2D !== 'undefined') {
    const proto = CanvasRenderingContext2D.prototype;
    for (const m of ['drawImage', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'fill', 'stroke', 'clearRect', 'putImageData']) {
      const orig = proto[m];
      if (typeof orig === 'function') {
        proto[m] = function (...args) {
          if (window.__OG_SIM_NO_RENDER) return;
          return orig.apply(this, args);
        };
      }
    }
  }
  for (const Ctor of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!Ctor || !Ctor.prototype) continue;
    for (const m of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear']) {
      const orig = Ctor.prototype[m];
      if (typeof orig === 'function') {
        Ctor.prototype[m] = function (...args) {
          if (window.__OG_SIM_NO_RENDER) return;
          return orig.apply(this, args);
        };
      }
    }
  }
};

function formatStateMeta(st) {
  if (!st || typeof st !== 'object') return '';
  const parts = [];
  const wave = st.wave ?? st.level ?? st.stage;
  if (wave !== undefined && wave !== null) parts.push(`w${wave}`);
  const hp = st.health ?? st.hp ?? st.baseHp ?? st.gate ?? st.lives;
  if (hp !== undefined && hp !== null) parts.push(`hp:${typeof hp === 'number' ? Math.round(hp) : hp}`);
  const money = st.money ?? st.gold ?? st.coins ?? st.cash ?? st.credits;
  if (money !== undefined && money !== null) parts.push(`$${typeof money === 'number' ? Math.round(money) : money}`);
  const time = st.time ?? st.t;
  if (typeof time === 'number' && Number.isFinite(time) && time > 0) parts.push(`${Math.round(time)}s`);
  if (!parts.length && st.mode) parts.push(String(st.mode));
  return parts.join(' ');
}

async function settleFrames(page, frames = 2) {
  await page.evaluate((nTarget) => new Promise((resolve) => {
    const g = window.__game;
    if (typeof g?.render === 'function') {
      try { g.render(); } catch { /* ignore */ }
    }
    let n = 0;
    const guard = setTimeout(resolve, 160);
    const tick = () => {
      if (++n >= nTarget) { clearTimeout(guard); resolve(); }
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), frames);
}

async function readGameSnapshot(page) {
  return page.evaluate(() => {
    const g = window.__game;
    if (typeof g?.state !== 'function') return null;
    try { return JSON.parse(JSON.stringify(g.state())); } catch { return null; }
  });
}

async function mapGameCoordToViewport(page, x, y) {
  return page.evaluate(({ gx, gy }) => {
    const c = document.querySelector('canvas');
    if (!c) return { vx: gx, vy: gy };
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height) return { vx: gx, vy: gy };
    const cw = c.width || r.width;
    const ch = c.height || r.height;
    return {
      vx: r.left + (gx / cw) * r.width,
      vy: r.top + (gy / ch) * r.height,
    };
  }, { gx: x, gy: y });
}

async function grabTileJpeg(page, cdp) {
  if (cdp) {
    try {
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 92,
        clip: { x: 0, y: 0, width: 1280, height: 720, scale: 0.5 },
      });
      if (shot?.data) return shot.data;
    } catch { /* fall back to page.screenshot */ }
  }
  const jpgBuf = await page.screenshot({ type: 'jpeg', quality: 92 });
  return jpgBuf.toString('base64');
}

/**
 * Execute any sequence of `window.__game.go[name]()` jumps, real pointer/keyboard actions
 * (`click`, `rclick`, `move`, `key`, `wait`, `step`), and `shot:<label>` captures in ONE page
 * and composite every captured moment into ONE labelled contact sheet (`states-sheet.jpg`).
 */
async function captureStatesSheet(browser, baseUrl, stateSteps, outDir, relPath, allowNetwork, waitHookMs = 2500) {
  const t0 = Date.now();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page).catch(() => null);
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));

  try {
    await page.addInitScript(SILENT_AUDIO_INIT);
    await attachOfflineRoute(page, allowNetwork);
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await waitForGameBoot(page, waitHookMs, { frames: 2 });

    const items = [];
    const tiles = [];

    const pushCapturedShot = async (name) => {
      await settleFrames(page, 2);
      const snapshot = await readGameSnapshot(page);
      const b64 = await grabTileJpeg(page, cdp);
      items.push({ name, ok: true, ...(snapshot ? { state: snapshot } : {}) });
      tiles.push({
        index: tiles.length + 1,
        name,
        ok: true,
        meta: formatStateMeta(snapshot),
        mime: 'image/jpeg',
        b64,
      });
    };

    const pushFailedShot = (name, missing, error) => {
      items.push({ name, ok: false, missing: Boolean(missing), error });
      tiles.push({
        index: tiles.length + 1,
        name,
        ok: false,
        meta: missing ? 'MISSING' : 'ERROR',
        error,
        mime: null,
        b64: null,
      });
    };

    for (const step of stateSteps) {
      if (step.type === 'go') {
        const stepRes = await page.evaluate(async (stateName) => {
          const g = window.__game;
          if (!g) return { ok: false, missing: true, error: 'window.__game not found' };
          const go = g.go;
          let fn = go && typeof go[stateName] === 'function' ? go[stateName] : null;
          if (!fn && go && typeof go === 'object') {
            const hit = Object.keys(go).find((k) => k.toLowerCase() === stateName.toLowerCase() && typeof go[k] === 'function');
            if (hit) fn = go[hit];
          }
          if (!fn) {
            const avail = go && typeof go === 'object'
              ? Object.keys(go).filter((k) => typeof go[k] === 'function')
              : [];
            const availSuffix = avail.length > 0 ? ` (available: ${avail.join(', ')})` : '';
            return { ok: false, missing: true, error: `window.__game.go.${stateName}() not found${availSuffix}` };
          }
          try {
            await fn.call(go);
            if (typeof g.render === 'function') g.render();
            return { ok: true, missing: false };
          } catch (err) {
            return { ok: false, missing: false, error: String(err?.message || err) };
          }
        }, step.name);

        if (stepRes.ok) {
          if (step.capture) await pushCapturedShot(step.name);
          else await settleFrames(page, 2);
        } else if (step.capture) {
          pushFailedShot(step.name, stepRes.missing, stepRes.error);
        } else {
          errors.push(`${step.name}: ${stepRes.error}`);
        }
        continue;
      }

      if (step.type === 'move') {
        const { vx, vy } = await mapGameCoordToViewport(page, step.x, step.y);
        await page.mouse.move(vx, vy);
        await settleFrames(page, 1);
        continue;
      }

      if (step.type === 'click') {
        const { vx, vy } = await mapGameCoordToViewport(page, step.x, step.y);
        await page.mouse.move(vx, vy);
        await page.mouse.click(vx, vy, { button: step.button || 'left' });
        await settleFrames(page, 2);
        continue;
      }

      if (step.type === 'key') {
        await page.keyboard.press(step.key);
        await settleFrames(page, 2);
        continue;
      }

      if (step.type === 'wait') {
        if (step.ms > 0) await page.waitForTimeout(step.ms);
        await settleFrames(page, 1);
        continue;
      }

      if (step.type === 'step') {
        const stepErr = await page.evaluate((sec) => {
          const g = window.__game;
          if (typeof g?.step !== 'function') return 'window.__game.step() not found';
          try {
            const chunks = Math.max(1, Math.round(sec * 30));
            const sub = sec / chunks;
            for (let i = 0; i < chunks; i++) g.step(sub);
            if (typeof g.render === 'function') g.render();
            return null;
          } catch (err) {
            return String(err?.message || err);
          }
        }, step.sec);
        if (stepErr) errors.push(`${step.raw || 'step'}: ${stepErr}`);
        await settleFrames(page, 2);
        continue;
      }

      if (step.type === 'shot') {
        await pushCapturedShot(step.name);
      }
    }

    if (tiles.length === 0) {
      return {
        ok: errors.length === 0,
        sheet: null,
        width: 0,
        height: 0,
        bytes: 0,
        captureMs: Date.now() - t0,
        count: 0,
        captured: 0,
        missing: [],
        items: [],
        errors,
      };
    }

    // Composite all tiles into ONE compact, sharp labelled JPEG contact sheet inside Chromium
    const sheetData = await page.evaluate(async (tileList) => {
      const n = tileList.length;
      const cols = n <= 1 ? 1 : (n === 2 || n === 4 ? 2 : (n <= 9 ? 3 : 4));
      const rows = Math.ceil(n / cols);
      const tileW = 640;
      const tileH = 360;
      const headerH = 34;
      const pad = 10;
      const W = pad + cols * (tileW + pad);
      const H = pad + rows * (tileH + headerH + pad);

      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0b101b';
      ctx.fillRect(0, 0, W, H);

      for (let i = 0; i < n; i++) {
        const item = tileList[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (tileW + pad);
        const y = pad + row * (tileH + headerH + pad);

        // Header bar
        ctx.fillStyle = item.ok ? '#162033' : '#4a1520';
        ctx.fillRect(x, y, tileW, headerH);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 18px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(`${item.index}. ${item.name}`, x + 12, y + headerH / 2 + 1);

        if (item.meta) {
          ctx.fillStyle = item.ok ? '#93c5fd' : '#fca5a5';
          ctx.font = '14px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'right';
          ctx.fillText(item.meta.slice(0, 42), x + tileW - 12, y + headerH / 2 + 1);
        }

        // Body
        if (item.b64) {
          const bytes = Uint8Array.from(atob(item.b64), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: item.mime || 'image/jpeg' }));
          ctx.drawImage(bitmap, x, y + headerH, tileW, tileH);
          bitmap.close?.();
        } else {
          ctx.fillStyle = '#111827';
          ctx.fillRect(x, y + headerH, tileW, tileH);
          ctx.fillStyle = '#fca5a5';
          ctx.font = '16px ui-monospace, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(item.error || 'State unavailable').slice(0, 56), x + tileW / 2, y + headerH + tileH / 2);
        }

        // Crisp border
        ctx.strokeStyle = item.ok ? '#2b3b57' : '#7f1d1d';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, tileW - 1, tileH + headerH - 1);
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
      return { width: W, height: H, b64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
    }, tiles);

    const sheetAbs = path.join(outDir, 'states-sheet.jpg');
    const sheetBuf = Buffer.from(sheetData.b64, 'base64');
    fs.writeFileSync(sheetAbs, sheetBuf);

    const captured = items.filter((x) => x.ok).length;
    const missing = items.filter((x) => x.missing).map((x) => x.name);
    const failed = items.filter((x) => !x.ok && !x.missing).map((x) => `${x.name}: ${x.error}`);

    return {
      ok: failed.length === 0 && errors.length === 0,
      sheet: relPath(sheetAbs),
      width: sheetData.width,
      height: sheetData.height,
      bytes: sheetBuf.length,
      captureMs: Date.now() - t0,
      count: items.length,
      captured,
      missing,
      items,
      errors: [...failed, ...errors],
    };
  } finally {
    await cdp?.detach().catch(() => {});
    await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  }
}

/**
 * Run a user-provided bot function across named plans and/or speed levels using fast fixed-step
 * simulation (`window.__game.step(dt)` + `window.__game.state()`) with rendering & audio disabled.
 */
async function runBotSimulation(browser, baseUrl, botBundleCode, botDisplayPath, planConfig, opts) {
  const t0 = Date.now();
  const dt = Number.isFinite(opts.dt) && opts.dt > 0 ? opts.dt : 1 / 60;
  const maxTime = Number.isFinite(opts.maxTime) && opts.maxTime > 0 ? opts.maxTime : 600;
  const baseSeed = Number.isFinite(opts.seed) ? opts.seed : 1337;
  const { plans, speeds, runSpecs } = planConfig;

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));

  try {
    await page.addInitScript(SILENT_AUDIO_INIT);
    await page.addInitScript(HEADLESS_SIM_INIT);
    await attachOfflineRoute(page, opts.allowNetwork);
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const waitHookMs = opts.waitHookMs ?? 2500;
    await waitForGameBoot(page, waitHookMs, { frames: 2, hookFirst: true });

    const hookCheck = await page.evaluate(() => ({
      hasGame: Boolean(window.__game),
      hasStep: typeof window.__game?.step === 'function',
      hasState: typeof window.__game?.state === 'function',
      hasReset: typeof window.__game?.go?.play === 'function'
        || typeof window.__game?.reset === 'function'
        || typeof window.__game?.newGame === 'function',
    }));

    if (!hookCheck.hasStep) {
      return {
        ok: false,
        skipped: true,
        reason: hookCheck.hasGame ? 'window.__game.step() not found' : 'window.__game not found',
        missingStep: true,
        missingState: !hookCheck.hasState,
        botFile: botDisplayPath,
        ...(plans.length > 0 ? { plans } : {}),
        speeds,
        simMs: Date.now() - t0,
        dt: +dt.toFixed(6),
        maxTime,
        runs: [],
        warnings: [],
        errors,
      };
    }

    const runs = [];
    for (let ri = 0; ri < runSpecs.length; ri++) {
      const { plan, skill, speed, speedIndex } = runSpecs[ri];
      const level = speeds.length > 1 ? +(speedIndex / (speeds.length - 1)).toFixed(3) : 0.5;
      const profile = resolveSkillProfile(skill, speedIndex, speeds, opts.skillProfiles);
      const seed = baseSeed + speedIndex * 10007;
      const skipBot = plan !== null && isNothingPlan(plan);

      if (ri > 0 && !hookCheck.hasReset) {
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 25000 });
        await waitForGameBoot(page, waitHookMs, { frames: 2, hookFirst: true });
      }

      const runRes = await page.evaluate(async ({
        bundleCode, extractResultSrc, summarizeStateSrc, plan, plans, skipBot,
        skill, speed, level, skillIndex, skills, rateHz, delay, dt, maxTime, seed,
      }) => {
        // Halt rAF rendering and no-op Canvas/WebGL draw calls during headless simulation
        window.__OG_SIM_PAUSED_RAF = true;
        window.__OG_SIM_NO_RENDER = true;
        window.__noAutoPause = true;
        window.__nopause = true;

        const g = window.__game;
        if (typeof g.go?.play === 'function') await g.go.play();
        else if (typeof g.reset === 'function') await g.reset();
        else if (typeof g.newGame === 'function') await g.newGame();

        const emptyRunErr = (error) => ({
          plan, skill, speed, level, rateHz, delay, decisions: 0, result: 'error', error,
          time: 0, health: null, money: null, wave: null, steps: 0,
          summary: { stars: null, towers: null, kills: null, enemies: null, bossHp: null, hpLostTotal: 0, leaksWaves: [] },
          waves: [], finalState: null,
        });

        // Evaluate bot bundle in a fresh closure per run so module-level state resets cleanly
        let botFn = null;
        if (!skipBot) {
          let mod;
          try {
            mod = new Function(`${bundleCode}\nreturn typeof __OG_BOT_MOD !== "undefined" ? __OG_BOT_MOD : undefined;`)();
          } catch (err) {
            return emptyRunErr(`Bot load error: ${err?.message || err}`);
          }

          botFn = typeof mod === 'function' ? mod
            : (typeof mod?.default === 'function' ? mod.default
              : (typeof mod?.play === 'function' ? mod.play
                : (typeof mod?.step === 'function' ? mod.step
                  : (typeof mod?.bot === 'function' ? mod.bot
                    : (typeof mod?.default?.play === 'function' ? mod.default.play
                      : (typeof mod?.default?.step === 'function' ? mod.default.step : null))))));

          if (typeof botFn !== 'function') {
            return emptyRunErr('Bot module must export a function (default, play, or step).');
          }
        }

        // Mulberry32 deterministic PRNG
        let rng = seed >>> 0;
        const rand = () => {
          rng = (rng + 0x6d2b79f5) >>> 0;
          let z = rng;
          z = Math.imul(z ^ (z >>> 15), z | 1);
          z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
          return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
        };

        const readState = () => {
          if (typeof g.state === 'function') {
            try { return g.state() || {}; } catch { return {}; }
          }
          return {};
        };

        // Fast plain-data deep clone so delayed state snapshots stay immutable as live game state mutates
        const cloneSnapshot = (v, depth = 0) => {
          if (v === null || typeof v !== 'object') return v;
          if (depth >= 6) return null;
          if (Array.isArray(v)) {
            const out = new Array(v.length);
            for (let i = 0; i < v.length; i++) out[i] = cloneSnapshot(v[i], depth + 1);
            return out;
          }
          const out = {};
          const keys = Object.keys(v);
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const val = v[k];
            if (typeof val !== 'function') out[k] = cloneSnapshot(val, depth + 1);
          }
          return out;
        };

        const extractResult = new Function(`return (${extractResultSrc});`)();
        const summarizeState = new Function(`return (${summarizeStateSrc});`)();

        const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(1) : null);
        const getWave = (s) => (s?.wave ?? s?.level ?? s?.stage ?? null);
        const getHealth = (s) => numOrNull(s?.health ?? s?.hp ?? s?.baseHp ?? s?.gate ?? s?.lives ?? s?.shield);
        const getMoney = (s) => numOrNull(s?.money ?? s?.gold ?? s?.coins ?? s?.cash ?? s?.credits ?? s?.score);
        const getTime = (s, fallback) => {
          const v = s?.time ?? s?.t;
          return typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(1) : +fallback.toFixed(1);
        };

        let simT = 0;
        let steps = 0;
        let decisions = 0;
        let steppedThisCall = 0;
        const decisionDt = 1 / rateHz;
        let nextDecisionT = decisionDt;
        const maxSteps = Math.ceil(maxTime / dt) + 5;
        const rawWaves = [];
        let lastWave = Symbol('none');

        // Lightweight ring-buffer of recent state() snapshots stamped by sim time for reaction delay
        const sampleDt = !skipBot && delay > 0 ? Math.min(0.05, Math.max(dt, delay / 6)) : Infinity;
        const keepSpan = delay + sampleDt * 3;
        const stateHistory = [];
        let lastSampleT = -Infinity;

        const pushHistory = (t, s) => {
          if (skipBot || delay <= 0) return;
          if (stateHistory.length > 0 && t - lastSampleT < sampleDt - 1e-9) return;
          lastSampleT = t;
          stateHistory.push({ t, state: cloneSnapshot(s) });
          const cutoff = t - keepSpan;
          while (stateHistory.length > 2 && stateHistory[1].t <= cutoff) {
            stateHistory.shift();
          }
        };

        const getDelayedState = (nowT, fallbackState) => {
          if (delay <= 0 || stateHistory.length === 0) {
            return { state: fallbackState, stateTime: nowT };
          }
          const targetT = nowT - delay;
          if (targetT <= stateHistory[0].t) {
            return { state: stateHistory[0].state, stateTime: stateHistory[0].t };
          }
          for (let i = stateHistory.length - 1; i >= 0; i--) {
            if (stateHistory[i].t <= targetT + 1e-9) {
              return { state: stateHistory[i].state, stateTime: stateHistory[i].t };
            }
          }
          return { state: stateHistory[0].state, stateTime: stateHistory[0].t };
        };

        const recordWave = (s, forceUpdate = false) => {
          const w = getWave(s);
          if (w === null || w === undefined) return;
          const curHp = getHealth(s);
          const meta = summarizeState(s);
          const entry = {
            wave: w,
            time: getTime(s, simT),
            health: curHp,
            money: getMoney(s),
            startHealth: curHp,
            hpLost: 0,
            ...(meta.towers !== null ? { towers: meta.towers } : {}),
            ...(meta.kills !== null ? { kills: meta.kills } : {}),
          };
          if (w !== lastWave) {
            if (rawWaves.length > 0) {
              const prev = rawWaves[rawWaves.length - 1];
              if (prev.startHealth !== null && curHp !== null) {
                prev.hpLost = Math.max(0, +(prev.startHealth - curHp).toFixed(1));
              }
            }
            lastWave = w;
            rawWaves.push(entry);
          } else if (forceUpdate && rawWaves.length > 0) {
            const prev = rawWaves[rawWaves.length - 1];
            const startHp = prev.startHealth;
            const lost = startHp !== null && curHp !== null
              ? Math.max(0, +(startHp - curHp).toFixed(1))
              : prev.hpLost;
            rawWaves[rawWaves.length - 1] = { ...entry, startHealth: startHp, hpLost: lost };
          }
        };

        const finalizeWavesAndSummary = (finalState) => {
          const waves = rawWaves.map((w) => {
            const out = { wave: w.wave, time: w.time, health: w.health, money: w.money };
            if (w.hpLost > 0) out.hpLost = w.hpLost;
            if (w.towers !== undefined) out.towers = w.towers;
            if (w.kills !== undefined) out.kills = w.kills;
            return out;
          });
          const leaksWaves = waves
            .filter((w) => typeof w.hpLost === 'number' && w.hpLost > 0)
            .map((w) => ({ wave: w.wave, hpLost: w.hpLost }));
          const hpLostTotal = +leaksWaves.reduce((acc, x) => acc + x.hpLost, 0).toFixed(1);
          const summary = {
            ...summarizeState(finalState),
            hpLostTotal,
            leaksWaves,
          };
          return { waves, summary };
        };

        const doStep = (sec = dt) => {
          const dur = Number.isFinite(sec) && sec > 0 ? sec : dt;
          if (dur > dt * 1.5) {
            const chunks = Math.max(1, Math.round(dur / dt));
            const sub = dur / chunks;
            for (let k = 0; k < chunks; k++) {
              g.step(sub, { render: false });
              simT += sub;
              steps++;
              steppedThisCall += sub;
              const s = readState();
              pushHistory(simT, s);
              recordWave(s, false);
              if (extractResult(s)) break;
            }
          } else {
            g.step(dur, { render: false });
            simT += dur;
            steps++;
            steppedThisCall += dur;
            const s = readState();
            pushHistory(simT, s);
          }
        };

        const api = {
          plan,
          plans,
          skill,
          speed,
          level,
          skillIndex,
          skills,
          rateHz,
          delay,
          decisionDt: +decisionDt.toFixed(6),
          dt,
          t: 0,
          stateTime: 0,
          tick: 0,
          seed,
          rand,
          rng: rand,
          step: doStep,
          state: readState,
          game: g,
          go: g.go,
        };

        let result = null;
        let curState = readState();
        pushHistory(simT, curState);
        recordWave(curState, false);

        try {
          while (simT < maxTime && steps < maxSteps) {
            result = extractResult(curState);
            if (result) break;

            if (!skipBot && simT + 1e-9 >= nextDecisionT) {
              const delayed = getDelayedState(simT, curState);
              api.t = +simT.toFixed(6);
              api.stateTime = +delayed.stateTime.toFixed(6);
              api.tick = decisions;
              steppedThisCall = 0;

              const stateArg = plan !== null && delayed.state && typeof delayed.state === 'object'
                ? { ...delayed.state, plan }
                : delayed.state;
              const ret = botFn(stateArg, api, plan);
              const resolved = ret && typeof ret.then === 'function' ? await ret : ret;
              decisions++;

              while (nextDecisionT <= simT + 1e-9) {
                nextDecisionT += decisionDt;
              }

              if (resolved === false || resolved?.done === true) {
                curState = readState();
                result = extractResult(curState);
                break;
              }

              curState = readState();
              pushHistory(simT, curState);
              recordWave(curState, false);
              result = extractResult(curState);
              if (result) break;
              if (steppedThisCall > 0) continue;
            }

            g.step(dt, { render: false });
            simT += dt;
            steps++;
            curState = readState();
            pushHistory(simT, curState);
            recordWave(curState, false);
            result = extractResult(curState);
            if (result) break;
          }
        } catch (err) {
          const { waves, summary } = finalizeWavesAndSummary(curState);
          return {
            plan,
            skill,
            speed,
            level,
            rateHz,
            delay,
            decisions,
            result: 'error',
            error: String(err?.message || err),
            time: getTime(curState, simT),
            health: getHealth(curState),
            money: getMoney(curState),
            wave: getWave(curState),
            steps,
            summary,
            waves,
            finalState: null,
          };
        }

        curState = readState();
        recordWave(curState, true);
        if (!result) result = extractResult(curState) || 'timeout';

        let cleanFinal = null;
        try { cleanFinal = JSON.parse(JSON.stringify(curState)); } catch { cleanFinal = null; }
        const { waves, summary } = finalizeWavesAndSummary(curState);

        return {
          plan,
          skill,
          speed,
          level,
          rateHz,
          delay,
          decisions,
          result,
          time: getTime(curState, simT),
          health: getHealth(curState),
          money: getMoney(curState),
          wave: getWave(curState),
          steps,
          summary,
          waves,
          finalState: cleanFinal,
        };
      }, {
        bundleCode: botBundleCode,
        extractResultSrc: extractBotResult.toString(),
        summarizeStateSrc: summarizeBotState.toString(),
        plan,
        plans: plans.length > 0 ? plans : null,
        skipBot,
        skill,
        speed,
        level,
        skillIndex: speedIndex,
        skills: speeds,
        rateHz: profile.rateHz,
        delay: profile.delay,
        dt,
        maxTime,
        seed,
      });

      runs.push(runRes);
      if (runRes.error) errors.push(`${plan ? `${plan}/${skill}` : skill}: ${runRes.error}`);
    }

    const botWarnings = checkBotOutcomes(runs);
    const warning = botWarnings.length > 0 ? botWarnings.join(' | ') : null;

    return {
      ok: errors.length === 0,
      skipped: false,
      missingStep: false,
      missingState: !hookCheck.hasState,
      botFile: botDisplayPath,
      ...(plans.length > 0 ? { plans } : {}),
      speeds,
      simMs: Date.now() - t0,
      dt: +dt.toFixed(6),
      maxTime,
      runs,
      warnings: botWarnings,
      ...(warning ? { warning } : {}),
      errors,
    };
  } finally {
    await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
  }
}

/** Build a compact, copyable snippet explaining which `window.__game` hook lines to add. */
export function buildHookHint({
  hookInfo,
  statesList = [],
  missingStates = [],
  wantBot = false,
  missingStep = false,
  missingState = false,
} = {}) {
  const needStates = statesList.length > 0 && missingStates.length > 0;
  const needBot = wantBot && (missingStep || missingState);
  if (!needStates && !needBot) return null;

  const goNames = missingStates.length > 0
    ? missingStates
    : (statesList.length > 0 ? statesList : ['title', 'play', 'boss', 'win', 'lose']);
  const goBody = goNames
    .map((n) => `${/^[A-Za-z_$][\w$]*$/.test(n) ? n : JSON.stringify(n)}() {}`)
    .join(', ');

  if (!hookInfo?.hasGame) {
    return `window.__game = { step(dt) { ... }, state() { return { wave, hp, money, over }; }, go: { ${goBody} } };`;
  }

  const parts = [];
  if (wantBot && missingStep) parts.push('step(dt) { ... }');
  if (wantBot && missingState) parts.push('state() { return { wave, hp, money, over }; }');
  if (needStates) parts.push(`go: { ${goBody} }`);
  return parts.join(', ');
}

const PAUSE_WORDS = /(pause|resume|restart|continue|menu|hangar|暂停|继续|重开)/i;
const STILL = 0.0002; // share of changed pixels below which two frames count as the same picture

/**
 * Press Escape and decide whether the game really paused. Two kinds of evidence count:
 * pause words that newly appear in the DOM, or, for a pause drawn on a canvas, the picture itself:
 * a moving scene freezes and moves again after a second Escape; a still scene changes and changes back.
 * Text that was already on screen (an "Esc to pause" hint, a Menu button) does not count.
 */
export async function detectEscapePause(page, opts = {}) {
  const textLines = () => page.evaluate(() => (document.body.innerText || '')
    .split('\n').map((s) => s.trim().replace(/\d+/g, '#')).filter(Boolean));

  const vp = page.viewportSize?.() || { width: 1280, height: 720 };
  const scale = Math.min(1, 320 / vp.width);
  const sw = Math.max(1, Math.round(vp.width * scale));
  const sh = Math.max(1, Math.round(vp.height * scale));
  const cdp = await page.context().newCDPSession(page).catch(() => null);

  const grab = async () => {
    if (cdp) {
      try {
        const res = await cdp.send('Page.captureScreenshot', {
          format: 'png',
          clip: { x: 0, y: 0, width: vp.width, height: vp.height, scale },
        });
        return res.data;
      } catch { /* fall back to page.screenshot */ }
    }
    return (await page.screenshot()).toString('base64');
  };

  const burst = async () => {
    const frames = [];
    for (let i = 0; i < 3; i++) {
      const t0 = Date.now();
      frames.push(await grab());
      if (i < 2) {
        const rem = Math.max(20, 120 - (Date.now() - t0));
        await page.waitForTimeout(rem);
      }
    }
    return frames;
  };

  const measureGroups = (groups) => page.evaluate(async ({ groups: grps, w, h }) => {
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    const pixels = async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close?.();
      return ctx.getImageData(0, 0, w, h).data;
    };
    const changed = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
      }
      return n / (a.length / 4);
    };
    const decoded = await Promise.all(grps.map((g) => Promise.all(g.map(pixels))));
    const motion = (f) => Math.max(
      ...f.slice(1).map((x, i) => changed(f[i], x)),
      f.length >= 2 ? changed(f[0], f[f.length - 1]) : 0,
    );
    const out = { motions: decoded.map(motion) };
    if (decoded.length >= 2) {
      out.firstToSecond = changed(decoded[0].at(-1), decoded[1].at(-1));
    }
    return out;
  }, { groups, w: sw, h: sh });

  try {
    const playing = await burst();
    const textBefore = new Set(await textLines());
    await page.keyboard.press('Escape');
    await page.waitForTimeout(opts.shotPath ? 250 : 320);
    const newText = (await textLines()).filter((line) => !textBefore.has(line));
    if (opts.shotPath) await page.screenshot({ path: opts.shotPath });

    if (newText.some((line) => PAUSE_WORDS.test(line))) {
      await page.keyboard.press('Escape').catch(() => {});
      return { paused: true, by: 'text' };
    }

    const held = await burst();
    const mid = await measureGroups([playing, held]);
    const playingMotion = mid.motions[0];
    const heldMotion = mid.motions[1];
    const onEscape = mid.firstToSecond;

    if (playingMotion > STILL) {
      const frozenLimit = Math.max(STILL, playingMotion * 0.1);
      if (heldMotion > frozenLimit) return { paused: false, by: null };
    } else if (onEscape <= 0.02) {
      return { paused: false, by: null };
    }

    await page.keyboard.press('Escape');
    await page.waitForTimeout(260);
    const resumed = await burst();
    const after = await measureGroups([[playing.at(-1)], resumed]);
    const resumedMotion = after.motions[1];
    const afterResume = after.firstToSecond;

    if (playingMotion > STILL) {
      const frozenLimit = Math.max(STILL, playingMotion * 0.1);
      const paused = heldMotion <= frozenLimit && resumedMotion > frozenLimit;
      return { paused, by: paused ? 'picture-froze' : null };
    }
    const paused = onEscape > 0.02 && afterResume < onEscape * 0.25;
    return { paused, by: paused ? 'picture-overlay' : null };
  } finally {
    await cdp?.detach().catch(() => {});
  }
}

/**
 * Run a fast (<30s) live interactive playtest & visual screenshot capture on any HTML5 game,
 * optionally capturing a labelled `--states` contact sheet and running fast zero-render `--bot`
 * multi-skill simulations in parallel after the isolated FPS measurement completes.
 */
export async function runPlaytest(targetArg, opts = {}) {
  const displayBase = opts.cwd ?? process.cwd();
  const relPath = (absPath) => (displayBase === ROOT
    ? toRelPath(absPath)
    : path.relative(displayBase, absPath).replace(/\\/g, '/'));
  const target = resolvePlaytestTarget(targetArg, opts);
  fs.mkdirSync(target.outDir, { recursive: true });

  const stateSteps = parseStateSteps(opts.states);
  const goStateNames = stateSteps.filter((s) => s.type === 'go').map((s) => s.name);
  const plans = opts.plans === true ? [...DEFAULT_PLANS] : parseCsvList(opts.plans);
  const rawSpeeds = parseCsvList(opts.speed);
  const rawSkills = parseCsvList(opts.skills);
  const explicitSpeeds = rawSpeeds.length > 0 ? rawSpeeds : rawSkills;
  const speeds = plans.length > 0
    ? (explicitSpeeds.length > 0 ? explicitSpeeds : ['normal'])
    : (explicitSpeeds.length > 0 ? explicitSpeeds : DEFAULT_SKILLS);
  const runSpecs = plans.length > 0
    ? plans.flatMap((plan) => speeds.map((speed, speedIndex) => ({ plan, skill: speed, speed, speedIndex })))
    : speeds.map((speed, speedIndex) => ({ plan: null, skill: speed, speed, speedIndex }));

  let botBundleCode = null;
  let botDisplayPath = null;
  if (opts.bot !== undefined && opts.bot !== false && opts.bot !== null) {
    const botAbs = resolveBotPath(opts.bot, displayBase, target.rootDir);
    botDisplayPath = relPath(botAbs);
    botBundleCode = await compileBotBundle(botAbs);
  } else if (plans.length > 0) {
    if (plans.every(isNothingPlan)) {
      botDisplayPath = '(built-in nothing)';
      botBundleCode = 'var __OG_BOT_MOD = () => {};';
    } else {
      throw codedError('MISSING_BOT', 'Missing bot file path for --plans.', 'Pass --bot <path/to/bot.js> along with --plans.');
    }
  }

  const bundleBytes = fs.statSync(target.htmlPath).size;
  const durationSec = Math.max(2, Math.min(30, Number(opts.duration ?? 4)));
  const allowNetwork = Boolean(opts.allowNetwork);
  const executablePath = findBrowserExecutable(opts.chromeBin);

  const { server, port } = await startLocalServer(target.rootDir, target.entryFile);
  const baseUrl = `http://127.0.0.1:${port}/`;

  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: [
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--no-sandbox',
    ],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const externalRequests = [];
  const shots = {};

  try {
    // =========================================================================
    // PHASE 1 (ISOLATED): Core interactive playtest + FPS + Escape pause.
    // Runs completely alone with zero concurrent CPU/GPU work so FPS stays rock-solid.
    // =========================================================================
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    await page.addInitScript(() => {
      window.__OG_AUDIO = [];
      const OrigAC = window.AudioContext || window.webkitAudioContext;
      if (OrigAC) {
        const Wrapped = function (...args) {
          const ctx = new OrigAC(...args);
          window.__OG_AUDIO.push(ctx);
          return ctx;
        };
        Wrapped.prototype = OrigAC.prototype;
        window.AudioContext = Wrapped;
        if (window.webkitAudioContext) window.webkitAudioContext = Wrapped;
      }
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await attachOfflineRoute(page, allowNetwork, externalRequests);

    const t0 = Date.now();
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('canvas', { timeout: 12000 });
    await page.evaluate(() => new Promise((r) => {
      let frames = 0;
      const timer = setTimeout(r, 3000);
      const step = () => { if (++frames >= 6) { clearTimeout(timer); r(); } else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }));
    await page.waitForTimeout(100);
    const bootMs = Date.now() - t0;

    const canvasInfo = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? { width: c.width, height: c.height, rectW: Math.round(c.getBoundingClientRect().width), rectH: Math.round(c.getBoundingClientRect().height) } : null;
    });

    // 1. Title screen
    const titleShot = path.join(target.outDir, '01-title.png');
    await page.screenshot({ path: titleShot });
    shots.title = relPath(titleShot);
    const titleTextEn = await page.evaluate(() => (document.body.innerText || '').trim());

    // 2. Live language toggle check (if a language switcher exists or --lang2 is passed)
    let langToggle = { found: false, switched: false, cleanReturnToPrimary: true, leakedNonAsciiOnReturn: [] };
    const clickedLang = await page.evaluate(() => {
      const els = [...document.querySelectorAll('button, [role="button"], a')];
      for (const el of els) {
        const t = (el.textContent || '').trim();
        const r = el.getBoundingClientRect();
        if (r.width > 12 && r.height > 12 && /(中文|日本語|한국어|Español|Français|Deutsch|EN\s*[·/|]\s*中文|\bZH\b|\bJA\b)/i.test(t)) {
          el.click();
          return { found: true, label: t };
        }
      }
      return { found: false };
    });

    if (clickedLang.found) {
      langToggle.found = true;
      await page.waitForTimeout(250);
      const lang2Text = await page.evaluate(() => (document.body.innerText || '').trim());
      langToggle.switched = lang2Text !== titleTextEn;
      const langShot = path.join(target.outDir, '02-title-lang2.png');
      await page.screenshot({ path: langShot });
      shots.titleLang2 = relPath(langShot);

      // Toggle back to primary language to test live refresh
      await page.evaluate(() => {
        const els = [...document.querySelectorAll('button, [role="button"], a')];
        for (const el of els) {
          const t = (el.textContent || '').trim();
          const r = el.getBoundingClientRect();
          if (r.width > 12 && r.height > 12 && /(中文\s*[·/|]\s*EN|EN\s*[·/|]\s*中文|^EN$|English|中文)/i.test(t)) {
            el.click();
            return true;
          }
        }
        return false;
      });
      await page.waitForTimeout(200);
    } else if (opts.lang2) {
      const p2 = await context.newPage();
      await p2.route('**/*', (r) => (r.request().url().startsWith('http://127.0.0.1') || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
      await p2.goto(`${baseUrl}?lang=${encodeURIComponent(opts.lang2)}`, { waitUntil: 'domcontentloaded' });
      await waitForGameBoot(p2, 0, { frames: 3 }).catch(() => {});
      await p2.waitForTimeout(250);
      const langShot = path.join(target.outDir, '02-title-lang2.png');
      await p2.screenshot({ path: langShot });
      shots.titleLang2 = relPath(langShot);
      const t2 = await p2.evaluate(() => (document.body.innerText || '').trim());
      langToggle.found = true;
      langToggle.switched = t2 !== titleTextEn;
      await Promise.race([p2.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    }

    // 3. Launch gameplay
    const started = await page.evaluate(() => {
      const els = [...document.querySelectorAll('button, [role="button"]')];
      const vis = els
        .map((el) => ({ el, t: (el.textContent || '').trim(), r: el.getBoundingClientRect() }))
        .filter((x) => x.r.width > 30 && x.r.height > 18);
      const btn = vis.find((x) => x.t.length <= 40 && /(\b(play|start|launch|sortie|begin|fly)\b|开始|出击|起飞)/i.test(x.t))
        || vis.find((x) => /primary|play|start|launch/i.test(String(x.el.className)));
      if (btn) { btn.el.click(); return { clicked: true, label: btn.t }; }
      return { clicked: false };
    });
    if (!started.clicked) {
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
    }

    await page.waitForTimeout(450);
    const startShot = path.join(target.outDir, '03-play-start.png');
    await page.screenshot({ path: startShot });
    shots.playStart = relPath(startShot);

    // Check if returning to English left leaked CJK HUD strings
    const hudText = await page.evaluate(() => (document.body.innerText || '').trim());
    if (langToggle.found && !/[\u4e00-\u9fff\u3040-\u30ff]/.test(titleTextEn.replace(/中文|日本語/g, ''))) {
      const leaked = (hudText.match(/[\u4e00-\u9fff\u3040-\u30ff]{2,}/g) || []).filter((w) => !['中文', '日本語'].includes(w));
      if (leaked.length > 0 && /[A-Za-z]{3,}/.test(hudText)) {
        langToggle.cleanReturnToPrimary = false;
        langToggle.leakedNonAsciiOnReturn = [...new Set(leaked)].slice(0, 6);
      }
    }

    // 4. Measure real FPS & drive live keyboard + mouse input (ISOLATED)
    await page.evaluate(() => {
      window.__OG_FRAMES = [];
      window.__OG_REC = true;
      let prev = performance.now();
      const loop = (now) => {
        if (!window.__OG_REC) return;
        window.__OG_FRAMES.push(now - prev);
        prev = now;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });

    await page.mouse.move(640, 360);
    await page.mouse.down({ button: 'left' });
    await page.keyboard.down('Space');
    const steps = Math.max(3, Math.round(durationSec));
    for (let i = 0; i < steps; i++) {
      const moveKey = ['KeyD', 'KeyA', 'KeyW', 'KeyS'][i % 4];
      await page.keyboard.down(moveKey);
      await page.mouse.move(520 + (i % 3) * 120, 310 + (i % 2) * 70, { steps: 5 });
      if (i % 2 === 1) await page.keyboard.press('KeyE');
      if (i === 1) {
        await page.keyboard.down('ShiftLeft');
        await page.waitForTimeout(250);
        await page.keyboard.up('ShiftLeft');
      }
      await page.waitForTimeout(750);
      await page.keyboard.up(moveKey);
    }

    // Stop isolated FPS sampling BEFORE PNG screenshot so screenshot encoding never skews p95/drops
    const fps = await page.evaluate(() => {
      window.__OG_REC = false;
      const arr = (window.__OG_FRAMES || []).slice(2);
      if (!arr.length) return { frames: 0, meanFps: 0, meanMs: 0, p95Ms: 0, droppedPct: 100 };
      const sorted = [...arr].sort((a, b) => a - b);
      const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)];
      const dropped = arr.filter((dt) => dt > 33.4).length;
      return {
        frames: arr.length,
        meanFps: +(1000 / mean).toFixed(1),
        meanMs: +mean.toFixed(2),
        p95Ms: +p95.toFixed(2),
        droppedPct: +((dropped / arr.length) * 100).toFixed(1),
      };
    });

    const activeShot = path.join(target.outDir, '04-play-active.png');
    await page.screenshot({ path: activeShot });
    shots.playActive = relPath(activeShot);

    await page.mouse.up({ button: 'left' });
    await page.keyboard.up('Space');

    // 5. Escape pause check (input released above; let keyup settle briefly)
    await page.waitForTimeout(80);
    const pauseShot = path.join(target.outDir, '05-pause.png');
    const pause = await detectEscapePause(page, { shotPath: pauseShot });
    const escapePaused = pause.paused;
    shots.pause = relPath(pauseShot);

    const runtimeState = await page.evaluate(() => {
      const g = window.__game;
      const hasGame = Boolean(g && typeof g === 'object');
      const go = hasGame && g.go && typeof g.go === 'object' ? g.go : null;
      return {
        audio: (window.__OG_AUDIO || []).map((a) => ({ state: a.state, sampleRate: a.sampleRate })),
        storageKeys: Object.keys(localStorage),
        hookInfo: {
          hasGame,
          hasStep: typeof g?.step === 'function',
          hasState: typeof g?.state === 'function',
          hasGo: Boolean(go),
          goKeys: go ? Object.keys(go).filter((k) => typeof go[k] === 'function') : [],
        },
      };
    });

    await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);

    // =========================================================================
    // PHASE 2 (PARALLEL): Independent states contact sheet + headless bot sim.
    // Reuses the same browser & local HTTP server with zero impact on Phase 1 FPS.
    // =========================================================================
    let statesResult;
    let botResult;
    const { hookInfo } = runtimeState;
    if (stateSteps.length > 0 || botBundleCode) {
      const waitHookMs = hookInfo.hasGame ? 4000 : 300;
      const needsGoOnly = stateSteps.length > 0 && stateSteps.every((s) => s.type === 'go');
      const runStates = stateSteps.length > 0
        ? (!needsGoOnly || (hookInfo.hasGame && hookInfo.hasGo)
            ? captureStatesSheet(browser, baseUrl, stateSteps, target.outDir, relPath, allowNetwork, waitHookMs)
            : Promise.resolve({
                ok: true,
                sheet: null,
                width: 0,
                height: 0,
                bytes: 0,
                captureMs: 0,
                count: goStateNames.length,
                captured: 0,
                missing: [...goStateNames],
                items: goStateNames.map((name) => ({
                  name,
                  ok: false,
                  missing: true,
                  error: hookInfo.hasGame ? 'window.__game.go not found' : 'window.__game not found',
                })),
                errors: [],
              }))
        : Promise.resolve(undefined);

      const dtVal = Number.isFinite(Number(opts.botDt)) && Number(opts.botDt) > 0 ? Number(opts.botDt) : 1 / 60;
      const maxTimeVal = Number.isFinite(Number(opts.botMaxTime)) && Number(opts.botMaxTime) > 0 ? Number(opts.botMaxTime) : 600;
      const runBot = botBundleCode
        ? (hookInfo.hasGame && hookInfo.hasStep
            ? runBotSimulation(browser, baseUrl, botBundleCode, botDisplayPath, { plans, speeds, runSpecs }, {
                dt: opts.botDt ? Number(opts.botDt) : undefined,
                maxTime: opts.botMaxTime ? Number(opts.botMaxTime) : undefined,
                seed: opts.seed ? Number(opts.seed) : undefined,
                skillProfiles: opts.skillProfiles,
                allowNetwork,
                waitHookMs,
              })
            : Promise.resolve({
                ok: false,
                skipped: true,
                reason: hookInfo.hasGame ? 'window.__game.step() not found' : 'window.__game not found',
                missingStep: true,
                missingState: !hookInfo.hasState,
                botFile: botDisplayPath,
                ...(plans.length > 0 ? { plans } : {}),
                speeds,
                simMs: 0,
                dt: +dtVal.toFixed(6),
                maxTime: maxTimeVal,
                runs: [],
                warnings: [],
                errors: [],
              }))
        : Promise.resolve(undefined);

      const [sRes, bRes] = await Promise.all([runStates, runBot]);
      statesResult = sRes;
      botResult = bRes;
      if (statesResult?.sheet) shots.statesSheet = statesResult.sheet;
    }

    const hookHint = buildHookHint({
      hookInfo,
      statesList: goStateNames,
      missingStates: statesResult?.missing || [],
      wantBot: Boolean(botBundleCode),
      missingStep: Boolean(botResult?.missingStep || (botBundleCode && !hookInfo.hasStep)),
      missingState: Boolean(botResult?.missingState || (botBundleCode && !hookInfo.hasState)),
    });

    const botRan = Boolean(botResult && !botResult.skipped);
    const botWarnings = botRan ? (botResult.warnings || []) : [];
    const botWarning = botWarnings.length > 0 ? botWarnings.join(' | ') : null;

    const warnings = [];
    const failures = [];
    if (consoleErrors.length > 0) failures.push(`${consoleErrors.length} console error(s): ${consoleErrors[0]}`);
    if (pageErrors.length > 0) failures.push(`${pageErrors.length} uncaught page error(s): ${pageErrors[0]}`);
    if (!allowNetwork && externalRequests.length > 0) failures.push(`${externalRequests.length} external network request(s): ${externalRequests[0]}`);
    if (!canvasInfo || canvasInfo.width < 320 || canvasInfo.height < 200) failures.push('Missing or collapsed <canvas> element.');
    if (fps.meanFps < 25) failures.push(`Low framerate (${fps.meanFps} FPS).`);
    if (!escapePaused) warnings.push('Escape did not pause: no new pause text, and the picture did not freeze and resume.');
    if (!langToggle.cleanReturnToPrimary) warnings.push(`Live language toggle leaked non-primary text in HUD: ${langToggle.leakedNonAsciiOnReturn.join(', ')}`);
    if (runtimeState.audio.length === 0) warnings.push('No WebAudio AudioContext detected during playtest.');
    if (statesResult?.missing?.length) warnings.push(`Missing state hook(s): ${statesResult.missing.join(', ')}`);
    if (statesResult?.errors?.length) warnings.push(`State capture error(s): ${statesResult.errors[0]}`);
    if (botResult?.skipped) warnings.push(`Bot skipped: ${botResult.reason}`);
    if (botResult && !botResult.skipped && botResult.missingState) warnings.push('Missing window.__game.state() hook: bot receives empty state.');
    if (botResult?.errors?.length) warnings.push(`Bot error(s): ${botResult.errors[0]}`);
    for (const w of botWarnings) warnings.push(`WARN: ${w}`);

    return {
      ok: failures.length === 0,
      target: relPath(target.htmlPath),
      bundleMB: +(bundleBytes / (1024 * 1024)).toFixed(2),
      bootMs,
      canvas: canvasInfo,
      fps,
      consoleErrors,
      pageErrors,
      externalRequests,
      audioContexts: runtimeState.audio,
      localStorageKeys: runtimeState.storageKeys,
      escapePaused,
      pauseDetectedBy: pause.by,
      langToggle,
      shots,
      ...(statesResult ? { states: statesResult } : {}),
      ...(botResult ? { bot: botResult } : {}),
      ...(botRan ? { botWarnings } : {}),
      ...(botWarning ? { botWarning } : {}),
      ...(hookHint ? { hookHint } : {}),
      warnings,
      failures,
    };
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    server.closeAllConnections?.();
    server.close();
  }
}

function formatRunDetail(r) {
  const s = r.summary;
  if (!s) return '-';
  const parts = [];
  if (typeof s.stars === 'number' && s.stars > 0) parts.push(`${s.stars}*`);
  if (typeof s.towers === 'number') parts.push(`${s.towers}tw`);
  if (typeof s.kills === 'number') parts.push(`${s.kills}k`);
  if (typeof s.bossHp === 'number' && s.bossHp > 0) parts.push(`boss:${s.bossHp}`);
  if (r.result !== 'win' && typeof s.enemies === 'number' && s.enemies > 0) parts.push(`${s.enemies}e`);
  return parts.join(' ') || '-';
}

function formatWaveTrace(waves) {
  const list = (waves || []).slice(0, 12).map((w) => {
    const wh = w.health === null || w.health === undefined ? '-' : Math.round(w.health);
    const wm = w.money === null || w.money === undefined ? '-' : Math.round(w.money);
    const wt = w.time === null || w.time === undefined ? '' : `@${Math.round(w.time)}`;
    return `${w.wave}${wt}:${wh}/${wm}`;
  });
  if ((waves || []).length > 12) list.push('...');
  return list.join(' ') || '-';
}

function formatBotLines(bot) {
  if (!bot) return [];
  if (bot.skipped) return [`  Bot: skipped (${bot.reason})`];
  const simSec = (bot.simMs / 1000).toFixed(1);
  const hasPlans = Array.isArray(bot.plans) && bot.plans.length > 0;
  const multiSpeed = hasPlans && Array.isArray(bot.speeds) && bot.speeds.length > 1;
  const lines = [];

  if (hasPlans) {
    const detStrings = bot.runs.map((r) => formatRunDetail(r));
    const detW = Math.min(28, Math.max(6, ...detStrings.map((s) => s.length)));
    if (multiSpeed) {
      lines.push(`  Bot (${bot.plans.length} plan(s) x ${bot.speeds.length} speed(s), ${simSec}s sim, ${bot.botFile}):`);
      lines.push(`    ${'plan'.padEnd(9)} ${'speed'.padEnd(7)}  ${'result'.padEnd(7)} ${'wave'.padStart(4)} ${'time'.padStart(5)} ${'hp'.padStart(4)} ${'money'.padStart(6)}  ${'detail'.padEnd(detW)}  waves (w@t:hp/$)`);
    } else {
      const r0 = bot.runs[0];
      const sp = r0?.speed || r0?.skill || bot.speeds?.[0] || 'normal';
      const rt = typeof r0?.rateHz === 'number' ? `${r0.rateHz}Hz` : '-';
      const dl = typeof r0?.delay === 'number' ? `${r0.delay.toFixed(2)}s` : '-';
      lines.push(`  Bot (${bot.plans.length} plan(s), speed ${sp} ${rt}/${dl}, ${simSec}s sim, ${bot.botFile}):`);
      lines.push(`    ${'plan'.padEnd(9)}  ${'result'.padEnd(7)} ${'wave'.padStart(4)} ${'time'.padStart(5)} ${'hp'.padStart(4)} ${'money'.padStart(6)}  ${'detail'.padEnd(detW)}  waves (w@t:hp/$)`);
    }
    for (let i = 0; i < bot.runs.length; i++) {
      const r = bot.runs[i];
      const pl = String(r.plan ?? '-').slice(0, 9).padEnd(9);
      const spCol = multiSpeed ? ` ${String(r.speed ?? r.skill).slice(0, 7).padEnd(7)}` : '';
      const res = String(r.result).slice(0, 7).padEnd(7);
      const wv = (r.wave === null || r.wave === undefined ? '-' : String(r.wave)).padStart(4);
      const tm = `${Math.round(r.time ?? 0)}s`.padStart(5);
      const hp = (r.health === null || r.health === undefined ? '-' : String(Math.round(r.health))).padStart(4);
      const mn = (r.money === null || r.money === undefined ? '-' : String(Math.round(r.money))).padStart(6);
      const det = detStrings[i].slice(0, detW).padEnd(detW);
      lines.push(`    ${pl}${spCol}  ${res} ${wv} ${tm} ${hp} ${mn}  ${det}  ${formatWaveTrace(r.waves)}`);
    }
  } else {
    const detStrings = bot.runs.map((r) => formatRunDetail(r));
    const detW = Math.min(28, Math.max(6, ...detStrings.map((s) => s.length)));
    lines.push(`  Bot (${bot.runs.length} skill(s), ${simSec}s sim, ${bot.botFile}):`);
    lines.push(`    ${'skill'.padEnd(9)} ${'rate'.padStart(5)} ${'delay'.padStart(5)}  ${'result'.padEnd(7)} ${'wave'.padStart(4)} ${'time'.padStart(5)} ${'hp'.padStart(4)} ${'money'.padStart(6)}  ${'detail'.padEnd(detW)}  waves (w@t:hp/$)`);
    for (let i = 0; i < bot.runs.length; i++) {
      const r = bot.runs[i];
      const sk = String(r.skill).slice(0, 9).padEnd(9);
      const rt = (typeof r.rateHz === 'number' ? `${r.rateHz}Hz` : '-').padStart(5);
      const dl = (typeof r.delay === 'number' ? `${r.delay.toFixed(2)}s` : '-').padStart(5);
      const res = String(r.result).slice(0, 7).padEnd(7);
      const wv = (r.wave === null || r.wave === undefined ? '-' : String(r.wave)).padStart(4);
      const tm = `${Math.round(r.time ?? 0)}s`.padStart(5);
      const hp = (r.health === null || r.health === undefined ? '-' : String(Math.round(r.health))).padStart(4);
      const mn = (r.money === null || r.money === undefined ? '-' : String(Math.round(r.money))).padStart(6);
      const det = detStrings[i].slice(0, detW).padEnd(detW);
      lines.push(`    ${sk} ${rt} ${dl}  ${res} ${wv} ${tm} ${hp} ${mn}  ${det}  ${formatWaveTrace(r.waves)}`);
    }
  }

  const botWarns = Array.isArray(bot.warnings) ? bot.warnings : (bot.warning ? [bot.warning] : []);
  for (const w of botWarns) {
    lines.push(`  WARN: ${w}`);
  }
  return lines;
}

const HELP_TEXT = [
  'OpenGames playtest verifier (tools/playtest.mjs)',
  'Headless Chrome/Edge at 1280x720 over 127.0.0.1. Pack JS files with tools/pack.mjs.',
  '',
  'Usage:',
  '  node tools/playtest.mjs <html-file | game-dir | slug> [options]',
  '',
  'Target: <html-file>, <game-dir> (dist/index.html or index.html), or <slug> (games/<slug>/).',
  '',
  'Options:',
  '  --out <dir>      Output dir (default: games/<slug>/.shots/playtest)',
  '  --duration <n>   Active input sec, 2-30 (default: 6)',
  '  --lang2 <code>   Fallback ?lang=<code> if no on-screen lang toggle exists',
  '  --states <list>  Any go.<name>, click:XxY, key:K, wait:S, shot:L -> states-sheet.jpg',
  '  --bot <file>     JS fn(state, api) run in headless sim; gets plan, speed, rateHz, delay',
  '  --plans <list>   Named plans (e.g. good,poor,nothing; 1 row/plan, built-in nothing)',
  '  --speed <list>   Bot speed preset(s) (default: normal with --plans; alias --skills)',
  '  --skills <list>  Skill speeds for --bot without --plans (default: novice,normal,skilled)',
  '  --bot-max-time   Max simulated game sec per run (default: 600)',
  '  --allow-network  Allow external HTTP requests (default: block & fail)',
  '  --json           Emit pure JSON to stdout (<25-line text summary otherwise)',
  '  -h, --help       Show this help and exit 0',
  '',
  'Hook (optional): window.__game = { step(dt), state(), go: { title(), play(), ... } }',
  '',
  'Pass/Fail (exit 1 on fail):',
  '  Fail: console/page error, external req, <canvas> <320x200, FPS <25.',
  '  Warn: Escape pause, CJK leak, no Audio, missing hook, poor/nothing wins, good loses, alike.',
  '',
  'Shots: 01-title.png, 02-title-lang2.png, 03-play-start.png, 04-play-active.png,',
  '  05-pause.png, states-sheet.jpg (--states).',
  '',
  'JSON: { ok, target, bundleMB, bootMs, canvas, fps, consoleErrors, pageErrors,',
  '  externalRequests, audioContexts, localStorageKeys, escapePaused, pauseDetectedBy,',
  '  langToggle, shots, states?, bot?, botWarnings?, botWarning?, hookHint?, warnings, failures }',
  '',
  'Env: CHROME_BIN or PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH.',
  'Exports: findBrowserExecutable, runPlaytest, detectEscapePause, resolvePlaytestTarget.',
  '',
].join('\n');

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const target = args._[0];
  if (!target || args.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }
  try {
    const res = await runPlaytest(target, {
      out: typeof args.out === 'string' ? args.out : undefined,
      duration: args.duration ? Number(args.duration) : 6,
      lang2: typeof args.lang2 === 'string' ? args.lang2 : undefined,
      allowNetwork: Boolean(args['allow-network']),
      states: typeof args.states === 'string' ? args.states : undefined,
      bot: typeof args.bot === 'string' ? args.bot : (args.bot === true ? '' : undefined),
      plans: typeof args.plans === 'string' ? args.plans : (args.plans === true ? true : undefined),
      speed: typeof args.speed === 'string' ? args.speed : undefined,
      skills: typeof args.skills === 'string' ? args.skills : undefined,
      botMaxTime: args['bot-max-time'] ? Number(args['bot-max-time']) : undefined,
      botDt: args['bot-dt'] ? Number(args['bot-dt']) : undefined,
      seed: args.seed ? Number(args.seed) : undefined,
    });
    if (!res.ok) {
      failResult('PLAYTEST_FAILED', res.failures.join(' | '), 'Fix runtime errors and re-run tools/playtest.mjs.', res, isJson);
    }
    emitResult(res, isJson, (d) => {
      const baseShots = Object.entries(d.shots)
        .filter(([k]) => k !== 'statesSheet')
        .map(([, v]) => v);
      const lines = [
        `[playtest] PASS ${d.target} (${d.bundleMB} MB, boot ${d.bootMs}ms, ${d.fps.meanFps} FPS, 0 errors, 0 ext reqs)`,
        `  Audio: ${d.audioContexts.length} ctx (${d.audioContexts.map((a) => a.state).join(',') || 'none'}) | Escape pause: ${d.escapePaused} | Save keys: ${d.localStorageKeys.join(', ') || 'none'}`,
        `  Screenshots: ${baseShots.join(', ')}`,
      ];
      if (d.states) {
        const names = d.states.items.map((x) => (x.ok ? x.name : `${x.name}!`)).join(', ');
        lines.push(`  States (${d.states.captured}/${d.states.count}, ${(d.states.captureMs / 1000).toFixed(1)}s): ${d.states.sheet || 'skipped'} [${names}]`);
      }
      if (d.bot) {
        lines.push(...formatBotLines(d.bot));
      }
      const botWarnSet = new Set((d.botWarnings || []).map((w) => `WARN: ${w}`));
      const extraWarnings = d.warnings.filter((w) => !botWarnSet.has(w));
      if (extraWarnings.length) {
        lines.push(`  Warnings: ${extraWarnings.join(' | ')}`);
      }
      if (d.hookHint) {
        const prefix = d.hookHint.startsWith('window.__game') ? 'Add hook' : 'Add to window.__game';
        lines.push(`  ${prefix}: ${d.hookHint}`);
      }
      return lines.join('\n');
    });
  } catch (err) {
    failResult(err?.code || 'PLAYTEST_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  await main();
  process.exit(0);
}
