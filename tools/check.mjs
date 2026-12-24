/**
 * The 20-Stage Anti-Rubbish Acceptance Gate for OpenGames cartridges.
 * Stages 1-16 verify metadata, code purity/TypeScript, unit tests, deterministic headless simulation,
 * reproducible single-file bundle, bundle size, HTTP/file:// boot, blind start, 45s stepped bot play + 3x3 sheet,
 * real-time rAF FPS, WebAudio output, Gamepad start, 4 responsive viewports, input fuzzing + storage namespace, and i18n.
 * Stages 17-20 (run when quality !== 'prototype' && !quick) enforce gallery-proof, hero-scale,
 * anti-placeholder-and-bloom, and 180s progression-arc!
 *
 * Usage:
 *   node tools/check.mjs [<slug>|--all] [--quick] [--quality prototype|polished|flagship] [--target demo|alpha|beta|pre-release|production] [--gpu auto|gpu|swiftshader] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  GAMES_DIR,
  listGames,
  resolveGame,
  readGameJson,
  walkFiles,
  logProgress,
  parseArgs,
  emitResult,
  failResult,
  isMainModule,
} from './lib/cli.mjs';
import {
  QUALITY_BARS,
  TARGET_SCOPES,
  MILESTONE_SPECS,
  normalizeTargetScope,
  validateGameJson,
  validatePortalMeta,
} from './lib/game-schema.mjs';
import { launchSession } from './lib/browser-harness.mjs';
import { auditGame } from './audit.mjs';
import { runGameSim } from './sim.mjs';
import { buildGame } from './build.mjs';
import {
  runGameUnitTests,
  checkBootStage,
  checkBlindStart,
  checkSteppedPlay,
  checkRealtime,
  checkSound,
  checkGamepad,
  checkResponsive,
  checkFuzz,
  checkI18n,
  evaluateRealtimeFeel,
  findLeakedI18nKeys,
  minHeroPxForGenre,
  evaluateHeroScale,
  evaluateAntiPlaceholderAndBloom,
  evaluateCraftMetrics,
  checkGalleryProof,
  checkHeroScale,
  checkAntiPlaceholderAndBloom,
  checkProgressionArc,
  primaryViewportForMeta,
} from './lib/check-stages.mjs';

export {
  evaluateRealtimeFeel,
  findLeakedI18nKeys,
  minHeroPxForGenre,
  evaluateHeroScale,
  evaluateAntiPlaceholderAndBloom,
  evaluateCraftMetrics,
};

export const CORE_STAGE_NAMES = Object.freeze([
  'meta',
  'audit',
  'unit',
  'sim',
  'build',
  'size',
  'http-boot',
  'file-boot',
  'blind-start',
  'stepped-play',
  'realtime',
  'sound',
  'gamepad',
  'responsive',
  'fuzz',
  'i18n',
]);

export const CRAFT_STAGE_NAMES = Object.freeze([
  'gallery-proof',
  'hero-scale',
  'anti-placeholder-and-bloom',
  'progression-arc',
]);

export const STAGE_NAMES = Object.freeze([...CORE_STAGE_NAMES, ...CRAFT_STAGE_NAMES]);

function detectGamePersistence(gameDir) {
  if (fs.existsSync(path.join(gameDir, 'src', 'persistence.ts'))) return true;
  const files = walkFiles(path.join(gameDir, 'src'), (_p, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (/\b(?:createSaveStore|createMetaSaveStore)\b/.test(src)) return true;
  }
  return false;
}

function detectContentRegistry(gameDir) {
  const contentDir = path.join(gameDir, 'src', 'content');
  if (fs.existsSync(contentDir)) {
    const contentFiles = walkFiles(contentDir, (_p, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));
    if (contentFiles.length > 0) return true;
  }
  const files = walkFiles(path.join(gameDir, 'src'), (_p, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (/\bcreateRegistry\b/.test(src)) return true;
  }
  return false;
}

/**
 * Execute all 20 acceptance stages (or 16 core stages for `--quick` / `prototype`) for `<slug>`.
 * @param {string} slug
 * @param {{ quick?: boolean, quality?: string, target?: string, gpu?: string, quiet?: boolean, session?: any }} [opts]
 */
