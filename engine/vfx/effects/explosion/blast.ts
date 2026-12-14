import { bump, defineEffect, ease, fade, fall, keys, ramp } from '../../core/index.ts';
import type { Fx, Particle } from '../../core/index.ts';
import { burst, disc, glow, ring } from '../../shapes/basic.ts';
import { ripple } from '../../shapes/warp.ts';

type Param = 'radius' | 'debris' | 'throw' | 'fireball' | 'shockwave' | 'embers' | 'smoke';

/**
 * Hot puffs are light while they burn and turn to solid smoke as they cool. Only in the theme's own mix: when the game
 * asks for a blend (Styling.blend), that blend decides how much of every puff is added light.
 */
const cooling = (p: Particle): void => {
  p.glow *= (1 - p.u) * (1 - p.u);
};

/**
 * The blast. `calm` is the reduced-motion version: the same fireball rolling into smoke, without the white-hot flash
 * and the starburst. Its fireball swells in place of bursting out, its shockwave spreads slowly and softly, its debris
 * drifts out in low arcs and its light rises and falls gently. No shake and no scene warp.
 */
function blast(fx: Fx<Param>, calm: boolean): void {
  const R = fx.p.radius * Math.sqrt(fx.intensity);
  const n = fx.intensity;
  const cool = fx.look.blend === undefined ? cooling : undefined;
  // Puffs are already large; the theme's chunk (which enlarges every particle so small marks read) would otherwise
  // make a flat theme's fireball much wider than its shockwave. Keep part of it.
  const P = R / Math.sqrt(fx.look.chunk);

  // The white-hot flash: a couple of frames, then gone.
  if (!calm) {
    fx.shape(glow, { name: 'flash', dur: 0.09, size: ramp(1.6 * R, 2.2 * R, ease.outExpo), color: 'core', color2: 'core', alpha: fall(0.2), glow: 1 });
    fx.shape(burst, {
      name: 'flash', dur: 0.1, size: ramp(1.2 * R, 1.9 * R, ease.outExpo), rot: fx.rand.angle(), color: 'primary', color2: 'core',
      alpha: fall(0.35), glow: 0.9, p: { spikes: 10, sharp: 1.6, inner: ramp(0.42, 0.15), jitter: 0.5 },
    });
    fx.shape(disc, {
      name: 'flash', dur: 0.07, size: ramp(0.5 * R, 0.85 * R, ease.outExpo), color: 'core', color2: 'core', alpha: fall(0.4), glow: 1,
      p: { radius: 0.8, bloom: 0.6 },
    });
  }

  // Heat behind the fireball, for soft-light themes; flat themes draw the puffs alone.
  if (fx.look.edge > 0.2) {
    fx.shape(glow, {
      name: 'fireball', at: 0.02, dur: 0.5, size: ramp(1 * R, 1.9 * R, ease.outCubic), color: 'secondary', color2: 'primary',
      alpha: keys([0, 0], [calm ? 0.25 : 0.08, 0.75 * fx.look.edge], [1, 0]), glow: 1, p: { power: 1.6 },
    });
  }

  // The shockwave, racing out along the floor; in the calm version a soft ring that spreads and fades slowly.
  // At the default 2.9 the calm ring spreads to 2.4: the same share of the shockwave parameter.
  const wave = fx.p.shockwave * R;
  fx.shape(ring, calm
    ? {
      name: 'shockwave', space: 'ground', at: 0.04, dur: 0.6, size: wave * (2.4 / 2.9), color: 'primary', color2: 'core', alpha: keys([0, 0], [0.2, 0.6], [1, 0]), glow: 0.8,
      p: { radius: ramp(0.3, 0.95, ease.out), width: ramp(0.14, 0.03, ease.out) },
    }
    : {
      name: 'shockwave', space: 'ground', at: 0.02, dur: 0.34, size: wave, color: 'primary', color2: 'core', alpha: fall(0.25, ease.out), glow: 0.8,
      p: { radius: ramp(0.12, 0.96, ease.outCubic), width: ramp(0.2, 0.02, ease.out) },
    });

  // Where the host hands over its picture, the shockwave also bends the ground it crosses. The ring above
  // already shows the wave everywhere else, so nothing stands in for the warp. Reduced motion has no warp.
  if (!calm) {
    fx.post(ripple, {
      name: 'shockwave', anchored: true, at: 0.02, dur: 0.42, alpha: fall(0.3, ease.out), fallback: 'none',
      p: { radius: ramp(0.3 * R, wave * (3.1 / 2.9), ease.outCubic), width: ramp(0.35 * R, 0.6 * R), strength: 0.16 * R },
    });
  }

  // The fireball: hot puffs that swell fast and cool from white through the theme colours to smoke. Calm: they
  // swell in place over a moment instead of bursting out.
  const puffs = fx.p.fireball;
  fx.sprites({
    name: 'fireball', sprite: 'puff', count: puffs * n, emit: calm ? 0.1 : 0.04, life: [0.38, 0.58], from: { shape: 'disc', r: 0.3 * R },
    speed: calm ? [1 * R, 2.6 * R] : [1.8 * R, 4.6 * R], drag: calm ? 3 : 5.5, size: [0.5 * P, 0.78 * P],
    sizeOver: calm ? ramp(0.5, 1.25, ease.outCubic) : ramp(0.35, 1.25, ease.outExpo),
    rot: [0, 6.28], color: ['core', 'core', 'primary', 'secondary', 'dark'],
    alphaOver: calm ? keys([0, 0], [0.2, 1], [0.6, 0.85], [1, 0]) : keys([0, 1], [0.6, 0.85], [1, 0]),
    glow: 0.9, each: cool,
  });

  // The outer billow: cooler puffs pushed out a little later, already turning to smoke.
  fx.sprites({
    name: 'fireball', sprite: 'puff', at: 0.03, count: puffs * (10 / 16) * n, emit: 0.08, life: [0.45, 0.7], from: { shape: 'ring', r: 0.5 * R },
    speed: calm ? [0.6 * R, 1.6 * R] : [1 * R, 2.6 * R], drag: calm ? 2 : 3, size: [0.45 * P, 0.7 * P], sizeOver: ramp(0.5, 1.2, ease.outCubic),
    rot: [0, 6.28], color: ['primary', 'secondary', 'dark', 'dark'], alphaOver: fade(0.1, 0.5), glow: 0.5, each: cool,
  });

  // Debris: hot sparks thrown all round, falling as they slow. Calm: a slow spray in low arcs.
  if (fx.p.debris >= 1) {
    // Thrown at up to `throw` units a second at radius 1, the slowest at 3/5 of it; calm, at under a third of it.
    const top = fx.p.throw * R;
    fx.sprites({
      name: 'debris', sprite: 'spark', at: 0.01, count: fx.p.debris * n, emit: calm ? 0.08 : 0.03, life: [0.4, 0.75],
      speed: calm ? [top / 6, top * 0.3] : [top * 0.6, top], drag: calm ? 2.5 : 6, gravity: calm ? 3 * R : 6.5 * R,
      size: [0.06, 0.1], aspect: calm ? [2, 3] : [2.5, 4.5],
      sizeOver: fall(0.4), alphaOver: fall(0.5), color: ['core', 'primary', 'secondary'], glow: 1,
    });
  }

  // Embers that drift up after the fire is out.
  if (fx.p.embers >= 1) {
    fx.sprites({
      name: 'embers', sprite: 'mote', at: 0.08, count: fx.p.embers * n, emit: 0.1, life: [0.5, 0.85], from: { shape: 'disc', r: 0.6 * R },
      dir: Math.PI / 2, spread: 2.2, speed: [0.6, 2.2], drag: 2.5, size: [0.07, 0.12], sizeOver: bump(0.2),
      color: ['core', 'primary', 'secondary'], glow: 1,
    });
  }

  // The smoke that hangs on, rising and thinning out before the end.
  if (fx.p.smoke >= 1) {
    fx.sprites({
      name: 'smoke', sprite: 'puff', at: 0.18, count: fx.p.smoke * n, emit: 0.12, life: [0.55, 0.74], from: { shape: 'disc', r: 0.55 * R },
      dir: Math.PI / 2, spread: 1.2, speed: [0.8 * R, 1.5 * R], drag: 1.3, size: [0.5 * P, 0.8 * P], sizeOver: ramp(0.8, 1.4),
      rot: [0, 6.28], spin: [-0.6, 0.6], wobble: { amp: 0.08, freq: 1.5 }, color: ['secondary', 'dark', 'dark'],
      alpha: 0.6, alphaOver: bump(0.25), glow: 0.15,
    });
  }

  fx.light({
    name: 'light', dur: 0.5, color: 'primary', radius: 6 * R,
    intensity: calm ? keys([0, 0], [0.2, 1.2], [1, 0]) : keys([0, 2.5], [0.15, 1.6], [1, 0]),
  });
  fx.feel(calm ? { hitstop: 60 } : { shake: 0.5, hitstop: 60 });
  fx.sound('explosion');
}

