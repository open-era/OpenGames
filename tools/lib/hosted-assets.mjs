// Support OpenAssets without a sibling checkout. Remote input is JSON and verified asset data only.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from './cli.mjs';
import { readBytes, readJson } from './companion-fetch.mjs';

const SITE = 'https://openvfx.ai/assets';
const LEGACY_SITE = 'https://openassets.antgames.ai';
const NUMBERS = ['limit', 'max-kb', 'max-triangles', 'min-width', 'max-seconds'];
const KEYWORDS = ['genre', 'type', 'format', 'out'];
const HELP = `OpenAssets • CC0 art, models and audio from ${SITE}/
Note: ${LEGACY_SITE}/ is deprecated and redirects to ${SITE}/.

  node tools/assets.mjs packs [--genre casual] [--type sprite]
  node tools/assets.mjs search <words> [--limit 10] [--format png] [--transparent]
  node tools/assets.mjs show <pack/item>
  node tools/assets.mjs fetch <pack/item> [...] --out <directory>

Filters include --genre, --type, --max-kb, --max-triangles, --no-draco, --min-width, --max-seconds.
Use --json for machine output, --online for the hosted catalog or ../OpenAssets for offline search.`;

const words = text => String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const matches = (a, b) => words(a).join('') === words(b).join('');
const digest = data => createHash('sha256').update(data).digest('hex');

function rank(asset, tokens) {
  const fields = [asset.name, asset.tags.join(' '), [asset.genre, asset.type, asset.format, asset.id].join(' '),
    asset.description].map(words);
  let score = matches(tokens.join(' '), asset.name) ? 30 : 0;
  for (const token of tokens) {
    const best = Math.max(...fields.map((field, i) => field.includes(token) ? 10 - i * 2 :
      field.some(word => word.startsWith(token)) ? 3 - i : 0));
    if (!best) return -1;
    score += best;
  }
  return score;
}

function search(catalog, query, filters, packs) {
  const tokens = words(query);
  return catalog.assets.filter(asset => {
    if (!packs.has(asset.id.split('/')[0])) return false;
    if (filters.format && !matches(asset.format, filters.format)) return false;
    if (filters.transparent && !asset.alpha) return false;
    if (filters['no-draco'] && asset.extensions?.includes('KHR_draco_mesh_compression')) return false;
    if (filters['min-width'] && !(asset.width >= filters['min-width'])) return false;
    if (filters['max-kb'] && asset.bytes > filters['max-kb'] * 1000) return false;
    if (filters['max-triangles'] && !(asset.triangles <= filters['max-triangles'])) return false;
    if (filters['max-seconds'] && !(asset.seconds <= filters['max-seconds'])) return false;
    return true;
  }).map(asset => ({ asset, score: rank(asset, tokens) })).filter(row => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.asset.bytes - b.asset.bytes)
    .slice(0, filters.limit ?? 10).map(row => row.asset);
}

async function download(asset, out, terms, request) {
  const { id, format, url, bytes, sha256, licenseId, license } = asset;
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id) || !/^(glb|png|webp|jpg|mp3|wav|ogg|hdr)$/.test(format) ||
      (url !== `${SITE}/files/${id}.${format}` && url !== `${LEGACY_SITE}/files/${id}.${format}`) || !/^[a-f0-9]{64}$/.test(sha256) ||
      !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 256 * 1024 * 1024) throw new Error('Invalid asset metadata');
  if (licenseId !== 'cc0-1.0' || license !== terms.url) throw new Error('Expected a CC0 1.0 asset');
  const dest = path.resolve(out, id.replace('/', '--') + '.' + format);
  const details = { id, path: dest, bytes, sha256, licenseId, license, licenseName: terms.name, legalcode: terms.legalcode };
  const existing = await readFile(dest).catch(err => {
    if (err.code !== 'ENOENT') throw err;
  });
  if (existing) {
    if (digest(existing) !== sha256) throw new Error('Refusing to overwrite ' + dest);
    return { ...details, status: 'verified' };
  }
  const data = await readBytes(url, bytes, request, 180_000);
  if (data.length !== bytes || digest(data) !== sha256) throw new Error('Checksum failed for ' + id);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, data, { flag: 'wx' });
  return { ...details, status: 'downloaded' };
}

export async function hostedAssets(argv, out = console.log, request = fetch) {
  const { _: [command, ...args], ...f } = parseArgs(argv);
  if (!command || command === 'help' || f.help) return out(HELP);
  if (!['packs', 'search', 'show', 'fetch'].includes(command)) throw new Error('Unknown command. Try --help');
  for (const [key, value] of Object.entries(f)) {
    if (NUMBERS.includes(key)) {
      if (typeof value !== 'string' || !(+value > 0) || !Number.isFinite(+value) ||
          (key === 'limit' && !Number.isInteger(+value))) throw new Error('Invalid number for --' + key);
      f[key] = +value;
    } else if (KEYWORDS.includes(key)) {
      if (typeof value !== 'string' || !value) throw new Error('Missing value for --' + key);
    } else if (!['transparent', 'no-draco', 'json', 'online'].includes(key)) throw new Error('Unknown option --' + key);
  }
  if (command === 'show' && args.length !== 1 || command === 'fetch' && !args.length) throw new Error('Supply an asset ID');
  if (command === 'fetch' && !f.out) throw new Error('Provide --out <directory>');
  const catalog = await readJson(SITE + '/catalog.json', 16 * 1024 * 1024, request);
  const terms = catalog.licenses?.['cc0-1.0'];
  if (catalog.schemaVersion !== 2 || !Array.isArray(catalog.assets) || catalog.count !== catalog.assets.length ||
      !Array.isArray(catalog.collections) || terms?.spdx !== 'CC0-1.0') throw new Error('Unexpected OpenAssets catalog');
  const print = (items, format) => out(f.json ? JSON.stringify(items) : items.map(format).join('\n') || 'No matches.');
  const packs = catalog.collections.filter(p => (!f.genre || matches(p.genre, f.genre)) &&
    (!f.type || matches(p.type, f.type) || matches(p.category, f.type)));
  if (command === 'packs') return print(packs, p => `${p.id}  ${p.genre} / ${p.category}  ${p.count} files  ${p.manifest}`);
  if (command === 'search') {
    const selected = search(catalog, args.join(' '), f, new Set(packs.map(p => p.id)));
    return print(selected, a => `${a.id}  ${a.name}  ${a.format}  ${a.bytes} bytes  ${a.licenseId}\n  ${a.description}\n  ${a.url}`);
  }
  const rows = args.map(id => {
    const row = catalog.assets.find(r => r.id === id);
    if (!row) throw new Error('Unknown ID ' + id);
    return row;
  });
  if (command === 'show') return out(JSON.stringify(rows[0], null, f.json ? 0 : 2));
  const results = [];
  for (const row of rows) results.push(await download(row, f.out, terms, request));
  return print(results, r => `${r.status} ${r.path}\n  ${r.licenseName} ${r.legalcode}`);
}
