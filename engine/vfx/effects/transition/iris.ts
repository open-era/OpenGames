import { defineEffect, ease } from '../../core/index.ts';
import type { Fx } from '../../core/index.ts';
import { irisCover, irisRim } from '../../shapes/iris.ts';

type Param = 'hold' | 'closing' | 'snap' | 'peek' | 'rim' | 'soft' | 'wave' | 'tint';

const EXTENT = 4;
/**
 * The rim's width (the `rim` parameter) is a share of the screen height when this many effect units fill half of it:
 * the framing of the effect's own previews, which show its extent with an 8% margin.
 */
const UNITS = EXTENT * 1.08;

/**
 * The transition. The screen is covered from share `a` to share `b` of the duration, and 'covered' fires halfway
 * through that stretch. `calm` is the reduced-motion version: the same coverage over time as a plain fade, with no
 * moving edge.
 *
 * Colours. In the theme's own colours the cover is the theme's dark ink tinted a quarter of the way (`tint`) toward
 * the effect's deep colour (`secondary`), and the rim is the main colour (`primary`); `tint` 0 is the plain ink (the
 * `classic` variant). A recolour lands on the cover outright, because the cover is the transition's substance: the
 * cover is drawn in the main colour, whether the whole effect or only its `cover` part is recoloured, so asking for
 * white gives a white screen. When the whole effect is recoloured the rim, which would otherwise vanish into a cover
 * of its own colour, is drawn in the second colour on the cover's side and the highlight (the third) on the hole's
 * side. A rim recoloured as a part is drawn in that colour.
 */
function transition(fx: Fx<Param>, calm: boolean): void {
  const { hold, closing, snap, peek } = fx.p;
  const a = (1 - hold) * closing;
  const b = a + hold;
  /** Ease in and out; `snap` 2 is the plain quadratic. */
  const move = snap === 2 ? ease.inOut : (x: number): number => (x < 0.5 ? 0.5 * (2 * x) ** snap : 1 - 0.5 * (2 * (1 - x)) ** snap);
  // With a peek the circle closes to a small hole, holds there a moment, then shuts (and opens the same way). How much
  // of the move the pause takes grows with the peek up to 0.1, so a peek near 0 is close to no pause at all.
  const s = Math.min(1, peek / 0.1);
  const t1 = 1 - 0.55 * s;
  const t2 = t1 + 0.25 * s;
  /** Closing, x from 0 to 1: how much of the screen still shows. */
  const shut = (x: number): number => (s === 0 ? 1 - move(x)
    : x <= t1 ? 1 - (1 - peek) * move(x / t1) : x <= t2 ? peek : peek * (1 - move((x - t2) / (1 - t2))));
  /** Opening, x from 0 to 1. */
  const reveal = (x: number): number => (s === 0 ? move(x) : shut(1 - x));
  /** How much of the screen still shows: 1 open, 0 covered. */
  const open = (u: number): number => (u < a ? shut(u / a) : u > b ? reveal((u - b) / (1 - b)) : 0);
  // The cover tells a recolour by its main roles matching (gold and primary); see irisCover. The core reads a post's
  // third colour (color3) like a shape's, though PostSpec does not declare it yet, so it is passed in a spread.
  const coverLook = { color: 'gold', color2: 'primary', color3: 'secondary' } as const;
  const rimLook = { color: 'accent', color2: 'primary', color3: 'secondary' } as const;
  if (calm) {
    fx.post(irisCover, { name: 'cover', ...coverLook, alpha: (u) => 1 - open(u), p: { open: 0, tint: fx.p.tint } });
  } else {
    const px = fx.look.theme.pixel;
    fx.post(irisCover, { name: 'cover', anchored: true, ...coverLook, p: { open, px, soft: fx.p.soft, wave: fx.p.wave, tint: fx.p.tint } });
    // Whether the whole effect is recoloured, and its main colour, so the rim can tell that from a rim recoloured on
    // its own. The rim is a line: hard-edged themes need it thicker to read, as for any mark (fx.look.chunk).
    const main = fx.look.rgb.primary;
    const gold = fx.look.rgb.gold;
    const whole = Math.abs(main[0] - gold[0]) + Math.abs(main[1] - gold[1]) + Math.abs(main[2] - gold[2]) < 0.004 ? 1 : 0;
    fx.post(irisRim, {
      name: 'rim', anchored: true, ...rimLook,
      p: { open, rim: fx.p.rim * fx.look.chunk, units: UNITS, px, wave: fx.p.wave, whole, mr: main[0], mg: main[1], mb: main[2] },
    });
  }
  fx.signal('covered', fx.duration * (a + b) / 2);
  fx.sound('sweep');
  fx.sound('sweep', { at: fx.duration * b, pitch: 1.3 });
}

