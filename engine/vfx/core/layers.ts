// Turns the layer specs an effect declares into small draw functions. Everything here is a pure function of the
// run's age and seed, which is what makes effects seekable, testable and bakeable.
import { at, clamp01, fall, lerp, maxOf, pick, TAU } from './curve.ts';
import type { Place, ShapeItem, TextItem } from './frame.ts';
import { Frame } from './frame.ts';
import { addOf, bounced, dressed, FLIGHT, markShape, modsOf, NO_MODS, pictureMark, pictureOf, placed, SPRITE_SHAPES, uprightRot } from './part.ts';
import type { Mods } from './part.ts';
import { hash, hash01, noise1, Rng } from './rng.ts';
import { simLayer } from './sim.ts';
import type { SimMem } from './sim.ts';
import { partLook, rampAt } from './style.ts';
import type { PartMods } from './style.ts';
import type {
  Curve, EffectDef, FeelSpec, Fx, LayerTiming, LightSpec, Look, MarkShape, Paint, Particle, PostSpec, Rgb,
  RibbonSpec, RngLike, Role, ShapeDef, ShapeSpec, SimSpec, SoundName, SoundSpec, SpritesSpec,
  TextSpec, TrailSpec, Vec2, View,
} from './types.ts';

export { markShape } from './part.ts';
export type { Mods } from './part.ts';

/** The live state of one playing effect, as its layers see it. */
export interface Run {
  def: EffectDef;
  look: Look;
  seed: number;
  intensity: number;
  age: number;
  /** Age at which stop() was called, or Infinity. */
  stopAge: number;
  /** Release fade: 1 until stop(), then falls to 0 over the release. */
  env: number;
  /** Release progress: 0 until stop(), then 0 to 1 over the release in a straight line. What `close` curves read. */
  end: number;
  /** Opacity of the whole play, 0 to 1 (Styling.opacity). */
  opacity: number;
  /** Multiplies the play's lights (Styling.light). */
  lightGain: number;
  /** Attack fade of looping layers: 0 to 1 over the attack. */
  rise: number;
  /** Repeat every cycle exactly, for sprite sheets of loops. */
  seamless: boolean;
  /** Age on the game's clock. A stepped theme holds `age` for a whole step; this is where the effect itself is now. */
  rawAge: number;
  reduced: boolean;
  lights: boolean;
  sceneImage: boolean;
  frame: Frame;
  view: View;
  ox: number; oy: number; oz: number; s: number;
  inputs: Map<string, number>;
  target: [number, number] | null;
  place(ground: boolean, flat: boolean): Place;
  /** Host-space origin of the effect at an earlier age. */
  originAt(age: number, out: [number, number, number]): void;
  /** Whether the flash limiter lets period `k` of flash layer `layer`, which starts at `age`, draw. */
  flashOn(layer: number, k: number, age: number): boolean;
}

export interface Layer {
  draw(run: Run): void;
  /** A sim layer's state so far, which a play restyled while it runs hands to the layer built in its place. */
  mem?: SimMem;
}
/** One declared layer, as the registry and the gate see it. */
export interface LayerUse {
  kind: 'sprites' | 'ribbon' | 'trail' | 'shape' | 'post' | 'text' | 'light' | 'sim';
  /** The part this layer belongs to (LayerTiming.name), when it has one. */
  name?: string;
  at: number;
  when: 'start' | 'stop';
  /** Lies on the floor (space: 'ground'). */
  ground?: boolean;
  shape?: string;
  flash?: boolean;
  warp?: boolean;
  fallback?: boolean;
}
export interface Timed { at: number; when: 'start' | 'stop'; kind: 'feel' | 'sound' | 'signal'; feel?: FeelSpec; sound?: SoundSpec; name?: string }
/** A flash layer's clock: it flashes at `at` (after the stop when `stop`), and again every `dur` when `loop`. */
export interface FlashClock { layer: number; at: number; dur: number; loop: boolean; stop: boolean }

const ARROW_SHAPES = new Set<MarkShape>(['streak', 'drop', 'triangle', 'petal']);
/** The roles a recolour reaches. Smoke, paper and ink (dark, light, ink) are the theme's own and keep their colours. */
const PAINTED = new Set<Role>(['core', 'primary', 'secondary', 'accent', 'good', 'bad', 'gold']);

type PaintFn = (u: number, rand: number, out: [number, number, number]) => void;

function compilePaint(paint: Paint, look: Look): PaintFn {
  if (typeof paint === 'function') {
    return (u, rand, out) => {
      const c = paint(u, rand);
      out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
    };
  }
  // The game's own colour over life (Styling.colors as stops) takes the place of any paint a recolour reaches.
  const ramp = look.ramp;
  if (ramp && (typeof paint === 'string' ? PAINTED.has(paint) : paint.some((role) => PAINTED.has(role)))) {
    return (u, _r, out) => rampAt(ramp, clamp01(u), out);
  }
  if (typeof paint === 'string') {
    const c = look.rgb[paint];
    return (_u, _r, out) => {
      out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
    };
  }
  const stops: Rgb[] = paint.map((role) => look.rgb[role]);
  return (u, _r, out) => {
    const x = clamp01(u) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(x));
    const a = stops[Math.max(0, i)] ?? [1, 1, 1];
    const b = stops[i + 1] ?? a;
    const t = x - i;
    out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t);
  };
}

interface Clock { at: number; dur: number; loop: boolean; stop: boolean; ground: boolean }

