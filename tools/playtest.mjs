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
 *     [--states title,play,boss,win,lose] [--bot bot.js] [--skills novice,normal,skilled]
 *     [--allow-network] [--json] [-h|--help]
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
  const hp = st.health ?? st.hp ?? st.gate ?? st.lives;
  if (hp !== undefined && hp !== null) parts.push(`hp:${typeof hp === 'number' ? Math.round(hp) : hp}`);
  const money = st.money ?? st.gold ?? st.coins ?? st.cash ?? st.credits;
  if (money !== undefined && money !== null) parts.push(`$${typeof money === 'number' ? Math.round(money) : money}`);
  const time = st.time ?? st.t;
  if (typeof time === 'number' && Number.isFinite(time) && time > 0) parts.push(`${Math.round(time)}s`);
  if (!parts.length && st.mode) parts.push(String(st.mode));
  return parts.join(' ');
}

/**
 * Capture every requested state via `window.__game.go[name]()` in ONE page and composite
 * all frames into ONE labelled contact sheet (`states-sheet.jpg`).
 */
async function captureStatesSheet(browser, baseUrl, statesList, outDir, relPath, allowNetwork, waitHookMs = 2500) {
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

    for (let i = 0; i < statesList.length; i++) {
      const name = statesList[i];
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
          return { ok: false, missing: true, error: `window.__game.go.${stateName}() not found` };
        }
        try {
          await fn.call(go);
          if (typeof g.render === 'function') g.render();
          // Let 2 animation frames paint the new state cleanly without stepping past carefully staged frames
          await new Promise((resolve) => {
            let n = 0;
            const guard = setTimeout(resolve, 160);
            const tick = () => {
              if (++n >= 2) { clearTimeout(guard); resolve(); }
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
          let snapshot = null;
          if (typeof g.state === 'function') {
            try { snapshot = JSON.parse(JSON.stringify(g.state())); } catch { snapshot = null; }
          }
          return { ok: true, missing: false, state: snapshot };
        } catch (err) {
          return { ok: false, missing: false, error: String(err?.message || err) };
        }
      }, name);

      if (stepRes.ok) {
        let b64;
        let mime = 'image/jpeg';
        if (cdp) {
          try {
            const shot = await cdp.send('Page.captureScreenshot', {
              format: 'jpeg',
              quality: 92,
              clip: { x: 0, y: 0, width: 1280, height: 720, scale: 0.5 },
            });
            b64 = shot.data;
          } catch {
            b64 = null;
          }
        }
        if (!b64) {
          const jpgBuf = await page.screenshot({ type: 'jpeg', quality: 92 });
          b64 = jpgBuf.toString('base64');
        }
        items.push({ name, ok: true, ...(stepRes.state ? { state: stepRes.state } : {}) });
        tiles.push({
          index: i + 1,
          name,
          ok: true,
          meta: formatStateMeta(stepRes.state),
          mime,
          b64,
        });
      } else {
        items.push({ name, ok: false, missing: Boolean(stepRes.missing), error: stepRes.error });
        tiles.push({
          index: i + 1,
          name,
          ok: false,
          meta: stepRes.missing ? 'MISSING' : 'ERROR',
          error: stepRes.error,
          mime: null,
          b64: null,
        });
      }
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
 * Run a user-provided bot function across multiple skill levels using fast fixed-step
 * simulation (`window.__game.step(dt)` + `window.__game.state()`) with rendering & audio disabled.
 */
async function runBotSimulation(browser, baseUrl, botBundleCode, botDisplayPath, skills, opts) {
  const t0 = Date.now();
  const dt = Number.isFinite(opts.dt) && opts.dt > 0 ? opts.dt : 1 / 60;
  const maxTime = Number.isFinite(opts.maxTime) && opts.maxTime > 0 ? opts.maxTime : 600;
  const baseSeed = Number.isFinite(opts.seed) ? opts.seed : 1337;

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
        simMs: Date.now() - t0,
        dt: +dt.toFixed(6),
        maxTime,
        runs: [],
        errors,
      };
    }

    const runs = [];
    for (let si = 0; si < skills.length; si++) {
      const skill = skills[si];
      const level = skills.length > 1 ? +(si / (skills.length - 1)).toFixed(3) : 0.5;
      const seed = baseSeed + si * 10007;

      if (si > 0 && !hookCheck.hasReset) {
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 25000 });
        await waitForGameBoot(page, waitHookMs, { frames: 2, hookFirst: true });
      }

      const runRes = await page.evaluate(async ({ bundleCode, skill, level, skillIndex, skills, dt, maxTime, seed }) => {
        // Halt rAF rendering and no-op Canvas/WebGL draw calls during headless simulation
        window.__OG_SIM_PAUSED_RAF = true;
        window.__OG_SIM_NO_RENDER = true;

        const g = window.__game;
        if (typeof g.go?.play === 'function') await g.go.play();
        else if (typeof g.reset === 'function') await g.reset();
        else if (typeof g.newGame === 'function') await g.newGame();

        // Evaluate bot bundle in a fresh closure per skill so module-level state resets cleanly
        let mod;
        try {
          mod = new Function(`${bundleCode}\nreturn typeof __OG_BOT_MOD !== "undefined" ? __OG_BOT_MOD : undefined;`)();
        } catch (err) {
          return { skill, level, result: 'error', error: `Bot load error: ${err?.message || err}`, time: 0, health: null, money: null, wave: null, steps: 0, waves: [], finalState: null };
        }

        const botFn = typeof mod === 'function' ? mod
          : (typeof mod?.default === 'function' ? mod.default
            : (typeof mod?.play === 'function' ? mod.play
              : (typeof mod?.step === 'function' ? mod.step
                : (typeof mod?.bot === 'function' ? mod.bot
                  : (typeof mod?.default?.play === 'function' ? mod.default.play
                    : (typeof mod?.default?.step === 'function' ? mod.default.step : null))))));

        if (typeof botFn !== 'function') {
          return { skill, level, result: 'error', error: 'Bot module must export a function (default, play, or step).', time: 0, health: null, money: null, wave: null, steps: 0, waves: [], finalState: null };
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

        const extractResult = (s) => {
          if (!s || typeof s !== 'object') return null;
          if (typeof s.result === 'string' && s.result) {
            if (/^(win|victory|clear|cleared)$/i.test(s.result)) return 'win';
            if (/^(lose|loss|defeat|gameover|dead|fail)$/i.test(s.result)) return 'lose';
          }
          if (s.won === true || s.win === true) return 'win';
          if (s.lose === true || s.lost === true) return 'lose';
          const m = String(s.mode ?? s.phase ?? s.screen ?? '').toLowerCase();
          if (m === 'win' || m === 'victory') return 'win';
          if (m === 'lose' || m === 'loss' || m === 'defeat' || m === 'gameover') return 'lose';
          if ((s.over === true || m === 'results') && s.won === false) return 'lose';
          return null;
        };

        const numOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(1) : null);
        const getWave = (s) => (s?.wave ?? s?.level ?? s?.stage ?? null);
        const getHealth = (s) => numOrNull(s?.health ?? s?.hp ?? s?.gate ?? s?.lives ?? s?.shield);
        const getMoney = (s) => numOrNull(s?.money ?? s?.gold ?? s?.coins ?? s?.cash ?? s?.credits ?? s?.score);
        const getTime = (s, fallback) => {
          const v = s?.time ?? s?.t;
          return typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(1) : +fallback.toFixed(1);
        };

        let simT = 0;
        let steps = 0;
        let tick = 0;
        let steppedThisCall = 0;
        const maxSteps = Math.ceil(maxTime / dt) + 5;
        const waves = [];
        let lastWave = Symbol('none');

        const recordWave = (s, forceUpdate = false) => {
          const w = getWave(s);
          if (w === null || w === undefined) return;
          const entry = { wave: w, time: getTime(s, simT), health: getHealth(s), money: getMoney(s) };
          if (w !== lastWave) {
            lastWave = w;
            waves.push(entry);
          } else if (forceUpdate && waves.length > 0) {
            waves[waves.length - 1] = entry;
          }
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
              recordWave(s, false);
              if (extractResult(s)) break;
            }
          } else {
            g.step(dur, { render: false });
            simT += dur;
            steps++;
            steppedThisCall += dur;
          }
        };

        const api = {
          skill,
          level,
          skillIndex,
          skills,
          dt,
          t: 0,
          tick: 0,
          seed,
          rand,
          step: doStep,
          state: readState,
          game: g,
          go: g.go,
        };

        let result = null;
        let curState = readState();
        recordWave(curState, false);

        try {
          while (simT < maxTime && steps < maxSteps) {
            result = extractResult(curState);
            if (result) break;

            api.t = simT;
            api.tick = tick;
            steppedThisCall = 0;

            const ret = botFn(curState, api);
            const resolved = ret && typeof ret.then === 'function' ? await ret : ret;
            if (resolved === false || resolved?.done === true) {
              curState = readState();
              result = extractResult(curState);
              break;
            }

            if (steppedThisCall === 0) {
              g.step(dt, { render: false });
              simT += dt;
              steps++;
            }

            tick++;
            curState = readState();
            recordWave(curState, false);
            result = extractResult(curState);
            if (result) break;
          }
        } catch (err) {
          return {
            skill,
            level,
            result: 'error',
            error: String(err?.message || err),
            time: getTime(curState, simT),
            health: getHealth(curState),
            money: getMoney(curState),
            wave: getWave(curState),
            steps,
            waves,
            finalState: null,
          };
        }

        curState = readState();
        recordWave(curState, true);
        if (!result) result = extractResult(curState) || 'timeout';

        let cleanFinal = null;
        try { cleanFinal = JSON.parse(JSON.stringify(curState)); } catch { cleanFinal = null; }

        return {
          skill,
          level,
          result,
          time: getTime(curState, simT),
          health: getHealth(curState),
          money: getMoney(curState),
          wave: getWave(curState),
          steps,
          waves,
          finalState: cleanFinal,
        };
      }, { bundleCode: botBundleCode, skill, level, skillIndex: si, skills, dt, maxTime, seed });

      runs.push(runRes);
      if (runRes.error) errors.push(`${skill}: ${runRes.error}`);
    }

    return {
      ok: errors.length === 0,
      skipped: false,
      missingStep: false,
      missingState: !hookCheck.hasState,
      botFile: botDisplayPath,
      simMs: Date.now() - t0,
      dt: +dt.toFixed(6),
      maxTime,
      runs,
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

  const statesList = parseCsvList(opts.states);
  const skillsList = parseCsvList(opts.skills);
  const skills = skillsList.length > 0 ? skillsList : DEFAULT_SKILLS;

  let botBundleCode = null;
  let botDisplayPath = null;
  if (opts.bot !== undefined && opts.bot !== false && opts.bot !== null) {
    const botAbs = resolveBotPath(opts.bot, displayBase, target.rootDir);
    botDisplayPath = relPath(botAbs);
    botBundleCode = await compileBotBundle(botAbs);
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
    if (statesList.length > 0 || botBundleCode) {
      const waitHookMs = hookInfo.hasGame ? 4000 : 300;
      const runStates = statesList.length > 0
        ? (hookInfo.hasGame && hookInfo.hasGo
            ? captureStatesSheet(browser, baseUrl, statesList, target.outDir, relPath, allowNetwork, waitHookMs)
            : Promise.resolve({
                ok: true,
                sheet: null,
                width: 0,
                height: 0,
                bytes: 0,
                captureMs: 0,
                count: statesList.length,
                captured: 0,
                missing: [...statesList],
                items: statesList.map((name) => ({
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
            ? runBotSimulation(browser, baseUrl, botBundleCode, botDisplayPath, skills, {
                dt: opts.botDt ? Number(opts.botDt) : undefined,
                maxTime: opts.botMaxTime ? Number(opts.botMaxTime) : undefined,
                seed: opts.seed ? Number(opts.seed) : undefined,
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
                simMs: 0,
                dt: +dtVal.toFixed(6),
                maxTime: maxTimeVal,
                runs: [],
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
      statesList,
      missingStates: statesResult?.missing || [],
      wantBot: Boolean(botBundleCode),
      missingStep: Boolean(botResult?.missingStep || (botBundleCode && !hookInfo.hasStep)),
      missingState: Boolean(botResult?.missingState || (botBundleCode && !hookInfo.hasState)),
    });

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

function formatBotLines(bot) {
  if (!bot) return [];
  if (bot.skipped) return [`  Bot: skipped (${bot.reason})`];
  const simSec = (bot.simMs / 1000).toFixed(1);
  const lines = [
    `  Bot (${bot.runs.length} skill(s), ${simSec}s sim, ${bot.botFile}):`,
    `    ${'skill'.padEnd(9)} ${'result'.padEnd(7)} ${'time'.padStart(5)} ${'hp'.padStart(4)} ${'money'.padStart(6)}  waves (w:hp/$)`,
  ];
  for (const r of bot.runs) {
    const sk = String(r.skill).slice(0, 9).padEnd(9);
    const res = String(r.result).slice(0, 7).padEnd(7);
    const tm = `${Math.round(r.time ?? 0)}s`.padStart(5);
    const hp = (r.health === null || r.health === undefined ? '-' : String(Math.round(r.health))).padStart(4);
    const mn = (r.money === null || r.money === undefined ? '-' : String(Math.round(r.money))).padStart(6);
    const wList = (r.waves || []).slice(0, 12).map((w) => {
      const wh = w.health === null || w.health === undefined ? '-' : Math.round(w.health);
      const wm = w.money === null || w.money === undefined ? '-' : Math.round(w.money);
      return `${w.wave}:${wh}/${wm}`;
    });
    if ((r.waves || []).length > 12) wList.push('...');
    lines.push(`    ${sk} ${res} ${tm} ${hp} ${mn}  ${wList.join(' ') || '-'}`);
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
  '  --states <list>  States via window.__game.go[name]() -> states-sheet.jpg',
  '  --bot <file>     JS fn play(state, api) for fast zero-render fixed-step sim',
  '  --skills <list>  Skill levels for --bot (default: novice,normal,skilled)',
  '  --bot-max-time   Max simulated game sec per skill (default: 600)',
  '  --allow-network  Allow external HTTP requests (default: block & fail)',
  '  --json           Emit pure JSON to stdout (<25-line text summary otherwise)',
  '  -h, --help       Show this help and exit 0',
  '',
  'Optional hook (works identically without it):',
  '  window.__game = { step(dt), state(), go: { title(), play(), boss(), win(), lose() } }',
  '',
  'Pass/Fail (exit 1 on fail):',
  '  Fail: console/page error, external req (unless --allow-network), <canvas> <320x200, FPS <25.',
  '  Warn: Escape pause failed, leaked CJK HUD text, no AudioContext, missing hook.',
  '',
  'Shots: 01-title.png, 02-title-lang2.png, 03-play-start.png, 04-play-active.png,',
  '  05-pause.png, states-sheet.jpg (--states).',
  '',
  'JSON: { ok, target, bundleMB, bootMs, canvas, fps, consoleErrors, pageErrors,',
  '  externalRequests, audioContexts, localStorageKeys, escapePaused, pauseDetectedBy,',
  '  langToggle, shots, states?, bot?, hookHint?, warnings, failures }',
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
      if (d.warnings.length) {
        lines.push(`  Warnings: ${d.warnings.join(' | ')}`);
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
