#!/usr/bin/env node
/**
 * OpenGames Single-File Offline HTML Packer (`tools/pack.mjs`).
 *
 * Joins `assets.js`, `vfx.js`, and `game.js` (plus optional `style.css` / `index.html` shell)
 * into ONE offline HTML file with `</script>`, `<!--`, and `<script` safely escaped and
 * zero external `<script src>` / `<link>` requests remaining.
 *
 * Usage:
 *   node tools/pack.mjs <dir> [--out <path>] [--title <title>] [--js <a.js,b.js,...>]
 *     [--css <style.css>] [--canvas <id>] [--json] [-h|--help]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, toRelPath, parseArgs, emitResult, failResult, codedError, isMainModule,
} from './lib/cli.mjs';

const DEFAULT_JS_ORDER = ['assets.js', 'vfx.js', 'game.js'];

/**
 * Safely escape `</script`, `<!--`, and `<script` inside inline `<script>` JS code
 * without breaking valid JavaScript expressions (e.g. `while (n --> 0)` or `a < !--b`).
 * Uses a fast native pre-check so multi-megabyte base64 bundles with no tags pass in <2 ms.
 * @param {string} code
 * @returns {string}
 */
export function escapeInlineScript(code) {
  const src = String(code ?? '');
  if (!/<\/script|<!--|<script/i.test(src)) return src;

  let out = '';
  let lastFlush = 0;
  const len = src.length;
  /** @type {'code' | 'sq' | 'dq' | 'tmpl' | 'line' | 'block'} */
  let state = 'code';
  /** @type {number[]} */
  const tmplBraceStack = [];

  const flush = (end) => {
    if (end > lastFlush) out += src.slice(lastFlush, end);
  };

  const matchCI = (pos, needle) => {
    if (pos + needle.length > len) return false;
    return src.slice(pos, pos + needle.length).toLowerCase() === needle;
  };

  for (let i = 0; i < len; i++) {
    const ch = src[i];
    const next = i + 1 < len ? src[i + 1] : '';

    if (state === 'code') {
      if (ch === '\'') { state = 'sq'; continue; }
      if (ch === '"') { state = 'dq'; continue; }
      if (ch === '`') { state = 'tmpl'; continue; }
      if (ch === '/' && next === '/') { state = 'line'; i++; continue; }
      if (ch === '/' && next === '*') { state = 'block'; i++; continue; }
      if (ch === '{' && tmplBraceStack.length > 0) {
        tmplBraceStack[tmplBraceStack.length - 1]++;
        continue;
      }
      if (ch === '}' && tmplBraceStack.length > 0) {
        if (tmplBraceStack[tmplBraceStack.length - 1] === 0) {
          tmplBraceStack.pop();
          state = 'tmpl';
        } else {
          tmplBraceStack[tmplBraceStack.length - 1]--;
        }
        continue;
      }
      if (ch === '<' && matchCI(i, '</script')) {
        flush(i);
        out += '<\\/' + src.slice(i + 2, i + 8);
        i += 7;
        lastFlush = i + 1;
      }
      continue;
    }

    if (state === 'sq' || state === 'dq') {
      if (ch === '\\') { i++; continue; }
      if ((state === 'sq' && ch === '\'') || (state === 'dq' && ch === '"')) {
        state = 'code';
        continue;
      }
      if (ch === '<') {
        if (matchCI(i, '</script')) {
          flush(i);
          out += '<\\/' + src.slice(i + 2, i + 8);
          i += 7;
          lastFlush = i + 1;
        } else if (src.startsWith('<!--', i)) {
          flush(i);
          out += '\\x3c!--';
          i += 3;
          lastFlush = i + 1;
        } else if (matchCI(i, '<script')) {
          flush(i);
          out += '\\x3c' + src.slice(i + 1, i + 7);
          i += 6;
          lastFlush = i + 1;
        }
      }
      continue;
    }

    if (state === 'tmpl') {
      if (ch === '\\') { i++; continue; }
      if (ch === '`') { state = 'code'; continue; }
      if (ch === '$' && next === '{') {
        tmplBraceStack.push(0);
        state = 'code';
        i++;
        continue;
      }
      if (ch === '<') {
        if (matchCI(i, '</script')) {
          flush(i);
          out += '<\\/' + src.slice(i + 2, i + 8);
          i += 7;
          lastFlush = i + 1;
        } else if (src.startsWith('<!--', i)) {
          flush(i);
          out += '\\x3c!--';
          i += 3;
          lastFlush = i + 1;
        } else if (matchCI(i, '<script')) {
          flush(i);
          out += '\\x3c' + src.slice(i + 1, i + 7);
          i += 6;
          lastFlush = i + 1;
        }
      }
      continue;
    }

    if (state === 'line') {
      if (ch === '\n' || ch === '\r') { state = 'code'; continue; }
      if (ch === '<') {
        if (matchCI(i, '</script')) {
          flush(i);
          out += '<\\/' + src.slice(i + 2, i + 8);
          i += 7;
          lastFlush = i + 1;
        } else if (src.startsWith('<!--', i)) {
          flush(i);
          out += '< !--';
          i += 3;
          lastFlush = i + 1;
        } else if (matchCI(i, '<script')) {
          flush(i);
          out += '< ' + src.slice(i + 1, i + 7);
          i += 6;
          lastFlush = i + 1;
        }
      }
      continue;
    }

    if (state === 'block') {
      if (ch === '*' && next === '/') { state = 'code'; i++; continue; }
      if (ch === '<') {
        if (matchCI(i, '</script')) {
          flush(i);
          out += '<\\/' + src.slice(i + 2, i + 8);
          i += 7;
          lastFlush = i + 1;
        } else if (src.startsWith('<!--', i)) {
          flush(i);
          out += '< !--';
          i += 3;
          lastFlush = i + 1;
        } else if (matchCI(i, '<script')) {
          flush(i);
          out += '< ' + src.slice(i + 1, i + 7);
          i += 6;
          lastFlush = i + 1;
        }
      }
    }
  }

  flush(len);
  return out;
}

