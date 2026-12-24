/**
 * Scaffolds a new OpenGames cartridge from `templates/starter-{2d,3d,canvas2d,blank}` using the 36-Axis Matrix.
 * Usage:
 *   node tools/new-game.mjs <slug> [--title "..."] [--from-prompt "<concept>"] [--art <ArtStyleId>]
 *     [--genre-id <GenreId>] [--play <PlayStyleId>] [--camera <CameraStyleId>] [--setting <SettingId>]
 *     [--loop <LoopStyleId>] [--audio <AudioStyleId>] [--physics <PhysicsModelId>] [--players <PlayerModeId>]
 *     [--difficulty <DifficultyCurveId>] [--world-gen <WorldGenId>] [--hud-style <HudStyleId>] [--tone <ToneId>]
 *     [--lighting <LightingMoodId>] [--meta-prog <MetaProgressionId>] [--pacing <PacingId>]
 *     [--controls <ControlSchemeId>] [--palette <ColorPaletteMoodId>] [--fail-state <FailStateStyleId>]
 *     [--combat <CombatStyleId>] [--ai <AiBehaviorId>] [--vfx <VfxDensityId>] [--session <SessionLengthId>]
 *     [--economy <EconomyModelId>] [--narrative <NarrativeDeliveryId>] [--feel <PhysicsFeelId>] [--cam-juice <CameraJuiceId>]
 *     [--prog-curve <ProgressionCurveId>] [--world-scale <WorldScaleId>] [--sound-mix <SoundMixId>] [--ui-density <UiDensityId>]
 *     [--a11y <AccessibilityPresetId>] [--foley <ProceduralAudioFoleyId>] [--anim <AnimationStyleId>] [--scoring <ScoringStructureId>]
 *     [--orientation landscape|portrait|any] [--mode 2d|3d|canvas2d|custom] [--archetype action|pointer|blank]
 *     [--profile <GenreProfile>] [--preset neon-cyber|...|custom] [--music arcade-drive|...|custom|none]
 *     [--genre Arcade] [--quality prototype|polished|flagship] [--target demo|alpha|beta|pre-release|production] [--description "..."]
 *     [--i18n en,zh] [--clean] [--vfx-api] [--vfx-queries "<q1>,<q2>,..."] [--auto|--random] [--seed <n>] [--preview] [--list-matrix] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, GAMES_DIR, TEMPLATES_DIR,
  parseArgs, emitResult, failResult, isMainModule,
} from './lib/cli.mjs';
import {
  VISUAL_PRESETS, MUSIC_MOODS, GAME_MODES, GENRE_PROFILES, QUALITY_BARS, TARGET_SCOPES,
  MILESTONE_SPECS, normalizeTargetScope, validateGameJson,
} from './lib/game-schema.mjs';
import {
  MATRIX_AXIS_SPECS, blueprintToMatrixMeta,
  composeGameBlueprint, listMatrixAxes, rollRandomMatrix, suggestMatrixFromPrompt,
  buildControlsAndHowTo, buildMatrixDesignMd, formatMatrixSummary,
} from './lib/matrix.mjs';
import { buildCatalog } from './catalog.mjs';
import {
  slugToTitle, copyTemplateDir, buildDescription,
  defaultGameJson, patchCartridgeSource, scaffoldMilestoneFoundations,
} from './lib/scaffold-helpers.mjs';
import { bindGameVfx, deriveSubjectArchetype } from './lib/openvfx-api.mjs';

export { deriveSubjectArchetype };

const ARCHETYPES = Object.freeze(['action', 'pointer', 'blank']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CLEAN_STARTER_RENDER_FILES = Object.freeze(['src/render/sprites.ts', 'src/render/view.ts']);

/** Choose sensible, archetype-aware default OpenVFX queries across all genreProfiles and subjectArchetypes. */
export function defaultVfxQueriesForBlueprint(blueprint) {
  const genreId = String(blueprint?.genre ?? blueprint?.genreId ?? '').toLowerCase();
  const profile = String(blueprint?.genreProfile ?? '').toLowerCase();
  const combatStyle = String(blueprint?.combatStyle ?? '').toLowerCase();
  const archetype = deriveSubjectArchetype(blueprint);
  const nonViolent = profile === 'pointer-puzzle'
    || combatStyle === 'non-violent-puzzle'
    || combatStyle === 'economy-trade-outbid';

  if (nonViolent || /(?:puzzle|match|card|board|tetris|solitaire|chess|mahjong|word)/.test(genreId)) {
    const aura = archetype === 'tabletop' ? 'card glow aura' : 'glow aura';
    return ['sparkle burst', 'magic ring', 'combo flash', 'floating score number', 'confetti celebration', aura, 'coin pickup', 'tile shatter', 'warning pulse'];
  }
  if (archetype === 'vehicle') {
    return ['thruster boost flame', 'plasma cannon flash', 'hit spark', 'damage number', 'fire explosion', 'energy ribbon trail', 'warning telegraph ring', 'coin pickup', 'shield bubble', 'lightning strike'];
  }
  if (profile === 'platformer' || /(?:platformer|metroidvania|runner)/.test(genreId)) {
    if (archetype === 'creature') {
      return ['jump dust puff', 'claw swipe', 'hit spark', 'damage number', 'coin pickup', 'explosion', 'checkpoint glow', 'heal aura'];
    }
    return ['jump dust puff', 'dash trail', 'sword slash', 'hit spark', 'damage number', 'coin pickup', 'explosion', 'checkpoint glow', 'heal aura'];
  }
  if (profile === 'tactical-strategy' || /(?:strategy|tower-defense|tactics|rts|4x|autobattler|city-builder)/.test(genreId)) {
    if (archetype === 'tabletop') {
      return ['magic beam', 'explosion', 'lightning strike', 'warning ring', 'damage number', 'shield bubble', 'heal aura', 'hit spark', 'sparkle burst'];
    }
    return ['muzzle flash', 'explosion', 'lightning strike', 'warning ring', 'damage number', 'shield bubble', 'heal aura', 'hit spark', 'magic beam'];
  }
  if (profile === 'physics-builder' || /(?:physics|builder|sandbox)/.test(genreId)) {
    if (archetype === 'tabletop') {
      return ['sparkle burst', 'dust puff', 'hit spark', 'floating score number', 'explosion', 'coin pickup', 'warning ring', 'glow aura'];
    }
    return ['boost flame', 'hit spark', 'damage number', 'fire explosion', 'energy ribbon trail', 'warning ring', 'coin pickup', 'heal aura', 'shield bubble'];
  }
  if (profile === 'narrative-rpg' || /(?:rpg|dungeon|adventure|visual-novel|souls)/.test(genreId)) {
    if (archetype === 'creature') {
      return ['claw swipe', 'fireball', 'damage number', 'heal aura', 'shield bubble', 'sparkle burst', 'hit spark', 'coin pickup', 'level up burst'];
    }
    if (archetype === 'tabletop') {
      return ['magic ring', 'sparkle burst', 'fireball', 'damage number', 'heal aura', 'shield bubble', 'magic portal', 'coin pickup', 'level up burst'];
    }
    return ['sword slash', 'fireball', 'damage number', 'heal aura', 'shield bubble', 'magic portal', 'hit spark', 'coin pickup', 'level up burst'];
  }
  if (archetype === 'abstract') {
    return ['sparkle burst', 'combo flash', 'hit spark', 'damage number', 'shockwave ring', 'energy ribbon trail', 'warning pulse', 'coin pickup', 'shield bubble'];
  }
  if (archetype === 'creature') {
    return ['claw swipe', 'hit spark', 'damage number', 'explosion', 'warning ring', 'coin pickup', 'heal aura', 'lightning strike', 'shield bubble'];
  }
  return ['muzzle flash', 'sword slash', 'hit spark', 'damage number', 'explosion', 'dash trail', 'warning ring', 'coin pickup', 'heal aura', 'lightning strike', 'shield bubble'];
}

