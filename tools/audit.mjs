// Static code purity, line-count discipline, and TypeScript compiler (`tsc --noEmit`) auditor.
// Usage: node tools/audit.mjs [<slug>|--all] [--json]

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import {
  ROOT, GAMES_DIR, listGames, resolveGame, readGameJson,
  countLines, walkFiles, toRelPath, parseArgs, emitResult, failResult, isMainModule,
} from './lib/cli.mjs';

export const WARN_LINES = 750;
export const MAX_LINES = 900;

/**
 * Strip JS/TS comments and string literal text via TypeScript's lexical scanner while preserving
 * exact line numbers (`\n` 1:1) and handling regex literals + template `${ ... }` expressions safely.
 * @param {string} source
 * @returns {{ stripped: string, comments: { line: number, text: string }[] }}
 */
export function stripCommentsAndStrings(source) {
  const out = source.split('');
  /** @type {{ line: number, text: string }[]} */
  const comments = [];
  const lineStarts = [0];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\n') lineStarts.push(i + 1);
  }
  const lineAt = (pos) => {
    let lo = 0, hi = lineStarts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lineStarts[mid] <= pos) lo = mid + 1;
      else hi = mid - 1;
    }
    return Math.max(1, hi + 1);
  };
  const blankSpan = (start, end) => {
    for (let i = start; i < end && i < out.length; i++) {
      if (out[i] !== '\n' && out[i] !== '\r') out[i] = ' ';
    }
  };

  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source);
  const templateBraceDepths = [];
  let token = scanner.scan();
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    const start = scanner.getTokenPos();
    const end = scanner.getTextPos();
    if (token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia) {
      const raw = source.slice(start, end);
      const inner = token === ts.SyntaxKind.SingleLineCommentTrivia ? raw.slice(2) : raw.slice(2, raw.endsWith('*/') ? -2 : undefined);
      comments.push({ line: lineAt(start), text: inner });
      blankSpan(start, end);
    } else if (
      token === ts.SyntaxKind.StringLiteral ||
      token === ts.SyntaxKind.NoSubstitutionTemplateLiteral ||
      token === ts.SyntaxKind.RegularExpressionLiteral
    ) {
      blankSpan(start, end);
    } else if (token === ts.SyntaxKind.TemplateHead) {
      blankSpan(start, end);
      templateBraceDepths.push(1);
    } else if (token === ts.SyntaxKind.OpenBraceToken && templateBraceDepths.length > 0) {
      templateBraceDepths[templateBraceDepths.length - 1]++;
    } else if (token === ts.SyntaxKind.CloseBraceToken && templateBraceDepths.length > 0) {
      if (--templateBraceDepths[templateBraceDepths.length - 1] === 0) {
        templateBraceDepths.pop();
        token = scanner.reScanTemplateToken(false);
        blankSpan(scanner.getTokenPos(), scanner.getTextPos());
        if (token === ts.SyntaxKind.TemplateMiddle) templateBraceDepths.push(1);
      }
    } else if (token === ts.SyntaxKind.SlashToken || token === ts.SyntaxKind.SlashEqualsToken) {
      // Allow TS scanner to distinguish regex literals after expression-leading punctuation/keywords
      const prevCode = out.slice(Math.max(0, start - 32), start).join('').trimEnd();
      const canStartRegex =
        prevCode.length === 0 ||
        /[(=,:[!&|?{};\n]$/.test(prevCode) ||
        /\b(?:return|throw|case|in|of|typeof|void|delete|yield|await)$/.test(prevCode);
      if (canStartRegex) {
        const reTok = scanner.reScanSlashToken();
        if (reTok === ts.SyntaxKind.RegularExpressionLiteral) {
          blankSpan(scanner.getTokenPos(), scanner.getTextPos());
        }
      }
    }
    token = scanner.scan();
  }
  return { stripped: out.join(''), comments };
}