function clockOf(spec: LayerTiming, def: EffectDef): Clock {
  const cyclic = def.timing === 'loop' || def.timing === 'sustained' || def.timing === 'reactive';
  const start = spec.at ?? 0;
  const stop = spec.when === 'stop';
  const loop = spec.loop ?? (cyclic && !stop);
  const dur = spec.dur ?? (loop ? def.duration : stop ? (def.release ?? def.duration) - start : def.duration - start);
  return { at: start, dur: Math.max(1e-4, dur), loop, stop, ground: spec.space === 'ground' };
}

/**
 * Layer time in seconds, or -1 when the layer is not showing. Sets PHASE.u and PHASE.k. A part runs on its own
 * clock when the game asked (PartStyle.delay, speed): later by its delay, faster by its rate.
 */
const PHASE = { u: 0, k: 0 };
function phase(c: Clock, run: Run, m: Mods): number {
  const lt = (run.age - (c.stop ? run.stopAge : 0) - c.at - m.delay) * m.rate;
  if (!(lt >= 0)) return -1;
  if (c.loop) {
    PHASE.k = Math.floor(lt / c.dur);
    PHASE.u = lt / c.dur - PHASE.k;
    return lt;
  }
  if (lt > c.dur) return -1;
  PHASE.k = 0;
  PHASE.u = lt / c.dur;
  return lt;
}

/**
 * What stopping does to a layer at this moment: END.a multiplies its alpha and END.s its size. Without `close` that is
 * the release fade; with it, the layer's own curves over the release take the fade's place.
 */
const END = { a: 1, s: 1, o: 1 };
/** A layer of a part the game switched off. It keeps its place, so the layers after it draw exactly as before. */
const OFF: Layer = { draw() {} };

/**
 * Also sets END.o, the opacity the game asked for (the play's and the part's). It is applied last, after a flat theme
 * has turned fades into shrinking, so a game's opacity is never mistaken for a fade.
 */
function ending(spec: LayerTiming, c: Clock, run: Run, m: Mods): void {
  END.s = m.size;
  END.o = run.opacity * m.opacity;
  if (c.stop) { END.a = 1; return; }
  const close = spec.close;
  if (!close || run.end <= 0) { END.a = run.env; return; }
  END.a = Math.max(0, at(close.alpha, run.end, 1));
  END.s *= Math.max(0, at(close.size, run.end, 1));
}

const RNG = new Rng(1);
const RGB: [number, number, number] = [1, 1, 1];
const ORIGIN: [number, number, number] = [0, 0, 0];
const PARTICLE: Particle = {
  i: 0, n: 0, u: 0, age: 0, life: 1, r: [0, 0, 0, 0], x: 0, y: 0, z: 0, vx: 0, vy: 0,
  size: 1, aspect: 1, rot: 0, alpha: 1, rgb: [1, 1, 1], glow: 0,
};

