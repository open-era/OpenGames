// The built-in sound synthesiser for hosts with no audio engine of their own (a plain web page, the gallery).
// It makes all 18 OpenVFX sound names with the Web Audio API from oscillators, one shared seeded noise buffer,
// filter and pitch sweeps and envelopes: no audio files of its own. It also plays the game's own audio where a style
// swaps a sound for it (Styling.sounds: a file by URL, or an AudioBuffer).
//
//   const synth = createSynth();
//   const vfx = createVfx({ ..., on: synth.callbacks });
//   button.onclick = () => synth.resume();      // browsers start audio only after a user gesture
//   void synth.preload(['/sfx/clang.ogg']);     // the game's own files: fetched now, so the first play is not late
//   vfx.play('impact.hit-spark', { x: 320, y: 180, sounds: { hit: { url: '/sfx/clang.ogg', volume: 0.8 } } });
//
// The game's own audio (SoundEvent.asset): a `buffer` that is an AudioBuffer plays as it is; a `url` is fetched and
// decoded once and kept. `pitch` is the playback rate and `volume` the gain (the core has already multiplied in the
// asset's own `volume`); a looping one loops until stop(id) ends it, exactly as a built-in loop does.
// While its file is still loading, a one-shot asked for plays when the file arrives if that is within 0.3 s of the
// ask, and is dropped otherwise (a late hit is worse than none); a loop starts when its file arrives, unless stop(id)
// came first. A file that cannot be fetched or decoded, or a `buffer` that is not an AudioBuffer, is reported once
// through `warn` and the built-in sound it replaced plays in its place. Nothing here ever throws into the game.
//
// Safe to import anywhere: nothing touches window, document or AudioContext until the first play() or resume(), and
// preload() only fetches until then.
import { Rng, hash01 } from '../core/rng.ts';
import { SOUND_NAMES } from '../core/types.ts';
import type { SoundEvent, SoundName } from '../core/types.ts';
import { Kit, RECIPES, clamp01 } from './sound/recipes.ts';
import type { Mode, Recipe } from './sound/recipes.ts';

export { describeSound } from './sound/recipes.ts';

export interface SynthOptions {
  /** Reuse this context: an AudioContext, or an OfflineAudioContext to render sounds into a buffer. Default: one made on first use. */
  context?: BaseAudioContext;
  /** Where the output goes. Default: the context's destination. */
  destination?: AudioNode;
  /** Master gain, 0..1. Default 0.5. */
  volume?: number;
  /** The same name played again within this many milliseconds is dropped, so a burst in one frame plays once. Default 40. */
  rateLimit?: number;
  /** Most voices sounding at once. Past it the oldest one-shot (or, failing that, the oldest loop) is faded out. Default 24. */
  maxVoices?: number;
  /** A limiter before the destination so stacked sounds do not clip (adds 5 ms of latency). Default true. */
  limiter?: boolean;
  /**
   * Where a problem with the game's own audio is reported, once per file: one that cannot be fetched or decoded, or a
   * `buffer` that is not an AudioBuffer. Default: console.warn.
   */
  warn?: (message: string) => void;
}

/** A full SoundEvent, or just a name with any of the other fields (pitch 1, volume 1, loop false, id 0). */
export type SoundInput = Pick<SoundEvent, 'name'> & Partial<Omit<SoundEvent, 'name'>>;

export interface Synth {
  /**
   * Play a sound. A looping event keeps sounding until stop(e.id). With `asset`, the game's own audio plays in place of
   * the built-in sound `name`; `asset.volume` is not applied again here, because the core multiplies it into `volume`.
   */
  play(e: SoundInput): void;
  /** Fade out, over a quarter second, the looping sounds started with this id: built-in ones and the game's own. */
  stop(id: number): void;
  /**
   * Fetch the game's own sound files now, so their first play is not late. They are decoded at once when the synth
   * has its context (one given in `context`, or after the first play() or resume()), else as soon as it makes one:
   * preloading never starts audio before a user gesture. Resolves with the URLs that could not be loaded (each also
   * reported once through `warn`); never rejects. A file that failed is tried again. Does nothing where there is no
   * Web Audio (Node).
   */
  preload(urls: Iterable<string>): Promise<string[]>;
  /** Make the context (if needed) and resume it. Call from a user gesture such as a click. */
  resume(): Promise<void>;
  /** Master gain, 0..1. */
  volume: number;
  muted: boolean;
  /** The context in use, or null before the first play() or resume(). */
  readonly context: BaseAudioContext | null;
  /** The master bus every voice feeds, or null before first use. Connect other audio here to share the volume and limiter. */
  readonly input: AudioNode | null;
  /** Voices sounding now, counted against maxVoices. */
  readonly playing: number;
  /** Pass straight to the player: `createVfx({ ..., on: synth.callbacks })`. */
  readonly callbacks: { sound(e: SoundEvent): void; soundStop(id: number): void };
  /** Stop everything, disconnect, and close the context if the synth made it. */
  dispose(): void;
}

