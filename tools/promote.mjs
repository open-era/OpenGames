/**
 * Promote an existing OpenGames cartridge step-by-step across release milestones:
 *   demo -> alpha -> beta -> pre-release (or backwards-compatible `production` alias)
 *
 * Updates `game.json` (`target`, `stage`, `dev.tour`, `languages`), syncs `src/cartridge.ts` target
 * metadata when present, audits milestone readiness (ContentRegistry, SaveStore persistence, tour stops,
 * locales, gallery, bespoke mountHud, portal metadata), and prints an actionable gap checklist.
 *
 * Usage:
 *   node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> [--i18n en,zh] [--dry-run] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  GAMES_DIR,
  resolveGame,
  readGameJson,
  walkFiles,
  codedError,
  parseArgs,
  emitResult,
  failResult,
  isMainModule,
} from './lib/cli.mjs';
import {
  MILESTONE_SPECS,
  normalizeTargetScope,
  validateGameJson,
  validatePortalMeta,
} from './lib/game-schema.mjs';
import { defaultTourStopsForTarget } from './lib/scaffold-helpers.mjs';
import { buildCatalog } from './catalog.mjs';

export const PROMOTABLE_TARGETS = Object.freeze(['alpha', 'beta', 'pre-release', 'production']);

function parseLanguages(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(',');
  return Array.from(new Set(items.map((s) => String(s).trim()).filter(Boolean)));
}

function inspectGameSourceReadiness(gameDir) {
  const srcDir = path.join(gameDir, 'src');
  const tsFiles = walkFiles(srcDir, (_p, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));
  const contentFiles = walkFiles(path.join(srcDir, 'content'), (_p, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));

  let hasCreateRegistry = false;
  let hasSaveStore = false;
  let hasGallery = false;
  let hasMountHud = false;
  let hasLifecycle = false;

  for (const file of tsFiles) {
    const src = fs.readFileSync(file, 'utf8');
    if (/\bcreateRegistry\b/.test(src)) hasCreateRegistry = true;
    if (/\b(?:createSaveStore|createMetaSaveStore)\b/.test(src)) hasSaveStore = true;
    if (/\bgallery\s*:/.test(src) || /scene\s*===\s*['"]gallery['"]/.test(src)) hasGallery = true;
    if (/\bmountHud\b/.test(src)) hasMountHud = true;
    if (/\bonGameplayStart\b|\blifecycle\s*:/.test(src)) hasLifecycle = true;
  }

  const hasPersistenceFile = fs.existsSync(path.join(srcDir, 'persistence.ts'));
  return {
    srcFileCount: tsFiles.length,
    contentFileCount: contentFiles.length,
    hasContentRegistry: contentFiles.length > 0 || hasCreateRegistry,
    hasCreateRegistry,
    hasPersistence: hasPersistenceFile || hasSaveStore,
    hasPersistenceFile,
    hasSaveStore,
    hasGallery,
    hasMountHud,
    hasLifecycle,
  };
}

function buildNextCommands(slug, spec) {
  const cmds = [
    `node tools/audit.mjs ${slug} --json`,
    spec.sweepSeeds > 0
      ? `node tools/sim.mjs ${slug} --steps 1800 --bot --sweep ${spec.sweepSeeds} --json`
      : `node tools/sim.mjs ${slug} --steps 1800 --bot --agency --json`,
    `node tools/check.mjs ${slug} --json`,
  ];
  if (spec.minTourStops > 0) {
    cmds.push(`node tools/tour.mjs ${slug} --json`);
  }
  if (spec.requireRcReadiness) {
    cmds.push(`node tools/review.mjs ${slug} --json`);
    cmds.push(`node tools/pack.mjs ${slug} --target single --json`);
  }
  return cmds;
}

/**
 * Promote `<slug>` to `opts.to` (`alpha | beta | pre-release | production`) and report milestone readiness.
 * @param {string} slug
 * @param {{ to?: string, i18n?: string | string[], dryRun?: boolean, gamesDir?: string, writeCatalog?: boolean }} [opts]
 */
