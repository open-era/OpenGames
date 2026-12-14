import { defineEffect, ease, fade, fall, keys, ramp, TAU } from '../../core/index.ts';
import type { Fx } from '../../core/index.ts';
import { glow, ring } from '../../shapes/basic.ts';
import { portalGlow, portalWell } from '../../shapes/portal.ts';

type Params = 'radius' | 'arms' | 'spin' | 'twist' | 'hole' | 'rim' | 'motes' | 'sparks' | 'burst' | 'swell';

// Two seconds: a whole number of drawings in the stepped themes (30 at 15 a second, 24 at 12), so the loop never stutters.
const PERIOD = 2;
// The disc's radius inside its quad: the quad is sized so the disc lands on `radius` units, with room for the halo.
const DISC = 0.82;
// Seconds the opening takes. The looping disc starts here, exactly where the growing intro copy ends.
const OPEN = 0.35;
// Seconds the close takes after stop(): the release.
const RELEASE = 0.8;
// The close, in shares of the release: the portal swells (the `swell` parameter) past full size, shrinks steadily to
// LOW by SETTLE, then collapses faster and faster, like a drain, and is shut at GONE.
const LOW = 0.8;
const SETTLE = 0.6;
const GONE = 0.94;

/** Size of the closing portal over the release (0 at stop, 1 at the end), as a share of its standing size. */
function closeSize(swell: number): (e: number) => number {
  // The collapse starts at the steady shrink's speed, so the two pieces join without a kink.
  const lead = ((1 + swell - LOW) / (SETTLE - 0.1)) * ((GONE - SETTLE) / LOW);
  return (e) => {
    if (e < 0.1) return 1 + swell * ease.out(e / 0.1);
    if (e < SETTLE) return 1 + swell - (1 + swell - LOW) * ((e - 0.1) / (SETTLE - 0.1));
    const x = Math.min(1, (e - SETTLE) / (GONE - SETTLE));
    return LOW * (1 - lead * x - (1 - lead) * x * x);
  };
}

