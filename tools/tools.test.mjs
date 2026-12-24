/**
 * Unit tests for the OpenGames Plain-Node Toolchain (`cli.mjs`, `game-schema.mjs`, `audit.mjs`,
 * `asset-norm.mjs`, `pack.mjs`, and `sync-rules.mjs`).
 * Run via: `node --test tools/tools.test.mjs`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ROOT,
  GAMES_DIR,
  TEMPLATES_DIR,
  parseArgs,
  listGames,
  resolveGame,
  codedError,
  toRelPath,
  countLines,
  walkFiles,
  failResult,
} from './lib/cli.mjs';
import {
  validateGameJson,
  validatePortalMeta,
  hasUrlOrEmail,
  normalizeTargetScope,
  MILESTONE_SPECS,
  GAME_STAGES,
  TARGET_SCOPES,
} from './lib/game-schema.mjs';
import {
  stripCommentsAndStrings,
  scanTsSource,
} from './audit.mjs';
import { inspectGlbBuffer } from './asset-norm.mjs';
import { writeZipArchive } from './pack.mjs';
import { validateSkillFrontmatter, syncAndVerifyRules } from './sync-rules.mjs';
import { runGameSim } from './sim.mjs';
import { evaluateRealtimeFeel, findLeakedI18nKeys } from './lib/check-stages.mjs';

function makeValidGameMeta(overrides = {}) {
  return {
    id: 'neon-drift',
    title: 'Neon Drift',
    description:
      'Neon Drift is a high-speed 2D cyber arcade racer with responsive drift physics, escalating hazard waves, and reactive synth audio.',
    genre: 'Arcade',
    mode: '2d',
    preset: 'neon-cyber',
    musicMood: 'arcade-drive',
    stage: 'demo',
    quality: 'polished',
    target: 'demo',
    howToPlay: [
      'Steer through neon gates to charge your boost meter and multiply your score.',
      'Trigger precision drifts around tight corners while dodging pulse barriers.',
      'Survive escalating speed tiers to set an unbeatable arena record.',
    ],
    controls: [
      { action: 'Steer', keys: 'WASD / Arrow Keys / Left Stick' },
      { action: 'Drift Boost', keys: 'Space / Gamepad A' },
    ],
    inputs: ['keyboard', 'mouse', 'gamepad', 'touch'],
    languages: ['en', 'zh'],
    dev: {
      playQuery: 'dev=1&auto=1&bot=1',
    },
    ...overrides,
  };
}

test('cli.mjs: exports canonical workspace paths and parses CLI flags accurately', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'package.json')));
  assert.equal(GAMES_DIR, path.join(ROOT, 'games'));
  assert.equal(TEMPLATES_DIR, path.join(ROOT, 'templates'));

  const parsed = parseArgs(['neon-drift', '--steps', '1800', '--bot', '--seed=42', '--json', '-h']);
  assert.deepEqual(parsed._, ['neon-drift']);
  assert.equal(parsed.steps, '1800');
  assert.equal(parsed.bot, true);
  assert.equal(parsed.seed, '42');
  assert.equal(parsed.json, true);
  assert.equal(parsed.help, true);

  // Boolean flag before positional argument must not swallow the positional slug
  const boolFirst = parseArgs(['--json', '--bot', '--preview', '--list-matrix', '--no-build', '--skip-tsc', 'star-runner']);
  assert.deepEqual(boolFirst._, ['star-runner']);
  assert.equal(boolFirst.json, true);
  assert.equal(boolFirst.bot, true);
  assert.equal(boolFirst.preview, true);
  assert.equal(boolFirst['list-matrix'], true);
  assert.equal(boolFirst['no-build'], true);
  assert.equal(boolFirst['skip-tsc'], true);

  // Shared utilities: codedError, toRelPath, countLines, walkFiles
  const err = codedError('E_TEST', 'boom', 'fix it', { x: 1 });
  assert.equal(err.code, 'E_TEST');
  assert.equal(err.suggestedFix, 'fix it');
  assert.deepEqual(err.details, { x: 1 });
  assert.equal(toRelPath(path.join(ROOT, 'tools', 'sim.mjs')), 'tools/sim.mjs');
  assert.equal(countLines('a\nb\n'), 2);
  assert.equal(countLines('a\nb'), 2);
  assert.equal(countLines(''), 0);
  assert.ok(walkFiles(path.join(ROOT, 'tools', 'lib'), (_p, n) => n === 'cli.mjs').length === 1);
});

test('cli.mjs: listGames and case-insensitive resolveGame work on temporary directory', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-cli-test-'));
  try {
    fs.mkdirSync(path.join(tmp, 'Solar-Wing'));
    fs.mkdirSync(path.join(tmp, 'neon-drift'));
    fs.mkdirSync(path.join(tmp, '.hidden'));

    const listed = listGames(tmp);
    assert.deepEqual(listed, ['neon-drift', 'Solar-Wing']);
    assert.equal(resolveGame('NEON-DRIFT', tmp), 'neon-drift');
    assert.equal(resolveGame('games/solar-wing/', tmp), 'Solar-Wing');

    assert.throws(() => resolveGame('missing-game', tmp), (err) => err.code === 'GAME_NOT_FOUND');

    const failPayload = failResult('TEST_CODE', 'Test failure', 'Run fix', { noExit: true }, false);
    assert.equal(failPayload.ok, false);
    assert.equal(failPayload.error.code, 'TEST_CODE');
    assert.equal(failPayload.error.suggestedFix, 'Run fix');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('game-schema.mjs: validates game.json and strict portal meta.json rules', () => {
  const valid = validateGameJson(makeValidGameMeta(), 'neon-drift');
  assert.equal(valid.valid, true, valid.errors.join('; '));

  const flagshipProd = validateGameJson(
    makeValidGameMeta({ quality: 'flagship', target: 'production', stage: 'release' }),
    'neon-drift',
  );
  assert.equal(flagshipProd.valid, true);

  // All 5 TargetScope milestones and expanded stage values must validate cleanly
  for (const [target, stage] of [
    ['demo', 'demo'],
    ['demo', 'prototype'],
    ['demo', 'slice'],
    ['alpha', 'alpha'],
    ['beta', 'beta'],
    ['pre-release', 'pre-release'],
    ['production', 'release'],
  ]) {
    const res = validateGameJson(makeValidGameMeta({ target, stage }), 'neon-drift');
    assert.equal(res.valid, true, `${target}/${stage}: ${res.errors.join('; ')}`);
  }

  // TargetScope alias normalization and MILESTONE_SPECS invariants
  assert.deepEqual([...TARGET_SCOPES], ['demo', 'alpha', 'beta', 'pre-release', 'production']);
  for (const st of ['prototype', 'demo', 'slice', 'alpha', 'beta', 'pre-release', 'release']) {
    assert.ok(GAME_STAGES.includes(st), `Expected GAME_STAGES to include ${st}`);
  }
  assert.equal(normalizeTargetScope('prerelease'), 'pre-release');
  assert.equal(normalizeTargetScope('pre_release'), 'pre-release');
  assert.equal(normalizeTargetScope('pre release'), 'pre-release');
  assert.equal(normalizeTargetScope('RC'), 'pre-release');
  assert.equal(normalizeTargetScope('  Alpha '), 'alpha');
  assert.equal(MILESTONE_SPECS.demo.minTourStops, 0);
  assert.equal(MILESTONE_SPECS.alpha.minTourStops, 2);
  assert.equal(MILESTONE_SPECS.alpha.sweepSeeds, 5);
  assert.equal(MILESTONE_SPECS.beta.minTourStops, 3);
  assert.equal(MILESTONE_SPECS.beta.sweepSeeds, 10);
  assert.equal(MILESTONE_SPECS['pre-release'].sweepSeeds, 20);
  assert.equal(MILESTONE_SPECS['pre-release'].maxBundleMb.flagship, 40);
  assert.equal(MILESTONE_SPECS.production.stage, 'release');

  const badQuality = validateGameJson(makeValidGameMeta({ quality: 'ultra-hd' }), 'neon-drift');
  assert.equal(badQuality.valid, false);

  const withUrl = validateGameJson(
    makeValidGameMeta({ description: 'Play now at https://example.com for free rewards and high scores today!' }),
    'neon-drift',
  );
  assert.equal(withUrl.valid, false);
  assert.equal(hasUrlOrEmail('contact dev@studio.io'), true);

  // Portal meta.json checks: 80-500 chars, <= 60 words, 2-5 howToPlay steps of 20-200 chars, no URLs/emails
  const portalOk = validatePortalMeta(makeValidGameMeta());
  assert.equal(portalOk.valid, true, portalOk.errors.join('; '));

  const tooShortDesc = validatePortalMeta(makeValidGameMeta({ description: 'Too short for portal directory.' }));
  assert.equal(tooShortDesc.valid, false);

  const tooManyWords = validatePortalMeta(
    makeValidGameMeta({ description: Array.from({ length: 65 }, (_, i) => `word${i}`).join(' ') }),
  );
  assert.equal(tooManyWords.valid, false);

  const shortStep = validatePortalMeta(
    makeValidGameMeta({ howToPlay: ['Too short', 'Collect glowing orbs to charge your shield before waves hit.'] }),
  );
  assert.equal(shortStep.valid, false);
});

test('audit.mjs: stripCommentsAndStrings preserves exact line counts and template expressions', () => {
  const src = [
    'const label = "window.alert(1) // Math.random()";',
    '/* multi-line block comment',
    '   with : any and Date.now()',
    '   // @ts-ignore */',
    'const msg = `score: ${Math.random()} and window text`;',
    'const x = 1;',
  ].join('\n');

  const { stripped, comments } = stripCommentsAndStrings(src);
  assert.equal(stripped.split('\n').length, src.split('\n').length);
  assert.ok(!stripped.includes('alert'));
  assert.ok(!stripped.includes('Date.now'));
  assert.ok(stripped.includes('Math.random()')); // preserved inside ${...}
  assert.equal(comments.length, 1);
});

