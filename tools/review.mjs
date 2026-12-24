/**
 * One-Command Adversarial Review Packet Builder for Blind Critic Subagents.
 * Runs `gallery.mjs` + `check.mjs` (unless `--no-gate`), captures `title-1280x720.png`,
 * `busy-play-1280x720.png`, and `lang-xx.png` into `.shots/review/`, copies `gallery.png`
 * and `contact-sheet.png`, computes LOC per `src/` folder, executes a 15-seed headless
 * bot sweep, scans for forbidden monetization/placeholder words, and emits JSON evidence.
 *
 * Usage:
 *   node tools/review.mjs <slug> [--no-gate] [--gpu auto|gpu|swiftshader] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  GAMES_DIR, resolveGame, readGameJson, logProgress, walkFiles, toRelPath, countLines,
  parseArgs, emitResult, failResult, isMainModule,
} from './lib/cli.mjs';
import { MILESTONE_SPECS, normalizeTargetScope } from './lib/game-schema.mjs';
import { pickMatrixMeta } from './lib/matrix.mjs';
import { launchSession, openPage, sleep } from './lib/browser-harness.mjs';
import { checkProgressionArc, checkSteppedPlay, primaryViewportForMeta } from './lib/check-stages.mjs';
import { buildGame } from './build.mjs';
import { captureGallery } from './gallery.mjs';
import { checkGame } from './check.mjs';
import { runGameSim } from './sim.mjs';

const FORBIDDEN_PATTERNS = [
  /\b(TODO|placeholder|gacha|lootbox|vip)\b/gi,
  /\b(?:buy|purchase|shop|pack|bundle|vip|free)\s+(?:\w+\s+){0,2}(gems)\b|\b(gem\s+shop)\b/gi,
];

const SRC_LOC_EXT = /\.(?:ts|tsx|mts|js|mjs|css|glsl|wgsl)$/i;
const SCAN_EXT = /\.(?:ts|tsx|mts|js|mjs|css|html|json)$/i;

/** Compute total & non-blank LOC grouped by top-level folder under `games/<slug>/src/`. */
export function computeSrcLocByFolder(srcDir) {
  /** @type {Record<string, { files: number, loc: number, nonEmptyLoc: number }>} */
  const byFolder = {};
  let totalFiles = 0;
  let totalLoc = 0;
  let totalNonEmptyLoc = 0;

  for (const full of walkFiles(srcDir, (_p, name) => SRC_LOC_EXT.test(name))) {
    const rel = path.relative(srcDir, full).replace(/\\/g, '/');
    const parts = rel.split('/');
    const bucket = parts.length > 1 ? parts[0] : 'root';
    const raw = fs.readFileSync(full, 'utf8');
    const loc = countLines(raw);
    const nonEmpty = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).length;

    byFolder[bucket] ??= { files: 0, loc: 0, nonEmptyLoc: 0 };
    byFolder[bucket].files += 1;
    byFolder[bucket].loc += loc;
    byFolder[bucket].nonEmptyLoc += nonEmpty;
    totalFiles += 1;
    totalLoc += loc;
    totalNonEmptyLoc += nonEmpty;
  }

  return { totalFiles, totalLoc, totalNonEmptyLoc, byFolder };
}

/** Scan `game.json` and `src/` for forbidden monetization or unfinished placeholder terms. */
export function scanForbiddenWords(gameDir) {
  /** @type {{ word: string, file: string, line: number, snippet: string }[]} */
  const hits = [];
  const files = [
    path.join(gameDir, 'game.json'),
    ...walkFiles(path.join(gameDir, 'src'), (_p, name) => SCAN_EXT.test(name)),
  ];

  for (const absFile of files) {
    if (!fs.existsSync(absFile)) continue;
    const rel = path.relative(gameDir, absFile).replace(/\\/g, '/');
    const lines = fs.readFileSync(absFile, 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      for (const re of FORBIDDEN_PATTERNS) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(ln)) !== null) {
          hits.push({
            word: m[1] || m[2] || m[0],
            file: rel,
            line: i + 1,
            snippet: ln.trim().slice(0, 140),
          });
        }
      }
    }
  }
  return hits;
}

