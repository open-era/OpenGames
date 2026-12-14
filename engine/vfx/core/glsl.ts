// Shader sources shared by both renderers. Written once in GLSL ES 3.00; the two renderers differ only in
// a short header and in how the final colour is written, so the same effect looks the same in every host.
import type { ClipArea } from './frame.ts';
import type { Picture, ShapeDef } from './types.ts';

export type Target = 'gl2' | 'three';

/** Floats per mark: pos+shape, U+soft, V+param, rgba, additive+outline+rand+u. */
export const MARK_FLOATS = 20;
/** Floats per ribbon vertex: pos+additive, s+v+soft+spare, rgba. */
export const RIBBON_FLOATS = 12;

// Depth for hosts with a depth buffer (three.js). A camera-facing quad is a flat picture of something that has
// depth, so the scene would slice it wherever a surface passes through its plane. Three corrections, all to the
// depth each pixel is TESTED at; where it is drawn does not change:
//  1. every pixel is tested a little nearer the camera, as decals are, so a layer lying on the game's floor does
//     not flicker against it;
//  2. a camera-facing quad is tested as if it were its own half-size (times uPull.x) nearer, so a shield shows in
//     front of the character it surrounds;
//  3. when its effect stands on a floor (uPull.y), the part below that floor is tested as if it were painted on the
//     floor, so the floor does not cut the effect in half, while anything standing in front still hides it.
const PULL_VS = `uniform vec2 uPull; // x: own-size pull (0 for layers lying on the ground), y: 1 when the effect stands on a floor
out vec3 vfxWorld; out vec2 vfxZW; flat out vec3 vfxOwn;
#define VFX_PULL(world, size) vfxWorld = world; vfxZW = gl_Position.zw; vfxOwn = vec3(uPull.x * (size), projectionMatrix[2][2], projectionMatrix[2][3]);
`;
const PULL_FS = `uniform vec4 uFloor; // xyz: the ground's normal, w: height of the effect's floor along it
uniform vec2 uPull;
in vec3 vfxWorld; in vec2 vfxZW; flat in vec3 vfxOwn;
float vfxDepth() {
  vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 ray = isOrthographic ? -back : normalize(vfxWorld - cameraPosition);
  float pull = vfxOwn.x;
  if (uPull.y > 0.5) {
    float below = uFloor.w - dot(vfxWorld, uFloor.xyz);
    float steep = -dot(ray, uFloor.xyz);
    // Along the ray to where it meets the floor, as a distance in view depth. Below about 10 degrees the floor is
    // seen nearly edge-on and the distance runs away, so it is capped there.
    if (below > 0.0 && steep > 0.0) pull = max(pull, below / max(steep, 0.17) * dot(ray, -back));
  }
  pull += 0.003 * max(abs(vfxZW.y), 1.0);
  vec2 near = vfxZW + vfxOwn.yz * pull;
  return (near.y > 1e-6 ? clamp(near.x / near.y, -1.0, 1.0) : -1.0) * 0.5 + 0.5;
}
#define VFX_DEPTH gl_FragDepth = vfxDepth();
`;

// The projection's aspect (x scale over y scale), which the pixel themes use to measure marks in screen pixels. gl2 is
// given projection x view as one matrix, whose [1][1] and [0][0] carry the camera's turn as well (a camera pitched by
// p reads cos(p) too narrow, a quarter turn of yaw divides by zero). The lengths of its first two rows do not turn
// with the camera: for any unscaled camera they are the projection's own y and x scales, as three reads them.
const GL2_ASPECT = 'length(vec3(uViewProj[0][1], uViewProj[1][1], uViewProj[2][1])) / length(vec3(uViewProj[0][0], uViewProj[1][0], uViewProj[2][0]))';