test('audit.mjs: enforces global rules, pure-sim rules, and line-length discipline', () => {
  const cleanSim = [
    "import type { RenderFrameContext } from '@engine/2d';",
    'export function step(x: number, rngNext: () => number): number {',
    '  // Math.random() mentioned safely in comment and string below',
    '  const tag = "window.localStorage : any";',
    '  return tag.length + x + rngNext();',
    '}',
  ].join('\n');
  const cleanRes = scanTsSource(cleanSim, 'src/sim/world.ts');
  assert.equal(cleanRes.violations.length, 0);

  const dirtySim = [
    "import { createStage2D } from '@engine/2d';",
    "import { playBoom } from '../audio/sfx.ts';",
    '// @ts-ignore',
    'export function bad(v: any) {',
    '  debugger;',
    '  alert("hi");',
    '  const r = Math.random() + Date.now() + window.innerWidth;',
    '  return (r as any) + Number(Boolean(createStage2D)) + Number(Boolean(playBoom));',
    '}',
  ].join('\n');
  const dirtyRes = scanTsSource(dirtySim, 'src/sim/bad.ts');
  const codes = new Set(dirtyRes.violations.map((v) => v.code));
  assert.ok(codes.has('NO_TS_SUPPRESSION'));
  assert.ok(codes.has('NO_ANY_TYPE'));
  assert.ok(codes.has('NO_DEBUGGER'));
  assert.ok(codes.has('NO_MODAL_DIALOG'));
  assert.ok(codes.has('PURE_SIM_NO_MATH_RANDOM'));
  assert.ok(codes.has('PURE_SIM_NO_WALL_CLOCK'));
  assert.ok(codes.has('PURE_SIM_NO_BROWSER_GLOBAL'));
  assert.ok(codes.has('PURE_SIM_FORBIDDEN_IMPORT'));
  for (const from of ['@engine/vfx', '@engine/vfx/core/player.ts', '../vfx/pickup.ts']) {
    const result = scanTsSource(`import { play } from '${from}';`, 'src/content/events.ts');
    assert.ok(result.violations.some(v => v.code === 'PURE_SIM_FORBIDDEN_IMPORT'), from);
  }

  // Line length warning (>750) and hard failure (>900)
  const nearLimit = Array.from({ length: 760 }, (_, i) => `export const c${i} = ${i};`).join('\n');
  const nearRes = scanTsSource(nearLimit, 'src/render/view.ts');
  assert.equal(nearRes.violations.length, 0);
  assert.equal(nearRes.warnings.length, 1);
  assert.equal(nearRes.warnings[0].code, 'FILE_NEAR_LIMIT');

  const overLimit = Array.from({ length: 905 }, (_, i) => `export const c${i} = ${i};`).join('\n');
  const overRes = scanTsSource(overLimit, 'src/sim/giant.ts');
  assert.equal(overRes.violations.length, 1);
  assert.equal(overRes.violations[0].code, 'FILE_TOO_LONG');
  assert.match(overRes.violations[0].suggestedFix, /Split this module/i);
});

