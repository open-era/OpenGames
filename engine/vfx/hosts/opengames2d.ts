// Hosts for OpenGames games (github.com/open-era/OpenGames). This file holds the WebGL2 Stage2D host and the
// part every OpenGames host shares: the game's clock, camera feel through the engine's juice, sound through the
// engine's audio director, the engine's VFX density and reduced motion. hosts/opengames3d.ts and
// hosts/opengames-canvas.ts build on it.
//
// Nothing here imports the engine: the files are copied into a game under vfx/ and must type-check there, so the
// few engine members used are described structurally below. Stage2D needs `drawCustom` (added for OpenVFX).
//
//   import { getRuntimeVfxDensity } from '@engine';
//   import { mountOpenGames2D } from '../../vfx/hosts/opengames2d.ts';
//   const fx = mountOpenGames2D(stage, { theme: neon, effects: EFFECTS, events: BINDINGS, unit: 24,
//                                        density: getRuntimeVfxDensity(meta.vfxDensity) });
//   // in render(world, frame, r, events):
//   fx.update(frame);                                   // the game's clock: effects freeze in pause and hit-stop
//   stage.beginFrame(frame);
//   for (const ev of events) if (ev.kind === 'hit') fx.cue('hit.heavy', { x: ev.x, y: ev.y });
//   ...draw the world...
//   fx.draw();                                          // effects sit here in the draw order, under bloom
//   stage.endFrame(frame);
//   // in onAudio(events, audio): fx.useAudio(audio);    the engine hands its audio director out only there
//
// Positions, `target`, what `follow()` returns, a `clip` box or circle and a `floor` are all in the engine's world
// units, the ones the game's own sprites use; a floor of { y: -24 } lies 24 world units under the effect. Chains and
// groups: `fx.sequence(steps, shared)` and `fx.compose(steps, shared)` play on the current player, so a later step of
// a chain goes to the player that is current when it starts. A rebuild (reduced motion changed) or a restart of the
// game's clock clears every effect and ends every chain and group too. The game's own audio in a style's `sounds`
// (a URL or an AudioBuffer) always plays through the built-in synth, never as an engine preset; `fx.preload(urls)`
// fetches those files ahead of their first play.
import { compose, sequence } from '../core/compose.ts';
import { createVfx } from '../core/player.ts';
import type { Vfx } from '../core/player.ts';
import type { EffectDef, FeelEvent, Handle, PlayOptions, SoundEvent, SoundName, Step, Styling, VfxOptions } from '../core/types.ts';
import { createGl2Renderer, hasWarp } from '../render/gl2/renderer.ts';
import type { Gl2Renderer } from '../render/gl2/renderer.ts';
import { createSynth, fetchSoundFiles } from './sound.ts';
import type { Synth } from './sound.ts';

// ---------------------------------------------------------------- the engine, as far as effects touch it

/** The engine's juice (RenderFrameContext.juice): trauma shake and hit-stop, in the engine's own units. */
export interface JuiceLike {
  shake(trauma: number): void;
  hitstop(durationMs: number): void;
}

/** The fields of the engine's RenderFrameContext a host reads. */
export interface FrameLike {
  /** Simulation time in seconds. It stands still while the game is paused or in hit-stop. */
  readonly time: number;
  readonly reducedMotion: boolean;
  readonly juice: JuiceLike;
}

/** Engine sfx presets that match an OpenVFX sound name well. */
export type EnginePreset = 'hit' | 'explosion' | 'laser' | 'dash' | 'shoot' | 'coin' | 'chime' | 'powerup';

/** The engine's audio director, as the cartridge's onAudio receives it. */
export interface AudioLike {
  sfx(preset: EnginePreset, opts?: { pitch?: number; volume?: number; pan?: number }): void;
  getVolumes(): { readonly master: number; readonly sfx: number; readonly muted: boolean };
  /** Present on the engine's director at run time: the synth shares it, so one unlock serves both. */
  readonly context?: BaseAudioContext | null;
}

/**
 * OpenVFX sound name to engine preset, where the engine has a good match. Looping sounds and every other name
 * (thunder, slash, shield, portal, rain, rise, pop, charge, sweep) are made by the built-in synth instead.
 */
