/**
 * OpenVFX bundling helpers for `tools/build.mjs`:
 * - esbuild global shim deduplicating `engine/vfx/` against `globalThis.OpenVFX`
 * - host-scoped slim runtime with automatic fallback to `openvfx.js`
 * - single-URL `meta.vfx.bundleUrl` and CDN/inline script injection
 */

import path from 'node:path';
import { ROOT } from './cli.mjs';
import {
  OPENVFX_RUNTIME_URL,
  effectScriptUrl,
  fetchCachedOpenVfxScript,
  hostRuntimeUrl,
} from './openvfx-api.mjs';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function hasRemoteOpenVfx(meta) {
  return Boolean(
    meta?.vfx && (
      (typeof meta.vfx.bundleUrl === 'string' && meta.vfx.bundleUrl.trim().length > 0) ||
      (Array.isArray(meta.vfx.scripts) && meta.vfx.scripts.length > 0) ||
      (Array.isArray(meta.vfx.effects) && meta.vfx.effects.length > 0)
    ),
  );
}

/**
 * When a game binds OpenVFX Website API scripts (`game.json` `"vfx"`), `openvfx.js` is already loaded
 * onto `globalThis.OpenVFX` before the game bundle executes. This esbuild plugin shims local `engine/vfx/`
 * runtime modules to `globalThis.OpenVFX`, eliminating ~350 KB of duplicate bundled runtime code.
 */
export function openvfxGlobalShimPlugin() {
  const vfxRoot = path.join(ROOT, 'engine', 'vfx').replace(/\\/g, '/');
  const shims = {
    'core/player.ts': 'const O = globalThis.OpenVFX; export const createVfx = O.createVfx, resolveLook = O.resolveLook, view2d = O.view2d;',
    'core/glsl.ts': 'const G = globalThis.OpenVFX.glsl; export const MARK_FLOATS = G.MARK_FLOATS, RIBBON_FLOATS = G.RIBBON_FLOATS; export default G;',
    'core/types.ts': 'const O = globalThis.OpenVFX; export const MARK_SHAPES = O.MARK_SHAPES;',
    'core/index.ts': 'const O = globalThis.OpenVFX; export const { createVfx, resolveLook, view2d, compose, sequence, defineEffect, defineShape, effectsById, CATEGORIES, glsl, isPicture, mergeStyles, parseColor, rampAt, rampOf, recolour, styledLook, styledTheme, elementFrom, makeElement, makeTheme, mixElements, mixThemes, permute, themeFrom, describeEffect, hash, hash01, noise1, Rng, Frame, Place, PICTURE_MARK, ease, clamp01, lerp, keys, fade, bump, at, fall, maxOf, TAU, MARK_SHAPES, ROLES, PART_ROLES, SOUND_NAMES } = O;',
    'core/mix.ts': 'const O = globalThis.OpenVFX; export const { elementFrom, makeElement, makeTheme, mixElements, mixThemes, permute, themeFrom } = O;',
    'effects/index.ts': 'export const EFFECTS = globalThis.OpenVFX.EFFECTS;',
    'elements/index.ts': 'const O = globalThis.OpenVFX; export const { ELEMENTS, fire, ice, lightning, water, earth, wind, poison, holy, shadow, arcane, nature, blood } = O;',
    'events/bindings.ts': 'export const BINDINGS = globalThis.OpenVFX.BINDINGS;',
    'themes/index.ts': 'const O = globalThis.OpenVFX; export const { THEMES, ALL_THEMES, neon, pixel, toon, anime, cinematic, grim, ink, storybook } = O;',
    'themes/neon.ts': 'export const neon = globalThis.OpenVFX.neon;',
    'themes/pixel.ts': 'export const pixel = globalThis.OpenVFX.pixel;',
    'themes/toon.ts': 'export const toon = globalThis.OpenVFX.toon;',
    'hosts/opengames2d.ts': 'const O = globalThis.OpenVFX; export const { mountOpenGames2D, createOpenGamesBridge, ENGINE_SOUNDS } = O;',
    'hosts/opengames-canvas.ts': 'export const mountOpenGamesCanvas = globalThis.OpenVFX.mountOpenGamesCanvas;',
    'hosts/opengames3d.ts': 'export const mountOpenGames3D = globalThis.OpenVFX.mountOpenGames3D;',
    'hosts/sound.ts': 'const O = globalThis.OpenVFX; export const { createSynth, fetchSoundFiles } = O;',
  };
  return {
    name: 'openvfx-global-shim',
    setup(build) {
      build.onResolve({ filter: /vfx\// }, (args) => {
        if (!args.resolveDir) return null;
        const resolved = path.resolve(args.resolveDir, args.path).replace(/\\/g, '/');
        if (!resolved.startsWith(`${vfxRoot}/`)) return null;
        const rel = resolved.slice(vfxRoot.length + 1);
        if (Object.hasOwn(shims, rel)) {
          return { path: rel, namespace: 'openvfx-shim' };
        }
        return null;
      });
      build.onLoad({ filter: /.*/, namespace: 'openvfx-shim' }, (args) => ({
        contents: shims[args.path],
        loader: 'js',
      }));
    },
  };
}

