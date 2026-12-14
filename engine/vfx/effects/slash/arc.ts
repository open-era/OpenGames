import { defineEffect, ease, fall, keys, lerp, ramp } from '../../core/index.ts';
import type { Particle } from '../../core/index.ts';

export default defineEffect({
  id: 'slash.arc',
  title: 'Slash arc',
  category: 'slash',
  use: 'A sword, claw or blade swings. Place it on the attacker and point it the way they face; the crescent sweeps across in front.',
  find: {
    en: ['slash', 'sword swing', 'melee arc', 'blade trail', 'crescent', 'cut', 'swipe', 'claw'],
    zh: ['斩击', '刀光', '挥砍', '剑气', '弧形刀光'],
  },
  events: ['attack.slash', 'attack.melee', 'attack.heavy'],
  timing: 'once',
  duration: 0.42,
  extent: 2,
  extentMax: 5,
  elemental: true,
  params: {
    reach: { default: 1.3, min: 0.6, max: 3, about: 'Radius of the swing in units; the sparks fly out in proportion.' },
    sweep: { default: 2.5, min: 0.8, max: 5.5, about: 'Angle the blade covers, in radians; a longer sweep sheds more sparks.' },
    width: { default: 0.55, min: 0.15, max: 1.2, about: 'Thickness of the crescent at its middle; a thinner blade sheds finer sparks.' },
    curl: { default: 0, min: 0, max: 0.6, about: 'How far the end of the swing hooks in toward the attacker: 0 is a round crescent, 0.6 ends at 40% of the reach.' },
    sparks: { default: 12, min: 3, max: 36, about: 'Sparks shed by a swing of the default reach and sweep; longer swings shed more in proportion.' },
    spread: { default: 0.9, min: 0, max: 3, about: 'Width in radians of the cone the sparks leave the blade in: 0 is a tidy fringe straight out, 3 a ragged spray.' },
    fling: { default: 1, min: 0.4, max: 1.6, about: 'How fast, and so how far, the sparks fly off the blade.' },
    glints: { default: 6, min: 2, max: 18, about: 'Small glints left hanging along the path by a swing of the default reach and sweep.' },
  },
  variants: {
    heavy: { about: 'A heavy two-handed swing: a bigger, thicker crescent that sweeps slower and throws more sparks.', scale: 1.3, speed: 0.75, params: { width: 0.85, sparks: 22, fling: 1.3 } },
    flick: { about: 'A quick dagger flick: a short, thin, fast arc with only a few sparks.', speed: 1.5, params: { sweep: 1.4, width: 0.25, sparks: 6, glints: 2 } },
    claw: { about: 'A beast\'s claw swipe: a hooked red slash that leaves no glints behind.', colors: ['#ff4a3d', '#8f1020'], params: { curl: 0.5, width: 0.4 }, parts: { glints: { off: true } } },
    spectral: { about: 'A ghostly blade: a pale violet crescent with no sparks, trailing a cloud of glints.', colors: ['#b9a8ff', '#5b3dff', '#ffffff'], opacity: 0.85, parts: { sparks: { off: true } }, params: { glints: 16 } },
    whirl: { about: 'A spin attack: the blade sweeps almost a full circle round the attacker.', params: { sweep: 5.5, reach: 1.5, sparks: 16 } },
  },
  source: 'weapon-impacts/wide-sweep-ribbon',
  build(fx) {
    const { reach, curl } = fx.p;
    const sweep = fx.p.sweep;
    const a0 = sweep / 2;
    const a1 = -a0;
    /** The swing's radius at place s along it (0 where it starts, 1 where it ends), as a share of its full radius. */
    const hook = (s: number): number => 1 - curl * s;
    /** A path round the swing at its (hooked) radius, pushed out from it by `out(u)` units. */
    const arc = (out: (u: number) => number) => (s: number, u: number): [number, number] => {
      const a = lerp(a0, a1, s);
      const ru = reach * hook(s) + out(u);
      return [Math.cos(a) * ru, Math.sin(a) * ru];
    };
    // Particles are born on a round arc; with a curl, each is drawn in toward the attacker by the same share as the
    // blade at its angle, so the sparks and glints stay on the hooked path.
    const onPath = curl === 0 ? undefined : (p: Particle): void => {
      const s = Math.min(1, Math.max(0, (a0 - Math.atan2(p.y, p.x)) / sweep));
      const k = hook(s);
      p.x *= k;
      p.y *= k;
    };
    const head = ramp(0, 1, ease.outQuint);
    const tail = keys([0, 0], [0.25, 0], [1, 1]);

    // The crescent body, then a hot edge riding its outside. Both keep their width through the strike, then thin to
    // nothing as the tail closes in, so the swing leaves as a narrowing sliver rather than a fading smudge. The edge
    // sits out from the centre line by a share of the body's width at the same moment, so it stays on the body at
    // any reach and width, and the two thin together.
    const w = fx.p.width;
    const BODY = 0.34;
    const EDGE = 0.3;
    const bodyWidth = keys([0, w], [0.5, w * 0.75], [0.86, 0]);
    fx.ribbon({ name: 'blade', dur: BODY, path: arc(() => 0), head, tail, width: bodyWidth, color: ['secondary', 'primary', 'core'], alpha: fall(0.7), glow: 0.7, segments: 28 });
    fx.ribbon({
      name: 'edge', dur: EDGE, path: arc((u) => 0.31 * bodyWidth(Math.min(1, (u * EDGE) / BODY))), head,
      tail: keys([0, 0], [0.35, 0], [1, 1]), width: keys([0, w * 0.22], [0.45, w * 0.22], [0.85, 0]), color: ['primary', 'core', 'core'], alpha: fall(0.65), glow: 1, segments: 28,
    });

    // Sparks shed off the blade's path. They fly a distance in proportion to the swing, their size follows the reach
    // and the blade's width gently, and their number follows the length of the blade's path (a little denser on
    // short ones), so a short, small or thin swing stays a slash rather than a spark spray.
    const k = reach / 1.3;
    const ks = Math.sqrt(k) * Math.min(1.25, Math.max(0.6, Math.sqrt(w / 0.55)));
    const along = ((reach * sweep) / 3.25) ** 0.7;
    const fling = fx.p.fling;
    fx.sprites({
      name: 'sparks', sprite: 'spark', count: Math.max(3, Math.round(fx.p.sparks * along)) * fx.intensity, emit: 0.1, life: [0.14, 0.3],
      from: { shape: 'arc', r: reach * 1.1, a0, a1 }, spread: fx.p.spread, speed: [2 * k * fling, 6 * k * fling], drag: 5,
      size: [0.045 * ks, 0.08 * ks], aspect: [2.5, 4.5], sizeOver: fall(0.3), color: ['core', 'primary'], glow: 1, each: onPath,
    });
    // A few small glints left behind as the blade passes: born late, drift outward, shrink and are gone by 0.38 s.
    fx.sprites({
      name: 'glints', sprite: 'mote', count: Math.max(2, Math.round(fx.p.glints * along)) * fx.intensity, at: 0.09, emit: 0.05, life: [0.15, 0.24],
      from: { shape: 'arc', r: reach * 1.05, a0, a1 }, speed: [0.6 * k, 1.6 * k], drag: 3,
      size: [0.04, 0.065], sizeOver: fall(0.2), alphaOver: fall(0.4), color: 'primary', glow: 0.8, each: onPath,
    });

    // No camera shake: this plays on the swing, hit or miss. The impact effect the game plays on contact carries it.
    fx.sound('slash');
  },
});