async function captureReviewStop(session, relDist, outPngPath, query, stepSec, stepChunks = 1, vp = { width: 1280, height: 720 }) {
  const d = await openPage(session, relDist, { width: vp.width, height: vp.height, query });
  try {
    await d.load(query);
    await d.waitForReady();
    const smoothTail = stepSec >= 1.0 ? 0.45 : 0;
    const bulkSec = Math.max(0, stepSec - smoothTail);
    if (bulkSec > 0) {
      const perChunk = bulkSec / Math.max(1, stepChunks);
      for (let i = 0; i < stepChunks; i++) {
        await d.page.evaluate((dt) => window.__GAME__?.step?.(dt), perChunk);
      }
    }
    if (smoothTail > 0) {
      await d.page.evaluate((tail) => {
        const sub = tail / 15;
        for (let k = 0; k < 15; k++) window.__GAME__?.step?.(sub);
      }, smoothTail);
    }
    await sleep(35);
    fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
    const pngBuf = await d.page.screenshot({ path: outPngPath, type: 'png' });
    const stats = await d.frameStatsFromBuffer(pngBuf);
    const visualMetrics = await d.page.evaluate(() => window.__GAME__?.visualMetrics?.() ?? null);
    const snapshot = await d.page.evaluate(() => window.__GAME__?.renderToText?.() ?? null);
    return {
      file: toRelPath(outPngPath), stats, visualMetrics,
      mode: snapshot?.mode ?? null, score: snapshot?.score ?? null,
      wave: snapshot?.wave ?? null, level: snapshot?.level ?? null,
      errors: [...d.errors],
    };
  } finally {
    await d.close();
  }
}

