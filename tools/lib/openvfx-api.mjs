/**
 * Lightweight Website API & MCP client for OpenVFX (https://openvfx.ai/).
 * Queries the live 7,130-effect OpenVFX registry via HTTP API (/api/search, /registry/effects/<id>.json)
 * or Streamable HTTP MCP (/mcp: find_effects, get_effect) without vendoring large files into git.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, GAMES_DIR, resolveGame, readGameJson } from './cli.mjs';
import { parseMcpFindEffectsText as parseMcpFindEffectsRaw } from './openvfx-mcp-parse.mjs';

export const OPENVFX_ORIGIN = 'https://openvfx.ai';
export const OPENVFX_API_SEARCH = `${OPENVFX_ORIGIN}/api/search`;
export const OPENVFX_MCP_URL = `${OPENVFX_ORIGIN}/mcp`;
export const OPENVFX_RUNTIME_URL = `${OPENVFX_ORIGIN}/registry/dist/v0/openvfx.js`;
export const OPENVFX_CACHE_DIR = path.join(ROOT, '.cache', 'openvfx');

const EFFECT_ID_RE = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/;
const VALID_DOMAINS = new Set(['combat', 'action', 'puzzle', 'rpg', 'ambient', 'ui']);

const HOST_RUNTIME_FILES = Object.freeze({
  '2d': 'openvfx-opengames2d.js',
  canvas2d: 'openvfx-canvas2d.js',
  '3d': 'openvfx-opengames3d.js',
});

/** Return the host-scoped slim OpenVFX runtime URL for a game mode, falling back to the full runtime. */
export function hostRuntimeUrl(mode) {
  const key = String(mode ?? '').trim().toLowerCase();
  const file = HOST_RUNTIME_FILES[key];
  return file ? `${OPENVFX_ORIGIN}/registry/dist/v0/${file}` : OPENVFX_RUNTIME_URL;
}

/** Convert an OpenVFX effect ID (e.g. `explosion.blast`) to its prebuilt dist script URL. */
export function effectScriptUrl(id) {
  if (!EFFECT_ID_RE.test(id)) {
    throw new Error(`Invalid OpenVFX effect id: "${id}" (expected <category>.<name>)`);
  }
  const [cat, name] = id.split('.');
  return `${OPENVFX_ORIGIN}/registry/dist/v0/classic/effects/${cat}/${name}.js`;
}