function spritesLayer(spec: SpritesSpec, def: EffectDef, look: Look, index: number, density: number, m: Mods): Layer {
  const clock = clockOf(spec, def);
  // One of the game's own pictures in place of the mark, when it gave one (Styling.shapes, PartStyle.sprite). It turns
  // the way the mark it replaces turns.
  const pic = pictureOf(spec.sprite, look);
  const picMark = pic ? pictureMark(pic) : null;
  const shapeName = markShape(spec.sprite, look);
  const shape = picMark ? picMark.shape : (SPRITE_SHAPES.get(shapeName) ?? 0);
  const isGlow = !pic && shapeName === 'glow';
  const paint = compilePaint(spec.color, look);
  const lifeMax = maxOf(spec.life);
  const byRate = spec.rate !== undefined;
  const period = byRate ? lifeMax : clock.loop ? clock.dur : Infinity;
  const wanted = byRate ? (spec.rate ?? 0) * lifeMax : (spec.count ?? 1);
  // A count or rate of zero draws nothing, and so does a density of zero (a game or a part that asks for none);
  // anything above zero keeps at least one particle at low density.
  const n = wanted > 0 && density > 0 ? Math.max(1, Math.round(wanted * density)) : 0;
  const jitter = look.jitter;
  const emit = byRate ? period : Math.min(spec.emit ?? 0, period);
  const window = clock.loop ? Infinity : byRate ? clock.dur : Infinity;
  const from = spec.from ?? { shape: 'point' as const };
  // The game's gravity multiplier and wind (Styling.gravity, wind) act on every particle layer, in the effect's own axes.
  const gx = (typeof spec.gravity === 'number' ? 0 : (spec.gravity?.[0] ?? 0)) * look.gravity + look.wind;
  const gy = (typeof spec.gravity === 'number' ? -spec.gravity : (spec.gravity?.[1] ?? 0)) * look.gravity + look.lift;
  const drag = Math.max(0, spec.drag ?? 0);
  const alphaOver: Curve = spec.alphaOver ?? fall(0.6);
  // A themed spark points along its motion in every theme, and so does a shard the theme draws as a block. A block
  // has a direction to show only when it is stretched: a square one stays square to the pixel grid.
  const arrow = ARROW_SHAPES.has(shapeName);
  const rotMode = spec.rot ?? (arrow || spec.sprite === 'spark' || (spec.sprite === 'shard' && shapeName === 'square') ? 'velocity' : 0);
  // A picture is drawn plain unless the game asked for added light, and has no edge to outline.
  const add = addOf(look, pic ? 0 : clamp01(spec.glow ?? (isGlow ? 1 : 0.5)) * look.glow);
  const soft = isGlow ? 1 : look.edge;
  const outline = !pic && look.outline > 0 && add < 0.5 && !isGlow ? look.outline : 0;
  const param = picMark ? picMark.param : 0.35;
  const picAspect = picMark ? picMark.aspect : 1;
  // A floor to bounce on (Styling.floor), for particles that fly freely in the effect's upright plane.
  const floor = clock.ground || spec.orbit !== undefined || spec.pull ? null : (look.floor ?? null);
  const blent = look.blend !== undefined;
  const own = m.delay !== 0 || m.rate !== 1;
  const baseAlpha = spec.alpha ?? 1;
  // Flat themes turn most of a fade into shrinking (Theme.solid). Soft glows keep fading: they have no edge to ghost.
  const solid = isGlow ? 0 : look.solid;
  const p = PARTICLE;
  const pr = p.r as [number, number, number, number];

  return {
    draw(run) {
      const base = (clock.stop ? run.stopAge : 0) + clock.at;
      // The part's own clock (PartStyle.delay, speed): later by its delay, faster by its rate.
      const lt = (run.age - base - m.delay) * m.rate;
      if (!(lt >= 0)) return;
      const stopLt = Math.min(window, clock.stop ? Infinity : (run.stopAge - base - m.delay) * m.rate);
      ending(spec, clock, run, m);
      const endA = END.a;
      const endS = END.s;
      const endO = END.o;
      const pl = placed(run, clock.ground, spec.flat === true, m);
      const frame = run.frame;
      const upright = pic?.upright === true ? uprightRot(pl, run.view) : null;
      const texBefore = frame.tex;
      if (pic) frame.tex = pic;
      const finite = period !== Infinity;
      for (let i = 0; i < n; i += 1) {
        const bi = emit > 0 ? (emit * (i + hash01(run.seed, index, i, 7919))) / n : 0;
        let k = 0;
        let age = lt - bi;
        if (finite) {
          k = Math.floor(age / period);
          age -= k * period;
          if (k * period + bi > stopLt) {
            k -= 1;
            age += period;
          }
          if (k * period + bi > stopLt) continue;
          if (k < 0 && !run.seamless) continue;
        } else if (age < 0 || bi > stopLt) continue;
        RNG.reset(hash(run.seed, index, i, run.seamless || !finite ? 0 : k));
        pr[0] = RNG.next(); pr[1] = RNG.next(); pr[2] = RNG.next(); pr[3] = RNG.next();
        const life = Math.min(pick(spec.life, RNG.next(), 1), period);
        if (age >= life) continue;
        const u = age / life;

        let x0 = 0;
        let y0 = 0;
        let outward = RNG.next() * TAU;
        const ra = RNG.next();
        const rb = RNG.next();
        if (from.shape === 'disc' || from.shape === 'ring') {
          const ang = ra * TAU;
          const rad = from.shape === 'ring' ? from.r : from.r * Math.sqrt(rb);
          x0 = Math.cos(ang) * rad + (from.at?.[0] ?? 0);
          y0 = Math.sin(ang) * rad + (from.at?.[1] ?? 0);
          outward = ang;
        } else if (from.shape === 'arc') {
          const ang = lerp(from.a0, from.a1, ra);
          x0 = Math.cos(ang) * from.r + (from.at?.[0] ?? 0);
          y0 = Math.sin(ang) * from.r + (from.at?.[1] ?? 0);
          outward = ang;
        } else if (from.shape === 'box') {
          x0 = (ra - 0.5) * from.w + (from.at?.[0] ?? 0);
          y0 = (rb - 0.5) * from.h + (from.at?.[1] ?? 0);
        } else if (from.shape === 'line') {
          x0 = lerp(from.from[0], from.to[0], ra);
          y0 = lerp(from.from[1], from.to[1], ra);
        } else {
          x0 = from.at?.[0] ?? 0;
          y0 = from.at?.[1] ?? 0;
        }
        const cone = RNG.next() - 0.5;
        const theta = spec.dir === undefined ? outward + cone * (spec.spread ?? 0) : spec.dir + cone * (spec.spread ?? 0.5);
        const speed = pick(spec.speed, RNG.next(), 0);
        const vx = Math.cos(theta) * speed;
        const vy = Math.sin(theta) * speed;
        let d = age;
        let g = 0.5 * age * age;
        let decay = 1;
        if (drag > 1e-4) {
          decay = Math.exp(-drag * age);
          d = (1 - decay) / drag;
          g = (age - d) / drag;
        }
        let x = x0 + vx * d + gx * g;
        let y = y0 + vy * d + gy * g;
        let vxNow = vx * decay + gx * (drag > 1e-4 ? d : age);
        let vyNow = vy * decay + gy * (drag > 1e-4 ? d : age);
        if (floor) {
          bounced(x0, y0, vx, vy, gx, gy, drag, age, floor);
          x = FLIGHT.x; y = FLIGHT.y; vxNow = FLIGHT.vx; vyNow = FLIGHT.vy;
        }
        if (spec.wobble) {
          const w = age * spec.wobble.freq;
          x += spec.wobble.amp * noise1(w + pr[0] * 97, 11);
          y += spec.wobble.amp * noise1(w + pr[1] * 97, 23);
        }
        const orbit = spec.orbit === undefined ? 0 : pick(spec.orbit, RNG.next(), 0) * age;
        if (orbit !== 0) {
          const c = Math.cos(orbit);
          const s = Math.sin(orbit);
          const tx = x * c - y * s;
          y = x * s + y * c;
          x = tx;
          const tvx = vxNow * c - vyNow * s;
          vyNow = vxNow * s + vyNow * c;
          vxNow = tvx;
        }
        if (spec.pull) {
          const t = at(spec.pull.over, u, 0);
          x = lerp(x, spec.pull.to[0], t);
          y = lerp(y, spec.pull.to[1], t);
        }
        if (jitter > 0) {
          // The element's crackle: each particle jumps a little, 24 times a second.
          const beat = Math.floor(run.age * 24 + 1e-6);
          x += (hash01(run.seed, index + 4096, i, beat) - 0.5) * 0.24 * jitter;
          y += (hash01(run.seed, index + 8192, i, beat) - 0.5) * 0.24 * jitter;
        }
        // The theme's size boost is for small marks, which vanish in hard-edged styles; big puffs keep their size.
        const size0 = pick(spec.size, RNG.next(), 1);
        const size = size0 * at(spec.sizeOver, u, 1) * (1 + (look.chunk - 1) * clamp01((0.8 - size0) / 0.5));
        const aspect = pick(spec.aspect, RNG.next(), 1);
        const spin = spec.spin === undefined ? 0 : pick(spec.spin, RNG.next(), 0) * age;
        const rot = rotMode === 'velocity' ? (arrow || spec.rot !== undefined || aspect >= 1.25 ? Math.atan2(vyNow, vxNow) : 0)
          : rotMode === 'radial' ? Math.atan2(y, x)
          : pick(rotMode, RNG.next(), 0) + spin;
        paint(u, pr[2], RGB);
        p.i = i; p.n = n; p.u = u; p.age = age; p.life = life;
        p.x = x; p.y = y; p.z = spec.depth ? (pr[3] - 0.5) * spec.depth : 0;
        p.vx = vxNow; p.vy = vyNow; p.size = size; p.aspect = aspect; p.rot = rot;
        const lifeFade = at(alphaOver, u, 1);
        p.alpha = baseAlpha * lifeFade;
        p.rgb[0] = RGB[0]; p.rgb[1] = RGB[1]; p.rgb[2] = RGB[2];
        p.glow = add;
        if (spec.each) spec.each(p);
        // What the game asked for stands whatever `each` wrote: its blend, and its floor under a particle that started above it.
        if (blent) p.glow = add;
        if (floor && y0 >= floor.y && p.y < floor.y) p.y = floor.y;
        let wx = 0;
        let wy = 0;
        let wz = 0;
        if (spec.world) {
          // The moment this particle was let go, on the effect's clock.
          run.originAt(own ? base + m.delay + ((finite ? k * period : 0) + bi) / m.rate : base + (finite ? k * period : 0) + bi, ORIGIN);
          wx = ORIGIN[0] - run.ox; wy = ORIGIN[1] - run.oy; wz = ORIGIN[2] - run.oz;
        }
        let alpha = p.alpha * endA * (clock.loop ? run.rise : 1);
        let sized = p.size * endS;
        if (solid > 0) {
          // The fade over life and the effect's release keep their visual weight (area x alpha) but most of it
          // becomes a smaller mark instead of a fainter one.
          const fade = clamp01(lifeFade * endA * (clock.loop ? run.rise : 1));
          if (fade > 0.003 && fade < 1) {
            sized *= fade ** (solid * 0.5);
            alpha *= fade ** -solid;
          }
        }
        // A picture keeps its own proportions: the stretch of the mark it stands in for is not laid on it.
        frame.mark(pl, p.x, p.y, p.z, sized, pic ? picAspect : p.aspect, upright ?? p.rot, shape, p.rgb[0], p.rgb[1], p.rgb[2],
          alpha * endO, soft, param, p.glow, outline, pr[2], u, wx, wy, wz);
      }
      if (pic) frame.tex = texBefore;
    },
  };
}

