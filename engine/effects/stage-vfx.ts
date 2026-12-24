import type { GameMeta, RenderFrameContext } from '../core/types.ts';
import { getRuntimeCameraJuice, getRuntimeVfxDensity } from '../core/runtime-recipes-ext.ts';
import type { EffectDef, Element, Handle, PlayOptions, Step, Theme } from '../vfx/core/types.ts';
import type { Vfx } from '../vfx/core/player.ts';
import { EFFECTS } from '../vfx/effects/index.ts';
import { BINDINGS } from '../vfx/events/bindings.ts';
import { fetchSoundFiles } from '../vfx/hosts/sound.ts';
import type { OpenGamesBridge, OpenGamesOptions, OpenGamesStats } from '../vfx/hosts/opengames2d.ts';
import { neon, pixel, toon } from '../vfx/themes/index.ts';
import { mergeRemoteEffects, resolveVfxElement, resolveVfxTheme } from './openvfx-api.ts';

export type StagePlayOptions = Omit<PlayOptions, 'element'> & { element?: Element | string };
export type StageTrackOptions = StagePlayOptions & { z?: number };
export type StagePopupOptions = StagePlayOptions & {
  effect?: string;
  targetKey?: string;
  throttleSec?: number;
  minY?: number;
  scatter?: number;
};
export interface StageVfxOptions extends Partial<OpenGamesOptions> {
  /** Extra game-specific effects appended to the installed + OpenVFX API effects. */
  extraEffects?: readonly EffectDef[];
  /** Disable external relative path/matter fetches by default in single-file offline HTML5 builds. */
  paths?: boolean | string;
  matterSheets?: boolean | string;
}
export interface StageVfxHost extends OpenGamesBridge { draw(): void }
type Mount = (options: OpenGamesOptions) => StageVfxHost;

/** Select the closest OpenVFX theme (using all 8 themes when openvfx.ai runtime is loaded). */
export function defaultVfxTheme(meta: Partial<GameMeta>): Theme {
  const art = meta.artStyle ?? meta.preset ?? '';
  if (
    meta.vfxDensity === 'retro-pixel-burst' ||
    /pixel|retro-crt|retro-gb|retro-ega|retro-cga|retro-c64|retro-dos|retro-amiga|monochrome-1bit/.test(art)
  ) return resolveVfxTheme('pixel') ?? pixel;
  if (/sumi-e|ink-cel|ukiyo|linocut|woodcut|copperplate|noir-charcoal|monochrome-manga|chalkboard|blueprint/.test(art)) {
    return resolveVfxTheme('ink') ?? toon;
  }
  if (/anime|cel-comic|comic-halftone|pop-art|rubberhose/.test(art)) {
    return resolveVfxTheme('anime') ?? toon;
  }
  if (/dark-gothic|tarot-occult|alchemy-manuscript|obsidian-gold|neon-noir/.test(art)) {
    return resolveVfxTheme('grim') ?? neon;
  }
  if (/storybook|watercolor|gouache|parchment|pastel|kawaii|botanical|folk-paper|papercraft|paper-theater|embroidered|tapestry|tabletop-wood/.test(art)) {
    return resolveVfxTheme('storybook') ?? toon;
  }
  if (/orbital-hdr|tactical-clean|cassette-futurism|art-deco|kintsugi|terracotta|porcelain|mayan-jade/.test(art)) {
    return resolveVfxTheme('cinematic') ?? neon;
  }
  if (meta.mode === 'canvas2d' || /toon|sunny|bauhaus|risograph|zine/.test(art)) {
    return resolveVfxTheme('toon') ?? toon;
  }
  return resolveVfxTheme('neon') ?? neon;
}

export interface ShowcaseVfxItem {
  readonly key?: string;
  readonly effect: string;
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  readonly options?: StagePlayOptions;
  /** Re-trigger cadence in seconds for one-shot effects (default 0.72s). Ignored when `sustained: true`. */
  readonly period?: number;
  /** Keep a single sustained handle alive instead of re-triggering. */
  readonly sustained?: boolean;
}