export default defineEffect({
  id: 'explosion.blast',
  title: 'Explosion',
  category: 'explosion',
  use: 'Something blows up: a grenade, a barrel, a destroyed enemy or vehicle. Play it where the blast happens.',
  find: {
    en: ['explosion', 'blast', 'explode', 'fireball', 'boom', 'grenade', 'bomb', 'detonation', 'shockwave'],
    zh: ['爆炸', '爆破', '火球', '冲击波', '炸弹'],
  },
  events: ['explode.small', 'explode.large', 'death.enemy', 'barrel.explode'],
  timing: 'once',
  duration: 1.15,
  extent: 3.5,
  // At radius 3.
  extentMax: 8.7,
  elemental: true,
  needs: ['scene-image'],
  params: {
    radius: { default: 1, min: 0.4, max: 3, about: 'Size of the whole blast; 1 is a fireball about three units across.' },
    debris: { default: 18, min: 0, max: 48, about: 'How many hot sparks are thrown out.' },
    throw: { default: 15, min: 6, max: 24, about: 'Top speed of the thrown sparks in units per second at radius 1: how far the debris flies.' },
    fireball: { default: 16, min: 6, max: 32, about: 'How many hot puffs make the fireball, with a ring of cooler ones around it: few is ragged, many is dense.' },
    shockwave: { default: 2.9, min: 1.2, max: 4.5, about: 'Radius the shockwave ring spreads to along the floor, in units at radius 1.' },
    embers: { default: 9, min: 0, max: 24, about: 'How many embers drift up after the fire is out.' },
    smoke: { default: 13, min: 0, max: 30, about: 'How many puffs of smoke hang on and rise after the blast.' },
  },
  variants: {
    small: {
      about: 'A small pop: a grenade far away or a crate breaking, with little debris and smoke.',
      scale: 0.6, params: { debris: 8, smoke: 6, embers: 4 },
    },
    huge: {
      about: 'A huge blast for a vehicle or a boss: a wide fireball, a far shockwave and a storm of debris.',
      params: { radius: 2.2, debris: 36, throw: 20, fireball: 24 }, shake: 1.6,
    },
    plasma: {
      about: 'A violet plasma burst: an energy blast that leaves no smoke behind.',
      colors: ['#b56bff', '#4f2dff', '#7dfcff'], params: { embers: 16 }, parts: { smoke: { off: true } },
    },
    toxic: {
      about: 'A toxic gas blast: green fire and a thick green cloud that hangs on.',
      colors: { primary: '#8dff3a', secondary: '#2f9f2a', accent: '#e6ff9a', core: '#f2ffd9', dark: '#2c4a22' },
      params: { smoke: 26, debris: 8 },
    },
  },
  build(fx) {
    blast(fx, false);
  },
  reduced(fx) {
    blast(fx, true);
  },
});
