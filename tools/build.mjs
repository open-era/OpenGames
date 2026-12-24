/**
 * Production & dev single-file HTML5 bundler (`games/<slug>/dist/index.html`) powered by esbuild.
 * Supports `--dev`, `--split`, `--out`, `--all`, inline CSS `url(...)` base64 embedding,
 * and optional `build.data` progressive `<script type="application/octet-stream">` blocks + `<head>` byte-offset manifest.
 *
 * Usage:
 *   node tools/build.mjs [<slug>|--all] [--dev] [--split] [--out dist/index.html] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';
import {
  ROOT,
  GAMES_DIR,
  listGames,
  resolveGame,
  readGameJson,
  parseArgs,
  emitResult,
  failResult,
  isMainModule,
} from './lib/cli.mjs';
import { MIME_TYPES } from './lib/static-server.mjs';
import { buildCatalog } from './catalog.mjs';
import {
  buildOpenVfxScriptsHtml,
  hasRemoteOpenVfx,
  openvfxGlobalShimPlugin,
} from './lib/build-openvfx.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineCssUrls(cssText, cssDir) {
  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (full, _q, rawRef) => {
    const ref = rawRef.trim();
    if (/^(?:data:|https?:|blob:|#)/i.test(ref)) return full;
    const cleanRef = ref.split('?')[0].split('#')[0];
    const abs = path.resolve(cssDir, cleanRef);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return full;
    const ext = path.extname(abs).toLowerCase();
    const mime = (MIME_TYPES[ext] || 'application/octet-stream').split(';')[0];
    const b64 = fs.readFileSync(abs).toString('base64');
    return `url("data:${mime};base64,${b64}")`;
  });
}

function collectCssBlocks(dir, meta, bundledCss) {
  const cssParts = [];
  const candidates = [];
  if (Array.isArray(meta?.build?.css)) {
    for (const c of meta.build.css) candidates.push(path.join(dir, c));
  } else {
    candidates.push(path.join(dir, 'src', 'style.css'), path.join(dir, 'style.css'));
  }
  const seen = new Set();
  for (const file of candidates) {
    const norm = path.resolve(file);
    if (seen.has(norm) || !fs.existsSync(norm)) continue;
    seen.add(norm);
    cssParts.push(inlineCssUrls(fs.readFileSync(norm, 'utf8'), path.dirname(norm)));
  }
  if (bundledCss) cssParts.push(bundledCss);
  return cssParts.join('\n');
}

function normalizeDataItems(metaBuildData) {
  if (!metaBuildData) return [];
  if (Array.isArray(metaBuildData)) {
    return metaBuildData
      .filter((x) => x && typeof x.id === 'string' && typeof x.file === 'string')
      .map((x) => ({ id: x.id, file: x.file, mime: x.mime }));
  }
  if (typeof metaBuildData === 'object') {
    return Object.entries(metaBuildData)
      .filter(([, v]) => typeof v === 'string')
      .map(([id, file]) => ({ id, file, mime: undefined }));
  }
  return [];
}

function buildProgressiveDataBlocks(dir, meta) {
  const items = normalizeDataItems(meta?.build?.data);
  if (items.length === 0) return { blocksHtml: '', descriptors: [] };

  const blocks = [];
  const descriptors = [];
  for (const item of items) {
    const abs = path.resolve(dir, item.file);
    if (!fs.existsSync(abs)) {
      const err = new Error(`build.data file not found: ${item.file}`);
      err.code = 'MISSING_BUILD_DATA_FILE';
      throw err;
    }
    const rawBuf = fs.readFileSync(abs);
    const isGz = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
    const baseExt = item.file.toLowerCase().endsWith('.gz')
      ? path.extname(item.file.slice(0, -3)).toLowerCase()
      : path.extname(item.file).toLowerCase();
    const mime = item.mime || (MIME_TYPES[baseExt] || 'application/octet-stream').split(';')[0];
    const b64 = rawBuf.toString('base64');
    const encoding = isGz ? 'gzip' : 'raw';
    const markerStart = `<!--og-data-start:${item.id}-->`;
    const markerEnd = `<!--og-data-end:${item.id}-->`;
    blocks.push(
      `${markerStart}<script type="application/octet-stream" id="${escapeHtml(item.id)}" data-mime="${escapeHtml(mime)}" data-encoding="${encoding}" data-bytes="${rawBuf.length}">${b64}</script>${markerEnd}`,
    );
    descriptors.push({ id: item.id, mime, encoding, rawBytes: rawBuf.length, encodedBytes: b64.length, markerStart, markerEnd });
  }
  return { blocksHtml: blocks.join('\n'), descriptors };
}

function injectFixedOffsetManifest(htmlWithPlaceholder, placeholder, descriptors) {
  if (descriptors.length === 0) return htmlWithPlaceholder;
  const buf = Buffer.from(htmlWithPlaceholder, 'utf8');
  const entries = descriptors.map((d) => {
    const sIdx = buf.indexOf(d.markerStart);
    const eIdx = buf.indexOf(d.markerEnd);
    const payloadStart = sIdx !== -1 ? sIdx + Buffer.byteLength(d.markerStart, 'utf8') : -1;
    const payloadEnd = eIdx !== -1 ? eIdx : -1;
    return {
      id: d.id,
      mime: d.mime,
      encoding: d.encoding,
      rawBytes: d.rawBytes,
      byteOffset: payloadStart,
      byteLength: payloadStart >= 0 && payloadEnd >= payloadStart ? payloadEnd - payloadStart : d.encodedBytes,
    };
  });
  const json = JSON.stringify({ version: 1, assets: entries });
  const targetLen = Buffer.byteLength(placeholder, 'utf8');
  if (Buffer.byteLength(json, 'utf8') > targetLen) {
    throw new Error('Progressive data manifest exceeded reserved header width.');
  }
  const padded = json + ' '.repeat(targetLen - Buffer.byteLength(json, 'utf8'));
  return htmlWithPlaceholder.replace(placeholder, () => padded);
}

function defaultHtmlShell(title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
  <title>${escapeHtml(title)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      overflow: hidden; background: #060913; color: #f8fafc;
      touch-action: none; user-select: none; -webkit-user-select: none;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    canvas { display: block; }
  </style>
</head>
<body>
</body>
</html>`;
}

/**
 * Build `games/<slug>` into `dist/index.html` (or custom `opts.out`).
 * @param {string} slug
 * @param {{ dev?: boolean, split?: boolean, cdn?: boolean, preferSlimRuntime?: boolean, out?: string, updateCatalog?: boolean, vfxCacheDir?: string, vfxFetchImpl?: typeof fetch }} [opts]
 */