/** Derive an OpenVFX game profile (camera view + light/dark backdrop) from GameMeta when remote runtime is active. */
export function defaultVfxProfile(meta: Partial<GameMeta>): Record<string, string> | undefined {
  const cam = meta.cameraStyle ?? '';
  const art = meta.artStyle ?? meta.preset ?? '';
  const profile: Record<string, string> = {};
  if (meta.mode === '3d') profile.view = '3d';
  else if (/iso|axonometric|dimetric/.test(cam)) profile.view = 'iso';
  else if (/top-down|overhead|bird|tabletop|board/.test(cam)) profile.view = 'top';
  else if (/side|platform|2d-scroll/.test(cam)) profile.view = 'side';
  if (/parchment|watercolor|gouache|pastel|botanical|paper|porcelain|zen-sand|cartographic|gongbi|storybook|sunny/.test(art)) {
    profile.backdrop = 'light';
  } else if (/neon|gothic|orbital|noir|obsidian|crt|tarot|chalkboard/.test(art)) {
    profile.backdrop = 'dark';
  }
  return Object.keys(profile).length > 0 ? profile : undefined;
}

function normalizePlayOptions(options?: StagePlayOptions): PlayOptions | undefined {
  if (!options || typeof options.element !== 'string') return options as PlayOptions | undefined;
  return { ...options, element: resolveVfxElement(options.element) };
}

/**
 * One OpenVFX host per stage, mounted on first use. Automatically bridges `globalThis.OpenVFX`
 * when effects are loaded from https://openvfx.ai/ via `game.json` (`vfx.scripts`) or CDN script tags,
 * falling back cleanly to the built-in offline effects.
 */
export class StageVfx {
  private readonly mount: Mount;
  private readonly options: OpenGamesOptions;
  private readonly explicitEffects: boolean;
  private readonly extraEffects: readonly EffectDef[];
  private readonly registered: EffectDef[] = [];
  private readonly zoomScale: number;
  private readonly showcaseState = new Map<string, { lastAt: number; handle: Handle }>();
  private readonly tracked = new Map<string, Handle>();
  private readonly popupLastByTarget = new Map<string, number>();
  private readonly recentPopups: { time: number; x: number; y: number; ox: number; oy: number }[] = [];
  private host: StageVfxHost | null = null;
  private frame: RenderFrameContext | null = null;
  private drawn = false;

  constructor(mount: Mount, meta: Partial<GameMeta> = {}, options: StageVfxOptions = {}) {
    this.mount = mount;
    this.zoomScale = getRuntimeCameraJuice(meta.cameraJuice).zoomPunchScale;
    const { extraEffects, ...rest } = options;
    this.explicitEffects = rest.effects !== undefined;
    this.extraEffects = extraEffects ?? [];
    const derivedProfile = defaultVfxProfile(meta);
    const existingProfile = (rest as Record<string, unknown>).profile as Record<string, unknown> | undefined;
    const mergedProfile = derivedProfile || existingProfile ? { ...derivedProfile, ...existingProfile } : undefined;
    this.options = {
      paths: false,
      matterSheets: false,
      feel: false,
      ...rest,
      theme: rest.theme ?? defaultVfxTheme(meta),
      effects: rest.effects ?? EFFECTS,
      events: rest.events ? { ...BINDINGS, ...rest.events } : BINDINGS,
      density: rest.density ?? getRuntimeVfxDensity(meta.vfxDensity),
      ...(mergedProfile ? { profile: mergedProfile } : {}),
      on: { warn: message => console.warn(message), ...rest.on },
    } as OpenGamesOptions;
  }

  /** Register additional effects on this stage (persists across run restarts). */
  add(effects: EffectDef | readonly EffectDef[]): void {
    const list = Array.isArray(effects) ? effects : [effects];
    this.registered.push(...list);
    const vfx = this.host?.vfx as (Vfx & { add?: (e: readonly EffectDef[]) => void }) | undefined;
    vfx?.add?.(list);
  }