const PX: number[] = [];
const PY: number[] = [];
const PZ: number[] = [];

/** Lay a strip along the host-space points in PX/PY/PZ. */
function strip(
  frame: Frame, count: number, nx: number, ny: number, nz: number, width: (q: number) => number,
  paint: PaintFn, paintAt: (q: number) => number, alpha: number, add: number, soft: number,
): void {
  let lx = 0, ly = 0, lz = 0, lr = 0, lg = 0, lb = 0, rx = 0, ry = 0, rz = 0, lq = 0;
  for (let j = 0; j < count; j += 1) {
    const a = Math.max(0, j - 1);
    const b = Math.min(count - 1, j + 1);
    const tx = (PX[b] ?? 0) - (PX[a] ?? 0);
    const ty = (PY[b] ?? 0) - (PY[a] ?? 0);
    const tz = (PZ[b] ?? 0) - (PZ[a] ?? 0);
    let sx = ny * tz - nz * ty;
    let sy = nz * tx - nx * tz;
    let sz = nx * ty - ny * tx;
    const len = Math.hypot(sx, sy, sz) || 1;
    const q = count > 1 ? j / (count - 1) : 0;
    const w = width(q) / len;
    sx *= w; sy *= w; sz *= w;
    const cx = PX[j] ?? 0;
    const cy = PY[j] ?? 0;
    const cz = PZ[j] ?? 0;
    paint(paintAt(q), 0, RGB);
    if (j > 0) {
      // Each quad is four triangles around its centre. The split is symmetric, so a host whose y axis points the
      // other way (where left and right swap) draws exactly the same pixels, and a tapering strip shades evenly.
      const nlx = cx - sx, nly = cy - sy, nlz = cz - sz, nrx = cx + sx, nry = cy + sy, nrz = cz + sz;
      const mx = (lx + rx + nlx + nrx) / 4, my = (ly + ry + nly + nry) / 4, mz = (lz + rz + nlz + nrz) / 4;
      const mq = (lq + q) / 2, mr = (lr + RGB[0]) / 2, mg = (lg + RGB[1]) / 2, mb = (lb + RGB[2]) / 2;
      frame.vert(lx, ly, lz, add, lq, -1, soft, lr, lg, lb, alpha);
      frame.vert(rx, ry, rz, add, lq, 1, soft, lr, lg, lb, alpha);
      frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
      frame.vert(rx, ry, rz, add, lq, 1, soft, lr, lg, lb, alpha);
      frame.vert(nrx, nry, nrz, add, q, 1, soft, RGB[0], RGB[1], RGB[2], alpha);
      frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
      frame.vert(nrx, nry, nrz, add, q, 1, soft, RGB[0], RGB[1], RGB[2], alpha);
      frame.vert(nlx, nly, nlz, add, q, -1, soft, RGB[0], RGB[1], RGB[2], alpha);
      frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
      frame.vert(nlx, nly, nlz, add, q, -1, soft, RGB[0], RGB[1], RGB[2], alpha);
      frame.vert(lx, ly, lz, add, lq, -1, soft, lr, lg, lb, alpha);
      frame.vert(mx, my, mz, add, mq, 0, soft, mr, mg, mb, alpha);
    }
    lx = cx - sx; ly = cy - sy; lz = cz - sz; rx = cx + sx; ry = cy + sy; rz = cz + sz;
    lr = RGB[0]; lg = RGB[1]; lb = RGB[2]; lq = q;
  }
}

