/**
 * Template copying, game.json synthesis, and cartridge.ts patching helpers for `tools/new-game.mjs`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { walkFiles } from './cli.mjs';
import { MILESTONE_SPECS, normalizeTargetScope } from './game-schema.mjs';
import { blueprintToMatrixMeta, buildControlsAndHowTo } from './matrix.mjs';

const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.html', '.css', '.md', '.glsl', '.wgsl', '.svg']);

/**
 * Scaffold strict-TS milestone foundation modules (`src/content/registry.ts` for `alpha+`,
 * `src/persistence.ts` for `beta+`) so one-shot builds targeting `alpha`, `beta`, or `pre-release`
 * start with valid, gate-compliant architecture on Turn 1.
 */
export function scaffoldMilestoneFoundations(destDir, slug, rawTarget) {
  const normTarget = normalizeTargetScope(rawTarget || 'demo') || 'demo';
  const spec = MILESTONE_SPECS[normTarget] ?? MILESTONE_SPECS.demo;
  const created = [];

  if (spec.requireContentRegistry) {
    const regPath = path.join(destDir, 'src', 'content', 'registry.ts');
    if (!fs.existsSync(regPath)) {
      fs.mkdirSync(path.dirname(regPath), { recursive: true });
      const worldCount = spec.order >= 2 ? 3 : 2;
      const worlds = Array.from({ length: worldCount }, (_, i) => {
        const n = i + 1;
        return `  { id: 'world-${n}', name: 'Sector ${n}', difficultyScale: ${(1 + i * 0.35).toFixed(2)}, bossId: 'boss-${n}' },`;
      }).join('\n');
      fs.writeFileSync(
        regPath,
        [
          "import { createRegistry } from '@engine';",
          '',
          'export interface WorldDef {',
          '  readonly id: string;',
          '  readonly name: string;',
          '  readonly difficultyScale: number;',
          '  readonly bossId: string;',
          '}',
          '',
          "export const WORLD_REGISTRY = createRegistry<WorldDef>('world').registerAll([",
          worlds,
          ']);',
          '',
        ].join('\n'),
        'utf8',
      );
      created.push('src/content/registry.ts');
    }
  }

  if (spec.requirePersistence) {
    const persPath = path.join(destDir, 'src', 'persistence.ts');
    if (!fs.existsSync(persPath)) {
      fs.mkdirSync(path.dirname(persPath), { recursive: true });
      fs.writeFileSync(
        persPath,
        [
          "import { createSaveStore } from '@engine';",
          '',
          'export interface GameSaveData {',
          '  readonly bestScore: number;',
          '  readonly unlockedWorlds: readonly string[];',
          '  readonly defeatedBosses: readonly string[];',
          '}',
          '',
          'export const GAME_SAVE_DEFAULTS: GameSaveData = {',
          '  bestScore: 0,',
          "  unlockedWorlds: ['world-1'],",
          '  defeatedBosses: [],',
          '};',
          '',
          'export function createGameSaveStore() {',
          '  return createSaveStore<GameSaveData>({',
          `    gameId: '${slug}',`,
          '    version: 1,',
          '    defaults: GAME_SAVE_DEFAULTS,',
          '  });',
          '}',
          '',
        ].join('\n'),
        'utf8',
      );
      created.push('src/persistence.ts');
    }
  }

  return created;
}