/** Both versions share one builder; `calm` is the reduced-motion one: the swirl holds still, motes fall straight in. */
function make(fx: Fx<Params>, calm: boolean): void {
  const R = fx.p.radius;
  const k = Math.sqrt(fx.intensity);
  const quad = R / DISC;
  const arms = Math.round(fx.p.arms);
  const spin = calm ? 0 : fx.p.spin;
  // Arms flow inward when the twist winds against the spin.
  const twist = -fx.p.twist * (spin < 0 ? -1 : 1);
  // Angular speed of the swirl, radians per second. Motes orbit a little faster, as they would in a real vortex.
  const omega = (TAU * spin) / PERIOD;
  const phase = fx.rand.next();
  const spiral = { radius: DISC, hole: fx.p.hole, arms, twist, phase };
  // The light layer is drawn twice: the crests and the ring round the centre belong to the disc, the rim band and its
  // halo are a part of their own, so a game can recolour or remove the rim alone.
  const crests = { band: 0 };
  const rim = { rim: 0.05 * fx.p.rim, crest: 0, ring: 0 };
  const shut = closeSize(fx.p.swell);
  // Motes and sparks per second, and the stop motes in proportion.
  const moteRate = fx.p.motes * fx.intensity;
  const sparkRate = fx.p.sparks * fx.intensity;
  // Soft-light themes get blooms of glow; on hard-edged ones a soft glow can only dither into a checkered blob.
  const soft = fx.look.edge > 0.2;

  // ---- Opening: a flash (on soft themes), a ring racing outward, a burst of sparks, and the disc growing open with
  // a flourish of extra spin. The intro copy ends at the loop's starting angle, size and angular speed, so the hand-off at
  // OPEN cannot be seen: its turn is spin * (u - 1) * OPEN / PERIOD (the loop's own pace, arriving at 0) plus a
  // flourish -0.3 * (1 - u)^2 that is gone, with zero slope, by the end.
  const introTurn = (u: number): number => spin * (u - 1) * (OPEN / PERIOD) - 0.3 * (1 - u) ** 2;
  const introSize = (u: number): number => quad * (0.12 + 0.88 * ease.outBack(u));
  fx.shape(portalWell, {
    name: 'disc', loop: false, dur: OPEN, size: introSize, color: 'primary', color2: 'secondary', color3: 'dark', glow: 0.1,
    alpha: fade(0.12, 0), p: { ...spiral, spin: 0, turn: introTurn },
  });
  fx.shape(portalGlow, {
    name: 'disc', loop: false, dur: OPEN, size: introSize, color: 'primary', color2: 'core', glow: 0.85,
    alpha: fade(0.12, 0), p: { ...spiral, ...crests, spin: 0, turn: introTurn },
  });
  fx.shape(portalGlow, {
    name: 'rim', loop: false, dur: OPEN, size: introSize, color: 'primary', color2: 'core', glow: 0.85,
    alpha: fade(0.12, 0), p: { ...spiral, ...rim, spin: 0, turn: introTurn },
  });
  if (soft) {
    fx.shape(glow, {
      name: 'flash', loop: false, dur: 0.16, size: R * 0.9, color: 'primary', color2: 'core', glow: 1, alpha: ramp(0.8, 0, ease.out),
    });
  }
  // The ring stays fairly wide and is gone early: a thin, faint ring on a soft theme reads as a dull grey band.
  fx.shape(ring, {
    name: 'wave', loop: false, dur: 0.32, size: R * 1.5, color: 'primary', color2: 'core', glow: 1, alpha: fall(0.15, ease.out),
    p: { radius: ramp(0.1, 0.92, ease.outCubic), width: ramp(0.16, 0.05, ease.out) },
  });
  // Sparks leave from a ring just outside the small opening disc, straight outward, so even the first drawing
  // shows them as a clean ring of streaks round it rather than a clump of blocks over its edge.
  fx.sprites({
    name: 'sparks', loop: false, sprite: 'spark', count: fx.p.burst * k, life: [0.2, 0.4], from: { shape: 'ring', r: R * 0.6 }, speed: [3, 6],
    drag: 5, size: [0.05, 0.08], aspect: [2.5, 4.5], sizeOver: fall(0.3), color: ['core', 'primary', 'secondary'], glow: 1,
  });
  fx.light({ name: 'light', loop: false, dur: 0.4, color: 'primary', intensity: ramp(1.6, 0, ease.out), radius: R * 4 });

  // ---- Standing: the disc and its light, turning `spin` whole turns per period, and motes spiralling in. The
  // motes' longest life is half the period: a stream repeats every max life, so a baked loop closes exactly.
  //
  // The close: the standing disc itself shrinks shut (`close`), so its rim, arms and swirl go as one thing and the
  // loop's angle carries straight on. `close` curves multiply the layer's values over the release, so the loop
  // keeps `turn` at 1, one whole turn that draws exactly like 0, for the close to scale into a spin-up: it ends
  // about six times faster than the loop. The arms also wind tighter as it drains.
  const spinUp = (e: number): number => 1 + spin * (RELEASE / PERIOD) * (e + 2.6 * e * e);
  const windUp = calm ? 1 : ramp(1, 1.8);
  fx.shape(portalWell, {
    name: 'disc', at: OPEN, size: quad, color: 'primary', color2: 'secondary', color3: 'dark', glow: 0.1,
    p: { ...spiral, spin, turn: 1 }, close: { size: shut, p: { turn: spinUp, twist: windUp } },
  });
  fx.shape(portalGlow, {
    name: 'disc', at: OPEN, size: quad, color: 'primary', color2: 'core', glow: 0.85, p: { ...spiral, ...crests, spin, turn: 1 },
    close: { size: shut, p: { turn: spinUp, twist: windUp, crest: ramp(1, 1.5) } },
  });
  fx.shape(portalGlow, {
    name: 'rim', at: OPEN, size: quad, color: 'primary', color2: 'core', glow: 0.85, p: { ...spiral, ...rim, spin, turn: 1 },
    close: { size: shut, p: { turn: spinUp, twist: windUp } },
  });
  // Motes start just outside the rim; a gentle pull (u^1.4) keeps them in view over the disc as they spiral in.
  // They pop in by size rather than by alpha: a half-transparent inked disc reads as a grey smudge on flat themes.
  const drain = (u: number): number => u ** 1.4;
  fx.sprites({
    name: 'motes', sprite: 'mote', rate: moteRate, life: [0.7, 1], from: { shape: 'ring', r: R * 1.1 }, speed: 0,
    orbit: calm ? 0 : [omega * 1.0, omega * 1.5], pull: { to: [0, 0], over: drain },
    size: [0.05, 0.1], sizeOver: keys([0, 0.1], [0.12, 1], [1, 0.35]), alphaOver: fade(0.04, 0.25),
    color: ['core', 'primary'], glow: 1, close: { size: keys([0, 1], [0.35, 0]) },
  });
  fx.sprites({
    name: 'sparks', sprite: 'spark', rate: sparkRate, life: [0.5, 1], from: { shape: 'ring', r: R * 1.05 }, speed: 0,
    orbit: calm ? 0 : [omega * 1.2, omega * 1.8], pull: { to: [0, 0], over: (u) => 0.85 * drain(u) }, rot: 'velocity',
    size: [0.035, 0.055], aspect: [2.5, 4], sizeOver: ramp(1, 0.4), alphaOver: fade(0.25, 0.3),
    color: ['core', 'primary'], glow: 1, close: { size: keys([0, 1], [0.35, 0]) },
  });
  fx.light({
    name: 'light', color: 'primary', intensity: (u) => 0.85 + 0.15 * Math.cos(u * TAU * 2), radius: R * 3,
    close: { alpha: keys([0, 1], [0.1, 1.3], [GONE, 0]) },
  });

  // ---- Closing, besides the disc's own `close` above: motes drawn in from all round as it shrinks, a small soft
  // light where it shuts, and a whoosh.
  fx.sprites({
    name: 'motes', when: 'stop', sprite: 'mote', count: (16 / 12) * fx.p.motes * k, emit: 0.3, life: [0.3, 0.42], from: { shape: 'ring', r: R * 1.2 }, speed: 0,
    orbit: calm ? 0 : [omega * 1.5, omega * 2.5], pull: { to: [0, 0], over: drain },
    size: [0.05, 0.09], sizeOver: ramp(1, 0.4), color: ['core', 'primary'], glow: 1,
  });
  // The pinch, gone before the end. Soft themes only: on hard-edged ones it would be a flat smudge or a checker
  // over the last drawings of the shrinking disc.
  if (soft) {
    fx.shape(glow, {
      name: 'flash', when: 'stop', at: RELEASE * (GONE - 0.12), dur: RELEASE * 0.14, size: R * 0.4, color: 'primary', color2: 'core', glow: 1,
      alpha: keys([0, 0], [0.4, 0.9], [1, 0]),
    });
  }

  fx.sound('portal', { loop: true });
  fx.sound('whoosh', { when: 'stop', volume: 0.6 });
}

