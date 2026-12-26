/**
 * Shared CLI argument parsing, game discovery, logging, and structured JSON output helpers.
 * Zero interactive prompts; progress goes to stderr and final results go to stdout.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const GAMES_DIR = path.join(ROOT, 'games');
export const TEMPLATES_DIR = path.join(ROOT, 'templates');
export const TMP_DIR = path.join(ROOT, '.opengames', 'tmp');

const BOOL_FLAGS = new Set([
  'json',
  'all',
  'dev',
  'split',
  'bot',
  'fuzz',
  'god',
  'thumb',
  'quick',
  'gzip',
  'verify',
  'quiet',
  'help',
  'force',
  'transparent',
  'no-draco',
  'online',
  'build',
  'no-gate',
  'allow-prototype',
  'allow-network',
  'preview',
  'list-matrix',
  'no-build',
  'skip-tsc',
  'auto',
  'random',
  'clean',
  'vfx-api',
  'no-vfx',
  'slim',
  'full-runtime',
  'mcp',
  'no-prewarm',
  'critique',
  'no-strict',
  'no-register',
  'no-render',
  'single-part',
  'dry-run',
]);

/**
 * Parse CLI arguments (`--key value`, `--key=value`, `--flag`, `-h`) into an object with positional `_`.
 * @param {readonly string[]} [argv]
 */
export function parseArgs(argv = process.argv.slice(2)) {
  /** @type {Record<string, any> & { _: string[] }} */
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] ?? '');
    if (arg === '--') {
      for (let j = i + 1; j < argv.length; j++) out._.push(String(argv[j]));
      break;
    }
    if (arg === '-h') {
      out.help = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      out._.push(arg);
      continue;
    }
    const eqIdx = arg.indexOf('=');
    if (eqIdx !== -1) {
      const key = arg.slice(2, eqIdx);
      const rawVal = arg.slice(eqIdx + 1);
      if (BOOL_FLAGS.has(key) && (rawVal === 'true' || rawVal === 'false')) {
        out[key] = rawVal === 'true';
      } else {
        out[key] = rawVal;
      }
      continue;
    }
    const key = arg.slice(2);
    if (BOOL_FLAGS.has(key)) {
      out[key] = true;
      continue;
    }
    const next = argv[i + 1];
    if (next === undefined || String(next).startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = String(next);
      i++;
    }
  }
  return out;
}

/**
 * List all game folder names under `games/`, sorted alphabetically.
 * @param {string} [gamesDir]
 * @returns {string[]}
 */