export function slugToTitle(slug) {
  return slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

function escapeForExt(ext, value) {
  const str = String(value);
  if (ext === '.ts' || ext === '.tsx' || ext === '.js' || ext === '.mjs') {
    return JSON.stringify(str).slice(1, -1).replace(/'/g, "\\'");
  }
  return ext === '.json' ? JSON.stringify(str).slice(1, -1) : str;
}

export function copyTemplateDir(srcDir, destDir, tokens) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const srcPath of walkFiles(srcDir)) {
    const destPath = path.join(destDir, path.relative(srcDir, srcPath));
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const ext = path.extname(srcPath).toLowerCase();
    if (TEXT_EXTS.has(ext)) {
      let text = fs.readFileSync(srcPath, 'utf8');
      for (const [placeholder, value] of Object.entries(tokens)) {
        text = text.split(placeholder).join(escapeForExt(ext, value));
      }
      fs.writeFileSync(destPath, text, 'utf8');
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export function buildDescription({ title, mode, genre, rawDescription }) {
  const custom = String(rawDescription ?? '').trim();
  if (custom.length >= 10) return custom.slice(0, 500);
  return `${title} is a fast-paced ${mode.toUpperCase()} ${genre.toLowerCase()} browser game featuring responsive universal controls, deterministic simulation, and procedural WebAudio.`;
}

const TOUR_STOP_TITLE = Object.freeze({ id: 'title', label: 'Title Screen', query: 'dev=1&manual=1', seconds: 0.5 });
const TOUR_STOP_EARLY = Object.freeze({ id: 'early-play', label: 'Early Gameplay', query: 'dev=1&auto=1&bot=1&manual=1', seconds: 5 });
const TOUR_STOP_MID = Object.freeze({ id: 'mid-action', label: 'Mid-Game Action & Audio', query: 'dev=1&auto=1&bot=1', seconds: 4, listen: true });

export function defaultTourStopsForTarget(rawTarget) {
  const target = normalizeTargetScope(rawTarget || 'demo') || 'demo';
  const spec = MILESTONE_SPECS[target] ?? MILESTONE_SPECS.demo;
  if (spec.minTourStops <= 0) return [];
  if (spec.minTourStops === 2) return [{ ...TOUR_STOP_TITLE }, { ...TOUR_STOP_MID }];
  return [{ ...TOUR_STOP_TITLE }, { ...TOUR_STOP_EARLY }, { ...TOUR_STOP_MID }];
}

export function defaultGameJson({ slug, title, description, blueprint, quality, target, languages, includeViewport }) {
  const { howToPlay, controls } = buildControlsAndHowTo(blueprint);
  const normTarget = normalizeTargetScope(target || 'demo') || 'demo';
  const spec = MILESTONE_SPECS[normTarget] ?? MILESTONE_SPECS.demo;
  const tour = defaultTourStopsForTarget(normTarget);
  return {
    id: slug,
    title,
    description,
    genre: blueprint.genreLabel,
    ...blueprintToMatrixMeta(blueprint),
    mode: blueprint.mode,
    preset: blueprint.preset,
    musicMood: blueprint.musicMood,
    stage: spec.stage,
    quality,
    target: normTarget,
    ...(includeViewport ? { viewport: { ...blueprint.viewport } } : {}),
    howToPlay,
    controls,
    inputs: [...blueprint.inputs],
    languages,
    dev: {
      playQuery: 'dev=1&auto=1&bot=1',
      ...(tour.length > 0 ? { tour } : {}),
    },
  };
}

export function patchCartridgeSource(
  cartSrc,
  { blueprint, quality, target, languages, customDescription, includeViewport, patchCopy = false },
) {
  const esc = (v) => escapeForExt('.ts', v);
  const langLiteral = languages.map((l) => `'${esc(l)}'`).join(', ');
  let out = cartSrc
    .replace(/(mode:\s*')[^']*(')/, `$1${esc(blueprint.mode)}$2`)
    .replace(/(genreProfile:\s*')[^']*(')/, `$1${esc(blueprint.genreProfile)}$2`)
    .replace(/(preset:\s*')[^']*(')/, `$1${esc(blueprint.preset)}$2`)
    .replace(/(musicMood:\s*')[^']*(')/, `$1${esc(blueprint.musicMood)}$2`)
    .replace(/(quality:\s*')[^']*(')/, `$1${esc(quality)}$2`)
    .replace(/(target:\s*')[^']*(')/, `$1${esc(target)}$2`)
    .replace(/languages:\s*\[[^\]]*\]/, `languages: [${langLiteral}]`);

  const matrixMeta = blueprintToMatrixMeta(blueprint);
  const injectMetaFields = [
    ...Object.entries(matrixMeta)
      .filter(([k]) => k !== 'genreProfile')
      .map(([k, v]) => [k, `'${esc(v)}'`]),
    ['touchLayout', `'${esc(blueprint.touchLayout)}'`],
    ...(blueprint.pointerLock ? [['pointerLock', 'true']] : []),
    ...(blueprint.tickRate !== 60 ? [['tickRate', String(blueprint.tickRate)]] : []),
  ];
  const extraLines = [];
  for (const [k, lit] of injectMetaFields) {
    const re = new RegExp(`(${k}:\\s*)([^,\\n]+)`);
    if (re.test(out)) out = out.replace(re, `$1${lit}`);
    else extraLines.push(`    ${k}: ${lit},`);
  }
  if (extraLines.length > 0) {
    out = out.replace(/(preset:\s*'[^']*',)/, `$1\n${extraLines.join('\n')}`);
  }
  if (includeViewport) {
    const vp = blueprint.viewport;
    out = out.replace(
      /viewport:\s*\{[^}]*\}/,
      `viewport: { width: ${vp.width}, height: ${vp.height}, orientation: '${esc(vp.orientation)}' }`,
    );
  }
  if (customDescription) {
    out = out.replace(/(description:\s*')[^']*(')/, `$1${esc(customDescription)}$2`);
  }
  if (patchCopy) {
    const { howToPlay, controls } = buildControlsAndHowTo(blueprint);
    const htpBlock = `howToPlay: [\n${howToPlay.map((s) => `      '${esc(s)}',`).join('\n')}\n    ]`;
    const ctrlBlock = `controlsHint: [\n${controls.map((c) => `      { action: '${esc(c.action)}', keys: '${esc(c.keys)}' },`).join('\n')}\n    ]`;
    out = out
      .replace(/howToPlay:\s*\[[\s\S]*?\]/, htpBlock)
      .replace(/controlsHint:\s*\[[\s\S]*?\]/, ctrlBlock);
  }
  return out;
}
