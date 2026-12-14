// A lightning bolt: one jagged channel with short forks, drawn by a single fragment program so every part shares
// one random shape (each shape layer gets its own SEED, so a second layer could not line up with this one).
import { defineShape } from '../core/define.ts';

/**
 * A jagged lightning channel from (0, 0) up to about (lean, len) in effect units, with up to three forks.
 * Place the quad at [0, mid] with size [hw, hh] and pass the same hw, hh, mid and len as parameters; leave about
 * `halo` units of quad below the strike point so the glow there is not cut off.
 * Big kinks are fixed for the play (SEED); fine kinks are re-randomised `crackle` times a second until `settle`
 * seconds, then hold. `reach` 0..1 lights the channel from the top down (the leader). `grow` 0..1 extends the
 * forks and `fade` 0..1 dims them. c0 is the hot core, c1 the body and near glow, c2 the rim, the outer glow and the
 * cooled afterglow (`cool` 0..1).
 */
export const bolt = defineShape({
  name: 'bolt',
  about: 'A jagged lightning channel climbing from the bottom centre of its quad, with forks, crackle, a top-down leader and cooling.',
  params: {
    hw: 3, hh: 3.25, mid: 2.15, len: 5, width: 0.11, jag: 0.34, lean: 0.3, crackle: 22, settle: 0.3,
    reach: 1, halo: 0.8, glow: 1, forks: 2, grow: 1, fade: 1, cool: 0,
  },
  glsl: `// Straight lines between random values in -1..1, so the channel kinks instead of curving.
float boltKink(float x, float s) {
  float i = floor(x);
  return mix(hash21(vec2(i, s)), hash21(vec2(i + 1.0, s)), x - i) * 2.0 - 1.0;
}
// Sideways offset of a channel at t (0 where it starts, 1 at its far end). Big kinks every 1/6, fine kinks every
// 1/18, pinned to 0 at the start: all its corners sit on multiples of 1/18.
float boltPath(float t, float jag, float lean, float s1, float s2) {
  return min(1.0, t * 18.0) * jag * (boltKink(t * 6.0, s1) + 0.38 * boltKink(t * 18.0, s2)) + lean * t;
}
float boltSeg(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0));
}
// Distance from p to a channel leaving the origin along +y for len units; t is where along it p is.
// x: to the straight pieces around p's height, exact near the line, for the body. y: to the big kinks only, a
// smooth outline of the same channel, for the soft glow that reaches further than the small pieces nearby.
vec2 boltDist(vec2 p, float len, float jag, float lean, float s1, float s2, out float t) {
  t = clamp(p.y / len, 0.0, 1.0);
  float fine = floor(t * 18.0);
  float big = floor(t * 6.0);
  vec2 d = vec2(1e3);
  vec2 fa = vec2(0.0), ba = vec2(0.0);
  for (int j = -1; j <= 2; j++) {
    float tf = clamp((fine + float(j)) / 18.0, 0.0, 1.0);
    float tb = clamp((big + float(j)) / 6.0, 0.0, 1.0);
    vec2 fb = vec2(boltPath(tf, jag, lean, s1, s2), tf * len);
    vec2 bb = vec2(min(1.0, tb * 18.0) * jag * boltKink(tb * 6.0, s1) + lean * tb, tb * len);
    if (j > -1) d = min(d, vec2(boltSeg(p, fa, fb), boltSeg(p, ba, bb)));
    fa = fb;
    ba = bb;
  }
  return d;
}
vec4 shape(vec2 uv) {
  vec2 p = vec2(uv.x * p_hw, uv.y * p_hh + p_mid);
  // Seeds stay small: hash21 multiplies by hundreds, and large floats would lose the fraction it relies on.
  float s1 = 3.0 + SEED * 97.0;
  float s2 = s1 + 17.0 + 5.0 * floor(min(T, p_settle) * p_crackle);
  // Sharpen the theme's edge softness so a line this thin keeps a body.
  const float K = 4.0;

  // The main channel. The leader lights it from the top down; the top end fades into the sky.
  float t;
  vec2 dd = boltDist(p, p_len, p_jag, p_lean, s1, s2, t);
  float d = dd.x;
  float w = p_width * mix(1.0, 0.5, t);
  float lit = p_reach >= 1.0 ? 1.0 : smoothstep(0.96 - p_reach, 1.01 - p_reach, t);
  float shade = lit * (1.0 - smoothstep(0.88, 1.0, t));
  float body = fill((d - w) * K) * shade;
  float inner = fill((d - w * 0.7) * K) * shade;
  float core = fill((d - w * 0.35) * K) * shade;
  float rim = d - w + (1.0 - step(0.02, shade)) * 9.0;
  // The glow reaches p_halo units to the sides, so its top fades over at least 0.6 of that: on a short bolt the
  // channel's own fade (the top 12%) would end the wide glow in a flat horizontal edge.
  float glowTop = max(0.12, 0.6 * p_halo / max(p_len, 1e-3));
  float glowA = halo(max(dd.y - w, 0.0), p_halo) * lit * (1.0 - smoothstep(1.0 - glowTop, 1.0, t));

  // Forks leave the main channel at staggered heights, angling down and away on alternate sides.
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    // Forks past p_forks are switched off by a 0 or 1 factor, never by leaving the loop early: on Direct3D a loop
    // that is cut short loses its screen-space derivatives, and with them every soft edge drawn inside it.
    float live = fk < p_forks ? 1.0 : 0.0;
    float h0 = hash21(vec2(s1 + 3.0, fk * 7.0 + 1.0));
    float h1 = hash21(vec2(s1 + 11.0, fk * 7.0 + 2.0));
    float tb = 0.3 + 0.17 * fk + 0.12 * h0;
    vec2 root = vec2(boltPath(tb, p_jag, p_lean, s1, s2), tb * p_len);
    float side = mod(fk + floor(SEED * 2.0), 2.0) < 0.5 ? 1.0 : -1.0;
    float ang = side * (0.55 + 0.4 * h1);
    vec2 dir = vec2(sin(ang), -cos(ang));
    vec2 q = p - root;
    vec2 lq = vec2(dot(q, vec2(-dir.y, dir.x)), dot(q, dir));
    float flen = max(p_len * (0.2 + 0.12 * h1) * p_grow, 0.15);
    float tf;
    vec2 ddf = boltDist(lq, flen, p_jag * 0.4, 0.0, s1 + 40.0 + fk, s2 + 40.0 + fk, tf);
    float df = ddf.x;
    float wf = p_width * 0.8 * (1.0 - 0.6 * tf);
    float sf = live * smoothstep(0.0, 0.25, p_grow) * p_fade * clamp((p_reach - (1.0 - tb)) * 12.0, 0.0, 1.0)
      * (1.0 - 0.7 * smoothstep(0.7, 1.0, tf));
    body = max(body, fill((df - wf) * K) * sf);
    inner = max(inner, fill((df - wf * 0.7) * K) * sf);
    core = max(core, fill((df - wf * 0.35) * K) * sf);
    rim = min(rim, df - wf + (1.0 - step(0.02, sf)) * 9.0);
    glowA = max(glowA, halo(max(ddf.y - wf, 0.0), p_halo * 0.7) * sf * 0.8);
  }

  // Body: white-hot core, c1 around it and a c2 rim, with the theme's ink outline; cooling turns it to c2.
  float b = max(body, 1e-4);
  vec3 hot = mix(c2, mix(c1, c0, clamp(core / b, 0.0, 1.0)), clamp(inner / b, 0.0, 1.0));
  hot = mix(hot, mix(c2, c1, 0.35), p_cool);
  hot = inked(hot, rim * 0.6);
  // Around it: soft light in glowing themes, a flat translucent band in hard-edged ones.
  float soft = EDGE * glowA * p_glow;
  float band = (1.0 - EDGE) * 0.45 * p_glow * fill((rim - p_width * 1.1) * K);
  float outA = max(soft, band);
  vec3 outRgb = mix(c2, c1, clamp(glowA * 1.4 - p_cool, 0.0, 1.0));
  float a = body + outA * (1.0 - body);
  vec3 rgb = (hot * body + outRgb * outA * (1.0 - body)) / max(a, 1e-4);
  return vec4(rgb, a);
}`,
});
