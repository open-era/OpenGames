// The player: start effects by id or by game event, advance or seek the clock, and get a frame of draw data.
import { compose, Groups, sequence } from './compose.ts';
import { clamp01, ease } from './curve.ts';
import { MAX_FADE } from './define.ts';
import { FlashLimiter } from './flash.ts';
import type { FlashStart } from './flash.ts';
import { Frame, Place } from './frame.ts';
import type { Art, ClipArea } from './frame.ts';
import type { FlashClock, Layer, Run, Timed } from './layers.ts';
import { Builder } from './layers.ts';
import { checkParams, clipArea, dot, finite, floorIn, keepsSims, needsBuild, resolveLook, resolveParams, resolveStyle, restyled, sharedChain, view2d } from './resolve.ts';
import { hash } from './rng.ts';
import { styledLook, styledTheme } from './style.ts';
import type { Style } from './style.ts';
import type {
  Combo, EffectDef, Element, Handle, Look, PlayOptions, SoundEvent, SoundName, Step, Styling, Vec2, Vec3, VfxOptions, View,
} from './types.ts';

export { resolveIntensity, resolveLook, resolveParams, view2d } from './resolve.ts';

const NO_HANDLE: Handle = { id: 0, alive: false, stop() {}, kill() {}, moveTo() {}, aim() {}, set() {}, style() {} };
const PATH_CAP = 512;
/**
 * The styles one play was given, outermost first: the game's for every effect and for this one, the event binding's,
 * the one it shares with a group (PlayOptions.shared), and its own options, which handle.style() changes.
 */
/** The styles a play is drawn with, outermost first; the last is the play's own options. */
type Pieces = (Styling | undefined)[];
/** An effect built under one style: what a restyle replaces in one go. */
interface Built {
  look: Look; reduced: boolean; art: Art | null; layers: Layer[]; timed: Timed[];
  motion: ((age: number) => Vec2) | null; grounded: boolean; flashClocks: readonly FlashClock[];
}

class Inst implements Run, Handle {
  readonly id: number;
  readonly def: EffectDef;
  look!: Look;
  readonly seed: number;
  intensity = 1;
  layers: Layer[] = [];
  timed: Timed[] = [];
  readonly inputs = new Map<string, number>();
  readonly aimState: { target: [number, number] | null } = { target: null };
  start: number;
  readonly cyclic: boolean;
  hold: number;
  /** The definition's release and attack, held to finite seconds (a definition that skipped defineEffect may not be). */
  private readonly release: number;
  private readonly attack: number;
  /** A looping sound has been sent since the last soundStop. */
  private loopsOn = false;
  flashClocks: readonly FlashClock[] = [];
  /** The limiter's decision for each start of a flash layer ("layer:period"), with when it starts. */
  private readonly flashSeen = new Map<string, { at: number; on: boolean }>();
  readonly onSignal: ((name: string) => void) | null;
  alive = true;
  age = 0;
  rawAge = 0;
  prevAge = -1;
  stopAge = Infinity;
  /** stop() was called and the events timed to it have not been sent yet. */
  stopFresh = false;
  env = 1;
  end = 0;
  opacity = 1;
  lightGain = 1;
  /** The play's style: what the game changed about it (Styling), merged. */
  st: Style;
  /** Effect seconds per game second (Styling.speed). */
  private rate: number;
  /** Radians per effect second the whole effect turns (Styling.spin), signed for the host's y axis. */
  private turn = 0;
  /** Draw order among effects (Styling.order). */
  order = 0;
  /** Its art style when that is not the frame's (a theme, pixel size, edge, outline or ink of its own), else null. */
  art: Art | null = null;
  /** Where it may be drawn (Styling.clip), or null for everywhere. */
  clip: ClipArea | null = null;
  readonly onEnd: (() => void) | null;
  /** Where the thing it follows is now (PlayOptions.follow), asked as the clock advances. */
  private follow: (() => readonly [number, number, number?] | null | undefined) | null;
  rise = 1;
  seamless = false;
  /** Distance toward the viewer, set each frame; farther effects are drawn first. */
  depth = 0;
  reduced = false;
  lights: boolean;
  sceneImage: boolean;
  frame: Frame;
  view: View;
  ox = 0; oy = 0; oz = 0; s = 1;
  private readonly sys: System;
  private readonly rotation: number;
  private readonly direction: Vec3 | null;
  private motion: ((age: number) => Vec2) | null = null;
  private readonly pt: number[] = [];
  private readonly px: number[] = [];
  private readonly py: number[] = [];
  private readonly pz: number[] = [];
  private aimHost: [number, number, number] | null = null;
  private readonly placeView = new Place();
  private readonly placeGround = new Place();
  private grounded = false;
  private readonly pieces: Pieces;
  /** What it was played with that a restyle builds with again: its element and text, the game's reduced motion and density then. */
  private readonly element: Element | null | undefined;
  private readonly text: string;
  private readonly calm: boolean;
  private readonly grain: number;

