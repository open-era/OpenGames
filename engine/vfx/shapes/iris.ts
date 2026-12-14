// The iris wipe's screen shapes (transition.iris): the cover and its rim, one shape each so each is its own part with
// its own colours. uv is -1..1 across the whole screen; (uv - ANCHOR) * vec2(ASPECT, 1.0) gives round, effect-centred
// coordinates, in which the screen is 2 high.
import { defineShape } from '../core/define.ts';

/**
 * The radius of the hole at round point q: `open` 1 reaches the screen's far corner, 0 is shut. The wavy edge is seven
 * slow scallops that turn as it moves. Their depth fades in as the circle leaves the far corner and out as it reaches
 * it again, so an open iris is a whole circle at the corner: the first and last frames draw nothing even in a trough.
 */
const RADIUS = `float irisR(vec2 q) {
  float reach = length(vec2(ASPECT, 1.0) * (1.0 + abs(ANCHOR)));
  float r = p_open * reach;
  float wave = p_wave * (1.0 - smoothstep(0.8, 1.0, p_open));
  // Skipped at 0, where atan at the very centre is not needed.
  if (wave > 0.0) r *= 1.0 + wave * sin(atan(q.y, q.x + 1e-5) * 7.0 + T * 1.5 + PLAY * 6.2831853);
  return r;
}
`;

/**
 * The cover: everything outside the hole. Its colour is the theme's dark ink tinted toward c2 (the effect's deep
 * colour) by `tint`. Paint it with color 'gold', color2 'primary', color3 'secondary': a recolour (one colour, a list
 * or colour stops, on the whole effect or on this part) gives every main role the same colour, so when gold and primary
 * match the cover is drawn in that colour outright. Set `px` to the theme's art pixel size (fx.look.theme.pixel):
 * pixel themes then decide each art pixel whole, at its centre.
 */
export const irisCover = defineShape({
  name: 'iris-cover',
  about: 'The cover of an iris wipe: everything outside a closing circle, in dark ink tinted toward c2, or in c1 outright when the effect or this part is recoloured. Animate open from 1 to 0 to cover the screen.',
  params: { open: 1, px: 0, soft: 1, wave: 0, tint: 0 },
  glsl: `${RADIUS}
vec4 shape(vec2 uv) {
  vec2 q = (uv - ANCHOR) * vec2(ASPECT, 1.0);
  float d = irisR(q) - length(q);
  // The soft edge narrows as the hole closes, and a closed iris covers everything: a soft edge around a hole of
  // radius 0 would otherwise leave a see-through spot at the centre for as long as the screen is meant to be covered.
  float cover = fillw(d, 0.5 * min(1.0, p_open * 6.0) * p_soft);
  // Pixel themes hand every fragment of an art pixel the same uv (its centre), but fwidth of that snapped uv jumps
  // between 0 and a whole art pixel from one 2x2 fragment group to the next, so a soft edge would split art pixels.
  // There, decide each art pixel whole: in or out at its centre.
  cover = mix(cover, step(d, 0.0), step(0.5, p_px));
  if (p_open <= 0.001) cover = 1.0;
  vec3 colour = distance(c0, c1) < 0.004 ? c1 : mix(INK, c2, p_tint);
  return vec4(colour, cover);
}`,
});

/**
 * The rim: a ring of c1 round the hole. `rim` is its width as a share of the screen height at the effect's own size,
 * where one effect unit is 1/`units` of half the screen, and UNIT (the play's scale times this part's size) makes it
 * grow and shrink with both. Paint it with color 'accent', color2 'primary', color3 'secondary'. When the whole effect
 * is recoloured the cover takes the main colour, so the rim, to stay visible, is drawn in the second colour on the
 * cover's side and the highlight (c0) on the hole's side: pass `whole` 1 with the whole effect's main colour in
 * `mr`, `mg`, `mb`. A rim recoloured on its own (its c1 is not that main colour) is drawn in its own colour, c1.
 */
export const irisRim = defineShape({
  name: 'iris-rim',
  about: 'The rim of an iris wipe: a ring of c1 round a closing circle whose width follows the play\'s scale and the part\'s size; two-toned in c2 and c0 when the whole effect is recoloured. Animate open from 1 to 0 with the cover.',
  params: { open: 1, rim: 0.02, units: 4, px: 0, wave: 0, whole: 0, mr: 0, mg: 0, mb: 0 },
  glsl: `${RADIUS}
vec4 shape(vec2 uv) {
  vec2 q = (uv - ANCHOR) * vec2(ASPECT, 1.0);
  float r = irisR(q);
  float d = r - length(q);
  float w = p_rim * (UNIT > 0.0 ? UNIT * p_units : 1.0);
  float hard = step(0.5, p_px);
  float rim = mix(stroke(d, w), step(abs(d), w), hard);
  // The rim shows only once the circle is well inside the screen corner it is passing, so the first and last
  // frames, where the circle only clips a corner, do not leave specks of rim there. Pixel themes switch it on
  // whole rather than fading it, since a half-faded rim on solid art pixels is a muddy third colour. The fade-in
  // stretch is held to that of a thin rim, so a wide rim does not spend the whole move half see-through.
  vec2 corner = vec2(ASPECT * (q.x < 0.0 ? 1.0 + ANCHOR.x : 1.0 - ANCHOR.x), q.y < 0.0 ? 1.0 + ANCHOR.y : 1.0 - ANCHOR.y);
  float inside = length(corner) - r;
  rim *= mix(smoothstep(w, w + 3.0 * min(w, 0.035), inside), step(w * 2.5, inside), hard) * step(0.001, p_open);
  bool whole = p_whole > 0.5 && distance(c1, vec3(p_mr, p_mg, p_mb)) < 0.004;
  float aa = max(fwidth(d), 0.0001);
  float hole = mix(smoothstep(-aa, aa, d), step(0.0, d), hard);
  vec3 colour = whole ? mix(c2, c0, hole) : c1;
  return vec4(colour, rim);
}`,
});