/** `depth`: the three.js target also corrects the depth each pixel is tested at (see above). */
const header = (target: Target, stage: 'vs' | 'fs', depth = false): string => {
  if (target === 'gl2') {
    return `#version 300 es\nprecision highp float;\nprecision highp int;\n${
      stage === 'vs'
        ? `uniform mat4 uViewProj;\n#define VFX_VIEWPROJ uViewProj\n#define VFX_ASPECT (${GL2_ASPECT})\n#define VFX_PULL(world, size)\n`
        : 'out vec4 vfxFrag;\n#define VFX_DEPTH\n'
    }`;
  }
  // three.js ShaderMaterial with glslVersion GLSL3 adds #version, precision, the camera uniforms and the colour
  // space functions, but declares no fragment output (three r174 only adds pc_fragColor for GLSL1 materials).
  // Its tonemapping and colorspace chunks write gl_FragColor, so alias that to the output, as three does itself.
  return stage === 'vs'
    ? `#define VFX_VIEWPROJ (projectionMatrix * viewMatrix)\n#define VFX_ASPECT abs(projectionMatrix[1][1] / projectionMatrix[0][0])\n${depth ? PULL_VS : '#define VFX_PULL(world, size)\n'}`
    : `layout(location = 0) out highp vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\n${depth ? PULL_FS : '#define VFX_DEPTH\n'}`;
};

// How an item is laid over the picture, each written for the blend factors its renderer sets:
//  the usual mix: premultiplied colour and a light share, over (ONE, ONE_MINUS_SRC_ALPHA).
//  VFX_MULTIPLY, result = dst x (1 - a + a x rgb): the factor itself, over (DST_COLOR, ZERO).
//  VFX_SCREEN, result = dst + a x rgb x (1 - dst): the premultiplied colour, over (ONE_MINUS_DST_COLOR, ONE).
// Chosen when the program is built (blendDefine), not by a uniform: a run-time branch here changed how ANGLE rounds the
// usual mix, one level on a few pixels, and an item without a blend must draw exactly as it did before blends.
// Alpha always goes over (ONE, ONE_MINUS_SRC_ALPHA), so an opaque target stays opaque and the colour is exact. On a
// transparent overlay canvas the game's picture is not in the buffer to multiply or screen, so what is left there is
// a plain layer the page lays over the game: multiply leaves black at alpha a x (1 - luma), which darkens what is under
// it by the colour's luma; screen leaves the colour at alpha a x luma, which lightens it. Exact for grey colours, and
// the nearest a single layer can come for others.
const BLEND = (out: string, rgb: string): string => `#if defined(VFX_SCREEN)
  { vec3 s = clamp(${rgb}, 0.0, 1.0); ${out} = vec4(s * a, a * dot(s, VFX_LUMA)); }
#elif defined(VFX_MULTIPLY)
  { vec3 s = clamp(${rgb}, 0.0, 1.0); ${out} = vec4(1.0 - a + a * s, a * (1.0 - dot(s, VFX_LUMA))); }
#else
  ${out} = vec4(${rgb} * a, a * (1.0 - add));
#endif`;

/** The define that builds a fragment program for an item's blend (see BLEND); null for the usual mix. */
export const blendDefine = (blend: 'multiply' | 'screen' | undefined): string | null =>
  blend === 'multiply' ? 'VFX_MULTIPLY' : blend === 'screen' ? 'VFX_SCREEN' : null;

/** A gl2 program source with `name` defined right after its #version line (three takes a material's `defines`). */
export const withDefine = (source: string, name: string | null): string =>
  name === null ? source : source.replace('\n', `\n#define ${name}\n`);

/** Writes straight-alpha colour `rgb`, coverage `a` and light share `add` as one premultiplied value. */
const emit = (target: Target): string =>
  target === 'gl2'
    ? BLEND('vfxFrag', 'rgb')
    // Effect colours are display sRGB. Decode with three's exact sRGB curve so that its colorspace chunk (the exact
    // inverse when drawing to an sRGB canvas) gives back the authored value; then premultiply as gl2 does.
    : `pc_fragColor = sRGBTransferEOTF(vec4(max(rgb, 0.0), 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${BLEND('pc_fragColor', 'pc_fragColor.rgb')}`;

