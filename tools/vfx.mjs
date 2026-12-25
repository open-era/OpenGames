#!/usr/bin/env node
/**
 * OpenGames Framework-Free OpenVFX CLI (`tools/vfx.mjs`).
 * Connects directly to the live 7,130+ effect OpenVFX registry (https://openvfx.ai/)
 * via Website HTTP API (/api/search) or Streamable HTTP MCP (/mcp) with disk caching in `.cache/openvfx/`.
 * Works with ANY browser game (Vanilla WebGL2, Canvas2D, or Three.js) — zero proprietary engine required.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, isMainModule } from './lib/cli.mjs';
import {
  OPENVFX_RUNTIME_URL,
  bindGameVfx,
  callOpenVfxMcp,
  deriveSubjectArchetype,
  effectScriptUrl,
  fetchCachedOpenVfxScript,
  getOpenVfxEffectInfo,
  hostRuntimeUrl,
  rankBindCandidate,
  searchOpenVfxApi,
} from './lib/openvfx-api.mjs';

export { deriveSubjectArchetype };

const HELP = `OpenGames Standalone OpenVFX CLI (https://openvfx.ai/) — works with Vanilla WebGL2, Canvas2D & Three.js:

  node tools/vfx.mjs api-search "<q1>" ["<q2>" ...] [--limit 3] [--domain combat|action|puzzle|rpg|ambient|ui] [--code|--html] [--mcp] [--json]
      Batch search up to 50 plain-language effect queries via /api/search or /mcp find_effects.

  node tools/vfx.mjs api-info <id> [--mcp] [--json]
      Fetch compact parameters, timing, variants, and dist script URL for one effect.

  node tools/vfx.mjs fetch "<q1>" ["<q2>" ...] --out <bundle.js|dir> [--ids a.b,c.d] [--host full|canvas2d|3d|2d] [--archetype vehicle|humanoid|creature|tabletop|abstract] [--domain <d>] [--mcp] [--json]
      Search, download (cached in .cache/openvfx/), and emit a single offline-ready OpenVFX bundle (.js)
      you can drop into ANY HTML5 game via <script> or inline into a single-file dist/index.html.

  node tools/vfx.mjs bind <slug> "<q1>" ["<q2>" ...] [--ids a.b,c.d] [--replace] [--no-prewarm] [--json]
      Optional: record a compact vfx manifest into games/<slug>/game.json and prewarm .cache/openvfx/.
`;

function parseFlagArgs(args) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = args[i + 1];
      if (['json', 'mcp', 'code', 'html', 'dry-run', 'replace', 'no-detail', 'no-prewarm'].includes(key) || !next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positionals.push(a);
    }
  }
  return { positionals, flags };
}

/**
 * Search and bundle standalone OpenVFX runtime + effect scripts into an offline JS file (or directory).
 */
