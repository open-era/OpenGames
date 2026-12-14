// The sim layer: the escape hatch for effects that need real stepped particles. It runs at a fixed step and is
// replayed from zero on a seek, so stepping and seeking still draw the same picture.
import { clamp01 } from './curve.ts';
import type { Place } from './frame.ts';
import type { Layer, Run } from './layers.ts';
import { addOf, markShape, pictureMark, pictureOf, placed, SPRITE_SHAPES, uprightRot } from './part.ts';
import type { Mods } from './part.ts';
import { hash, Rng } from './rng.ts';
import type { Look, Pen, SimIo, SimSpec, Vec2 } from './types.ts';

const SIM_STEP = 1 / 60;
/**
 * A seek replays a sim from zero, step for step as stepping ran it, so the two agree. Only a single jump of more than
 * ten minutes of sim time starts again from init() ten minutes before the target, so a seek never hangs.
 */
const SIM_MAX_STEPS = 36000;

/**
 * What a sim has worked out so far. It is kept apart from the layer so a play restyled while it runs
 * (handle.style) can hand it to the rebuilt layer, and the sim goes on from where it is under the new forces.
 */
export interface SimMem {
  state: unknown;
  steps: number;
  seed: number;
  /** The stop age the steps run so far were told about. */
  stopSeen: number;
  /** Its random numbers, which go on from where the steps so far left them. */
  rng: Rng;
}

export function simLayer<S>(spec: SimSpec<S>, look: Look, index: number, density: number, mods: Mods): Layer {
  const start = spec.at ?? 0;
  const ground = spec.space === 'ground';
  const mem: SimMem = { state: null, steps: 0, seed: -1, stopSeen: Infinity, rng: new Rng(1) };
  let current: Run | null = null;
  let place: Place | null = null;
  const io: SimIo = {
    input: (name, fallback) => current?.inputs.get(name) ?? fallback,
    get target(): Vec2 { return current?.target ?? [0, 0]; },
    get intensity(): number { return current?.intensity ?? 1; },
    density,
    gravity: look.gravity,
    wind: look.wind,
    floor: look.floor ?? null,
    stopped: false,
    sinceStop: 0,
  };
  const pen: Pen = {
    mark(m) {
      if (!current || !place) return;
      const frame = current.frame;
      const pic = pictureOf(m.sprite, look);
      if (pic) {
        // One of the game's own pictures in place of the mark: drawn plain unless the game asked for added light.
        // The colour is sent as ever; a renderer multiplies the picture by it only when the picture asks (tint).
        const as = pictureMark(pic);
        const tint = typeof m.color === 'string' ? look.rgb[m.color] : m.color;
        const before = frame.tex;
        frame.tex = pic;
        frame.mark(place, m.x, m.y, m.z ?? 0, m.size * look.chunk * mods.size, as.aspect,
          pic.upright === true ? uprightRot(place, current.view) : (m.rot ?? 0), as.shape, tint[0], tint[1], tint[2],
          (m.alpha ?? 1) * current.env * current.opacity * mods.opacity, look.edge, as.param, addOf(look, 0), 0, m.rand ?? 0, 0);
        frame.tex = before;
        return;
      }
      const name = markShape(m.sprite, look);
      const glow = name === 'glow';
      const rgb = typeof m.color === 'string' ? look.rgb[m.color] : m.color;
      const add = addOf(look, clamp01(m.glow ?? (glow ? 1 : 0.5)) * look.glow);
      frame.mark(place, m.x, m.y, m.z ?? 0, m.size * look.chunk * mods.size, m.aspect ?? 1, m.rot ?? 0, SPRITE_SHAPES.get(name) ?? 0,
        rgb[0], rgb[1], rgb[2], (m.alpha ?? 1) * current.env * current.opacity * mods.opacity, glow ? 1 : look.edge, 0.35, add,
        look.outline > 0 && add < 0.5 && !glow ? look.outline : 0, m.rand ?? 0, 0);
    },
  };
  return {
    mem,
    draw(run) {
      // The part's own clock (PartStyle.delay, speed): later by its delay, faster by its rate.
      const lt = (run.age - start - mods.delay) * mods.rate;
      if (lt < 0) return;
      const want = Math.floor(lt / SIM_STEP + 1e-6);
      const rng = mem.rng;
      current = run;
      // A step at sim time t is told the effect has stopped when t is at or after the stop. Steps already run before
      // a stop became known (a seek back, stop(), a seek forward) were told otherwise: then the sim runs again from zero.
      const stopAt = (run.stopAge - start - mods.delay) * mods.rate;
      const restop = run.stopAge !== mem.stopSeen && (mem.steps - 1) * SIM_STEP >= (Math.min(run.stopAge, mem.stopSeen) - start - mods.delay) * mods.rate;
      mem.stopSeen = run.stopAge;
      if (mem.state === null || want < mem.steps || mem.seed !== run.seed || restop) {
        mem.seed = run.seed;
        rng.reset(hash(run.seed, index, 0x51));
        mem.state = spec.init(rng);
        mem.steps = 0;
      }
      if (want - mem.steps > SIM_MAX_STEPS) {
        rng.reset(hash(run.seed, index, 0x51));
        mem.state = spec.init(rng);
        mem.steps = want - SIM_MAX_STEPS;
      }
      const state = mem.state as S;
      while (mem.steps < want) {
        const t = mem.steps * SIM_STEP;
        io.stopped = t >= stopAt;
        io.sinceStop = io.stopped ? t - stopAt : 0;
        spec.step(state, SIM_STEP, t, rng, io);
        mem.steps += 1;
      }
      io.stopped = lt >= stopAt;
      io.sinceStop = io.stopped ? lt - stopAt : 0;
      place = placed(run, ground, false, mods);
      spec.draw(state, pen, lt, io);
      current = null;
    },
  };
}