function ribbonLayer(spec: RibbonSpec, def: EffectDef, look: Look, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const paint = compilePaint(spec.color, look);
  const segments = Math.max(2, spec.segments ?? 24);
  const add = addOf(look, clamp01(spec.glow ?? 0.5) * look.glow);
  const taper = spec.taper ?? ((q: number): number => Math.sin(Math.PI * q) ** 0.6);
  return {
    draw(run) {
      if (phase(clock, run, m) < 0) return;
      const u = PHASE.u;
      const head = clamp01(at(spec.head, u, 1));
      const tail = clamp01(at(spec.tail, u, 0));
      ending(spec, clock, run, m);
      const endS = END.s;
      const endO = END.o;
      let alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
      if (head - tail < 1e-4 || alpha * endO <= 0.003) return;
      // Flat themes: a fading ribbon thins instead of turning into a ghost (Theme.solid).
      let thin = 1;
      if (look.solid > 0 && alpha < 1) {
        thin = alpha ** look.solid;
        alpha **= 1 - look.solid;
      }
      const pl = placed(run, clock.ground, true, m);
      for (let j = 0; j <= segments; j += 1) {
        const pt = spec.path(lerp(tail, head, j / segments), u);
        PX[j] = pl.ox + pl.s * (pl.bxx * pt[0] + pl.byx * pt[1]);
        PY[j] = pl.oy + pl.s * (pl.bxy * pt[0] + pl.byy * pt[1]);
        PZ[j] = pl.oz + pl.s * (pl.bxz * pt[0] + pl.byz * pt[1]);
      }
      const half = at(spec.width, u, 0.1) * 0.5 * pl.s * thin * endS;
      strip(run.frame, segments + 1, pl.bnx, pl.bny, pl.bnz, (q) => half * taper(q), paint,
        (q) => lerp(tail, head, q), alpha * endO, add, look.edge);
    },
  };
}

function trailLayer(spec: TrailSpec, def: EffectDef, look: Look, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const paint = compilePaint(spec.color, look);
  const segments = Math.max(2, spec.segments ?? 20);
  const add = addOf(look, clamp01(spec.glow ?? 0.6) * look.glow);
  return {
    draw(run) {
      if (phase(clock, run, m) < 0) return;
      const u = PHASE.u;
      ending(spec, clock, run, m);
      const endS = END.s;
      const endO = END.o;
      let alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
      if (alpha * END.o <= 0.003) return;
      let thin = 1;
      if (look.solid > 0 && alpha < 1) {
        thin = alpha ** look.solid;
        alpha **= 1 - look.solid;
      }
      const pl = placed(run, clock.ground, true, m);
      // The head is where the effect is now (run.ox), which follows the game's clock even in a stepped theme.
      const end = Math.min(run.rawAge, run.stopAge);
      for (let j = 0; j <= segments; j += 1) {
        run.originAt(Math.max(0, end - spec.length * (1 - j / segments)), ORIGIN);
        PX[j] = ORIGIN[0]; PY[j] = ORIGIN[1]; PZ[j] = ORIGIN[2];
      }
      if (m.tf) {
        // A part the game moved (PartStyle.offset) trails from where it is drawn.
        const mx = pl.ox - run.ox; const my = pl.oy - run.oy; const mz = pl.oz - run.oz;
        for (let j = 0; j <= segments; j += 1) { PX[j] = (PX[j] ?? 0) + mx; PY[j] = (PY[j] ?? 0) + my; PZ[j] = (PZ[j] ?? 0) + mz; }
      }
      const half = at(spec.width, u, 0.1) * 0.5 * pl.s * thin * endS;
      strip(run.frame, segments + 1, pl.bnx, pl.bny, pl.bnz, (q) => half * q ** 0.7, paint, (q) => q, alpha * endO, add, look.edge);
    },
  };
}

