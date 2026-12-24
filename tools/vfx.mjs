#!/usr/bin/env node
// OpenGames OpenVFX CLI:
// - Fast Website API & MCP commands (`api-search`, `api-info`, `bind`) talk directly to https://openvfx.ai/
//   without vendoring large effect files into the repo.
// - Offline/registry commands (`list`, `verify`, `update`, `add`, `search`, `info`) delegate to engine/vfx/installer.mjs.
import path from 'node:path';
import { ROOT, isMainModule } from './lib/cli.mjs';
import { HELP, main as run } from '../engine/vfx/installer.mjs';
import {
  bindGameVfx,
  callOpenVfxMcp,
  deriveSubjectArchetype,
  getOpenVfxEffectInfo,
  searchOpenVfxApi,
} from './lib/openvfx-api.mjs';

export { deriveSubjectArchetype };

const API_HELP = `
Website API & MCP commands (zero repo bloat, live 7,130+ effects at https://openvfx.ai/):
  node tools/vfx.mjs api-search "<q1>" ["<q2>" ...] [--limit 1] [--domain combat|action|puzzle|rpg|ambient|ui] [--code] [--mcp] [--json]
                                                        batch search via /api/search or /mcp find_effects
  node tools/vfx.mjs api-info <id> [--mcp] [--json]     compact parameters, variants and script URL
  node tools/vfx.mjs bind <slug> "<q1>" ["<q2>" ...] [--ids a.b,c.d] [--domain combat|action|puzzle|rpg|ambient|ui] [--archetype vehicle|humanoid|creature|tabletop|abstract] [--mcp] [--limit 5] [--replace] [--no-prewarm] [--json]
                                                        discover effects via API/MCP with archetype-aware semantic filtering, prewarm cache & write compact vfx manifest into game.json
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

export async function main(args, out = console.log) {
  const [command, ...rest] = args;
  if (!command || ['-h', '--help', 'help'].includes(command)) {
    out(
      HELP.replaceAll('node vfx.mjs', 'node tools/vfx.mjs')
        .replace('the current folder', 'the OpenGames engine folder') + API_HELP,
    );
    return 0;
  }

  if (command === 'api-search') {
    const { positionals, flags } = parseFlagArgs(rest);
    if (positionals.length === 0) throw new Error('Usage: node tools/vfx.mjs api-search "<q1>" ["<q2>" ...] [--limit 1] [--domain combat|action|puzzle|rpg|ambient|ui] [--code] [--mcp] [--json]');
    const limit = flags.limit ? Number(flags.limit) : 1;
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
          ? `${q.query} -> ${top.id} (p=${Number(top.p ?? 0).toFixed(2)}, ${top.timing}) | ${top.stageCode}`
          : `${q.query} -> (no match)`);
      }
    }
    return 0;
  }

  if (command === 'api-info') {
    const { positionals, flags } = parseFlagArgs(rest);
    const id = positionals[0];
    if (!id) throw new Error('Usage: node tools/vfx.mjs api-info <id> [--mcp] [--json]');
    const res = await getOpenVfxEffectInfo(id, { mcp: Boolean(flags.mcp), format: flags.json ? 'json' : 'text' });
    out(flags.json ? JSON.stringify(res, null, 2) : (res.text ?? JSON.stringify(res, null, 2)));
    return 0;
  }

  if (command === 'bind') {
    const { positionals, flags } = parseFlagArgs(rest);
    const [slug, ...queries] = positionals;
    const ids = typeof flags.ids === 'string' ? flags.ids.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (!slug || (queries.length === 0 && ids.length === 0)) {
      throw new Error('Usage: node tools/vfx.mjs bind <slug> "<q1>" ["<q2>" ...] [--ids a.b,c.d] [--domain <d>] [--archetype <a|v|h|c|t>] [--mcp] [--limit 5] [--replace] [--no-prewarm] [--json]');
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
      const warmed = res.prewarmed > 0 ? ` (prewarmed ${res.prewarmed} script(s))` : '';
      const arch = res.subjectArchetype ? ` [archetype=${res.subjectArchetype}]` : '';
      out(`[vfx] Bound ${res.vfx.effects.length} OpenVFX effect(s) into ${res.gameJson}${arch}${warmed}:`);
      for (const m of res.matches) {
        const warn = m.warning ? ` [${m.warning}]` : '';
        const alts = m.alternatives?.length ? ` (alts: ${m.alternatives.join(', ')})` : '';
        out(`  - "${m.query}" -> ${m.id ?? 'none'} (p=${Number(m.p ?? 0).toFixed(2)}, ${m.review ?? '?'})${warn}${alts} | ${m.stageCode ?? ''}`);
      }
      if (ids.length > 0) out(`  - Explicit IDs: ${ids.join(', ')}`);
      const specEntries = Object.entries(res.specs ?? {});
      if (specEntries.length > 0) {
        out('\nBound Effect Specs (use / timing / params / variants):');
        for (const [id, s] of specEntries) {
          const p = s.params.length ? ` params=[${s.params.join(',')}]` : '';
          const v = s.variants.length ? ` variants=[${s.variants.join(',')}]` : '';
          out(`  * ${id} (${s.timing}, ${s.duration ?? '?'}s): ${s.use}${p}${v}`);
        }
      }
    }
    return 0;
  }

  if (['list', 'verify', 'update', 'add'].includes(command) && !args.includes('--to')) {
    return run([...args, '--to', path.join(ROOT, 'engine')], out);
  }
  return run(args, out);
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