function fail(code, message, suggestedFix = '') {
  const err = new Error(message);
  err.code = code;
  if (suggestedFix) err.suggestedFix = suggestedFix;
  throw err;
}

function checkAllowed(value, allowed, code, flagName) {
  if (value && !allowed.includes(value)) {
    fail(code, `Invalid ${flagName} "${value}". Allowed: ${allowed.join(', ')}.`);
  }
}

const CORE_SPECS = [
  { optKey: 'archetype', bpKey: 'archetype', allowed: ARCHETYPES, code: 'INVALID_ARCHETYPE', flag: '--archetype', lower: true, isMatrix: false },
  { optKey: 'mode', bpKey: 'mode', allowed: GAME_MODES, code: 'INVALID_MODE', flag: '--mode', lower: true, isMatrix: false },
  { optKey: 'preset', bpKey: 'preset', allowed: VISUAL_PRESETS, code: 'INVALID_PRESET', flag: '--preset', lower: false, isMatrix: false },
  { optKey: 'music', bpKey: 'music', allowed: MUSIC_MOODS, code: 'INVALID_MUSIC', flag: '--music', lower: false, isMatrix: false },
  { optKey: 'profile', bpKey: 'profile', allowed: GENRE_PROFILES, code: 'INVALID_PROFILE', flag: '--profile', lower: true, isMatrix: false },
  ...MATRIX_AXIS_SPECS.map((s) => ({ ...s, lower: true, isMatrix: true })),
];

