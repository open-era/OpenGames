import { bump, defineEffect, ease, fade, keys, pulse, ramp } from '../../core/index.ts';
import type { Rgb, Role } from '../../core/index.ts';
import { healCircle } from '../../shapes/aura.ts';
import { glow, ring } from '../../shapes/basic.ts';

const UP = Math.PI / 2;
/** One breath. 5/3 s is a whole number of frames at both 12 fps (pixel) and 15 fps (toon), so stepped themes loop exactly. */
const PERIOD = 5 / 3;
// Seconds the ending takes after stop().
const RELEASE = 0.55;
// Rings that grow to the circle's edge or past it get a quad this much bigger, with their radius and width scaled
// down to match, so their glow is never cut off by the quad's edge into flat sides. A ring's glow ends at
// radius + 2 x width + 0.02 of its quad; the widest here (the ending ring) reaches about 1.12 of the old quad, so
// 1.2 leaves a margin. A bigger quad than needed only costs reach: the gate counts the whole quad.
const ROOM = 1.2;
const lum = (c: Rgb): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/**
 * The circle's close, as a share of its standing size over the release (0 at stop, 1 at the end): it breathes out a
 * little, then draws in to nothing under the character, faster and faster. It stays solid all the way, so flat themes
 * show no faint full-size ghost and pixel themes no checker of dots.
 */
function closeIn(e: number): number {
  if (e < 0.15) return 1 + 0.06 * ease.out(e / 0.15);
  return 1.06 * (1 - ease.in(Math.min(1, (e - 0.15) / 0.7)));
}