test('asset-norm.mjs, pack.mjs & sync-rules.mjs: GLB parser, pure-Node ZIP, and SKILL.md validator', () => {
  // Minimal valid binary GLB v2 with 1 triangle mesh
  const gltfJson = JSON.stringify({
    asset: { version: '2.0' },
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ componentType: 5126, count: 3, type: 'VEC3', min: [-1, 0, -2], max: [1, 4, 2] }],
  });
  const paddedJson = gltfJson + ' '.repeat((4 - (gltfJson.length % 4)) % 4);
  const jsonBuf = Buffer.from(paddedJson, 'utf8');
  const glb = Buffer.alloc(12 + 8 + jsonBuf.length);
  glb.writeUInt32LE(0x46546c67, 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(jsonBuf.length, 12);
  glb.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(glb, 20);

  const info = inspectGlbBuffer(glb);
  assert.equal(info.meshes, 1);
  assert.equal(info.totalVertices, 3);
  assert.deepEqual(info.bounds.size, [2, 4, 4]);

  // Pure-Node ZIP writer
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'og-zip-test-'));
  try {
    const zipPath = path.join(tmpDir, 'bundle.zip');
    const bytes = writeZipArchive([{ name: 'index.html', data: '<!doctype html><title>ok</title>' }], zipPath);
    assert.ok(bytes > 30);
    assert.equal(fs.readFileSync(zipPath).readUInt32LE(0), 0x04034b50);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // agentskills.io frontmatter validator + single-source .agents/skills/ consolidation
  const goodSkill = '---\nname: opengames-engine\ndescription: Core 2D and 3D cartridge runtime guide.\n---\n# Body\n';
  assert.equal(validateSkillFrontmatter(goodSkill, 'opengames-engine').valid, true);
  assert.equal(validateSkillFrontmatter(goodSkill, 'wrong-folder').valid, false);
  const rulesRes = syncAndVerifyRules({ verify: true });
  assert.equal(rulesRes.ok, true, rulesRes.errors.join('; '));
  assert.ok(rulesRes.skillsCount >= 6, 'Expected consolidated skills under .agents/skills/');
  assert.equal(fs.existsSync(path.join(ROOT, '.claude', 'skills')), false, '.claude/skills/ must stay consolidated into .agents/skills/');
  for (const legacy of ['CLAUDE.md', 'GEMINI.md', '.cursor', '.windsurf', '.clinerules', '.github', '.aider.conf.yml']) {
    assert.equal(fs.existsSync(path.join(ROOT, legacy)), false, `${legacy} must stay consolidated into single-source AGENTS.md`);
  }
});