const CORNER = `
  int vid = gl_VertexID % 6;
  vec2 corner = vec2((vid == 1 || vid >= 4) ? 1.0 : -1.0, (vid == 2 || vid == 3 || vid == 5) ? 1.0 : -1.0);`;

const COMMON_FS = `
uniform vec4 uStyle; // x: art pixel size in device pixels (0 off), y: edge softness, z: outline width, w: viewport height in device pixels
uniform vec4 uInk;   // rgb: outline colour
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  return (BAYER[i.x + i.y * 4] + 0.5) / 16.0;
}
vec2 pixelUv(vec2 uv) {
  if (uStyle.x < 0.5) return uv;
  vec2 d = (floor(gl_FragCoord.xy / uStyle.x) + 0.5) * uStyle.x - gl_FragCoord.xy;
  return uv + dFdx(uv) * d.x + dFdy(uv) * d.y;
}
float pixelAlpha(float a) {
  if (uStyle.x < 0.5) return a;
  // Pixel art fades in three steps: solid, a checkerboard, gone. A finer dither turns thin shapes into stray dots.
  float q = a < 0.2 ? 0.0 : (a < 0.6 ? 0.5 : 1.0);
  return step(bayer4(floor(gl_FragCoord.xy / uStyle.x)), q * 1.02 - 0.01);
}
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
const vec3 VFX_LUMA = vec3(0.2126, 0.7152, 0.0722);
uniform vec4 uClipA;  // clip area: xy centre in host x and y, zw half width and half height (a circle's radius is z)
uniform vec4 uClipB;  // x: width of the soft edge in host units, y: 1 keeps the outside, z: 0 no clip, 1 box, 2 circle, w: 1 with a mask
uniform vec4 uClipUv; // the mask over the box: texture uv = xy + (place in the box, 0..1 along host x and y) * zw
uniform sampler2D uClipMask;
in vec3 vfxClipH;     // host x and y of this fragment, homogeneous: x / z, y / z
/** How much of this fragment the play's clip area keeps, 0..1; exactly 1 with no clip. Call before any discard. */
float vfxClip() {
  if (uClipB.z < 0.5) return 1.0;
  vec2 p = vfxClipH.xy / vfxClipH.z;
  // Pixel themes: decide each art pixel whole, at its centre, so a clipped edge stays on the theme's grid.
  if (uStyle.x > 0.5) {
    vec2 d = (floor(gl_FragCoord.xy / uStyle.x) + 0.5) * uStyle.x - gl_FragCoord.xy;
    p += dFdx(p) * d.x + dFdy(p) * d.y;
  }
  vec2 q = p - uClipA.xy;
  vec2 e = abs(q) - uClipA.zw;
  float dist = uClipB.z > 1.5 ? length(q) - uClipA.z : length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
  // A point on screen whose line of sight meets the effect's plane only behind the camera lies in no area.
  if (vfxClipH.z <= 0.0) dist = 1e6;
  // The soft edge is centred on the area's edge; with none, the edge itself still counts as inside.
  float k = uClipB.x > 0.0 ? 1.0 - smoothstep(-0.5 * uClipB.x, 0.5 * uClipB.x, dist) : step(dist, 0.0);
  if (uClipB.w > 0.5) k *= textureLod(uClipMask, uClipUv.xy + (q / (2.0 * uClipA.zw) + 0.5) * uClipUv.zw, 0.0).a;
  return uClipB.y > 0.5 ? 1.0 - k : k;
}
`;

// ---------------------------------------------------------------- marks (instanced sprites)

