// Aura shapes: circles that sit on the floor under a character. Use them with space: 'ground'.
import { defineShape } from '../core/define.ts';

/**
 * A healing circle: a soft rim, a faint pool inside it and a ring of small upright plus signs that turns by `turn`
 * marks every layer period, so a looping layer repeats seamlessly. In soft themes the rim has a hot centre line and a
 * glow; in hard-edged themes everything is flat colour with the theme's ink outline.
 */
export const healCircle = defineShape({
  name: 'heal-circle',
  about: 'A floor circle for healing and blessing auras: rim, inner pool and a slowly turning ring of plus signs.',
  params: { radius: 0.8, width: 0.07, fill: 0.2, marks: 10, inner: 0.62, mark: 0.07, turn: 1, bloom: 1 },
  glsl: `vec4 shape(vec2 uv) {
  float r = length(uv);
  float dRim = abs(r - p_radius) - p_width * 0.5;

  // Plus signs on an inner circle, kept upright, stepping one mark round per period.
  float cell = 6.2831853 / max(p_marks, 1.0);
  float spin = U * cell * p_turn;
  float k = floor((atan(uv.y, uv.x) - spin) / cell + 0.5);
  float ca = k * cell + spin;
  vec2 q = abs(uv - p_inner * vec2(cos(ca), sin(ca)));
  float dMark = min(max(q.x - p_mark, q.y - p_mark * 0.32), max(q.y - p_mark, q.x - p_mark * 0.32));

  // fill() softens over a fixed share of the quad, which would blur marks this small away in soft themes;
  // measuring the marks in their own size keeps their edge soft in proportion instead.
  float solid = max(fill(dRim), fill(dMark / max(p_mark * 1.5, 0.001)));
  // The glow tapers to nothing before the quad's edge, so a wide rim never has its glow cut into flat sides.
  float bloom = EDGE * p_bloom * 0.55 * halo(max(dRim, 0.0), p_width * 2.0 + 0.06) * (1.0 - smoothstep(0.9, 1.0, r));
  float rise = smoothstep(0.0, p_radius, r);
  float pool = p_fill * fill(r - p_radius) * mix(1.0, 0.2 + 0.8 * rise * rise, EDGE);
  float cover = max(solid, max(bloom, pool));

  // Only the rim takes the theme's ink: on marks this small an outline would leave nothing but ink.
  float hot = EDGE * (1.0 - clamp(abs(r - p_radius) / max(p_width * 0.5, 0.001), 0.0, 1.0));
  vec3 rim = inked(mix(c0, c1, hot * 0.75), dRim);
  vec3 solidRgb = mix(rim, c1, 1.0 - smoothstep(-0.01, 0.0, dMark - dRim));
  return vec4(mix(c0, solidRgb, clamp(solid / max(cover, 0.0001), 0.0, 1.0)), cover);
}`,
});