function shapeItem(def: ShapeDef): ShapeItem {
  return {
    kind: 'shape', def, screen: false, anchor: null, pos: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0],
    p: new Float32Array(16), c: new Float32Array(12), t: [0, 0, 0, 1], add: 0, aspect: 1, unit: 0,
  };
}

function fillShape(item: ShapeItem, shape: ShapeDef, spec: { color?: Role; color2?: Role; color3?: Role; p?: Record<string, Curve> }, look: Look, u: number, playSeed: number, hw: number, hh: number, closing?: Record<string, Curve>, end = 0): void {
  let slot = 0;
  for (const name in shape.params) {
    if (slot >= 16) break;
    const v = at(spec.p?.[name], u, shape.params[name] ?? 0);
    // `close.p` scales a shape's inputs over the release.
    item.p[slot] = closing ? v * at(closing[name], end, 1) : v;
    slot += 1;
  }
  const c0 = look.rgb[spec.color ?? 'primary'];
  const c1 = look.rgb[spec.color2 ?? spec.color ?? 'primary'];
  const c2 = look.rgb[spec.color3 ?? spec.color2 ?? spec.color ?? 'primary'];
  item.c.set(c0, 0); item.c.set(c1, 4); item.c.set(c2, 8);
  // The spare fourth numbers carry what GLSL reads as PLAY and SIZE.
  item.c[3] = playSeed; item.c[7] = hw; item.c[11] = hh;
}

function shapeLayer(shape: ShapeDef, spec: ShapeSpec, def: EffectDef, look: Look, index: number, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const item = shapeItem(shape);
  const add = addOf(look, clamp01(spec.glow ?? 0.5) * look.glow);
  const sizeX: Curve = typeof spec.size === 'object' ? spec.size[0] : spec.size;
  const sizeY: Curve = typeof spec.size === 'object' ? spec.size[1] : spec.size;
  return {
    draw(run) {
      const lt = phase(clock, run, m);
      if (lt < 0) return;
      const u = PHASE.u;
      ending(spec, clock, run, m);
      const alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
      const hw = at(sizeX, u, 1) * END.s;
      const hh = at(sizeY, u, 1) * END.s;
      if (alpha * END.o <= 0.003 || hw <= 0 || hh <= 0) return;
      const pl = placed(run, clock.ground, true, m);
      const pos = typeof spec.pos === 'function' ? spec.pos(u) : (spec.pos ?? [0, 0]);
      const rot = at(spec.rot, u, 0);
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      item.pos[0] = pl.ox + pl.s * (pl.bxx * pos[0] + pl.byx * pos[1]);
      item.pos[1] = pl.oy + pl.s * (pl.bxy * pos[0] + pl.byy * pos[1]);
      item.pos[2] = pl.oz + pl.s * (pl.bxz * pos[0] + pl.byz * pos[1]);
      const a = hw * pl.s;
      const b = hh * pl.s;
      item.u[0] = (pl.bxx * c + pl.byx * s) * a; item.u[1] = (pl.bxy * c + pl.byy * s) * a; item.u[2] = (pl.bxz * c + pl.byz * s) * a;
      item.v[0] = (pl.byx * c - pl.bxx * s) * b; item.v[1] = (pl.byy * c - pl.bxy * s) * b; item.v[2] = (pl.byz * c - pl.bxz * s) * b;
      item.lying = pl.lying; item.floor = pl.floor;
      fillShape(item, shape, spec, look, u, hash01(run.seed, 0x91a7), hw, hh, clock.stop || run.end <= 0 ? undefined : spec.close?.p, run.end);
      item.t[0] = lt; item.t[1] = u; item.t[2] = hash01(run.seed, index, run.seamless ? 0 : PHASE.k); item.t[3] = alpha * END.o;
      item.add = add;
      item.aspect = hw / hh;
      run.frame.items.push(item);
    },
  };
}

function postLayer(shape: ShapeDef, spec: PostSpec, def: EffectDef, look: Look, index: number, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const item = shapeItem(shape);
  item.screen = true;
  const fallback = spec.fallback && spec.fallback !== 'none' ? shapeLayer(spec.fallback.shape, spec.fallback.spec, def, look, index, m) : null;
  // When its flashes start, as the flash limiter counts them (Builder.post gives it the same two numbers).
  const flashAt = clock.at + m.delay;
  const flashDur = clock.dur / m.rate;
  return {
    draw(run) {
      if (shape.warp && (!run.sceneImage || run.reduced)) {
        if (fallback && !run.reduced) fallback.draw(run);
        return;
      }
      if (spec.flash && run.reduced) return;
      const lt = phase(clock, run, m);
      if (lt < 0) return;
      const u = PHASE.u;
      ending(spec, clock, run, m);
      const alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
      if (alpha * END.o <= 0.003) return;
      if (spec.flash && !run.flashOn(index, PHASE.k, (clock.stop ? run.stopAge : 0) + flashAt + PHASE.k * flashDur)) return;
      item.anchor = spec.anchored ? [run.ox, run.oy, run.oz] : null;
      item.pos[0] = run.ox; item.pos[1] = run.oy; item.pos[2] = run.oz;
      // A part's size (PartStyle.size) reaches a full-screen shape through its unit, which is what GLSL reads as UNIT.
      item.unit = run.s * m.size;
      fillShape(item, shape, spec, look, u, hash01(run.seed, 0x91a7), 0, 0);
      item.t[0] = lt; item.t[1] = u; item.t[2] = hash01(run.seed, index); item.t[3] = alpha * END.o;
      item.add = 0;
      run.frame.items.push(item);
    },
  };
}