export default defineEffect({
  id: 'transition.iris',
  title: 'Iris wipe',
  category: 'transition',
  use: 'Change scene or level: a circle closes on the player, the game swaps the scene on the "covered" signal, and it opens again.',
  find: {
    en: ['screen transition', 'iris wipe', 'scene change', 'level transition', 'circle wipe', 'iris out'],
    zh: ['转场', '圆形转场', '场景切换', '关卡过渡', '黑幕'],
  },
  events: ['scene.change', 'level.complete', 'level.start', 'player.death'],
  timing: 'transition',
  duration: 1.2,
  extent: EXTENT,
  params: {
    hold: { default: 0.2, min: 0.05, max: 0.6, about: 'Share of the time the screen stays covered.' },
    closing: { default: 0.5, min: 0.2, max: 0.8, about: 'Share of the moving time spent closing rather than opening: low snaps shut and opens slowly, high closes slowly and snaps open.' },
    snap: { default: 2, min: 1, max: 5, about: 'How sharply the circle speeds up and slows down: 1 moves at an even pace, 5 lingers at the ends and rushes through the middle.' },
    peek: { default: 0, min: 0, max: 0.25, about: 'Size of a small hole the circle pauses at around the player before it shuts, and again as it opens, as a share of the screen: 0 for none.' },
    rim: { default: 0.02, min: 0.008, max: 0.05, about: 'Width of the coloured rim round the hole, as a share of the screen height at the effect\'s own size; it grows with scale and with the rim part\'s size.' },
    soft: { default: 1, min: 0, max: 4, about: 'Softness of the cover\'s edge in themes with soft edges: 0 is a crisp cut, 4 a wide feather. Flat themes keep a hard edge.' },
    wave: { default: 0, min: 0, max: 0.12, about: 'How wavy the hole\'s edge is: 0 a clean circle, higher a slowly turning scalloped ring.' },
    tint: { default: 0.25, min: 0, max: 1, about: 'How much the cover in the theme\'s own colours takes the effect\'s deep colour: 0 is the theme\'s plain dark ink, 1 the deep colour itself. A recolour of the effect or of its cover part colours the cover outright.' },
  },
  variants: {
    cartoon: { about: 'The cartoon ending: the circle stops on a small hole round the player for a beat before it shuts.', params: { peek: 0.16, snap: 3 } },
    defeat: { about: 'A slow, heavy wipe for a defeat: a deep red cover with a red rim that stays shut a little longer.', colors: ['#3a0006', '#ff3b30', '#ff3b30'], speed: 0.8, params: { hold: 0.35, snap: 3 } },
    quick: { about: 'A brisk wipe at almost twice the speed, for quick room changes.', speed: 1.8, params: { snap: 2.5 } },
    dream: { about: 'A dreamy wipe: a slowly turning wavy edge with a soft feather over a deep violet cover.', colors: ['#301f62', '#d9b8ff', '#d9b8ff'], params: { wave: 0.09, soft: 3, closing: 0.6, rim: 0.012 } },
    bold: { about: 'A bold comic-book wipe: a thick rim that snaps shut fast and opens slowly.', params: { rim: 0.045, snap: 4, closing: 0.35 } },
    classic: { about: 'The plain wipe to the theme\'s own dark ink, untinted by the effect\'s colour.', params: { tint: 0 } },
    whiteout: { about: 'A fade to white: a white cover with a soft edge and a pale gold rim, for a flash of light or a dream.', colors: ['#ffffff', '#ffd27a', '#ffffff'], params: { soft: 3 } },
  },
  source: 'transitions/iris-close',
  build(fx) {
    transition(fx, false);
  },
  // Reduced motion: a plain fade with the same timing, no moving edge.
  reduced(fx) {
    transition(fx, true);
  },
});
