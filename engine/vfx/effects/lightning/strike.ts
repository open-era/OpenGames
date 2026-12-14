import { bump, defineEffect, ease, fall, keys, ramp } from '../../core/index.ts';
import type { Fx } from '../../core/index.ts';
import { burst, disc, glow, ring, screenTint } from '../../shapes/basic.ts';
import { bolt } from '../../shapes/bolt.ts';

type Param = 'height' | 'forks' | 'width' | 'jag' | 'lean' | 'sparks' | 'ring' | 'pool' | 'afterglow';

/** Seconds the bolt layer lasts; its curves below are written in seconds and divided by this. */
const BOLT = 0.62;
const s = (sec: number): number => sec / BOLT;

/**
 * The strike. `calm` is the reduced-motion version: the bolt holds one shape and fades once, with no crackle,
 * no second stroke, no screen flash and no starburst.
 */
function strike(fx: Fx<Param>, calm: boolean): void {
  const H = fx.p.height;
  const k = Math.sqrt(fx.intensity);
  const n = fx.intensity;
  const hit = 0.06; // the return stroke reaches the ground
  const width = fx.p.width * fx.look.chunk * k;
  // A more jagged bolt also slants further at random; both are as they were at the default jag of 0.4.
  const wild = fx.p.jag / 0.4;
  const lean = (fx.rand.range(-0.5, 0.5) * wild + fx.p.lean) * (H / 5);
  // The bolt's quad: from 1.1 units under the strike point (room for the glow) to 0.4 over the top of the bolt, and
  // 3 units to each side, wider for a more jagged, slanted or taller bolt so its kinks, forks and glow fit.
  const hw = 3 + 1.4 * Math.max(0, fx.p.jag - 0.4) + (0.5 * Math.max(0, wild - 1) + Math.abs(fx.p.lean)) * (H / 5)
    + 0.26 * Math.max(0, H - 5);
  const hh = H / 2 + 0.75;
  const mid = H / 2 - 0.35;

  // Brightness over time. The glow carries the strokes: it swings bright only twice (the stroke and one
  // re-strike), under the limit of three a second, while the channel stays solid and only thins between them.
  // Only the thin core crackles faster than that.
  const alpha = calm
    ? keys([0, 0], [s(0.06), 1], [s(0.2), 0.9], [1, 0])
    : keys([0, 0.75], [s(0.055), 0.75], [s(0.065), 1], [s(0.3), 1], [1, 0]);
  const halo = calm
    ? keys([0, 0], [s(0.06), 0.8], [s(0.3), 0.5], [1, 0])
    : keys([0, 0.3], [s(0.055), 0.3], [s(0.065), 1], [s(0.14), 0.9], [s(0.2), 0.25], [s(0.24), 0.85], [s(0.36), 0.35], [1, 0]);
  const thick = calm
    ? width
    : keys([0, width * 0.5], [s(0.055), width * 0.5], [s(0.065), width], [s(0.15), width], [s(0.2), width * 0.6],
      [s(0.24), width * 1.05], [s(0.32), width], [1, width * 0.6]);

  fx.shape(bolt, {
    name: 'bolt', dur: BOLT, pos: [0, mid], size: [hw, hh], color: 'core', color2: 'primary', color3: 'secondary', alpha, glow: 0.9,
    p: {
      hw, hh, mid, len: H, jag: fx.p.jag + 0.2 * fx.look.jitter, lean,
      width: thick,
      crackle: calm ? 0 : 22, settle: 0.3,
      reach: calm ? 1 : (u) => Math.min(1, (u / s(hit)) ** 1.2),
      halo: 1, glow: halo, forks: Math.round(fx.p.forks),
      grow: calm ? 1 : keys([0, 0], [s(hit), 1]),
      fade: keys([0, 1], [s(0.28), 1], [s(0.42), 0]),
      cool: keys([0, 0], [s(0.25), 0], [s(0.5), 1]),
    },
  });

  // One brief whole-screen flash as the stroke lands, in the near-white of the bolt's colour. The limiter caps it;
  // reduced motion drops it. Over a light backdrop it is left out: there the roles are deeper shades, so the "flash"
  // would darken the screen, and no role is brighter than the backdrop itself.
  if (!calm && fx.look.backdrop !== 'light') {
    fx.post(screenTint, { name: 'flash', at: hit, dur: 0.09, flash: true, color: 'core', alpha: keys([0, 0.35], [0.3, 0.2], [1, 0]) });
  }

  // The ground burst: a star where it lands, a ring along the floor and a pool of light that lingers.
  if (!calm) {
    fx.shape(burst, {
      name: 'burst', at: hit, dur: 0.14, pos: [0, 0.05], size: ramp(0.7 * k, 1.45 * k, ease.outExpo), rot: fx.rand.angle(),
      color: 'primary', color2: 'core', alpha: fall(0.4), glow: 0.9, p: { spikes: 8, sharp: 2.2, inner: ramp(0.35, 0.15), jitter: 0.6 },
    });
  }
  fx.shape(ring, {
    name: 'ring', space: 'ground', at: hit, dur: 0.3, size: fx.p.ring * k, color: 'primary', color2: 'core', alpha: fall(0.2, ease.out), glow: 0.8,
    p: { radius: ramp(0.15, 0.95, ease.outCubic), width: ramp(0.18, 0.02, ease.out) },
  });
  // Soft-light themes get a glowing pool; hard-edged themes a flat one, so it keeps their style.
  const pool = keys([0, 0.9], [0.3, 0.55], [1, 0]);
  const wide = fx.p.pool * k;
  if (fx.look.edge > 0.2) {
    fx.shape(glow, { name: 'pool', space: 'ground', at: hit, dur: 0.6, size: wide, color: 'secondary', color2: 'primary', alpha: pool, glow: 1, p: { power: 1.5 } });
  } else {
    fx.shape(disc, {
      name: 'pool', space: 'ground', at: hit, dur: 0.5, size: ramp(wide * (0.9 / 1.7), wide * (1.2 / 1.7), ease.outCubic), color: 'secondary', color2: 'primary',
      alpha: (u) => 0.45 * pool(u), glow: 0.6, p: { radius: 0.8, bloom: 0 },
    });
  }

  // Sparks thrown up from the strike point, and a smaller spray on the second stroke.
  fx.sprites({
    name: 'sparks', sprite: 'spark', at: hit, count: fx.p.sparks * n, emit: 0.02, life: [0.18, 0.45], dir: Math.PI / 2, spread: 2.9,
    speed: [3.5, 8], drag: 3.5, gravity: 14, size: [0.05, 0.08], aspect: [3, 5], sizeOver: fall(0.3),
    color: ['core', 'primary', 'secondary'], glow: 1,
  });
  if (!calm) {
    fx.sprites({
      name: 'sparks', sprite: 'spark', at: 0.24, count: (fx.p.sparks * 6 / 14) * n, life: [0.15, 0.3], dir: Math.PI / 2, spread: 2.6,
      speed: [2.5, 5.5], drag: 3.5, gravity: 14, size: [0.045, 0.07], aspect: [3, 4.5], sizeOver: fall(0.3),
      color: ['core', 'primary'], glow: 1,
    });
  }

  // Afterglow: a few motes hanging over the scorch point.
  fx.sprites({
    name: 'afterglow', sprite: 'mote', at: hit + 0.03, count: fx.p.afterglow * n, emit: 0.08, life: [0.3, 0.55], from: { shape: 'disc', r: 0.35 },
    dir: Math.PI / 2, spread: 2, speed: [0.4, 1.6], drag: 2, size: [0.06, 0.1], sizeOver: bump(0.2),
    color: ['core', 'primary', 'secondary'], glow: 1,
  });

  fx.light({ name: 'light', dur: BOLT, color: 'primary', intensity: (u) => 3 * halo(u), radius: 7, pos: [0, 1] });
  fx.feel({ at: hit, shake: 0.35, hitstop: 50 });
  fx.sound('zap');
  fx.sound('thunder', { at: hit });
}

