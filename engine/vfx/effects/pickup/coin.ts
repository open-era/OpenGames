import { bump, defineEffect, ease, fade, fall, keys, ramp } from '../../core/index.ts';
import { ring } from '../../shapes/basic.ts';
import { solidRing } from '../../shapes/solid.ts';

export default defineEffect({
  id: 'pickup.coin',
  title: 'Coin pickup',
  category: 'pickup',
  use: 'The player collects a coin, gem or point item. Pass the amount as text to float a number up from it.',
  find: {
    en: ['coin pickup', 'collect', 'coin sparkle', 'score popup', 'gem collect', 'floating number', 'reward'],
    zh: ['金币拾取', '收集', '得分飘字', '拾取闪光', '宝石'],
  },
  events: ['pickup.coin', 'pickup.gem', 'score.gain'],
  timing: 'once',
  duration: 0.9,
  extent: 1.9,
  // At rise 3 the number floats up to about 3.6 units.
  extentMax: 3.6,
  needs: ['text'],
  params: {
    rise: { default: 1.25, min: 0.4, max: 3, about: 'How far the number floats up, in units.' },
    sparkles: { default: 7, min: 0, max: 20, about: 'How many sparkles pop out.' },
    sparkleSize: { default: 1, min: 0.5, max: 2, about: 'Size of the sparkles; 2 is twice as big.' },
    burst: { default: 1, min: 0.4, max: 2, about: 'How fast the sparkles hop out, so how far they get; 2 is twice as fast.' },
    motes: { default: 6, min: 0, max: 16, about: 'How many small gold motes drift up.' },
    ring: { default: 1, min: 0.5, max: 1.8, about: 'Size of the gold ring that spreads out, about 0.9 units across at 1.' },
    numberSize: { default: 1, min: 0.5, max: 2, about: 'Size of the floating number; 2 is twice as big.' },
  },
  variants: {
    gem: {
      about: 'A cool blue sparkle with more, finer glints, for collecting a gem or crystal.',
      colors: ['#3fd8ff', '#7a5cff', '#e8fbff'], params: { sparkles: 11, sparkleSize: 0.8, motes: 9 },
    },
    jackpot: {
      about: 'A big burst for a rare or large reward: many large sparkles flung wide, a wide ring and a large number.',
      params: { sparkles: 20, sparkleSize: 1.5, burst: 1.6, motes: 14, ring: 1.6, numberSize: 1.6, rise: 1.8 }, volume: 1.3,
    },
    tiny: {
      about: 'A small, quick pop for frequent pickups such as coins in a stream, so many can play at once.',
      params: { sparkles: 3, sparkleSize: 0.6, motes: 2, ring: 0.6, numberSize: 0.7, rise: 0.7 }, volume: 0.6,
    },
    plain: {
      about: 'A wider ring and more sparkles with no floating number, for a pickup whose value the game shows elsewhere.',
      parts: { number: { off: true } }, params: { ring: 1.3, sparkles: 10 },
    },
    floaty: {
      about: 'A slow, drifting pickup whose number floats high, for calm, dreamy or underwater games.',
      speed: 0.6, params: { rise: 2.4, burst: 0.6, motes: 10 }, gravity: 0.5,
    },
  },
  build(fx) {
    // Themes with no see-through paint: the ring and the number leave by thinning and shrinking, not by fading,
    // and the soft glow (which would be a beige patch there) is left out.
    const flat = fx.look.solid > 0;
    const soft = fx.look.edge > 0.2;
    const ringSize = 1.1 * fx.p.ring;
    const ns = fx.p.numberSize;

    // A quick gold pop where the coin was.
    if (flat) {
      fx.shape(solidRing, {
        name: 'ring', dur: 0.3, size: ringSize, color: 'gold', color2: 'core', glow: 0,
        p: { radius: ramp(0.15, 0.85, ease.outCubic), width: ramp(0.22, 0) },
      });
    } else {
      fx.shape(ring, {
        name: 'ring', dur: 0.3, size: ringSize, color: 'gold', color2: 'core', alpha: fall(0.3), glow: 0.8,
        p: { radius: ramp(0.15, 0.85, ease.outCubic), width: ramp(0.22, 0.03) },
      });
    }
    if (soft) {
      fx.sprites({
        name: 'flash', sprite: 'glow', count: 1, life: 0.25, size: 0.9 * fx.p.ring, sizeOver: ramp(0.4, 1, ease.out), color: 'gold',
        alpha: 0.7, alphaOver: fall(0),
      });
    }

    // Sparkles hop outward and twinkle. Themes that draw small marks bigger (chunk) send them further too, so they
    // stay apart instead of merging into one blob.
    const b = fx.p.burst * fx.look.chunk;
    const z = fx.p.sparkleSize;
    fx.sprites({
      name: 'sparkles', sprite: 'flare', count: fx.p.sparkles * fx.intensity, life: [0.35, 0.6], speed: [1.4 * b, 3.6 * b], drag: 4, gravity: -1.5,
      size: [0.16 * z, 0.32 * z], sizeOver: bump(0.25), rot: [0, 1.5], spin: [-3, 3], color: ['core', 'gold'], glow: 0.9, alphaOver: fade(0.05, 0.4),
    });
    fx.sprites({
      name: 'motes', sprite: 'mote', count: fx.p.motes * fx.intensity, life: [0.4, 0.7], from: { shape: 'disc', r: 0.3 }, dir: Math.PI / 2, spread: 1.2,
      speed: [1, 2.4], drag: 2.5, size: [0.06, 0.1], color: 'gold', glow: 1,
    });

    // The number: pops, floats up, then fades (soft themes) or shrinks and is gone (flat themes) while still
    // readable: a smaller number would be a speck of outline.
    const pop = flat
      ? keys([0, 0.1], [0.14, 0.7], [0.26, 0.56], [0.7, 0.52], [0.88, 0.24], [0.885, 0])
      : keys([0, 0.1], [0.14, 0.7], [0.26, 0.56], [1, 0.52]);
    fx.text({
      name: 'number', at: 0.04, dur: 0.82, size: (u) => ns * pop(u), color: 'gold',
      pos: (u) => [0, 0.3 + fx.p.rise * ease.outCubic(u)], alpha: flat ? fade(0.05, 0) : fade(0.05, 0.3),
    });

    fx.sound('coin');
  },
});
