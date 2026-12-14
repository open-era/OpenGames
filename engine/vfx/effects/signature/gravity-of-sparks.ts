import { defineEffect, ease, keys, Rng, TAU } from '../../core/index.ts';
import type { Particle, Pen, Role, SimIo } from '../../core/index.ts';
import { ring } from '../../shapes/basic.ts';
import { hullLine } from '../../shapes/hull.ts';

/** Sim steps (of 1/60 s) of a spark's path kept for its streak: the streak shows at most the last 0.4 s. */
const PATH = 24;
/** Seconds a stopped effect's sparks and marks take to shrink away in flat themes, before the release has faded them. */
const SHRINK = 0.25;
/** The hull's pull at pullStrength 1 and the default orbit, in units cubed per second squared (pull = PULL / distance squared). */
const PULL = 20;
/** Seconds before its flight time is up that a spark still flying begins its dive into the hull (at most half its flight). */
const DIVE = 0.45;

interface Spark { x: number; y: number; vx: number; vy: number; age: number; hang: number; fly: number; r: number; tx: number[]; ty: number[] }
interface Mark { a: number; age: number }
interface State { rng: Rng; sparks: Spark[]; marks: Mark[]; owed: number; opened: boolean }

export default defineEffect({
  id: 'signature.gravity-of-sparks',
  title: 'Gravity of sparks',
  category: 'signature',
  use: 'A ship or hero that grazes danger: sparks from near misses hang in the air, then curve in like tiny moons and sink into the hull as warm marks.',
  find: {
    en: ['graze', 'near miss', 'orbiting sparks', 'gravity', 'absorb', 'charge up', 'attract particles', 'bullet hell graze'],
    zh: ['擦弹', '引力火花', '环绕粒子', '吸收', '蓄能'],
  },
  events: ['graze', 'charge.gather', 'absorb'],
  timing: 'reactive',
  duration: 2,
  release: 0.5,
  extent: 2.6,
  extentMax: 4.6,
  elemental: true,
  params: {
    pullStrength: { default: 1, min: 0.2, max: 3, about: 'How hard the hull pulls sparks in: low drifts them in slowly, high whips them in. The game can also drive this live with handle.set("pull", n).' },
    sparkLife: { default: 2.4, min: 0.8, max: 5, about: 'Seconds a spark may fly round the hull, after its hang, before it dives in: short brings every spark straight in, long lets wide orbits and weak pulls play out.' },
    orbitRadius: { default: 1.9, min: 0.9, max: 4, about: 'How far out sparks appear, in units.' },
    hull: { default: 0.5, min: 0.2, max: 1.5, about: 'Radius of the body the sparks sink into.' },
    rate: { default: 14, min: 1, max: 40, about: 'Sparks shed per second. The game can drive this live with handle.set("rate", n).' },
    burst: { default: 7, min: 0, max: 24, about: 'Sparks the first near miss scatters at once, before the steady shedding.' },
    hang: { default: 1, min: 0, max: 2.5, about: 'How long a new spark hangs in the air before the hull takes it, as a multiple of about a quarter second: 0 falls in at once.' },
    swirl: { default: 1, min: 0, max: 1.6, about: 'How fast sparks are flung round the hull as they are shed: 0 drops straight in, 1.6 swings near-circular orbits first.' },
    tail: { default: 0.4, min: 0, max: 1.2, about: 'Length of the streak a falling spark drags, in units: 0 draws none, 1.2 a long comet tail. A spark that has not yet come that far drags what it has.' },
    weight: { default: 0.25, min: 0, max: 1.5, about: 'How fast loose sparks sag downward under the game\'s gravity, in units per second squared: 0 floats as in space.' },
    markLife: { default: 1.3, min: 0.4, max: 3, about: 'Seconds a warm mark stays on the hull where a spark landed.' },
    finale: { default: 10, min: 0, max: 30, about: 'Last sparks that curve in and land when the effect is stopped.' },
  },
  variants: {
    swarm: { about: 'A heavy graze streak: a dense swarm of long-tailed sparks pouring onto the hull.', params: { rate: 32, burst: 16, tail: 0.9, finale: 22 } },
    trickle: { about: 'A light touch: a few slow sparks that drift in almost straight and leave few marks.', params: { rate: 4, burst: 2, swirl: 0.35, hang: 1.6 }, speed: 0.8 },
    planet: { about: 'A large body: sparks swing wide, long orbits round a big hull before they land.', params: { hull: 1, orbitRadius: 3.2, swirl: 1.5, sparkLife: 4.5, pullStrength: 1.6 } },
    frost: { about: 'Cold sparks: icy blue sparks and pale cyan marks, with no warm colours.', colors: ['#7fe7ff', '#2f6bff', '#e8fbff'] },
    bare: { about: 'Only the sparks and the marks they leave: no hull line and no closing flare.', parts: { hull: { off: true }, flare: { off: true } } },
  },
  source: 'bullet-hell/gravity-of-sparks',
  build(fx) {
    const { pullStrength, sparkLife, orbitRadius, hull, markLife, weight, tail } = fx.p;
    const n = fx.intensity;
    const chunk = fx.look.chunk;
    // Soft-light themes wrap each spark in a halo; flat themes keep to solid marks with clean edges, at full alpha,
    // because pixel themes dither anything fainter into a checkerboard. Flat marks shrink away instead of fading.
    const soft = fx.look.edge > 0.2;
    // Pixel themes snap marks to blocks: a stretched or layered spark breaks into ragged clusters there, so each
    // spark is one square head with single-block dots for its streak.
    const pixel = fx.look.theme.pixel > 0;
    // Colours. In the theme's own colours the sparks are the main colour and the marks and flare warm gold cooling to
    // ember red (the roles `gold` and `bad`). A recolour of the whole effect (one colour, a list or colour stops) makes
    // every main role the same colour, which would leave sparks and marks alike: then the marks and the flare take the
    // highlight colour (`accent`, the third of a list), cooling to the deep colour (`secondary`, the second).
    const main = fx.look.rgb.primary;
    const gold = fx.look.rgb.gold;
    const recoloured = Math.abs(main[0] - gold[0]) + Math.abs(main[1] - gold[1]) + Math.abs(main[2] - gold[2]) < 0.004;
    const warm: Role = recoloured ? 'accent' : 'gold';
    const cool: Role = recoloured ? 'secondary' : 'bad';

    // The hull's rings are sized in units, not as a share of their quad, so the line keeps one weight at every hull size.
    const quad = hull + 0.35;
    const uv = (units: number): number => units / quad;
    // When the effect stops, the standing hull line thins away as the closing flare takes its place.
    const closing = keys([0, 1], [0.4, 1], [0.6, 0]);

    // ---- the hull: a faint line where the invisible body is, so the marks have something to sit on. Flat themes
    // draw it in the effect's deep colour darkened toward the theme's ink, so it stays faint and follows a recolour.
    if (soft) {
      fx.shape(ring, {
        name: 'hull', size: quad, color: 'secondary', color2: 'primary', alpha: 0.45, glow: 0.6,
        p: { radius: uv(hull), width: uv(0.028), bloom: 0.5 }, close: { alpha: closing, p: { width: closing } },
      });
    } else {
      fx.shape(hullLine, {
        name: 'hull', size: quad, color: 'secondary', alpha: pixel ? 1 : 0.55, glow: 0,
        p: { radius: uv(hull), width: uv(0.032 * chunk), dim: 0.65 }, close: { alpha: closing, p: { width: closing } },
      });
    }

    // ---- the simulation: sparks shed round the orbit, hang a moment, then fall round the hull and land on it. The
    // sparks and the marks they leave are two parts, so two sims run this same simulation from the same seed (one
    // drawn per play from fx.rand) and each draws its own part.
    //
    // The pull falls off with the square of the distance, as gravity does, so sparks curve in like small moons. It
    // grows with the square of the orbit, so a wide orbit falls in about as soon as a tight one, and a spark is flung
    // round at a share of the speed that would hold it in a circle there (`swirl`), so every orbit is one that falls.
    // Every spark lands: one still flying when its flight time (`sparkLife`, counted from the end of its hang) is
    // nearly up dives into the hull, and an outer leash at 1.25 orbits turns back anything pushed away.
    //
    // Forces. The hull's pull is the effect's subject, not a fall: it is never scaled by the game's gravity, so a
    // top-down game (gravity 0) still sees sparks drawn into the hull. The fall is `weight`, a gentle downward sag on
    // loose sparks: it is multiplied by io.gravity (0 floats, -1 drifts up, 4 drains them onto the hull's underside),
    // and io.wind pushes them along x. Hanging sparks are held in the air by the near miss and feel neither. A floor
    // the game gives (io.floor) is solid: sparks are shed above it and bounce on it.
    const seed = fx.rand.int(0x7fffffff);
    const init = (): State => ({ rng: new Rng(seed), sparks: [], marks: [], owed: 0, opened: false });
    const step = (s: State, dt: number, io: SimIo): void => {
      const rng = s.rng;
      const floor = io.floor;
      const pull = io.input('pull', pullStrength) * PULL * (orbitRadius / 1.9) ** 2;
      const shed = (hang: number): void => {
        const a = rng.angle();
        const r = orbitRadius * rng.range(0.8, 1.15);
        const x = Math.cos(a) * r;
        let y = Math.sin(a) * r;
        if (floor && y < floor.y) y = floor.y + (floor.y - y) * 0.5;
        if (floor && y < floor.y) y = floor.y;
        const d = Math.max(0.05, Math.hypot(x, y));
        // Round the hull at a share of the circular speed here, so the orbit always falls inward.
        const circular = Math.sqrt((pull / Math.max(0.2, d * d)) * d);
        const side = rng.sign() * Math.min(1.05, fx.p.swirl * rng.range(0.45, 0.75)) * circular;
        s.sparks.push({
          x, y, vx: (-y / d) * side, vy: (x / d) * side, age: 0, hang: hang * fx.p.hang, fly: sparkLife * rng.range(0.75, 1),
          r: rng.next(), tx: [], ty: [],
        });
      };
      // The opening: the first near miss scatters a handful at once. Once stopped, no new sparks are shed.
      if (!s.opened) {
        s.opened = true;
        const burst = Math.round(fx.p.burst * io.intensity * io.density);
        for (let i = 0; i < burst; i += 1) shed(rng.range(0.15, 0.4));
      }
      if (!io.stopped) s.owed += io.input('rate', fx.p.rate) * io.intensity * io.density * dt;
      while (s.owed >= 1 && s.sparks.length < 160 * io.density) {
        s.owed -= 1;
        shed(rng.range(0.15, 0.4));
      }
      const fall = weight * io.gravity;
      const leash = orbitRadius * 1.25;
      for (let i = s.sparks.length - 1; i >= 0; i -= 1) {
        const p = s.sparks[i]!;
        p.age += dt;
        const dist = Math.max(0.01, Math.hypot(p.x, p.y));
        const ux = p.x / dist;
        const uy = p.y / dist;
        const flight = p.age - p.hang;
        if (flight > 0) {
          const g = pull / Math.max(0.2, dist * dist) + (dist > leash ? 8 * (dist - leash) : 0);
          p.vx -= (ux * g - io.wind) * dt;
          p.vy -= (uy * g + fall) * dt;
          p.vx *= 1 - 0.55 * dt;
          p.vy *= 1 - 0.55 * dt;
          // The dive: over its last moments of flight the spark's speed toward the hull is raised to what reaches the
          // hull when its time is up, and its speed round the hull is let go.
          const dive = Math.min(DIVE, 0.5 * p.fly);
          if (flight > p.fly - dive) {
            const w = Math.min(1, (flight - (p.fly - dive)) / dive);
            let vr = p.vx * ux + p.vy * uy;
            let vt = p.vy * ux - p.vx * uy;
            const need = -(dist - hull * 0.85) / Math.max(0.04, p.fly - flight);
            vr += (Math.min(vr, need) - vr) * w;
            vt *= 1 - Math.min(1, 5 * w * dt);
            p.vx = vr * ux - vt * uy;
            p.vy = vr * uy + vt * ux;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          p.x += p.vx * dt * 0.06;
          p.y += p.vy * dt * 0.06;
        }
        if (floor && p.y < floor.y) {
          p.y = floor.y;
          if (p.vy < -0.3) p.vx *= 1 - floor.friction;
          p.vy = p.vy < 0 ? -p.vy * floor.bounce : p.vy;
        }
        if (flight > 0) {
          p.tx.unshift(p.x);
          p.ty.unshift(p.y);
          if (p.tx.length > PATH) { p.tx.pop(); p.ty.pop(); }
        }
        const now = Math.hypot(p.x, p.y);
        // A spark lands when it reaches the hull, or when its time is up wherever the dive has brought it (only a
        // spark held off by a floor or a gale can still be short of the hull then).
        if (now < hull || flight > p.fly + 0.1) {
          if (s.marks.length < 64) s.marks.push({ a: Math.atan2(p.y, p.x), age: 0 });
          s.sparks.splice(i, 1);
        }
      }
      for (let i = s.marks.length - 1; i >= 0; i -= 1) {
        const m = s.marks[i]!;
        m.age += dt;
        if (m.age > markLife) s.marks.splice(i, 1);
      }
    };
    /** After a stop, flat themes shrink what is left to nothing, since they cannot fade it cleanly. */
    const left = (io: SimIo): number => (soft || !io.stopped ? 1 : Math.max(0, 1 - io.sinceStop / SHRINK));

    // Marks where sparks landed: a hot pop, then a warm mark cooling (gold toward ember red in the theme's colours).
    // Painted with roles only (never colours worked out here), so a recolour of the effect or of this part reaches them.
    const drawMarks = (s: State, pen: Pen, io: SimIo): void => {
      const gone = left(io);
      if (gone <= 0) return;
      const floorY = io.floor ? io.floor.y : -Infinity;
      for (const m of s.marks) {
        const k = m.age / markLife;
        const hot = Math.max(0, 1 - m.age / 0.1);
        const cooled = Math.min(1, k * 2.5);
        const x = Math.cos(m.a) * hull * 0.94;
        const y = Math.max(floorY, Math.sin(m.a) * hull * 0.94);
        if (soft) {
          // Two soft glows whose light adds up to the warm colour cooling halfway to the cool one.
          const a = 0.7 * (1 - k) ** 2;
          const size = 0.2 + 0.1 * (1 - k);
          pen.mark({ x, y, size, sprite: 'glow', color: warm, alpha: a * (1 - cooled / 2), rand: m.a });
          pen.mark({ x, y, size, sprite: 'glow', color: cool, alpha: (a * cooled) / 2, rand: m.a });
          pen.mark({ x, y, size: (0.05 + 0.04 * hot) * (1 - k), sprite: 'disc', color: warm, alpha: 1 - k, glow: 1, rand: m.a });
        } else {
          // Flat paint cannot mix two roles, so each mark turns from warm to cool at its own moment (half never do):
          // together the hull's marks read as the same warm colour cooling.
          const turn = 0.5 + (((m.a * 7.31) % 1) + 1) % 1;
          pen.mark({ x, y, size: (0.07 + 0.04 * hot) * Math.sqrt(1 - k) * gone, sprite: 'mote', color: cooled < turn ? warm : cool, alpha: 1, glow: 0, rand: m.a });
        }
      }
    };

    /**
     * A falling spark's streak: its path back from where it is, up to `tail` units long, as stretched marks laid
     * along it that thin toward the end. Soft themes lay soft streaks every tenth of a unit; flat themes one long
     * inked sliver; pixel themes single blocks.
     */
    const streak = (p: Spark, pen: Pen, fade: number): void => {
      let px = p.x;
      let py = p.y;
      let along = 0;
      if (soft || pixel) {
        const every = pixel ? 0.07 : 0.1;
        let sx = px;
        let sy = py;
        let from = 0;
        for (let k = 0; k < p.tx.length && along < tail; k += 1) {
          const qx = p.tx[k]!;
          const qy = p.ty[k]!;
          along += Math.hypot(qx - px, qy - py);
          px = qx;
          py = qy;
          const seg = along - from;
          // A mark once the path has come far enough since the last one, or where the streak ends.
          if (seg >= every || k === p.tx.length - 1 || along >= tail) {
            if (seg > 0.01) {
              const f = 1 - (from + seg / 2) / tail;
              if (pixel) {
                pen.mark({ x: px, y: py, size: 0.025 * fade, sprite: 'mote', color: 'primary', alpha: 1, glow: 0, rand: p.r });
              } else {
                const w = 0.035 + 0.045 * f;
                pen.mark({
                  x: (sx + px) / 2, y: (sy + py) / 2, size: w, aspect: seg / 2 / w + 0.6, rot: Math.atan2(sy - py, sx - px),
                  sprite: 'spark', color: 'primary', alpha: (0.35 + 0.6 * f) * fade, glow: 1, rand: p.r,
                });
              }
            }
            sx = px;
            sy = py;
            from = along;
          }
        }
        return;
      }
      // Flat themes: one sliver from the head back to where the streak ends, wide at the head and pointed behind.
      let k = 0;
      for (; k < p.tx.length && along < tail; k += 1) {
        along += Math.hypot(p.tx[k]! - px, p.ty[k]! - py);
        px = p.tx[k]!;
        py = p.ty[k]!;
      }
      const len = Math.hypot(px - p.x, py - p.y);
      if (len < 0.05) return;
      // The sliver starts a little ahead of the head's centre and is no wider than the head, so the head hides the
      // inked edge of its base (which a long, thin sliver stretches into a band).
      const ahead = 0.07;
      const hx = p.x + ((p.x - px) / len) * ahead;
      const hy = p.y + ((p.y - py) / len) * ahead;
      const w = 0.05 * fade;
      pen.mark({
        x: (hx + px) / 2, y: (hy + py) / 2, size: w, aspect: Math.max(1, (len + ahead) / 2 / Math.max(w, 0.001)),
        rot: Math.atan2(py - p.y, px - p.x), sprite: 'spark', color: 'primary', alpha: 1, glow: 0, rand: p.r,
      });
    };

    const drawSparks = (s: State, pen: Pen, io: SimIo): void => {
      const gone = left(io);
      if (gone <= 0) return;
      for (const p of s.sparks) {
        const hanging = p.age < p.hang;
        const live = Math.min(1, p.age / 0.12);
        const speed = Math.hypot(p.vx, p.vy);
        const twinkle = hanging ? 0.75 + 0.25 * Math.sin(p.age * 30 + p.r * TAU) : 1;
        const rot = Math.atan2(p.vy, p.vx);
        if (!hanging && tail > 0) streak(p, pen, live * gone);
        if (soft) {
          pen.mark({ x: p.x, y: p.y, size: 0.28, sprite: 'glow', color: 'primary', alpha: 0.6 * live * twinkle, rand: p.r });
          pen.mark({
            x: p.x, y: p.y, size: 0.065 + 0.035 * p.r, aspect: hanging ? 1 : Math.min(3, 1 + speed * 0.5), rot,
            sprite: hanging ? 'mote' : 'spark', color: 'core', alpha: live * twinkle, glow: 1, rand: p.r,
          });
        } else if (pixel) {
          // Pixel themes: one square head that grows in, twinkles by size and shrinks away.
          pen.mark({ x: p.x, y: p.y, size: (0.06 + 0.02 * p.r) * live * twinkle * gone, sprite: 'mote', color: hanging ? 'core' : 'primary', alpha: 1, glow: 0, rand: p.r });
        } else {
          // Flat themes: a round inked head that grows in, twinkles by size and shrinks away, with a hot dot inside.
          pen.mark({ x: p.x, y: p.y, size: (0.06 + 0.025 * p.r) * live * twinkle * gone, sprite: 'mote', color: 'primary', alpha: 1, glow: 0, rand: p.r });
          pen.mark({ x: p.x, y: p.y, size: 0.03 * live * gone, sprite: 'mote', color: 'core', alpha: 1, glow: 0, rand: p.r });
        }
      }
    };

    fx.sim<State>({ name: 'marks', init, step: (s, dt, _t, _rng, io) => step(s, dt, io), draw: (s, pen, _t, io) => drawMarks(s, pen, io) });
    fx.sim<State>({ name: 'sparks', init, step: (s, dt, _t, _rng, io) => step(s, dt, io), draw: (s, pen, _t, io) => drawSparks(s, pen, io) });

    fx.sound('charge', { loop: true, volume: 0.5 });

    // ---- the ending: the last sparks curve in from the orbit, the hull drinks them and flares warm once
    // They start outside the hull even when the orbit is set close to it, so they always curve inward. Their path is
    // the hull's pull (the subject), so it is drawn exactly rather than left to the game's gravity and wind.
    const r0 = Math.max(orbitRadius * 0.9, hull * 1.6);
    fx.sprites({
      name: 'sparks', when: 'stop', sprite: 'spark', count: fx.p.finale * n, emit: 0.06, life: [0.26, 0.34],
      size: soft || pixel ? [0.06, 0.09] : [0.045, 0.065], aspect: soft ? 3 : pixel ? 1 : 2.4, color: soft ? 'core' : 'primary', glow: soft ? 1 : 0,
      sizeOver: keys([0, 0.4], [0.15, 1], [0.85, 1], [1, 0]),
      each: (p: Particle) => {
        const turn = p.r[1] < 0.5 ? -1 : 1;
        const u = p.u;
        const a = p.r[0] * TAU + turn * 2.2 * u * u;
        const rad = r0 + (hull - r0) * u * u;
        p.x = Math.cos(a) * rad;
        p.y = Math.sin(a) * rad;
        // Heading along the spiral: inward speed plus speed round the hull.
        const dr = (hull - r0) * 2 * (u + 0.05);
        const around = turn * 4.4 * (u + 0.05) * rad;
        p.rot = Math.atan2(dr * Math.sin(a) + around * Math.cos(a), dr * Math.cos(a) - around * Math.sin(a));
      },
    });
    // The flare: a warm ring that swells off the hull. Flat themes ink the outer share of a band, so there the band
    // keeps one width (at least 0.14 of the quad, for the warm colour to show) for its whole short life and ends at
    // once, rather than thinning under its own ink.
    fx.shape(ring, {
      name: 'flare', when: 'stop', at: 0.2, dur: 0.28, size: quad, color: warm, color2: warm, glow: soft ? 0.8 : 0,
      alpha: soft ? keys([0, 0], [0.2, 0.9], [1, 0]) : 1,
      p: {
        radius: (u) => uv(hull * (1 + 0.12 * ease.outCubic(u))),
        width: soft ? (u) => uv(0.0875) * (1 - ease.out(u)) : Math.max(uv(0.075 * chunk), 0.14), bloom: soft ? 0.8 : 0,
      },
    });
    fx.sound('pop', { when: 'stop', at: 0.2, volume: 0.6 });
  },
});