export async function buildGame(slug, opts = {}) {
  const gamesDir = opts.gamesDir ? path.resolve(ROOT, String(opts.gamesDir)) : GAMES_DIR;
  const canonical = resolveGame(slug, gamesDir);
  const dir = path.join(gamesDir, canonical);
  const meta = readGameJson(canonical, gamesDir) ?? { id: canonical, title: canonical };
  const dev = Boolean(opts.dev);
  const split = Boolean(opts.split);
  const relOut = opts.out ? String(opts.out) : path.join('dist', 'index.html');
  const outFile = path.isAbsolute(relOut) ? relOut : path.join(dir, relOut);
  const outDir = path.dirname(outFile);

  const entryRel = meta?.build?.entry || 'src/main.ts';
  const entryFile = path.join(dir, entryRel);
  if (!fs.existsSync(entryFile)) {
    const err = new Error(`Entrypoint not found: games/${canonical}/${entryRel}`);
    err.code = 'MISSING_ENTRYPOINT';
    err.suggestedFix = `Create games/${canonical}/src/main.ts calling startGame(cartridge).`;
    throw err;
  }

  const assetMode = split ? 'file' : 'dataurl';
  const loaders = {
    '.glsl': 'text', '.wgsl': 'text', '.vert': 'text', '.frag': 'text', '.svg': 'text',
    '.png': assetMode, '.jpg': assetMode, '.jpeg': assetMode, '.webp': assetMode, '.gif': assetMode,
    '.ogg': assetMode, '.mp3': assetMode, '.wav': assetMode, '.glb': assetMode,
    '.woff2': assetMode, '.woff': assetMode, '.ttf': assetMode, '.avif': assetMode,
  };

  const hasRemoteVfx = hasRemoteOpenVfx(meta);
  fs.mkdirSync(outDir, { recursive: true });
  const esRes = await esbuild.build({
    entryPoints: [entryFile],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: !dev,
    sourcemap: false,
    legalComments: 'none',
    // Preserve the engine and OpenVFX license notice in both export modes.
    banner: { js: `/*! Copyright (c) 2026 OpenGames Contributors\n${fs.readFileSync(path.join(ROOT, 'engine/vfx/LICENSE'), 'utf8').trim()}\n*/` },
    tsconfig: path.join(ROOT, 'tsconfig.base.json'),
    nodePaths: [path.join(ROOT, 'node_modules')],
    plugins: hasRemoteVfx ? [openvfxGlobalShimPlugin()] : [],
    outdir: outDir,
    entryNames: 'bundle',
    assetNames: 'assets/[name]-[hash]',
    write: split,
    logLevel: 'silent',
    loader: loaders,
  });

  let jsCode = '';
  let bundledCss = '';
  if (split) {
    const jsPath = path.join(outDir, 'bundle.js');
    if (fs.existsSync(jsPath)) jsCode = fs.readFileSync(jsPath, 'utf8');
    const cssPath = path.join(outDir, 'bundle.css');
    if (fs.existsSync(cssPath)) bundledCss = fs.readFileSync(cssPath, 'utf8');
  } else {
    for (const f of esRes.outputFiles ?? []) {
      if (f.path.endsWith('.js')) jsCode = f.text;
      else if (f.path.endsWith('.css')) bundledCss += f.text;
    }
  }

  // Escape `</script` inside inline JavaScript so it can never prematurely close the `<script>` tag
  const safeInlineJs = jsCode.replace(/<\/script/gi, '<\\/script');
  const extraCss = collectCssBlocks(dir, meta, split ? '' : bundledCss);

  const customHtmlPath = path.join(dir, meta?.build?.html || 'index.html');
  let html = fs.existsSync(customHtmlPath) ? fs.readFileSync(customHtmlPath, 'utf8') : defaultHtmlShell(meta.title || canonical);

  if (fs.existsSync(customHtmlPath)) {
    const entryBase = path.basename(entryRel).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const entryScriptRe = new RegExp(`<script\\b[^>]*\\bsrc=["'][^"']*(?:${entryBase}|main\\.[tj]s)["'][^>]*>\\s*<\\/script>`, 'gi');
    html = html.replace(entryScriptRe, '');
    html = html.replace(/<link\b[^>]*\brel=["']stylesheet["'][^>]*>/gi, (tag) => {
      const hrefMatch = /\bhref=["']([^"']+)["']/i.exec(tag);
      if (!hrefMatch || /^(?:https?:|\/\/)/i.test(hrefMatch[1])) return '';
      const absCss = path.resolve(path.dirname(customHtmlPath), hrefMatch[1]);
      if (!fs.existsSync(absCss)) return '';
      return `<style>\n${inlineCssUrls(fs.readFileSync(absCss, 'utf8'), path.dirname(absCss))}\n</style>`;
    });
  }

  const { blocksHtml, descriptors } = buildProgressiveDataBlocks(dir, meta);
  const estManifestLen = descriptors.reduce((acc, d) => acc + d.id.length + d.mime.length + 140, 128);
  const reserveBytes = Math.max(512, estManifestLen + 256);
  const placeholder = `__OG_MANIFEST_${'X'.repeat(reserveBytes)}__`;

  const headInjections = [];
  if (split && bundledCss) headInjections.push('<link rel="stylesheet" href="./bundle.css" />');
  if (extraCss.trim()) headInjections.push(`<style>\n${extraCss}\n</style>`);
  if (descriptors.length > 0) headInjections.push(`<script id="opengames-data-manifest" type="application/json">${placeholder}</script>`);
  if (headInjections.length > 0) {
    html = html.includes('</head>')
      ? html.replace('</head>', () => `  ${headInjections.join('\n  ')}\n</head>`)
      : `${headInjections.join('\n')}\n${html}`;
  }

  const vfxBundle = await buildOpenVfxScriptsHtml(meta, {
    cdn: Boolean(opts.cdn),
    preferSlimRuntime: opts.preferSlimRuntime,
    vfxCacheDir: opts.vfxCacheDir,
    vfxFetchImpl: opts.vfxFetchImpl,
  });
  const scriptTag = split ? '<script src="./bundle.js"></script>' : `<script>\n${safeInlineJs}\n</script>`;
  const bodyInjection = [blocksHtml, vfxBundle.html, scriptTag].filter(Boolean).join('\n');
  html = html.includes('</body>')
    ? html.replace('</body>', () => `${bodyInjection}\n</body>`)
    : `${html}\n${bodyInjection}`;

  html = injectFixedOffsetManifest(html, placeholder, descriptors);
  fs.writeFileSync(outFile, html, 'utf8');

  const outBuf = Buffer.from(html, 'utf8');
  const bytes = outBuf.length;
  const gzipBytes = zlib.gzipSync(outBuf, { level: 9 }).length;

  if (opts.updateCatalog !== false) {
    try { buildCatalog({ write: true }); } catch { /* ignore catalog refresh errors during partial builds */ }
  }

  return {
    slug: canonical,
    mode: split ? 'split' : 'single',
    dev,
    outFile: path.relative(ROOT, outFile).replace(/\\/g, '/'),
    bytes,
    kb: +(bytes / 1024).toFixed(2),
    gzipKb: +(gzipBytes / 1024).toFixed(2),
    embeddedDataBlocks: descriptors.length,
  };
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  if (!args.all && !args._[0]) {
    failResult('MISSING_TARGET', 'Usage: node tools/build.mjs [<slug>|--all] [--dev] [--split] [--out dist/index.html] [--json]', 'Pass a game <slug> or --all.', {}, isJson);
  }
  try {
    const preferSlimRuntime = args['full-runtime'] ? false : (args.slim ? true : undefined);
    if (args.all) {
      const slugs = listGames();
      const builds = [];
      for (const s of slugs) {
        builds.push(await buildGame(s, {
          dev: Boolean(args.dev),
          split: Boolean(args.split),
          cdn: Boolean(args.cdn),
          preferSlimRuntime,
          updateCatalog: false,
        }));
      }
      try { buildCatalog({ write: true }); } catch { /* ignore */ }
      emitResult({ count: builds.length, builds }, isJson, (d) =>
        `[build] Built ${d.count} game(s): ${d.builds.map((b) => `${b.slug} (${b.kb} KB)`).join(', ') || 'none'}`);
      return;
    }
    const res = await buildGame(args._[0], {
      dev: Boolean(args.dev),
      split: Boolean(args.split),
      cdn: Boolean(args.cdn),
      preferSlimRuntime,
      out: typeof args.out === 'string' ? args.out : undefined,
    });
    emitResult(res, isJson, (d) => `[build] ${d.slug} -> ${d.outFile} (${d.kb} KB, ${d.gzipKb} KB gzip)`);
  } catch (err) {
    failResult(err?.code || 'BUILD_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) {
  main();
}