export async function fetchStandaloneVfx(opts = {}) {
  const queries = (opts.queries ?? []).map((q) => String(q).trim()).filter(Boolean);
  const explicitIds = (opts.ids ?? []).map((id) => String(id).trim()).filter(Boolean);
  if (queries.length === 0 && explicitIds.length === 0) {
    throw new Error('Provide at least one query or --ids <a.b,c.d>.');
  }

  const effects = new Set();
  const scripts = new Set();
  const matches = [];
  const archetype = opts.archetype ? deriveSubjectArchetype({ subjectArchetype: opts.archetype }) : '';

  for (const id of explicitIds) {
    effects.add(id);
    scripts.add(effectScriptUrl(id));
  }

  let runtime = opts.host ? hostRuntimeUrl(opts.host) : OPENVFX_RUNTIME_URL;
  if (queries.length > 0) {
    const search = await searchOpenVfxApi(queries, {
      limit: Math.max(5, Number(opts.limit ?? 5)),
      domain: opts.domain,
      fetchImpl: opts.fetchImpl,
    });
    for (const q of search.queries) {
      const qLower = String(q.query || '').toLowerCase();
      const ranked = [...q.matches].sort(
        (a, b) => rankBindCandidate(b, qLower, { subjectArchetype: archetype }) - rankBindCandidate(a, qLower, { subjectArchetype: archetype }),
      );
      const top = ranked[0];
      if (top) {
        effects.add(top.id);
        scripts.add(top.script || effectScriptUrl(top.id));
        for (const step of top.steps ?? []) {
          if (step.effect && /^[a-z0-9-]+\.[a-z0-9-]+$/.test(step.effect)) {
            effects.add(step.effect);
            scripts.add(effectScriptUrl(step.effect));
          }
        }
      }
      matches.push({
        query: q.query,
        id: top?.id ?? null,
        title: top?.title ?? null,
        timing: top?.timing ?? null,
        p: top?.p ?? 0,
        code: top?.code ?? null,
        alternatives: ranked.slice(1, 3).map((m) => m.id),
      });
    }
  }

  // Fetch runtime (with graceful fallback from slim host runtime to full openvfx.js on 404)
  let runtimeRes;
  try {
    runtimeRes = await fetchCachedOpenVfxScript(runtime, { cacheDir: opts.cacheDir, fetchImpl: opts.fetchImpl });
  } catch {
    runtime = OPENVFX_RUNTIME_URL;
    runtimeRes = await fetchCachedOpenVfxScript(runtime, { cacheDir: opts.cacheDir, fetchImpl: opts.fetchImpl });
  }

  const effectList = Array.from(effects).sort();
  const scriptList = Array.from(scripts).sort();
  const parts = [`/* OpenVFX Standalone Bundle (${runtime}) */\n${runtimeRes.code}`];
  for (const url of scriptList) {
    const res = await fetchCachedOpenVfxScript(url, { cacheDir: opts.cacheDir, fetchImpl: opts.fetchImpl });
    parts.push(`/* ${url} */\n${res.code}`);
  }
  const bundleCode = parts.join('\n;\n');

  let outFile = null;
  if (opts.out) {
    const absOut = path.resolve(opts.cwd ?? ROOT, opts.out);
    outFile = absOut.endsWith('.js') ? absOut : path.join(absOut, 'openvfx-bundle.js');
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, bundleCode, 'utf8');
  }

  return {
    ok: true,
    runtime,
    effects: effectList,
    scripts: scriptList,
    matches,
    out: outFile ? path.relative(ROOT, outFile).replace(/\\/g, '/') : null,
    bytes: Buffer.byteLength(bundleCode, 'utf8'),
    kb: +(Buffer.byteLength(bundleCode, 'utf8') / 1024).toFixed(1),
  };
}