function resolveMatrixInput(opts) {
  const quality = String(opts.quality || 'polished').toLowerCase();
  const target = normalizeTargetScope(opts.target || 'demo') || 'demo';
  checkAllowed(quality, QUALITY_BARS, 'INVALID_QUALITY', '--quality');
  checkAllowed(target, TARGET_SCOPES, 'INVALID_TARGET', '--target');
  const fromPrompt = opts.fromPrompt ? String(opts.fromPrompt).trim() : '';
  const inferred = fromPrompt ? suggestMatrixFromPrompt(fromPrompt) : {};
  const explicit = {};
  let hasMatrixFlags = Boolean(fromPrompt);
  for (const spec of CORE_SPECS) {
    const rawVal = opts[spec.optKey] ?? (spec.bpKey !== spec.optKey ? opts[spec.bpKey] : undefined);
    const raw = rawVal ? String(rawVal) : '';
    const val = spec.lower ? raw.toLowerCase() : raw;
    checkAllowed(val, spec.allowed, spec.code, spec.flag);
    if (val) {
      explicit[spec.bpKey] = val;
      if (spec.isMatrix) hasMatrixFlags = true;
    }
  }
  const isAuto = Boolean(opts.auto || opts.random);
  const baseInput = {
    ...inferred,
    ...explicit,
    ...(opts.genre ? { genreLabel: String(opts.genre).trim() } : {}),
  };
  let autoRoll = null;
  let blueprint;
  if (isAuto) {
    const hasSeed = opts.seed !== undefined && opts.seed !== null && String(opts.seed).trim() !== '';
    const parsedSeed = hasSeed ? Number(opts.seed) : (Date.now() & 0x7fffffff);
    if (!Number.isFinite(parsedSeed)) fail('INVALID_SEED', `Invalid --seed "${opts.seed}". Pass an integer seed (e.g. --seed 42).`);
    autoRoll = rollRandomMatrix({ seed: Math.trunc(parsedSeed), locks: baseInput });
    blueprint = autoRoll.blueprint;
    hasMatrixFlags = true;
  } else {
    blueprint = composeGameBlueprint(baseInput);
  }
  const includeViewport = Boolean(explicit.orientation || inferred.orientation || blueprint.viewport.orientation === 'portrait');
  return { blueprint, inferred, fromPrompt, autoRoll, quality, target, includeViewport, hasMatrixFlags };
}

export function previewGameBlueprint(opts) {
  const { blueprint, inferred, autoRoll, quality, target } = resolveMatrixInput(opts);
  const { howToPlay, controls } = buildControlsAndHowTo(blueprint);
  const slug = String(opts.slug || autoRoll?.suggestedSlug || '').trim().toLowerCase();
  const title = String(opts.title || (opts.slug ? slugToTitle(slug) : autoRoll?.suggestedTitle) || (slug ? slugToTitle(slug) : '')).trim();
  return {
    preview: true,
    ...(slug ? { slug } : {}),
    ...(title ? { title } : {}),
    ...(autoRoll ? { auto: true, seed: autoRoll.seed, hookSummary: autoRoll.hookSummary } : {}),
    quality, target, inferred, blueprint, howToPlay, controls,
  };
}