export function marksVertex(target: Target, depth = false): string {
  return `${header(target, 'vs', depth)}
in vec4 a0; in vec4 a1; in vec4 a2; in vec4 a3; in vec4 a4;
uniform vec4 uStyle; // x: art pixel size in device pixels (0 off), w: viewport height in device pixels
out vec2 vUV; flat out vec4 vColor; flat out vec4 vA; flat out vec4 vB; out vec3 vfxClipH;
void main() {${CORNER}
  vUV = corner;
  vColor = a3;
  vA = vec4(a0.w, a1.w, a2.w, a4.x);
  vB = a4;
  vec3 U = a1.xyz, V = a2.xyz;
  vec4 c = VFX_VIEWPROJ * vec4(a0.xyz, 1.0);
  if (uStyle.x > 0.5 && uStyle.w > 0.5) {
    // Pixel themes: a mark thinner than one art pixel would fall between pixel centres and break into dots.
    // Widen it on screen to just over one art pixel, so thin streaks stay unbroken lines.
    vec2 halfPx = vec2(uStyle.w * VFX_ASPECT, uStyle.w) * 0.5;
    vec4 eu = VFX_VIEWPROJ * vec4(a0.xyz + U, 1.0);
    vec4 ev = VFX_VIEWPROJ * vec4(a0.xyz + V, 1.0);
    float pu = length((eu.xy / eu.w - c.xy / c.w) * halfPx);
    float pv = length((ev.xy / ev.w - c.xy / c.w) * halfPx);
    float need = uStyle.x * 0.8;
    if (pu > 1e-4 && pu < need) U *= need / pu;
    if (pv > 1e-4 && pv < need) V *= need / pv;
  }
  vec3 world = a0.xyz + U * corner.x + V * corner.y;
  gl_Position = VFX_VIEWPROJ * vec4(world, 1.0);
  vfxClipH = vec3(world.xy, 1.0);
  VFX_PULL(world, min(length(U), length(V)))
}`;
}

export function marksFragment(target: Target, depth = false): string {
  return `${header(target, 'fs', depth)}
in vec2 vUV; flat in vec4 vColor; flat in vec4 vA; flat in vec4 vB;
${COMMON_FS}
uniform sampler2D uTex; // picture marks: the item's picture, uploaded premultiplied
uniform vec4 uTexUv;    // its region: uv of the top left corner, then width and height
const float R = 0.86;
float sdMark(int s, vec2 p, float k, float rnd) {
  vec2 q = abs(p);
  if (s == 0) return length(p) - R;
  if (s == 2) { float w = R * clamp(k, 0.04, 1.0) * 0.5; return abs(length(p) - (R - w)) - w; }
  if (s == 3) return max(q.x, q.y) - R * 0.84;
  if (s == 4) return (q.x + q.y - R) * 0.7071;
  if (s == 5) {
    float h = p.x > 0.4 ? sqrt(max(0.0, 1.0 - pow((p.x - 0.4) / 0.5, 2.0))) : pow(clamp((p.x + 0.96) / 1.36, 0.0, 1.0), 1.4);
    return q.y - R * h;
  }
  if (s == 6) { float e = sqrt(q.x) + sqrt(q.y); return (e * e - R) * 0.5; }
  if (s == 7) return max(-p.x - 0.56, dot(vec2(p.x - 0.86, q.y), vec2(0.4092, 0.9124)));
  if (s == 8) {
    float ang = atan(p.y, p.x);
    float lump = 0.76 + 0.1 * sin(ang * 3.0 + rnd * 40.0) + 0.07 * sin(ang * 5.0 - rnd * 23.0) + 0.05 * sin(ang * 8.0 + rnd * 11.0);
    return length(p) - R * lump;
  }
  if (s == 9) return length(vec2(p.x, q.y + 0.62)) - 1.0525;
  if (s == 10) {
    float h = p.x > 0.36 ? sqrt(max(0.0, 0.25 - (p.x - 0.36) * (p.x - 0.36))) : 0.5 * pow(clamp((p.x + 0.9) / 1.26, 0.0, 1.0), 0.8);
    return q.y - h;
  }
  if (s == 11) return min(max(q.x - R, q.y - 0.27), max(q.y - R, q.x - 0.27));
  return length(p) - R;
}
float thick(int s, float k) {
  if (s == 2) return R * clamp(k, 0.04, 1.0) * 0.5;
  if (s == 11) return 0.27;
  if (s == 6) return 0.22;
  if (s == 5 || s == 10) return 0.45;
  if (s == 7) return 0.4;
  return R;
}
void main() {
  VFX_DEPTH
  vec2 uv = pixelUv(vUV);
  int shape = int(vA.x + 0.5);
  float soft = vA.y, add = vA.w, outline = vB.y;
  vec3 rgb = vColor.rgb;
  float a;
  if (shape == 12) {
    // A picture of the game's own (PICTURE_MARK in core/frame.ts), filling the quad, top row at the mark's up side.
    // Sampled premultiplied so its edges filter cleanly, then turned back into straight colour; float 11 tints it.
    vec4 t = textureLod(uTex, uTexUv.xy + vec2(uv.x * 0.5 + 0.5, 0.5 - uv.y * 0.5) * uTexUv.zw, 0.0);
    rgb = t.a > 0.0 ? t.rgb / t.a : vec3(0.0);
    if (vA.z > 0.5) rgb *= vColor.rgb;
    a = t.a;
  } else if (shape == 1) {
    float r = clamp(1.0 - length(uv), 0.0, 1.0);
    a = r * r * (3.0 - 2.0 * r);
    a *= a;
  } else {
    float d = sdMark(shape, uv, vA.z, vB.z);
    float aa = fwidth(d) * 0.75 + 0.0005;
    // A soft edge may eat at most half of the mark's own thickness, so thin marks keep a solid centre in soft themes.
    float w = max(aa, min(soft * 0.5, thick(shape, vA.z) * 0.5));
    a = 1.0 - smoothstep(-2.0 * w, 0.0, d);
    if (outline > 0.0) rgb = mix(rgb, uInk.rgb, smoothstep(-outline - aa, -outline + aa, d));
  }
  a = pixelAlpha(a * vColor.a * vfxClip());
  if (a < 0.002) discard;
  ${emit(target)}
}`;
}

