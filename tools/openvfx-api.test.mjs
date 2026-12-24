import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  OPENVFX_RUNTIME_URL,
  SUBJECT_ARCHETYPES,
  bindGameVfx,
  callOpenVfxMcp,
  deriveSubjectArchetype,
  effectScriptUrl,
  fetchCachedOpenVfxScript,
  hostRuntimeUrl,
  rankBindCandidate,
  searchOpenVfxApi,
  toOpenGamesPlayCode,
} from './lib/openvfx-api.mjs';
import { GENRE_IDS, GENRE_RECIPES } from './lib/matrix.mjs';
import { buildGame } from './build.mjs';
import { defaultVfxQueriesForBlueprint, scaffoldNewGame } from './new-game.mjs';
import { defaultVfxTheme, mergeRemoteEffects, resolveVfxElement } from '../engine/vfx.ts';

test('OpenVFX Website API client builds batch search URLs and rewrites snippets for StageVfx', async () => {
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
              code: "fx.play('explosion.blast', { x, y, element: OpenVFX.ELEMENTS.find((t) => t.id === 'fire') });",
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
  assert.match(seen[0], /preferApproved=true/);
  assert.match(seen[0], /domain=combat/);
  assert.equal(res.queries.length, 2);
  assert.equal(res.queries[0].matches[0].stageCode, "stage.vfx.play('explosion.blast', { x, y, element: 'fire' });");
  assert.equal(toOpenGamesPlayCode("fx.sequence([{ effect: 'slash.arc' }])"), "stage.vfx.sequence([{ effect: 'slash.arc' }])");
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

test('bindGameVfx writes compact game.json manifest and buildGame supports CDN + cached inline modes', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-openvfx-api-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');
  const cacheDir = path.join(dir, 'cache');
  const slug = 'api-vfx-demo';
  scaffoldNewGame({ slug, archetype: 'blank', gamesDir, writeCatalog: false });

  const bound = await bindGameVfx(slug, {
    gamesDir,
    ids: ['impact.fracture-countdown'],
    prewarm: false,
  });
  assert.deepEqual(bound.vfx.effects, ['impact.fracture-countdown']);
  assert.deepEqual(bound.vfx.scripts, ['https://openvfx.ai/registry/dist/v0/classic/effects/impact/fracture-countdown.js']);

  // CDN build injects script tags pointing to openvfx.ai without copying big files into the game folder
  await buildGame(slug, { gamesDir, cdn: true, updateCatalog: false });
  const cdnHtml = await readFile(path.join(gamesDir, slug, 'dist', 'index.html'), 'utf8');
  assert.match(cdnHtml, /<script src="https:\/\/openvfx\.ai\/registry\/dist\/v0\/openvfx\.js"><\/script>/);
  assert.match(cdnHtml, /<script src="https:\/\/openvfx\.ai\/registry\/dist\/v0\/classic\/effects\/impact\/fracture-countdown\.js"><\/script>/);

  // Disk cache helper refuses non-openvfx URLs and caches valid dist scripts
  await assert.rejects(() => fetchCachedOpenVfxScript('https://example.com/bad.js', { cacheDir }));
  let fetches = 0;
  const fakeScriptFetch = async (url) => {
    fetches++;
    return { ok: true, status: 200, text: async () => `/* stub ${url} */` };
  };
  const first = await fetchCachedOpenVfxScript(OPENVFX_RUNTIME_URL, { cacheDir, fetchImpl: fakeScriptFetch });
  const second = await fetchCachedOpenVfxScript(OPENVFX_RUNTIME_URL, { cacheDir, fetchImpl: fakeScriptFetch });
  assert.equal(first.cached, false);
  assert.equal(second.cached, true);
  assert.equal(fetches, 1);
  assert.ok(fs.existsSync(cacheDir));
});

test('StageVfx runtime bridge resolves remote OpenVFX themes, elements, and effects when present', () => {
  assert.equal(resolveVfxElement('fire')?.id, 'fire');
  const fakeTheme = { id: 'grim' };
  const fakeEffect = { id: 'impact.fracture-countdown' };
  globalThis.OpenVFX = {
    ALL_THEMES: [fakeTheme],
    EFFECTS: [fakeEffect],
  };
  try {
    assert.equal(defaultVfxTheme({ artStyle: 'dark-gothic' }), fakeTheme);
    const merged = mergeRemoteEffects([{ id: 'pickup.coin' }]);
    assert.deepEqual(merged.map((e) => e.id).sort(), ['impact.fracture-countdown', 'pickup.coin']);
  } finally {
    delete globalThis.OpenVFX;
  }
});

test('bindGameVfx with mcp: true calls MCP find_effects and parses IDs, play lines, and scripts into game.json', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-openvfx-mcp-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');
  const slug = 'mcp-bind-demo';
  scaffoldNewGame({ slug, archetype: 'blank', gamesDir, writeCatalog: false });

  let mcpPayload = null;
  const fakeFetch = async (url, init) => {
    const u = String(url);
    if (u === 'https://openvfx.ai/mcp') {
      mcpPayload = JSON.parse(init.body);
      const mcpText = [
        '## fire explosion',
        '1. explosion.blast (p=0.94, approved, once)',
        "   fx.play('explosion.blast', { x, y, element: 'fire' })",
        '   https://openvfx.ai/registry/dist/v0/classic/effects/explosion/blast.js',
        '',
        '## coin pickup',
        '1. pickup.coin (p=0.96, approved, once)',
        "   fx.play('pickup.coin', { x, y, text: '+10' })",
        '   https://openvfx.ai/registry/dist/v0/classic/effects/pickup/coin.js',
      ].join('\n');
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          jsonrpc: '2.0',
          id: 1,
          result: { content: [{ type: 'text', text: mcpText }], isError: false },
        }),
      };
    }
    return { ok: false, status: 404, statusText: 'Not Found' };
  };

  const bound = await bindGameVfx(slug, {
    gamesDir,
    queries: ['fire explosion', 'coin pickup'],
    mcp: true,
    replace: true,
    prewarm: false,
    fetchImpl: fakeFetch,
  });

  assert.equal(mcpPayload.method, 'tools/call');
  assert.equal(mcpPayload.params.name, 'find_effects');
  assert.deepEqual(mcpPayload.params.arguments, { queries: ['fire explosion', 'coin pickup'], limit: 3 });
  assert.equal(bound.vfx.source, 'openvfx-mcp');
  assert.deepEqual(bound.vfx.effects, ['explosion.blast', 'pickup.coin']);
  assert.deepEqual(bound.vfx.scripts, [
    effectScriptUrl('explosion.blast'),
    effectScriptUrl('pickup.coin'),
  ]);
  assert.equal(bound.matches[0].stageCode, "stage.vfx.play('explosion.blast', { x, y, element: 'fire' })");
  assert.equal(bound.matches[1].stageCode, "stage.vfx.play('pickup.coin', { x, y, text: '+10' })");

  const savedMeta = JSON.parse(await readFile(path.join(gamesDir, slug, 'game.json'), 'utf8'));
  assert.deepEqual(savedMeta.vfx.effects, ['explosion.blast', 'pickup.coin']);
});

