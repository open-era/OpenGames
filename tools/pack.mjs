/**
 * Multi-target distribution packager (`packages-out/<slug>/<target>/` or `--out <custom-dir>`).
 * Targets: `single`, `itch`, `pages`, `pwa`, `portal` (or `all`).
 * Pre-validates portal `meta.json`, generates pure-Node `.zip` bundles for `itch`/`portal`,
 * and enforces zero `.ts`/`.map` source leakage.
 *
 * Usage:
 *   node tools/pack.mjs <slug> [--target all|single|itch|pages|pwa|portal] [--out <custom-dir>] [--allow-prototype] [--json]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  ROOT, GAMES_DIR, resolveGame, codedError, toRelPath, walkFiles,
  parseArgs, emitResult, failResult, isMainModule,
} from './lib/cli.mjs';
import { validatePortalMeta } from './lib/game-schema.mjs';

export const PACK_TARGETS = Object.freeze(['single', 'itch', 'pages', 'pwa', 'portal']);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Pure-Node ZIP archive writer (`DEFLATE`, zero external dependencies). */
export function writeZipArchive(entries, outZipPath) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHdr.writeUInt16LE(8, 8); // DEFLATE
    localHdr.writeUInt16LE(0, 10);
    localHdr.writeUInt16LE(0x5821, 12); // fixed deterministic DOS date
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(raw.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0x0800, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0x5821, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(raw.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt32LE(offset, 42);

    localParts.push(localHdr, nameBuf, compressed);
    centralParts.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  const full = Buffer.concat([...localParts, centralBuf, eocd]);
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  fs.writeFileSync(outZipPath, full);
  return full.length;
}

function verifyNoSourceLeakage(targetDir) {
  const leaks = [];
  for (const full of walkFiles(targetDir)) {
    const name = path.basename(full);
    if (/\.(?:ts|tsx|mts|cts|map)$/i.test(name)) {
      leaks.push(`Forbidden source/sourcemap file in package: ${name}`);
    } else if (/\.(?:html|js|mjs|css)$/i.test(name) && /\/\/[#@]\s*sourceMappingURL=/i.test(fs.readFileSync(full, 'utf8'))) {
      leaks.push(`Source map directive leaked inside ${name}`);
    }
  }
  if (leaks.length > 0) throw codedError('SOURCE_LEAKAGE_DETECTED', leaks.join('; '));
}

function buildPwaAssets(meta, html) {
  const hash = crypto.createHash('sha256').update(html).digest('hex').slice(0, 10);
  const cachePrefix = `og-${meta.id}-`;
  const manifest = {
    name: meta.title,
    short_name: meta.title.slice(0, 16),
    description: meta.description,
    start_url: './index.html',
    display: 'fullscreen',
    background_color: '#060913',
    theme_color: '#0f172a',
    icons: [{ src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
  };
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="48" fill="#0f172a"/><circle cx="128" cy="128" r="76" fill="none" stroke="#38bdf8" stroke-width="14"/><polygon points="108,88 168,128 108,168" fill="#38bdf8"/></svg>`;
  const swJs = `const CACHE = '${cachePrefix}${hash}';
const PREFIX = '${cachePrefix}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => { e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))); });
`;
  const pwaHead = `<link rel="manifest" href="./manifest.webmanifest" />\n  <link rel="icon" href="./icon.svg" type="image/svg+xml" />\n  <link rel="apple-touch-icon" href="./icon.svg" />`;
  const pwaSwReg = `<script>if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));}</script>`;
  const pwaHtml = html
    .replace(/<\/head>/i, () => `  ${pwaHead}\n</head>`)
    .replace(/<\/body>/i, () => `${pwaSwReg}\n</body>`);
  return { manifest, iconSvg, swJs, pwaHtml };
}

export async function packGame(slugOrPath, opts = {}) {
  const gamesDir = opts.gamesDir ? path.resolve(ROOT, String(opts.gamesDir)) : GAMES_DIR;
  let canonical;
  let gameDir;
  let distPath;

  const directAbs = path.resolve(ROOT, slugOrPath);
  if (fs.existsSync(directAbs)) {
    if (fs.statSync(directAbs).isFile()) {
      distPath = directAbs;
      gameDir = path.dirname(directAbs);
      canonical = path.basename(path.dirname(directAbs)) === 'dist'
        ? path.basename(path.dirname(path.dirname(directAbs)))
        : path.basename(gameDir);
    } else {
      gameDir = directAbs;
      canonical = path.basename(directAbs);
      distPath = fs.existsSync(path.join(gameDir, 'dist', 'index.html'))
        ? path.join(gameDir, 'dist', 'index.html')
        : path.join(gameDir, 'index.html');
    }
  } else {
    canonical = resolveGame(slugOrPath, gamesDir);
    gameDir = path.join(gamesDir, canonical);
    distPath = fs.existsSync(path.join(gameDir, 'dist', 'index.html'))
      ? path.join(gameDir, 'dist', 'index.html')
      : path.join(gameDir, 'index.html');
  }

  if (!fs.existsSync(distPath)) {
    throw codedError('MISSING_DIST_HTML', `Missing built HTML bundle at ${distPath}`, 'Build dist/index.html (or index.html) first.');
  }

  const metaPath = path.join(gameDir, 'game.json');
  const meta = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    : { id: canonical, title: canonical, description: `${canonical} — HTML5 browser game.` };

  const reqTarget = String(opts.target || 'single').toLowerCase();
  const targets = reqTarget === 'all' ? [...PACK_TARGETS] : reqTarget.split(',').map((s) => s.trim()).filter(Boolean);
  for (const t of targets) {
    if (!PACK_TARGETS.includes(t)) {
      throw codedError('INVALID_PACK_TARGET', `Unknown pack target "${t}". Allowed: all, ${PACK_TARGETS.join(', ')}`);
    }
  }

  const distHtml = fs.readFileSync(distPath, 'utf8');
  const thumbFile = path.join(gameDir, 'thumb.jpg');
  const thumbBuf = fs.existsSync(thumbFile) ? fs.readFileSync(thumbFile) : null;

  const customOut = opts.out ? path.resolve(ROOT, String(opts.out)) : null;
  const singleCustomDir = customOut && targets.length === 1;
  const packages = [];

  const emitTargetFiles = (outDir, entries, zipFile = '') => {
    for (const e of entries) fs.writeFileSync(path.join(outDir, e.name), e.data);
    if (zipFile) {
      writeZipArchive(
        entries.map((e) => ({ name: e.name, data: Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8') })),
        path.join(outDir, zipFile),
      );
    }
  };

  for (const target of targets) {
    const outDir = singleCustomDir
      ? customOut
      : path.join(customOut ?? path.join(ROOT, 'packages-out', canonical), target);
    if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    if (target === 'single') {
      emitTargetFiles(outDir, [{ name: 'index.html', data: distHtml }]);
    } else if (target === 'itch') {
      emitTargetFiles(
        outDir,
        [{ name: 'index.html', data: distHtml }, ...(thumbBuf ? [{ name: 'thumb.jpg', data: thumbBuf }] : [])],
        `${canonical}-itch.zip`,
      );
    } else if (target === 'pages') {
      emitTargetFiles(outDir, [
        { name: 'index.html', data: distHtml },
        { name: '404.html', data: distHtml },
        { name: '.nojekyll', data: '' },
        ...(thumbBuf ? [{ name: 'thumb.jpg', data: thumbBuf }] : []),
      ]);
    } else if (target === 'pwa') {
      const pwa = buildPwaAssets(meta, distHtml);
      emitTargetFiles(
        outDir,
        [
          { name: 'index.html', data: pwa.pwaHtml },
          { name: 'manifest.webmanifest', data: `${JSON.stringify(pwa.manifest, null, 2)}\n` },
          { name: 'sw.js', data: pwa.swJs },
          { name: 'icon.svg', data: pwa.iconSvg },
        ],
        `${canonical}-pwa.zip`,
      );
    } else if (target === 'portal') {
      const portalMeta = {
        id: meta.id, title: meta.title, ...(meta.subtitle ? { subtitle: meta.subtitle } : {}),
        genre: meta.genre, mode: meta.mode, description: meta.description,
        howToPlay: meta.howToPlay, controls: meta.controls, inputs: meta.inputs, languages: meta.languages,
        entry: 'index.html', ...(thumbBuf ? { thumbnail: 'thumb.jpg' } : {}),
      };
      const portalCheck = validatePortalMeta(portalMeta);
      if (!portalCheck.valid) {
        throw codedError(
          'PORTAL_META_INVALID',
          `Portal meta.json validation failed: ${portalCheck.errors.join(' ')}`,
          'Ensure game.json description is 80-500 chars (<=60 words), howToPlay has 2-5 steps (20-200 chars), and zero URLs/emails appear in text fields.',
        );
      }
      emitTargetFiles(
        outDir,
        [
          { name: 'index.html', data: distHtml },
          { name: 'meta.json', data: `${JSON.stringify(portalMeta, null, 2)}\n` },
          ...(thumbBuf ? [{ name: 'thumb.jpg', data: thumbBuf }] : []),
        ],
        `${canonical}-portal.zip`,
      );
    }

    verifyNoSourceLeakage(outDir);
    const relOut = toRelPath(outDir);
    packages.push({ target, dir: relOut.startsWith('..') ? outDir : relOut, files: fs.readdirSync(outDir) });
  }

  return { slug: canonical, count: packages.length, packages };
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);
  const slug = args._[0];
  if (!slug) {
    failResult('MISSING_SLUG', 'Usage: node tools/pack.mjs <slug> [--target all|single|itch|pages|pwa|portal] [--out <custom-dir>] [--allow-prototype] [--json]', 'Pass a game <slug> under games/.', {}, isJson);
  }
  try {
    const res = await packGame(slug, {
      target: typeof args.target === 'string' ? args.target : 'all',
      out: typeof args.out === 'string' ? args.out : undefined,
      allowPrototype: Boolean(args['allow-prototype'] || args.allowPrototype),
      gamesDir: typeof args['games-dir'] === 'string' ? args['games-dir'] : undefined,
    });
    emitResult(res, isJson, (d) =>
      `[pack] ${d.slug}: exported ${d.count} package(s) -> ${d.packages.map((p) => `${p.target} (${p.dir})`).join(', ')}`);
  } catch (err) {
    failResult(err?.code || 'PACK_FAILED', err?.message || String(err), err?.suggestedFix || '', {}, isJson);
  }
}

if (isMainModule(import.meta.url)) main();