// ---------------------------------------------------------------- ribbons

export function ribbonVertex(target: Target, depth = false): string {
  return `${header(target, 'vs', depth)}
in vec4 b0; in vec4 b1; in vec4 b2;
out vec4 vR; out vec4 vColor; out float vAdd; out vec3 vfxClipH;
void main() {
  vR = b1;
  vColor = b2;
  vAdd = b0.w;
  gl_Position = VFX_VIEWPROJ * vec4(b0.xyz, 1.0);
  vfxClipH = vec3(b0.xy, 1.0);
  VFX_PULL(b0.xyz, 0.0)
}`;
}

export function ribbonFragment(target: Target, depth = false): string {
  return `${header(target, 'fs', depth)}
in vec4 vR; in vec4 vColor; in float vAdd;
${COMMON_FS}
void main() {
  VFX_DEPTH
  float v = abs(vR.y);
  float aa = fwidth(v) * 0.75 + 0.0005;
  float w = max(aa, vR.z * 0.5);
  float a = 1.0 - smoothstep(1.0 - 2.0 * w, 1.0, v);
  vec3 rgb = vColor.rgb;
  if (uStyle.z > 0.0 && vAdd < 0.5) rgb = mix(rgb, uInk.rgb, smoothstep(1.0 - uStyle.z * 1.6 - aa, 1.0 - uStyle.z * 1.6 + aa, v));
  float add = vAdd;
  a = pixelAlpha(a * vColor.a * vfxClip());
  if (a < 0.002) discard;
  ${emit(target)}
}`;
}

// ---------------------------------------------------------------- shapes (one quad, one fragment program)