export const ENGINE_SOUNDS: Readonly<Partial<Record<SoundName, { preset: EnginePreset; pitch: number }>>> = {
  hit: { preset: 'hit', pitch: 1 },
  heavy: { preset: 'hit', pitch: 0.7 },
  explosion: { preset: 'explosion', pitch: 1 },
  zap: { preset: 'laser', pitch: 1 },
  whoosh: { preset: 'dash', pitch: 1 },
  shoot: { preset: 'shoot', pitch: 1 },
  coin: { preset: 'coin', pitch: 1 },
  sparkle: { preset: 'chime', pitch: 1 },
  heal: { preset: 'powerup', pitch: 1 },
};

// ---------------------------------------------------------------- the shared part

export interface OpenGamesOptions extends Omit<VfxOptions, 'yDown' | 'density' | 'reducedMotion' | 'sceneImage' | 'lights'> {
  /** 0..1, or the engine's recipe `getRuntimeVfxDensity(meta.vfxDensity)`, whose particleScale is used (capped at 1). */
  density?: number | { readonly particleScale: number };
  /** Send effects' shake and hit-stop to the engine's juice. Default true. */
  feel?: boolean;
  /** Play effects' sounds: engine presets where they match, the built-in synth otherwise. Default true. */
  sound?: boolean;
}

/** Counters for tools and tests: where sounds went and what reached the camera. */
export interface OpenGamesStats {
  engineSounds: number;
  synthSounds: number;
  /** Sounds played from the game's own audio (a style's `sounds` gave a URL or a buffer), through the synth. */
  assetSounds: number;
  shakes: number;
  hitstopMs: number;
  /** Times the player was rebuilt because reduced motion changed. */
  rebuilds: number;
  /** The last sound and where it went, such as 'hit -> engine:hit' or 'thunder -> synth'. */
  lastSound: string;
}

