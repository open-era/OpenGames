// What a play's style does to one layer besides recolouring it: its part's size, opacity, density, timing and
// place (Styling.parts), the game's own pictures in place of marks, how the layer is laid over the game's picture,
// and the floor its particles bounce on. The layers call these; effect files never do.
import { PICTURE_MARK } from './frame.ts';
import type { Place } from './frame.ts';
import type { Layer, Run } from './layers.ts';
import type { PartMods } from './style.ts';
import { MARK_SHAPES } from './types.ts';
import type { Look, MarkShape, Picture, Sprite, ThemedSprite, View } from './types.ts';

/** What a play's style does to one layer: its part's multipliers, its own clock and its own place. */
export interface Mods {
  size: number;
  opacity: number;
  density: number;
  /** The part starts this many seconds of the effect's time later, and plays this many times faster (PartStyle.delay, speed). */
  delay: number;
  rate: number;
  /** Moved, turned and stretched in the effect's own frame (PartStyle.offset, rotation, stretch); null when it is not. */
  tf: { dx: number; dy: number; rot: number; sx: number; sy: number } | null;
}
export const NO_MODS: Mods = { size: 1, opacity: 1, density: 1, delay: 0, rate: 1, tf: null };

export function modsOf(p: PartMods): Mods {
  const moved = p.dx !== 0 || p.dy !== 0 || p.rot !== 0 || p.sx !== 1 || p.sy !== 1;
  return {
    size: p.size, opacity: p.opacity, density: p.density, delay: p.delay, rate: p.speed,
    tf: moved ? { dx: p.dx, dy: p.dy, rot: p.rot, sx: p.sx, sy: p.sy } : null,
  };
}

/** Where a layer is placed: the play's place, moved, turned and stretched as its part asks. */
export function placed(run: Run, ground: boolean, flat: boolean, m: Mods): Place {
  const pl = run.place(ground, flat);
  const t = m.tf;
  return t ? pl.shift(t.dx, t.dy, t.rot, t.sx, t.sy) : pl;
}

export const SPRITE_SHAPES = new Map<string, number>(MARK_SHAPES.map((name, i) => [name, i]));

/** The mark a sprite is drawn as: its part's own when the game gave one (PartStyle.sprite), else the theme's for a themed kind. */
export function markShape(sprite: Sprite, look: Look): MarkShape {
  if (typeof look.mark === 'string') return look.mark;
  return sprite === 'spark' || sprite === 'mote' || sprite === 'puff' || sprite === 'shard' || sprite === 'flare'
    ? look.sprites[sprite]
    : sprite;
}

/** The game's own picture a sprite is drawn from, or null: its part's (PartStyle.sprite), else the one given for its kind (Styling.shapes). */
export function pictureOf(sprite: Sprite, look: Look): Picture | null {
  if (look.mark !== undefined) return typeof look.mark === 'string' ? null : look.mark;
  const pics = look.pictures;
  return pics && Object.hasOwn(pics, sprite) ? (pics[sprite as ThemedSprite] ?? null) : null;
}

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Width over height of a picture: its region's, else the image's own, else the `aspect` it was given, else 1. */
export function pictureAspect(p: Picture): number {
  const r = p.region;
  if (r && positive(r[2]) && positive(r[3])) return r[2] / r[3];
  const im = (typeof p.image === 'object' && p.image !== null ? p.image : {}) as { naturalWidth?: unknown; naturalHeight?: unknown; width?: unknown; height?: unknown };
  const w = positive(im.naturalWidth) ? im.naturalWidth : im.width;
  const h = positive(im.naturalHeight) ? im.naturalHeight : im.height;
  if (positive(w) && positive(h)) return w / h;
  return positive(p.aspect) ? p.aspect : 1;
}

/** The shape number, the fourth mark input and the width over height a picture mark is drawn with. */
export function pictureMark(pic: Picture): { shape: number; param: number; aspect: number } {
  return { shape: PICTURE_MARK, param: pic.tint === true ? 1 : 0, aspect: pictureAspect(pic) };
}

/** The turn that stands a mark placed at `pl` upright on screen (Picture.upright). */
export function uprightRot(pl: Place, view: View): number {
  const r = view.right;
  const u = view.up;
  const xa = pl.fxx * r[0] + pl.fxy * r[1] + pl.fxz * r[2];
  const xb = pl.fxx * u[0] + pl.fxy * u[1] + pl.fxz * u[2];
  const ya = pl.fyx * r[0] + pl.fyy * r[1] + pl.fyz * r[2];
  const yb = pl.fyx * u[0] + pl.fyy * u[1] + pl.fyz * u[2];
  const turn = Math.atan2(xb, xa);
  // A mirrored place turns the other way round.
  return xa * yb - xb * ya < 0 ? turn : -turn;
}

/**
 * The share of a layer drawn as added light: the game's own when it said how the effect is laid over its picture
 * (Styling.blend: all of it for 'add', none of it otherwise), else the layer's.
 */
