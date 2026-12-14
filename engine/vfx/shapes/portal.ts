// A standing portal, drawn as two shapes that share one spiral: `portalWell` is the body (paint: a swirling disc
// that darkens into its centre, drawn with little or no glow so the dark actually darkens), and `portalGlow` is
// its light (bright arm crests, the rim, the halo, the ring round the hole, drawn with glow). Give both layers the
// same spiral parameters so the light sits on the paint.
//
// The swirl turns by `spin` whole turns per layer period, read from U. It never reads T (which keeps counting
// across periods) or SEED (which changes every period of a looping layer). So the loop is seamless when
// spin is a whole number: the arms alone only need arms * spin to be whole, but the swirl texture in the well
// needs spin itself to be whole.
import { defineShape } from '../core/define.ts';

/** Spiral parameters both portal shapes read. Defaults suit a three-armed portal turning once per period. */
const SPIRAL = {
  /** Disc edge as a fraction of the quad half-size; leave room outside for the glow. */
  radius: 0.82,
  /** Dark centre, as a fraction of the disc radius. */
  hole: 0.3,
  /** Spiral arms. Rounded to a whole number. */
  arms: 3,
  /** How tightly the arms wind. Its sign against spin's sets the flow: opposite signs flow inward. */
  twist: -5,
  /** Turns per layer period, read from U. Whole numbers keep a loop seamless. */
  spin: 1,
  /**
   * Extra turn offset, in turns. Animate it for an intro; in a looping layer keep it a whole number (1 draws exactly
   * like 0, and gives a `close.p` curve something to scale into a spin-up).
   */
  turn: 0,
  /** Constant per-play angle, in turns. */
  phase: 0,
};

// Shared GLSL: polar coordinates of the spiral, and the arm wave (1 on an arm's centre line, 0 between arms).
const SPIRAL_GLSL = `
struct PortalSpiral { float len; float r; float ang; float arms; float rot; float wave; };
PortalSpiral portalSpiral(vec2 uv) {
  PortalSpiral s;
  s.len = length(uv);
  s.r = s.len / p_radius;
  s.ang = atan(uv.y, uv.x);
  s.arms = max(1.0, floor(p_arms + 0.5));
  s.rot = 6.2831853 * (p_spin * U + p_turn + p_phase);
  s.wave = 0.5 + 0.5 * cos(s.arms * (s.ang - s.rot) + p_twist * log(max(s.r, 0.03)));
  return s;
}`;

export const portalWell = defineShape({
  name: 'portal-well',
  about:
    'The body of a portal: a disc of c1 with spiral arms of c0, darkening into a c2 centre, with a swirl texture that ' +
    'turns with the arms. Draw with little glow so the centre darkens what is behind it; put portalGlow on top.',
  params: {
    ...SPIRAL,
    /** Opacity of the body, 0..1. Keep it 1 for pixel themes: their dithering turns anything less into holes. */
    depth: 1,
  },
  glsl: `${SPIRAL_GLSL}
vec4 shape(vec2 uv) {
  PortalSpiral s = portalSpiral(uv);
  float d = s.len - p_radius;
  // The arms, as a region with a real edge: crisp on flat themes, soft on glowing ones.
  float inArms = smoothstep(p_hole * 0.7, p_hole * 1.7, s.r);
  float armA = fill((0.58 - s.wave) * 0.35) * inArms;
  // A swirl texture in a frame that winds and turns with the arms. Whole turns of spin bring it back exactly.
  float wind = s.rot - p_twist * log(max(s.r, 0.03)) / s.arms;
  float n = fbm(rot2(wind) * uv * 2.6 + 3.7);
  vec3 base = mix(c2, c1, smoothstep(p_hole * 0.5, 1.0, s.r));
  vec3 col = mix(base, c0, armA * 0.8);
  col *= 0.78 + 0.44 * n * inArms;
  // The centre sinks to c2 whatever the arms do.
  col = mix(c2, col, smoothstep(p_hole * 0.45, p_hole * 1.05, s.r));
  return vec4(inked(col, d), p_depth * fill(d));
}`,
});

export const portalGlow = defineShape({
  name: 'portal-glow',
  about:
    'The light of a portal: bright c0 crests along the spiral arms, a c1 rim that brightens where the arms meet it, ' +
    'a soft halo outside, and a thin ring round the dark centre. Draw with glow, over portalWell with the same spiral.',
  params: {
    ...SPIRAL,
    /** Rim band width, in quad half-size units. */
    rim: 0.05,
    /** Brightness of the arm crests. */
    crest: 1,
    /** Strength of the thin ring round the dark centre. */
    ring: 1,
    /**
     * Strength of the rim band and the halo outside it. Draw the shape twice, once with band 0 and once with crest and
     * ring 0, to give the rim a layer (and a part name) of its own.
     */
    band: 1,
  },
  glsl: `${SPIRAL_GLSL}
// Straight-alpha "top over under".
vec4 portalOver(vec4 top, vec4 under) {
  float a = top.a + under.a * (1.0 - top.a);
  vec3 c = (top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 1e-4);
  return vec4(c, a);
}
vec4 shape(vec2 uv) {
  PortalSpiral s = portalSpiral(uv);
  float d = s.len - p_radius;
  float rimW = p_rim;

  // Soft halo outside the rim, only on glowing themes. (halo(max(d, 0.0), r) alone is 1 everywhere inside the
  // disc, so it is cut to the outside.)
  vec4 col = vec4(c0, p_band * EDGE * 0.45 * halo(max(d, 0.0), 0.22) * smoothstep(-0.04, 0.0, d));

  // Crests along the arm centre lines, fading into the hole and before the rim.
  float reach = smoothstep(p_hole * 0.8, p_hole * 1.9, s.r) * (1.0 - smoothstep(0.82, 0.98, s.r));
  float crestA = max(fill((0.86 - s.wave) * 0.3), EDGE * 0.8 * pow(s.wave, 6.0)) * reach * p_crest;
  col = portalOver(vec4(mix(c0, c1, 0.4 * s.wave), clamp(crestA, 0.0, 1.0)), col);

  // A thin bright ring where the arms fall into the dark centre.
  float holeD = s.len - p_hole * p_radius;
  float holeA = max(stroke(holeD, 0.022), EDGE * 0.6 * halo(abs(holeD), 0.07)) * 0.7 * p_ring;
  col = portalOver(vec4(c0, holeA), col);

  // The rim: a band just inside the edge, hottest where an arm meets it.
  float dRim = abs(d + rimW) - rimW;
  float meet = 0.5 + 0.5 * cos(s.arms * (s.ang - s.rot));
  float rimA = max(fill(dRim), EDGE * halo(max(dRim, 0.0), 0.1)) * p_band;
  float hot = max(stroke(d + rimW, rimW * 0.45), EDGE * halo(abs(d + rimW), rimW * 1.6));
  col = portalOver(vec4(mix(c0, c1, clamp(hot * (0.55 + 0.45 * meet), 0.0, 1.0)), rimA), col);

  return vec4(inked(col.rgb, d), col.a);
}`,
});
