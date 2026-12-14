// A shield bubble: a see-through sphere with a bright rim, a hexagon lattice that turns with the sphere, a band
// of light that sweeps across it, a glint that runs round the rim and a slow shimmer.
//
// Every animated term reads U (layer time 0..1) and repeats a whole number of times per layer period. It never
// reads T (which keeps counting across periods) or SEED (which changes every period of a looping layer), so a
// sustained or looping effect shows no jump at the seam. Pass per-play variety in as a constant parameter.
import { defineShape } from '../core/define.ts';

export const shieldBubble = defineShape({
  name: 'shield-bubble',
  about:
    'A see-through sphere: c0 tint and hexagons, c1 bright rim and highlight, c2 deeper outer edge. The middle stays ' +
    'nearly clear. radius is the sphere as a fraction of the quad half-size; leave room outside it for the glow.',
  params: {
    radius: 0.8,
    /** Rim band width, in quad half-size units. */
    rim: 0.04,
    /** Tint of the sphere, strongest at the edge (0 is clear). */
    tint: 0.3,
    /** Strength of the hexagon lattice. */
    pattern: 1,
    /** Hexagons across the face. Rounded to a whole number. */
    cells: 5,
    /** Hexagon line thickness multiplier. Pass the theme's chunk so hard-edged styles get lines that read. */
    line: 1,
    /** Cells the lattice turns per period. Rounded, so the loop stays seamless. */
    turn: 1,
    /** Passes of the band of light per period. Rounded. 0 is none. */
    sweep: 1,
    /** Brightness breathing and the rim glint, 0..1. */
    shimmer: 1,
    /** Constant per-play angle offset for the glint and band, in turns. */
    phase: 0,
    /**
     * 1 draws with no see-through paint, for themes that have none (pass 1 where fx.look.solid > 0): no tint, and
     * the lattice, rim, outer line and highlight are opaque. The pattern's strength and the edge gradient then set
     * the lattice lines' width instead of their alpha, and the band, shimmer and glint only change colours.
     * 0 is the soft see-through bubble.
     */
    solid: 0,
    /** Size of the highlight, 0..1. 0 is none. */
    spec: 1,
    /** 1 is the bubble's own colours; toward 0 every colour turns to c1, a white-hot flash. Ink stays ink. */
    tone: 1,
  },
  glsl: `
// Hexagon lattice, pointy top, flat-to-flat width 1, repeating every 1 along x. x: distance from the point to its
// cell's edge (0 on the edge, 0.5 at the centre).
float shieldHex(vec2 p) {
  const vec2 r = vec2(1.0, 1.7320508);
  vec2 a = mod(p, r) - r * 0.5;
  vec2 b = mod(p - r * 0.5, r) - r * 0.5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b;
  vec2 q = abs(g);
  return 0.5 - max(dot(q, vec2(0.5, 0.8660254)), q.x);
}
// Straight-alpha "top over under".
vec4 shieldOver(vec4 top, vec4 under) {
  float a = top.a + under.a * (1.0 - top.a);
  vec3 c = (top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 1e-4);
  return vec4(c, a);
}
vec4 shape(vec2 uv) {
  const float TURN = 6.2831853;
  float S = clamp(p_solid, 0.0, 1.0);                  // 1: no see-through paint (see the solid input)
  float R = p_radius;
  float len = length(uv);
  float d = len - R;                                   // signed distance to the outer edge, negative inside
  vec2 s = uv / R;                                     // unit sphere coordinates
  float r2 = min(dot(s, s), 1.0);
  float z = sqrt(1.0 - r2);
  float edge = 1.0 - z;                                // 0 facing the viewer, 1 at the rim
  float body = fill(d);
  // One pixel in uv units: an art pixel in pixel themes, a screen pixel elsewhere. Solid parts are cut, not drawn,
  // once they would be thinner than about a pixel: thinner, they break into dots or turn into a faint hairline.
  float px = max(PIXEL, 0.7071 * length(fwidth(uv)));
  float shim = 0.5 + 0.5 * cos(TURN * U);              // one slow breath per period
  float breath = 1.0 - 0.25 * p_shimmer * shim * (1.0 - S);

  // The lattice lives on the sphere: globe coordinates of the surface point, axis tipped a little toward us.
  vec3 n = vec3(len > R ? s / max(length(s), 1e-4) : s, z);
  n.yz = rot2(0.28) * n.yz;
  float cells = max(2.0, floor(p_cells + 0.5));
  vec2 g = vec2(atan(n.x, n.z), asin(clamp(n.y, -1.0, 1.0))) * (cells * 2.0 / TURN);
  g.x += U * floor(p_turn + 0.5);
  float hexD = shieldHex(g) * (TURN / (cells * 2.0)) * R;    // to the nearest cell edge, in uv units
  // Lines about 2 px wide at game scale. fill() alone softens them away on glowing themes, so add a halo.
  float lw = (0.012 + 0.006 * p_pattern) * p_line;
  float lines = max(stroke(hexD, lw), EDGE * 0.8 * halo(hexD, lw * 2.5));
  // Solid: the pattern's strength and the nearness of the edge set the width, never under about a pixel, and in
  // pixel themes never under one and a half art pixels (a one-pixel curve breaks into dots on its diagonals).
  // A pattern weaker than 0.15 draws no lines.
  float lwS = 0.01 * p_line * p_pattern * (0.5 + edge);
  float wS = max(lwS, max(0.6 * px, 0.75 * PIXEL));
  // A crisp edge about a pixel wide: stroke()'s soft edge leaves a line this thin half see-through on toon themes.
  float aaS = 0.5 * fwidth(hexD) + 1e-5;
  float linesS = (PIXEL > 0.0 ? stroke(hexD, wS) : 1.0 - smoothstep(wS - aaS, wS + aaS, abs(hexD))) * step(0.15, p_pattern);

  // A band of light that crosses the sphere bottom-left to top-right, a whole number of times per period.
  float passes = floor(p_sweep + 0.5);
  float along = dot(s, vec2(0.5547, 0.8321));
  float bandAt = mix(-1.45, 1.45, fract(U * max(passes, 1.0) + p_phase));
  float band = passes > 0.5 ? 1.0 - smoothstep(0.0, 0.42, abs(along - bandAt)) : 0.0;

  // A glint that runs once round the rim each period, only on the rim itself. On hard-edged themes it stops at
  // the edge (past d = 0, inked() would turn it into an ink smudge); fill(d) cannot be the mask, because on soft
  // themes its coverage is already low on the rim.
  float rimW = p_rim;
  float ang = atan(s.y, s.x);
  float inside = mix(1.0 - smoothstep(-0.01, 0.0, d), 1.0, EDGE);
  float glint = p_shimmer * pow(max(0.0, cos(ang - TURN * (U + p_phase))), 24.0) * halo(abs(d + rimW), rimW * 3.0) * inside;

  // Interior tint: nearly clear in the middle, thicker toward the edge, like looking through a soap film.
  // The middle stays under 0.04 alpha, which pixel themes' dithering drops entirely, so it reads as clear there too.
  float tintA = (1.0 - S) * body * p_tint * (0.08 + 0.92 * edge * edge) * (0.8 + 0.2 * shim * p_shimmer + 0.4 * band);
  vec4 col = vec4(c0, tintA);

  // Hexagons: faint in the middle, clearer toward the edge, lit up where the band passes. Fades out at the very
  // edge, where the cells would crowd into a smear.
  float patA = body * lines * p_pattern * (0.2 + 0.6 * edge + 0.75 * band) * breath * smoothstep(0.995, 0.9, sqrt(r2));
  // Solid: opaque lines, cut off before the edge; the band lights them in colour only.
  patA = mix(patA, body * linesS * step(sqrt(r2), 0.93), S);
  // Solid lines are a little deeper (toward c2), so they read on a light background; the band lights them to c1.
  vec3 patC = mix(mix(c0, c1, 0.35 * band), mix(mix(c0, c2, 0.35), c1, 0.7 * band), S);
  col = shieldOver(vec4(patC, clamp(patA, 0.0, 1.0)), col);

  // Rim: a band just inside the edge, c0 with a hot c1 line in it, and a soft light round it on glowing themes.
  float dRim = abs(d + rimW) - rimW;
  // The solid band stays fully opaque (a dithered rim breaks up on pixel themes); the shimmer moves its colour.
  // A rim thinned to nothing is gone (in pixel themes fill() and stroke() would keep a one-pixel line); a solid
  // one is gone once its band would be thinner than a pixel.
  float rimOn = step(mix(1e-4, 0.75 * px, S), rimW);
  float rimA = max(fill(dRim), (1.0 - S) * EDGE * halo(max(dRim, 0.0), 0.1) * (0.8 + 0.2 * shim * p_shimmer)) * rimOn;
  // In pixel themes the hot line is one and a half art pixels at least: a one-pixel curve breaks into dots.
  float hot = max(stroke(d + rimW, max(rimW * 0.4, 0.75 * PIXEL)), EDGE * halo(abs(d + rimW), rimW * 1.5));
  vec3 rimC = mix(c0, c1, clamp(hot * (0.6 + 0.3 * shim * p_shimmer) + glint, 0.0, 1.0));
  col = shieldOver(vec4(rimC, clamp(rimA + glint * (1.0 - S), 0.0, 1.0)), col);

  // The rim's outer edge in the deeper c2, so the bubble keeps an edge on a light background. It sits inside the
  // edge: anything outside d = 0 is turned to ink by inked() on outlined themes, and would thicken the outline.
  float dOut = d + rimW * 0.25;
  // Solid, in pixel themes: one and a half art pixels at least, so the edge is an unbroken ring at any size.
  float outW = max(rimW * 0.25, 0.75 * PIXEL * S);
  float outA = max(stroke(dOut, outW), (1.0 - S) * EDGE * 0.4 * halo(abs(dOut), 0.06)) * mix(0.8, 1.0, S) * rimOn;
  col = shieldOver(vec4(c2, outA), col);

  // The bubble highlight, upper left, breathing with the shimmer (solid: opaque, steady). spec scales it.
  float sp = max(p_spec, 1e-3);
  vec2 h = rot2(0.75) * (s - vec2(-0.42, 0.46));
  float dSpec = (length(h / (vec2(0.26, 0.11) * sp)) - 1.0) * 0.1 * sp;
  float specA = max(fill(dSpec), (1.0 - S) * EDGE * 0.5 * halo(max(dSpec, 0.0), 0.08)) * mix(0.75 + 0.25 * shim * p_shimmer, 1.0, S);
  float dDot = length(s - vec2(-0.12, 0.66)) * R - 0.04 * sp;
  // A solid highlight is gone once its oval would be under a pixel across (or at 15% of its size).
  specA = max(specA, fill(dDot) * mix(0.8, 1.0, S)) * step(mix(1e-3, max(0.15, 6.0 * px), S), p_spec);
  col = shieldOver(vec4(c1, specA * mix(0.85, 1.0, S)), col);

  // A thin rim keeps its colour: the ink outline is held to under a third of the rim's band (at the default rim it
  // is narrower than that already), so a thinning rim does not turn into a dark ring.
  float inkD = d * max(1.0, 0.06 / max(rimW, 1e-4));
  return vec4(inked(mix(c1, col.rgb, clamp(p_tone, 0.0, 1.0)), inkD), col.a);
}`,
});