export const addOf = (look: Look, own: number): number => (look.blend === undefined ? own : look.blend === 'add' ? 1 : 0);

/**
 * A layer whose look multiplies or screens: the frame is told while it draws, so its marks and ribbon pieces carry
 * the blend and never join a run drawn another way, and its shapes and text are given it afterwards.
 */
export function dressed(layer: Layer, look: Look): Layer {
  const blend = look.blend === 'multiply' || look.blend === 'screen' ? look.blend : null;
  if (!blend) return layer;
  const out: Layer = {
    draw(run) {
      const f = run.frame;
      const before = f.blend;
      const from = f.items.length;
      f.blend = blend;
      try {
        layer.draw(run);
      } finally {
        f.blend = before;
      }
      for (let i = from; i < f.items.length; i += 1) {
        const item = f.items[i];
        if (item && (item.kind === 'shape' || item.kind === 'text')) item.blend = blend;
      }
    },
  };
  if (layer.mem) out.mem = layer.mem;
  return out;
}

// ---------------------------------------------------------------- the floor

/** Where a particle is and how fast it moves, as `bounced` leaves them. */
export const FLIGHT = { x: 0, y: 0, vx: 0, vy: 0 };

/** Free flight for `t` seconds from (x0, y0) at (vx, vy) under (gx, gy) with drag: the same sums the sprite layer does. */
function fly(x0: number, y0: number, vx: number, vy: number, gx: number, gy: number, drag: number, t: number): void {
  let d = t;
  let g = 0.5 * t * t;
  let decay = 1;
  if (drag > 1e-4) {
    decay = Math.exp(-drag * t);
    d = (1 - decay) / drag;
    g = (t - d) / drag;
  }
  FLIGHT.x = x0 + vx * d + gx * g;
  FLIGHT.y = y0 + vy * d + gy * g;
  FLIGHT.vx = vx * decay + gx * (drag > 1e-4 ? d : t);
  FLIGHT.vy = vy * decay + gy * (drag > 1e-4 ? d : t);
}

function height(y0: number, vy: number, gy: number, drag: number, t: number): number {
  if (drag > 1e-4) {
    const d = (1 - Math.exp(-drag * t)) / drag;
    return y0 + vy * d + (gy * (t - d)) / drag;
  }
  return y0 + vy * t + gy * 0.5 * t * t;
}

/** When, within `span` seconds, a particle that starts at or above the floor first goes under it; -1 when it does not. */
function landing(y0: number, vy: number, gy: number, drag: number, span: number, floor: number): number {
  let hi = span;
  if (height(y0, vy, gy, drag, span) >= floor) {
    // Still above at the end. Pulled down, or not pulled at all, it never dipped under on the way. Pushed up while
    // moving down it may have dipped and come back: look at its lowest point.
    if (!(gy > 0 && vy < 0)) return -1;
    const low = drag > 1e-4 ? Math.log(1 - (vy * drag) / gy) / drag : -vy / gy;
    if (!(low > 0 && low < span) || height(y0, vy, gy, drag, low) >= floor) return -1;
    hi = low;
  }
  let lo = 0;
  for (let i = 0; i < 32; i += 1) {
    const mid = (lo + hi) / 2;
    if (height(y0, vy, gy, drag, mid) >= floor) lo = mid;
    else hi = mid;
  }
  return hi;
}

const MAX_BOUNCES = 6;

/**
 * A particle's flight with a floor under it (Styling.floor), into FLIGHT: on reaching the floor it keeps `bounce`
 * of its speed upward and loses `friction` of its speed sideways, and after a few bounces, or once a bounce would
 * be too small to see, it lies where it landed. A pure function of the age, like the flight itself: nothing is
 * stepped, so seeking still works. A particle that starts under the floor is left to fly as if there were none.
 */
export function bounced(
  x0: number, y0: number, vx: number, vy: number, gx: number, gy: number, drag: number, age: number,
  floor: { y: number; bounce: number; friction: number },
): void {
  let rest = age;
  for (let n = 0; ; n += 1) {
    const hit = y0 >= floor.y ? landing(y0, vy, gy, drag, rest, floor.y) : -1;
    if (hit < 0) {
      fly(x0, y0, vx, vy, gx, gy, drag, rest);
      return;
    }
    fly(x0, y0, vx, vy, gx, gy, drag, hit);
    x0 = FLIGHT.x;
    y0 = floor.y;
    vx = FLIGHT.vx * (1 - floor.friction);
    vy = Math.max(0, -FLIGHT.vy) * floor.bounce;
    rest -= hit;
    // Pulled down, a bounce that would rise less than a five-hundredth of a unit is not one: it has landed.
    if (n >= MAX_BOUNCES || (gy < 0 && vy * vy < 0.004 * -gy)) {
      FLIGHT.x = x0; FLIGHT.y = y0; FLIGHT.vx = 0; FLIGHT.vy = 0;
      return;
    }
  }
}