/**
 * Safely escape `</style` inside inline `<style>` CSS blocks.
 * @param {string} css
 * @returns {string}
 */
export function escapeInlineStyle(css) {
  return String(css ?? '').replace(/<\/(style)/gi, '<\\/$1');
}

function isExternalUrl(ref) {
  return /^(?:https?:|\/\/)/i.test(String(ref || '').trim());
}

function isInlineUri(ref) {
  return /^(?:data:|blob:|mailto:|#)/i.test(String(ref || '').trim());
}

function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function titleFromDir(dirAbs) {
  let base = path.basename(dirAbs);
  if (/^(src|dev|work|dist)$/i.test(base)) base = path.basename(path.dirname(dirAbs)) || base;
  return base
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim() || 'OpenGames';
}

function detectCanvasId(jsTexts) {
  for (const text of jsTexts) {
    const specific = text.match(/(?:canvas|cv|ctx)\b[^;\n]{0,40}getElementById\(\s*['"]([A-Za-z_][\w-]*)['"]\s*\)/);
    if (specific) return specific[1];
    const common = text.match(/getElementById\(\s*['"](c|cv|game|canvas|gameCanvas|screen|stage)['"]\s*\)/);
    if (common) return common[1];
  }
  return 'game';
}

function discoverSources(dirAbs, opts = {}) {
  const relList = [];
  const checkRoot = (base) => {
    const found = [];
    if (opts.js) {
      const explicit = (Array.isArray(opts.js) ? opts.js : String(opts.js).split(','))
        .map((s) => s.trim())
        .filter(Boolean);
      for (const f of explicit) {
        const abs = path.resolve(base, f);
        if (!fs.existsSync(abs)) {
          throw codedError('MISSING_SOURCE', `JS source file not found: ${f}`, `Check paths relative to ${dirAbs}.`);
        }
        found.push(abs);
      }
      return found;
    }
    for (const name of DEFAULT_JS_ORDER) {
      const abs = path.join(base, name);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) found.push(abs);
    }
    if (!found.some((f) => path.basename(f) === 'game.js')) {
      const mainJs = path.join(base, 'main.js');
      if (fs.existsSync(mainJs) && fs.statSync(mainJs).isFile()) found.push(mainJs);
    }
    return found;
  };

  let jsFiles = checkRoot(dirAbs);
  let sourceRoot = dirAbs;
  if (jsFiles.length === 0 && !opts.js) {
    const srcSub = path.join(dirAbs, 'src');
    if (fs.existsSync(srcSub) && fs.statSync(srcSub).isDirectory()) {
      jsFiles = checkRoot(srcSub);
      if (jsFiles.length > 0) sourceRoot = srcSub;
    }
  }

  let cssFile = null;
  if (opts.css) {
    const abs = path.resolve(dirAbs, String(opts.css));
    if (!fs.existsSync(abs)) {
      throw codedError('MISSING_SOURCE', `CSS file not found: ${opts.css}`);
    }
    cssFile = abs;
  } else {
    for (const cand of [path.join(sourceRoot, 'style.css'), path.join(dirAbs, 'style.css')]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        cssFile = cand;
        break;
      }
    }
  }

  if (cssFile) relList.push(path.relative(dirAbs, cssFile).replace(/\\/g, '/'));
  for (const f of jsFiles) relList.push(path.relative(dirAbs, f).replace(/\\/g, '/'));

  return { jsFiles, cssFile, relList };
}

function assertNoExternalRefs(html) {
  const scriptSrcRe = /<script\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let m;
  while ((m = scriptSrcRe.exec(html)) !== null) {
    const ref = m[1] ?? m[2] ?? m[3] ?? '';
    if (!isInlineUri(ref)) {
      throw codedError('EXTERNAL_REF', `Unresolved <script src="${ref}"> remains in packed HTML.`, 'Inline local scripts or remove external script URLs.');
    }
  }
  const linkHrefRe = /<link\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  while ((m = linkHrefRe.exec(html)) !== null) {
    const ref = m[1] ?? m[2] ?? m[3] ?? '';
    if (!isInlineUri(ref)) {
      throw codedError('EXTERNAL_REF', `Unresolved <link href="${ref}"> remains in packed HTML.`, 'Inline local stylesheets or use data: URIs for icons.');
    }
  }
}

/**
 * Pack a game directory into one offline HTML file with all scripts & styles inlined.
 * @param {string} dirArg
 * @param {{ out?: string, title?: string, js?: string | string[], css?: string, canvas?: string, cwd?: string, fallbackRoot?: string }} [opts]
 */
export function packGame(dirArg, opts = {}) {
  if (!dirArg) {
    throw codedError('MISSING_DIR', 'Missing game directory argument.', 'Usage: node tools/pack.mjs <dir> [--out <path>]');
  }
  const cwd = opts.cwd ?? process.cwd();
  const fallbackRoot = opts.fallbackRoot ?? ROOT;
  const cwdAbs = path.resolve(cwd, dirArg);
  const rootAbs = path.isAbsolute(dirArg) ? cwdAbs : path.resolve(fallbackRoot, dirArg);
  const dirAbs = fs.existsSync(cwdAbs)
    ? cwdAbs
    : (rootAbs !== cwdAbs && fs.existsSync(rootAbs) ? rootAbs : null);

  if (!dirAbs || !fs.statSync(dirAbs).isDirectory()) {
    throw codedError('DIR_NOT_FOUND', `Directory not found: ${dirArg}`);
  }

  const outAbs = opts.out
    ? path.resolve(cwd, String(opts.out))
    : path.join(dirAbs, 'dist', 'index.html');

  const relOut = (cwd === ROOT ? toRelPath(outAbs) : path.relative(cwd, outAbs).replace(/\\/g, '/'));
  const relDir = (cwd === ROOT ? toRelPath(dirAbs) : path.relative(cwd, dirAbs).replace(/\\/g, '/') || '.');

  const indexPath = path.join(dirAbs, 'index.html');
  const hasIndex = fs.existsSync(indexPath) && fs.statSync(indexPath).isFile();
  const rawIndex = hasIndex ? fs.readFileSync(indexPath, 'utf8') : '';
  const indexHasExternalTag = hasIndex && (
    /<script\b[^>]*\bsrc\s*=/i.test(rawIndex)
    || /<link\b[^>]*\brel\s*=\s*["']?stylesheet["']?/i.test(rawIndex)
  );
  const indexIsCleanShell = hasIndex && !indexHasExternalTag && !/<script\b/i.test(rawIndex);

  /** @type {string[]} */
  const packedFiles = [];
  let html = '';

  if (indexHasExternalTag && !opts.js) {
    packedFiles.push('index.html');
    html = rawIndex;

    // Inline <link rel="stylesheet" href="...">
    html = html.replace(/<link\b([^>]*?)>/gi, (full, attrs) => {
      const relMatch = attrs.match(/\brel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const hrefMatch = attrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rel = (relMatch?.[1] ?? relMatch?.[2] ?? relMatch?.[3] ?? '').toLowerCase();
      const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? '').trim();
      if (!href || isInlineUri(href)) return full;
      if (isExternalUrl(href)) {
        throw codedError('EXTERNAL_REF', `External <link href="${href}"> is not allowed in offline pack.`, 'Download or inline the asset locally before packing.');
      }
      if (rel === 'stylesheet') {
        const cssAbs = path.resolve(dirAbs, href);
        if (!fs.existsSync(cssAbs)) {
          throw codedError('MISSING_SOURCE', `Referenced stylesheet not found: ${href}`);
        }
        packedFiles.push(path.relative(dirAbs, cssAbs).replace(/\\/g, '/'));
        const css = escapeInlineStyle(fs.readFileSync(cssAbs, 'utf8'));
        return `<style>\n${css}\n</style>`;
      }
      return full;
    });

    // Inline <script ... src="..."></script>
    html = html.replace(/<script\b([^>]*?)\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*?)>\s*<\/script>/gi, (full, before, q1, q2, q3, after) => {
      const srcRef = (q1 ?? q2 ?? q3 ?? '').trim();
      if (isExternalUrl(srcRef)) {
        throw codedError('EXTERNAL_REF', `External <script src="${srcRef}"> is not allowed in offline pack.`, 'Inline the script locally before packing.');
      }
      if (isInlineUri(srcRef)) return full;
      const jsAbs = path.resolve(dirAbs, srcRef);
      if (!fs.existsSync(jsAbs)) {
        throw codedError('MISSING_SOURCE', `Referenced script not found: ${srcRef}`);
      }
      packedFiles.push(path.relative(dirAbs, jsAbs).replace(/\\/g, '/'));
      const code = escapeInlineScript(fs.readFileSync(jsAbs, 'utf8'));
      const keepAttrs = `${before} ${after}`
        .replace(/\b(?:defer|async)\b(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      const openTag = keepAttrs ? `<script ${keepAttrs}>` : '<script>';
      return `${openTag}\n${code}\n</script>`;
    });
  } else {
    const { jsFiles, cssFile, relList } = discoverSources(dirAbs, opts);
    if (jsFiles.length === 0) {
      throw codedError(
        'NO_SOURCES',
        `No game JS files (assets.js, vfx.js, game.js) or <script src> tags found in ${dirAbs}.`,
        'Place assets.js / vfx.js / game.js in <dir> (or <dir>/src/), or pass --js a.js,b.js.',
      );
    }

    const cssText = cssFile ? escapeInlineStyle(fs.readFileSync(cssFile, 'utf8')) : '';
    const jsTexts = jsFiles.map((f) => fs.readFileSync(f, 'utf8'));
    const scriptBlocks = jsTexts.map((src) => `<script>\n${escapeInlineScript(src)}\n</script>`).join('\n');

    if (indexIsCleanShell) {
      packedFiles.push('index.html', ...relList);
      let injectedStyle = false;
      let injectedScripts = false;
      html = rawIndex.replace(/<\/head>|<\/body>/gi, (m) => {
        const lower = m.toLowerCase();
        if (!injectedStyle && cssText && lower === '</head>') {
          injectedStyle = true;
          return `<style>\n${cssText}\n</style>\n${m}`;
        }
        if (!injectedScripts && lower === '</body>') {
          injectedScripts = true;
          return `${scriptBlocks}\n${m}`;
        }
        return m;
      });
      if (cssText && !injectedStyle) {
        html = `<style>\n${cssText}\n</style>\n${html}`;
      }
      if (!injectedScripts) {
        html = `${html}\n${scriptBlocks}\n`;
      }
    } else {
      packedFiles.push(...relList);
      const title = escapeHtmlAttr(opts.title ? String(opts.title) : titleFromDir(dirAbs));
      const canvasId = escapeHtmlAttr(opts.canvas ? String(opts.canvas) : detectCanvasId(jsTexts));
      const baseCss = 'html,body{margin:0;height:100%;background:#0a0b1c;overflow:hidden;user-select:none}body{display:flex;align-items:center;justify-content:center}canvas{display:block}';
      const styleBlock = cssText ? `${baseCss}\n${cssText}` : baseCss;
      html = [
        '<!doctype html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        `<title>${title}</title>`,
        '<link rel="icon" href="data:,">',
        `<style>${styleBlock}</style>`,
        '</head>',
        '<body>',
        `<canvas id="${canvasId}" width="1280" height="720"></canvas>`,
        scriptBlocks,
        '</body>',
        '</html>',
        '',
      ].join('\n');
    }
  }

  assertNoExternalRefs(html);

  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, html, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');

  return {
    ok: true,
    dir: relDir,
    out: relOut,
    bytes,
    mb: +(bytes / (1024 * 1024)).toFixed(2),
    files: packedFiles,
  };
}

const HELP_TEXT = [
  'OpenGames offline HTML packer (tools/pack.mjs)',
  'Joins assets.js, vfx.js, game.js (and optional style.css / index.html shell)',
  'into one self-contained offline HTML file with </script> safely escaped.',
  '',
  'Usage:',
  '  node tools/pack.mjs <dir> [options]',
  '',
  'Options:',
  '  --out <path>    Output HTML file (default: <dir>/dist/index.html)',
  '  --title <text>  Document <title> when generating an HTML shell',
  '  --js <list>     Comma-separated JS files in load order (default: assets.js,vfx.js,game.js)',
  '  --css <file>    Stylesheet to inline (default: style.css if present)',
  '  --canvas <id>   Canvas id when generating a shell (default: auto-detected or "game")',
  '  --json          Emit pure JSON to stdout (1-line summary otherwise)',
  '  -h, --help      Show this help and exit 0',
  '',
  'Layout detection:',
  '  1) If <dir>/index.html has local <script src> or <link rel="stylesheet">, inlines them.',
  '  2) Otherwise discovers assets.js, vfx.js, game.js (in <dir> or <dir>/src/) and wraps',
  '     them in a clean 1280x720 HTML5 canvas shell. Fails on external http(s) refs.',
  '',
  'Exports: packGame, escapeInlineScript, escapeInlineStyle.',
  '',
].join('\n');

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const dirArg = args._[0];
  if (!dirArg || args.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }
  try {
    const res = packGame(dirArg, {
      out: typeof args.out === 'string' ? args.out : undefined,
      title: typeof args.title === 'string' ? args.title : undefined,
      js: typeof args.js === 'string' ? args.js : undefined,
      css: typeof args.css === 'string' ? args.css : undefined,
      canvas: typeof args.canvas === 'string' ? args.canvas : undefined,
    });
    emitResult(res, isJson, (d) =>
      `[pack] Packed ${d.files.length} file(s) (${d.files.join(', ')}) -> ${d.out} (${formatBytes(d.bytes)}, ${d.bytes} bytes)`,
    );
  } catch (err) {
    failResult(err?.code || 'PACK_ERROR', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  main();
  process.exit(0);
}
