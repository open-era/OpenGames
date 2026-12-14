// The faint hull line of signature.gravity-of-sparks in flat themes.
import { defineShape } from '../core/define.ts';

/**
 * A thin circle line in c0 darkened toward the theme's ink by `dim`: a faint outline that still follows the effect's
 * colours. No ink outline of its own, so a thin line keeps its colour in themes that ink every edge. radius and width
 * are fractions of the quad's half-size.
 */
export const hullLine = defineShape({
  name: 'hull-line',
  about: 'A thin circle line in c0 pushed toward the theme\'s ink by dim: a faint outline that keeps the effect\'s colour.',
  params: { radius: 0.7, width: 0.05, dim: 0.65 },
  glsl: `vec4 shape(vec2 uv) {
  float d = abs(length(uv) - p_radius) - p_width * 0.5;
  return vec4(mix(c0, INK, p_dim), fill(d));
}`,
});