  /** @internal Called before the game's events, even on paused frames. */
  beginFrame(frame: RenderFrameContext): void {
    if (this.frame && (frame.runId !== this.frame.runId || frame.time < this.frame.time)) {
      // A restart may land at the same timestamp. Clear sequence handles, sounds,
      // camera punch and the player's seed counter along with the old world.
      this.clear();
    } else if (this.frame && frame.reducedMotion !== this.frame.reducedMotion) {
      // Reduced-motion rebuild resets active effects inside host.update(frame);
      // clear tracked handles and popup/showcase state so nothing stale persists.
      this.tracked.clear();
      this.popupLastByTarget.clear();
      this.recentPopups.length = 0;
      this.showcaseState.clear();
    }
    this.frame = frame;
    this.drawn = false;
    if (this.host) this.update(this.host, frame);
  }

  private update(host: StageVfxHost, frame: RenderFrameContext): void {
    if (frame.audio) host.useAudio(frame.audio);
    host.update(frame);
  }

  private resolveEffects(): readonly EffectDef[] {
    const base = this.explicitEffects
      ? (this.options.effects ?? EFFECTS)
      : mergeRemoteEffects(this.options.effects ?? EFFECTS);
    if (this.extraEffects.length === 0 && this.registered.length === 0) return base;
    return [...base, ...this.extraEffects, ...this.registered];
  }

  private get current(): StageVfxHost {
    if (!this.host) {
      const frame = this.frame;
      const defaultSound = frame
        ? Boolean(frame.audio)
        : typeof (globalThis as { AudioContext?: unknown }).AudioContext !== 'undefined';
      this.host = this.mount({
        ...this.options,
        effects: this.resolveEffects(),
        seed: this.options.seed ?? frame?.seed,
        sound: this.options.sound ?? defaultSound,
      });
      if (frame) this.update(this.host, frame);
    }
    return this.host;
  }

  /**
   * Mount the host if needed, briefly instantiate each bound effect silently off-screen at age ~0.15s,
   * draw once so WebGL compiles all effect shaders upfront during boot/warmup, then clear active instances
   * while keeping the mounted host and compiled shader pools intact.
   * 100% safe when called before `beginFrame` or without canvas/audio.
   */
  prewarm(): void {
    try {
      const host = this.current;
      const effects = this.resolveEffects();
      if (effects.length === 0) return;
      const hasDom = typeof document !== 'undefined';
      for (const def of effects) {
        if (!hasDom && def.needs?.includes('text')) continue;
        const rawDur = Number.isFinite(def.duration) && def.duration > 0 ? def.duration : 0.6;
        const offset = Math.min(0.15, rawDur * 0.35);
        try {
          host.play(def, {
            x: 0,
            y: -9999,
            z: 0,
            offset,
            shake: 0,
            hitstop: 0,
            zoom: 0,
            volume: 0,
            light: 0,
            flash: 0,
            ...(def.needs?.includes('text') ? { text: '0' } : {}),
          });
        } catch {
          /* skip individual effect if headless/missing DOM */
        }
      }
      try {
        host.draw();
      } catch {
        /* headless/no-canvas fallback */
      }
      host.vfx.clear();
      try {
        host.draw();
      } catch {
        /* headless/no-canvas fallback */
      }
      this.drawn = false;
    } catch {
      /* safe fallback when called without canvas/WebGL/audio */
    }
  }

  /** The live OpenVFX player. Read it again after a reduced-motion change. */
  get player(): Vfx { return this.current.vfx; }
  get active(): number { return this.host?.vfx.active ?? 0; }
  get stats(): Readonly<OpenGamesStats> | null { return this.host?.stats ?? null; }
  get zoom(): number {
    return this.frame?.reducedMotion ? 1 : 1 + ((this.host?.zoom ?? 1) - 1) * this.zoomScale;
  }

