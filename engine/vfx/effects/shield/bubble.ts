import { bump, defineEffect, ease, fall, keys, ramp, TAU } from '../../core/index.ts';
import type { Fx } from '../../core/index.ts';
import { glow, ring } from '../../shapes/basic.ts';
import { shieldBubble } from '../../shapes/shield.ts';
import { solidRing } from '../../shapes/solid.ts';

type Params = 'radius' | 'pattern' | 'cellSize' | 'rim' | 'spin' | 'sweep' | 'sparks' | 'twinkles' | 'twinkleSize' | 'shards';

// The bubble shape's own radius inside its quad. The quad is sized so the sphere lands on `radius` units, with
// the space outside left for the rim's glow.
const SPHERE = 0.8;
// Rings that grow past the rim get a bigger quad, so their glow is never clipped into a visible square.
const ROOM = 1.3;
// Flat themes: seconds the solid opening takes. The standing dome starts where the growing copy ends, after the
// attack (0.22 s), so it is never drawn half faded in.
const OPEN = 0.24;

/** Both versions share one builder; `calm` is the reduced-motion one: the lattice holds still, nothing shakes. */
function make(fx: Fx<Params>, calm: boolean): void {
  const R = fx.p.radius;
  const k = Math.sqrt(fx.intensity);
  const quad = R / SPHERE;
  // Hard-edged themes have a larger chunk: they get a thicker rim and fewer, thicker hexagons so it all reads.
  // Bigger bubbles get more hexagons, so a cell stays about the same size on screen; cellSize scales that size.
  const chunk = fx.look.chunk;
  // Themes that turn fades into shrinking have no see-through paint. There the bubble is drawn opaque, opens by
  // growing and closes by thinning away, and its rings thin instead of fading. Soft themes keep the glowing film.
  const flat = fx.look.solid > 0;
  const dome = {
    radius: SPHERE, rim: 0.04 * chunk * fx.p.rim, pattern: fx.p.pattern,
    cells: Math.max(3, Math.round((5 * Math.sqrt(R / 1.1 / chunk)) / fx.p.cellSize)), line: chunk,
    turn: calm ? 0 : fx.p.spin, sweep: calm ? 0 : fx.p.sweep, phase: fx.rand.next(), solid: flat ? 1 : 0,
  };
  // How the flat dome closes over the release (e is 0 at the stop, 1 at the end): it flashes white-hot and cools,
  // its lines flare and thin away, the highlight shrinks, then the rim thins to nothing from the inside while the
  // whole bubble swells a little. Every part is gone by e = 0.6; the size goes to 0 after that, unseen.
  const closing = {
    size: (e: number): number => (e < 0.85 ? 1 + 0.08 * ease.out(e / 0.85) : 1.08 * (1 - (e - 0.85) / 0.15)),
    p: {
      tone: keys([0, 0], [0.1, 0.15], [0.45, 1]),
      // Gone by e = 0.42 at any pattern strength, before the rim: a bare lattice must not outlive it.
      pattern: keys([0, 1.4], [0.15, 1.2], [0.42, 0]),
      spec: keys([0, 1], [0.1, 1], [0.45, 0]),
      rim: keys([0, 1], [0.12, 1], [0.55, 0]),
    },
  };

  // ---- It snaps into being: a ring that overshoots onto the rim, a pop of light, and sparkles thrown off the rim
  // the moment the ring lands there (about 0.09 s in).
  if (flat) {
    // A solid copy of the dome grows open, overshooting, white-hot and cooling to its own colours. It ends exactly
    // as the standing dome starts: whole turns of its lattice, band and glint, which the loop repeats from 0.
    const grow = (u: number): number => 0.2 + 0.8 * ease.outBack(u);
    fx.shape(shieldBubble, {
      name: 'dome', loop: false, dur: OPEN, size: (u) => quad * grow(u), color: 'primary', color2: 'core', color3: 'secondary',
      glow: 0.6, p: { ...dome, tone: ramp(0, 1) }, close: closing,
    });
    // The ring rides the growing rim, then thins away onto it: thinning, not fading, so it leaves no grey band.
    const t = (u: number): number => Math.min(1, (u * 0.32) / OPEN);
    fx.shape(solidRing, {
      name: 'ring', loop: false, dur: 0.32, size: quad * ROOM, color: 'primary', color2: 'core', glow: 0,
      p: { radius: (u) => (SPHERE * grow(t(u))) / ROOM, width: ramp(0.12, 0) },
    });
  } else {
    fx.shape(ring, {
      name: 'ring', loop: false, dur: 0.32, size: quad * ROOM, color: 'primary', color2: 'core', glow: 0.9, alpha: fall(0.4, ease.out),
      p: { radius: ramp(0.3 / ROOM, SPHERE / ROOM, ease.outBack), width: ramp(0.16, 0.03, ease.outCubic) },
    });
    fx.shape(glow, {
      name: 'flash', loop: false, dur: 0.12, size: R * 0.7, color: 'primary', color2: 'core', glow: 1, alpha: ramp(0.7, 0, ease.out),
    });
  }
  fx.sprites({
    name: 'sparks', loop: false, at: 0.09, sprite: 'spark', count: fx.p.sparks * k, life: [0.18, 0.36], from: { shape: 'ring', r: R * 0.97 },
    speed: [2.5, 5], drag: 6, size: [0.045, 0.075], aspect: [2.5, 4], sizeOver: fall(0.3),
    color: ['core', 'primary'], glow: 1,
  });
  fx.sprites({
    name: 'sparks', loop: false, at: 0.1, sprite: 'flare', count: fx.p.sparks * (7 / 12) * k, life: [0.25, 0.45], from: { shape: 'disc', r: R * 0.9 },
    speed: [0.2, 0.8], drag: 3, size: [0.08, 0.14], sizeOver: bump(0.25), spin: [-3, 3],
    color: ['core', 'primary'], glow: 1,
  });

  // ---- It holds: the see-through sphere, with a few twinkles riding round the rim. The twinkles' longest life is
  // half the period: a stream repeats every max life, so a baked loop closes exactly.
  // In flat themes it closes itself over the release (see `closing`); elsewhere it fades with the release.
  fx.shape(shieldBubble, {
    name: 'dome', at: flat ? OPEN : 0, size: quad, color: 'primary', color2: 'core', color3: 'secondary', glow: 0.6, p: dome,
    ...(flat ? { close: closing } : {}),
  });
  fx.sprites({
    name: 'twinkles', sprite: 'flare', rate: fx.p.twinkles * fx.intensity, life: [0.5, 1], from: { shape: 'ring', r: R * 0.93 }, speed: 0,
    orbit: calm ? 0 : [0.3, 0.7], size: [0.06 * fx.p.twinkleSize, 0.11 * fx.p.twinkleSize], sizeOver: bump(0.4), alphaOver: bump(0.4),
    spin: calm ? 0 : [-2, 2],
    color: ['core', 'primary'], glow: 1, ...(flat ? { close: { size: keys([0, 1], [0.4, 0]) } } : {}),
  });

  // ---- When stopped: the sphere flashes, its rim flares outward and breaks into shards that fly off and fall.
  // In soft themes the sphere fades with the release, and the flash and shards carry the eye away from it. In flat
  // themes the dome's own white-hot flash marks the moment and it thins away (`closing`), and the ring leaves by
  // thinning: a soft flash there could only be a beige patch or a checkerboard.
  if (flat) {
    fx.shape(solidRing, {
      name: 'ring', when: 'stop', dur: 0.24, size: quad * ROOM, color: 'primary', color2: 'core', glow: 0,
      // It leaves the dome's edge fast: a ring passing slowly over the rim would mix with it into a dotted ring.
      p: { radius: ramp((SPHERE * 1.04) / ROOM, (SPHERE * 1.25) / ROOM, ease.outCubic), width: ramp(0.15, 0) },
    });
  } else {
    fx.shape(glow, {
      name: 'flash', when: 'stop', dur: 0.14, size: R * 1.05, color: 'primary', color2: 'core', glow: 1,
      alpha: keys([0, 0.45], [0.3, 0.7], [1, 0]), p: { power: 0.7 },
    });
    fx.shape(ring, {
      name: 'ring', when: 'stop', dur: 0.24, size: quad * ROOM, color: 'core', color2: 'primary', glow: 1, alpha: keys([0, 0.8], [0.2, 1], [1, 0]),
      p: { radius: ramp(SPHERE / ROOM, (SPHERE * 1.12) / ROOM, ease.outCubic), width: ramp(0.05, 0.12, ease.outCubic) },
    });
  }
  // The break: shards and a spray of bright motes, one part.
  fx.sprites({
    name: 'shards', when: 'stop', at: 0.04, sprite: 'shard', count: fx.p.shards * k, life: [0.26, 0.42], from: { shape: 'ring', r: R * 0.98 },
    speed: calm ? [0.8, 1.6] : [2, 4], drag: 3.6, gravity: 3, size: [0.09, 0.16], aspect: [1.3, 2.4], rot: [0, TAU],
    spin: calm ? 0 : [-9, 9], sizeOver: fall(0.4), alphaOver: fall(0.5), color: ['core', 'primary', 'secondary'], glow: 0.7,
  });
  fx.sprites({
    name: 'shards', when: 'stop', at: 0.05, sprite: 'mote', count: fx.p.shards * (10 / 18) * k, life: [0.2, 0.38], from: { shape: 'ring', r: R },
    speed: [0.4, 1.4], drag: 3, size: [0.05, 0.08], sizeOver: fall(0.2), color: ['core', 'primary'], glow: 1,
  });

  fx.sound('shield');
  fx.sound('pop', { when: 'stop', volume: 0.7 });
  if (!calm) {
    fx.feel({ shake: 0.05, zoom: 0.015 });
    fx.feel({ when: 'stop', shake: 0.08 });
  }
}