/** Build the complete Adversarial Critic Review Packet for `<slug>`. */
export async function buildReviewPacket(slug, opts = {}) {
  const canonical = resolveGame(slug);
  const dir = path.join(GAMES_DIR, canonical);
  const distFile = path.join(dir, 'dist', 'index.html');
  const relDist = `games/${canonical}/dist/index.html`;
  const noGate = Boolean(opts.noGate || opts['no-gate']);
  const meta = readGameJson(canonical) ?? { id: canonical, title: canonical };
  const playQuery = String(meta?.dev?.playQuery || 'dev=1&auto=1&bot=1').replace(/^\?/, '');

  let gateReport = null;
  let galleryReport = null;
  const reviewDir = path.join(dir, '.shots', 'review');
  fs.mkdirSync(reviewDir, { recursive: true });

  const titlePng = path.join(reviewDir, 'title-1280x720.png');
  const busyPng = path.join(reviewDir, 'busy-play-1280x720.png');
  const langCodes = Array.from(new Set([...(Array.isArray(meta?.languages) ? meta.languages : ['en']), 'xx']));

  let titleCap, busyCap;
  /** @type {Record<string, any>} */
  const langCaps = {};
  /** @type {Record<string, string>} */
  const langFiles = {};

  const session = await launchSession({ gpu: opts.gpu });
  try {
    if (!noGate) {
      if (!opts.quiet) logProgress(`[review] Running acceptance gate + gallery capture for "${canonical}"...`);
      gateReport = await checkGame(canonical, { gpu: opts.gpu, quiet: Boolean(opts.quiet), session });
      galleryReport = await captureGallery(canonical, { session });
    } else if (!fs.existsSync(distFile)) {
      await buildGame(canonical, { dev: false, split: false });
    }

    const vp = primaryViewportForMeta(meta);
    titleCap = await captureReviewStop(session, relDist, titlePng, 'dev=1&manual=1', 0.3, 1, vp);
    busyCap = await captureReviewStop(session, relDist, busyPng, `${playQuery}&manual=1`, 25, 5, vp);
    for (const code of langCodes) {
      const safeCode = String(code).replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'en';
      const outPng = path.join(reviewDir, `lang-${safeCode}.png`);
      langCaps[safeCode] = await captureReviewStop(
        session, relDist, outPng,
        `dev=1&auto=1&bot=1&manual=1&lang=${encodeURIComponent(safeCode)}`,
        2.0, 1, vp,
      );
      langFiles[safeCode] = toRelPath(outPng);
    }
    if (!fs.existsSync(path.join(dir, '.shots', 'contact-sheet.png'))) {
      await checkSteppedPlay(session, relDist, dir);
    }
    if (!fs.existsSync(path.join(dir, '.shots', 'film-3min.png'))) {
      try { await checkProgressionArc(session, relDist, { gameDir: dir, genreProfile: meta?.genreProfile || '', viewport: vp }); } catch { /* optional */ }
    }
    if (!fs.existsSync(path.join(dir, '.shots', 'gallery.png'))) {
      galleryReport = await captureGallery(canonical, { session });
    }
  } finally {
    await session.close();
  }

  const copyShot = (name) => {
    const src = path.join(dir, '.shots', name);
    const dst = path.join(reviewDir, name);
    if (!fs.existsSync(src)) return null;
    fs.copyFileSync(src, dst);
    return toRelPath(dst);
  };

  const galleryShot = copyShot('gallery.png');
  const contactShot = copyShot('contact-sheet.png');
  const film3MinShot = copyShot('film-3min.png');

  const loc = computeSrcLocByFolder(path.join(dir, 'src'));
  const normTarget = normalizeTargetScope(meta?.target || 'demo') || 'demo';
  const milestone = MILESTONE_SPECS[normTarget] ?? MILESTONE_SPECS.demo;
  const sweepSeeds = Math.max(15, milestone.sweepSeeds);
  const simSweep = await runGameSim(canonical, {
    steps: Number(opts.steps || 1800), seed: 100, bot: true, sweep: sweepSeeds,
  });
  const forbiddenWords = scanForbiddenWords(dir);
  const langErrors = Object.values(langCaps).flatMap((c) => c.errors ?? []);
  const runtimeErrors = [...titleCap.errors, ...busyCap.errors, ...langErrors];
  const gateOk = noGate ? true : Boolean(gateReport?.ok);
  const rcReadiness = milestone.requireRcReadiness
    ? (gateReport?.rcReadiness ?? {
        required: true,
        target: normTarget,
        stage: meta?.stage ?? null,
        tourStops: Array.isArray(meta?.dev?.tour) ? meta.dev.tour.length : 0,
        languages: Array.isArray(meta?.languages) ? meta.languages : ['en'],
        nextSteps: [
          `node tools/tour.mjs ${canonical} --json`,
          'Obtain fresh blind opengames-critic APPROVE verdict on .shots/review/*.png',
          `node tools/pack.mjs ${canonical} --target single --json`,
        ],
      })
    : null;

  const packetFile = path.join(reviewDir, 'review-packet.json');
  const packet = {
    ok: gateOk && forbiddenWords.length === 0 && runtimeErrors.length === 0 && Boolean(simSweep.ok),
    slug: canonical,
    generatedAt: new Date().toISOString(),
    noGate,
    meta: {
      id: meta.id,
      title: meta.title,
      genre: meta.genre ?? null,
      ...pickMatrixMeta(meta, { includeNull: true }),
      mode: meta.mode ?? null,
      stage: meta.stage ?? 'demo',
      quality: meta.quality ?? 'polished',
      target: normTarget,
      languages: meta.languages ?? ['en'],
    },
    ...(rcReadiness ? { rcReadiness } : {}),
    gate: gateReport
      ? {
          ok: gateReport.ok,
          passedCount: gateReport.passedCount,
          totalStages: gateReport.totalStages,
          stages: gateReport.stages,
          failedStages: gateReport.stages.filter((s) => !s.ok),
        }
      : null,
    gallery: galleryReport
      ? { distSha256: galleryReport.distSha256, uniqueColors: galleryReport.stats?.uniqueColors ?? null }
      : null,
    screenshots: {
      title: toRelPath(titlePng), busyPlay: toRelPath(busyPng),
      langXx: langFiles.xx ?? null, languages: langFiles,
      gallery: galleryShot, contactSheet: contactShot, film3Min: film3MinShot,
    },
    captures: {
      title: titleCap, busyPlay: busyCap, langXx: langCaps.xx ?? null, languages: langCaps,
    },
    loc,
    botSweep15: simSweep.sweep,
    sweepSeedsRun: simSweep.sweep?.seedsRun ?? sweepSeeds,
    determinism: simSweep.determinism,
    forbiddenWords,
    runtimeErrors,
    packetFile: toRelPath(packetFile),
  };

  fs.writeFileSync(packetFile, `${JSON.stringify(packet, null, 2)}\n`, 'utf8');
  return packet;
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const slug = args._[0];
  if (!slug) {
    failResult(
      'MISSING_SLUG',
      'Usage: node tools/review.mjs <slug> [--no-gate] [--gpu auto|gpu|swiftshader] [--json]',
      'Pass a game <slug> under games/.',
      {},
      isJson,
    );
  }
  try {
    const packet = await buildReviewPacket(slug, {
      noGate: Boolean(args['no-gate'] || args.noGate),
      gpu: typeof args.gpu === 'string' ? args.gpu : undefined,
      quiet: Boolean(args.quiet),
    });
    if (!packet.ok) {
      failResult(
        'REVIEW_PACKET_FLAGGED',
        `Review packet for "${packet.slug}" flagged issues (gateOk=${packet.gate?.ok ?? 'skipped'}, forbiddenWords=${packet.forbiddenWords.length}, runtimeErrors=${packet.runtimeErrors.length}).`,
        'Inspect packetFile and resolve failing gate stages or forbidden placeholder/monetization words.',
        packet,
        isJson,
      );
    }
    emitResult(packet, isJson, (d) =>
      `[review] ${d.slug}: packet ready -> ${d.packetFile} (LOC=${d.loc.totalLoc}, 15-seed avgScore=${d.botSweep15?.avgScore ?? 0}, forbidden=${d.forbiddenWords.length})`);
  } catch (err) {
    failResult(err?.code || 'REVIEW_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