  play(effect: string | EffectDef, options?: StagePlayOptions): Handle {
    return this.current.play(effect, normalizePlayOptions(options));
  }

  cue(event: string, options?: StagePlayOptions): Handle {
    return this.current.cue(event, normalizePlayOptions(options));
  }

  sequence(steps: readonly Step[], shared?: StagePlayOptions): Handle {
    return this.current.sequence(steps, normalizePlayOptions(shared));
  }

  compose(steps: readonly Step[], shared?: StagePlayOptions): Handle {
    return this.current.compose(steps, normalizePlayOptions(shared));
  }

  /**
   * Bind a sustained/looping effect to a moving actor by key.
   * Starts at `(x, y, z)` when `active` becomes true, moves via `handle.moveTo(x, y, z)` every frame
   * while alive, and stops cleanly when `active` becomes false.
   */
  track(
    key: string,
    effect: string | EffectDef,
    x: number,
    y: number,
    active: boolean,
    options?: StageTrackOptions,
  ): Handle | null {
    const existing = this.tracked.get(key);
    if (!active) {
      if (existing) {
        if (existing.alive) existing.stop();
        this.tracked.delete(key);
      }
      return null;
    }
    const z = options?.z;
    if (existing && existing.alive) {
      existing.moveTo(x, y, z);
      return existing;
    }
    const handle = this.play(effect, {
      ...options,
      x,
      y,
      ...(z !== undefined ? { z } : {}),
    });
    if (handle.alive) {
      this.tracked.set(key, handle);
      return handle;
    }
    this.tracked.delete(key);
    return null;
  }

  private hasEffect(id: string): boolean {
    return this.resolveEffects().some((e) => e.id === id);
  }

  /**
   * Spawn a floating combat/score popup with built-in per-target throttling, deterministic radial/vertical
   * anti-overlap staggering (0.45s / 32-unit window), and optional `minY` HUD clamping.
   */
  popup(text: string, x: number, y: number, options?: StagePopupOptions): Handle | null {
    const now = this.frame?.time ?? 0;
    const throttleSec = options?.throttleSec ?? 0.11;
    if (options?.targetKey !== undefined && throttleSec > 0) {
      const lastAt = this.popupLastByTarget.get(options.targetKey);
      if (lastAt !== undefined && now >= lastAt && now - lastAt < throttleSec) {
        return null;
      }
      this.popupLastByTarget.set(options.targetKey, now);
    }

    for (let i = this.recentPopups.length - 1; i >= 0; i--) {
      const entry = this.recentPopups[i]!;
      if (now < entry.time || now - entry.time > 0.45) {
        this.recentPopups.splice(i, 1);
      }
    }

    let nearby = 0;
    for (let i = 0; i < this.recentPopups.length; i++) {
      const p = this.recentPopups[i]!;
      if (Math.hypot(x - p.ox, y - p.oy) <= 32 || Math.hypot(x - p.x, y - p.y) <= 32) {
        nearby++;
      }
    }

    const step = options?.scatter !== undefined ? Math.max(0, options.scatter) : 18;
    let px = x;
    let py = y;
    if (nearby > 0 && step > 0) {
      const side = nearby % 2 === 1 ? 1 : -1;
      const ring = Math.ceil(nearby / 2);
      const angle = side * (0.55 + (ring - 1) * 0.25);
      px = x + Math.sin(angle) * step * (0.9 + ring * 0.45);
      py = y - Math.cos(angle * 0.6) * step * (0.65 * ring + (nearby % 2 === 0 ? 0.35 : 0));
    }
    if (options?.minY !== undefined) {
      py = Math.max(options.minY, py);
    }

    const { effect, targetKey: _targetKey, throttleSec: _throttleSec, minY: _minY, scatter: _scatter, ...playOpts } = options ?? {};
    const effectId = effect ?? (this.hasEffect('text.damage-number') ? 'text.damage-number' : 'pickup.coin');
    const handle = this.play(effectId, {
      shake: 0,
      hitstop: 0,
      ...playOpts,
      x: px,
      y: py,
      text,
    });
    this.recentPopups.push({ time: now, x: px, y: py, ox: x, oy: y });
    return handle.alive ? handle : null;
  }

