import { clamp01, defineEffect, ease, fade, keys, ramp } from '../../core/index.ts';
import type { Fx, Particle, Role } from '../../core/index.ts';

type Params = 'density' | 'wind' | 'area' | 'height' | 'length' | 'thickness' | 'far' | 'splashes';

/**
 * Half the height of the rain at the default size, in units: drops enter at +top and land at -top. Wider rain is
 * at least 9/16 of its width tall, so the widest area covers a whole 24 by 13.5 unit view with its soft top and side
 * edges outside it.
 */
const TOP = 4;

/**
 * Most streaks in the air at once, so a whole-view downpour stays within twice the library's particle budget (the
 * allowance a play at intensity 3 gets). The default size never comes near it.
 */
const MOST = 2000;

/**
 * Drag on the drops. Each is born falling at about its depth's speed and pulled by a gravity of DRAG x that speed,
 * so it keeps falling at that speed, as a raindrop at its terminal speed does. The game's gravity (Styling.gravity)
 * scales that pull: weaker, and the drops slow and hang; reversed, and the rain falls upward.
 */
const DRAG = 4;

/** One depth of falling streaks. Drop lives divide the 1 s period, so a baked loop repeats exactly. */
interface Depth {
  /** The part's name. */
  name: string;
  /** Drops per second for each unit of width, at density 1. */
  perUnit: number;
  /** Fall speed in units per second. */
  fall: readonly [number, number];
  life: number;
  size: readonly [number, number];
  aspect: readonly [number, number];
  alpha: number;
  glow: number;
  /**
   * Colour over each drop's fall, from the water (the near-white of the effect's colour) toward 'accent': the more
   * accent, the more the rain takes the effect's colour. Distance tints the far rain more.
   */
  tint: readonly ('water' | 'accent')[];
}

const FAR: Depth = { name: 'farDrops', perUnit: 14, fall: [10, 11.5], life: 1, size: [0.045, 0.06], aspect: [8, 11], alpha: 0.55, glow: 0.5, tint: ['water', 'accent', 'accent'] };
const NEAR: Depth = { name: 'drops', perUnit: 13, fall: [18, 20], life: 0.5, size: [0.07, 0.1], aspect: [9, 13], alpha: 0.95, glow: 0.7, tint: ['water', 'accent'] };

/** In pixel themes that step, how bright a drop is drawn: one dim shade, so drops jumping about do not flicker. */
const DIM = 0.7;

