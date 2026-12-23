/**
 * Text/JSON response parser for OpenVFX MCP `find_effects` tool results.
 * Extracts effect IDs, play snippets, script URLs, and optional runtime URL.
 */

const EFFECT_ID_RE = /^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/;

const MCP_NON_EFFECT_PREFIXES = new Set([
  'fx', 'vfx', 'stage', 'openvfx', 'http', 'https', 'www', 'console', 'window',
  'document', 'math', 'object', 'array', 'global', 'globalthis', 'node', 'tools',
  'game', 'index', 'dist', 'classic', 'registry', 'api',
]);
const MCP_NON_EFFECT_SUFFIXES = new Set([
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'json', 'html', 'css', 'png', 'jpg', 'svg', 'md',
  'ai', 'com', 'org', 'io', 'net', 'dev', 'play', 'cue', 'sequence', 'compose',
  'elements', 'effects', 'themes', 'find', 'map', 'filter', 'length', 'id', 'name',
]);

function isCandidateEffectId(token) {
  if (!EFFECT_ID_RE.test(token)) return false;
  const [cat, name] = token.split('.');
  if (!/^[a-z]/.test(cat) || !/^[a-z]/.test(name)) return false;
  if (MCP_NON_EFFECT_PREFIXES.has(cat) || MCP_NON_EFFECT_SUFFIXES.has(name)) return false;
  return true;
}

/**
 * Parse a text (or JSON-in-text) response from OpenVFX MCP `find_effects` into structured matches.
 * @param {string} text
 * @param {string[]} queries
 * @param {{ defaultRuntime: string, effectScriptUrl: (id: string) => string, toOpenGamesPlayCode: (code: string) => string }} helpers
 */