  constructor(sys: System, id: number, def: EffectDef, o: PlayOptions, seed: number, pieces: Pieces, st: Style) {
    this.sys = sys;
    this.id = id;
    this.def = def;
    this.seed = seed;
    this.pieces = pieces;
    this.st = st;
    this.element = o.element;
    this.text = o.text ?? '';
    this.calm = sys.reduced;
    this.grain = sys.density;
    this.rate = st.speed;
    this.onEnd = typeof o.onEnd === 'function' ? o.onEnd.bind(o) : null;
    this.follow = typeof o.follow === 'function' ? o.follow.bind(o) : null;
    // `offset` is in the effect's own seconds; `hold` is in the game's, like every time a game gives.
    this.start = sys.time + st.delay - (o.offset ?? 0) / this.rate;
    this.cyclic = def.timing === 'loop' || def.timing === 'sustained' || def.timing === 'reactive';
    this.hold = (o.hold ?? Infinity) * this.rate;
    const release = def.release ?? 0.3;
    this.release = Number.isFinite(release) ? Math.min(release, MAX_FADE) : 0.3;
    const attack = def.attack ?? 0.2;
    this.attack = Number.isFinite(attack) ? Math.min(attack, MAX_FADE) : 0.2;
    this.onSignal = o.onSignal ?? null;
    this.lights = sys.options.lights === true;
    this.sceneImage = sys.options.sceneImage === true;
    this.frame = sys.frameData;
    this.view = sys.view;
    this.rotation = (sys.options.yDown ? -1 : 1) * (o.rotation ?? 0);
    this.direction = o.direction ?? null;
    this.pt.push(0); this.px.push(o.x ?? 0); this.py.push(o.y ?? 0); this.pz.push(o.z ?? 0);
    if (o.target) this.aimHost = [o.target[0], o.target[1], o.target[2] ?? 0];
    this.dress(st);
    this.refreshAim();
    this.adopt(this.assemble(st));
  }

  /** Take up what a style says that is read as the effect is drawn: no layer has to be built again for these. */
  private dress(st: Style): void {
    this.st = st;
    this.opacity = st.opacity;
    this.lightGain = st.light;
    this.order = st.order;
    this.turn = (this.sys.options.yDown ? -1 : 1) * st.spin;
    this.s = this.sys.unit * st.scale;
    this.clip = clipArea(st);
  }

  /** Build the effect's layers under a style. The play itself is not touched until adopt() takes the result. */
  private assemble(st: Style): Built {
    const sys = this.sys;
    const def = this.def;
    const look = sys.lookFor(def, st, this.element);
    const game = sys.options.theme;
    const ink = look.rgb.ink;
    const gameInk = sys.plainLook.rgb.ink;
    const art = look.theme.pixel !== game.pixel || look.edge !== game.edge || look.outline !== game.outline
      || ink[0] !== gameInk[0] || ink[1] !== gameInk[1] || ink[2] !== gameInk[2]
      ? { pixel: look.theme.pixel, edge: look.edge, outline: look.outline, ink: [ink[0], ink[1], ink[2]] as const } : null;
    const reduced = this.calm || st.reduced;
    const b = new Builder({
      def, look, params: resolveParams(def, st.params), intensity: st.intensity, text: this.text, seed: this.seed,
      density: this.grain * st.density, reduced, inputs: this.inputs, aim: this.aimState, parts: st.parts, flash: st.flash,
      particleSize: st.particleSize,
    });
    if (reduced && def.reduced) def.reduced(b);
    else def.build(b);
    return {
      look, reduced, art, layers: b.layers, timed: b.timed, motion: b.motionFn,
      grounded: b.uses.some((u) => u.ground === true), flashClocks: b.flashClocks,
    };
  }

  private adopt(b: Built): void {
    this.look = b.look; this.reduced = b.reduced; this.art = b.art; this.intensity = this.st.intensity;
    this.layers = b.layers; this.timed = b.timed; this.motion = b.motion; this.grounded = b.grounded; this.flashClocks = b.flashClocks;
  }