  /**
   * Keep a set of showcase VFX reliably alive and mid-peak during `?scene=gallery` renders.
   * Uses each effect's effective duration (`duration / speed * 0.34` 3-overlap cadence + `0.24` initial pre-roll)
   * when `period` is omitted so short effects (0.18s muzzle flashes, 0.42s slashes/trails) are ALWAYS at peak brightness.
   */
  showcase(items: readonly ShowcaseVfxItem[], timeSec: number): void {
    const effects = this.resolveEffects();
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const k = item.key ?? `${i}:${item.effect}`;
      const prev = this.showcaseState.get(k);
      if (item.sustained) {
        if (!prev || !prev.handle.alive) {
          const handle = this.play(item.effect, {
            ...item.options,
            x: item.x,
            y: item.y,
            ...(item.z !== undefined ? { z: item.z } : {}),
            shake: 0,
            hitstop: 0,
          });
          this.showcaseState.set(k, { lastAt: timeSec, handle });
        } else {
          prev.handle.moveTo(item.x, item.y, item.z);
        }
        continue;
      }
      const def = effects.find((e) => e.id === item.effect);
      const rawDur = def && Number.isFinite(def.duration) && def.duration > 0 ? def.duration : 0.6;
      const spd = item.options?.speed && item.options.speed > 0 ? item.options.speed : 1;
      const effDur = rawDur / spd;
      const isTextEffect = item.effect.startsWith('text.') || Boolean(item.options?.text);
      const period = item.period ?? (
        isTextEffect
          ? Math.max(0.55, effDur * 0.95)
          : Math.max(0.08, Math.min(0.42, effDur * 0.34))
      );
      const dtSinceLast = prev ? timeSec - prev.lastAt : Infinity;
      const needsFire = !prev || dtSinceLast < 0 || dtSinceLast >= period || !prev.handle.alive;
      if (needsFire) {
        // When invoked on frame 0 or after a large single-step jump (e.g. headless gallery capture),
        // pre-roll to ~28% peak age so short-lived effects (slash.arc, lightning.strike, muzzle flashes)
        // are always rendered at peak brightness instead of invisible age=0.
        const jumped = !prev || dtSinceLast > period * 1.25 || !prev.handle.alive;
        const peakAge = (def as { peakAgeSec?: number } | undefined)?.peakAgeSec;
        const preRoll = jumped
          ? (typeof peakAge === 'number' && Number.isFinite(peakAge) && peakAge >= 0 ? peakAge : Math.min(0.28, rawDur * 0.28))
          : 0;
        const handle = this.play(item.effect, {
          ...(preRoll > 0 ? { offset: preRoll } : {}),
          ...item.options,
          x: item.x,
          y: item.y,
          ...(item.z !== undefined ? { z: item.z } : {}),
          shake: 0,
          hitstop: 0,
        });
        this.showcaseState.set(k, { lastAt: timeSec, handle });
      }
    }
  }

  preload(urls: Iterable<string>): Promise<string[]> {
    // Preloading during setup must not mount a player before we know the run's seed and audio director.
    return this.host ? this.host.preload(urls) : fetchSoundFiles(urls);
  }

  /** Draw once here, or let endFrame draw over the world. 3D also syncs the final empty frame. */
  draw(): void {
    if (!this.host || this.drawn) return;
    this.drawn = true;
    this.host.draw();
  }

  clear(): void {
    for (const h of this.tracked.values()) {
      if (h.alive) h.stop();
    }
    this.tracked.clear();
    this.popupLastByTarget.clear();
    this.recentPopups.length = 0;
    this.showcaseState.clear();
    this.host?.dispose();
    this.host = null;
  }

  /** @internal */
  dispose(): void {
    this.clear();
    this.frame = null;
  }
}