export interface OpenGamesBridge {
  /** The player. It is replaced when reduced motion changes, so read it here each time rather than keeping it. */
  readonly vfx: Vfx;
  /** Start an effect by id at the current game time. Positions are the engine's world units. */
  play(effect: string | EffectDef, options?: PlayOptions): Handle;
  /** Start what the bindings give for a game event such as 'hit.heavy'. */
  cue(event: string, options?: PlayOptions): Handle;
  /**
   * Play effects one after another as one chain under a shared style (core/compose.ts), each step through this
   * host's play or cue. One handle restyles, moves and stops it. A rebuild or a clock restart ends it.
   */
  sequence(steps: readonly Step[], shared?: Styling & PlayOptions): Handle;
  /** Play several effects at once as one group under a shared style, each through this host's play or cue. */
  compose(steps: readonly Step[], shared?: Styling & PlayOptions): Handle;
  /**
   * Fetch the game's own sound files (a style's `sounds: { hit: { url } }`) now, so their first play is not late; they
   * are decoded once the synth has its audio. Resolves with the URLs that could not be loaded; never rejects.
   */
  preload(urls: Iterable<string>): Promise<string[]>;
  /**
   * Follow the engine's frame: advance to its simulation time (sounds, feel and signals fire here), pick up reduced
   * motion. Call once per render, before cueing this frame's events.
   */
  update(frame: FrameLike): void;
  /** Hand over the engine's audio director (onAudio's second argument). Until then every sound uses the synth. */
  useAudio(audio: AudioLike): void;
  /** Camera punch-in from effects, 1 when idle. The engine has no zoom punch: multiply your camera zoom by it. */
  readonly zoom: number;
  readonly stats: OpenGamesStats;
  dispose(): void;
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Seconds of game time a zoom punch takes to settle. */
const ZOOM_SETTLE = 0.25;
/** Minimum seconds between OpenVFX-driven hitstops when `feel: true`. */
const FEEL_HITSTOP_COOLDOWN_SEC = 0.35;
/** Maximum single OpenVFX-driven hitstop duration in milliseconds when `feel: true`. */
const FEEL_MAX_HITSTOP_MS = 32;
/** Window in seconds within which consecutive OpenVFX shakes are dampened. */
const FEEL_SHAKE_RAPID_WINDOW_SEC = 0.08;
/** Multiplier applied to rapid consecutive OpenVFX shakes within the dampening window. */
const FEEL_SHAKE_RAPID_DAMP = 0.35;

/**
 * The clock, feel, sound and option handling every OpenGames host shares. `make` builds a player for the given
 * options (a host calls it again when reduced motion changes); `pan` turns an effect position into stereo pan.
 */
export function createOpenGamesBridge(
  options: OpenGamesOptions,
  make: (o: VfxOptions) => Vfx,
  pan: (x: number, y: number, z: number) => number = () => 0,
): OpenGamesBridge {
  const { density, feel: feelOn = true, sound: soundOn = true, on, ...rest } = options;
  const level = density === undefined ? 1 : typeof density === 'number' ? density : density.particleScale;
  const stats: OpenGamesStats = { engineSounds: 0, synthSounds: 0, assetSounds: 0, shakes: 0, hitstopMs: 0, rebuilds: 0, lastSound: '' };
  let juice: JuiceLike | null = null;
  let audio: AudioLike | null = null;
  let synth: Synth | null = null;
  /** Files preload() was given before the synth existed: it preloads them when it is made. */
  let early: string[] = [];
  let reduced = false;
  let started = false;
  let punch = 0;
  let punchAt = 0;
  let lastHitstopAt = -Infinity;
  let lastShakeAt = -Infinity;

  const voice = (): Synth => {
    if (!synth) {
      synth = createSynth({ ...(audio?.context ? { context: audio.context } : {}), ...(on?.warn ? { warn: on.warn } : {}) });
      if (early.length > 0) void synth.preload(early);
      early = [];
    }
    return synth;
  };
  const callbacks = {
    sound(e: SoundEvent): void {
      if (soundOn) {
        // The game's own audio (a style's `sounds` gave a URL or a buffer) is played by the synth, never as a preset.
        const match = e.loop || e.asset ? undefined : ENGINE_SOUNDS[e.name];
        if (audio && match) {
          audio.sfx(match.preset, { pitch: e.pitch * match.pitch, volume: e.volume, pan: pan(e.x, e.y, e.z) });
          stats.engineSounds += 1;
          stats.lastSound = `${e.name} -> engine:${match.preset}`;
        } else if (e.asset) {
          voice().play(e);
          stats.assetSounds += 1;
          stats.lastSound = `${e.name} -> asset`;
        } else {
          voice().play(e);
          stats.synthSounds += 1;
          stats.lastSound = `${e.name} -> synth`;
        }
      }
      on?.sound?.(e);
    },
    soundStop(id: number): void {
      synth?.stop(id);
      on?.soundStop?.(id);
    },
    feel(e: FeelEvent): void {
      if (feelOn && juice) {
        const now = vfx.time;
        if (e.shake > 0) {
          const damp = now - lastShakeAt < FEEL_SHAKE_RAPID_WINDOW_SEC ? FEEL_SHAKE_RAPID_DAMP : 1;
          juice.shake(e.shake * damp);
          lastShakeAt = now;
          stats.shakes += 1;
        }
        if (e.hitstop > 0) {
          if (now - lastHitstopAt >= FEEL_HITSTOP_COOLDOWN_SEC) {
            const cappedMs = Math.min(e.hitstop, FEEL_MAX_HITSTOP_MS);
            juice.hitstop(cappedMs);
            lastHitstopAt = now;
            stats.hitstopMs += cappedMs;
          }
        }
        if (e.zoom > 0) {
          punch = Math.max(punch * zoomEnvelope(), e.zoom);
          punchAt = now;
        }
      }
      on?.feel?.(e);
    },
    signal: on?.signal,
    warn: on?.warn,
  };
  const build = (): Vfx => make({ unit: 48, ...rest, density: clamp01(level), reducedMotion: reduced, on: callbacks });
  let vfx = build();
  const zoomEnvelope = (): number => Math.max(0, 1 - (vfx.time - punchAt) / ZOOM_SETTLE);
  // Chains and groups play each step through these, on the player current when the step starts.
  const plays = {
    play: (effect: string | EffectDef, o?: PlayOptions): Handle => vfx.play(effect, o),
    cue: (event: string, o?: PlayOptions): Handle => vfx.cue(event, o),
  };
  /** Chains and groups that may still be going: ended with the effects when the player is cleared. */
  const groups = new Set<Handle>();
  const grouped = (h: Handle): Handle => {
    if (h.alive) groups.add(h);
    return h;
  };
  /** Clear every effect, and end every chain and group, which would otherwise wait for a step that never ends. */
  const clear = (): void => {
    for (const g of groups) g.kill();
    groups.clear();
    lastHitstopAt = -Infinity;
    lastShakeAt = -Infinity;
    vfx.clear();
  };

  return {
    get vfx() { return vfx; },
    play: plays.play,
    cue: plays.cue,
    sequence: (steps, shared) => grouped(sequence(plays, steps, shared)),
    compose: (steps, shared) => grouped(compose(plays, steps, shared)),
    preload(urls) {
      if (synth) return synth.preload(urls);
      // No synth yet, so no audio context to decode in: fetch the files now, and the synth preloads them when made.
      let list: string[] = [];
      try {
        list = typeof urls === 'string' ? [urls] : Array.from(urls, String);
      } catch {
        // Not a list of URLs: nothing to fetch.
      }
      early.push(...list);
      return fetchSoundFiles(list);
    },
    update(frame) {
      juice = frame.juice;
      if (frame.reducedMotion !== reduced) {
        // The core reads reduced motion when a player is made, so a change in the game's settings needs a new one.
        reduced = frame.reducedMotion;
        clear();
        vfx = build();
        stats.rebuilds += 1;
        started = false;
      }
      const t = frame.time;
      if (!started || t < vfx.time) {
        // First frame, or the game restarted its world: start the clock here without replaying anything.
        if (started) clear();
        vfx.setTime(t);
        started = true;
      } else if (t > vfx.time) vfx.update(t - vfx.time);
      for (const g of groups) if (!g.alive) groups.delete(g);
      if (synth && audio) {
        const v = audio.getVolumes();
        synth.muted = v.muted;
        synth.volume = 0.5 * v.master * v.sfx;
      }
    },
    useAudio(a) {
      audio = a;
    },
    get zoom() { return 1 + punch * zoomEnvelope(); },
    stats,
    dispose() {
      clear();
      synth?.dispose();
      synth = null;
      early = [];
    },
  };
}

// ---------------------------------------------------------------- Stage2D

/** What a Stage2D custom draw command receives (engine CustomDraw2D). */
export interface CustomDrawLike {
  /** World units to clip space, camera and shake included. */
  readonly viewProj: Float32Array;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly scene: WebGLTexture | null;
}

/** The part of an OpenGames Stage2D this host uses. */
export interface Stage2DLike {
  readonly gl: WebGL2RenderingContext;
  drawCustom(fn: (draw: CustomDrawLike) => void, opts?: { readonly scene?: boolean }): void;
}

export interface OpenGames2DHost extends OpenGamesBridge {
  /** Put this frame's effects at this point of the stage's draw order. Call between beginFrame and endFrame. */
  draw(): void;
  readonly renderer: Gl2Renderer;
}

/**
 * Effects drawn inside a Stage2D frame with plain WebGL2: in world units (y down, like the stage), in the game's
 * draw order, before the engine's bloom and tone mapping. Warps get the scene drawn so far from the stage: a copy
 * of its scene target taken just before the effects, target-sized, bottom row first.
 */
export function mountOpenGames2D(stage: Stage2DLike, options: OpenGamesOptions): OpenGames2DHost {
  const renderer = createGl2Renderer(stage.gl);
  const lastViewProj = new Float32Array(16);
  // Stereo pan from where the effect is on screen, using the matrix of the last frame drawn.
  const pan = (x: number, y: number): number =>
    lastViewProj[15] === 0 ? 0 : Math.max(-1, Math.min(1, (lastViewProj[0] ?? 0) * x + (lastViewProj[4] ?? 0) * y + (lastViewProj[12] ?? 0))) * 0.7;
  const bridge = createOpenGamesBridge(options, (o) => createVfx({ ...o, yDown: true, sceneImage: true }), pan);
  return {
    get vfx() { return bridge.vfx; },
    play: bridge.play,
    cue: bridge.cue,
    sequence: bridge.sequence,
    compose: bridge.compose,
    preload: bridge.preload,
    update: bridge.update,
    useAudio: bridge.useAudio,
    get zoom() { return bridge.zoom; },
    stats: bridge.stats,
    renderer,
    draw() {
      const vfx = bridge.vfx;
      // An idle host adds no command at all, so the engine's frame is exactly what it would be without OpenVFX.
      if (vfx.active === 0) return;
      const frame = vfx.frame();
      if (frame.items.length === 0) return;
      // A warp bends the game's picture: ask the stage for a copy of it as drawn so far, which holds no effects.
      const warp = hasWarp(frame);
      stage.drawCustom((d) => {
        lastViewProj.set(d.viewProj);
        renderer.draw(frame, { viewProj: d.viewProj, width: d.width, height: d.height, pixelRatio: d.dpr, scene: d.scene });
      }, warp ? { scene: true } : undefined);
    },
    dispose() {
      bridge.dispose();
      renderer.dispose();
    },
  };
}