export default defineEffect({
  id: 'lightning.strike',
  title: 'Lightning strike',
  category: 'lightning',
  use: 'A bolt of lightning comes down from the sky and hits a spot: a lightning spell, a storm, a smite. Play it where the bolt lands.',
  find: {
    en: ['lightning strike', 'lightning bolt', 'thunderbolt', 'thunder', 'smite', 'zap', 'storm strike', 'electric strike'],
    zh: ['雷击', '闪电', '落雷', '雷电', '天雷'],
  },
  events: ['strike.lightning', 'spell.lightning', 'weather.thunder'],
  timing: 'once',
  duration: 0.8,
  // The strike point is the origin and the bolt stands above it, so the picture is centred part-way up the bolt.
  extent: 3.9,
  // At height 8 the bolt reaches 6.9 units from that centre.
  extentMax: 6.9,
  center: [0, 1.5],
  elemental: true,
  params: {
    height: { default: 5, min: 2.5, max: 8, about: 'How far above the strike point the bolt starts, in units.' },
    forks: { default: 2, min: 0, max: 3, about: 'Short side branches off the main bolt.' },
    width: { default: 0.13, min: 0.06, max: 0.26, about: 'Thickness of the bolt in units: 0.06 a thin thread, 0.26 a heavy column.' },
    jag: { default: 0.4, min: 0.1, max: 1, about: 'How jagged the bolt is: how far its kinks swing sideways and its top slants at random. 0.1 is nearly straight.' },
    lean: { default: 0, min: -1.5, max: 1.5, about: 'A set slant: how many units sideways the top of the bolt sits for every 5 units of height; negative leans left.' },
    sparks: { default: 14, min: 0, max: 40, about: 'Sparks thrown up where it lands, and a smaller spray on the second stroke.' },
    ring: { default: 2.3, min: 0.8, max: 4, about: 'Size of the ring that runs out along the ground from the strike point, in units.' },
    pool: { default: 1.7, min: 0.6, max: 3.5, about: 'Size of the pool of light left on the ground, in units.' },
    afterglow: { default: 7, min: 0, max: 20, about: 'Glowing motes left hanging over the strike point.' },
  },
  variants: {
    fire: {
      about: 'A bolt of fire: orange-red lightning with an ember-coloured pool.',
      colors: ['#ff6a1a', '#c8261a', '#ffd36b'],
    },
    holy: {
      about: 'A divine smite: a thick, nearly straight golden column with a wide ring and pool.',
      colors: ['#ffc83a', '#fff0a8', '#ffffff'], params: { width: 0.22, jag: 0.12, forks: 0, ring: 3.4, pool: 2.6 },
    },
    wild: {
      about: 'A violent storm bolt: very jagged, every fork, slanting, with a big spray of sparks.',
      params: { jag: 0.85, forks: 3, lean: 0.8, sparks: 30, afterglow: 14 },
    },
    distant: {
      about: 'A strike far away: small and faint, with no screen flash, shake or hitstop and quieter thunder.',
      scale: 0.55, opacity: 0.8, flash: 0, shake: 0, hitstop: 0, volume: 0.45, params: { sparks: 6, afterglow: 3 },
    },
  },
  build(fx) {
    strike(fx, false);
  },
  reduced(fx) {
    strike(fx, true);
  },
});
