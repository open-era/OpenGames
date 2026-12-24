/**
 * Unit tests for multi-tier release milestones (`demo`, `alpha`, `beta`, `pre-release`, `production`),
 * `new-game.mjs` milestone defaults, and `promote.mjs` step-by-step promotion & readiness checklists.
 * Run via: `node --test tools/promote.test.mjs`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  MILESTONE_SPECS,
  normalizeTargetScope,
  validateGameJson,
} from './lib/game-schema.mjs';
import { scaffoldNewGame } from './new-game.mjs';
import { promoteGame } from './promote.mjs';
import { auditGame } from './audit.mjs';
import { ROOT } from './lib/cli.mjs';

test('new-game.mjs: scaffolds milestone-appropriate stage, dev.tour stops, languages, and DESIGN.md', () => {
  const tmpGames = fs.mkdtempSync(path.join(os.tmpdir(), 'og-milestone-scaffold-'));
  try {
    // 1. demo (default)
    const demo = scaffoldNewGame({
      slug: 'slice-one',
      mode: '2d',
      target: 'demo',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const demoMeta = JSON.parse(fs.readFileSync(path.join(tmpGames, 'slice-one', 'game.json'), 'utf8'));
    assert.equal(demo.target, 'demo');
    assert.equal(demoMeta.stage, 'demo');
    assert.equal(demoMeta.dev.tour, undefined);
    assert.deepEqual(demoMeta.languages, ['en']);

    // 2. alpha
    const alpha = scaffoldNewGame({
      slug: 'alpha-world',
      mode: '2d',
      target: 'alpha',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const alphaMeta = JSON.parse(fs.readFileSync(path.join(tmpGames, 'alpha-world', 'game.json'), 'utf8'));
    assert.equal(alpha.target, 'alpha');
    assert.equal(alphaMeta.stage, 'alpha');
    assert.equal(alphaMeta.dev.tour.length, 2);
    assert.deepEqual(alphaMeta.languages, ['en']);
    assert.equal(validateGameJson(alphaMeta, 'alpha-world').valid, true);

    // 3. beta (auto-defaults i18n to en,zh and >= 3 tour stops)
    const beta = scaffoldNewGame({
      slug: 'beta-campaign',
      mode: '2d',
      target: 'beta',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const betaMeta = JSON.parse(fs.readFileSync(path.join(tmpGames, 'beta-campaign', 'game.json'), 'utf8'));
    assert.equal(beta.target, 'beta');
    assert.equal(betaMeta.stage, 'beta');
    assert.equal(betaMeta.dev.tour.length, 3);
    assert.deepEqual(betaMeta.languages, ['en', 'zh']);

    // 4. prerelease alias -> canonical pre-release
    const rc = scaffoldNewGame({
      slug: 'rc-candidate',
      mode: '2d',
      target: 'prerelease',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const rcMeta = JSON.parse(fs.readFileSync(path.join(tmpGames, 'rc-candidate', 'game.json'), 'utf8'));
    const rcDesign = fs.readFileSync(path.join(tmpGames, 'rc-candidate', 'DESIGN.md'), 'utf8');
    assert.equal(rc.target, 'pre-release');
    assert.equal(rcMeta.target, 'pre-release');
    assert.equal(rcMeta.stage, 'pre-release');
    assert.equal(rcMeta.dev.tour.length, 3);
    assert.deepEqual(rcMeta.languages, ['en', 'zh']);
    assert.match(rcDesign, /\[x\] \*\*Pre-Release/);
    assert.match(rcDesign, /\*\*Alpha/);
    assert.match(rcDesign, /\*\*Beta/);

    // 5. production backwards-compatible alias
    const prod = scaffoldNewGame({
      slug: 'prod-full',
      mode: '2d',
      target: 'production',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const prodMeta = JSON.parse(fs.readFileSync(path.join(tmpGames, 'prod-full', 'game.json'), 'utf8'));
    assert.equal(prod.target, 'production');
    assert.equal(prodMeta.stage, 'release');
    assert.equal(prodMeta.dev.tour.length, 3);
    assert.deepEqual(prodMeta.languages, ['en', 'zh']);
  } finally {
    fs.rmSync(tmpGames, { recursive: true, force: true });
  }
});

test('promote.mjs: promotes demo -> alpha -> beta -> pre-release with dry-run, alias handling, and gap detection', () => {
  const tmpGames = fs.mkdtempSync(path.join(os.tmpdir(), 'og-promote-test-'));
  try {
    scaffoldNewGame({
      slug: 'star-quest',
      mode: '2d',
      target: 'demo',
      description: 'Star Quest is a brisk 2D orbital tactics adventure with telegraphed enemy waves, modular starships, and crisp audio.',
      gamesDir: tmpGames,
      writeCatalog: false,
    });
    const gameDir = path.join(tmpGames, 'star-quest');
    const gameJsonPath = path.join(gameDir, 'game.json');

    // Invalid target rejected cleanly
    assert.throws(
      () => promoteGame('star-quest', { to: 'gold-master', gamesDir: tmpGames, writeCatalog: false }),
      (err) => err.code === 'INVALID_TARGET',
    );

    // Dry-run alpha does not modify game.json
    const beforeRaw = fs.readFileSync(gameJsonPath, 'utf8');
    const dryAlpha = promoteGame('star-quest', { to: 'alpha', dryRun: true, gamesDir: tmpGames, writeCatalog: false });
    assert.equal(dryAlpha.dryRun, true);
    assert.equal(dryAlpha.updated, false);
    assert.equal(dryAlpha.toTarget, 'alpha');
    assert.equal(dryAlpha.toStage, 'alpha');
    assert.equal(dryAlpha.meta.tourStops, 2);
    assert.equal(fs.readFileSync(gameJsonPath, 'utf8'), beforeRaw);

    // Real promotion to alpha seeds 2 tour stops and flags missing ContentRegistry
    const toAlpha = promoteGame('star-quest', { to: 'alpha', gamesDir: tmpGames, writeCatalog: false });
    assert.equal(toAlpha.updated, true);
    assert.equal(toAlpha.meta.target, 'alpha');
    assert.equal(toAlpha.meta.stage, 'alpha');
    assert.equal(toAlpha.meta.tourStops, 2);
    assert.ok(toAlpha.gaps.some((g) => g.id === 'content-registry'), 'Alpha should report missing content-registry gap');

    // Add src/content/worlds.ts so alpha content-registry gap clears
    fs.mkdirSync(path.join(gameDir, 'src', 'content'), { recursive: true });
    fs.writeFileSync(
      path.join(gameDir, 'src', 'content', 'worlds.ts'),
      `import { createRegistry } from '@engine';\nexport const worldReg = createRegistry<{ id: string }>('world');\n`,
      'utf8',
    );

    // Promote alpha -> beta: seeds >= 3 tour stops, adds zh locale, flags missing persistence
    const toBeta = promoteGame('star-quest', { to: 'beta', gamesDir: tmpGames, writeCatalog: false });
    assert.equal(toBeta.fromTarget, 'alpha');
    assert.equal(toBeta.toTarget, 'beta');
    assert.equal(toBeta.toStage, 'beta');
    assert.equal(toBeta.meta.tourStops, 3);
    assert.deepEqual(toBeta.meta.languages, ['en', 'zh']);
    assert.equal(toBeta.gaps.some((g) => g.id === 'content-registry'), false);
    assert.ok(toBeta.gaps.some((g) => g.id === 'persistence'), 'Beta should report missing persistence gap');

    // Add src/persistence.ts and promote via 'rc' alias to 'pre-release' with custom --i18n
    fs.writeFileSync(
      path.join(gameDir, 'src', 'persistence.ts'),
      `import { createSaveStore } from '@engine';\nexport const save = createSaveStore({ gameId: 'star-quest', version: 1, defaults: { best: 0 } });\n`,
      'utf8',
    );
    const toRc = promoteGame('star-quest', { to: 'rc', i18n: 'en,zh,ja', gamesDir: tmpGames, writeCatalog: false });
    assert.equal(toRc.toTarget, 'pre-release');
    assert.equal(toRc.toStage, 'pre-release');
    assert.deepEqual(toRc.meta.languages, ['en', 'zh', 'ja']);
    assert.equal(toRc.milestone.sweepSeeds, MILESTONE_SPECS['pre-release'].sweepSeeds);
    assert.equal(toRc.gaps.some((g) => g.id === 'persistence'), false);
    assert.equal(toRc.gaps.some((g) => g.id === 'tour-stops'), false);
    assert.equal(toRc.gaps.some((g) => g.id === 'languages'), false);
    assert.equal(toRc.gaps.some((g) => g.id === 'portal-meta'), false);
    assert.equal(toRc.ready, true, `Expected ready=true, remaining gaps: ${JSON.stringify(toRc.gaps)}`);

    // Verify cartridge.ts synced target & languages
    const cartSrc = fs.readFileSync(path.join(gameDir, 'src', 'cartridge.ts'), 'utf8');
    assert.match(cartSrc, /target:\s*'pre-release'/);
    assert.match(cartSrc, /languages:\s*\['en', 'zh', 'ja'\]/);

    // Verify normalizeTargetScope alias parity
    assert.equal(normalizeTargetScope('pre_release'), 'pre-release');
    assert.equal(normalizeTargetScope('pre release'), 'pre-release');
  } finally {
    fs.rmSync(tmpGames, { recursive: true, force: true });
  }
});

test('one-shot scaffold for alpha, beta, and pre-release creates valid milestone modules that pass auditGame', () => {
  const tmpGames = fs.mkdtempSync(path.join(ROOT, 'games', '.tmp-oneshot-'));
  try {
    for (const [slug, mode, target, expectFiles] of [
      ['one-alpha', '2d', 'alpha', ['src/content/registry.ts']],
      ['one-beta', '3d', 'beta', ['src/content/registry.ts', 'src/persistence.ts']],
      ['one-rc', '2d', 'pre-release', ['src/content/registry.ts', 'src/persistence.ts']],
    ]) {
      const res = scaffoldNewGame({ slug, mode, target, gamesDir: tmpGames, writeCatalog: false });
      assert.deepEqual(res.milestoneFiles, expectFiles);
      // Point tsconfig.json cleanly at root tsconfig.base.json from nested temp dir
      fs.writeFileSync(
        path.join(tmpGames, slug, 'tsconfig.json'),
        JSON.stringify({ extends: '../../../tsconfig.base.json', include: ['src/**/*.ts', 'tests/**/*.ts'] }, null, 2),
        'utf8',
      );
      const audit = auditGame(slug, tmpGames);
      assert.equal(audit.ok, true, `${slug} audit failed: ${JSON.stringify(audit.violations)}`);
      assert.equal(audit.warnings.length, 0, `${slug} warnings: ${JSON.stringify(audit.warnings)}`);
    }
  } finally {
    fs.rmSync(tmpGames, { recursive: true, force: true });
  }
});