export function scaffoldNewGame(opts) {
  if (opts.preview) return previewGameBlueprint(opts);
  const { blueprint, fromPrompt, autoRoll, quality, target, includeViewport, hasMatrixFlags } = resolveMatrixInput(opts);
  const slug = String(opts.slug || autoRoll?.suggestedSlug || '').trim().toLowerCase();
  if (!SLUG_RE.test(slug)) {
    fail('INVALID_SLUG', `Invalid slug "${opts.slug}". Use lowercase kebab-case (e.g. "neon-drift").`, 'Pass a lowercase hyphenated slug matching ^[a-z0-9]+(?:-[a-z0-9]+)*$.');
  }

  const { mode, preset, musicMood: music, genreLabel: genre, templateName } = blueprint;
  const title = String(opts.title || (opts.slug ? slugToTitle(slug) : autoRoll?.suggestedTitle) || slugToTitle(slug)).trim();
  const rawDesc = opts.description || fromPrompt || autoRoll?.hookSummary || '';
  const description = buildDescription({ title, mode, genre, rawDescription: rawDesc });
  const milestone = MILESTONE_SPECS[target] ?? MILESTONE_SPECS.demo;
  const parsedI18n = opts.i18n ? String(opts.i18n).split(',').map((s) => s.trim()).filter(Boolean) : [];
  const languages = parsedI18n.length > 0 ? parsedI18n : [...milestone.defaultLanguages];

  const templateDir = path.join(TEMPLATES_DIR, templateName);
  if (!fs.existsSync(templateDir)) {
    fail('TEMPLATE_NOT_FOUND', `Starter template directory not found: ${templateDir}`, `Ensure templates/${templateName} exists before running new-game.mjs.`);
  }
  const gamesRoot = opts.gamesDir ?? GAMES_DIR;
  const destDir = path.join(gamesRoot, slug);
  if (fs.existsSync(destDir) && !opts.force) {
    fail('GAME_ALREADY_EXISTS', `Game directory already exists: games/${slug}`, `Choose a different slug or edit games/${slug} directly.`);
  }

  copyTemplateDir(templateDir, destDir, {
    __SLUG__: slug, __TITLE__: title, __PRESET__: preset, __MUSIC__: music,
    __GENRE__: genre, __QUALITY__: quality, __TARGET__: target, __DESCRIPTION__: description,
  });

  const removedStarterFiles = [];
  if (opts.clean) {
    for (const relFile of CLEAN_STARTER_RENDER_FILES) {
      const targetFile = path.join(destDir, relFile);
      if (fs.existsSync(targetFile)) {
        fs.rmSync(targetFile, { force: true });
        removedStarterFiles.push(relFile);
      }
    }
  }

  const cartridgePath = path.join(destDir, 'src', 'cartridge.ts');
  if (fs.existsSync(cartridgePath)) {
    const patched = patchCartridgeSource(fs.readFileSync(cartridgePath, 'utf8'), {
      blueprint, quality, target, languages,
      customDescription: rawDesc ? description : '',
      includeViewport,
      patchCopy: hasMatrixFlags,
    });
    fs.writeFileSync(cartridgePath, patched, 'utf8');
  }

  const meta = defaultGameJson({ slug, title, description, blueprint, quality, target, languages, includeViewport });
  fs.writeFileSync(path.join(destDir, 'game.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  const milestoneFiles = scaffoldMilestoneFoundations(destDir, slug, target);

  const designPath = path.join(destDir, 'DESIGN.md');
  if (!fs.existsSync(designPath) || opts.description || opts.quality || opts.target || hasMatrixFlags) {
    fs.writeFileSync(designPath, buildMatrixDesignMd({ slug, title, description: meta.description, quality, target, blueprint }), 'utf8');
  }

  const tsconfigPath = path.join(destDir, 'tsconfig.json');
  if (!fs.existsSync(tsconfigPath)) {
    fs.writeFileSync(tsconfigPath, `${JSON.stringify({ extends: '../../tsconfig.base.json', include: ['src/**/*.ts', 'tests/**/*.ts'] }, null, 2)}\n`, 'utf8');
  }

  const check = validateGameJson(meta, slug);
  if (!check.valid) fail('GENERATED_SCHEMA_INVALID', `Generated game.json failed schema validation: ${check.errors.join('; ')}`);

  const catalog = opts.writeCatalog === false ? { count: 0 } : buildCatalog({ gamesDir: gamesRoot, write: true });
  return {
    slug, title, description: meta.description, mode,
    ...(autoRoll ? { auto: true, seed: autoRoll.seed, hookSummary: autoRoll.hookSummary } : {}),
    archetype: blueprint.archetype,
    genre,
    ...blueprintToMatrixMeta(blueprint),
    preset, musicMood: music, quality, target,
    warnings: blueprint.warnings,
    viewport: blueprint.viewport,
    languages: meta.languages,
    dir: path.relative(ROOT, destDir).replace(/\\/g, '/'),
    catalogCount: catalog.count,
    ...(milestoneFiles.length > 0 ? { milestoneFiles } : {}),
    ...(opts.clean ? { clean: true, removedStarterFiles } : {}),
  };
}

function collectCliOpts(args) {
  const out = {
    slug: args._[0], title: args.title, description: args.description,
    fromPrompt: args['from-prompt'], mode: args.mode, archetype: args.archetype, profile: args.profile,
    preset: args.preset, music: args.music, genre: args.genre, quality: args.quality, target: args.target,
    i18n: args.i18n, force: Boolean(args.force), clean: Boolean(args.clean),
    auto: Boolean(args.auto || args.random), seed: args.seed, preview: Boolean(args.preview),
  };
  for (const spec of MATRIX_AXIS_SPECS) out[spec.optKey] = args[spec.cliKey];
  return out;
}

function formatPreviewText(d) {
  const b = d.blueprint;
  const lines = [
    '[new-game] 36-Axis Blueprint Preview (no files written):',
    ...(d.auto ? [`  AutoRoll: "${d.title}" (${d.slug}) [seed=${d.seed}] — ${d.hookSummary}`] : []),
    `  Genre=${b.genre} (${b.genreProfile}) | Art=${b.art} (preset=${b.preset}) | Play=${b.play} | Camera=${b.camera}`,
    `  Mode=${b.mode} (${b.templateName}) | Viewport=${b.viewport.width}x${b.viewport.height} (${b.orientation})`,
    `  Setting=${b.setting} | Loop=${b.loop} | Audio=${b.audio} (music=${b.musicMood}) | Physics=${b.physics}`,
    `  Players=${b.players} | Difficulty=${b.difficulty} | WorldGen=${b.worldGen} | HUD=${b.hudStyle} | Tone=${b.tone}`,
    `  Lighting=${b.lightingMood} | MetaProg=${b.metaProgression}`,
    `  Pacing=${b.pacing} | Controls=${b.controlScheme} | Palette=${b.colorPaletteMood} | FailState=${b.failStateStyle}`,
    `  Combat=${b.combatStyle} | AI=${b.aiBehavior} | VFX=${b.vfxDensity} | Session=${b.sessionLength}`,
    `  Economy=${b.economyModel} | Narrative=${b.narrativeDelivery} | Feel=${b.physicsFeel} | CamJuice=${b.cameraJuice}`,
    `  ProgCurve=${b.progressionCurve} | WorldScale=${b.worldScale} | SoundMix=${b.soundMix} | UiDensity=${b.uiDensity}`,
    `  A11y=${b.accessibilityPreset} | Foley=${b.proceduralAudioFoley} | Anim=${b.animationStyle} | Scoring=${b.scoringStructure}`,
    `  Playbook=${b.playbook} | Primitives=${b.enginePrimitives.join(', ')}`,
  ];
  if (b.warnings.length > 0) lines.push(`  Warnings: ${b.warnings.join(' | ')}`);
  return lines.join('\n');
}

function formatScaffoldText(d) {
  const lines = [
    `[new-game] Scaffolded ${d.title} (${d.mode}, art=${d.artStyle}, genre=${d.genreId}, lighting=${d.lightingMood}, meta=${d.metaProgression}, quality=${d.quality}, target=${d.target}) at ${d.dir}`,
  ];
  if (d.clean && Array.isArray(d.removedStarterFiles) && d.removedStarterFiles.length > 0) {
    lines.push(`  Cleaned starter render files: ${d.removedStarterFiles.join(', ')}`);
  }
  if (d.vfx) {
    const warmed = d.vfx.prewarmed > 0 ? ` (prewarmed ${d.vfx.prewarmed} script(s))` : '';
    lines.push(`[vfx] Bound ${d.vfx.effects.length} OpenVFX effect(s)${warmed}:`);
    for (const m of d.vfx.matches ?? []) {
      const warn = m.warning ? ` [${m.warning}]` : '';
      lines.push(`  - "${m.query}" -> ${m.id ?? 'none'} (p=${Number(m.p ?? 0).toFixed(2)}, ${m.review ?? '?'})${warn} | ${m.stageCode ?? ''}`);
    }
    const specEntries = Object.entries(d.vfx.specs ?? {});
    if (specEntries.length > 0) {
      lines.push('Bound Effect Specs (use / timing / params / variants):');
      for (const [id, s] of specEntries) {
        const p = s.params?.length ? ` params=[${s.params.join(',')}]` : '';
        const v = s.variants?.length ? ` variants=[${s.variants.join(',')}]` : '';
        lines.push(`  * ${id} (${s.timing}, ${s.duration ?? '?'}s): ${s.use}${p}${v}`);
      }
    }
  } else if (d.vfxError) {
    lines.push(`[vfx] Auto-bind skipped/failed: ${d.vfxError}`);
  }
  lines.push('Next: read docs/QUICKREF.md + docs/OPENVFX.md -> author with stage.vfx.play/cue/track/popup/showcase -> verify via audit/sim/build/gallery/snap -> review.mjs + opengames-critic.');
  return lines.join('\n');
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  if (args['list-matrix']) {
    emitResult(listMatrixAxes(), isJson, () => formatMatrixSummary());
    return;
  }
  const opts = collectCliOpts(args);
  if (args.preview) {
    try {
      emitResult(previewGameBlueprint(opts), isJson, formatPreviewText);
    } catch (err) {
      failResult(err?.code || 'PREVIEW_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
    }
    return;
  }
  if (!opts.slug && !opts.auto) {
    const flags = MATRIX_AXIS_SPECS.map((s) => `[${s.flag} <id>]`).join(' ');
    failResult(
      'MISSING_SLUG',
      `Usage: node tools/new-game.mjs <slug> [--auto|--random] [--seed <n>] [--from-prompt "..."] ${flags} [--mode 2d|3d|canvas2d|custom] [--clean] [--vfx-api] [--vfx-queries "<q1>,<q2>"] [--preview] [--list-matrix] [--json]`,
      'Provide a lowercase kebab-case slug, pass --auto for a surprise roll, pass --preview to dry-run a blueprint, or pass --list-matrix.',
      {},
      isJson,
    );
  }
  try {
    const res = scaffoldNewGame(opts);
    const rawVfxQueries = typeof args['vfx-queries'] === 'string'
      ? args['vfx-queries'].split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    // OpenVFX is the sole built-in VFX pipeline for every scaffolded game.
    const vfxQueries = rawVfxQueries.length > 0
      ? rawVfxQueries
      : defaultVfxQueriesForBlueprint(res);
    if (vfxQueries.length > 0) {
      try {
        const bound = await bindGameVfx(res.slug, {
          queries: vfxQueries,
          replace: true,
          prewarm: !args['no-prewarm'],
          mcp: Boolean(args.mcp),
          domain: typeof args['vfx-domain'] === 'string' ? args['vfx-domain'] : undefined,
        });
        res.vfx = {
          effects: bound.vfx.effects,
          scripts: bound.vfx.scripts,
          prewarmed: bound.prewarmed,
          matches: bound.matches,
          specs: bound.specs,
        };
      } catch (vfxErr) {
        res.vfxError = vfxErr?.message || String(vfxErr);
      }
    }
    emitResult(res, isJson, formatScaffoldText);
  } catch (err) {
    failResult(err?.code || 'SCAFFOLD_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