export default defineEffect({
  id: 'heal.aura',
  title: 'Healing aura',
  category: 'heal',
  use: 'A character is healing over time, from regeneration, a potion or a healer nearby. Play it at their feet and stop it when the healing ends.',
  find: {
    en: ['healing aura', 'heal', 'regeneration', 'regen', 'heal over time', 'restore health', 'health pickup', 'healing circle', 'cure'],
    zh: ['治疗光环', '治疗', '回血', '持续回复', '生命恢复', '治愈'],
  },
  events: ['heal', 'buff.regen', 'pickup.health'],
  timing: 'sustained',
  duration: PERIOD,
  release: RELEASE,
  attack: 0.5,
  extent: 2.6,
  // The crosses rise well above the circle, so the square that holds it all sits a little above the feet.
  center: [0, 0.4],
  // At rise 1.6 the crosses climb to 5.1 units; with radius 2, crossSize 2 and amount 40 as well, 5.2.
  extentMax: 5.2,
  params: {
    radius: { default: 1, min: 0.5, max: 2, about: 'Radius of the ring on the floor, in units; 1 suits a character one unit wide.' },
    amount: { default: 14, min: 2, max: 40, about: 'Crosses and motes rising per second.' },
    rise: { default: 1, min: 0.5, max: 1.6, about: 'How high the crosses and motes rise, as a share of the usual height.' },
    crossSize: { default: 1, min: 0.5, max: 2, about: 'Size of the rising plus signs.' },
    marks: { default: 8, min: 0, max: 16, about: 'Plus signs round the circle on the floor; 0 leaves a plain ring. Rounded to a whole number.' },
    turn: {
      default: 1, min: -3, max: 3,
      about: 'Plus signs the floor circle turns on by each breath; negative turns it the other way, 0 holds it still. Rounded to a whole number so the loop has no jump.',
    },
    breath: { default: 1, min: 0, max: 2.5, about: 'How deeply the circle, its glow and its light breathe; 0 holds them steady.' },
    rim: { default: 1, min: 0.4, max: 2.5, about: 'Width of the circle\'s rim, as a share of the usual width.' },
  },
  variants: {
    holy: {
      about: 'A golden blessing: a ring of twelve plus signs, a broader rim and larger crosses.',
      colors: '#ffc93c', params: { marks: 12, rim: 1.5, crossSize: 1.3 },
    },
    mana: {
      about: 'Mana restoring: blue diamonds rising from a plain blue circle, with no plus signs.',
      colors: '#3f9dff', shapes: { mote: 'diamond' }, particleSize: 1.8, params: { marks: 0, amount: 30, rise: 1.2 },
      parts: { crosses: { off: true } },
    },
    poison: {
      about: 'A poison pool: sickly bubbles rising slowly from a deeply breathing circle, with no plus signs.',
      colors: ['#a6d916', '#4d6e00', '#eaff73'], shapes: { mote: 'ring' }, particleSize: 2, params: { marks: 0, rise: 0.6, breath: 2, amount: 26 },
      parts: { crosses: { off: true } },
    },
    regen: {
      about: 'Gentle regeneration: a few small crosses drifting up, with no ripple or column of light.',
      params: { amount: 5, rise: 0.7, crossSize: 0.8 }, parts: { ripple: { off: true }, glow: { off: true } },
    },
    mass: {
      about: 'A group heal: a wide circle under a tall, thick column of crosses and motes.',
      params: { radius: 2, amount: 36, rise: 1.6, crossSize: 1.4 },
    },
  },
  build(fx) {
    const R = fx.p.radius;
    const n = fx.intensity;
    const rise = fx.p.rise;
    const breath = fx.p.breath;
    const marks = Math.round(fx.p.marks);
    // Soft-light themes get pools of glow; flat themes keep to clean shapes and particles.
    const soft = fx.look.edge > 0.2;
    // Pixel themes dither translucent fills into a dot grid, so the circle keeps a clean rim there instead. Flat
    // themes have no glow to carry the circle, so their pool is a little stronger and the circle breathes less deep.
    const pool = fx.look.theme.pixel > 0 ? 0 : soft ? 0.2 : 0.32;
    const dip = (soft ? 0.28 : 0.1) * breath;
    // One slow breath per period: 0 at both ends, 1 in the middle, so every loop joins up.
    const breathe = pulse(1);
    // Hard-edged themes draw bigger marks; the rim and its plus signs follow so they do not break up into pixels.
    const chunk = fx.look.chunk;
    // The highlight: the theme's hot core where it is lighter than the green. Over a light background some themes
    // turn core into a deep ink colour (deep blue in neon), which would put a blue smudge in a green effect; there
    // the green itself is the highlight.
    // A game's recolour reaches this too: one colour or a list makes core that colour pulled toward white.
    const hot: Role = lum(fx.look.rgb.core) > lum(fx.look.rgb.good) ? 'core' : 'good';
    // Rising marks are born light and turn the healing green within the first third of their life: core alone
    // vanishes on light backgrounds. Painted by role, so a game that recolours one part recolours these too.
    const lightToGreen: readonly Role[] = [hot, 'good', 'good', 'good'];
    // Rising particles keep their size and light until late in life, so they visibly clear the circle.
    const riseSize = keys([0, 0.3], [0.15, 1], [0.75, 0.8], [1, 0.2]);
    const riseAlpha = fade(0.12, 0.35);
    // Soft themes blur thin marks, so their plus signs are drawn larger to keep the same weight.
    const plus = (1 + 0.4 * fx.look.edge) * fx.p.crossSize;
    // Motes and crosses still rising at stop shrink away fast, solid, instead of fading: a fade turns them into a
    // spray of single blocks in pixel themes and faint specks in toon.
    const shrinkOut = { size: keys([0, 1], [0.35, 0]) };

    // ---- the aura, repeating every period

    // A faint column of light around the body, breathing.
    if (soft) {
      fx.shape(glow, {
        name: 'glow', pos: [0, 0.85 * rise], size: [0.9 * R + 0.3, 1.3 * rise], color: 'good', color2: hot, glow: 1,
        alpha: (u) => 0.16 + 0.16 * breath * breathe(u), p: { power: 1.6 },
      });
    }

    // The circle on the floor: rim, pool and a slowly turning ring of plus signs.
    fx.shape(healCircle, {
      name: 'circle', space: 'ground', size: 1.2 * R, color: 'good', color2: hot, glow: 0.6,
      alpha: (u) => 1 - dip + dip * breathe(u),
      p: {
        radius: (u) => 0.8 + 0.02 * breath * breathe(u), width: 0.065 * chunk * fx.p.rim, fill: pool,
        marks: Math.max(marks, 1), inner: 0.6, mark: marks > 0 ? 0.08 * Math.sqrt(chunk) : 0, turn: Math.round(fx.p.turn),
      },
      close: { size: closeIn },
    });

    // A ripple leaves the centre once per breath and fades past the rim.
    fx.shape(ring, {
      name: 'ripple', space: 'ground', size: 1.2 * R * ROOM, color: 'good', color2: hot, glow: 0.7,
      alpha: keys([0, 0], [0.3, 0], [0.45, 0.45], [1, 0]),
      p: { radius: (u) => (0.25 + 0.75 * ease.out(Math.max(0, (u - 0.3) / 0.7))) / ROOM, width: ramp(0.07 / ROOM, 0.02 / ROOM), bloom: 0.6 },
      close: { size: closeIn },
    });

    // Motes drifting up from the circle, filling the column round the crosses. A stream repeats every longest
    // life, so that is one period. The rise is mostly buoyancy (a negative gravity, which a game's `gravity` option
    // scales: 0 for a top-down game leaves only a gentle drift) on a small launch.
    fx.sprites({
      name: 'motes', sprite: 'mote', rate: fx.p.amount * 0.6 * n, life: [1.1, fx.duration],
      from: { shape: 'box', w: 1.9 * R, h: 0.6 * R, at: [0, -0.1 * R] }, dir: UP, spread: 0.25, speed: [0.8 * rise, 1.3 * rise], gravity: -0.9 * rise, drag: 0.15,
      size: [0.06, 0.11], sizeOver: riseSize, alphaOver: riseAlpha, wobble: { amp: 0.1, freq: 1.1 },
      color: lightToGreen, glow: 1, close: shrinkOut,
    });

    // Plus signs rising in a column, upright, swaying a little. They start inside the circle, rise steadily on a launch
    // and a buoyant (negative) gravity, with little drag so they do not bunch up at the top, and keep their size and
    // light until well above the circle, so they read as rising out of it.
    fx.sprites({
      name: 'crosses', sprite: 'cross', rate: fx.p.amount * 0.4 * n, life: [1.3, fx.duration],
      from: { shape: 'box', w: 1.2 * R, h: 0.5 * R, at: [0, -0.15 * R] }, dir: UP, spread: 0.12, speed: [1 * rise, 1.4 * rise], gravity: -1.05 * rise, drag: 0.1,
      size: [0.12 * plus, 0.18 * plus], sizeOver: keys([0, 0.3], [0.12, 1], [0.8, 0.85], [1, 0.2]), rot: [-0.12, 0.12],
      alphaOver: fade(0.1, 0.25), wobble: { amp: 0.05, freq: 0.8 }, color: lightToGreen, glow: 1, close: shrinkOut,
    });

    fx.light({ name: 'light', pos: [0, 0.8], color: 'good', intensity: (u) => 0.5 + 0.35 * breath * breathe(u), radius: 3 * R + 1 });

    // ---- the opening: the circle draws itself open and a soft fountain lifts out of it

    fx.shape(ring, {
      name: 'ripple', loop: false, space: 'ground', dur: 0.8, size: 1.2 * R * ROOM, color: 'good', color2: hot, glow: 0.8,
      alpha: keys([0, 0], [0.15, 0.8], [1, 0]),
      p: { radius: ramp(0.2 / ROOM, 0.86 / ROOM, ease.outCubic), width: ramp(0.14 / ROOM, 0.03 / ROOM, ease.out) },
    });
    if (soft) {
      fx.shape(glow, {
        name: 'glow', loop: false, dur: 0.9, pos: [0, 0.8 * rise], size: [1.1 * R + 0.3, 1.4 * rise], color: 'good', color2: hot, glow: 1,
        alpha: keys([0, 0], [0.22, 0.4], [1, 0]), p: { power: 1.6 },
      });
    }
    fx.sprites({
      name: 'motes', loop: false, sprite: 'mote', count: 12 * n, emit: 0.15, life: [0.7, 1.1],
      from: { shape: 'box', w: 2 * R, h: 0.4 * R }, dir: UP, spread: 1.2, speed: [1.2 * rise, 2.2 * rise], drag: 2.2,
      size: [0.06, 0.1], sizeOver: bump(0.2), alphaOver: fade(0.1, 0.5), color: lightToGreen, glow: 1,
    });
    fx.sprites({
      name: 'crosses', loop: false, sprite: 'cross', at: 0.05, count: 4 * n, emit: 0.1, life: [0.8, 1.1],
      from: { shape: 'box', w: R, h: 0.3 * R }, dir: UP, spread: 0.8, speed: [1.4 * rise, 2 * rise], drag: 2,
      size: [0.12 * plus, 0.17 * plus], sizeOver: bump(0.2), rot: [-0.15, 0.15], alphaOver: fade(0.1, 0.45), color: lightToGreen, glow: 1,
    });
    fx.light({ name: 'light', loop: false, dur: 0.9, pos: [0, 0.8], color: 'good', intensity: keys([0, 0], [0.22, 1.2], [1, 0]), radius: 3 * R + 1.5 });

    // ---- the ending: the circle draws itself in (its `close` above) while a last lift of light rises off it
    if (soft) {
      fx.shape(glow, {
        name: 'glow', when: 'stop', dur: 0.8 * RELEASE, pos: (u) => [0, 0.7 + 1.2 * rise * ease.outCubic(u)], size: [0.6 * R + 0.2, 0.9], color: 'good', color2: hot,
        glow: 1, alpha: (u) => 0.35 * bump(0.2)(u), p: { power: 1.6 },
      });
    }
    // The last lift: quick, from the middle of the circle, and over while the circle is still there, so nothing is
    // left alone at the end (a lone mote is a single stray block in pixel themes). Staggered and from a deep box, so
    // it never starts as one flat band. They only shrink away, keeping full alpha: pixel themes turn a half-faded
    // mark into a checker, and a slow shrink leaves toon a speck of ink outline, so the shrink is late and quick.
    const shrinkAway = keys([0, 1], [0.7, 0.9], [1, 0]);
    fx.sprites({
      name: 'motes', when: 'stop', sprite: 'mote', count: 10 * n, emit: 0.12, life: [0.2, 0.26],
      from: { shape: 'box', w: 1.2 * R, h: 0.6 * R, at: [0, 0.1 * R] }, dir: UP, spread: 0.3, speed: [3.4 * rise, 5 * rise], drag: 1,
      size: [0.06, 0.1], sizeOver: shrinkAway, alphaOver: fade(0.05, 0), color: lightToGreen, glow: 1,
    });
    fx.sprites({
      name: 'crosses', when: 'stop', sprite: 'cross', count: 5 * n, emit: 0.1, life: [0.24, 0.3],
      from: { shape: 'box', w: 0.8 * R, h: 0.4 * R }, dir: UP, spread: 0.25, speed: [3.4 * rise, 4.4 * rise], drag: 1,
      size: [0.1 * plus, 0.15 * plus], sizeOver: shrinkAway, rot: [-0.12, 0.12], alphaOver: fade(0.05, 0), color: lightToGreen, glow: 1,
    });

    fx.sound('heal');
    // A soft chime as the last light lifts off, quieter than the opening chord.
    fx.sound('sparkle', { when: 'stop', volume: 0.4 });
  },
});