// ---------------------------------------------------------------- the game's own files

/**
 * The game's own sound files fetched so far, by URL, shared by every synth on the page: the bytes, or why they could
 * not be fetched. A failure is forgotten once it is known, so the next synth or preload() tries again.
 */
const fetched = new Map<string, Promise<ArrayBuffer | string>>();

const reason = (error: unknown): string =>
  error instanceof Error ? error.message || error.name : typeof error === 'string' ? error : String(error);

function fetchFile(url: string): Promise<ArrayBuffer | string> {
  const known = fetched.get(url);
  if (known) return known;
  const p = (async (): Promise<ArrayBuffer | string> => {
    try {
      if (typeof fetch !== 'function') return 'this environment has no fetch()';
      const res = await fetch(url);
      if (!res.ok) return `HTTP ${res.status}`;
      return await res.arrayBuffer();
    } catch (error) {
      return reason(error) || 'the request failed';
    }
  })();
  fetched.set(url, p);
  void p.then((got) => {
    if (typeof got === 'string' && fetched.get(url) === p) fetched.delete(url);
  });
  return p;
}

/**
 * Fetch the game's own sound files into the cache every synth on the page shares, without an audio context and
 * without warning. Resolves with the URLs that could not be fetched; never rejects. Synth.preload() does this and
 * decodes too: use this only where there is no synth yet (the OpenGames bridge before the engine hands over its audio).
 */
export async function fetchSoundFiles(urls: Iterable<string>): Promise<string[]> {
  const list = urlList(urls);
  if (typeof AudioContext === 'undefined') return [];
  const got = await Promise.all(list.map((url) => fetchFile(url)));
  return list.filter((_, i) => typeof got[i] === 'string');
}

/** The distinct, non-empty URLs of a list (a single string is one URL); an iterable that throws gives none. */
function urlList(urls: Iterable<string>): string[] {
  if (typeof urls === 'string') return urls === '' ? [] : [urls];
  const list: string[] = [];
  try {
    for (const u of urls) if (typeof u === 'string' && u !== '' && !list.includes(u)) list.push(u);
  } catch {
    return [];
  }
  return list;
}

const isAudioBuffer = (b: unknown): b is AudioBuffer => typeof AudioBuffer !== 'undefined' && b instanceof AudioBuffer;

// ---------------------------------------------------------------- the synth

interface Voice {
  name: SoundName;
  /** What a loop is told apart by and a burst is limited by: the sound name, or the AudioBuffer of the game's own sound. */
  key: unknown;
  id: number;
  loop: boolean;
  out: GainNode;
  level: number;
  start: number;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  live: number;
  fading: boolean;
  done: boolean;
}

/** One of the game's own sound files, decoded in this synth's context. */
interface SoundFile {
  state: 'loading' | 'ready' | 'failed';
  buffer: AudioBuffer | null;
  /** Sounds asked for while it loads, with when each was asked for (performance.now()). */
  waiting: { e: SoundInput; at: number }[];
  /** Settles once it is ready or has failed. */
  done: Promise<void>;
}

/** A WaveShaper curve of n points over inputs -1..1. */
function shapeCurve(n: number, f: (x: number) => number): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i += 1) c[i] = f((i / (n - 1)) * 2 - 1);
  return c;
}

/** Limiting starts when the bus's average level (mean of |x| over ~10 ms) passes this: a sine peaking at 0.55. */
const LIMIT_MEAN = 0.35;
const LIMIT_RATIO = 8;