export async function main(args, out = console.log) {
  const [command, ...rest] = args;
  if (!command || ['-h', '--help', 'help'].includes(command)) {
    out(HELP);
    return 0;
  }

  if (command === 'api-search' || command === 'search') {
    const { positionals, flags } = parseFlagArgs(rest);
    if (positionals.length === 0) throw new Error('Usage: node tools/vfx.mjs api-search "<q1>" ["<q2>" ...] [--limit 3] [--domain <d>] [--code|--html] [--mcp] [--json]');
    const limit = flags.limit ? Number(flags.limit) : 3;
    if (flags.mcp) {
      const res = await callOpenVfxMcp('find_effects', { queries: positionals, limit });
      out(flags.json ? JSON.stringify({ mcp: true, text: res.text }, null, 2) : res.text);
      return res.isError ? 1 : 0;
    }
    const format = flags.code ? 'code' : flags.html ? 'html' : 'json';
    const domain = typeof flags.domain === 'string' ? flags.domain : undefined;
    const res = await searchOpenVfxApi(positionals, { limit, format, domain });
    if (format !== 'json') {
      out(flags.json ? JSON.stringify(res, null, 2) : res.text);
      return 0;
    }
    if (flags.json) {
      out(JSON.stringify(res, null, 2));
    } else {
      for (const q of res.queries) {
        const top = q.matches[0];
        out(top
          ? `${q.query} -> ${top.id} (p=${Number(top.p ?? 0).toFixed(2)}, ${top.timing}) | ${top.code}`
          : `${q.query} -> (no match)`);
      }
    }
    return 0;
  }

  if (command === 'api-info' || command === 'info') {
    const { positionals, flags } = parseFlagArgs(rest);
    const id = positionals[0];
    if (!id) throw new Error('Usage: node tools/vfx.mjs api-info <id> [--mcp] [--json]');
    const res = await getOpenVfxEffectInfo(id, { mcp: Boolean(flags.mcp), format: flags.json ? 'json' : 'text' });
    out(flags.json ? JSON.stringify(res, null, 2) : (res.text ?? JSON.stringify(res, null, 2)));
    return 0;
  }

  if (command === 'fetch') {
    const { positionals, flags } = parseFlagArgs(rest);
    const ids = typeof flags.ids === 'string' ? flags.ids.split(',').map((s) => s.trim()).filter(Boolean) : [];
    const res = await fetchStandaloneVfx({
      queries: positionals,
      ids,
      out: typeof flags.out === 'string' ? flags.out : undefined,
      host: typeof flags.host === 'string' ? flags.host : undefined,
      domain: typeof flags.domain === 'string' ? flags.domain : undefined,
      archetype: typeof flags.archetype === 'string' ? flags.archetype : undefined,
      limit: flags.limit ? Number(flags.limit) : 5,
    });
    if (flags.json) {
      out(JSON.stringify(res, null, 2));
    } else {
      out(`[vfx] Bundled ${res.effects.length} effect(s) -> ${res.out ?? '(stdout dry-run)'} (${res.kb} KB)`);
      for (const m of res.matches) {
        out(`  - "${m.query}" -> ${m.id ?? 'none'} | ${m.code ?? ''}`);
      }
    }
    return 0;
  }

  if (command === 'bind') {
    const { positionals, flags } = parseFlagArgs(rest);
    const [slug, ...queries] = positionals;
    const ids = typeof flags.ids === 'string' ? flags.ids.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (!slug || (queries.length === 0 && ids.length === 0)) {
      throw new Error('Usage: node tools/vfx.mjs bind <slug> "<q1>" ["<q2>" ...] [--ids a.b,c.d] [--replace] [--json]');
    }
    const res = await bindGameVfx(slug, {
      queries,
      ids,
      limit: flags.limit ? Number(flags.limit) : (flags.mcp ? 3 : 5),
      domain: typeof flags.domain === 'string' ? flags.domain : undefined,
      subjectArchetype: typeof flags.archetype === 'string' ? flags.archetype : undefined,
      mcp: Boolean(flags.mcp),
      detail: !flags['no-detail'],
      replace: Boolean(flags.replace),
      prewarm: !flags['no-prewarm'],
      write: !flags['dry-run'],
    });
    if (flags.json) {
      out(JSON.stringify(res, null, 2));
    } else {
      out(`[vfx] Bound ${res.vfx.effects.length} OpenVFX effect(s) into ${res.gameJson} (${res.prewarmed} cached)`);
      for (const m of res.matches) {
        out(`  - "${m.query}" -> ${m.id ?? 'none'} | ${m.code ?? m.stageCode ?? ''}`);
      }
    }
    return 0;
  }

  throw new Error(`Unknown vfx command "${command}". Run: node tools/vfx.mjs --help`);
}

if (isMainModule(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    process.exitCode = await main(args);
  } catch (error) {
    console.error(args.includes('--json') ? JSON.stringify({ error: error.message }) : error.message);
    process.exitCode = Number.isInteger(error.code) ? error.code : 1;
  }
}
