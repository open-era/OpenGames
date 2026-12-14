/**
 * Opt-In Real Browser E2E Smoke Runner (`npm run test:e2e`).
 * Scaffolds 2D (WebGL2), Canvas2D (Parchment), and 3D (Three.js) cartridges into an isolated
 * temp folder, bundles single-file HTML5 via `build.mjs`, and boots each in headless Chromium
 * verifying zero runtime/shader errors, non-blank frames, bespoke HUD, VisualMetrics, and gallery.
 *
 * Usage:
 *   node tools/e2e-smoke.mjs [--gpu auto|gpu|swiftshader] [--json]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'esbuild';
import { parseArgs, emitResult, failResult, isMainModule, ROOT } from './lib/cli.mjs';
import { startStaticServer } from './lib/static-server.mjs';
import { launchSession, sleep } from './lib/browser-harness.mjs';
import { scaffoldNewGame } from './new-game.mjs';
import { buildGame } from './build.mjs';
import { buildCatalog } from './catalog.mjs';

const CASES = [
  { slug: 'smoke-2d', opts: { genreId: 'action-survivor', art: 'neon-cyber', hudStyle: 'arcade-marquee', tone: 'arcade-kinetic', lighting: 'neon-night', metaProg: 'meta-currency-shop', pacing: 'brisk-arcade', controls: 'twin-stick-aim', palette: 'colorblind-okabe-ito', failState: 'permadeath-run', combat: 'projectile-ranged', ai: 'swarm-flocking', vfx: 'juicy-arcade', session: 'arcade-10min', economy: 'score-multiplier-chain', narrative: 'none-pure-arcade', feel: 'snappy-instant', camJuice: 'punched-impact-shake', progCurve: 'exponential-power-fantasy', worldScale: 'compact-arena', soundMix: 'punchy-sfx-forward', uiDensity: 'balanced-arcade-bar', a11y: 'colorblind-assisted', foley: 'sci-fi-laser-synth', anim: 'smooth-60fps', scoring: 'survival-time-waves' } },
  { slug: 'smoke-canvas2d', opts: { genreId: 'card-deckbuilder', art: 'hand-painted-parchment', hudStyle: 'parchment-ribbon', tone: 'cozy-wholesome', lighting: 'candlelit-warm', metaProg: 'unlock-codex', pacing: 'contemplative-turn', controls: 'pointer-drag-drop', palette: 'style-native', failState: 'undo-turn-rewind', combat: 'card-synergy-combo', ai: 'card-heuristic-bot', vfx: 'crisp-tactile', session: 'roguelike-25min', economy: 'deck-mana-curve', narrative: 'codex-lore-entries', feel: 'tactile-board-snap', camJuice: 'locked-static', progCurve: 'risk-curse-tradeoff', worldScale: 'single-screen-board', soundMix: 'asmr-tactile-quiet', uiDensity: 'accessibility-large-text', a11y: 'high-visibility-large', foley: 'wood-paper-tabletop', anim: 'card-flip-slide-tween', scoring: 'raw-points-highscore' } },
  { slug: 'smoke-3d', opts: { genreId: 'flight-space-sim', art: 'dark-gothic', hudStyle: 'cockpit-mfd', tone: 'tense-suspense', lighting: 'moonlit-silver', metaProg: 'score-only', pacing: 'steady-adventure', controls: 'gamepad-first', palette: 'cool-nordic-triad', failState: 'checkpoint-retry', combat: 'projectile-ranged', ai: 'pattern-choreographed', vfx: 'cinematic-atmospheric', session: 'campaign-episodic', economy: 'ammo-scarcity-survival', narrative: 'radio-codec-comms', feel: 'weighty-momentum', camJuice: 'dynamic-lookahead', progCurve: 'linear-steady', worldScale: 'cosmic-star-sector', soundMix: 'atmospheric-reverb-bed', uiDensity: 'tactical-multi-panel', a11y: 'audio-captions-visual', foley: 'orchestral-resonant', anim: 'procedural-ik-spring', scoring: 'completion-percentage' } },
  { slug: 'smoke-blank', opts: { archetype: 'blank', art: 'blueprint-schematic', hudStyle: 'minimal-floating', tone: 'cerebral-clinical', lighting: 'studio-flat', metaProg: 'star-rating-mastery', pacing: 'zen-meditative', controls: 'mouse-only-tactical', palette: 'style-native', failState: 'no-fail-cozy', combat: 'non-violent-puzzle', ai: 'passive-ambient-wildlife', vfx: 'minimal-clean', session: 'endless-chill', economy: 'none-pure-skill', narrative: 'environmental-props', feel: 'grid-step-crisp', camJuice: 'motion-safe-reduced', progCurve: 'flat-skill-pure', worldScale: 'single-screen-board', soundMix: 'streamer-safe-no-music', uiDensity: 'minimal-corner-chips', a11y: 'zero-flashing-photosensitive', foley: 'organic-nature-water', anim: 'minimal-fade-cut', scoring: 'cozy-unscored-sandbox' } },
];

async function probeEffects(browser) {
  const bundle = await build({
    entryPoints: [path.join(ROOT, 'tools/lib/vfx-probe.ts')], tsconfig: path.join(ROOT, 'tsconfig.base.json'),
    bundle: true, format: 'iife', globalName: 'probe', platform: 'browser', write: false, minify: true,
  });
  const effects = [];
  for (const mode of ['2d', '3d', 'canvas2d', 'canvas2d-cpu']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push(e.message));
    try {
      if (mode === 'canvas2d-cpu') await page.evaluate(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (id, ...args) {
          return id === 'webgl2' ? null : get.call(this, id, ...args);
        };
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const result = await page.evaluate(m => window.probe.run(m), mode === 'canvas2d-cpu' ? 'canvas2d' : mode);
      if (errors.length) throw new Error(errors.join('\n'));
      effects.push({ ...result, mode });
    } finally {
      await page.close();
    }
  }
  return effects;
}

async function probeWorkbench(browser, url, rootDir) {
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(rootDir, 'index.html'));
  const catalog = buildCatalog({ gamesDir: path.join(rootDir, 'games'), outPath: path.join(rootDir, 'catalog.js') });
  if (!catalog.ok || catalog.count !== CASES.length) throw new Error('Invalid workbench catalog');
  const page = await browser.newPage();
  try {
    await page.goto(url + '/?game=smoke-canvas2d');
    await page.waitForFunction(() => document.getElementById('gameFrame').contentWindow.__GAME__?.ready, null, { timeout: 15000 });
    const links = ['https://antgames.ai/', 'https://openvfx.ai/', 'https://openassets.antgames.ai/'];
    for (const link of links) {
      if (!await page.locator(`a[href="${link}"]`).isVisible()) throw new Error('Missing link to ' + link);
    }
    const widths = [1280, 1024, 390];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForFunction(() => {
        const frame = document.getElementById('gameFrame');
        const stage = document.getElementById('stageWrap').getBoundingClientRect();
        const preview = frame.getBoundingClientRect();
        return document.body.scrollWidth <= innerWidth && frame.clientWidth === 1280 && frame.clientHeight === 720 &&
          preview.left >= stage.left && preview.right <= stage.right && preview.width > stage.width * 0.8;
      }, null, { timeout: 3000 });
    }
    return { links, widths, games: catalog.count };
  } finally {
    await page.close();
  }
}

export async function runBrowserE2ESmoke(opts = {}) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-browser-e2e-'));
  const tmpGames = path.join(rootDir, 'games');
  const server = await startStaticServer({ rootDir });
  const session = await launchSession({ server, gpu: opts.gpu });
  const results = [];
  try {
    const effects = await probeEffects(session.browser);
    for (const c of CASES) {
      const t0 = Date.now();
      const scaf = scaffoldNewGame({ slug: c.slug, ...c.opts, gamesDir: tmpGames, writeCatalog: false });
      const built = await buildGame(c.slug, { gamesDir: tmpGames, dev: false, split: false, updateCatalog: false });
      const pageErrors = [];
      const ctx = await session.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.route(/^https?:/, route => {
        if (new URL(route.request().url()).origin === new URL(server.url).origin) return route.continue();
        pageErrors.push(`Unexpected external request to ${route.request().url()}`);
        return route.abort();
      });
      page.on('pageerror', (err) => pageErrors.push(String(err?.message || err)));
      page.on('response', (res) => {
        if (res.status() >= 400 && !res.url().endsWith('/favicon.ico')) {
          pageErrors.push(`HTTP ${res.status()} ${res.url()}`);
        }
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !/^Failed to load resource/.test(msg.text())) {
          pageErrors.push(msg.text());
        }
      });
      try {
        const playUrl = `${server.url}/games/${c.slug}/dist/index.html?dev=1&auto=1&bot=1&manual=1`;
        const playRes = await page.goto(playUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
        if (!playRes || playRes.status() >= 400) {
          throw new Error(`[${c.slug}] HTTP ${playRes?.status() ?? 0} loading ${playUrl}`);
        }
        await page.waitForFunction(() => Boolean(window.__GAME__?.ready), null, { timeout: 15000 }).catch((e) => {
          throw new Error(`[${c.slug}] ${e.message}${pageErrors.length ? ` | errors: ${pageErrors.join(' ; ')}` : ''}`);
        });
        await page.evaluate(() => window.__GAME__.step(1.5));
        await sleep(30);
        const snap = await page.evaluate(() => window.__GAME__.renderToText());
        const vm = await page.evaluate(() => window.__GAME__.visualMetrics?.() ?? null);
        const playPng = await page.screenshot({ type: 'png' });

        // Also boot ?scene=gallery to verify distinct studio turntable render
        const galUrl = `${server.url}/games/${c.slug}/dist/index.html?dev=1&auto=1&manual=1&hud=0&scene=gallery`;
        await page.goto(galUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForFunction(() => Boolean(window.__GAME__?.ready), null, { timeout: 15000 });
        await page.evaluate(() => window.__GAME__.step(0.25));
        await sleep(30);
        const galPng = await page.screenshot({ type: 'png' });

        const ok =
          pageErrors.length === 0 &&
          snap.tick >= 60 &&
          vm !== null &&
          vm.bespokeHudMounted === true &&
          (vm.rawPrimitiveActors ?? 0) === 0 &&
          playPng.length > 5000 &&
          galPng.length > 5000 &&
          !playPng.equals(galPng);
        results.push({
          slug: c.slug,
          mode: scaf.mode,
          artStyle: scaf.artStyle,
          ok,
          kb: built.kb,
          tick: snap.tick,
          score: snap.score,
          bespokeHudMounted: vm?.bespokeHudMounted ?? false,
          depthLayers: vm?.depthLayers ?? 0,
          galleryDistinct: !playPng.equals(galPng),
          errors: pageErrors,
          ms: Date.now() - t0,
        });
      } finally {
        await ctx.close().catch(() => {});
      }
    }
    return {
      ok: results.every((r) => r.ok),
      gpu: session.gpu,
      renderer: session.renderer,
      effects,
      workbench: await probeWorkbench(session.browser, server.url, rootDir),
      results,
    };
  } finally {
    await session.close().catch(() => {});
    await server.close().catch(() => {});
    fs.rmSync(rootDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  try {
    const res = await runBrowserE2ESmoke({ gpu: typeof args.gpu === 'string' ? args.gpu : 'auto' });
    if (!res.ok) {
      failResult('E2E_SMOKE_FAILED', 'One or more browser E2E starter checks failed.', 'Inspect results[].errors.', res, isJson);
    }
    emitResult(res, isJson, (d) =>
      `[e2e-smoke] PASS (${d.results.length}/${d.results.length}, gpu=${d.gpu}): ${d.results.map((r) => `${r.slug}[${r.mode},${r.kb}KB,${r.ms}ms]`).join(', ')}`);
  } catch (err) {
    failResult(err?.code || 'E2E_SMOKE_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