export function promoteGame(slug, opts = {}) {
  const gamesRoot = opts.gamesDir ?? GAMES_DIR;
  const target = normalizeTargetScope(opts.to);
  if (!target || !PROMOTABLE_TARGETS.includes(target)) {
    throw codedError(
      'INVALID_TARGET',
      `Invalid promotion target "${opts.to ?? ''}". Allowed: ${PROMOTABLE_TARGETS.join(', ')} (aliases: prerelease, pre_release, rc).`,
      'Pass --to alpha, --to beta, --to pre-release, or --to production.',
    );
  }

  const canonical = resolveGame(slug, gamesRoot);
  const dir = path.join(gamesRoot, canonical);
  const gameJsonPath = path.join(dir, 'game.json');
  const currentMeta = readGameJson(canonical, gamesRoot);
  if (!currentMeta) {
    throw codedError(
      'MISSING_GAME_JSON',
      `Missing games/${canonical}/game.json.`,
      `Create or restore games/${canonical}/game.json before promoting.`,
    );
  }

  const dryRun = Boolean(opts.dryRun);
  const spec = MILESTONE_SPECS[target];
  const fromTarget = normalizeTargetScope(currentMeta.target || 'demo') || 'demo';
  const fromStage = String(currentMeta.stage || 'demo');
  const nextMeta = JSON.parse(JSON.stringify(currentMeta));
  /** @type {string[]} */
  const changes = [];

  if (nextMeta.target !== target) {
    nextMeta.target = target;
    changes.push(`target: "${fromTarget}" -> "${target}"`);
  }
  if (nextMeta.stage !== spec.stage) {
    nextMeta.stage = spec.stage;
    changes.push(`stage: "${fromStage}" -> "${spec.stage}"`);
  }

  // Ensure dev.tour stops meet milestone minimum
  if (!nextMeta.dev || typeof nextMeta.dev !== 'object') {
    nextMeta.dev = { playQuery: 'dev=1&auto=1&bot=1' };
  }
  const existingTour = Array.isArray(nextMeta.dev.tour) ? [...nextMeta.dev.tour] : [];
  if (spec.minTourStops > 0 && existingTour.length < spec.minTourStops) {
    const defaults = defaultTourStopsForTarget(target);
    const seenIds = new Set(existingTour.map((s) => s?.id).filter(Boolean));
    for (const stop of defaults) {
      if (existingTour.length >= spec.minTourStops) break;
      if (!seenIds.has(stop.id)) {
        existingTour.push(stop);
        seenIds.add(stop.id);
      }
    }
    nextMeta.dev.tour = existingTour;
    changes.push(`dev.tour: seeded to ${existingTour.length} stop(s) (requires >= ${spec.minTourStops})`);
  }

  // Ensure languages meet --i18n or milestone minimum (>= 2 for beta+)
  const existingLangs = parseLanguages(nextMeta.languages);
  const requestedLangs = parseLanguages(opts.i18n);
  const nextLangs = requestedLangs.length > 0
    ? requestedLangs
    : (existingLangs.length > 0 ? [...existingLangs] : ['en']);

  if (spec.minLanguages >= 2 && nextLangs.length < spec.minLanguages) {
    for (const fallback of spec.defaultLanguages) {
      if (nextLangs.length >= spec.minLanguages) break;
      if (!nextLangs.includes(fallback)) nextLangs.push(fallback);
    }
  }
  if (JSON.stringify(existingLangs) !== JSON.stringify(nextLangs)) {
    nextMeta.languages = nextLangs;
    changes.push(`languages: [${existingLangs.join(', ')}] -> [${nextLangs.join(', ')}]`);
  }

  const schemaCheck = validateGameJson(nextMeta, canonical);
  if (!schemaCheck.valid) {
    throw codedError(
      'INVALID_GAME_JSON',
      `Promoted game.json failed schema validation: ${schemaCheck.errors.join('; ')}`,
      'Fix the invalid fields in game.json and re-run tools/promote.mjs.',
    );
  }

  // Optionally sync target & languages in src/cartridge.ts when present
  const cartridgePath = path.join(dir, 'src', 'cartridge.ts');
  let patchedCartridge = null;
  if (fs.existsSync(cartridgePath)) {
    const orig = fs.readFileSync(cartridgePath, 'utf8');
    let updated = orig;
    if (/(target:\s*')[^']*(')/.test(updated)) {
      updated = updated.replace(/(target:\s*')[^']*(')/, `$1${target}$2`);
    }
    if (/languages:\s*\[[^\]]*\]/.test(updated) && JSON.stringify(existingLangs) !== JSON.stringify(nextLangs)) {
      const literal = nextLangs.map((l) => `'${l}'`).join(', ');
      updated = updated.replace(/languages:\s*\[[^\]]*\]/, `languages: [${literal}]`);
    }
    if (updated !== orig) {
      patchedCartridge = updated;
      changes.push('src/cartridge.ts: synced meta.target / meta.languages');
    }
  }

  if (!dryRun) {
    fs.writeFileSync(gameJsonPath, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8');
    if (patchedCartridge !== null) {
      fs.writeFileSync(cartridgePath, patchedCartridge, 'utf8');
    }
    if (opts.writeCatalog !== false) {
      buildCatalog({ gamesDir: gamesRoot, write: true });
    }
  }

  // Evaluate milestone readiness & exact remaining gaps
  const srcCheck = inspectGameSourceReadiness(dir);
  const tourCount = Array.isArray(nextMeta.dev?.tour) ? nextMeta.dev.tour.length : 0;
  const langCount = Array.isArray(nextMeta.languages) ? nextMeta.languages.length : 0;
  const portalCheck = validatePortalMeta(nextMeta);

  const checklist = [
    {
      id: 'gallery',
      label: 'Asset gallery scene (?scene=gallery & cartridge.gallery)',
      required: true,
      ok: srcCheck.hasGallery,
      detail: srcCheck.hasGallery ? 'Detected gallery configuration in src/' : 'No cartridge.gallery or gallery scene handler found in src/',
      action: 'Declare cartridge.gallery entries and handle ctx.scene === "gallery" in src/cartridge.ts.',
    },
    {
      id: 'mount-hud',
      label: 'Bespoke world-themed HUD (cartridge.mountHud)',
      required: true,
      ok: srcCheck.hasMountHud,
      detail: srcCheck.hasMountHud ? 'Detected mountHud in src/' : 'Missing bespoke mountHud implementation in src/',
      action: 'Implement src/ui/hud.ts and wire cartridge.mountHud(ctx) with 100% ctx.t localization.',
    },
    {
      id: 'tour-stops',
      label: `Automated tour stops (dev.tour >= ${spec.minTourStops})`,
      required: spec.minTourStops > 0,
      ok: tourCount >= spec.minTourStops,
      detail: `${tourCount}/${spec.minTourStops} dev.tour stop(s) configured`,
      action: `Add >= ${spec.minTourStops} scene stops under dev.tour in game.json and run node tools/tour.mjs ${canonical} --json.`,
    },
    {
      id: 'content-registry',
      label: 'Multi-world content registry (src/content/ or createRegistry)',
      required: spec.requireContentRegistry,
      ok: srcCheck.hasContentRegistry,
      detail: srcCheck.hasContentRegistry
        ? `${srcCheck.contentFileCount} file(s) in src/content/${srcCheck.hasCreateRegistry ? ' + createRegistry detected' : ''}`
        : 'No src/content/ modules or createRegistry() usage found',
      action: 'Extract worlds, waves, enemies, or bosses into pure deterministic src/content/ modules using createRegistry(@engine).',
    },
    {
      id: 'languages',
      label: `Multi-language i18n (>= ${spec.minLanguages} locale(s))`,
      required: spec.minLanguages > 1,
      ok: langCount >= spec.minLanguages,
      detail: `${langCount} locale(s): [${nextMeta.languages.join(', ')}]`,
      action: 'Register translations for every language in game.json and cartridge.meta.strings so ctx.t covers 100% of HUD/UI strings.',
    },
    {
      id: 'persistence',
      label: 'Versioned save persistence (src/persistence.ts or createSaveStore)',
      required: spec.requirePersistence,
      ok: srcCheck.hasPersistence,
      detail: srcCheck.hasPersistence
        ? `${srcCheck.hasPersistenceFile ? 'src/persistence.ts present' : 'createSaveStore/createMetaSaveStore detected'}`
        : 'No src/persistence.ts or createSaveStore/createMetaSaveStore found',
      action: 'Create src/persistence.ts using createSaveStore or createMetaSaveStore from @engine for progress/unlocks.',
    },
    {
      id: 'portal-meta',
      label: 'Release-candidate portal listing metadata (80-500 chars, <= 60 words, zero links)',
      required: spec.requirePortalMeta,
      ok: portalCheck.valid,
      detail: portalCheck.valid ? 'Listing copy passes strict portal rules' : portalCheck.errors.join('; '),
      action: 'Tighten game.json description (80-500 chars, <= 60 words) and howToPlay steps (20-200 chars each, zero URLs/emails).',
    },
    {
      id: 'lifecycle',
      label: 'Portal lifecycle hooks (cartridge.lifecycle)',
      required: false,
      ok: srcCheck.hasLifecycle,
      detail: srcCheck.hasLifecycle ? 'Detected lifecycle hooks in src/' : 'Optional lifecycle hooks not wired yet',
      action: 'Wire cartridge.lifecycle (onGameplayStart/onGameplayStop) before portal submission.',
    },
  ];

  const gaps = checklist.filter((item) => item.required && !item.ok);
  const nextCommands = buildNextCommands(canonical, spec);

  return {
    slug: canonical,
    fromTarget,
    toTarget: target,
    fromStage,
    toStage: nextMeta.stage,
    dryRun,
    updated: !dryRun,
    changes,
    milestone: {
      id: spec.id,
      label: spec.label,
      summary: spec.summary,
      stage: spec.stage,
      minTourStops: spec.minTourStops,
      minLanguages: spec.minLanguages,
      sweepSeeds: spec.sweepSeeds,
      maxBundleMb: spec.maxBundleMb,
    },
    meta: {
      stage: nextMeta.stage,
      target: nextMeta.target,
      languages: nextMeta.languages,
      tourStops: tourCount,
    },
    ready: gaps.length === 0,
    checklist,
    gaps,
    nextCommands,
  };
}

function formatPromoteText(d) {
  const modeTag = d.dryRun ? ' [DRY-RUN]' : '';
  const lines = [
    `[promote]${modeTag} ${d.slug}: ${d.fromTarget} (${d.fromStage}) -> ${d.toTarget} (${d.toStage}) — ${d.milestone.summary}`,
  ];
  if (d.changes.length > 0) {
    lines.push('  Changes:');
    for (const c of d.changes) lines.push(`    - ${c}`);
  } else {
    lines.push('  Changes: none (already aligned with milestone metadata)');
  }
  lines.push(`  Readiness (${d.ready ? 'READY FOR GATE' : `${d.gaps.length} gap(s) remaining`}):`);
  for (const item of d.checklist) {
    if (!item.required && !item.ok) continue;
    const mark = item.ok ? '[PASS]' : '[GAP ]';
    lines.push(`    ${mark} ${item.label} — ${item.detail}`);
    if (!item.ok) lines.push(`           Fix: ${item.action}`);
  }
  lines.push('  Next verification commands:');
  for (const cmd of d.nextCommands) lines.push(`    $ ${cmd}`);
  return lines.join('\n');
}

function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const slug = args._[0];
  if (!slug || !args.to) {
    failResult(
      'MISSING_ARGS',
      'Usage: node tools/promote.mjs <slug> --to <alpha|beta|pre-release|production> [--i18n en,zh] [--dry-run] [--json]',
      'Provide a game <slug> and target milestone via --to alpha|beta|pre-release|production.',
      {},
      isJson,
    );
  }
  try {
    const res = promoteGame(slug, {
      to: String(args.to),
      i18n: typeof args.i18n === 'string' ? args.i18n : undefined,
      dryRun: Boolean(args['dry-run'] || args.dryRun),
    });
    emitResult(res, isJson, formatPromoteText);
  } catch (err) {
    failResult(err?.code || 'PROMOTE_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
