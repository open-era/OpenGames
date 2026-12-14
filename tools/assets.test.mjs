import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { hostedAssets } from './lib/hosted-assets.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('the optional OpenAssets launcher explains setup and forwards arguments from the caller directory', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'opengames-assets-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('./assets.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], {
    cwd: dir, encoding: 'utf8', windowsHide: true,
    env: { ...process.env, OPENASSETS_DIR: path.join(dir, 'companion') },
  });
  const missing = run('packs', '--json');
  assert.equal(missing.status, 1);
  assert.match(JSON.parse(missing.stderr).error, /OpenAssets\.git/);
  assert.equal(run('--help').status, 0);

  // OpenGames tests run independently of the optional sibling repository.
  const tools = path.join(dir, 'companion', 'tools');
  await mkdir(tools, { recursive: true });
  await writeFile(path.join(dir, 'companion', 'catalog.json'), '{}');
  await writeFile(path.join(tools, 'assets.mjs'),
    'export function main(args) { console.log(JSON.stringify({args, cwd:process.cwd()})); }');
  const args = ['fetch', 'pack/item', '--out', 'game assets', '--json'];
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { args, cwd: dir });
});

function hostedFixture() {
  const data = Buffer.from('example asset');
  const asset = {
    id: 'casual-sprites/cloud', name: 'Cloud', description: 'A summer rain cloud', tags: ['rain'],
    genre: 'Casual', type: 'sprite', width: 128, alpha: true, bytes: data.length, format: 'png',
    url: 'https://openassets.antgames.ai/files/casual-sprites/cloud.png',
    sha256: createHash('sha256').update(data).digest('hex'), licenseId: 'cc0-1.0',
    license: 'https://creativecommons.org/publicdomain/zero/1.0/',
  };
  const catalog = {
    schemaVersion: 2, count: 1, assets: [asset],
    licenses: { 'cc0-1.0': { spdx: 'CC0-1.0', url: asset.license, name: 'CC0 1.0' } },
    collections: [{ id: 'casual-sprites', genre: 'Casual', type: 'sprite', category: 'Sprites' }],
  };
  const downloads = [];
  const request = async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    if (url === 'https://openassets.antgames.ai/catalog.json') return Response.json(catalog);
    downloads.push(url);
    return new Response(data);
  };
  async function run(...args) {
    let result;
    await hostedAssets([...args, '--json'], output => { result = JSON.parse(output); }, request);
    return result;
  }
  return { run, data, downloads, asset, catalog };
}

test('OpenAssets hosted catalog supports packs, search filters and metadata without fetching art', async () => {
  const { run, downloads, asset, catalog } = hostedFixture();
  assert.deepEqual(await run('packs', '--genre', 'casual'), catalog.collections);
  assert.deepEqual(await run('search', 'rain', '--genre', 'casual', '--type', 'sprite', '--transparent'), [asset]);
  assert.deepEqual(await run('search', 'cloud', '--min-width', '256'), []);
  assert.deepEqual(await run('show', asset.id), asset);
  await assert.rejects(run('search', '--limit', '-1'), /Invalid number/);
  await assert.rejects(run('fetch', asset.id), /--out/);
  assert.deepEqual(downloads, []);
});

test('OpenAssets hosted download checks URL, size, license and digest, and preserves local changes', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-assets-online-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { run, downloads, asset, data } = hostedFixture();
  const fetchOne = () => run('fetch', asset.id, '--out', dir);
  const valid = { ...asset };
  asset.url = 'https://example.org/cloud.png';
  await assert.rejects(fetchOne(), /Invalid asset metadata/);
  Object.assign(asset, valid, { licenseId: 'unknown' });
  await assert.rejects(fetchOne(), /CC0/);
  assert.equal(downloads.length, 0);
  Object.assign(asset, valid, { sha256: '0'.repeat(64) });
  await assert.rejects(fetchOne(), /Checksum failed/);
  Object.assign(asset, valid, { bytes: 2 });
  await assert.rejects(fetchOne(), /exceeded/);
  Object.assign(asset, valid);
  const [result] = await fetchOne();
  assert.equal(result.status, 'downloaded');
  assert.deepEqual(await readFile(result.path), data);
  assert.equal((await fetchOne())[0].status, 'verified');
  await writeFile(result.path, 'local');
  await assert.rejects(fetchOne(), /Refusing to overwrite/);
  assert.equal(await readFile(result.path, 'utf8'), 'local');
  assert.deepEqual(downloads, [asset.url, asset.url, asset.url]);
});