/**
 * The output stage: a gentle limiter built from plain nodes, then a soft clip. Not a DynamicsCompressorNode: in
 * Chrome that starts about 13 dB down and releases over 0.1 s, ducking whichever sound made the context. This one
 * starts at exactly unity gain and adds no makeup gain.
 *   main path:  5 ms look-ahead delay -> gain riding -> soft clip (unchanged below 0.85, never above 0.99)
 *   side chain: |x| -> 25 Hz smoothing -> gain law (ratio 8 above LIMIT_MEAN) -> the riding gain
 * Both shapers take their input at a quarter or a half, so levels up to +12 / +6 dBFS stay inside the curves.
 */
function outputStage(c: BaseAudioContext, from: AudioNode, to: AudioNode): AudioNode[] {
  const delay = c.createDelay(0.05);
  delay.delayTime.value = 0.005;
  const ride = c.createGain();
  ride.gain.value = 0;
  const half = c.createGain();
  half.gain.value = 0.5;
  const clip = c.createWaveShaper();
  clip.curve = shapeCurve(4097, (x) => {
    const a = Math.abs(2 * x);
    return Math.sign(x) * (a <= 0.85 ? a : 0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14));
  });
  from.connect(delay).connect(ride).connect(half).connect(clip).connect(to);
  const quarter = c.createGain();
  quarter.gain.value = 0.25;
  const rect = c.createWaveShaper();
  rect.curve = shapeCurve(1025, (x) => Math.abs(x));
  const smooth = c.createBiquadFilter();
  smooth.type = 'lowpass';
  smooth.frequency.value = 25;
  smooth.Q.value = 0.5;
  const law = c.createWaveShaper();
  law.curve = shapeCurve(2049, (x) => {
    const mean = 4 * x;
    return mean <= LIMIT_MEAN ? 1 : Math.pow(LIMIT_MEAN / mean, 1 - 1 / LIMIT_RATIO);
  });
  from.connect(quarter).connect(rect).connect(smooth).connect(law).connect(ride.gain);
  return [delay, ride, half, clip, quarter, rect, smooth, law];
}

/** Seconds of the fade when stop() ends a loop, and when a voice is dropped for a new one. */
const STOP_FADE = 0.25;
const STEAL_FADE = 0.015;
/**
 * A one-shot asked for while it cannot start yet (the browser holds the context suspended, or its file is still
 * loading) plays when it can if it was asked for this recently (ms). Loops always start, unless stopped first.
 */
const PENDING_FRESH = 300;
/** Most sounds kept waiting for a context to start, or for one file to load. */
const MAX_WAITING = 32;