test('bindGameVfx with prewarm: true caches runtime and bound effect scripts on disk', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-openvfx-prewarm-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');
  const cacheDir = path.join(dir, 'cache');
  const slug = 'prewarm-demo';
  scaffoldNewGame({ slug, archetype: 'blank', gamesDir, writeCatalog: false });

  const fetchedUrls = [];
  const fakeFetch = async (url) => {
    const u = String(url);
    fetchedUrls.push(u);
    if (u.includes('/registry/dist/')) {
      return { ok: true, status: 200, text: async () => `/* prewarmed ${u} */` };
    }
    return { ok: false, status: 404, statusText: 'Not Found' };
  };

  const bound = await bindGameVfx(slug, {
    gamesDir,
    cacheDir,
    ids: ['explosion.blast', 'pickup.coin'],
    prewarm: true,
    detail: false,
    fetchImpl: fakeFetch,
  });

  assert.equal(bound.prewarmed, 3); // runtime + 2 effects
  assert.equal(fetchedUrls.length, 3);
  const cachedRuntime = await fetchCachedOpenVfxScript(OPENVFX_RUNTIME_URL, { cacheDir, fetchImpl: fakeFetch });
  const cachedCoin = await fetchCachedOpenVfxScript(effectScriptUrl('pickup.coin'), { cacheDir, fetchImpl: fakeFetch });
  assert.equal(cachedRuntime.cached, true);
  assert.equal(cachedCoin.cached, true);
  assert.equal(fetchedUrls.length, 3); // no extra network fetches after prewarm
});