/** The rain itself, shared by the full and the reduced-motion version. */
function rain(fx: Fx<Params>, depths: readonly Depth[]): void {
  const half = fx.p.area / 2;
  const top = Math.max(fx.p.height / 2, fx.p.area * (9 / 32));
  // Taller rain falls faster by the same share, so every drop still crosses it within its life (lives must divide
  // the period), and starts more drops by that share, so it stays as thick per unit of area. Both are 1 at the
  // default size.
  const pace = top / TOP;
  // Which way the rain falls: down, or up when the game turns gravity round. `pull` is how strongly it falls.
  const up = fx.look.gravity < 0 ? -1 : 1;
  const pull = Math.abs(fx.look.gravity);
  const wind = fx.p.wind;
  const dir = Math.atan2(-up, wind);
  const stretch = Math.hypot(1, wind);
  // Drops are born beyond the top edge, shifted upwind by how far the wind carries them on the way down, and are
  // clipped softly to the area: they fade in at the top, out at the sides, and vanish where they land.
  const drift = wind * 2 * top;
  const spawnW = fx.p.area + Math.abs(drift);
  // Pixel themes draw a see-through mark as a dither, which breaks a thin far streak into loose dots: there only the
  // nearest depth is drawn (depths are listed far to near), solid. Where such a theme also steps, every drop jumps
  // to a fresh spot on each drawing, and bright blocks doing that all over the rain read as flicker: there the
  // drops and their splashes take one dim shade of 'accent' (a steel blue in a pixel palette), so one drop changes
  // the picture little.
  const coarse = fx.look.theme.pixel > 0;
  const stepped = coarse && fx.look.theme.fps > 0;
  const drawn = coarse ? depths.slice(-1) : depths;
  // The far rain's own amount; the near rain (the last depth) is always drawn at full.
  const amount = (d: Depth): number => (d === drawn[drawn.length - 1] ? 1 : fx.p.far);
  const inAir = drawn.reduce((sum, d) => sum + d.perUnit * amount(d) * spawnW * pace * d.life, 0) * fx.p.density * fx.intensity;
  const k = fx.p.density * fx.intensity * Math.min(1, MOST / Math.max(1e-6, inAir));
  // Past twice the default flow of drops (a downpour, a storm played harder, wide streaks) the streaks get fainter
  // as they get more: full-strength streaks that thick make the whole picture flicker, which WCAG 2.3.1 counts as
  // flashing. Wider streaks also keep the light of a default one, spread over more width: a wide bright streak
  // sweeping past changes a spot's brightness enough to count as a flash on its own.
  const faint = Math.min(1, Math.sqrt(2 / (k * pace * Math.max(1, fx.p.thickness))));
  const thin = Math.min(1, 1 / fx.p.thickness);
  // The top and sides fade over a wide band so the rain has no hard box edge; the bottom is the floor. The sides and
  // the floor are judged at the streak's ends, so long slanted streaks never poke out of the area. A drop that has
  // slowed (weak gravity) shortens and fades, as it no longer streaks.
  const side = Math.min(1.4, half * 0.6);
  // The stepped pixel shade: the part's own colour, darkened.
  const shade = (p: Particle): void => {
    if (stepped) {
      p.rgb[0] *= DIM; p.rgb[1] *= DIM; p.rgb[2] *= DIM;
    }
  };
  const clip = (speed: number) => (p: Particle): void => {
    shade(p);
    const slow = clamp01(Math.hypot(p.vx, p.vy) / (0.8 * speed));
    p.aspect *= Math.max(0.15, slow);
    const len = p.size * p.aspect * 0.9;
    const y = up * p.y;
    const head = up * (p.y + Math.sin(p.rot) * len);
    const outer = Math.abs(p.x) + Math.abs(Math.cos(p.rot)) * len;
    p.alpha *= slow * ease.smooth(clamp01((top + 0.4 - y) / 1.6)) * clamp01((head + top) / 0.35)
      * ease.smooth(clamp01((half - outer) / side));
  };
  // The water is the near-white of the effect's colour ('core'), so a recolour turns the rain that colour. Over a
  // light backdrop that near-white would vanish, so there the theme's own visible paper colour ('light') stands in
  // for it. Every colour is a role, so a game's recolour of one part reaches that part.
  const water: Role = fx.look.backdrop === 'light' ? 'light' : 'core';
  const paint = (tint: Depth['tint']): readonly Role[] => (stepped ? ['accent'] : tint.map((r) => (r === 'water' ? water : 'accent')));
  // Soft themes fade a streak's edge, so they get slightly wider streaks to keep the same weight.
  const wide = (1 + 0.3 * fx.look.edge) * fx.p.thickness;
  // Splashes start when the first drop can have landed: the fastest, longest streak, born nearest the floor. Drops
  // too slow to land within their life (weak gravity) make no splashes.
  let landAt = Infinity;
  let landing = 0;
  let total = 0;
  // After stop() no new drops start; those in the air fall on, and the last of them fade out over the release.
  const ending = { alpha: keys([0, 1], [0.6, 1], [1, 0]) };

  for (const d of drawn) {
    // On a pixel grid a streak thinner than the near rain breaks into steps with gaps, so none is drawn thinner.
    const size = coarse
      ? [Math.max(d.size[0], NEAR.size[0]) * wide, Math.max(d.size[1], NEAR.size[1]) * wide] as const
      : [d.size[0] * wide, d.size[1] * wide] as const;
    const aspect = [d.aspect[0] * fx.p.length, d.aspect[1] * fx.p.length] as const;
    const v0 = d.fall[1] * stretch * pace;
    const speed = ((d.fall[0] + d.fall[1]) / 2) * stretch * pace;
    // When the fastest drop reaches the floor, along its slanted path, under the game's gravity.
    const reach = size[1] * fx.look.chunk * aspect[1] * 0.9;
    const path = Math.max(0, 2 * top + 0.2 - reach) * stretch;
    const went = (t: number): number => pull * speed * t + (v0 - pull * speed) * (1 - Math.exp(-DRAG * t)) / DRAG;
    let t = 0;
    while (t <= d.life && went(t) < path) t += 1 / 240;
    if (t <= d.life) {
      landAt = Math.min(landAt, t);
      landing += d.perUnit * amount(d);
    }
    total += d.perUnit * amount(d);
    fx.sprites({
      name: d.name, sprite: 'streak', rate: d.perUnit * amount(d) * spawnW * pace * k, life: d.life,
      from: { shape: 'box', w: spawnW, h: 0.6, at: [-drift / 2, up * (top + 0.5)] },
      dir, spread: 0.03, speed: [d.fall[0] * stretch * pace, v0],
      drag: DRAG, gravity: [Math.cos(dir) * speed * DRAG * up, Math.sin(dir) * speed * DRAG * up],
      size, aspect, rot: 'velocity', color: paint(d.tint),
      // Full strength for the whole life: clip() does all the fading, by position.
      alpha: coarse ? 1 : d.alpha * faint * thin, alphaOver: 1, glow: d.glow, each: clip(speed), close: ending,
    });
  }

  // Splashes where the drops land: flat spots opening on the floor (a soft flash in neon, an inked blob in toon, a
  // dash in pixel art) and a few droplets hopping off them. A 'ring' mark would be blurred away in soft themes and
  // turn to solid ink in toon at this size. They follow the drops: as many more as the drops have, from the moment
  // the first one lands, and only as many as land.
  const lands = total > 0 ? landing / total : 0;
  const splashRate = 5 * fx.p.area * pace * k * fx.p.splashes * lands;
  const floor = { shape: 'box' as const, w: fx.p.area - side, h: 0.5, at: [0, up * (-top + 0.15)] as const };
  const splash = {
    // View space with a flattened mark: the splash sits where the drops end in every host, top-down or side view.
    name: 'splashes', sprite: 'mote' as const, life: [0.18, 0.25] as const, from: floor,
    size: [0.07 * wide, 0.11 * wide] as const, sizeOver: ramp(0.35, 1, ease.outCubic), aspect: 2.6, rot: 0,
    color: stepped ? 'accent' as const : water, alpha: coarse ? 1 : 0.6, alphaOver: fade(0, 0.7), glow: 0.5, each: shade,
  };
  if (splashRate > 0) {
    // A splash already open finishes; none starts after stop() (the 'stop' layer below takes over).
    fx.sprites({ ...splash, at: landAt, rate: splashRate, close: {} });
    fx.sprites({
      name: 'splashes', at: landAt, sprite: 'mote', rate: splashRate / 2, life: [0.2, 0.25], from: floor,
      dir: up * Math.PI / 2, spread: 1.4, speed: [0.8, 1.8], gravity: 10, size: [0.05, 0.075],
      color: 'accent', alpha: coarse ? 1 : 0.7, alphaOver: fade(0, 0.5), glow: 0.6, close: {},
    });
    // After stop() the drops still in the air keep landing for a moment, so the splashes thin out with them.
    fx.sprites({ ...splash, when: 'stop', count: splashRate * 0.45, emit: 0.45 });
  }

  fx.sound('rain', { loop: true, volume: Math.min(1, 0.45 + 0.35 * fx.p.density) });
}