export default defineEffect({
  id: 'portal.swirl',
  title: 'Portal',
  category: 'portal',
  use: 'A doorway to elsewhere stands open: a swirling disc with a bright rim that opens with a burst, turns until the game stops it, then shrinks shut.',
  find: {
    en: ['portal', 'vortex', 'swirl portal', 'teleporter', 'warp gate', 'spawn portal', 'rift', 'wormhole'],
    zh: ['传送门', '漩涡', '传送阵', '时空门', '虫洞', '出生点'],
  },
  events: ['portal.open', 'teleport.gate', 'spawn.portal'],
  timing: 'loop',
  duration: PERIOD,
  release: RELEASE,
  attack: 0.25,
  extent: 2,
  // At radius 3 the opening ring (R x 1.5) reaches 4.5 units; with swell 0.4 as well, the swelling disc reaches 5.1.
  extentMax: 5.1,
  elemental: true,
  params: {
    radius: { default: 1.2, min: 0.5, max: 3, about: 'Radius of the portal disc in units; 1.2 is a doorway a character fits through.' },
    arms: { default: 3, min: 1, max: 8, about: 'Number of spiral arms; rounded to a whole number.' },
    spin: {
      default: 1, min: -3, max: 3,
      about: 'Turns the swirl makes per 2 s loop; negative turns it the other way. Keep it a whole number so the loop has no visible jump.',
    },
    twist: { default: 5, min: 1, max: 12, about: 'How tightly the arms wind: 1 is nearly straight spokes, 12 a tight coil.' },
    hole: { default: 0.3, min: 0.1, max: 0.6, about: 'Size of the dark centre, as a share of the disc radius.' },
    rim: { default: 1, min: 0.3, max: 3, about: 'Width of the bright rim: 1 is the usual band, 0.3 a fine line, 3 a broad ring.' },
    motes: { default: 12, min: 0, max: 40, about: 'Motes spiralling into the portal per second.' },
    sparks: { default: 6, min: 0, max: 20, about: 'Sparks streaking round inside the rim per second.' },
    burst: { default: 14, min: 0, max: 40, about: 'Sparks thrown out when the portal opens.' },
    swell: { default: 0.15, min: 0, max: 0.4, about: 'How far the portal swells past its size as it starts to shut: 0 shrinks it straight away.' },
  },
  variants: {
    rift: {
      about: 'A dark rift: a violet void with a wide black centre, a thin rim and no opening burst.',
      colors: ['#8a3dff', '#1c0838', '#e0c8ff'], params: { hole: 0.5, rim: 0.5, burst: 0 },
      parts: { flash: { off: true }, disc: { colors: { dark: '#07020f' } } },
    },
    hellgate: {
      about: 'A gate of fire: a fast, tightly wound five-armed vortex of flame with a broad rim.',
      colors: ['#ff6a1a', '#8c1500', '#ffd84a'], params: { arms: 5, spin: 2, twist: 9, rim: 1.8 },
    },
    mini: {
      about: 'A small spawn portal: about half the size, two arms and only a few motes and sparks.',
      params: { radius: 0.6, arms: 2, motes: 6, sparks: 3, burst: 8 },
    },
    stable: {
      about: 'A steady gateway: slow, with nearly straight arms, few motes and no sparks.',
      speed: 0.6, params: { twist: 2.5, motes: 6, sparks: 0 },
    },
    vortex: {
      about: 'A huge vortex: a big, many-armed, tightly coiled swirl turning the other way and drawing in a stream of motes.',
      params: { radius: 2.4, arms: 7, twist: 11, spin: -2, motes: 36 },
    },
  },
  build(fx) {
    make(fx, false);
  },
  reduced(fx) {
    make(fx, true);
  },
});