export async function checkGame(slug, opts = {}) {
  const canonical = resolveGame(slug);
  const dir = path.join(GAMES_DIR, canonical);
  const relDist = `games/${canonical}/dist/index.html`;
  const distFile = path.join(dir, 'dist', 'index.html');
  const quick = Boolean(opts.quick);
  const tStart = Date.now();

  /** @type {{ stage: string, ok: boolean, ms: number, detail?: any, error?: string }[]} */
  const stages = [];
  let meta = readGameJson(canonical);
  let quality = String(opts.quality || meta?.quality || 'polished').toLowerCase();
  let target = normalizeTargetScope(opts.target || meta?.target || 'demo') || 'demo';
  const milestone = MILESTONE_SPECS[target] ?? MILESTONE_SPECS.demo;
  const runCraftGate = !quick && quality !== 'prototype';
  const activeStageNames = runCraftGate ? STAGE_NAMES : CORE_STAGE_NAMES;
  let buildInfo = null;
  let persistenceDetected = false;

  const runStage = async (name, fn) => {
    const s0 = Date.now();
    try {
      const detail = await fn();
      const ms = Date.now() - s0;
      stages.push({ stage: name, ok: true, ms, ...(detail ? { detail } : {}) });
      if (!opts.quiet) logProgress(`  [PASS] ${name.padEnd(26)} (${ms}ms)`);
      return true;
    } catch (err) {
      const ms = Date.now() - s0;
      const msg = err?.message || String(err);
      stages.push({ stage: name, ok: false, ms, error: msg });
      if (!opts.quiet) logProgress(`  [FAIL] ${name.padEnd(26)} (${ms}ms) -> ${msg}`);
      return false;
    }
  };

  if (!opts.quiet) {
    logProgress(`[check] Running ${activeStageNames.length}-stage gate for "${canonical}" (quality=${quality}, target=${target}${quick ? ', --quick' : ''})...`);
  }

  // 1. meta
  await runStage('meta', () => {
    meta = readGameJson(canonical);
    if (!meta) throw new Error(`Missing games/${canonical}/game.json`);
    if (!QUALITY_BARS.includes(quality)) throw new Error(`Invalid quality "${quality}". Allowed: ${QUALITY_BARS.join(', ')}`);
    if (!TARGET_SCOPES.includes(target)) throw new Error(`Invalid target "${target}". Allowed: ${TARGET_SCOPES.join(', ')}`);
    const v = validateGameJson(meta, canonical);
    if (!v.valid) throw new Error(v.errors.join('; '));
    const spec = MILESTONE_SPECS[target];
    const tourStops = Array.isArray(meta.dev?.tour) ? meta.dev.tour.length : 0;
    const langCount = Array.isArray(meta.languages) ? meta.languages.length : 0;
    persistenceDetected = detectGamePersistence(dir);
    const contentRegistryDetected = detectContentRegistry(dir);
    if (!quick) {
      if (!spec.allowedStages.includes(meta.stage)) {
        throw new Error(`${spec.label} target ("${target}") requires game.json stage in [${spec.allowedStages.join(', ')}] (found "${meta.stage}").`);
      }
      if (spec.minTourStops > 0 && tourStops < spec.minTourStops) {
        throw new Error(`${spec.label} target ("${target}") requires dev.tour with >= ${spec.minTourStops} stops in game.json (found ${tourStops}).`);
      }
      if (spec.minLanguages > 1 && langCount < spec.minLanguages) {
        throw new Error(`${spec.label} target ("${target}") requires >= ${spec.minLanguages} locales in game.json languages (found ${langCount}).`);
      }
      if (spec.requireContentRegistry && !contentRegistryDetected) {
        throw new Error(`${spec.label} target ("${target}") requires multi-world content modules under src/content/ or createRegistry().`);
      }
      if (spec.requirePersistence && !persistenceDetected) {
        throw new Error(`${spec.label} target ("${target}") requires save persistence via src/persistence.ts or createSaveStore/createMetaSaveStore.`);
      }
      if (spec.requirePortalMeta) {
        const portalCheck = validatePortalMeta(meta);
        if (!portalCheck.valid) {
          throw new Error(`${spec.label} target listing metadata check failed: ${portalCheck.errors.join('; ')}`);
        }
      }
    }
    return {
      id: meta.id,
      mode: meta.mode,
      stage: meta.stage,
      quality,
      target,
      ...(spec.minTourStops > 0 ? { tourStops } : {}),
      ...(spec.requireContentRegistry ? { contentRegistryDetected } : {}),
      ...(spec.requirePersistence ? { persistenceDetected } : {}),
    };
  });

  // 2. audit
  await runStage('audit', () => {
    const res = auditGame(canonical, GAMES_DIR, { quality });
    if (!res.ok) throw new Error(`${res.violations[0].file}:${res.violations[0].line} [${res.violations[0].code}] ${res.violations[0].message}`);
    if (milestone.requireZeroAuditWarnings && !quick && res.warnings.length > 0) {
      const w = res.warnings[0];
      throw new Error(`${milestone.label} target ("${target}") requires 0 audit warnings (found ${res.warnings.length}: ${w.file}:${w.line} [${w.code}] ${w.message}).`);
    }
    return { filesScanned: res.filesScanned, warnings: res.warnings.length };
  });

  // 3. unit
  await runStage('unit', () => runGameUnitTests(dir, canonical));

  // 4. sim
  await runStage('sim', async () => {
    const sweepN = !quick ? milestone.sweepSeeds : 0;
    const simRes = await runGameSim(canonical, { steps: quick ? 600 : 1800, seed: 42, bot: true, sweep: sweepN });
    if (!simRes.determinism.deterministic) throw new Error(simRes.determinism.reason || 'Non-deterministic simulation');
    if ((simRes.warnings?.length ?? 0) > 0) throw new Error(`Simulation emitted warnings: ${simRes.warnings.join(', ')}`);
    if (simRes.sweep) {
      const sweepWarnKeys = Object.keys(simRes.sweep.warnings ?? {});
      if (sweepWarnKeys.length > 0) {
        throw new Error(`${milestone.label} ${sweepN}-seed simulation sweep emitted warnings: ${sweepWarnKeys.join(', ')}`);
      }
    }
    return {
      steps: simRes.steps,
      score: simRes.finalSnapshot.score,
      mode: simRes.finalSnapshot.mode,
      ...(simRes.sweep ? { sweepSeeds: simRes.sweep.seedsRun, avgScore: simRes.sweep.avgScore } : {}),
    };
  });

  // 5. build (reproducible single-file dist/index.html)
  const builtOk = await runStage('build', async () => {
    const first = await buildGame(canonical, { dev: false, split: false, updateCatalog: false });
    const bufA = fs.readFileSync(distFile);
    buildInfo = await buildGame(canonical, { dev: false, split: false, updateCatalog: true });
    const bufB = fs.readFileSync(distFile);
    if (!bufA.equals(bufB)) throw new Error('Single-file build output is not byte-for-byte reproducible across consecutive runs.');
    return { outFile: first.outFile, reproducible: true };
  });

  // 6. size
  await runStage('size', () => {
    if (!fs.existsSync(distFile)) throw new Error('Missing dist/index.html');
    const bytes = fs.statSync(distFile).size;
    if (bytes < 512) throw new Error(`dist/index.html is unexpectedly tiny (${bytes} bytes)`);
    const maxMb = quality === 'flagship' ? milestone.maxBundleMb.flagship : milestone.maxBundleMb.standard;
    const maxBytes = maxMb * 1024 * 1024;
    if (bytes > maxBytes) {
      throw new Error(`dist/index.html exceeds ${maxMb} MB single-file budget for ${target}/${quality} (${(bytes / (1024 * 1024)).toFixed(2)} MB).`);
    }
    return { bytes, kb: buildInfo?.kb ?? +(bytes / 1024).toFixed(2), gzipKb: buildInfo?.gzipKb ?? null, maxMb };
  });

  if (builtOk && fs.existsSync(distFile)) {
    const playQuery = meta?.dev?.playQuery || 'dev=1&auto=1&bot=1';
    const ownSession = !opts.session;
    const session = opts.session ?? await launchSession({ gpu: opts.gpu });
    try {
      await runStage('http-boot', () => checkBootStage(session, relDist, playQuery, false));
      await runStage('file-boot', () => checkBootStage(session, relDist, playQuery, true));
      await runStage('blind-start', () => checkBlindStart(session, relDist));
      await runStage('stepped-play', () => checkSteppedPlay(session, relDist, dir));
      await runStage('realtime', () => checkRealtime(session, relDist, quick));
      await runStage('sound', () => checkSound(session.server, relDist, opts.gpu));
      await runStage('gamepad', () => {
        if (Array.isArray(meta?.inputs) && !meta.inputs.includes('gamepad')) {
          return { skipped: true, reason: 'gamepad not declared in game.json inputs' };
        }
        return checkGamepad(session, relDist);
      });
      await runStage('responsive', () => checkResponsive(session, relDist, playQuery));
      await runStage('fuzz', () => checkFuzz(session, relDist, canonical, meta?.id || canonical, quick));
      await runStage('i18n', () => checkI18n(session, relDist, meta?.languages || ['en'], { quality }));
      if (runCraftGate) {
        const gp = meta?.genreProfile || '';
        const vp = primaryViewportForMeta(meta);
        await runStage('gallery-proof', () => checkGalleryProof(session, canonical, relDist, dir));
        await runStage('hero-scale', () => checkHeroScale(session, relDist, playQuery, meta?.genre, gp, vp));
        await runStage('anti-placeholder-and-bloom', () => checkAntiPlaceholderAndBloom(session, relDist, playQuery, gp, vp, meta?.artStyle || ''));
        await runStage('progression-arc', () => checkProgressionArc(session, relDist, { gameDir: dir, genreProfile: gp, viewport: vp }));
      }
    } finally {
      if (ownSession) await session.close();
    }
  } else {
    for (const skipped of activeStageNames.slice(6)) {
      stages.push({ stage: skipped, ok: false, ms: 0, error: 'Skipped because build stage failed.' });
    }
  }

  const failedStages = stages.filter((s) => !s.ok);
  const rcReadiness = milestone.requireRcReadiness
    ? {
        required: true,
        target,
        stage: meta?.stage ?? null,
        tourStops: Array.isArray(meta?.dev?.tour) ? meta.dev.tour.length : 0,
        languages: Array.isArray(meta?.languages) ? meta.languages : ['en'],
        persistenceDetected,
        nextSteps: [
          `node tools/tour.mjs ${canonical} --json`,
          `node tools/review.mjs ${canonical} --json`,
          'Obtain fresh blind opengames-critic APPROVE verdict on .shots/review/*.png',
          `node tools/pack.mjs ${canonical} --target single --json`,
        ],
      }
    : null;
  return {
    ok: failedStages.length === 0,
    slug: canonical,
    quality,
    target,
    quick,
    totalMs: Date.now() - tStart,
    passedCount: stages.length - failedStages.length,
    totalStages: activeStageNames.length,
    stages,
    ...(rcReadiness ? { rcReadiness } : {}),
  };
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  if (!args.all && !args._[0]) {
    failResult(
      'MISSING_TARGET',
      'Usage: node tools/check.mjs [<slug>|--all] [--quick] [--quality prototype|polished|flagship] [--target demo|alpha|beta|pre-release|production] [--json]',
      'Pass a game <slug> or --all.',
      {},
      isJson,
    );
  }
  const sharedOpts = {
    quick: Boolean(args.quick),
    quality: typeof args.quality === 'string' ? args.quality : undefined,
    target: typeof args.target === 'string' ? args.target : undefined,
    gpu: typeof args.gpu === 'string' ? args.gpu : undefined,
    quiet: Boolean(args.quiet),
  };
  try {
    if (args.all) {
      const slugs = listGames();
      const results = [];
      for (const s of slugs) results.push(await checkGame(s, sharedOpts));
      const ok = results.every((r) => r.ok);
      const payload = { ok, count: results.length, results };
      if (!ok) {
        failResult('CHECK_GATE_FAILED', 'One or more games failed the 20-stage acceptance gate.', 'Inspect failed stages in results.', payload, isJson);
      }
      emitResult(payload, isJson, (d) => `[check] Passed acceptance gate for ${d.count} game(s).`);
      return;
    }
    const res = await checkGame(args._[0], sharedOpts);
    if (!res.ok) {
      const firstFail = res.stages.find((s) => !s.ok);
      failResult(
        'CHECK_GATE_FAILED',
        `Game "${res.slug}" (${res.quality}/${res.target}) failed stage "${firstFail?.stage}": ${firstFail?.error}`,
        'Fix the failing stage and re-run `node tools/check.mjs <slug> --json`.',
        res,
        isJson,
      );
    }
    emitResult(res, isJson, (d) =>
      `[check] ${d.slug} (${d.quality}/${d.target}): PASSED all ${d.passedCount}/${d.totalStages} stages in ${(d.totalMs / 1000).toFixed(1)}s.`);
  } catch (err) {
    failResult(err?.code || 'CHECK_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  main();
}
