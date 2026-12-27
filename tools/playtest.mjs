#!/usr/bin/env node
/**
 * OpenGames 30-Second Universal Framework-Agnostic Playtest & Visual Verifier (`tools/playtest.mjs`).
 *
 * Works on ANY HTML5 browser game (Vanilla WebGL2, Canvas2D, Three.js, Pixi, etc.) — ZERO engine ABI required.
 * Launches headless Chrome/Edge at 1280x720 over a local offline HTTP server, tests real user interactions
 * (title, live language toggle + return-toggle leak check, start, live KB+mouse gameplay, FPS, WebAudio,
 * Escape pause, localStorage persistence), and saves 5 PNG screenshots for visual inspection.
 *
 * Usage:
 *   node tools/playtest.mjs <path/to/dist/index.html | path/to/game-dir | slug>
 *     [--out <shots-dir>] [--duration <sec, default 6>] [--lang2 <zh|ja|es|...>] [--allow-network] [--json] [-h|--help]
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import {
  ROOT, GAMES_DIR, resolveGame, toRelPath, parseArgs, emitResult, failResult, isMainModule,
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
  const burst = async () => {
    const frames = [];
    for (let i = 0; i < 4; i++) {
      if (i) await page.waitForTimeout(200);
      frames.push((await page.screenshot()).toString('base64'));
    }
    return frames;
  };

  const playing = await burst();
  const textBefore = new Set(await textLines());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(550);
  const newText = (await textLines()).filter((line) => !textBefore.has(line));
  if (opts.shotPath) await page.screenshot({ path: opts.shotPath });
  const held = await burst();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(550);
  const resumed = await burst();

  if (newText.some((line) => PAUSE_WORDS.test(line))) return { paused: true, by: 'text' };

  const diff = await page.evaluate(async ({ groups }) => {
    const ctx = new OffscreenCanvas(640, 360).getContext('2d', { willReadFrequently: true });
    const pixels = async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      ctx.drawImage(bitmap, 0, 0, 640, 360);
      return ctx.getImageData(0, 0, 640, 360).data;
    };
    const changed = (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
      }
      return n / (a.length / 4);
    };
    const [playing, held, resumed] = await Promise.all(groups.map((g) => Promise.all(g.map(pixels))));
    const motion = (f) => Math.max(...f.slice(1).map((x, i) => changed(f[i], x)));
    return {
      playing: motion(playing),
      held: motion(held),
      resumed: motion(resumed),
      onEscape: changed(playing.at(-1), held.at(-1)),
      afterResume: changed(playing.at(-1), resumed.at(-1)),
    };
  }, { groups: [playing, held, resumed] });

  if (diff.playing > STILL) {
    const frozenLimit = Math.max(STILL, diff.playing * 0.1);
    const paused = diff.held <= frozenLimit && diff.resumed > frozenLimit;
    return { paused, by: paused ? 'picture-froze' : null };
  }
  const paused = diff.onEscape > 0.02 && diff.afterResume < diff.onEscape * 0.25;
  return { paused, by: paused ? 'picture-overlay' : null };
}

/**
 * Run a fast (~25-30s) live interactive playtest & visual screenshot capture on any HTML5 game.
 */
export async function runPlaytest(targetArg, opts = {}) {
  const displayBase = opts.cwd ?? process.cwd();
  const relPath = (absPath) => (displayBase === ROOT
    ? toRelPath(absPath)
    : path.relative(displayBase, absPath).replace(/\\/g, '/'));
  const target = resolvePlaytestTarget(targetArg, opts);
  fs.mkdirSync(target.outDir, { recursive: true });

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

    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('http://127.0.0.1') || url.startsWith('data:') || url.startsWith('blob:')) {
        route.continue();
      } else {
        externalRequests.push(url);
        if (allowNetwork) route.continue();
        else route.abort();
      }
    });

    const t0 = Date.now();
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('canvas', { timeout: 12000 });
    await page.evaluate(() => new Promise((r) => {
      let frames = 0;
      const timer = setTimeout(r, 3000);
      const step = () => { if (++frames >= 6) { clearTimeout(timer); r(); } else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }));
    await page.waitForTimeout(450);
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
      await page.waitForTimeout(600);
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
      await page.waitForTimeout(500);
    } else if (opts.lang2) {
      const p2 = await context.newPage();
      await p2.route('**/*', (r) => (r.request().url().startsWith('http://127.0.0.1') || r.request().url().startsWith('data:') ? r.continue() : r.abort()));
      await p2.goto(`${baseUrl}?lang=${encodeURIComponent(opts.lang2)}`, { waitUntil: 'domcontentloaded' });
      await p2.waitForTimeout(1200);
      const langShot = path.join(target.outDir, '02-title-lang2.png');
      await p2.screenshot({ path: langShot });
      shots.titleLang2 = toRelPath(langShot);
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

    await page.waitForTimeout(1600);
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

    // 4. Measure real FPS & drive live keyboard + mouse input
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

    const activeShot = path.join(target.outDir, '04-play-active.png');
    await page.screenshot({ path: activeShot });
    shots.playActive = relPath(activeShot);

    await page.mouse.up({ button: 'left' });
    await page.keyboard.up('Space');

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

    // 5. Escape pause check (input released above; let the scene settle first)
    await page.waitForTimeout(300);
    const pauseShot = path.join(target.outDir, '05-pause.png');
    const pause = await detectEscapePause(page, { shotPath: pauseShot });
    const escapePaused = pause.paused;
    shots.pause = relPath(pauseShot);

    const runtimeState = await page.evaluate(() => ({
      audio: (window.__OG_AUDIO || []).map((a) => ({ state: a.state, sampleRate: a.sampleRate })),
      storageKeys: Object.keys(localStorage),
    }));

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

    await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    await Promise.race([context.close().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);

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
      warnings,
      failures,
    };
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    server.closeAllConnections?.();
    server.close();
  }
}

