/**
 * Studio Asset Gallery Capturer & SHA-256 Proof Writer (`?scene=gallery`).
 * Renders `games/<slug>/dist/index.html?dev=1&auto=1&manual=1&hud=0&scene=gallery` at `1600x900`,
 * steps `0.5s`, saves `.shots/gallery.png`, verifies `uniqueColors >= 24` & `0` runtime errors,
 * and records `{ distSha256, capturedAt, stats, visualMetrics }` to `.shots/gallery.meta.json`.
 *
 * Usage:
 *   node tools/gallery.mjs <slug> [--build] [--gpu auto|gpu|swiftshader] [--json]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT,
  GAMES_DIR,
  resolveGame,
  parseArgs,
  emitResult,
  failResult,
  isMainModule,
} from './lib/cli.mjs';
import { launchSession, openPage, sleep } from './lib/browser-harness.mjs';
import { buildGame } from './build.mjs';

export const GALLERY_QUERY = 'dev=1&auto=1&manual=1&hud=0&scene=gallery';

export function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/**
 * Capture `1600x900` studio gallery proof (`gallery.png` + `gallery.meta.json`) for `<slug>`.
 * @param {string} slug
 * @param {{ build?: boolean, gpu?: string, session?: any, gamesDir?: string }} [opts]
 */
function isDistStale(gameDir, distFile) {
  if (!fs.existsSync(distFile)) return true;
  const distMtime = fs.statSync(distFile).mtimeMs;
  const srcDir = path.join(gameDir, 'src');
  if (!fs.existsSync(srcDir)) return false;
  const stack = [srcDir];
  while (stack.length > 0) {
    const cur = stack.pop();
    for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (fs.statSync(full).mtimeMs > distMtime) return true;
    }
  }
  return false;
}

export async function captureGallery(slug, opts = {}) {
  const gamesDir = opts.gamesDir || GAMES_DIR;
  const canonical = resolveGame(slug, gamesDir);
  const dir = path.join(gamesDir, canonical);
  const distFile = path.join(dir, 'dist', 'index.html');

  if (opts.build || (opts.autoBuild && isDistStale(dir, distFile))) {
    await buildGame(canonical, { gamesDir });
  }
  if (!fs.existsSync(distFile)) {
    const err = new Error(`Missing bundle games/${canonical}/dist/index.html.`);
    err.code = 'MISSING_DIST_BUNDLE';
    err.suggestedFix = `Build first via \`node tools/build.mjs ${canonical} --json\` or pass \`--build\`.`;
    throw err;
  }

  const distSha256 = sha256File(distFile);
  const ownSession = !opts.session;
  const session = opts.session ?? await launchSession({ gpu: opts.gpu, rootDir: gamesDir === GAMES_DIR ? ROOT : path.dirname(gamesDir) });
  const relDist = path.relative(gamesDir === GAMES_DIR ? ROOT : path.dirname(gamesDir), distFile).replace(/\\/g, '/');

  try {
    const driver = await openPage(session, relDist, {
      width: 1600,
      height: 900,
      query: GALLERY_QUERY,
    });
    try {
      await driver.load(GALLERY_QUERY);
      await driver.waitForReady();
      // Step 0.5s in smooth substeps so animated sprites, ribbons, and OpenVFX showcase emitters advance naturally.
      await driver.page.evaluate(() => {
        for (let i = 0; i < 15; i++) window.__GAME__?.step?.(0.5 / 15);
      });
      await sleep(35);

      if (driver.errors.length > 0) {
        const first = driver.errors[0];
        const err = new Error(`Gallery scene emitted runtime error (${first.type}): ${first.text}`);
        err.code = 'GALLERY_RUNTIME_ERROR';
        err.suggestedFix = 'Fix all console/page errors when booting with `?scene=gallery`.';
        throw err;
      }

      const shotsDir = path.join(dir, '.shots');
      fs.mkdirSync(shotsDir, { recursive: true });
      const galleryPngPath = path.join(shotsDir, 'gallery.png');
      const metaJsonPath = path.join(shotsDir, 'gallery.meta.json');

      const pngBuf = await driver.page.screenshot({ path: galleryPngPath, type: 'png' });
      const stats = await driver.frameStatsFromBuffer(pngBuf);
      if (!stats || stats.stdev < 0.8 || stats.uniqueColors < 24) {
        const err = new Error(
          `Gallery render failed richness check (uniqueColors=${stats?.uniqueColors ?? 0}, expected >= 24; stdev=${stats?.stdev ?? 0}).`,
        );
        err.code = 'GALLERY_BLANK_OR_FLAT';
        err.suggestedFix = 'Render every game actor, enemy, prop, and VFX entry cleanly on `?scene=gallery` with distinct materials and lighting.';
        throw err;
      }

      const visualMetrics = await driver.page.evaluate(() => window.__GAME__?.visualMetrics?.() ?? null);
      const capturedAt = new Date().toISOString();
      const metaPayload = {
        slug: canonical,
        distSha256,
        capturedAt,
        stats,
        visualMetrics,
      };
      fs.writeFileSync(metaJsonPath, `${JSON.stringify(metaPayload, null, 2)}\n`, 'utf8');

      const relPng = path.relative(ROOT, galleryPngPath).replace(/\\/g, '/');
      const relMeta = path.relative(ROOT, metaJsonPath).replace(/\\/g, '/');
      return {
        ok: true,
        slug: canonical,
        galleryPng: relPng.startsWith('..') ? galleryPngPath : relPng,
        metaFile: relMeta.startsWith('..') ? metaJsonPath : relMeta,
        distSha256,
        capturedAt,
        stats,
        visualMetrics,
      };
    } finally {
      await driver.close();
    }
  } finally {
    if (ownSession) await session.close();
  }
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const slug = args._[0];
  if (!slug) {
    failResult(
      'MISSING_SLUG',
      'Usage: node tools/gallery.mjs <slug> [--build] [--gpu auto|gpu|swiftshader] [--json]',
      'Pass a game <slug> under games/.',
      {},
      isJson,
    );
  }
  try {
    const res = await captureGallery(slug, {
      build: Boolean(args.build),
      autoBuild: !args['no-build'],
      gpu: typeof args.gpu === 'string' ? args.gpu : undefined,
    });
    emitResult(res, isJson, (d) =>
      `[gallery] ${d.slug} -> ${d.galleryPng} (uniqueColors=${d.stats.uniqueColors}, sha256=${d.distSha256.slice(0, 12)}...)`);
  } catch (err) {
    failResult(err?.code || 'GALLERY_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  main();
}