/** Rewrite OpenVFX standalone play snippet (`fx.play(...)`) to OpenGames stage syntax (`stage.vfx.play(...)`). */
export function toOpenGamesPlayCode(code) {
  if (!code) return '';
  return String(code)
    .replace(/\bfx\.(play|sequence|compose|cue)\(/g, 'stage.vfx.$1(')
    .replace(/OpenVFX\.ELEMENTS\.find\(\(t\)\s*=>\s*t\.id\s*===\s*'([a-z]+)'\)/g, "'$1'");
}

/**
 * Search OpenVFX via the Website HTTP API (`GET https://openvfx.ai/api/search`).
 * Supports up to 50 plain-language queries in a single round-trip.
 * @param {string[]} queries
 * @param {{ limit?: number, format?: 'json' | 'code' | 'html', preferApproved?: boolean, domain?: string, fetchImpl?: typeof fetch }} [opts]
 */
export async function searchOpenVfxApi(queries, opts = {}) {
  const list = (Array.isArray(queries) ? queries : [queries]).map((q) => String(q).trim()).filter(Boolean);
  if (list.length === 0) throw new Error('At least one search query is required.');
  if (list.length > 50) throw new Error('OpenVFX API accepts at most 50 queries per request.');

  const url = new URL(OPENVFX_API_SEARCH);
  for (const q of list) url.searchParams.append('q', q);
  if (opts.limit) url.searchParams.set('limit', String(Math.max(1, Math.min(10, Number(opts.limit)))));
  if (opts.format && opts.format !== 'json') url.searchParams.set('format', opts.format);
  if (opts.preferApproved !== false) url.searchParams.set('preferApproved', 'true');
  if (opts.domain) {
    const domain = String(opts.domain).trim().toLowerCase();
    if (domain) url.searchParams.set('domain', VALID_DOMAINS.has(domain) ? domain : domain);
  }

  const doFetch = opts.fetchImpl ?? fetch;
  const res = await doFetch(url.toString(), { headers: { accept: 'application/json, text/plain' } });
  if (!res.ok) throw new Error(`OpenVFX API search failed: HTTP ${res.status} ${res.statusText}`);

  if (opts.format === 'code' || opts.format === 'html') {
    return { format: opts.format, text: await res.text(), url: url.toString() };
  }
  const data = await res.json();
  // Normalize single-query vs multi-query response shape
  const batches = Array.isArray(data.results) && data.results[0]?.query !== undefined
    ? data.results
    : [{ query: list[0], results: data.results ?? [] }];
  const scripts = Array.isArray(data.scripts)
    ? data.scripts
    : Array.from(new Set(batches.flatMap((b) => (b.results ?? []).slice(0, 1).map((r) => r.script).filter(Boolean))));
  return {
    revision: data.revision ?? null,
    runtime: data.runtime ?? OPENVFX_RUNTIME_URL,
    scripts,
    queries: batches.map((b) => ({
      query: b.query,
      matches: (b.results ?? []).map((m) => ({
        id: m.id,
        title: m.title,
        category: m.category,
        timing: m.timing,
        review: m.review,
        p: m.p,
        script: m.script,
        code: m.code,
        stageCode: toOpenGamesPlayCode(m.code),
        steps: m.steps,
      })),
    })),
  };
}

/**
 * Invoke a tool on the official OpenVFX Streamable HTTP MCP server (`https://openvfx.ai/mcp`).
 * Tools: `find_effects({ queries, limit })` and `get_effect({ id, format })`.
 */
export async function callOpenVfxMcp(toolName, args, opts = {}) {
  const doFetch = opts.fetchImpl ?? fetch;
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const payload = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: toolName, arguments: args },
  };
  const res = await doFetch(OPENVFX_MCP_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`OpenVFX MCP call (${toolName}) failed: HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  let rpc;
  if (ct.includes('text/event-stream')) {
    const raw = await res.text();
    const dataLine = raw.split(/\r?\n/).find((l) => l.startsWith('data:'));
    if (!dataLine) throw new Error('Empty SSE response from OpenVFX MCP');
    rpc = JSON.parse(dataLine.slice(5).trim());
  } else {
    rpc = await res.json();
  }
  if (rpc.error) throw new Error(`OpenVFX MCP error: ${rpc.error.message || JSON.stringify(rpc.error)}`);
  const text = (rpc.result?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  return { raw: rpc.result, text, isError: Boolean(rpc.result?.isError) };
}

/** Fetch compact metadata for a single OpenVFX effect via MCP `get_effect` or Website API JSON. */
export async function getOpenVfxEffectInfo(id, opts = {}) {
  if (!EFFECT_ID_RE.test(id)) throw new Error(`Invalid OpenVFX effect id: "${id}"`);
  if (opts.mcp) {
    const format = opts.format === 'json' ? 'json' : 'text';
    const res = await callOpenVfxMcp('get_effect', { id, format }, opts);
    return format === 'json' ? JSON.parse(res.text) : { id, text: res.text, script: effectScriptUrl(id) };
  }
  const doFetch = opts.fetchImpl ?? fetch;
  const url = `${OPENVFX_ORIGIN}/registry/effects/${id}.json`;
  const res = await doFetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`OpenVFX effect "${id}" not found: HTTP ${res.status}`);
  const rec = await res.json();
  return {
    id: rec.id ?? id,
    title: rec.title ?? id,
    category: rec.category ?? id.split('.')[0],
    timing: rec.timing ?? 'once',
    duration: rec.duration ?? null,
    extent: rec.extent ?? null,
    use: rec.use ?? '',
    events: rec.events ?? [],
    params: rec.params ?? {},
    variants: Array.isArray(rec.variants)
      ? rec.variants.map((v) => (typeof v === 'string' ? v : (v?.id ?? v?.name ?? ''))).filter(Boolean)
      : rec.variants
        ? Object.keys(rec.variants)
        : [],
    script: effectScriptUrl(id),
  };
}

export const SUBJECT_ARCHETYPES = Object.freeze(['vehicle', 'humanoid', 'creature', 'tabletop', 'abstract']);

const VEHICLE_GENRE_RE = /(?:racing|driving|flight|space|shmup|rail-shooter|mech|vehicular|naval|maritime|submarine|taxi|train|railroad|ferry|boat|air-traffic|delivery-courier|mining-drill|artillery|balloon)/;
const VEHICLE_PLAY_RE = /(?:vehicle-steering|sonar-instrument-panel|airspace-vector-draw)/;
const VEHICLE_SETTING_RE = /(?:sci-fi-space|orbital-ring|pirate-maritime|harbor-ferry|airspace-control|cozy-train)/;

const CREATURE_GENRE_RE = /(?:creature|monster|pet|tamagotchi|safari|fishing)/;
const CREATURE_SETTING_RE = /(?:miniature-backyard-insects|prehistoric-primal|microscopic-bio|safari-savanna|coral-reef)/;

const ABSTRACT_GENRE_RE = /(?:puzzle-match|falling-block|sokoban|ice-sliding|pipe-circuit|laser-mirror|optics|merge-evolution|hacking-netrunner|music-sandbox|music-dj|rhythm-music|pinball|typing-combat|time-loop-puzzle)/;
const ABSTRACT_PLAY_RE = /(?:tile-rotate-connect|turntable-scratch-cue|rhythm-timing|typing-text|command-queue-program)/;

const TABLETOP_GENRE_RE = /(?:card|board|tabletop|casino|dice|mahjong|deck|domino|origami|alchemy|potion|cooking|shopkeeper|detective|forensics|courtroom|mystery|escape-room|hidden-object|archeology|word-trivia|nonogram|cipher|visual-novel|tycoon|city-base|colony|hospital|factory|bridge-builder|contraption|sports-management|tower-climb|golf)/;
const TABLETOP_PLAY_RE = /(?:deck-grid-placement|alchemy-mixing-drag|origami-crease-fold|dialogue-cross-examine|merge-drag-stack)/;

const HUMANOID_GENRE_RE = /(?:survivor|brawler|beatemup|platformer|metroidvania|runner|rpg|roguelike|soulslike|shooter|fps|tps|fighting|duel|horror|stealth|survival|farming|dungeon|skate|heist|parkour|gravity-flip|gladiator|crowd-swarm|archery|sports-arcade|party-minigame|rhythm-tactics|srpg|rts|4x|tower-defense|auto-battler)/;
const HUMANOID_PLAY_RE = /(?:precision-platformer|fighting-command|grapple-momentum|gravity-invert-switch|stealth-line-of-sight|bow-draw-wind-aim|beat-grid-step|first-person-look|swarm-rally-beacon)/;

/**
 * Derive a generic subject archetype (`vehicle` | `humanoid` | `creature` | `tabletop` | `abstract`)
 * from game metadata (`genreId`, `playStyle`, `genreProfile`, `setting`) across all 100 matrix genres.
 */
export function deriveSubjectArchetype(meta) {
  const explicit = String(meta?.subjectArchetype || '').trim().toLowerCase();
  if (SUBJECT_ARCHETYPES.includes(explicit)) return explicit;

  const genreId = String(meta?.genreId ?? meta?.genre ?? '').trim().toLowerCase();
  const playStyle = String(meta?.playStyle ?? meta?.play ?? '').trim().toLowerCase();
  const profile = String(meta?.genreProfile ?? meta?.profile ?? '').trim().toLowerCase();
  const setting = String(meta?.setting ?? '').trim().toLowerCase();

  if (VEHICLE_GENRE_RE.test(genreId) || VEHICLE_PLAY_RE.test(playStyle)) return 'vehicle';
  if (CREATURE_GENRE_RE.test(genreId)) return 'creature';
  if (ABSTRACT_GENRE_RE.test(genreId) || (ABSTRACT_PLAY_RE.test(playStyle) && !HUMANOID_GENRE_RE.test(genreId))) {
    return 'abstract';
  }
  if (TABLETOP_GENRE_RE.test(genreId) || TABLETOP_PLAY_RE.test(playStyle)) return 'tabletop';
  if (HUMANOID_GENRE_RE.test(genreId) || HUMANOID_PLAY_RE.test(playStyle)) {
    if (/(?:miniature-backyard-insects|microscopic-bio)/.test(setting)) return 'creature';
    return 'humanoid';
  }

  if (setting === 'abstract-geometric') return 'abstract';
  if (VEHICLE_SETTING_RE.test(setting)) return 'vehicle';
  if (CREATURE_SETTING_RE.test(setting)) return 'creature';

  if (profile === 'pointer-puzzle') return 'abstract';
  if (profile === 'physics-builder' || profile === 'tactical-strategy') return 'tabletop';
  if (profile === 'platformer' || profile === 'avatar-action' || profile === 'narrative-rpg') return 'humanoid';
  return 'abstract';
}

const NOVELTY_PROP_WORDS = [
  'luggage', 'suitcase', 'coffee', 'pizza', 'balloon', 'toilet', 'laundry',
  'grocery', 'umbrella', 'bicycle', 'chair', 'couch', 'sofa', 'toothbrush',
  'toaster', 'microwave', 'burger', 'donut', 'cake', 'confetti',
];

const HUMANOID_SILHOUETTE_WORDS = [
  'dash-afterimage', 'afterimage', 'footstep', 'footprint', 'sprint',
  'punch', 'kick', 'heartbeat', 'ghost-clone',
];

const VEHICLE_CLASH_MELEE_WORDS = ['sword', 'slash', 'katana', 'dagger', 'axe'];

const FIREARM_VIOLENT_WORDS = [
  'pistol', 'rifle', 'shotgun', 'muzzle', 'bullet', 'shell-casing',
  'blood', 'gore', 'splatter', 'headshot', 'grenade',
];

const TABLETOP_FIREARM_WORDS = ['pistol', 'rifle', 'shotgun', 'muzzle', 'shell-casing', 'blood', 'gore'];

const VEHICLE_ONLY_WORDS = ['tire-screech', 'exhaust', 'afterburner', 'skidmark', 'thruster'];

function hasUnrequestedWord(slug, queryLower, words) {
  for (const w of words) {
    if (slug.includes(w) && !queryLower.includes(w)) return true;
  }
  return false;
}

/** Rank an OpenVFX candidate match with review preference and domain-agnostic semantic negative filtering. */
export function rankBindCandidate(match, queryLower, ctx = {}) {
  let score = Number(match.p ?? 0);
  if (match.review === 'approved') score += 0.22;
  const slug = `${match.id || ''} ${match.title || ''}`.toLowerCase();
  if (hasUnrequestedWord(slug, queryLower, NOVELTY_PROP_WORDS)) score -= 0.4;

  const archetype = String(ctx?.subjectArchetype || '').toLowerCase();
  const profile = String(ctx?.genreProfile || '').toLowerCase();
  const combat = String(ctx?.combatStyle || '').toLowerCase();
  const isNonViolent = profile === 'pointer-puzzle'
    || combat === 'non-violent-puzzle'
    || combat === 'economy-trade-outbid';

  if ((archetype === 'vehicle' || archetype === 'tabletop' || archetype === 'abstract')
    && hasUnrequestedWord(slug, queryLower, HUMANOID_SILHOUETTE_WORDS)) {
    score -= 0.55;
  }
  if (archetype === 'vehicle' && hasUnrequestedWord(slug, queryLower, VEHICLE_CLASH_MELEE_WORDS)) {
    score -= 0.45;
  }
  if (isNonViolent && hasUnrequestedWord(slug, queryLower, FIREARM_VIOLENT_WORDS)) {
    score -= 0.6;
  } else if (archetype === 'tabletop' && hasUnrequestedWord(slug, queryLower, TABLETOP_FIREARM_WORDS)) {
    score -= 0.45;
  }
  if ((archetype === 'tabletop' || archetype === 'creature')
    && hasUnrequestedWord(slug, queryLower, VEHICLE_ONLY_WORDS)) {
    score -= 0.4;
  }
  return score;
}

/** Parse an OpenVFX MCP `find_effects` text/JSON response into structured matches. */
export function parseMcpFindEffectsText(text, queries = []) {
  return parseMcpFindEffectsRaw(text, queries, {
    defaultRuntime: OPENVFX_RUNTIME_URL,
    effectScriptUrl,
    toOpenGamesPlayCode,
  });
}

/**
 * Discover OpenVFX effects via the Website API (or MCP) and bind ONLY their compact manifest
 * into `games/<slug>/game.json` (`vfx.runtime`, `vfx.scripts`, `vfx.effects`) — zero vendored bloat.
 */
export async function bindGameVfx(slug, opts = {}) {
  const gamesDir = opts.gamesDir ? path.resolve(ROOT, String(opts.gamesDir)) : GAMES_DIR;
  const canonical = resolveGame(slug, gamesDir);
  const gameJsonPath = path.join(gamesDir, canonical, 'game.json');
  const meta = readGameJson(canonical, gamesDir) ?? { id: canonical, title: canonical };
  const subjectArchetype = opts.subjectArchetype
    ? deriveSubjectArchetype({ ...meta, subjectArchetype: opts.subjectArchetype })
    : deriveSubjectArchetype(meta);
  const semanticCtx = {
    subjectArchetype,
    genreProfile: opts.genreProfile ?? meta.genreProfile ?? '',
    combatStyle: opts.combatStyle ?? meta.combatStyle ?? '',
  };

  const effects = new Set(!opts.replace && Array.isArray(meta.vfx?.effects) ? meta.vfx.effects : []);
  const scripts = new Set(!opts.replace && Array.isArray(meta.vfx?.scripts) ? meta.vfx.scripts : []);
  let apiMatches = [];
  let runtime = meta.vfx?.runtime || OPENVFX_RUNTIME_URL;

  if (Array.isArray(opts.ids) && opts.ids.length > 0) {
    for (const rawId of opts.ids) {
      const id = String(rawId).trim();
      if (!id) continue;
      effects.add(id);
      scripts.add(effectScriptUrl(id));
    }
  }

  if (Array.isArray(opts.queries) && opts.queries.length > 0) {
    let search;
    if (opts.mcp) {
      const mcpLimit = Math.min(10, Math.max(1, Number(opts.limit ?? 3)));
      const mcpRes = await callOpenVfxMcp('find_effects', { queries: opts.queries, limit: mcpLimit }, { fetchImpl: opts.fetchImpl });
      if (mcpRes.isError) throw new Error(`OpenVFX MCP find_effects returned error: ${mcpRes.text}`);
      search = parseMcpFindEffectsText(mcpRes.text, opts.queries);
    } else {
      search = await searchOpenVfxApi(opts.queries, {
        limit: Math.max(5, opts.limit ?? 5),
        preferApproved: opts.preferApproved,
        domain: opts.domain,
        fetchImpl: opts.fetchImpl,
      });
    }
    runtime = search.runtime || runtime;
    apiMatches = search.queries.map((q) => {
      const qLower = String(q.query || '').toLowerCase();
      const ranked = [...q.matches].sort((a, b) => rankBindCandidate(b, qLower, semanticCtx) - rankBindCandidate(a, qLower, semanticCtx));
      const top = ranked[0];
      const alts = ranked.slice(1, 3).map((m) => m.id);
      if (top) {
        effects.add(top.id);
        scripts.add(top.script || effectScriptUrl(top.id));
        for (const step of top.steps ?? []) {
          if (step.effect && EFFECT_ID_RE.test(step.effect)) {
            effects.add(step.effect);
            scripts.add(effectScriptUrl(step.effect));
          }
        }
      }
      return {
        query: q.query,
        id: top?.id ?? null,
        title: top?.title ?? null,
        review: top?.review ?? null,
        p: top?.p ?? 0,
        timing: top?.timing ?? null,
        stageCode: top?.stageCode ?? null,
        alternatives: alts,
        warning: !top
          ? 'NO_MATCH'
          : top.p < 0.5
            ? 'LOW_CONFIDENCE_MATCH'
            : top.review !== 'approved'
              ? 'UNREVIEWED_CHECK_SHAPE'
              : null,
      };
    });
  }

  // Optionally fetch compact parameter/use metadata in parallel so callers never need extra api-info turns
  const specs = {};
  if (opts.detail !== false && effects.size > 0 && !opts.skipDetail) {
    await Promise.all(Array.from(effects).map(async (id) => {
      try {
        const info = await getOpenVfxEffectInfo(id, { fetchImpl: opts.fetchImpl });
        specs[id] = {
          use: info.use,
          timing: info.timing,
          duration: info.duration,
          extent: info.extent,
          params: Object.keys(info.params ?? {}),
          variants: info.variants ?? [],
        };
      } catch {
        // Offline / mock tests without effect detail endpoints simply omit specs
      }
    }));
  }

  const nextMeta = {
    ...meta,
    vfx: {
      ...(meta.vfx ?? {}),
      source: opts.mcp ? 'openvfx-mcp' : 'openvfx-api',
      runtime,
      effects: Array.from(effects).sort(),
      scripts: Array.from(scripts).sort(),
    },
  };

  if (opts.write !== false) {
    fs.writeFileSync(gameJsonPath, `${JSON.stringify(nextMeta, null, 2)}\n`, 'utf8');
  }

  // Pre-warm `.cache/openvfx/` in parallel during bind so `tools/build.mjs` is instant and offline-ready
  let prewarmed = 0;
  const shouldPrewarm = opts.prewarm === true || (opts.write !== false && opts.prewarm !== false);
  if (shouldPrewarm && scripts.size > 0) {
    const urlsToWarm = Array.from(new Set([runtime, ...scripts]));
    await Promise.all(urlsToWarm.map(async (url) => {
      try {
        await fetchCachedOpenVfxScript(url, { cacheDir: opts.cacheDir, fetchImpl: opts.fetchImpl });
        prewarmed += 1;
      } catch {
        // Offline or mocked fetch without script endpoints: skip cleanly
      }
    }));
  }

  return {
    slug: canonical,
    gameJson: path.relative(ROOT, gameJsonPath).replace(/\\/g, '/'),
    subjectArchetype,
    vfx: nextMeta.vfx,
    matches: apiMatches,
    specs,
    prewarmed,
  };
}

/**
 * Fetch an OpenVFX dist script from https://openvfx.ai/ with gitignored disk caching in `.cache/openvfx/`.
 * Only allows HTTPS URLs under `https://openvfx.ai/registry/dist/` or `https://openvfx.ai/api/bundle`.
 */
export async function fetchCachedOpenVfxScript(url, opts = {}) {
  const parsed = new URL(url);
  const allowedPath = parsed.pathname.startsWith('/registry/dist/') || parsed.pathname.startsWith('/api/bundle');
  if (parsed.origin !== OPENVFX_ORIGIN || !allowedPath) {
    throw new Error(`Refusing non-OpenVFX dist script URL: ${url}`);
  }
  const cacheDir = opts.cacheDir ?? OPENVFX_CACHE_DIR;
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  const rawName = parsed.pathname.replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+/, '');
  const safeName = rawName.endsWith('.js') ? rawName : `${rawName}.js`;
  const cacheFile = path.join(cacheDir, `${key}-${safeName}`);

  if (!opts.refresh && fs.existsSync(cacheFile)) {
    return { url, code: fs.readFileSync(cacheFile, 'utf8'), cached: true };
  }
  const doFetch = opts.fetchImpl ?? fetch;
  const res = await doFetch(url);
  if (!res.ok) throw new Error(`Failed to fetch OpenVFX script ${url}: HTTP ${res.status}`);
  if (typeof res.text !== 'function') throw new Error(`Invalid script response for ${url}`);
  const code = await res.text();
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cacheFile, code, 'utf8');
  return { url, code, cached: false };
}