export default defineEffect({
  id: 'shield.bubble',
  title: 'Shield bubble',
  category: 'shield',
  use: 'A character is protected for a while: a see-through bubble snaps on around them, holds while the protection lasts and shatters when the game stops it.',
  find: {
    en: ['shield', 'bubble shield', 'force field', 'barrier', 'protection', 'invincible', 'energy shield', 'defense up', 'hex shield'],
    zh: ['护盾', '防护罩', '能量护盾', '无敌', '屏障', '防御提升'],
  },
  events: ['shield.on', 'buff.defense', 'invincible'],
  timing: 'sustained',
  duration: 2,
  release: 0.45,
  attack: 0.22,
  extent: 2,
  // At radius 2.5 the rings' quads reach 2.5 / SPHERE x ROOM units.
  extentMax: 4.1,
  params: {
    radius: { default: 1.1, min: 0.5, max: 2.5, about: 'Radius of the bubble in units; 1.1 fits round one character.' },
    pattern: { default: 1, min: 0, max: 2, about: 'Strength of the hexagon pattern on the bubble; 0 is a plain bubble.' },
    cellSize: { default: 1, min: 0.5, max: 2, about: 'Size of the hexagons: 2 draws fewer, bigger cells, 0.5 more, smaller ones.' },
    rim: { default: 1, min: 0.4, max: 2, about: 'Thickness of the bright rim round the bubble; 2 is twice as thick.' },
    spin: {
      default: 1, min: -3, max: 3,
      about: 'Hexagon cells the pattern turns by every 2 s; 0 holds it still, negative turns it the other way. Rounded to a whole number.',
    },
    sweep: { default: 1, min: 0, max: 3, about: 'Times a band of light crosses the bubble every 2 s; 0 is none. Rounded to a whole number.' },
    sparks: { default: 12, min: 0, max: 30, about: 'Sparks thrown off the rim as the bubble snaps on.' },
    twinkles: { default: 3, min: 0, max: 10, about: 'Twinkles riding round the rim each second while it holds.' },
    twinkleSize: { default: 1, min: 0.5, max: 3, about: 'Size of the twinkles on the rim; 3 makes them bold stars.' },
    shards: { default: 18, min: 0, max: 40, about: 'Shards the bubble breaks into when it ends.' },
  },
  variants: {
    toxic: {
      about: 'A sickly green bubble with a dense, fast-turning hexagon mesh, for a poison or acid ward.',
      colors: '#7dff3a', params: { cellSize: 0.6, pattern: 1.5, spin: 2 },
    },
    holy: {
      about: 'A plain golden bubble ringed with bold twinkling stars, for a blessing or divine protection.',
      colors: ['#ffd54a', '#ff9a2b', '#fff6d0'], params: { pattern: 0, twinkles: 8, twinkleSize: 2.4, sweep: 2 },
    },
    mini: {
      about: 'A small bubble round one item or a small creature, with a lighter snap and break.',
      params: { radius: 0.6, sparks: 6, shards: 9 }, volume: 0.7, shake: 0.5,
    },
    fortress: {
      about: 'A wide, thick-walled dome of big still cells that breaks into a storm of shards, for a base or a boss barrier.',
      params: { radius: 2.2, rim: 1.6, pattern: 1.7, cellSize: 1.5, spin: 0, sweep: 2, shards: 36, sparks: 24 }, shake: 2, pitch: 0.8,
    },
    quiet: {
      about: 'A thin, faint-patterned bubble with no flash, sparks or shards, for a passive buff that should not draw the eye.',
      params: { pattern: 0.5, rim: 0.6, twinkles: 0 },
      parts: { flash: { off: true }, sparks: { off: true }, shards: { off: true } }, volume: 0.5, shake: 0,
    },
  },
  build(fx) {
    make(fx, false);
  },
  reduced(fx) {
    make(fx, true);
  },
});