export function quadVertex(target: Target, depth = false): string {
  return `${header(target, 'vs', depth)}
uniform vec4 uPos; // xyz centre; w: 1 when in clip space (screen shapes)
uniform vec3 uU; uniform vec3 uV;
// Screen shapes: from a point on screen (clip x, y, 1) to where its line of sight meets the plane of the effect, as
// homogeneous host x, y (see screenToPlane). A projective map, so it interpolates exactly across the screen.
uniform mat3 uClipM;
out vec2 vUV; out vec3 vfxClipH;
void main() {${CORNER}
  vUV = corner;
  vec3 world = uPos.xyz + uU * corner.x + uV * corner.y;
  gl_Position = uPos.w > 0.5 ? vec4(world.xy, 0.0, 1.0) : VFX_VIEWPROJ * vec4(world, 1.0);
  vfxClipH = uPos.w > 0.5 ? uClipM * vec3(world.xy, 1.0) : vec3(world.xy, 1.0);
  VFX_PULL(world, min(length(uU), length(uV)))
}`;
}

const paramDefines = (def: ShapeDef): string =>
  Object.keys(def.params)
    .map((name, i) => `#define p_${name} uP${Math.floor(i / 4)}.${'xyzw'[i % 4]}`)
    .join('\n');

const SHAPE_HEAD = `
in vec2 vUV;
uniform vec4 uP0; uniform vec4 uP1; uniform vec4 uP2; uniform vec4 uP3;
uniform vec4 uC0; uniform vec4 uC1; uniform vec4 uC2; // rgb: the three colours; w: play seed, half-width, half-height
uniform vec4 uT; // x: seconds since the layer began, y: u 0..1, z: seed 0..1, w: alpha
uniform vec4 uQ; // x: light share, y: quad width over height, zw: anchor for screen shapes
#define T uT.x
#define U uT.y
#define SEED uT.z
#define PLAY uC0.w
#define SIZE vec2(uC1.w, uC2.w)
// Screen shapes (fx.post) only: the length of one effect unit at the effect, in the round coordinates
// (uv - ANCHOR) * vec2(ASPECT, 1.0), where the screen is 2 high. Divide by it to work in effect units.
#define UNIT uC2.w
#define ASPECT uQ.y
#define ANCHOR uQ.zw
#define c0 uC0.rgb
#define c1 uC1.rgb
#define c2 uC2.rgb
#define EDGE uStyle.y
#define INK uInk.rgb
// Pixel themes: the size of one art pixel in the shape's own coordinates (the quad is 2 high); 0 in other themes.
// Every fragment of an art pixel gets the same uv there, so fill() and stroke() decide each art pixel whole, and a
// line is never thinner than one art pixel (a thinner one would break into dots).
#define PIXEL (uStyle.x > 0.5 ? length(vec2(dFdx(vUV.y), dFdy(vUV.y))) * uStyle.x : 0.0)
/** fill() for a detail about s times the size of the quad (0.2 for a small mark inside a large shape): its edge softens in proportion to the detail. */
float fillw(float d, float s) {
  if (uStyle.x > 0.5) return step(d, 0.0);
  float w = max(fwidth(d) * 0.75 + 0.0005, EDGE * 0.12 * s);
  return 1.0 - smoothstep(-2.0 * w, 0.0, d);
}
/** Coverage of a filled region from its signed distance (negative inside), with the theme's edge softness. */
float fill(float d) { return fillw(d, 1.0); }
/** Coverage of a line of half-width w around distance 0. The soft edge takes at most half the line, so its centre stays solid. */
float stroke(float d, float w) {
  if (uStyle.x > 0.5) return step(abs(d), max(w, 0.5 * PIXEL));
  float s = max(fwidth(d) * 0.75 + 0.0005, min(EDGE * 0.12, w * 0.5));
  return 1.0 - smoothstep(-2.0 * s, 0.0, abs(d) - w);
}
/** Soft light falloff: 1 at d = 0, fading to 0 at d = r. */
float halo(float d, float r) { float x = clamp(1.0 - d / r, 0.0, 1.0); return x * x * (3.0 - 2.0 * x) * x; }
/** Fill with the theme's ink outline on the outer rim. */
vec3 inked(vec3 rgb, float d) {
  if (uStyle.z <= 0.0) return rgb;
  if (uStyle.x > 0.5) return mix(rgb, INK, step(-uStyle.z * 0.22, d));
  float o = uStyle.z * 0.22, aa = fwidth(d) * 0.75 + 0.0005;
  return mix(rgb, INK, smoothstep(-o - aa, -o + aa, d));
}
`;