const HELP_TEXT = [
  'OpenGames playtest verifier (tools/playtest.mjs)',
  'Runs any offline HTML5 game in headless Chrome/Edge at 1280x720 over 127.0.0.1.',
  '',
  'Usage:',
  '  node tools/playtest.mjs <html-file | game-dir | slug> [options]',
  '',
  'Target:',
  '  <html-file>   HTML file path (serves its folder).',
  '  <game-dir>    Folder with dist/index.html or index.html.',
  '  <slug>        Folder under games/<slug>/ (case-insensitive).',
  '',
  'Options:',
  '  --out <dir>      Screenshot dir (default: <game-dir>/.shots/playtest)',
  '  --duration <n>   Active input sec, 2-30 (default: 6)',
  '  --lang2 <code>   Fallback ?lang=<code> if no on-screen lang toggle exists',
  '  --allow-network  Allow external HTTP requests (default: block & fail)',
  '  --json           Emit pure JSON to stdout (text summary otherwise)',
  '  -h, --help       Show this help and exit 0',
  '',
  'Pass/Fail (exit 1 on failure):',
  '  Fail: console error, pageerror, external request (unless --allow-network;',
  '  127.0.0.1/data:/blob: ok), <canvas> < 320x200, or mean FPS < 25.',
  '  Warn (exit 0): Escape did not pause (DOM text or canvas freeze/overlay',
  '  on double Escape), leaked CJK HUD text on lang return, or no AudioContext.',
  '',
  'Screenshots (--out, default games/<slug>/.shots/playtest/):',
  '  01-title.png, 02-title-lang2.png (if lang toggle/--lang2),',
  '  03-play-start.png (Play/Start click or Enter/Space),',
  '  04-play-active.png (WASD+Space+Shift+E+mouse), 05-pause.png (Escape).',
  '',
  'JSON (--json):',
  '  { ok, target, bundleMB, bootMs, canvas:{width,height,rectW,rectH},',
  '    fps:{frames,meanFps,meanMs,p95Ms,droppedPct}, consoleErrors, pageErrors,',
  '    externalRequests, audioContexts:[{state,sampleRate}], localStorageKeys,',
  '    escapePaused, pauseDetectedBy, langToggle:{found,switched,',
  '    cleanReturnToPrimary,leakedNonAsciiOnReturn}, shots, warnings, failures }',
  '  Error: { ok:false, error:{ code, message, suggestedFix, ...above } }',
  '',
  'Env: CHROME_BIN or PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH overrides browser.',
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
    });
    if (!res.ok) {
      failResult('PLAYTEST_FAILED', res.failures.join(' | '), 'Fix runtime errors and re-run tools/playtest.mjs.', res, isJson);
    }
    emitResult(res, isJson, (d) => [
      `[playtest] PASS ${d.target} (${d.bundleMB} MB, boot ${d.bootMs}ms, ${d.fps.meanFps} FPS, 0 errors, 0 ext reqs)`,
      `  Audio: ${d.audioContexts.length} ctx (${d.audioContexts.map((a) => a.state).join(',') || 'none'}) | Escape pause: ${d.escapePaused} | Save keys: ${d.localStorageKeys.join(', ') || 'none'}`,
      `  Screenshots: ${Object.values(d.shots).join(', ')}`,
      ...(d.warnings.length ? [`  Warnings: ${d.warnings.join(' | ')}`] : []),
    ].join('\n'));
  } catch (err) {
    failResult(err?.code || 'PLAYTEST_ERROR', err?.message || String(err), '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  await main();
  process.exit(0);
}
