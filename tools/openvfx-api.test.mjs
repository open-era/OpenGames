import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  OPENVFX_RUNTIME_URL,
  callOpenVfxMcp,
  deriveSubjectArchetype,
  effectScriptUrl,
  fetchCachedOpenVfxScript,
  hostRuntimeUrl,
  rankBindCandidate,
  searchOpenVfxApi,
} from './lib/openvfx-api.mjs';
import { fetchStandaloneVfx } from './vfx.mjs';

test('OpenVFX Website API client builds batch search URLs and parses matches', async () => {
  const seen = [];
  const fakeFetch = async (url) => {
    seen.push(String(url));
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({
        revision: 'test-rev',
        runtime: OPENVFX_RUNTIME_URL,
        scripts: [effectScriptUrl('explosion.blast'), effectScriptUrl('pickup.coin')],
        results: [
          {
            query: 'fire explosion',
            results: [{
              id: 'explosion.blast',
              title: 'Explosion',
              category: 'explosion',
              timing: 'once',
              review: 'approved',
              p: 0.91,
              script: effectScriptUrl('explosion.blast'),
              code: "fx.play('explosion.blast', { x, y });",
            }],
          },
          {
            query: 'coin pickup',
            results: [{
              id: 'pickup.coin',
              title: 'Coin pickup',
              category: 'pickup',
              timing: 'once',
              review: 'approved',
              p: 0.95,
              script: effectScriptUrl('pickup.coin'),
              code: "fx.play('pickup.coin', { x, y, text: '+10' });",
            }],
          },
        ],
      }),
    };
  };

  const res = await searchOpenVfxApi(['fire explosion', 'coin pickup'], { limit: 1, domain: 'combat', fetchImpl: fakeFetch });
  assert.equal(seen.length, 1);
  assert.match(seen[0], /https:\/\/openvfx\.ai\/api\/search\?q=fire\+explosion&q=coin\+pickup&limit=1/);
  assert.equal(res.queries.length, 2);
  assert.equal(res.queries[0].matches[0].id, 'explosion.blast');
});

test('OpenVFX MCP client posts JSON-RPC tools/call to https://openvfx.ai/mcp', async () => {
  let reqBody = null;
  const fakeFetch = async (url, init) => {
    assert.equal(url, 'https://openvfx.ai/mcp');
    reqBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { content: [{ type: 'text', text: 'explosion.blast p=0.9' }], isError: false },
      }),
    };
  };
  const res = await callOpenVfxMcp('find_effects', { queries: ['red explosion'], limit: 1 }, { fetchImpl: fakeFetch });
  assert.equal(reqBody.method, 'tools/call');
  assert.equal(reqBody.params.name, 'find_effects');
  assert.match(res.text, /explosion\.blast/);
});

test('fetchStandaloneVfx bundles offline OpenVFX JS with disk caching and host fallback', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-vfx-standalone-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cacheDir = path.join(dir, 'cache');
  const outBundle = path.join(dir, 'openvfx-bundle.js');

  await assert.rejects(() => fetchCachedOpenVfxScript('https://example.com/bad.js', { cacheDir }));
  assert.equal(hostRuntimeUrl('canvas2d'), 'https://openvfx.ai/registry/dist/v0/openvfx-canvas2d.js');

  let fetches = 0;
  const fakeFetch = async (url) => {
    const u = String(url);
    fetches++;
    if (u.endsWith('openvfx-canvas2d.js')) return { ok: false, status: 404, statusText: 'Not Found' };
    return { ok: true, status: 200, text: async () => `/* stub ${u} */` };
  };

  const res = await fetchStandaloneVfx({
    ids: ['explosion.blast', 'pickup.coin'],
    host: 'canvas2d',
    out: outBundle,
    cacheDir,
    fetchImpl: fakeFetch,
  });
  assert.equal(res.ok, true);
  assert.equal(res.runtime, OPENVFX_RUNTIME_URL); // fell back cleanly from 404 slim host
  assert.deepEqual(res.effects, ['explosion.blast', 'pickup.coin']);
  assert.ok(fs.existsSync(outBundle));
  const code = await readFile(outBundle, 'utf8');
  assert.match(code, /explosion\/blast\.js/);
  assert.match(code, /pickup\/coin\.js/);

  // Second call hits disk cache cleanly
  const prevFetches = fetches;
  const cached = await fetchCachedOpenVfxScript(OPENVFX_RUNTIME_URL, { cacheDir, fetchImpl: fakeFetch });
  assert.equal(cached.cached, true);
  assert.equal(fetches, prevFetches);
});

test('semantic ranking avoids humanoid silhouettes on vehicle games', () => {
  assert.equal(deriveSubjectArchetype({ genreId: 'flight-space-sim' }), 'vehicle');
  const dashSilhouette = { id: 'buff.dash-afterimage-streak', title: 'Dash Afterimage', review: 'approved', p: 0.92 };
  const ribbonTrail = { id: 'trail.energy-ribbon', title: 'Energy Ribbon Trail', review: 'approved', p: 0.78 };
  assert.ok(
    rankBindCandidate(ribbonTrail, 'speed trail', { subjectArchetype: 'vehicle' })
      > rankBindCandidate(dashSilhouette, 'speed trail', { subjectArchetype: 'vehicle' }),
  );
});