export function shapeFragment(target: Target, def: ShapeDef, depth = false): string {
  return `${header(target, 'fs', depth)}
${COMMON_FS}${SHAPE_HEAD}
${paramDefines(def)}
${def.glsl}
void main() {
  VFX_DEPTH
  vec4 c = shape(pixelUv(vUV));
  vec3 rgb = c.rgb;
  float add = uQ.x;
  float a = clamp(c.a, 0.0, 1.0) * uT.w * vfxClip();
  // Whole-screen layers stay smooth in pixel themes: a dithered screen tint is a grid of dots over the game.
  if (uC1.w > 0.0) a = pixelAlpha(a);
  if (a < 0.002) discard;
  ${emit(target)}
}`;
}

/**
 * Warp: redraws the scene image shifted by warp(uv). gl2 only; other hosts use the declared fallback.
 * warp() returns how far to look, as a share of the screen's height on both axes, so a round warp stays round.
 */
export function warpFragment(def: ShapeDef): string {
  return `${header('gl2', 'fs')}
${COMMON_FS}${SHAPE_HEAD}
uniform sampler2D uScene; uniform vec2 uViewport;
${paramDefines(def)}
${def.glsl}
void main() {
  // A clipped warp fades back to the unbent picture at the clip's edge: drawn over it with this as alpha.
  float keep = vfxClip();
  // Pixel themes bend whole blocks, so the warped picture keeps the theme's grid.
  vec2 fc = uStyle.x > 1.0 ? (floor(gl_FragCoord.xy / uStyle.x) + 0.5) * uStyle.x : gl_FragCoord.xy;
  vec2 st = fc / uViewport;
  vec2 off = warp(st * 2.0 - 1.0) * uT.w;
  float far = length(off);
  if (far < 0.0002) discard;
  if (far > 0.25) off *= 0.25 / far;
  vfxFrag = vec4(texture(uScene, clamp(st + off * vec2(uViewport.y / uViewport.x, 1.0), 0.0, 1.0)).rgb * keep, keep);
}`;
}

// ---------------------------------------------------------------- text (a canvas-drawn texture on a quad)

export function textFragment(target: Target, depth = false): string {
  return `${header(target, 'fs', depth)}
in vec2 vUV;
${COMMON_FS}
uniform sampler2D uTex; uniform vec4 uTint;
void main() {
  VFX_DEPTH
  vec4 t = texture(uTex, vec2(vUV.x * 0.5 + 0.5, 0.5 - vUV.y * 0.5));
  // Pixel themes: hard-edged letters that fade in the theme's steps. They keep the screen's own resolution, because
  // letters a few art pixels tall cannot be read.
  if (uStyle.x > 0.5) t = step(0.5, t);
  vec3 rgb = mix(uInk.rgb, uTint.rgb, t.r);
  float a = t.a * pixelAlpha(uTint.a * vfxClip());
  float add = 0.0;
  if (a < 0.002) discard;
  ${emit(target)}
}`;
}

/** Stable key for a shape program. */
export function shapeKey(def: ShapeDef): string {
  return `${def.warp ? 'warp' : 'shape'}:${def.name}`;
}

// ---------------------------------------------------------------- pictures and clip areas, for both renderers

/**
 * Width and height of a picture's image once it can be drawn, else null: an image element still loading (or broken),
 * a video with no frame yet, or nothing a texture can be made from. Renderers draw nothing from a picture until then.
 */
export function pictureSize(image: unknown): readonly [number, number] | null {
  if (typeof image !== 'object' || image === null) return null;
  const o = image as Record<string, unknown>;
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  let w = 0;
  let h = 0;
  if ('naturalWidth' in o) {
    // An image element. An SVG with no size of its own falls back to its width and height attributes.
    if (o.complete !== true) return null;
    w = num(o.naturalWidth) || num(o.width);
    h = num(o.naturalHeight) || num(o.height);
  } else if ('videoWidth' in o) {
    if (num(o.readyState) < 2) return null;
    w = num(o.videoWidth);
    h = num(o.videoHeight);
  } else if ('displayWidth' in o) {
    w = num(o.displayWidth);
    h = num(o.displayHeight);
  } else {
    w = num(o.width);
    h = num(o.height);
  }
  return w > 0 && h > 0 ? [w, h] : null;
}