const GLOBAL_RULES = [
  { code: 'NO_ANY_TYPE', re: /(?:[:<,|&]\s*any\b|=>\s*any\b|\bas\s+any\b|\bany\s*\[\])/, msg: 'Forbidden `any` type usage', fix: 'Replace `any` with explicit interfaces, generics, or `unknown` with narrowing.' },
  { code: 'NO_DEBUGGER', re: /\bdebugger\b/, msg: 'Forbidden `debugger` statement', fix: 'Remove `debugger` statements before committing or building.' },
  { code: 'NO_MODAL_DIALOG', re: /\b(?:alert|confirm|prompt)\s*\(/, msg: 'Forbidden browser modal dialog (`alert`/`confirm`/`prompt`)', fix: 'Render in-canvas/overlay UI states instead of blocking browser dialogs.' },
];

const PURE_SIM_RULES = [
  { code: 'PURE_SIM_NO_MATH_RANDOM', re: /\bMath\.random\b/, msg: 'Forbidden `Math.random` in pure simulation/content module', fix: 'Use deterministic `ctx.rng.next()`, `ctx.rng.range()`, or `ctx.rng.int()`.' },
  { code: 'PURE_SIM_NO_WALL_CLOCK', re: /(?:\bDate\.now\b|\bnew\s+Date\b|\bperformance\.now\b)/, msg: 'Forbidden wall-clock timer in pure simulation/content module', fix: 'Use deterministic simulation tick counters (`ctx.tick` and `ctx.time`).' },
  { code: 'PURE_SIM_NO_BROWSER_GLOBAL', re: /\b(?:window|document|globalThis|self|localStorage|sessionStorage|requestAnimationFrame|cancelAnimationFrame|setTimeout|setInterval|fetch|XMLHttpRequest|AudioContext|navigator|crypto)\b/, msg: 'Forbidden DOM/browser global in pure simulation/content module', fix: 'Move DOM, storage, timers, and rendering code out of `src/sim/` and `src/content/`.' },
];

const FORBIDDEN_SIM_IMPORT_SPEC = /^(?:@engine\/(?:2d|3d|render|render2d|render3d|audio|ui|effects|vfx)(?:\/|$)|.*(?:^|\/)(?:render|renderer|audio|ui|vfx)(?:\/|\.[mc]?[tj]s|$))/;

function findForbiddenSimImports(rawSource, strippedSource) {
  /** @type {{ line: number, spec: string }[]} */
  const hits = [];
  const importRe = /\b(?:import|export)\s+([\s\S]*?)\s+from\s*(['"`])([^'"`]+)\2|\bimport\s*(['"`])([^'"`]+)\4|\b(?:import|require)\s*\(\s*(['"`])([^'"`]+)\6\s*\)/g;
  let m;
  while ((m = importRe.exec(rawSource)) !== null) {
    const idx = m.index;
    if (!/\b(?:import|export|require)\b/.test(strippedSource.slice(idx, idx + 8))) continue;
    const clause = (m[1] || '').trim();
    const spec = (m[3] || m[5] || m[7] || '').trim();
    if (!spec || !FORBIDDEN_SIM_IMPORT_SPEC.test(spec)) continue;
    if (/^type\b/.test(clause)) continue;
    if (clause.startsWith('{') && clause.endsWith('}')) {
      const items = clause.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
      if (items.length > 0 && items.every((item) => /^type\s+/.test(item))) continue;
    }
    const line = rawSource.slice(0, idx).split('\n').length;
    hits.push({ line, spec });
  }
  return hits;
}

/**
 * Scan a single TypeScript file for purity, banned constructs, and line-length discipline.
 * @param {string} source
 * @param {string} relPath  Path relative to game root using forward slashes, e.g. `src/sim/world.ts`
 */
export function scanTsSource(source, relPath) {
  const normPath = relPath.replace(/\\/g, '/');
  const isPureSim = /(?:^|\/)src\/(?:sim|content)\//.test(normPath);
  const lineCount = countLines(source);
  /** @type {{ file: string, line: number, code: string, message: string, suggestedFix: string }[]} */
  const violations = [];
  /** @type {{ file: string, line: number, code: string, message: string, suggestedFix: string }[]} */
  const warnings = [];
  const addViolation = (line, code, message, suggestedFix) =>
    violations.push({ file: normPath, line, code, message, suggestedFix });

  if (lineCount > MAX_LINES) {
    addViolation(
      lineCount, 'FILE_TOO_LONG',
      `${normPath} is ${lineCount} lines (maximum allowed is ${MAX_LINES}).`,
      'Split this module into focused files under src/sim/ (state.ts, entities.ts, collisions.ts, bot.ts), src/content/ (waves.ts, levels.ts), or src/render/ (scene.ts, actors.ts, fx.ts).',
    );
  } else if (lineCount > WARN_LINES) {
    warnings.push({
      file: normPath, line: lineCount, code: 'FILE_NEAR_LIMIT',
      message: `${normPath} is ${lineCount} lines (warning threshold ${WARN_LINES}, hard cap ${MAX_LINES}).`,
      suggestedFix: `Consider extracting entity helpers, wave tables, or rendering passes before exceeding ${MAX_LINES} lines.`,
    });
  }

  const { stripped, comments } = stripCommentsAndStrings(source);
  for (const c of comments) {
    if (/@ts-ignore\b|@ts-nocheck\b/.test(c.text)) {
      const offset = c.text.split(/\r?\n/).findIndex((l) => /@ts-ignore\b|@ts-nocheck\b/.test(l));
      addViolation(
        c.line + Math.max(0, offset), 'NO_TS_SUPPRESSION',
        'Forbidden `@ts-ignore` or `@ts-nocheck` directive.',
        'Fix the underlying TypeScript types instead of suppressing compiler checks.',
      );
    }
  }

  const strippedLines = stripped.split(/\r?\n/);
  const activeRules = isPureSim ? [...GLOBAL_RULES, ...PURE_SIM_RULES] : GLOBAL_RULES;
  for (let i = 0; i < strippedLines.length; i++) {
    for (const rule of activeRules) {
      if (rule.re.test(strippedLines[i])) addViolation(i + 1, rule.code, rule.msg, rule.fix);
    }
  }

  if (isPureSim) {
    for (const hit of findForbiddenSimImports(source, stripped)) {
      addViolation(
        hit.line, 'PURE_SIM_FORBIDDEN_IMPORT',
        `Forbidden value import "${hit.spec}" inside pure simulation/content module.`,
        'Pure sim/content modules must not import runtime values from render, audio, ui, @engine/2d, @engine/3d or @engine/vfx (use `import type` if only types are needed).',
      );
    }
  }

  return { file: normPath, lineCount, violations, warnings, stripped };
}

const RAW_PRIMITIVE_3D_RE = /\bnew\s+(?:THREE\.)?(SphereGeometry|BoxGeometry|CylinderGeometry|ConeGeometry)\b/;
const GLB_LOADER_RE = /\b(?:loadNormalizedGlb|GLTFLoader)\b/;
const PBR_BAKER_RE = /\b(?:bakeProceduralPbrMaterial|loadTexture3D)\b/;
const MESH_PART_RE = /\bnew\s+(?:THREE\.)?(?:Mesh|SkinnedMesh|InstancedMesh)\b/g;
const GEOM_PART_RE = /\bnew\s+(?:THREE\.)?[A-Z]\w*Geometry\b/g;

/**
 * Enforce anti-placeholder craft rules across `src/` when quality is `polished` or `flagship`.
 * @param {{ rel: string, stripped: string }[]} entries
 * @param {string} [quality]
 */
export function scanCraftStaticRules(entries, quality = 'polished') {
  const q = String(quality || 'polished').toLowerCase();
  if (q !== 'polished' && q !== 'flagship') return [];
  if (!Array.isArray(entries) || entries.length === 0) return [];

  /** @type {{ file: string, line: number, code: string, message: string, suggestedFix: string }[]} */
  const violations = [];
  const allStripped = entries.map((e) => e.stripped).join('\n');
  const renderEntries = entries.filter((e) => /(?:^|\/)src\/render\//.test(e.rel));

  if (renderEntries.length > 0) {
    const renderStripped = renderEntries.map((e) => e.stripped).join('\n');
    const hasRichCraft =
      GLB_LOADER_RE.test(allStripped) ||
      PBR_BAKER_RE.test(allStripped) ||
      Math.max((renderStripped.match(MESH_PART_RE) || []).length, (renderStripped.match(GEOM_PART_RE) || []).length) >= 12;

    if (!hasRichCraft) {
      for (const entry of renderEntries) {
        const lines = entry.stripped.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const m = RAW_PRIMITIVE_3D_RE.exec(lines[i]);
          if (m) {
            violations.push({
              file: entry.rel, line: i + 1, code: 'RAW_PRIMITIVE_3D_GEOMETRY',
              message: `Raw primitive 3D geometry (\`${m[1]}\`) in ${entry.rel} without GLB loading, PBR texture baking, or >= 12 articulated parts (quality="${q}").`,
              suggestedFix: 'Build normalized 3D models via `node tools/blender.mjs` (`og_blender_kit.py`) and load them with `loadNormalizedGlb`, or use `bakeProceduralPbrMaterial` / `loadTexture3D` or >= 12 articulated parts.',
            });
          }
        }
      }
    }
  }

  if (!/\bmountHud\b/.test(allStripped)) {
    const targetFile = entries.find((e) => e.rel === 'src/cartridge.ts')?.rel || entries[0].rel;
    violations.push({
      file: targetFile, line: 1, code: 'MISSING_BESPOKE_HUD',
      message: `Missing bespoke HUD (\`mountHud\`) in src/ for ${q} game; relying on the generic fallback chip bar is prohibited.`,
      suggestedFix: 'Implement `mountHud(ctx)` on your GameCartridge (e.g. `src/ui/hud.ts` wired into `src/cartridge.ts`) to mount a bespoke themed HUD.',
    });
  }

  return violations;
}

/** Run `tsc --noEmit` on a tsconfig file via the workspace TypeScript binary. */
export function runTscNoEmit(tsconfigPath) {
  const tscBin = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  if (!fs.existsSync(tsconfigPath)) {
    return { ok: false, errors: [`Missing tsconfig: ${toRelPath(tsconfigPath)}`] };
  }
  try {
    execFileSync(process.execPath, [tscBin, '--noEmit', '--pretty', 'false', '-p', tsconfigPath], {
      cwd: ROOT, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, errors: [] };
  } catch (err) {
    const lines = `${err?.stdout || ''}\n${err?.stderr || ''}`.trim().split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return { ok: false, errors: lines.length > 0 ? lines : [String(err?.message ?? err)] };
  }
}

export function auditGame(slug, gamesDir = GAMES_DIR, opts = {}) {
  const canonical = resolveGame(slug, gamesDir);
  const dir = path.join(gamesDir, canonical);
  const meta = readGameJson(canonical, gamesDir);
  const quality = String(opts.quality || meta?.quality || 'polished').toLowerCase();
  const files = walkFiles(path.join(dir, 'src'), (_full, name) => /\.ts$/.test(name) && !/\.d\.ts$/.test(name));
  const violations = [];
  const warnings = [];
  const strippedEntries = [];

  for (const file of files) {
    const rel = path.relative(dir, file).replace(/\\/g, '/');
    const res = scanTsSource(fs.readFileSync(file, 'utf8'), rel);
    violations.push(...res.violations);
    warnings.push(...res.warnings);
    strippedEntries.push({ rel, stripped: res.stripped });
  }

  violations.push(...scanCraftStaticRules(strippedEntries, quality));

  if (!opts.skipTsc) {
    for (const message of runTscNoEmit(path.join(dir, 'tsconfig.json')).errors) {
      violations.push({
        file: 'tsconfig.json', line: 1, code: 'TSC_TYPE_ERROR', message,
        suggestedFix: 'Resolve all TypeScript compiler errors reported by `tsc --noEmit`.',
      });
    }
  }

  return { ok: violations.length === 0, slug: canonical, quality, filesScanned: files.length, violations, warnings };
}

function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  if (!args.all && !args._[0]) {
    failResult('MISSING_TARGET', 'Usage: node tools/audit.mjs [<slug>|--all] [--json]', 'Pass a game <slug> or --all.', {}, isJson);
  }
  try {
    if (args.all) {
      const rootTsc = runTscNoEmit(path.join(ROOT, 'tsconfig.base.json'));
      const games = listGames().map((slug) => auditGame(slug));
      const ok = rootTsc.ok && games.every((g) => g.ok);
      const report = { ok, rootTsc, gamesCount: games.length, games };
      if (!ok) {
        failResult('AUDIT_FAILED', 'One or more audit or TypeScript checks failed.', 'Inspect violations and rootTsc.errors in output.', report, isJson);
      }
      emitResult(report, isJson, (d) => `[audit] Passed root tsconfig + ${d.gamesCount} game(s).`);
      return;
    }
    const res = auditGame(args._[0], GAMES_DIR, {
      ...(typeof args.quality === 'string' ? { quality: args.quality } : {}),
      skipTsc: Boolean(args['skip-tsc'] || args.skipTsc),
    });
    if (!res.ok) {
      failResult('AUDIT_FAILED', `Audit failed for "${res.slug}" (${res.violations.length} violation(s)).`, res.violations[0]?.suggestedFix || '', res, isJson);
    }
    emitResult(res, isJson, (d) => `[audit] ${d.slug}: ${d.filesScanned} file(s) clean (${d.warnings.length} warning(s)).`);
  } catch (err) {
    failResult(err?.code || 'AUDIT_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