export function listGames(gamesDir = GAMES_DIR) {
  if (!fs.existsSync(gamesDir)) return [];
  return fs
    .readdirSync(gamesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Resolve a game slug case-insensitively inside `games/`.
 * Accepts bare slugs (`neon-drift`) or relative paths (`games/neon-drift/`).
 * @param {string} slug
 * @param {string} [gamesDir]
 * @returns {string}
 */
export function resolveGame(slug, gamesDir = GAMES_DIR) {
  const raw = String(slug ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(?:\.\/)?games\//i, '')
    .replace(/\/+$/, '');
  if (!raw) {
    throw codedError(
      'MISSING_SLUG',
      'Missing game <slug> argument.',
      'Pass a game slug (e.g. node tools/<tool>.mjs <slug>) or --all where supported.',
    );
  }
  if (!fs.existsSync(gamesDir)) {
    throw codedError(
      'GAME_NOT_FOUND',
      `Games directory does not exist yet: ${gamesDir}`,
      `Create games/${raw.toLowerCase()}/dist/index.html, or pass a path to an HTML file.`,
    );
  }
  const exactPath = path.join(gamesDir, raw);
  if (fs.existsSync(exactPath) && fs.statSync(exactPath).isDirectory()) {
    const entries = listGames(gamesDir);
    const canonical = entries.find((d) => d.toLowerCase() === raw.toLowerCase());
    return canonical ?? raw;
  }
  const available = listGames(gamesDir);
  const hit = available.find((d) => d.toLowerCase() === raw.toLowerCase());
  if (!hit) {
    const listText = available.length > 0 ? `Available games: ${available.join(', ')}` : 'No games exist in games/ yet.';
    throw codedError(
      'GAME_NOT_FOUND',
      `Game "${raw}" was not found under games/. ${listText}`,
      `Create games/${raw.toLowerCase()}/dist/index.html, or pass a path to an HTML file.`,
    );
  }
  return hit;
}

/**
 * Resolve absolute folder path for a game slug.
 * @param {string} slug
 * @param {string} [gamesDir]
 */
export function gameDir(slug, gamesDir = GAMES_DIR) {
  return path.join(gamesDir, resolveGame(slug, gamesDir));
}

/**
 * Read and parse `games/<slug>/game.json`, returning `null` if absent.
 * @param {string} slug
 * @param {string} [gamesDir]
 */
export function readGameJson(slug, gamesDir = GAMES_DIR) {
  const canonical = resolveGame(slug, gamesDir);
  const file = path.join(gamesDir, canonical, 'game.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/** Create an Error annotated with structured `code`, optional `suggestedFix`, and optional `details`. */
export function codedError(code, message, suggestedFix = '', details = undefined) {
  const err = new Error(message);
  err.code = code;
  if (suggestedFix) err.suggestedFix = suggestedFix;
  if (details !== undefined) err.details = details;
  return err;
}

/** Return a POSIX-slash path relative to workspace `ROOT`. */
export function toRelPath(absPath) {
  return path.relative(ROOT, absPath).replace(/\\/g, '/');
}

/** Trailing-newline-safe canonical line count for a text document. */
export function countLines(text) {
  if (!text) return 0;
  const lines = String(text).split(/\r?\n/);
  return lines.length > 1 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
}

/** Recursively walk files under `dir`, skipping `node_modules` and `.git`. */
export function walkFiles(dir, predicate = () => true, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, acc);
    else if (entry.isFile() && predicate(full, entry.name)) acc.push(full);
  }
  return acc;
}

/** Remove `.opengames/tmp` and `.opengames` cleanly when empty. */
export function pruneEmptyTmpDirs() {
  for (const dir of [TMP_DIR, path.dirname(TMP_DIR)]) {
    try { fs.rmdirSync(dir); } catch { /* absent, non-empty, or busy */ }
  }
}

/**
 * Ensure `.opengames/tmp` exists and return its path.
 */
export function ensureTmpDir() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  return TMP_DIR;
}

/**
 * Write a progress line to stderr (keeps stdout pure for `--json`).
 * @param {string} message
 */
export function logProgress(message) {
  process.stderr.write(`${message}\n`);
}

/**
 * Check whether the current ESM module was invoked directly as the Node CLI entrypoint.
 * @param {string} importMetaUrl
 */
export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  try {
    const a = fs.realpathSync(fileURLToPath(importMetaUrl));
    const b = fs.realpathSync(path.resolve(process.argv[1]));
    return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    const a = path.resolve(fileURLToPath(importMetaUrl));
    const b = path.resolve(process.argv[1]);
    return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  }
}

/**
 * Emit structured success output: pure JSON on stdout when `isJson` is true, concise text otherwise.
 * @param {Record<string, any>} data
 * @param {boolean} [isJson]
 * @param {(data: Record<string, any>) => string} [formatter]
 */
export function emitResult(data, isJson = false, formatter) {
  const payload = data && typeof data === 'object' && !('ok' in data) ? { ok: true, ...data } : data;
  if (isJson) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return payload;
  }
  if (typeof formatter === 'function') {
    process.stdout.write(`${formatter(payload)}\n`);
  } else if (typeof payload?.summary === 'string') {
    process.stdout.write(`${payload.summary}\n`);
  } else {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  }
  return payload;
}

/**
 * Emit structured error output and exit with a non-zero code (unless `extra.noExit` is true for tests).
 * @param {string} code
 * @param {string} message
 * @param {string} [suggestedFix]
 * @param {Record<string, any>} [extra]
 * @param {boolean} [isJson]
 * @param {number} [exitCode]
 */
export function failResult(code, message, suggestedFix = '', extra = {}, isJson = false, exitCode = 1) {
  const { noExit, ...restExtra } = extra ?? {};
  const payload = {
    ok: false,
    error: {
      code: String(code || 'ERR_UNKNOWN'),
      message: String(message || 'Unknown error'),
      ...(suggestedFix ? { suggestedFix: String(suggestedFix) } : {}),
      ...restExtra,
    },
  };
  if (isJson) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  } else {
    const lines = [`[ERROR ${payload.error.code}] ${payload.error.message}`];
    if (suggestedFix) lines.push(`  Suggested fix: ${suggestedFix}`);
    process.stderr.write(`${lines.join('\n')}\n`);
  }
  if (!noExit) {
    process.exit(exitCode || 1);
  }
  return payload;
}