/** A picture's region (default: all of it) as texture uv, top row first: x, y of its top left corner, width, height. */
export function pictureUv(picture: Picture, size: readonly [number, number], out: Float32Array, at = 0): void {
  const [w, h] = size;
  const r = picture.region;
  out[at] = (r ? r[0] : 0) / w;
  out[at + 1] = (r ? r[1] : 0) / h;
  out[at + 2] = (r ? r[2] : w) / w;
  out[at + 3] = (r ? r[3] : h) / h;
}

/**
 * The 12 values of uClipA, uClipB and uClipUv for an item's clip area; all 0 (no clip) without one. `mask`: the
 * mask's size, when it has one that can be drawn. `viewProj` (host to clip space) says which way host x and y run on
 * screen: the mask is laid over the box so that it shows as the picture does, the right way up and not mirrored.
 */
export function clipUniforms(clip: ClipArea | undefined, mask: readonly [number, number] | null, viewProj: ArrayLike<number>, out: Float32Array): void {
  out.fill(0);
  if (!clip) return;
  out[0] = clip.cx; out[1] = clip.cy; out[2] = clip.hx; out[3] = clip.hy;
  out[4] = Math.max(0, clip.soft); out[5] = clip.invert ? 1 : 0; out[6] = clip.circle ? 2 : 1;
  if (!clip.mask || !mask) return;
  out[7] = 1;
  pictureUv(clip.mask, mask, out, 8);
  const right = (viewProj[0] ?? 1) >= 0;
  const up = (viewProj[5] ?? 1) >= 0;
  // Place in the box runs 0..1 along host x and y; the texture's top row is wherever the box's top is on screen.
  if (!right) { out[8] = (out[8] ?? 0) + (out[10] ?? 0); out[10] = -(out[10] ?? 0); }
  if (up) { out[9] = (out[9] ?? 0) + (out[11] ?? 0); out[11] = -(out[11] ?? 0); }
}

/**
 * For a full-screen shape of a clipped play: the 3x3 matrix (column-major) from a point on screen, (clip x, clip y, 1),
 * to homogeneous host (x, y, w) where its line of sight meets the plane z = `z` through the effect. In a flat host
 * that plane is the game's own; in 3D it is the plane of host x and y the effect stands in. It is the adjugate of the
 * map from that plane to the screen, so any overall scale of it cancels in x / w and y / w; its sign is chosen so that
 * w is positive where the line of sight meets the plane in front of the camera.
 */
export function screenToPlane(viewProj: ArrayLike<number>, z: number, out: Float32Array): void {
  const m = (i: number): number => viewProj[i] ?? 0;
  // The plane to the screen, row-major: rows are clip x, clip y and clip w of (host x, host y, 1).
  const a = m(0), b = m(4), c = m(8) * z + m(12);
  const d = m(1), e = m(5), f = m(9) * z + m(13);
  const g = m(3), h = m(7), i = m(11) * z + m(15);
  // Adjugate, written column by column.
  out[0] = e * i - f * h; out[1] = f * g - d * i; out[2] = d * h - e * g;
  out[3] = c * h - b * i; out[4] = a * i - c * g; out[5] = b * g - a * h;
  out[6] = b * f - c * e; out[7] = c * d - a * f; out[8] = a * e - b * d;
  // The adjugate is the inverse times the determinant, so its w is the determinant over the plane point's clip w.
  if (a * (out[0] ?? 0) + b * (out[1] ?? 0) + c * (out[2] ?? 0) < 0) for (let k = 0; k < 9; k += 1) out[k] = -(out[k] ?? 0);
}