test('hostRuntimeUrl maps modes and buildGame supports slim runtime with HTTP 404 fallback and bundleUrl', async (t) => {
  assert.equal(hostRuntimeUrl('2d'), 'https://openvfx.ai/registry/dist/v0/openvfx-opengames2d.js');
  assert.equal(hostRuntimeUrl('canvas2d'), 'https://openvfx.ai/registry/dist/v0/openvfx-canvas2d.js');
  assert.equal(hostRuntimeUrl('3d'), 'https://openvfx.ai/registry/dist/v0/openvfx-opengames3d.js');
  assert.equal(hostRuntimeUrl('custom'), OPENVFX_RUNTIME_URL);

  const dir = await mkdtemp(path.join(tmpdir(), 'og-openvfx-slim-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');
  const cacheDir = path.join(dir, 'cache');
  const slug = 'slim-fallback-demo';
  scaffoldNewGame({ slug, mode: '2d', archetype: 'blank', gamesDir, writeCatalog: false });

  await bindGameVfx(slug, {
    gamesDir,
    ids: ['pickup.coin'],
    prewarm: false,
    detail: false,
  });

  // 1) Slim runtime HTTP 404 automatically falls back to full openvfx.js
  const attempted = [];
  const fallbackFetch = async (url) => {
    const u = String(url);
    attempted.push(u);
    if (u.endsWith('openvfx-opengames2d.js')) {
      return { ok: false, status: 404, statusText: 'Not Found' };
    }
    return { ok: true, status: 200, text: async () => `/* stub ${u} */` };
  };
  await buildGame(slug, {
    gamesDir,
    preferSlimRuntime: true,
    vfxCacheDir: cacheDir,
    vfxFetchImpl: fallbackFetch,
    updateCatalog: false,
  });
  const fallbackHtml = await readFile(path.join(gamesDir, slug, 'dist', 'index.html'), 'utf8');
  assert.ok(attempted.some((u) => u.endsWith('openvfx-opengames2d.js')));
  assert.match(fallbackHtml, /data-openvfx="https:\/\/openvfx\.ai\/registry\/dist\/v0\/openvfx\.js"/);

  // 2) Slim runtime succeeds when available
  const slimCache = path.join(dir, 'cache-slim');
  const slimOkFetch = async (url) => ({ ok: true, status: 200, text: async () => `/* slim-ok ${url} */` });
  await buildGame(slug, {
    gamesDir,
    preferSlimRuntime: true,
    vfxCacheDir: slimCache,
    vfxFetchImpl: slimOkFetch,
    updateCatalog: false,
  });
  const slimHtml = await readFile(path.join(gamesDir, slug, 'dist', 'index.html'), 'utf8');
  assert.match(slimHtml, /data-openvfx="https:\/\/openvfx\.ai\/registry\/dist\/v0\/openvfx-opengames2d\.js"/);

  // 3) Single-URL meta.vfx.bundleUrl support
  const gameJsonPath = path.join(gamesDir, slug, 'game.json');
  const meta = JSON.parse(await readFile(gameJsonPath, 'utf8'));
  meta.vfx = { bundleUrl: 'https://openvfx.ai/api/bundle?effects=pickup.coin' };
  fs.writeFileSync(gameJsonPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  await buildGame(slug, { gamesDir, cdn: true, updateCatalog: false });
  const bundleCdnHtml = await readFile(path.join(gamesDir, slug, 'dist', 'index.html'), 'utf8');
  assert.match(bundleCdnHtml, /<script src="https:\/\/openvfx\.ai\/api\/bundle\?effects=pickup\.coin"><\/script>/);
});

test('scaffoldNewGame with clean: true removes starter placeholder render files', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'og-clean-scaffold-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');

  scaffoldNewGame({ slug: 'keep-starter', mode: '2d', gamesDir, writeCatalog: false });
  assert.ok(fs.existsSync(path.join(gamesDir, 'keep-starter', 'src', 'render', 'sprites.ts')));
  assert.ok(fs.existsSync(path.join(gamesDir, 'keep-starter', 'src', 'render', 'view.ts')));

  const cleaned = scaffoldNewGame({ slug: 'clean-starter', mode: '2d', clean: true, gamesDir, writeCatalog: false });
  assert.equal(cleaned.clean, true);
  assert.deepEqual(cleaned.removedStarterFiles, ['src/render/sprites.ts', 'src/render/view.ts']);
  assert.equal(fs.existsSync(path.join(gamesDir, 'clean-starter', 'src', 'render', 'sprites.ts')), false);
  assert.equal(fs.existsSync(path.join(gamesDir, 'clean-starter', 'src', 'render', 'view.ts')), false);

  const defaultQueries = defaultVfxQueriesForBlueprint({ genreId: 'action-survivor', genreProfile: 'avatar-action' });
  assert.ok(defaultQueries.includes('muzzle flash'));
  assert.ok(defaultQueries.includes('damage number'));
  assert.ok(defaultQueries.includes('shield bubble'));

  // Default inline build automatically prefers slim host runtime when available (without explicit flag)
  const slimDir = await mkdtemp(path.join(tmpdir(), 'og-default-slim-'));
  t.after(() => rm(slimDir, { recursive: true, force: true }));
  const slimGames = path.join(slimDir, 'games');
  scaffoldNewGame({ slug: 'default-slim-demo', mode: '2d', archetype: 'blank', gamesDir: slimGames, writeCatalog: false });
  await bindGameVfx('default-slim-demo', { gamesDir: slimGames, ids: ['pickup.coin'], prewarm: false, detail: false });
  await buildGame('default-slim-demo', {
    gamesDir: slimGames,
    vfxCacheDir: path.join(slimDir, 'cache'),
    vfxFetchImpl: async (url) => ({ ok: true, status: 200, text: async () => `/* auto-slim ${url} */` }),
    updateCatalog: false,
  });
  const autoSlimHtml = await readFile(path.join(slimGames, 'default-slim-demo', 'dist', 'index.html'), 'utf8');
  assert.match(autoSlimHtml, /data-openvfx="https:\/\/openvfx\.ai\/registry\/dist\/v0\/openvfx-opengames2d\.js"/);
});