function textLayer(spec: TextSpec, def: EffectDef, look: Look, fallbackText: string, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const font = look.theme.font;
  const item: TextItem = {
    kind: 'text', text: spec.text ?? fallbackText, family: font.family, weight: font.weight, outline: font.outline,
    pos: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], rgba: [1, 1, 1, 1],
  };
  const rgb = look.rgb[spec.color];
  return {
    draw(run) {
      if (phase(clock, run, m) < 0 || item.text === '') return;
      const u = PHASE.u;
      ending(spec, clock, run, m);
      const alpha = at(spec.alpha, u, 1) * END.a * (clock.loop ? run.rise : 1);
      const size = at(spec.size, u, 0.5) * END.s;
      if (alpha * END.o <= 0.003 || size <= 0) return;
      const pl = placed(run, false, false, m);
      const pos = typeof spec.pos === 'function' ? spec.pos(u) : (spec.pos ?? [0, 0]);
      // A part the game turned or stretched (PartStyle.rotation, stretch) turns and stretches its text too.
      const rot = m.tf ? at(spec.rot, u, 0) + m.tf.rot : at(spec.rot, u, 0);
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const k = size * 0.5 * pl.s;
      const ku = m.tf ? k * m.tf.sx : k;
      const kv = m.tf ? k * m.tf.sy : k;
      // Text keeps the host's own upright, whatever way the effect is turned.
      const rx = run.view.right; const up = run.view.up;
      item.pos[0] = pl.ox + pl.s * (rx[0] * pos[0] + up[0] * pos[1]);
      item.pos[1] = pl.oy + pl.s * (rx[1] * pos[0] + up[1] * pos[1]);
      item.pos[2] = pl.oz + pl.s * (rx[2] * pos[0] + up[2] * pos[1]);
      item.u[0] = (rx[0] * c + up[0] * s) * ku; item.u[1] = (rx[1] * c + up[1] * s) * ku; item.u[2] = (rx[2] * c + up[2] * s) * ku;
      item.v[0] = (up[0] * c - rx[0] * s) * kv; item.v[1] = (up[1] * c - rx[1] * s) * kv; item.v[2] = (up[2] * c - rx[2] * s) * kv;
      item.rgba[0] = rgb[0]; item.rgba[1] = rgb[1]; item.rgba[2] = rgb[2]; item.rgba[3] = alpha * END.o;
      item.floor = pl.floor;
      run.frame.items.push(item);
    },
  };
}

function lightLayer(spec: LightSpec, def: EffectDef, look: Look, m: Mods): Layer {
  const clock = clockOf(spec, def);
  const rgb = look.rgb[spec.color];
  return {
    draw(run) {
      if (!run.lights || phase(clock, run, m) < 0) return;
      ending(spec, clock, run, m);
      const intensity = at(spec.intensity, PHASE.u, 1) * END.a * (clock.loop ? run.rise : 1) * END.o * run.lightGain;
      if (intensity <= 0.003) return;
      const pl = placed(run, false, false, m);
      const x = spec.pos?.[0] ?? 0;
      const y = spec.pos?.[1] ?? 0;
      run.frame.lights.push({
        x: pl.ox + pl.s * (pl.bxx * x + pl.byx * y), y: pl.oy + pl.s * (pl.bxy * x + pl.byy * y),
        z: pl.oz + pl.s * (pl.bxz * x + pl.byz * y), r: rgb[0], g: rgb[1], b: rgb[2], intensity, radius: spec.radius * pl.s,
      });
    },
  };
}

/** Collects what an effect's `build` declares. One per play. */
export class Builder implements Fx {
  readonly layers: Layer[] = [];
  readonly timed: Timed[] = [];
  motionFn: ((age: number) => Vec2) | null = null;
  flashes = 0;
  readonly flashClocks: FlashClock[] = [];
  loopSounds = 0;
  /** What was declared, in order: the layer kinds and the shapes they draw. For the registry and the gate. */
  readonly uses: LayerUse[] = [];
  readonly p: Readonly<Record<string, number>>;
  readonly intensity: number;
  readonly duration: number;
  readonly label: string;
  readonly look: Look;
  readonly rand: RngLike;
  private readonly def: EffectDef;
  private readonly density: number;
  private readonly reduced: boolean;
  private readonly inputs: Map<string, number>;
  private readonly aim: { target: [number, number] | null };
  private readonly parts: Readonly<Record<string, PartMods>> | null;
  /** Opacity of full-screen flashes (Styling.flash); at 0 they are left out. */
  private readonly flash: number;
  /** Size of every particle (Styling.particleSize). */
  private readonly particleSize: number;

  constructor(o: {
    def: EffectDef; look: Look; params: Record<string, number>; intensity: number; text: string; seed: number;
    density: number; reduced: boolean; inputs: Map<string, number>; aim: { target: [number, number] | null };
    /** The game's changes to named parts (Styling.parts), merged. */
    parts?: Readonly<Record<string, PartMods>> | null;
    flash?: number; particleSize?: number;
  }) {
    this.def = o.def;
    this.look = o.look;
    this.p = o.params;
    this.intensity = o.intensity;
    this.duration = o.def.duration;
    this.label = o.text;
    this.rand = new Rng(hash(o.seed, 0xb11d));
    this.density = o.density * (o.reduced ? 0.5 : 1);
    this.reduced = o.reduced;
    this.inputs = o.inputs;
    this.aim = o.aim;
    this.parts = o.parts ?? null;
    this.flash = o.flash ?? 1;
    this.particleSize = o.particleSize ?? 1;
  }

