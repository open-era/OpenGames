import type { GameMeta, RenderFrameContext } from '../core/types.ts';
import { getRuntimeCameraJuice, getRuntimeVfxDensity } from '../core/runtime-recipes-ext.ts';
import type { EffectDef, Handle, PlayOptions, Step, Theme } from '../vfx/core/types.ts';
import type { Vfx } from '../vfx/core/player.ts';
import { EFFECTS } from '../vfx/effects/index.ts';
import { BINDINGS } from '../vfx/events/bindings.ts';
import { fetchSoundFiles } from '../vfx/hosts/sound.ts';
import type { OpenGamesBridge, OpenGamesOptions, OpenGamesStats } from '../vfx/hosts/opengames2d.ts';
import { neon, pixel, toon } from '../vfx/themes/index.ts';

export type StageVfxOptions = Partial<OpenGamesOptions>;
export interface StageVfxHost extends OpenGamesBridge { draw(): void }
type Mount = (options: OpenGamesOptions) => StageVfxHost;

/** Select the closest OpenVFX theme. A stage or a single play can override it. */
function defaultTheme(meta: Partial<GameMeta>): Theme {
  const art = meta.artStyle ?? meta.preset ?? '';
  if (art.includes('pixel') || art === 'retro-crt' || meta.vfxDensity === 'retro-pixel-burst') return pixel;
  if (meta.mode === 'canvas2d' || /toon|cel-|comic|storybook|pastel|parchment|sunny/.test(art)) return toon;
  return neon;
}

/**
 * One OpenVFX host per stage, mounted on first use. The stage owns the clock,
 * draw order and resource lifetime. The game just plays effects from render().
 */
export class StageVfx {
  private readonly mount: Mount;
  private readonly options: OpenGamesOptions;
  private readonly zoomScale: number;
  private host: StageVfxHost | null = null;
  private frame: RenderFrameContext | null = null;
  private drawn = false;

  constructor(mount: Mount, meta: Partial<GameMeta> = {}, options: StageVfxOptions = {}) {
    this.mount = mount;
    this.zoomScale = getRuntimeCameraJuice(meta.cameraJuice).zoomPunchScale;
    this.options = {
      ...options,
      theme: options.theme ?? defaultTheme(meta),
      effects: options.effects ?? EFFECTS,
      events: options.events ? { ...BINDINGS, ...options.events } : BINDINGS,
      density: options.density ?? getRuntimeVfxDensity(meta.vfxDensity),
      on: { warn: message => console.warn(message), ...options.on },
    };
  }

  /** @internal Called before the game's events, even on paused frames. */
  beginFrame(frame: RenderFrameContext): void {
    if (this.frame && (frame.runId !== this.frame.runId || frame.time < this.frame.time)) {
      // A restart may land at the same timestamp. Clear sequence handles, sounds,
      // camera punch and the player's seed counter along with the old world.
      this.clear();
    }
    this.frame = frame;
    this.drawn = false;
    if (this.host) this.update(this.host, frame);
  }

  private update(host: StageVfxHost, frame: RenderFrameContext): void {
    if (frame.audio) host.useAudio(frame.audio);
    host.update(frame);
  }

  private get current(): StageVfxHost {
    if (!this.host) {
      const frame = this.frame;
      this.host = this.mount({
        ...this.options,
        seed: this.options.seed ?? frame?.seed,
        sound: this.options.sound ?? Boolean(frame?.audio),
      });
      if (frame) this.update(this.host, frame);
    }
    return this.host;
  }

  /** The live OpenVFX player. Read it again after a reduced-motion change. */
  get player(): Vfx { return this.current.vfx; }
  get active(): number { return this.host?.vfx.active ?? 0; }
  get stats(): Readonly<OpenGamesStats> | null { return this.host?.stats ?? null; }
  get zoom(): number {
    return this.frame?.reducedMotion ? 1 : 1 + ((this.host?.zoom ?? 1) - 1) * this.zoomScale;
  }

  play(effect: string | EffectDef, options?: PlayOptions): Handle {
    return this.current.play(effect, options);
  }

  cue(event: string, options?: PlayOptions): Handle {
    return this.current.cue(event, options);
  }

  sequence(steps: readonly Step[], shared?: PlayOptions): Handle {
    return this.current.sequence(steps, shared);
  }

  compose(steps: readonly Step[], shared?: PlayOptions): Handle {
    return this.current.compose(steps, shared);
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
    this.host?.dispose();
    this.host = null;
  }

  /** @internal */
  dispose(): void {
    this.clear();
    this.frame = null;
  }
}