test('deriveSubjectArchetype covers all 100 matrix genres and semantic VFX filtering rejects mismatched effects', async (t) => {
  // Every single matrix genre maps cleanly to one of the 5 canonical subject archetypes
  for (const genreId of GENRE_IDS) {
    const rec = GENRE_RECIPES[genreId];
    const arch = deriveSubjectArchetype({
      genreId,
      playStyle: rec?.defaultPlay,
      genreProfile: rec?.profile,
    });
    assert.ok(SUBJECT_ARCHETYPES.includes(arch), `Unexpected archetype "${arch}" for genre "${genreId}"`);
  }

  assert.equal(deriveSubjectArchetype({ genreId: 'flight-space-sim' }), 'vehicle');
  assert.equal(deriveSubjectArchetype({ genreId: 'racing-driving' }), 'vehicle');
  assert.equal(deriveSubjectArchetype({ genreId: 'action-survivor' }), 'humanoid');
  assert.equal(deriveSubjectArchetype({ genreId: 'creature-collector' }), 'creature');
  assert.equal(deriveSubjectArchetype({ genreId: 'card-deckbuilder' }), 'tabletop');
  assert.equal(deriveSubjectArchetype({ genreId: 'puzzle-match-logic' }), 'abstract');

  // Vehicle archetype penalizes humanoid silhouette effects like dash-afterimage-streak & footstep
  const dashSilhouette = { id: 'buff.dash-afterimage-streak', title: 'Dash Afterimage', review: 'approved', p: 0.92 };
  const ribbonTrail = { id: 'trail.energy-ribbon', title: 'Energy Ribbon Trail', review: 'approved', p: 0.78 };
  assert.ok(
    rankBindCandidate(ribbonTrail, 'speed trail', { subjectArchetype: 'vehicle' })
      > rankBindCandidate(dashSilhouette, 'speed trail', { subjectArchetype: 'vehicle' }),
  );
  // Humanoid archetype still accepts dash-afterimage-streak
  assert.ok(
    rankBindCandidate(dashSilhouette, 'dash trail', { subjectArchetype: 'humanoid' })
      > rankBindCandidate(ribbonTrail, 'dash trail', { subjectArchetype: 'humanoid' }),
  );

  // Pointer-puzzle / non-violent-puzzle penalizes firearms like muzzle.pistol-flash
  const pistolFlash = { id: 'muzzle.pistol-flash', title: 'Pistol Muzzle Flash', review: 'approved', p: 0.94 };
  const sparkleBurst = { id: 'sparkle.combo-flash', title: 'Combo Sparkle Flash', review: 'approved', p: 0.76 };
  assert.ok(
    rankBindCandidate(sparkleBurst, 'combo flash', { subjectArchetype: 'abstract', genreProfile: 'pointer-puzzle' })
      > rankBindCandidate(pistolFlash, 'combo flash', { subjectArchetype: 'abstract', genreProfile: 'pointer-puzzle' }),
  );

  // End-to-end bindGameVfx skips dash-afterimage-streak on a vehicle game
  const dir = await mkdtemp(path.join(tmpdir(), 'og-vfx-semantic-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const gamesDir = path.join(dir, 'games');
  scaffoldNewGame({ slug: 'star-racer', genreId: 'flight-space-sim', gamesDir, writeCatalog: false });

  const fakeSearchFetch = async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({
      revision: 'test',
      runtime: OPENVFX_RUNTIME_URL,
      results: [{
        query: 'speed trail',
        results: [
          { ...dashSilhouette, script: effectScriptUrl(dashSilhouette.id), code: "fx.play('buff.dash-afterimage-streak', { x, y })" },
          { ...ribbonTrail, script: effectScriptUrl(ribbonTrail.id), code: "fx.play('trail.energy-ribbon', { x, y })" },
        ],
      }],
    }),
  });
  const bound = await bindGameVfx('star-racer', {
    gamesDir,
    queries: ['speed trail'],
    replace: true,
    detail: false,
    prewarm: false,
    fetchImpl: fakeSearchFetch,
  });
  assert.equal(bound.subjectArchetype, 'vehicle');
  assert.deepEqual(bound.vfx.effects, ['trail.energy-ribbon']);

  // Archetype-tailored defaultVfxQueriesForBlueprint across genreProfiles
  const vehicleQ = defaultVfxQueriesForBlueprint({ genreId: 'flight-space-sim', genreProfile: 'avatar-action' });
  assert.ok(vehicleQ.includes('thruster boost flame'));
  assert.ok(!vehicleQ.includes('sword slash'));
  assert.ok(!vehicleQ.includes('dash trail'));

  const puzzleQ = defaultVfxQueriesForBlueprint({ genreId: 'puzzle-match-logic', genreProfile: 'pointer-puzzle', combatStyle: 'non-violent-puzzle' });
  assert.ok(puzzleQ.includes('sparkle burst'));
  assert.ok(!puzzleQ.includes('muzzle flash'));

  const tabletopQ = defaultVfxQueriesForBlueprint({ genreId: 'card-deckbuilder', genreProfile: 'pointer-puzzle' });
  assert.ok(tabletopQ.includes('card glow aura'));

  const creatureQ = defaultVfxQueriesForBlueprint({ genreId: 'creature-collector', genreProfile: 'narrative-rpg' });
  assert.ok(creatureQ.includes('claw swipe'));
});
