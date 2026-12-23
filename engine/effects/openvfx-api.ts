/**
 * Lightweight runtime bridge for the OpenVFX Website API & CDN (https://openvfx.ai/).
 * Zero vendored effect bloat: reads `globalThis.OpenVFX` when loaded from openvfx.ai
 * (either via `<script src="https://openvfx.ai/registry/dist/v0/...">` or inlined by `build.mjs`),
 * and provides direct typed helpers for `/api/search` and element/theme resolution.
 */

import type { EffectDef, Element, Theme } from '../vfx/core/types.ts';
import type { OpenGames2DHost, OpenGamesOptions, Stage2DLike } from '../vfx/hosts/opengames2d.ts';
import type { OpenGamesCanvasHost, StageCanvas2DLike } from '../vfx/hosts/opengames-canvas.ts';
import type { mountOpenGames3D, OpenGames3DHost, OpenGames3DOptions, Stage3DLike } from '../vfx/hosts/opengames3d.ts';
import { ELEMENTS } from '../vfx/elements/index.ts';

export const OPENVFX_API_SEARCH_URL = 'https://openvfx.ai/api/search';
export const OPENVFX_MCP_URL = 'https://openvfx.ai/mcp';
export const OPENVFX_CDN_RUNTIME_URL = 'https://openvfx.ai/registry/dist/v0/openvfx.js';

export interface RemoteOpenVfxGlobal {
  readonly VERSION?: string;
  readonly EFFECTS?: readonly EffectDef[];
  readonly ELEMENTS?: readonly Element[];
  readonly THEMES?: readonly Theme[];
  readonly ALL_THEMES?: readonly Theme[];
  readonly BINDINGS?: Readonly<Record<string, unknown>>;
  readonly neon?: Theme;
  readonly pixel?: Theme;
  readonly toon?: Theme;
  readonly anime?: Theme;
  readonly cinematic?: Theme;
  readonly grim?: Theme;
  readonly ink?: Theme;
  readonly storybook?: Theme;
  mountOpenGames2D?(stage: Stage2DLike, options: OpenGamesOptions): OpenGames2DHost;
  mountOpenGamesCanvas?(stage: StageCanvas2DLike, options: OpenGamesOptions): OpenGamesCanvasHost;
  mountOpenGames3D?(three: Parameters<typeof mountOpenGames3D>[0], stage: Stage3DLike, options: OpenGames3DOptions): OpenGames3DHost;
}

/** Return the OpenVFX global runtime if loaded via openvfx.ai CDN or build.mjs `vfx` scripts. */
export function getRemoteOpenVfx(): RemoteOpenVfxGlobal | null {
  const g = (globalThis as { OpenVFX?: RemoteOpenVfxGlobal }).OpenVFX;
  return g && typeof g === 'object' ? g : null;
}

/** Resolve an elemental palette by string ID (e.g. `'fire'`, `'ice'`, `'arcane'`) or pass through an `Element`. */
export function resolveVfxElement(element?: Element | string): Element | undefined {
  if (!element) return undefined;
  if (typeof element !== 'string') return element;
  const remote = getRemoteOpenVfx()?.ELEMENTS;
  const fromRemote = remote?.find((e) => e.id === element);
  if (fromRemote) return fromRemote;
  return ELEMENTS.find((e) => e.id === element);
}

/** Resolve an OpenVFX theme by ID (`neon`, `pixel`, `toon`, `anime`, `cinematic`, `grim`, `ink`, `storybook`). */
export function resolveVfxTheme(id: string): Theme | undefined {
  const remote = getRemoteOpenVfx();
  const list = remote?.ALL_THEMES ?? remote?.THEMES;
  return list?.find((t) => t.id === id);
}

/** Merge remote openvfx.ai effects with any base effects, preferring the remote API versions by ID. */
export function mergeRemoteEffects(base: readonly EffectDef[]): readonly EffectDef[] {
  const remote = getRemoteOpenVfx()?.EFFECTS;
  if (!remote || remote.length === 0) return base;
  const byId = new Map<string, EffectDef>();
  for (const e of base) byId.set(e.id, e);
  for (const e of remote) byId.set(e.id, e);
  return Array.from(byId.values());
}

export interface OpenVfxSearchMatch {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly timing: string;
  readonly p: number;
  readonly code: string;
  readonly script: string;
}

/** Query the live OpenVFX Website Search API (`https://openvfx.ai/api/search`) at runtime. */
export async function queryOpenVfxApi(
  queries: readonly string[],
  opts: { limit?: number } = {},
): Promise<{ runtime: string; scripts: string[]; results: { query: string; matches: OpenVfxSearchMatch[] }[] }> {
  const url = new URL(OPENVFX_API_SEARCH_URL);
  for (const q of queries) url.searchParams.append('q', q);
  if (opts.limit) url.searchParams.set('limit', String(opts.limit));
  const res = await fetch(url.toString(), { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`OpenVFX API HTTP ${res.status}`);
  const data = (await res.json()) as {
    runtime?: string;
    scripts?: string[];
    results?: { query?: string; results?: OpenVfxSearchMatch[] }[];
  };
  const batches = Array.isArray(data.results) && data.results[0]?.query !== undefined
    ? data.results
    : [{ query: queries[0] ?? '', results: (data.results as unknown as OpenVfxSearchMatch[]) ?? [] }];
  return {
    runtime: data.runtime ?? OPENVFX_CDN_RUNTIME_URL,
    scripts: data.scripts ?? [],
    results: batches.map((b) => ({ query: b.query ?? '', matches: b.results ?? [] })),
  };
}