export async function buildOpenVfxScriptsHtml(meta, opts = {}) {
  const vfx = meta?.vfx;
  if (!vfx || typeof vfx !== 'object') return { html: '', count: 0 };
  const useCdn = Boolean(opts.cdn || vfx.mode === 'cdn');
  const fetchOpts = { cacheDir: opts.vfxCacheDir, fetchImpl: opts.vfxFetchImpl };

  // Support single-URL pre-bundled OpenVFX endpoint (`meta.vfx.bundleUrl`) if configured
  if (typeof vfx.bundleUrl === 'string' && vfx.bundleUrl.trim()) {
    const bundleUrl = vfx.bundleUrl.trim();
    if (useCdn) {
      return { html: `<script src="${escapeHtml(bundleUrl)}"></script>`, count: 1 };
    }
    const { code } = await fetchCachedOpenVfxScript(bundleUrl, fetchOpts);
    const safe = code.replace(/<\/script/gi, '<\\/script');
    return { html: `<script data-openvfx="${escapeHtml(bundleUrl)}">\n${safe}\n</script>`, count: 1 };
  }

  const scriptUrls = new Set();
  if (Array.isArray(vfx.scripts)) {
    for (const s of vfx.scripts) {
      if (typeof s === 'string' && s.trim()) scriptUrls.add(s.trim());
    }
  }
  if (Array.isArray(vfx.effects)) {
    for (const id of vfx.effects) {
      if (typeof id === 'string' && id.trim()) scriptUrls.add(effectScriptUrl(id.trim()));
    }
  }
  if (scriptUrls.size === 0) return { html: '', count: 0 };

  const configuredRuntime = typeof vfx.runtime === 'string' && vfx.runtime.trim() ? vfx.runtime.trim() : OPENVFX_RUNTIME_URL;
  const slimCandidate = hostRuntimeUrl(meta?.mode);
  const canSlim = configuredRuntime === OPENVFX_RUNTIME_URL && slimCandidate !== OPENVFX_RUNTIME_URL;
  const wantSlimCdn = Boolean(opts.preferSlimRuntime || vfx.slim) && canSlim;
  const wantSlimInline = (opts.preferSlimRuntime !== false && vfx.slim !== false) && canSlim;
  const effectScripts = Array.from(scriptUrls).filter((u) => u !== configuredRuntime && u !== slimCandidate);

  if (useCdn) {
    const runtimeUrl = wantSlimCdn ? slimCandidate : configuredRuntime;
    const ordered = [runtimeUrl, ...effectScripts];
    return {
      html: ordered.map((u) => `<script src="${escapeHtml(u)}"></script>`).join('\n'),
      count: ordered.length,
    };
  }

  // Inline mode: prefer host-scoped slim runtime by default (automatically falling back to `openvfx.js` on HTTP 404 / fetch error)
  let runtimeUrl = configuredRuntime;
  let runtimeCode;
  if (wantSlimInline) {
    try {
      const res = await fetchCachedOpenVfxScript(slimCandidate, fetchOpts);
      runtimeUrl = slimCandidate;
      runtimeCode = res.code;
    } catch {
      const res = await fetchCachedOpenVfxScript(OPENVFX_RUNTIME_URL, fetchOpts);
      runtimeUrl = OPENVFX_RUNTIME_URL;
      runtimeCode = res.code;
    }
  } else {
    const res = await fetchCachedOpenVfxScript(configuredRuntime, fetchOpts);
    runtimeCode = res.code;
  }

  const tags = [
    `<script data-openvfx="${escapeHtml(runtimeUrl)}">\n${runtimeCode.replace(/<\/script/gi, '<\\/script')}\n</script>`,
  ];
  for (const url of effectScripts) {
    const { code } = await fetchCachedOpenVfxScript(url, fetchOpts);
    const safe = code.replace(/<\/script/gi, '<\\/script');
    tags.push(`<script data-openvfx="${escapeHtml(url)}">\n${safe}\n</script>`);
  }
  return { html: tags.join('\n'), count: tags.length };
}
