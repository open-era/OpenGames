import { bump, defineEffect, ease, fall, ramp } from '../../core/index.ts';
import { burst, ring } from '../../shapes/basic.ts';

export default defineEffect({
  id: 'impact.hit-spark',
  title: 'Hit spark',
  category: 'impact',
  use: 'A weapon, bullet or body lands a normal hit on something solid. Point it along the direction of the blow.',
  find: {
    en: ['hit spark', 'impact', 'hit effect', 'strike', 'punch', 'melee hit', 'bullet impact'],
    zh: ['打击火花', '命中特效', '受击', '击中', '碰撞火花'],
  },
  events: ['hit.light', 'hit.heavy', 'hit.crit', 'bullet.impact'],
  timing: 'once',
  duration: 0.5,
  extent: 1.7,
  // At sparkSpeed 20 the sparks fly about 3 units.
  extentMax: 3,
  elemental: true,
  params: {
    sparks: { default: 12, min: 4, max: 32, about: 'How many sparks fly off.' },
    spread: { default: 1.9, min: 0.3, max: 6.28, about: 'Width of the spark cone in radians; 6.28 is all round.' },
    sparkSpeed: { default: 12, min: 5, max: 20, about: 'Top speed of the sparks in units per second; the slowest go 5/12 of it. Faster sparks fly further.' },
    sparkLength: { default: 1, min: 0.5, max: 2, about: 'How long and thin each spark is: 0.5 stubby chips, 2 long needles.' },
    burstSize: { default: 1.05, min: 0.4, max: 1.6, about: 'Radius of the starburst in units when it is fully open.' },
    spikes: { default: 7, min: 3, max: 14, about: 'How many points the starburst has.' },
    ringSize: { default: 1.45, min: 0.5, max: 2.2, about: 'Radius of the shock ring in units when it has spread out.' },
    embers: { default: 5, min: 0, max: 16, about: 'How many slow glowing embers linger after the hit.' },
  },
  variants: {
    heavy: {
      about: 'A heavy blow: a wider burst and ring, and twice the sparks flying further.',
      params: { sparks: 24, sparkSpeed: 16, burstSize: 1.4, ringSize: 2, embers: 8 }, shake: 2,
    },
    chip: {
      about: 'A light chip off a hard surface: a small, narrow spray of short sparks and no shock ring.',
      scale: 0.7, params: { sparks: 7, spread: 0.9, sparkLength: 0.6, embers: 0 }, parts: { ring: { off: true } },
    },
    electric: {
      about: 'An electric jolt: violet-white needles from a spiky, crackling burst.',
      colors: ['#c9b8ff', '#7d5cff', '#fff07a', '#ffffff'], params: { spikes: 12, sparkLength: 1.8 }, jitter: 0.6,
    },
    critical: {
      about: 'A critical hit in gold: a many-pointed burst, a wider ring and a dense spray all round.',
      colors: ['#ffd23f', '#ff8a1f', '#fff7d6'], params: { spikes: 10, ringSize: 1.9, sparks: 20, spread: 3.6 },
    },
  },
  build(fx) {
    const k = Math.sqrt(fx.intensity);
    const top = fx.p.sparkSpeed;

    // The pop: a starburst that snaps open and is gone in a few frames.
    fx.shape(burst, {
      name: 'burst', dur: 0.16, size: ramp(fx.p.burstSize / 3 * k, fx.p.burstSize * k, ease.outExpo), rot: fx.rand.angle(),
      color: 'primary', color2: 'core', alpha: fall(0.45), glow: 0.9,
      p: { spikes: Math.round(fx.p.spikes), sharp: 2.2, inner: ramp(0.3, 0.12), jitter: 0.55 },
    });

    // The shock: a thin ring racing outward.
    fx.shape(ring, {
      name: 'ring', at: 0.02, dur: 0.26, size: fx.p.ringSize * k, color: 'primary', color2: 'core', alpha: fall(0.2, ease.out), glow: 0.8,
      p: { radius: ramp(0.18, 0.92, ease.outCubic), width: ramp(0.16, 0.02, ease.out) },
    });

    // Sparks thrown along the blow.
    fx.sprites({
      name: 'sparks', sprite: 'spark', count: fx.p.sparks * fx.intensity, life: [0.16, 0.38],
      dir: 0, spread: fx.p.spread, speed: [top * (5 / 12), top], drag: 5.5, gravity: 5,
      size: [0.05, 0.09], aspect: [2.5 * fx.p.sparkLength, 5 * fx.p.sparkLength], sizeOver: fall(0.3),
      color: ['core', 'primary', 'secondary'], glow: 1,
    });

    // A few slow embers that linger.
    if (fx.p.embers >= 1) {
      fx.sprites({
        name: 'embers', sprite: 'mote', count: fx.p.embers * fx.intensity, life: [0.3, 0.5], spread: 6.28, speed: [0.6, 2.2], drag: 3,
        size: [0.07, 0.13], sizeOver: bump(0.2), color: ['core', 'primary'], glow: 1,
      });
    }

    fx.light({ name: 'light', dur: 0.18, color: 'primary', intensity: fall(0), radius: 3 });
    fx.feel({ shake: 0.16, hitstop: 40 });
    fx.sound('hit');
  },
});