  /**
   * Restyle the play while it runs (Handle.style). The effect goes on from the moment it is at, drawn as if it had
   * always had the new style: nothing here depends on the past but a sim, which goes on from where it is.
   */
  style(changes: Styling): void {
    if (!this.alive || typeof changes !== 'object' || changes === null) return;
    const sys = this.sys;
    const last = this.pieces.length - 1;
    const own = this.pieces[last] as Styling;
    const keys = Object.keys(changes) as (keyof Styling)[];
    // The same values it already has (a game that sets its style every frame): nothing to do.
    if (keys.every((k) => k !== 'parts' && k !== 'params' && Object.is(own[k], changes[k]))) return;
    const warn = (message: string): void => sys.warn(message);
    const next = restyled(own, changes);
    const st = resolveStyle(this.def, [...this.pieces.slice(0, last), next], warn);
    checkParams(this.def, [changes], warn);
    let built: Built | null = null;
    if (needsBuild(changes, st.floor !== null || this.st.floor !== null)) {
      try {
        built = this.assemble(st);
      } catch (error) {
        sys.warn(`OpenVFX: effect "${this.def.id}" could not be restyled and plays on as it was: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
    }
    this.pieces[last] = next;
    if (st.speed !== this.rate) {
      // It goes on from the age it has reached; what is left of a `hold`, given in the game's seconds, keeps its length.
      const age = Math.max(0, (sys.time - this.start) * this.rate);
      if (age > 0) this.start = sys.time - age / st.speed;
      if (this.hold !== Infinity) this.hold = age + ((this.hold - age) / this.rate) * st.speed;
      this.rate = st.speed;
    }
    this.dress(st);
    if (built) {
      if (keepsSims(changes)) {
        for (let i = 0; i < built.layers.length; i += 1) {
          const from = this.layers[i]?.mem;
          const to = built.layers[i]?.mem;
          if (from && to) Object.assign(to, from);
        }
      }
      this.adopt(built);
      if (this.flashClocks.length > 0) sys.limiter.catchUp(this);
    }
    // Silenced: a looping sound it has started is ended.
    if (st.volume <= 0) this.endLoops();
  }

  /** Move to where the thing it follows is now (PlayOptions.follow). A callback that throws is dropped with a warning. */
  track(): void {
    if (!this.follow || !this.alive) return;
    try {
      const at = this.follow();
      if (at) this.moveTo(at[0], at[1], at[2]);
    } catch (error) {
      this.follow = null;
      this.sys.warn(`OpenVFX: the follow callback of "${this.def.id}" threw and is not called again: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** The effect's rotation on screen. `spin`: with the turn Styling.spin has added by now (the path it moves along does not turn). */
  private viewRot(spin = true): number {
    const d = this.direction;
    return (d ? Math.atan2(dot(this.view.up, d[0], d[1], d[2]), dot(this.view.right, d[0], d[1], d[2])) : this.rotation) + (spin ? this.turn * this.age : 0);
  }

  private groundRot(): number {
    const d = this.direction;
    return (d ? Math.atan2(dot(this.view.groundY, d[0], d[1], d[2]), dot(this.view.groundX, d[0], d[1], d[2])) : this.rotation) + this.turn * this.age;
  }

  place(ground: boolean, flat: boolean): Place {
    const pl = ground
      ? this.placeGround.set(this.view, true, flat, this.groundRot(), this.ox, this.oy, this.oz, this.s)
      : this.placeView.set(this.view, false, flat, this.viewRot(), this.ox, this.oy, this.oz, this.s);
    const stretch = this.st.stretch;
    if (stretch) {
      // Stretched along its own axes, as a stretched picture would be: marks that lie in the effect's plane stretch
      // with it (so a streak still points the way it travels); marks that face the camera keep their own shape.
      const same = pl.fxx === pl.bxx && pl.fxy === pl.bxy && pl.fxz === pl.bxz && pl.fyx === pl.byx && pl.fyy === pl.byy && pl.fyz === pl.byz;
      const sx = stretch[0]; const sy = stretch[1];
      pl.bxx *= sx; pl.bxy *= sx; pl.bxz *= sx; pl.byx *= sy; pl.byy *= sy; pl.byz *= sy;
      if (same) { pl.fxx = pl.bxx; pl.fxy = pl.bxy; pl.fxz = pl.bxz; pl.fyx = pl.byx; pl.fyy = pl.byy; pl.fyz = pl.byz; }
    }
    if (this.st.mirror === true) {
      // Mirrored across its forward axis: its own "left" points the other way. Marks that lie in the effect's plane
      // turn with it; marks that face the camera keep the camera's axes.
      const same = pl.fyx === pl.byx && pl.fyy === pl.byy && pl.fyz === pl.byz;
      pl.byx = -pl.byx; pl.byy = -pl.byy; pl.byz = -pl.byz;
      if (same) { pl.fyx = pl.byx; pl.fyy = pl.byy; pl.fyz = pl.byz; }
    } else if (this.st.mirror === 'x') {
      // Mirrored left to right in its own frame: its forward points the other way, its up stays up.
      const same = pl.fxx === pl.bxx && pl.fxy === pl.bxy && pl.fxz === pl.bxz;
      pl.bxx = -pl.bxx; pl.bxy = -pl.bxy; pl.bxz = -pl.bxz;
      if (same) { pl.fxx = pl.bxx; pl.fxy = pl.bxy; pl.fxz = pl.bxz; }
    }
    // An effect with ground layers stands on a floor through its origin: hosts with a depth buffer use the height.
    pl.floor = this.grounded ? dot(this.view.groundN, this.ox, this.oy, this.oz) : null;
    return pl;
  }

  originAt(age: number, out: [number, number, number]): void {
    const n = this.pt.length;
    let i = n - 1;
    while (i > 0 && (this.pt[i] ?? 0) > age) i -= 1;
    const j = Math.min(n - 1, i + 1);
    const t0 = this.pt[i] ?? 0;
    const t1 = this.pt[j] ?? t0;
    const f = t1 > t0 ? clamp01((age - t0) / (t1 - t0)) : 0;
    out[0] = (this.px[i] ?? 0) + ((this.px[j] ?? 0) - (this.px[i] ?? 0)) * f;
    out[1] = (this.py[i] ?? 0) + ((this.py[j] ?? 0) - (this.py[i] ?? 0)) * f;
    out[2] = (this.pz[i] ?? 0) + ((this.pz[j] ?? 0) - (this.pz[i] ?? 0)) * f;
    if (this.motion) {
      const path = this.motion(Math.max(0, age));
      // The path it travels is part of the effect: stretched and mirrored with it (Styling.stretch, mirror).
      const stretch = this.st.stretch;
      const mirror = this.st.mirror;
      const m: readonly [number, number] = [path[0] * (stretch?.[0] ?? 1) * (mirror === 'x' ? -1 : 1), path[1] * (stretch?.[1] ?? 1) * (mirror === true ? -1 : 1)];
      const rot = this.viewRot(false);
      const c = Math.cos(rot) * this.s;
      const sn = Math.sin(rot) * this.s;
      const r = this.view.right;
      const u = this.view.up;
      const lx = m[0] * c - m[1] * sn;
      const ly = m[0] * sn + m[1] * c;
      out[0] += r[0] * lx + u[0] * ly; out[1] += r[1] * lx + u[1] * ly; out[2] += r[2] * lx + u[2] * ly;
    }
  }

  private refreshAim(): void {
    const a = this.aimHost;
    if (!a) {
      this.aimState.target = null;
      return;
    }
    const pl = this.place(false, false);
    const dx = a[0] - (this.px[0] ?? 0);
    const dy = a[1] - (this.py[0] ?? 0);
    const dz = a[2] - (this.pz[0] ?? 0);
    const t = this.aimState.target ?? [0, 0];
    // The axes are stretched by Styling.stretch, so each coordinate is divided by its axis length squared.
    const sx = this.st.stretch?.[0] ?? 1;
    const sy = this.st.stretch?.[1] ?? 1;
    t[0] = (pl.bxx * dx + pl.bxy * dy + pl.bxz * dz) / (this.s * sx * sx);
    t[1] = (pl.byx * dx + pl.byy * dy + pl.byz * dz) / (this.s * sy * sy);
    this.aimState.target = t;
  }

  get target(): [number, number] | null { return this.aimState.target; }

  /** Set the clocks for system time `now`. */
  tick(now: number, view: View): void {
    this.view = view;
    this.rawAge = (now - this.start) * this.rate;
    // `hold` stops the effect at exactly that age, however the clock got there: stepped in any step size, or seeked.
    if (this.rawAge >= this.hold) this.halt(this.hold, false);
    const fps = this.look.theme.fps;
    // Stepped themes hold each drawing for 1/fps. The held moment is the middle of the step, not its start, so the
    // first drawing of an effect already shows something on the frame the game asked for it.
    this.age = fps > 0 ? (Math.floor(this.rawAge * fps + 1e-6) + 0.5) / fps : this.rawAge;
    const attack = this.cyclic ? this.attack : 0;
    this.rise = attack > 0 ? ease.smooth(clamp01(this.age / attack)) : 1;
    const release = Math.max(1e-3, this.release);
    this.end = this.stopAge === Infinity ? 0 : clamp01((this.age - this.stopAge) / release);
    this.env = 1 - ease.smooth(this.end);
    const o: [number, number, number] = [0, 0, 0];
    this.originAt(this.rawAge, o);
    this.ox = o[0]; this.oy = o[1]; this.oz = o[2];
    this.refreshAim();
  }

  get ended(): boolean {
    if (!this.alive) return true;
    if (this.cyclic) return this.rawAge >= this.stopAge + this.release;
    return this.rawAge >= this.def.duration;
  }

  /** Start the release at `age`. `fresh`: the game called stop(), and events timed to the stop are still to come. */
  private halt(age: number, fresh: boolean): void {
    if (!this.cyclic || this.stopAge !== Infinity || !this.alive) return;
    this.stopAge = Math.max(0, age);
    this.stopFresh = fresh;
    this.endLoops();
    // A flash timed to the stop itself may start at the moment the limiter has already reached.
    if (this.flashClocks.length > 0) this.sys.limiter.catchUp(this);
  }

  /** Send soundStop when a looping sound has been sent since the last one. */
  endLoops(): void {
    if (!this.loopsOn) return;
    this.loopsOn = false;
    this.sys.options.on?.soundStop?.(this.id);
  }

  /** A looping sound of this effect was sent to the host. */
  loopStarted(): void {
    this.loopsOn = true;
  }

  /** Whether the flash limiter lets period `k` of flash layer `layer` (starting at `age`) draw. See FlashLimiter. */
  flashOn(layer: number, k: number, age: number): boolean {
    return this.sys.limiter.on(this, layer, k, this.start + age / this.rate);
  }

  flashDecided(layer: number, k: number): boolean | undefined {
    return this.flashSeen.get(`${layer}:${k}`)?.on;
  }

  flashDecide(layer: number, k: number, at: number, on: boolean): void {
    this.flashSeen.set(`${layer}:${k}`, { at, on });
  }

  /** The clock went back to t: forget the decisions for flashes that start after it. */
  flashForget(t: number): void {
    for (const [key, v] of this.flashSeen) if (v.at > t) this.flashSeen.delete(key);
  }

  /**
   * Each start of its flash layers in (from, to] on the system clock, before the effect ends. The age is worked out
   * exactly as the post layer works it out, so the two meet on the same number.
   */
  flashStarts(from: number, to: number, out: FlashStart[]): void {
    if (!this.alive) return;
    const end = this.cyclic ? this.stopAge + this.release : this.def.duration;
    for (const f of this.flashClocks) {
      const base = (f.stop ? this.stopAge : 0) + f.at;
      if (!(base < Infinity)) continue;
      for (let k = f.loop ? Math.max(0, Math.floor(((from - this.start) * this.rate - base) / f.dur) - 1) : 0; ; k += 1) {
        const age = base + k * f.dur;
        const at = this.start + age / this.rate;
        if (!(age < end) || at > to) break;
        if (at > from) out.push({ at, inst: this, layer: f.layer, k });
        if (!f.loop) break;
      }
    }
  }

  stop(): void {
    this.halt((this.sys.time - this.start) * this.rate, true);
  }

  kill(): void {
    // Also at the natural end: a looping sound that began during the release is stopped here.
    if (this.alive) this.endLoops();
    this.alive = false;
  }

  moveTo(x: number, y: number, z = 0): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    z = finite(z, 0);
    const t = (this.sys.time - this.start) * this.rate;
    const last = this.pt.length - 1;
    if ((this.pt[last] ?? 0) >= t) {
      this.px[last] = x; this.py[last] = y; this.pz[last] = z;
      return;
    }
    this.pt.push(t); this.px.push(x); this.py.push(y); this.pz.push(z);
    if (this.pt.length > PATH_CAP) {
      this.pt.shift(); this.px.shift(); this.py.shift(); this.pz.shift();
    }
  }

  aim(x: number, y: number, z = 0): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    this.aimHost = [x, y, finite(z, 0)];
  }

  set(name: string, value: number): void {
    if (Number.isFinite(value)) this.inputs.set(name, value);
  }
}

class System {
  time = 0;
  readonly frameData = new Frame();
  readonly effects = new Map<string, EffectDef>();
  /** For each game event, the first given effect that lists it: what cue() plays when no binding applies. */
  private readonly answers = new Map<string, EffectDef>();
  readonly insts: Inst[] = [];
  readonly warned = new Set<string>();
  view: View;
  unit: number;
  density: number;
  reduced: boolean;
  look: Look;
  plainLook: Look;
  /** The options given to createVfx, or after setOptions() a copy with its changes (the caller's object is kept as it was). */
  options: VfxOptions;
  private counter = 0;
  /** The chains, groups and combos this player started: clear() ends those still waiting for a step. */
  readonly groups = new Groups();
  readonly limiter: FlashLimiter;
  private readonly ticked: boolean[] = [];
  private readonly order: Inst[] = [];

  constructor(options: VfxOptions) {
    this.options = options;
    for (const def of options.effects) {
      this.effects.set(def.id, def);
      for (const event of def.events) if (!this.answers.has(event)) this.answers.set(event, def);
    }
    this.view = view2d(options.yDown === true, options.groundSquash ?? 1);
    this.unit = options.unit ?? 1;
    this.density = clamp01(finite(options.density, 1));
    this.reduced = options.reducedMotion === true;
    this.look = resolveLook(options.theme, options.element ?? null, options.backdrop);
    this.plainLook = resolveLook(options.theme, null, options.backdrop);
    this.limiter = new FlashLimiter(options.flashSafe !== false);
  }

  /** The look an effect is drawn with under a style: the game's art style and backdrop unless the style asks for its own. */
  lookFor(def: EffectDef, st: Style, own: Element | null | undefined): Look {
    const element = own === undefined ? this.look.element : own;
    const theme = styledTheme(this.options.theme, st);
    const backdrop = st.backdrop ?? this.options.backdrop;
    const games = theme === this.options.theme && backdrop === this.options.backdrop;
    const used = def.elemental && element ? element : null;
    const base = games && !used ? this.plainLook : games && used === this.look.element ? this.look : resolveLook(theme, used, backdrop);
    return styledLook(base, st, floorIn(st, this.unit * st.scale));
  }

  /**
   * Reduced motion and density for the effects played from now on; effects already playing keep what they were built
   * with. A value left out, or not a boolean or a finite number, keeps the current setting.
   */
  setOptions(o: { reducedMotion?: boolean; density?: number }): void {
    const reduced = typeof o.reducedMotion === 'boolean' ? o.reducedMotion : this.reduced;
    const density = typeof o.density === 'number' && Number.isFinite(o.density) ? clamp01(o.density) : this.density;
    if (reduced === this.reduced && density === this.density) return;
    this.reduced = reduced;
    this.density = density;
    this.options = { ...this.options, reducedMotion: reduced, density };
  }

  warn(message: string): void {
    if (this.warned.has(message)) return;
    this.warned.add(message);
    this.options.on?.warn?.(message);
  }

  /** A combo of that name (VfxOptions.combos), unless an effect has the name. */
  comboOf(name: string): Combo | undefined {
    const combos = this.options.combos;
    return combos && !this.effects.has(name) && Object.hasOwn(combos, name) ? combos[name] : undefined;
  }

  play(effect: string | EffectDef, o: PlayOptions = {}, extra?: Styling & { hold?: number }): Handle {
    const combo = typeof effect === 'string' ? this.comboOf(effect) : undefined;
    if (combo) {
      const styles = this.options.styles;
      const name = effect as string;
      return this.groups.play(this, name, combo, styles && Object.hasOwn(styles, name) ? styles[name] : undefined, o, extra, (m) => this.warn(m)) ?? NO_HANDLE;
    }
    const def = typeof effect === 'string' ? this.effects.get(effect) : effect;
    if (!def) {
      this.warn(`OpenVFX: effect "${String(effect)}" is not in the effects given to createVfx. Add it with the fetch tool: vfx.mjs add ${String(effect)}`);
      return NO_HANDLE;
    }
    this.counter += 1;
    try {
      // What the game changed about this play: its own options over the style it shares with a group, over the event
      // binding's, over the game's style for this effect, over its style for every effect.
      const styles = this.options.styles;
      const star = styles?.['*'];
      const own = styles && Object.hasOwn(styles, def.id) ? styles[def.id] : undefined;
      const shared = sharedChain(o.shared);
      const warn = (message: string): void => this.warn(message);
      const st = resolveStyle(def, [star, own, extra, ...shared, o], warn);
      // The game's style for every effect ('*') and a style shared by a group are meant for effects that differ, so
      // their parameter names are not checked.
      checkParams(def, [own, extra, o], warn);
      // Nothing that is not a finite number reaches an effect: such a seed, position, rotation, scale or offset counts
      // as not given, and a hold that is not a number (NaN) too. A hold of Infinity means "until stopped".
      const seed = typeof o.seed === 'number' && Number.isFinite(o.seed) ? o.seed : hash(this.options.seed ?? 1, this.counter);
      const held = (h: number | undefined): number | undefined => (typeof h === 'number' && !Number.isNaN(h) ? h : undefined);
      const target = o.target && Number.isFinite(o.target[0]) && Number.isFinite(o.target[1]) ? o.target : undefined;
      const options: PlayOptions = {
        ...o, x: finite(o.x, 0), y: finite(o.y, 0), z: finite(o.z, 0), rotation: finite(o.rotation, 0),
        direction: o.direction && o.direction.every((v) => Number.isFinite(v)) ? o.direction : undefined,
        target: target ? [target[0], target[1], finite(target[2], 0)] : undefined,
        offset: finite(o.offset, 0), hold: held(o.hold) ?? held(extra?.hold),
      };
      const inst = new Inst(this, this.counter, def, options, seed, [star, own, extra, ...shared, options], st);
      this.insts.push(inst);
      if (inst.flashClocks.length > 0) this.limiter.catchUp(inst);
      return inst;
    } catch (error) {
      this.warn(`OpenVFX: effect "${def.id}" failed to build: ${error instanceof Error ? error.message : String(error)}`);
      return NO_HANDLE;
    }
  }

  cue(event: string, o: PlayOptions = {}): Handle {
    const binding = this.options.theme.events?.[event] ?? this.options.events?.[event];
    if (binding && (this.effects.has(binding.effect) || this.comboOf(binding.effect))) return this.play(binding.effect, o, binding);
    // No binding, or it names an effect this game did not install: any installed effect that says it answers
    // the event will do. A game that copies in only a few effects still gets every event they cover.
    const answer = this.answers.get(event);
    // Played for an event with no binding to say how long, a loop or sustained effect stops by itself after one
    // period (its duration) unless the call gives its own `hold`; pass hold: Infinity to keep it until stop().
    const runs = answer?.timing === 'loop' || answer?.timing === 'sustained';
    if (answer) return this.play(answer, o, runs ? { hold: answer.duration } : undefined);
    this.warn(`OpenVFX: no installed effect answers the event "${event}".`);
    return NO_HANDLE;
  }

  private fire(inst: Inst, from: number, to: number): void {
    const on = this.options.on;
    // A game usually calls stop() between two updates, at exactly the age the last update ended on. Events timed to
    // the stop itself (a closing sound at 0 s after stop) then sit on the window's open end, so the first window
    // after a stop takes that end in.
    const fresh = inst.stopFresh;
    inst.stopFresh = false;
    for (const t of inst.timed) {
      const stopTimed = t.when === 'stop';
      const when = stopTimed ? inst.stopAge + t.at : t.at;
      if (!((when > from || (fresh && stopTimed && when === from)) && when <= to)) continue;
      const st = inst.st;
      if (t.kind === 'feel' && t.feel && on?.feel) {
        // Styling.shake, zoom and hitstop each scale their own part; with all three at 0 the play asks the camera for nothing.
        if (st.shake <= 0 && st.zoom <= 0 && st.hitstop <= 0) continue;
        const k = Math.min(1.5, inst.intensity);
        on.feel({ shake: (t.feel.shake ?? 0) * k * st.shake, hitstop: (t.feel.hitstop ?? 0) * st.hitstop, zoom: (t.feel.zoom ?? 0) * k * st.zoom, x: inst.ox, y: inst.oy, z: inst.oz });
      } else if (t.kind === 'sound' && t.sound && t.name) {
        // Styling.volume at 0: silent, so nothing is sent (and no looping sound is left to stop).
        if (st.volume <= 0) continue;
        // Styling.sounds: another built-in sound in its place, none, the game's own audio, or the game's own code.
        const swap = st.sounds?.[t.name as SoundName];
        if (swap === false || (typeof swap !== 'function' && !on?.sound)) continue;
        const theme = inst.look.theme;
        const event: SoundEvent = {
          name: typeof swap === 'string' ? swap : (t.name as SoundName),
          pitch: Math.min(4, Math.max(0.25, (t.sound.pitch ?? 1) * theme.sound.pitch * (inst.look.element?.sound.pitch ?? 1) * st.pitch)),
          volume: Math.min(1, (t.sound.volume ?? 1) * (0.6 + 0.4 * inst.intensity) * st.volume), bright: theme.sound.bright, loop: t.sound.loop === true,
          id: inst.id, x: inst.ox, y: inst.oy, z: inst.oz,
        };
        if (typeof swap === 'function') {
          try {
            swap(event);
          } catch (error) {
            this.warn(`OpenVFX: the sound callback for "${t.name}" of "${inst.def.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
          }
        } else {
          if (typeof swap === 'object') {
            event.asset = swap;
            event.volume = Math.min(1, event.volume * Math.max(0, finite(swap.volume, 1)));
          }
          on?.sound?.(event);
        }
        // The game's own loop is told to end the same way as a built-in one: on.soundStop(id).
        if (t.sound.loop === true) inst.loopStarted();
      } else if (t.kind === 'signal' && t.name) {
        inst.onSignal?.(t.name);
        on?.signal?.({ name: t.name, effect: inst.def.id, id: inst.id });
      }
    }
  }

  update(dt: number): void {
    if (!(dt > 0) || dt === Number.POSITIVE_INFINITY) return;
    this.time += dt;
    // Effects that follow something move to where it is now (PlayOptions.follow).
    for (let i = 0, n = this.insts.length; i < n; i += 1) this.insts[i]?.track();
    // Every clock first (a hold may stop an effect), then the flash limiter over the step, then the events.
    const ticked = this.ticked;
    ticked.length = this.insts.length;
    for (let i = this.insts.length - 1; i >= 0; i -= 1) {
      const inst = this.insts[i];
      ticked[i] = inst ? this.tick(inst, this.time) : false;
    }
    this.limiter.clock(this.time, this.insts);
    let ended: { id: string; done: () => void }[] | null = null;
    for (let i = this.insts.length - 1; i >= 0; i -= 1) {
      const inst = this.insts[i];
      if (!inst) continue;
      if (ticked[i] === true) {
        this.fire(inst, inst.prevAge, inst.rawAge);
        inst.prevAge = inst.rawAge;
      }
      if (inst.ended) {
        // Finished by itself (or its release ran out after a stop): the game is told. Killed or broken plays are not.
        const done = inst.alive ? inst.onEnd : null;
        if (inst.alive) inst.kill();
        this.insts.splice(i, 1);
        if (done) (ended ??= []).push({ id: inst.def.id, done });
      }
    }
    // After the loop: a callback may play or kill other effects.
    if (ended) {
      for (const e of ended) {
        try {
          e.done();
        } catch (error) {
          this.warn(`OpenVFX: the onEnd callback of "${e.id}" threw: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  setTime(t: number): void {
    if (!Number.isFinite(t)) return;
    this.time = t;
    // Events up to the new time count as passed, not fired. An effect seeked to its very start (age 0) has passed
    // nothing yet: its first events fire in the next update, exactly as after play() or cue().
    for (const inst of this.insts) if (this.tick(inst, t)) inst.prevAge = inst.rawAge === 0 ? -1 : inst.rawAge;
    this.limiter.clock(t, this.insts);
  }

  /** Set one effect's clocks. An effect whose own code throws (its motion) is ended with a warning instead. */
  private tick(inst: Inst, now: number): boolean {
    try {
      inst.tick(now, this.view);
      return true;
    } catch (error) {
      this.broke(inst, error);
      return false;
    }
  }

  /** End an effect whose own code threw, and say so once through the warn callback. */
  private broke(inst: Inst, error: unknown): void {
    this.warn(`OpenVFX: effect "${inst.def.id}" failed while playing and was ended: ${error instanceof Error ? error.message : String(error)}`);
    inst.kill();
  }

  frame(view?: View, seamless = false): Frame {
    if (view) this.view = view;
    const f = this.frameData;
    f.begin();
    const gn = this.view.groundN;
    f.ground[0] = gn[0]; f.ground[1] = gn[1]; f.ground[2] = gn[2];
    const theme = this.options.theme;
    f.style[0] = theme.pixel; f.style[1] = theme.edge; f.style[2] = theme.outline; f.style[3] = 0;
    const ink = this.plainLook.rgb.ink;
    f.ink[0] = ink[0]; f.ink[1] = ink[1]; f.ink[2] = ink[2];
    const order = this.order;
    order.length = 0;
    let flat = true;
    for (const inst of this.insts) {
      if (!inst.alive || !this.tick(inst, this.time)) continue;
      if (inst.rawAge < 0 || inst.ended) continue;
      inst.seamless = seamless;
      const n = this.view.normal;
      inst.depth = n[0] * inst.ox + n[1] * inst.oy + n[2] * inst.oz;
      if (order.length > 0 && (inst.depth !== (order[0]?.depth ?? 0) || inst.order !== (order[0]?.order ?? 0))) flat = false;
      order.push(inst);
    }
    // Before any update or setTime the flash limiter has not reached the clock yet.
    this.limiter.clock(this.time, this.insts);
    // Effects are drawn far to near along the view direction, so a nearer effect is never hidden behind a farther
    // one that started later. In a flat 2D host every depth is equal and the order stays the order of play.
    // A game's own `order` comes first: a higher number is drawn later, on top.
    if (!flat) order.sort((a, b) => a.order - b.order || a.depth - b.depth || a.id - b.id);
    for (const inst of order) {
      f.art = inst.art;
      f.clip = inst.clip;
      const marks = f.markCount;
      const verts = f.vertCount;
      const items = f.items.length;
      const lights = f.lights.length;
      const last = f.items[items - 1];
      const lastCount = last && (last.kind === 'marks' || last.kind === 'ribbon') ? last.count : 0;
      try {
        for (const layer of inst.layers) layer.draw(inst);
        // Shapes and text of a play drawn in its own art style or clipped carry that; marks and ribbons took it as
        // they were added. A shape or text is one object for the life of its layer, so a clip taken away is taken off.
        for (let i = items; i < f.items.length; i += 1) {
          const item = f.items[i];
          if (!item) continue;
          if (inst.art) item.art = inst.art;
          if (inst.clip) item.clip = inst.clip;
          else if (item.clip) delete item.clip;
        }
      } catch (error) {
        // One broken effect must not blank the others: take back what it drew in this frame, end it, warn once.
        f.blend = null; f.tex = null;
        f.markCount = marks; f.vertCount = verts; f.items.length = items; f.lights.length = lights;
        if (last && (last.kind === 'marks' || last.kind === 'ribbon')) last.count = lastCount;
        this.broke(inst, error);
      }
    }
    f.art = null;
    f.clip = null;
    // A warp redraws the game's picture, which holds no effects: drawn in its turn it would wipe out every effect
    // layer under it. So warps go first, and everything else is drawn over the bent picture.
    if (this.options.sceneImage) {
      let front = 0;
      for (let i = 0; i < f.items.length; i += 1) {
        const item = f.items[i];
        if (!item || item.kind !== 'shape' || item.def.warp !== true) continue;
        if (i !== front) {
          f.items.splice(i, 1);
          f.items.splice(front, 0, item);
        }
        front += 1;
      }
    }
    return f;
  }

  clear(): void {
    this.groups.end();
    for (const inst of this.insts) inst.kill();
    this.insts.length = 0;
    this.limiter.clear();
  }
}

export interface Vfx {
  /** Start an effect by id (or by its definition). Never throws: unknown ids and broken effects warn once. */
  play(effect: string | EffectDef, options?: PlayOptions): Handle;
  /**
   * Start whatever the theme binds to a game event such as 'hit.heavy'. Never throws. With no binding, a loop or
   * sustained effect that answers the event is held for its duration (VfxOptions.events).
   */
  cue(event: string, options?: PlayOptions): Handle;
  /**
   * Advance the clock. Sounds, camera feel and signals fire here, and only here: an effect's events at its start
   * (age 0) reach the host in the first update() after play(), cue() or a setTime() that lands on that start.
   */
  update(dt: number): void;
  /**
   * Jump to a time without firing sounds or feel: events before it are skipped, but those at the start of an effect
   * the jump lands exactly on still fire in the next update(). A play's `hold` applies here too.
   */
  setTime(t: number): void;
  /**
   * Build the draw data for the current time. Pass the camera frame in 3D hosts. An effect whose code throws (a curve,
   * `each`, a sim, its motion) is ended and reported once through `on.warn`; the others are drawn as usual.
   */
  frame(view?: View, seamless?: boolean): Frame;
  /** End everything at once, with no release: every effect playing, and every chain, group and combo still to come. */
  clear(): void;
  /**
   * Play effects one after another as one chain under a shared style: a charge, then the blast, then the burning it
   * leaves. Each step names an effect (or a game event) with its own options; it starts when the step before has
   * finished, or as its `after` says. One handle restyles, moves and stops the chain. Optional here only so a
   * wrapper written before it still fits this type: `sequence(vfx, steps, shared)` from core/compose.ts works with any.
   */
  sequence?(steps: readonly Step[], shared?: Styling & PlayOptions): Handle;
  /** Play several effects at once as one, each laid over a shared style. One handle restyles, moves and stops them all. */
  compose?(steps: readonly Step[], shared?: Styling & PlayOptions): Handle;
  /**
   * Change reduced motion or density while the game runs, for example when the player changes a setting. It applies
   * to the effects played after the call; effects already playing keep what they were built with. A value left out
   * (or not a boolean or a finite number) keeps its setting. `options` then holds the new values. A player from
   * createVfx always has it; it is optional only so a wrapper written before it (withCamera in hosts/overlay.ts) still
   * fits this type: call it as `vfx.setOptions?.(...)` through a wrapper.
   */
  setOptions?(options: { reducedMotion?: boolean; density?: number }): void;
  /** Whether an effect or a combo of that name can be played. */
  has(effect: string): boolean;
  readonly time: number;
  readonly active: number;
  readonly look: Look;
  /** The options in effect: those given to createVfx, with the changes setOptions() made. */
  readonly options: VfxOptions;
}

/** The player createVfx gives: a Vfx that certainly has setOptions, sequence and compose. */
export type VfxPlayer = Vfx & Required<Pick<Vfx, 'setOptions' | 'sequence' | 'compose'>>;

export function createVfx(options: VfxOptions): VfxPlayer {
  const sys = new System(options);
  const plays = { play: (effect: string | EffectDef, o?: PlayOptions) => sys.play(effect, o), cue: (event: string, o?: PlayOptions) => sys.cue(event, o) };
  return {
    play: (effect, o) => sys.play(effect, o),
    cue: (event, o) => sys.cue(event, o),
    update: (dt) => sys.update(dt),
    setTime: (t) => sys.setTime(t),
    frame: (view, seamless) => sys.frame(view, seamless),
    clear: () => sys.clear(),
    sequence: (steps, shared) => sys.groups.keep(sequence(plays, steps, shared)),
    compose: (steps, shared) => sys.groups.keep(compose(plays, steps, shared)),
    setOptions: (o) => sys.setOptions(o),
    has: (effect) => sys.effects.has(effect) || sys.comboOf(effect) !== undefined,
    get time() { return sys.time; },
    get active() { return sys.insts.length; },
    get look() { return sys.look; },
    get options() { return sys.options; },
  };
}