test('sim.mjs: bundles @engine path aliases via esbuild, verifies determinism, and emits 24x12 asciiMinimap', async () => {
  const tmpGames = fs.mkdtempSync(path.join(os.tmpdir(), 'og-sim-test-'));
  try {
    const srcDir = path.join(tmpGames, 'mini-orb', 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, 'cartridge.ts'),
      `import { defineGame } from '@engine';
export const cartridge = defineGame({
  meta: { id: 'mini-orb', title: 'Mini Orb', mode: '2d' },
  actions: { boost: { keys: ['Space'] } },
  createWorld: (ctx) => ({ x: ctx.rng.range(-5, 5), y: 0, score: 0 }),
  botInput: (w, out) => { out.setMove(1, 0.5); if (w.x > 2) out.tap('boost'); },
  stepWorld: (w, inp, ctx) => {
    w.x += inp.moveX * ctx.dt * 4;
    w.y += inp.moveY * ctx.dt * 2;
    if (inp.pressed('boost')) w.score += 10;
  },
  inspect: (w) => ({
    score: w.score,
    outcome: 'playing',
    bounds: { minX: -20, maxX: 20, minY: -10, maxY: 10 },
    entities: [{ id: 'p1', tag: 'player', x: w.x, y: w.y }],
  }),
});
`,
      'utf8',
    );
    const res = await runGameSim('mini-orb', { steps: 120, seed: 42, bot: true, sweep: 3, gamesDir: tmpGames });
    assert.equal(res.ok, true);
    assert.equal(res.determinism.deterministic, true);
    assert.equal(res.finalSnapshot.asciiMinimap.length, 12);
    assert.equal(res.finalSnapshot.asciiMinimap[0].length, 24);
    assert.equal(res.sweep.seedsRun, 3);
  } finally {
    fs.rmSync(tmpGames, { recursive: true, force: true });
  }
});