export function parseMcpFindEffectsText(text, queries, { defaultRuntime, effectScriptUrl, toOpenGamesPlayCode }) {
  const queryList = (Array.isArray(queries) ? queries : [queries]).map((q) => String(q).trim()).filter(Boolean);
  const raw = String(text ?? '');
  const trimmed = raw.trim();

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const batches = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.results) && parsed.results[0]?.query !== undefined
          ? parsed.results
          : [{ query: queryList[0] ?? '', results: parsed.results ?? parsed.matches ?? [] }];
      return {
        runtime: parsed.runtime ?? defaultRuntime,
        queries: batches.map((b, idx) => ({
          query: b.query ?? queryList[idx] ?? '',
          matches: (b.results ?? b.matches ?? []).map((m) => ({
            id: m.id,
            title: m.title ?? m.id,
            category: m.category ?? String(m.id || '').split('.')[0],
            timing: m.timing ?? null,
            review: m.review ?? null,
            p: Number(m.p ?? 0.8),
            script: m.script || (m.id && EFFECT_ID_RE.test(m.id) ? effectScriptUrl(m.id) : null),
            code: m.code ?? '',
            stageCode: toOpenGamesPlayCode(m.code ?? ''),
            steps: m.steps,
          })),
        })),
      };
    } catch {
      // Fall through to plain-text / markdown parser
    }
  }

  const runtimeMatch = /https:\/\/openvfx\.ai\/registry\/dist\/v0\/openvfx(?:-[a-z0-9-]+)?\.js/i.exec(raw);
  const runtime = runtimeMatch ? runtimeMatch[0] : defaultRuntime;

  const scriptById = new Map();
  const scriptRe = /https:\/\/openvfx\.ai\/registry\/dist\/v0\/classic\/effects\/([a-z0-9-]+)\/([a-z0-9-]+)\.js/gi;
  for (const m of raw.matchAll(scriptRe)) {
    scriptById.set(`${m[1].toLowerCase()}.${m[2].toLowerCase()}`, m[0]);
  }

  const codeById = new Map();
  const playRe = /((?:fx|stage\.vfx)\.(?:play|sequence|compose|cue)\([^\n]*)/g;
  for (const m of raw.matchAll(playRe)) {
    const snippet = m[1].trim().replace(/[`]+$/, '');
    const idMatch = /['"]([a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)['"]/.exec(snippet);
    if (idMatch && isCandidateEffectId(idMatch[1]) && !codeById.has(idMatch[1])) {
      codeById.set(idMatch[1], snippet);
    }
  }

  const buckets = queryList.length > 0
    ? queryList.map((q) => ({ query: q, matches: [], seen: new Set() }))
    : [{ query: '', matches: [], seen: new Set() }];

  const lowerQueries = queryList.map((q) => q.toLowerCase());
  let currentIdx = 0;
  let sawHeader = false;
  let lastMatch = null;

  const addMatch = (bucketIdx, id, line) => {
    const bucket = buckets[bucketIdx] ?? buckets[0];
    if (bucket.seen.has(id)) {
      const existing = bucket.matches.find((m) => m.id === id);
      if (existing && !existing.code && codeById.has(id)) {
        existing.code = codeById.get(id);
        existing.stageCode = toOpenGamesPlayCode(existing.code);
      }
      return existing;
    }
    bucket.seen.add(id);
    const pMatch = /\b(?:p|score)\s*[:=]\s*([0-9]+(?:\.[0-9]+)?)/i.exec(line);
    const p = pMatch ? Number(pMatch[1]) : 0.8;
    const review = /\bapproved\b/i.test(line) ? 'approved' : /\bunreviewed\b/i.test(line) ? 'unreviewed' : null;
    const timing = /\bsustained\b/i.test(line) ? 'sustained' : /\bloop\b/i.test(line) ? 'loop' : /\bonce\b/i.test(line) ? 'once' : null;
    const code = codeById.get(id) ?? '';
    const rec = {
      id,
      title: id,
      category: id.split('.')[0],
      timing,
      review,
      p,
      script: scriptById.get(id) ?? effectScriptUrl(id),
      code,
      stageCode: toOpenGamesPlayCode(code),
    };
    bucket.matches.push(rec);
    return rec;
  };

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const lineLower = line.toLowerCase();

    if (!line.startsWith('<script') && !/^(?:fx|stage\.vfx)\./.test(line) && !line.startsWith('https://')) {
      const matchedQueryIdx = lowerQueries.findIndex((q) => {
        if (!q || !lineLower.includes(q)) return false;
        const cleaned = lineLower.replace(/^#+\s*|^query\s*:\s*|^[-*\d.)\s]+|["'`:\s]+$/g, '').trim();
        return cleaned === q || /^#+\s*/.test(line) || /^query\s*:/i.test(line) || lineLower.startsWith(`"${q}"`) || lineLower.startsWith(`${q}:`);
      });
      if (matchedQueryIdx !== -1) {
        currentIdx = matchedQueryIdx;
        sawHeader = true;
        lastMatch = null;
        continue;
      }
    }

    const playLine = /((?:fx|stage\.vfx)\.(?:play|sequence|compose|cue)\([^\n]*)/.exec(line);
    if (playLine) {
      const snippet = playLine[1].trim().replace(/[`]+$/, '');
      const idInPlay = /['"]([a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)['"]/.exec(snippet);
      if (idInPlay && isCandidateEffectId(idInPlay[1])) {
        const rec = addMatch(currentIdx, idInPlay[1], line);
        if (rec) {
          rec.code = snippet;
          rec.stageCode = toOpenGamesPlayCode(snippet);
          lastMatch = rec;
        }
      } else if (lastMatch && !lastMatch.code) {
        lastMatch.code = snippet;
        lastMatch.stageCode = toOpenGamesPlayCode(snippet);
      }
      continue;
    }

    if (line.startsWith('<script') || /^https:\/\/openvfx\.ai\//.test(line)) {
      if (buckets.every((b) => b.matches.length === 0)) {
        for (const sm of line.matchAll(/classic\/effects\/([a-z0-9-]+)\/([a-z0-9-]+)\.js/gi)) {
          const derivedId = `${sm[1].toLowerCase()}.${sm[2].toLowerCase()}`;
          if (isCandidateEffectId(derivedId)) lastMatch = addMatch(currentIdx, derivedId, line);
        }
      }
      continue;
    }

    const withoutUrls = line.replace(/https?:\/\/\S+/g, ' ');
    for (const m of withoutUrls.matchAll(/\b([a-z][a-z0-9-]*\.[a-z][a-z0-9-]*)\b/g)) {
      const id = m[1].toLowerCase();
      if (isCandidateEffectId(id)) lastMatch = addMatch(currentIdx, id, line);
    }
  }

  if (!sawHeader && buckets.length > 1 && buckets[0].matches.length >= buckets.length) {
    const flat = buckets[0].matches.slice();
    for (let i = 0; i < buckets.length; i++) {
      buckets[i].matches = flat[i] ? [flat[i]] : [];
    }
  }

  return {
    runtime,
    queries: buckets.map(({ query, matches }) => ({ query, matches })),
  };
}