export default defineEffect({
  id: 'weather.rain',
  title: 'Rain',
  category: 'weather',
  use: 'It is raining over part of the scene or the whole view: play it centred on the area and stop it when the rain ends.',
  find: {
    en: ['rain', 'raining', 'rainfall', 'shower', 'downpour', 'storm', 'drizzle', 'weather', 'rain drops'],
    zh: ['下雨', '雨', '雨滴', '暴雨', '阵雨', '天气'],
  },
  events: ['weather.rain', 'weather.storm'],
  timing: 'loop',
  duration: 1,
  release: 0.6,
  extent: 6.5,
  // At area 28, the whole view and its soft edges.
  extentMax: 13.9,
  params: {
    density: { default: 1, min: 0.2, max: 3, about: 'How hard it rains: 0.3 is a drizzle, 1 steady rain, 3 a downpour.' },
    wind: { default: 0.25, min: -1, max: 1, about: 'Slant of the rain: sideways units per unit of fall; negative blows to the left.' },
    area: { default: 12, min: 2, max: 28, about: 'Width of the rain in units. 28 covers a whole 24 by 13.5 unit view at full strength, its soft edges outside it.' },
    height: { default: 8, min: 3, max: 14, about: 'Height of the rain in units, from where the drops appear to the floor they land on; a wide area makes it at least 9/16 of its width.' },
    length: { default: 1, min: 0.4, max: 2.5, about: 'Length of each streak: 0.4 short dashes, 2.5 long lines.' },
    thickness: { default: 1, min: 0.5, max: 2.5, about: 'Width of each streak and splash: 0.5 hairlines, 2.5 heavy drops.' },
    far: { default: 1, min: 0, max: 2, about: 'How much fainter, slower rain falls behind the near rain, for depth; 0 leaves it out.' },
    splashes: { default: 1, min: 0, max: 3, about: 'How many splashes open on the floor where the drops land; 0 for none.' },
  },
  variants: {
    drizzle: {
      about: 'A light drizzle: few short, thin drops and hardly any splashes.',
      params: { density: 0.3, length: 0.6, thickness: 0.75, splashes: 0.5 },
    },
    storm: {
      about: 'A driving storm: dense, long streaks slanting hard in the wind.',
      params: { density: 2.5, wind: 0.7, length: 1.4 }, volume: 1.3,
    },
    acid: {
      about: 'Glowing green acid rain for a toxic or alien world.',
      colors: ['#8dff3a', '#2f9f2a', '#e6ff9a'], glow: 1.5,
    },
    sleet: {
      about: 'Cold sleet: short, thick, pale drops with no far rain behind them.',
      colors: ['#d8ecff', '#8fb4d8', '#ffffff'], params: { length: 0.45, thickness: 1.6, far: 0 },
    },
    fullScreen: {
      about: 'Rain over the whole 24 by 13.5 unit screen: play it at the centre of the view.',
      params: { area: 28 },
    },
  },
  build(fx) {
    rain(fx, [FAR, NEAR]);
  },
  // Reduced motion: one depth at the slower far speed, so no parallax between layers, and fewer drops.
  reduced(fx) {
    rain(fx, [{ ...FAR, name: 'drops', perUnit: 14, alpha: 0.85, size: [0.055, 0.075], tint: ['water', 'accent'] }]);
  },
});