test('check-stages.mjs: evaluateRealtimeFeel enforces simFrozenPct <= 12% and meanTrauma <= 0.55 generically', () => {
  const smooth = evaluateRealtimeFeel({
    frames: 180, playingSamples: 175, deltaTotalTicks: 180,
    simFrozenPct: 3.5, hasFeelStats: true, meanTrauma: 0.14, peakTrauma: 0.42,
  });
  assert.equal(smooth.ok, true);

  const frozen = evaluateRealtimeFeel({
    frames: 180, playingSamples: 160, deltaTotalTicks: 180,
    simFrozenPct: 24.5, hasFeelStats: true, meanTrauma: 0.2, peakTrauma: 0.5,
  });
  assert.equal(frozen.ok, false);
  assert.equal(frozen.violations[0].code, 'EXCESSIVE_SIM_FREEZE');
  assert.match(frozen.violations[0].message, /24\.5%/);

  const shaky = evaluateRealtimeFeel({
    frames: 180, playingSamples: 175, deltaTotalTicks: 180,
    simFrozenPct: 2.0, hasFeelStats: true, meanTrauma: 0.68, peakTrauma: 0.94,
  });
  assert.equal(shaky.ok, false);
  assert.equal(shaky.violations[0].code, 'EXCESSIVE_CAMERA_TRAUMA');

  // Short sample windows (<60 frames & <60 ticks) do not false-fail on freeze percentage
  const tooShort = evaluateRealtimeFeel({
    frames: 30, playingSamples: 25, deltaTotalTicks: 30,
    simFrozenPct: 25, hasFeelStats: false, meanTrauma: null, peakTrauma: null,
  });
  assert.equal(tooShort.ok, true);

  // Older builds without getFeelStats still fail on rAF freeze spam when frames >= 60
  const legacyFrozen = evaluateRealtimeFeel({
    frames: 120, playingSamples: 110, deltaTotalTicks: 0,
    simFrozenPct: 19.2, hasFeelStats: false, meanTrauma: null, peakTrauma: null,
  });
  assert.equal(legacyFrozen.ok, false);
  assert.equal(legacyFrozen.violations[0].code, 'EXCESSIVE_SIM_FREEZE');
});

test('check-stages.mjs: findLeakedI18nKeys catches raw dot keys with zero false positives on decimals/URLs/versions', () => {
  const leaked = findLeakedI18nKeys(
    'HUD hud.score: 1250 | ui.wave 3 | popup.dmg | title.play | hud.weapon.ammo | (hud.score)',
  );
  assert.deepEqual(leaked, ['hud.score', 'ui.wave', 'popup.dmg', 'title.play', 'hud.weapon.ammo']);

  const clean = findLeakedI18nKeys(
    'FPS 60.0 | x1.5 | 0.25s | v1.0 | v2.4.1 | https://openvfx.ai/api | openvfx.ai | dev@studio.io | index.html | hero.glb | three.js | Mr.Smith | e.g. jump | a.m. | Wave 1. Ready!',
  );
  assert.deepEqual(clean, []);
});