export function createSynth(options: SynthOptions = {}): Synth {
  const rateLimit = Math.max(0, options.rateLimit ?? 40) / 1000;
  const maxVoices = Math.max(1, Math.floor(options.maxVoices ?? 24));
  let volume = clamp01(options.volume ?? 0.5);
  let muted = false;
  let disposed = false;

  let ctx: BaseAudioContext | null = null;
  /** Set when the context is a real-time one, which a browser may hold suspended until a gesture. */
  let live: AudioContext | null = null;
  let owned = false;
  let bus: GainNode | null = null;
  /** The limiter's nodes, for dispose(). */
  let stage: AudioNode[] = [];
  let noise: AudioBuffer | null = null;
  const curves = new Map<number, Float32Array<ArrayBuffer>>();
  /** Voices counted against maxVoices, oldest first. */
  const voices: Voice[] = [];
  /** Every voice not yet disconnected, including ones dropped and still fading. */
  const alive = new Set<Voice>();
  /** When each sound name (or file, by URL) last started, for the rate limit; buffers the game passed in, apart. */
  const lastAt = new Map<string, number>();
  const lastBuffer = new WeakMap<object, number>();
  let pending: { e: SoundInput; at: number }[] = [];
  /** The game's own files, by URL, decoded in this synth's context. */
  const files = new Map<string, SoundFile>();
  /** Files preload() was given before there was a context to decode them in. */
  const wanted = new Set<string>();
  /** What has been reported through `warn` already. */
  const warned = new Set<string>();

  const warnOnce = (key: string, message: string): void => {
    if (warned.has(key)) return;
    warned.add(key);
    try {
      (options.warn ?? console.warn)(message);
    } catch {
      // A warn callback that throws must not reach the game either.
    }
  };

  const onState = (): void => {
    if (!live || live.state !== 'running' || pending.length === 0) return;
    const now = performance.now();
    const due = pending;
    pending = [];
    for (const p of due) if (p.e.loop === true || now - p.at < PENDING_FRESH) start(p.e, p.at);
  };

  function ensure(): BaseAudioContext | null {
    if (disposed) return null;
    if (ctx) return ctx;
    let c: BaseAudioContext | null = options.context ?? null;
    if (!c) {
      if (typeof AudioContext === 'undefined') return null;
      c = new AudioContext();
      owned = true;
    }
    ctx = c;
    if (typeof AudioContext !== 'undefined' && c instanceof AudioContext) {
      live = c;
      c.addEventListener('statechange', onState);
    }
    bus = c.createGain();
    bus.gain.value = muted ? 0 : volume;
    const dest = options.destination ?? c.destination;
    if (options.limiter === false) bus.connect(dest);
    else stage = outputStage(c, bus, dest);
    const rng = new Rng(0x0ff5eed);
    noise = c.createBuffer(1, Math.round(c.sampleRate * 2), c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i += 1) d[i] = rng.next() * 2 - 1;
    // Files preloaded before there was a context are decoded now.
    for (const url of wanted) file(url, c);
    wanted.clear();
    return c;
  }

  /** The file at `url` in context `c`: fetched (or taken from the page's cache) and decoded once. */
  function file(url: string, c: BaseAudioContext): SoundFile {
    const known = files.get(url);
    if (known) return known;
    const f: SoundFile = { state: 'loading', buffer: null, waiting: [], done: Promise.resolve() };
    files.set(url, f);
    f.done = fetchFile(url)
      .then((got) => {
        if (typeof got === 'string') throw new Error(got);
        // decodeAudioData takes its input away, and the fetched bytes are shared: decode a copy.
        return c.decodeAudioData(got.slice(0));
      })
      .then(
        (buffer) => {
          if (files.get(url) !== f) return;
          f.state = 'ready';
          f.buffer = buffer;
          settle(f);
        },
        (error: unknown) => {
          if (files.get(url) !== f) return;
          f.state = 'failed';
          warnOnce(`url ${url}`, `OpenVFX: the sound file "${url}" could not be loaded (${reason(error) || 'unknown error'}); the built-in sound it replaces plays in its place.`);
          settle(f);
        },
      );
    return f;
  }

  /** A file has arrived or failed: play what waited for it and is still wanted. */
  function settle(f: SoundFile): void {
    const due = f.waiting;
    f.waiting = [];
    const now = performance.now();
    for (const p of due) if (p.e.loop === true || now - p.at < PENDING_FRESH) play(p.e, p.at);
  }

  /** What plays for the game's own audio: its AudioBuffer, 'wait' while its file loads, or null for the built-in sound. */
  function assetBuffer(e: SoundInput, c: BaseAudioContext, at: number): AudioBuffer | 'wait' | null {
    const asset = e.asset;
    if (!asset || typeof asset !== 'object') return null;
    const url = typeof asset.url === 'string' && asset.url !== '' ? asset.url : null;
    if (asset.buffer !== undefined && asset.buffer !== null) {
      if (isAudioBuffer(asset.buffer)) return asset.buffer;
      if (!url) {
        warnOnce('buffer', `OpenVFX: the game's own sound for "${e.name}" has a buffer that is not an AudioBuffer; the built-in sound plays in its place.`);
        return null;
      }
    }
    if (!url) return null;
    const f = file(url, c);
    if (f.state === 'ready') return f.buffer;
    if (f.state === 'failed') return null;
    f.waiting.push({ e, at });
    if (f.waiting.length > MAX_WAITING) f.waiting.shift();
    return 'wait';
  }

  function release(v: Voice): void {
    if (v.done) return;
    v.done = true;
    for (const n of v.nodes) n.disconnect();
    v.out.disconnect();
    alive.delete(v);
    const i = voices.indexOf(v);
    if (i >= 0) voices.splice(i, 1);
  }

  /** Fade a voice's output to silence over `seconds` with a raised-cosine curve, then stop its sources. */
  function fade(v: Voice, seconds: number): void {
    if (!ctx || v.fading || v.done) return;
    v.fading = true;
    const at = Math.max(ctx.currentTime, v.start);
    const curve = new Float32Array(32);
    for (let i = 0; i < curve.length; i += 1) curve[i] = v.level * 0.5 * (1 + Math.cos((Math.PI * i) / (curve.length - 1)));
    v.out.gain.cancelScheduledValues(at);
    v.out.gain.setValueCurveAtTime(curve, at, seconds);
    for (const s of v.sources) {
      try {
        s.stop(at + seconds + 0.01);
      } catch {
        // Already stopped: nothing to do.
      }
    }
  }

  /**
   * Whether a sound may start now: a loop not already sounding for this id and key, a one-shot not started within the
   * rate limit. Makes room under maxVoices when it may.
   */
  function admit(key: unknown, loop: boolean, id: number, now: number): boolean {
    if (loop) {
      if (voices.some((v) => v.loop && v.id === id && v.key === key && !v.fading)) return false;
    } else {
      const last = typeof key === 'object' && key !== null ? lastBuffer.get(key) : lastAt.get(String(key));
      if (last !== undefined && now - last < rateLimit) return false;
      if (typeof key === 'object' && key !== null) lastBuffer.set(key, now);
      else lastAt.set(String(key), now);
    }
    while (voices.length >= maxVoices) {
      const victim = voices.find((v) => !v.loop) ?? voices[0];
      if (!victim) break;
      voices.splice(voices.indexOf(victim), 1);
      fade(victim, STEAL_FADE);
    }
    return true;
  }

  function track(v: Voice): void {
    for (const s of v.sources) {
      s.addEventListener('ended', () => {
        v.live -= 1;
        if (v.live <= 0) release(v);
      });
    }
    voices.push(v);
    alive.add(v);
  }

  /** The game's own audio: the buffer at the event's pitch (as playback rate) and volume, looping if it loops. */
  function startBuffer(c: BaseAudioContext, b: GainNode, e: SoundInput, buffer: AudioBuffer, key: unknown): void {
    const vol = clamp01(e.volume ?? 1);
    if (!(vol > 0)) return;
    const loop = e.loop === true;
    const id = e.id ?? 0;
    const now = c.currentTime;
    if (!admit(key, loop, id, now)) return;
    const raw = e.pitch ?? 1;
    const rate = Math.min(4, Math.max(0.25, Number.isFinite(raw) && raw > 0 ? raw : 1));
    const src = c.createBufferSource();
    try {
      src.buffer = buffer;
    } catch (error) {
      warnOnce('buffer', `OpenVFX: the game's own sound for "${e.name}" could not be played (${reason(error)}).`);
      return;
    }
    src.playbackRate.setValueAtTime(rate, now);
    src.loop = loop;
    const out = c.createGain();
    out.gain.setValueAtTime(vol, now);
    out.connect(b);
    src.connect(out);
    src.start(now);
    track({ name: e.name, key, id, loop, out, level: vol, start: now, nodes: [src], sources: [src], live: 1, fading: false, done: false });
  }

  function start(e: SoundInput, at: number): void {
    const c = ctx;
    if (!c || !bus || !noise) return;
    if (e.asset) {
      const buffer = assetBuffer(e, c, at);
      if (buffer === 'wait') return;
      if (buffer) {
        startBuffer(c, bus, e, buffer, buffer);
        return;
      }
      // No usable audio of the game's own: the built-in sound it replaced plays instead.
    }
    const recipe: Recipe | undefined = RECIPES[e.name];
    if (!recipe) return;
    const vol = clamp01(e.volume ?? 1);
    if (!(vol > 0)) return;
    const loop = e.loop === true;
    const id = e.id ?? 0;
    const now = c.currentTime;
    if (!admit(e.name, loop, id, now)) return;

    const nameIndex = SOUND_NAMES.indexOf(e.name);
    const raw = e.pitch ?? 1;
    const pitch = Math.min(4, Math.max(0.25, Number.isFinite(raw) && raw > 0 ? raw : 1)) * (1 + (hash01(id, nameIndex, 7) - 0.5) * 0.03);
    const level = vol * recipe.level;
    const out = c.createGain();
    out.gain.setValueAtTime(level, now);
    out.connect(bus);
    const mode: Mode = !loop ? 'once' : recipe.hold !== undefined ? 'hold' : 'repeat';
    const mark = mode === 'hold' ? (recipe.hold ?? recipe.len) : Math.max(recipe.len, recipe.every ?? recipe.len);
    const k = new Kit({ ctx: c, t: now, pitch, len: recipe.len, mode, mark, out, noise, seed: (id * 31 + nameIndex) | 0, curves });
    recipe.build(k);
    track({ name: e.name, key: e.name, id, loop, out, level, start: now, nodes: k.nodes, sources: k.sources, live: k.sources.length, fading: false, done: false });
  }

  /** `at`: when it was asked for (performance.now()), for how long it may wait. */
  function play(e: SoundInput, at = performance.now()): void {
    const c = ensure();
    if (!c) return;
    if (live && live.state !== 'running') {
      // The browser has not let audio start yet. Keep the request; resume() plays it if still fresh (loops always).
      if (live.state === 'closed') return;
      pending.push({ e, at });
      if (pending.length > MAX_WAITING) pending.shift();
      return;
    }
    start(e, at);
  }

  function stop(id: number): void {
    const ends = (p: { e: SoundInput }): boolean => p.e.loop === true && (p.e.id ?? 0) === id;
    pending = pending.filter((p) => !ends(p));
    // A loop whose file is still loading must not start once it arrives.
    for (const f of files.values()) if (f.waiting.some(ends)) f.waiting = f.waiting.filter((p) => !ends(p));
    for (const v of voices) if (v.loop && v.id === id) fade(v, STOP_FADE);
  }

  async function preload(urls: Iterable<string>): Promise<string[]> {
    const list = urlList(urls);
    if (disposed || list.length === 0) return [];
    // With no Web Audio here (Node, a test runner) nothing could ever play them: nothing is fetched.
    if (!options.context && typeof AudioContext === 'undefined') return [];
    // A file that failed is tried again.
    for (const url of list) if (files.get(url)?.state === 'failed') files.delete(url);
    // A context given in the options is taken up at once. One the synth makes itself waits for the first play() or
    // resume(), so preloading never starts audio before a user gesture: until then the files are only fetched.
    const c = options.context ? ensure() : ctx;
    const failed: string[] = [];
    await Promise.all(list.map(async (url) => {
      if (c) {
        const f = file(url, c);
        await f.done;
        if (f.state === 'failed') failed.push(url);
        return;
      }
      wanted.add(url);
      const got = await fetchFile(url);
      if (typeof got === 'string') {
        failed.push(url);
        warnOnce(`url ${url}`, `OpenVFX: the sound file "${url}" could not be loaded (${got}); the built-in sound it replaces plays in its place.`);
      }
    }));
    return list.filter((url) => failed.includes(url));
  }

  function applyGain(): void {
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(muted ? 0 : volume, now, 0.015);
  }

  const synth: Synth = {
    play: (e) => play(e),
    stop,
    preload,
    async resume(): Promise<void> {
      const c = ensure();
      if (c && live && live.state === 'suspended') await live.resume();
      onState();
    },
    get volume(): number {
      return volume;
    },
    set volume(v: number) {
      volume = clamp01(Number.isFinite(v) ? v : 0);
      applyGain();
    },
    get muted(): boolean {
      return muted;
    },
    set muted(m: boolean) {
      muted = m;
      applyGain();
    },
    get context(): BaseAudioContext | null {
      return ctx;
    },
    get input(): AudioNode | null {
      return bus;
    },
    get playing(): number {
      return voices.length;
    },
    callbacks: {
      sound: (e: SoundEvent): void => play(e),
      soundStop: (id: number): void => stop(id),
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      pending = [];
      files.clear();
      wanted.clear();
      for (const v of [...alive]) {
        for (const s of v.sources) {
          try {
            s.stop();
          } catch {
            // Not started or already stopped.
          }
        }
        release(v);
      }
      bus?.disconnect();
      for (const n of stage) n.disconnect();
      stage = [];
      if (live) {
        live.removeEventListener('statechange', onState);
        if (owned && live.state !== 'closed') void live.close();
      }
      ctx = null;
      live = null;
      bus = null;
    },
  };
  return synth;
}