  /** A particle layer's changes: its part's, with the play's particle size. */
  private grains(mods: Mods): Mods {
    return this.particleSize === 1 ? mods : { ...mods, size: mods.size * this.particleSize };
  }

  /** How the game restyled the part a layer belongs to: its look and multipliers, or null when it is switched off. */
  private part(name: string | undefined): { look: Look; mods: Mods } | null {
    const p = name !== undefined && this.parts && Object.hasOwn(this.parts, name) ? this.parts[name] : undefined;
    if (!p) return { look: this.look, mods: NO_MODS };
    if (p.off) return null;
    return { look: partLook(this.look, p), mods: modsOf(p) };
  }

  get target(): Vec2 | null { return this.aim.target; }
  input(name: string, fallback: number): number { return this.inputs.get(name) ?? fallback; }
  recoloured(part?: string): boolean {
    return this.look.recoloured === true || (part !== undefined && (this.parts?.[part]?.colors.length ?? 0) > 0);
  }

  sprites(spec: SpritesSpec): void {
    this.uses.push({ kind: 'sprites', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground' });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(spritesLayer(spec, this.def, part.look, this.layers.length, this.density * part.mods.density, this.grains(part.mods)), part.look) : OFF);
  }
  ribbon(spec: RibbonSpec): void {
    this.uses.push({ kind: 'ribbon', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground' });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(ribbonLayer(spec, this.def, part.look, part.mods), part.look) : OFF);
  }
  trail(spec: TrailSpec): void {
    this.uses.push({ kind: 'trail', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground' });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(trailLayer(spec, this.def, part.look, part.mods), part.look) : OFF);
  }
  shape(def: ShapeDef, spec: ShapeSpec): void {
    // A warp on fx.shape would be drawn by some hosts and silently skipped by the rest, with nothing in its place.
    if (def.warp) throw new Error(`shape "${def.name}" is a warp: draw it with fx.post(shape, { anchored: true, fallback }), not fx.shape`);
    this.uses.push({ kind: 'shape', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground', shape: def.name });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(shapeLayer(def, spec, this.def, part.look, this.layers.length, part.mods), part.look) : OFF);
  }
  post(def: ShapeDef, spec: PostSpec): void {
    // Styling.flash dims every full-screen flash, and at 0 leaves them out like a part switched off.
    const dim = spec.flash ? this.flash : 1;
    const named = dim > 0 ? this.part(spec.name) : null;
    const part = named && dim < 1 ? { look: named.look, mods: { ...named.mods, opacity: named.mods.opacity * dim } } : named;
    // A flash the game switched off is not drawn, so the flash limiter must not count it either.
    if (spec.flash && part) {
      this.flashes += 1;
      const c = clockOf(spec, this.def);
      // A part on its own clock (PartStyle.delay, speed) flashes when that clock says.
      this.flashClocks.push({ layer: this.layers.length, at: c.at + part.mods.delay, dur: c.dur / part.mods.rate, loop: c.loop, stop: c.stop });
    }
    this.uses.push({
      kind: 'post', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', shape: def.name, flash: spec.flash === true,
      warp: def.warp === true, fallback: spec.fallback !== undefined,
    });
    this.layers.push(part ? dressed(postLayer(def, spec, this.def, part.look, this.layers.length, part.mods), part.look) : OFF);
  }
  text(spec: TextSpec): void {
    this.uses.push({ kind: 'text', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground' });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(textLayer(spec, this.def, part.look, this.label, part.mods), part.look) : OFF);
  }
  light(spec: LightSpec): void {
    this.uses.push({ kind: 'light', name: spec.name, at: spec.at ?? 0, when: spec.when ?? 'start', ground: spec.space === 'ground' });
    const part = this.part(spec.name);
    this.layers.push(part ? lightLayer(spec, this.def, part.look, part.mods) : OFF);
  }
  sim<S>(spec: SimSpec<S>): void {
    this.uses.push({ kind: 'sim', name: spec.name, at: spec.at ?? 0, when: 'start' });
    const part = this.part(spec.name);
    this.layers.push(part ? dressed(simLayer(spec, part.look, this.layers.length, this.density * part.mods.density, this.grains(part.mods)), part.look) : OFF);
  }

  feel(spec: FeelSpec): void {
    const calm: FeelSpec = this.reduced ? { ...spec, shake: 0, zoom: 0, hitstop: Math.min(spec.hitstop ?? 0, 60) } : spec;
    this.timed.push({ at: spec.at ?? 0, when: spec.when ?? 'start', kind: 'feel', feel: calm });
  }

  sound(name: SoundName, spec: SoundSpec = {}): void {
    if (spec.loop) this.loopSounds += 1;
    this.timed.push({ at: spec.at ?? 0, when: spec.when ?? 'start', kind: 'sound', sound: spec, name });
  }

  signal(name: string, at: number): void {
    this.timed.push({ at, when: 'start', kind: 'signal', name });
  }

  motion(fn: (age: number) => Vec2): void {
    this.motionFn = fn;
  }
}
