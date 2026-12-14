// Plain WebGL2 renderer: puts a core Frame on screen. No engine, no dependencies.
// Used for a game's own canvas, for drawing inside another WebGL2 engine, and for baking sprite sheets.
import type { Art, ClipArea, DrawItem, Frame, ShapeItem, TextItem } from '../../core/frame.ts';
import {
  MARK_FLOATS, RIBBON_FLOATS, blendDefine, clipUniforms, marksFragment, marksVertex, pictureSize, pictureUv, quadVertex,
  ribbonFragment, ribbonVertex, screenToPlane, shapeFragment, shapeKey, textFragment, warpFragment, withDefine,
} from '../../core/glsl.ts';
import type { Picture } from '../../core/types.ts';

export interface DrawOptions {
  /** Column-major 4x4 matrix from host space to clip space. */
  viewProj: ArrayLike<number>;
  /** Target size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per host pixel, so the pixel theme stays chunky on dense screens. Default 1. */
  pixelRatio?: number;
  /**
   * The picture already drawn, for warps: a texture the size of the target, bottom row first (as WebGL renders it).
   * Without it warp items are skipped; say so to the core (VfxOptions.sceneImage) and it draws their fallbacks.
   */
  scene?: WebGLTexture | null;
  /** Save and restore the GL state this renderer touches. Set when drawing inside another engine's frame. */
  isolate?: boolean;
}

export interface Gl2Renderer {
  draw(frame: Frame, options: DrawOptions): void;
  /** Draw calls made by the last draw. */
  readonly calls: number;
  dispose(): void;
}

/**
 * `pass`: the draw whose matrix uViewProj holds. `style`, `ink`: what uStyle and uInk hold. `clip`: the clip area
 * its clip uniforms were set for (undefined: never set), and `clipPass` the draw they were set in. A program keeps
 * its uniforms, so a value it already holds is not sent again: an ordinary item after another costs no extra call.
 */
interface Program {
  program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null>; pass: number; style: number[]; ink: number[];
  clip: ClipArea | null | undefined; clipPass: number; maskUnit: boolean;
}

/** A texture made from a picture of the game's own, and the size of its image then. */
interface PictureTexture { texture: WebGLTexture; size: readonly [number, number] }

const TEXT_PX = 64;
const TEXT_CACHE = 96;
/** Pictures kept as textures at once; the one drawn longest ago goes first. */
const PICTURE_CACHE = 64;
/** The blend factors an item is drawn with: 0 the usual mix, 1 multiply, 2 screen (see BLEND in core/glsl.ts). */
const blendOf = (item: DrawItem): number => (item.blend === 'multiply' ? 1 : item.blend === 'screen' ? 2 : 0);

export function createGl2Renderer(gl: WebGL2RenderingContext): Gl2Renderer {
  const programs = new Map<string, Program | null>();
  let calls = 0;

  const compile = (key: string, vs: string, fs: string, attribs: readonly string[] = []): Program | null => {
    const cached = programs.get(key);
    if (cached !== undefined) return cached;
    const make = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(`OpenVFX: shader "${key}" failed to compile:\n${gl.getShaderInfoLog(shader) ?? ''}`);
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };
    const v = make(gl.VERTEX_SHADER, vs);
    const f = make(gl.FRAGMENT_SHADER, fs);
    const program = v && f ? gl.createProgram() : null;
    let result: Program | null = null;
    if (program && v && f) {
      gl.attachShader(program, v);
      gl.attachShader(program, f);
      attribs.forEach((name, i) => gl.bindAttribLocation(program, i, name));
      gl.linkProgram(program);
      if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
        result = {
          program, uniforms: new Map(), pass: -1, style: [NaN, NaN, NaN, NaN], ink: [NaN, NaN, NaN],
          clip: undefined, clipPass: -1, maskUnit: false,
        };
      } else console.error(`OpenVFX: program "${key}" failed to link:\n${gl.getProgramInfoLog(program) ?? ''}`);
    }
    if (v) gl.deleteShader(v);
    if (f) gl.deleteShader(f);
    programs.set(key, result);
    return result;
  };

  const loc = (p: Program, name: string): WebGLUniformLocation | null => {
    let l = p.uniforms.get(name);
    if (l === undefined) {
      l = gl.getUniformLocation(p.program, name);
      p.uniforms.set(name, l);
    }
    return l;
  };

  const marksVao = gl.createVertexArray();
  const marksBuffer = gl.createBuffer();
  const ribbonVao = gl.createVertexArray();
  const ribbonBuffer = gl.createBuffer();
  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(marksVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
  for (let i = 0; i < 5; i += 1) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.bindVertexArray(ribbonVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer);
  for (let i = 0; i < 3; i += 1) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, RIBBON_FLOATS * 4, i * 16);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const texts = new Map<string, { texture: WebGLTexture; aspect: number }>();
  const textTexture = (item: TextItem): { texture: WebGLTexture; aspect: number } | null => {
    const key = `${item.family}|${item.weight}|${item.outline}|${item.text}`;
    const hit = texts.get(key);
    if (hit) {
      texts.delete(key);
      texts.set(key, hit);
      return hit;
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const font = `${item.weight} ${TEXT_PX}px ${item.family}`;
    ctx.font = font;
    const pad = Math.ceil(TEXT_PX * (0.2 + item.outline));
    canvas.width = Math.max(4, Math.ceil(ctx.measureText(item.text).width) + pad * 2);
    canvas.height = Math.ceil(TEXT_PX * 1.3) + pad * 2;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    if (item.outline > 0) {
      ctx.lineWidth = TEXT_PX * item.outline * 2;
      ctx.strokeStyle = '#000';
      ctx.strokeText(item.text, canvas.width / 2, canvas.height / 2);
    }
    ctx.fillStyle = '#fff';
    ctx.fillText(item.text, canvas.width / 2, canvas.height / 2);
    const texture = gl.createTexture();
    if (!texture) return null;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const made = { texture, aspect: canvas.width / canvas.height };
    texts.set(key, made);
    if (texts.size > TEXT_CACHE) {
      const oldest = texts.keys().next().value;
      const old = oldest === undefined ? undefined : texts.get(oldest);
      if (old && oldest !== undefined) {
        gl.deleteTexture(old.texture);
        texts.delete(oldest);
      }
    }
    return made;
  };

  // Pictures of the game's own (picture marks and clip masks): one texture per image object, made the first time the
  // image can be drawn and kept. An image still loading draws nothing until it has loaded. A canvas the game draws on
  // again is not uploaded again: to show new content, hand over another image (a new canvas or an ImageBitmap).
  const pictures = new Map<object, PictureTexture>();
  const refused = new WeakSet<object>();
  const pictureTexture = (picture: Picture): PictureTexture | null => {
    const image = picture.image;
    if (typeof image !== 'object' || image === null || refused.has(image)) return null;
    const hit = pictures.get(image);
    if (hit) {
      pictures.delete(image);
      pictures.set(image, hit);
      return hit;
    }
    const size = pictureSize(image);
    const texture = size ? gl.createTexture() : null;
    if (!size || !texture) return null;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const conversion = gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL) as number;
    // Premultiplied, so its edges filter without dark fringes; its colours as they are, as effect colours are; and the
    // top row first, as text is. three's Texture is set up to upload it exactly so.
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    let ok = true;
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image as TexImageSource);
    } catch (error) {
      // A picture from another origin without CORS, or something no texture can be made from: say so once, skip it.
      ok = false;
      refused.add(image);
      const why = error instanceof Error ? error.message : String(error);
      console.warn(`OpenVFX: a picture could not be made into a texture and is skipped: ${why}`);
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, conversion);
    if (!ok) {
      gl.deleteTexture(texture);
      return null;
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const made = { texture, size };
    pictures.set(image, made);
    if (pictures.size > PICTURE_CACHE) {
      const oldest = pictures.keys().next().value;
      const old = oldest === undefined ? undefined : pictures.get(oldest);
      if (old && oldest !== undefined) {
        gl.deleteTexture(old.texture);
        pictures.delete(oldest);
      }
    }
    return made;
  };

  /** Draws so far: a program's matrix is sent once per draw. */
  let pass = 0;
  /** The blend factors set now (see blendOf). */
  let blendNow = 0;
  const clipValues = new Float32Array(12);
  const planeValues = new Float32Array(9);
  const uvValues = new Float32Array(4);
  /** With `isolate`: what unit 1 held before this draw first bound a mask there (undefined: untouched). */
  let savedUnit1: WebGLTexture | null | undefined;

  /**
   * What an item needs besides its art style: its blend factors (its program was built for its blend), its clip area
   * and mask, and for a full-screen shape where its screen meets the effect's plane. False when it must not be drawn
   * yet: its mask is loading.
   */
  const useExtras = (p: Program, item: DrawItem, o: DrawOptions, warp: boolean): boolean => {
    const clip = item.clip ?? null;
    const mask = clip?.mask ? pictureTexture(clip.mask) : null;
    if (clip?.mask && !mask) return false;
    // A warp redraws the picture under it, so it is never multiplied or screened.
    const blend = warp ? 0 : blendOf(item);
    if (blend !== blendNow) {
      if (blend === 1) gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (blend === 2) gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      blendNow = blend;
    }
    // A clip area's uniforms depend on the matrix (through its mask's orientation), so they are sent again each draw
    // while one is set.
    if (p.clip !== clip || (clip !== null && p.clipPass !== pass)) {
      clipUniforms(clip ?? undefined, mask ? mask.size : null, o.viewProj, clipValues);
      gl.uniform4fv(loc(p, 'uClipA'), clipValues.subarray(0, 4));
      gl.uniform4fv(loc(p, 'uClipB'), clipValues.subarray(4, 8));
      gl.uniform4fv(loc(p, 'uClipUv'), clipValues.subarray(8, 12));
      p.clip = clip;
      p.clipPass = pass;
    }
    if (clip && item.kind === 'shape' && item.screen) {
      screenToPlane(o.viewProj, item.pos[2], planeValues);
      gl.uniformMatrix3fv(loc(p, 'uClipM'), false, planeValues);
    }
    if (mask) {
      // The mask on unit 1: unit 0 holds a picture, a text or the scene.
      if (!p.maskUnit) {
        gl.uniform1i(loc(p, 'uClipMask'), 1);
        p.maskUnit = true;
      }
      if (savedUnit1 === undefined && o.isolate) {
        gl.activeTexture(gl.TEXTURE1);
        savedUnit1 = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mask.texture);
      gl.activeTexture(gl.TEXTURE0);
    }
    return true;
  };
  /** `art`: the item's own art style, carried by items of a play drawn in another style; else the frame's is used. */
  const useProgram = (p: Program, frame: Frame, o: DrawOptions, art: Art | undefined): void => {
    gl.useProgram(p.program);
    if (p.pass !== pass) {
      gl.uniformMatrix4fv(loc(p, 'uViewProj'), false, o.viewProj as Float32Array);
      p.pass = pass;
    }
    const x = (art ? art.pixel : frame.style[0]) * (o.pixelRatio ?? 1);
    const y = art ? art.edge : frame.style[1];
    const z = art ? art.outline : frame.style[2];
    const s = p.style;
    if (s[0] !== x || s[1] !== y || s[2] !== z || s[3] !== o.height) {
      s[0] = x; s[1] = y; s[2] = z; s[3] = o.height;
      gl.uniform4f(loc(p, 'uStyle'), x, y, z, o.height);
    }
    const ink = art ? art.ink : frame.ink;
    const k = p.ink;
    if (k[0] !== ink[0] || k[1] !== ink[1] || k[2] !== ink[2]) {
      k[0] = ink[0]; k[1] = ink[1]; k[2] = ink[2];
      gl.uniform4f(loc(p, 'uInk'), ink[0], ink[1], ink[2], 1);
    }
  };

  const drawShape = (item: ShapeItem, frame: Frame, o: DrawOptions): void => {
    const warp = item.def.warp === true;
    if (warp && !o.scene) return;
    const key = shapeKey(item.def);
    const d = warp ? null : blendDefine(item.blend);
    const fs = warp ? warpFragment(item.def) : withDefine(shapeFragment('gl2', item.def), d);
    const p = compile(d ? `${key}|${d}` : key, quadVertex('gl2'), fs);
    if (!p) return;
    useProgram(p, frame, o, item.art);
    if (!useExtras(p, item, o, warp)) return;
    let ax = 0;
    let ay = 0;
    let unit = item.c[11] ?? 0;
    if (item.screen) {
      // One effect unit at the effect's origin, measured in half screen heights: what GLSL reads as UNIT.
      const m = o.viewProj;
      const w = Math.abs((m[3] ?? 0) * item.pos[0] + (m[7] ?? 0) * item.pos[1] + (m[11] ?? 0) * item.pos[2] + (m[15] ?? 1)) || 1;
      unit = ((item.unit ?? 0) * Math.hypot(m[1] ?? 0, m[5] ?? 0, m[9] ?? 0)) / w;
      gl.uniform4f(loc(p, 'uPos'), 0, 0, 0, 1);
      gl.uniform3f(loc(p, 'uU'), 1, 0, 0);
      gl.uniform3f(loc(p, 'uV'), 0, 1, 0);
      if (item.anchor) {
        const m = o.viewProj;
        const [x, y, z] = item.anchor;
        const w = (m[3] ?? 0) * x + (m[7] ?? 0) * y + (m[11] ?? 0) * z + (m[15] ?? 1) || 1;
        ax = ((m[0] ?? 0) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z + (m[12] ?? 0)) / w;
        ay = ((m[1] ?? 0) * x + (m[5] ?? 0) * y + (m[9] ?? 0) * z + (m[13] ?? 0)) / w;
      }
    } else {
      gl.uniform4f(loc(p, 'uPos'), item.pos[0], item.pos[1], item.pos[2], 0);
      gl.uniform3f(loc(p, 'uU'), item.u[0], item.u[1], item.u[2]);
      gl.uniform3f(loc(p, 'uV'), item.v[0], item.v[1], item.v[2]);
    }
    gl.uniform4fv(loc(p, 'uP0'), item.p.subarray(0, 4));
    gl.uniform4fv(loc(p, 'uP1'), item.p.subarray(4, 8));
    gl.uniform4fv(loc(p, 'uP2'), item.p.subarray(8, 12));
    gl.uniform4fv(loc(p, 'uP3'), item.p.subarray(12, 16));
    gl.uniform4fv(loc(p, 'uC0'), item.c.subarray(0, 4));
    gl.uniform4fv(loc(p, 'uC1'), item.c.subarray(4, 8));
    gl.uniform4f(loc(p, 'uC2'), item.c[8] ?? 0, item.c[9] ?? 0, item.c[10] ?? 0, unit);
    gl.uniform4f(loc(p, 'uT'), item.t[0], item.t[1], item.t[2], item.t[3]);
    gl.uniform4f(loc(p, 'uQ'), item.add, item.screen ? o.width / Math.max(1, o.height) : item.aspect, ax, ay);
    if (warp && o.scene) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, o.scene);
      gl.uniform1i(loc(p, 'uScene'), 0);
      gl.uniform2f(loc(p, 'uViewport'), o.width, o.height);
    }
    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    calls += 1;
  };

  const drawText = (item: TextItem, frame: Frame, o: DrawOptions): void => {
    const tex = textTexture(item);
    const d = blendDefine(item.blend);
    const p = compile(d ? `text|${d}` : 'text', quadVertex('gl2'), withDefine(textFragment('gl2'), d));
    if (!tex || !p) return;
    useProgram(p, frame, o, item.art);
    if (!useExtras(p, item, o, false)) return;
    const k = tex.aspect * 1.3;
    gl.uniform4f(loc(p, 'uPos'), item.pos[0], item.pos[1], item.pos[2], 0);
    gl.uniform3f(loc(p, 'uU'), item.u[0] * k, item.u[1] * k, item.u[2] * k);
    gl.uniform3f(loc(p, 'uV'), item.v[0] * 1.3, item.v[1] * 1.3, item.v[2] * 1.3);
    gl.uniform4f(loc(p, 'uTint'), item.rgba[0], item.rgba[1], item.rgba[2], item.rgba[3]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex.texture);
    gl.uniform1i(loc(p, 'uTex'), 0);
    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    calls += 1;
  };

  const draw = (frame: Frame, o: DrawOptions): void => {
    calls = 0;
    pass += 1;
    if (frame.items.length === 0) return;
    const saved = o.isolate
      ? {
          program: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
          vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
          buffer: gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null,
          unit: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
          blend: gl.isEnabled(gl.BLEND),
          depth: gl.isEnabled(gl.DEPTH_TEST),
          cull: gl.isEnabled(gl.CULL_FACE),
          scissor: gl.isEnabled(gl.SCISSOR_TEST),
          src: gl.getParameter(gl.BLEND_SRC_RGB) as number, dst: gl.getParameter(gl.BLEND_DST_RGB) as number,
          srcA: gl.getParameter(gl.BLEND_SRC_ALPHA) as number, dstA: gl.getParameter(gl.BLEND_DST_ALPHA) as number,
        }
      : null;
    let savedTexture: WebGLTexture | null = null;
    if (saved) {
      gl.activeTexture(gl.TEXTURE0);
      savedTexture = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    blendNow = 0;
    savedUnit1 = undefined;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    if (frame.markCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, frame.marks.subarray(0, frame.markCount * MARK_FLOATS), gl.DYNAMIC_DRAW);
    }
    if (frame.vertCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, frame.verts.subarray(0, frame.vertCount * RIBBON_FLOATS), gl.DYNAMIC_DRAW);
    }
    for (const item of frame.items) {
      if (item.kind === 'marks') {
        const d = blendDefine(item.blend);
        const fs = withDefine(marksFragment('gl2'), d);
        const p = compile(d ? `marks|${d}` : 'marks', marksVertex('gl2'), fs, ['a0', 'a1', 'a2', 'a3', 'a4']);
        if (!p) continue;
        // Picture marks: their item's picture on unit 0. One still loading draws nothing until it has loaded.
        const picture = item.tex ? pictureTexture(item.tex) : null;
        if (item.tex && !picture) continue;
        useProgram(p, frame, o, item.art);
        if (!useExtras(p, item, o, false)) continue;
        if (item.tex && picture) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, picture.texture);
          pictureUv(item.tex, picture.size, uvValues);
          gl.uniform4fv(loc(p, 'uTexUv'), uvValues);
        }
        gl.bindVertexArray(marksVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, marksBuffer);
        const stride = MARK_FLOATS * 4;
        for (let i = 0; i < 5; i += 1) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, item.first * stride + i * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, item.count);
        calls += 1;
      } else if (item.kind === 'ribbon') {
        const d = blendDefine(item.blend);
        const fs = withDefine(ribbonFragment('gl2'), d);
        const p = compile(d ? `ribbon|${d}` : 'ribbon', ribbonVertex('gl2'), fs, ['b0', 'b1', 'b2']);
        if (!p) continue;
        useProgram(p, frame, o, item.art);
        if (!useExtras(p, item, o, false)) continue;
        gl.bindVertexArray(ribbonVao);
        gl.drawArrays(gl.TRIANGLES, item.first, item.count);
        calls += 1;
      } else if (item.kind === 'shape') drawShape(item, frame, o);
      else drawText(item, frame, o);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    if (blendNow !== 0) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      blendNow = 0;
    }
    if (saved) {
      if (savedUnit1 !== undefined) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, savedUnit1);
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.useProgram(saved.program);
      gl.bindVertexArray(saved.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, saved.buffer);
      gl.bindTexture(gl.TEXTURE_2D, savedTexture);
      gl.activeTexture(saved.unit);
      gl.blendFuncSeparate(saved.src, saved.dst, saved.srcA, saved.dstA);
      if (!saved.blend) gl.disable(gl.BLEND);
      if (saved.depth) gl.enable(gl.DEPTH_TEST);
      if (saved.cull) gl.enable(gl.CULL_FACE);
      if (saved.scissor) gl.enable(gl.SCISSOR_TEST);
    }
  };

  return {
    draw,
    get calls() { return calls; },
    dispose() {
      for (const p of programs.values()) if (p) gl.deleteProgram(p.program);
      for (const t of texts.values()) gl.deleteTexture(t.texture);
      for (const t of pictures.values()) gl.deleteTexture(t.texture);
      pictures.clear();
      programs.clear();
      texts.clear();
      gl.deleteBuffer(marksBuffer);
      gl.deleteBuffer(ribbonBuffer);
      gl.deleteVertexArray(marksVao);
      gl.deleteVertexArray(ribbonVao);
      gl.deleteVertexArray(quadVao);
    },
  };
}

export interface SceneTexture {
  /** Copy a canvas, image or video frame into the texture and return it, ready for DrawOptions.scene. */
  upload(source: TexImageSource): WebGLTexture | null;
  dispose(): void;
}

/** A texture that holds the host's picture for warps. Upload only on frames that have a warp: it copies the picture. */
export function createSceneTexture(gl: WebGL2RenderingContext): SceneTexture {
  let texture: WebGLTexture | null = null;
  return {
    upload(source) {
      texture ??= gl.createTexture();
      if (!texture) return null;
      const unit = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
      gl.activeTexture(gl.TEXTURE0);
      const bound = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, bound);
      gl.activeTexture(unit);
      return texture;
    },
    dispose() {
      if (texture) gl.deleteTexture(texture);
      texture = null;
    },
  };
}

/** True when a frame holds a warp, so the host has to hand over its picture this frame. */
export function hasWarp(frame: Frame): boolean {
  for (const item of frame.items) if (item.kind === 'shape' && item.def.warp === true) return true;
  return false;
}

/** Matrix for a flat host whose space is `width` x `height` host pixels with the origin at the top left, y down. */
export function ortho2d(width: number, height: number, yDown = true): Float32Array {
  const m = new Float32Array(16);
  m[0] = 2 / width;
  m[5] = yDown ? -2 / height : 2 / height;
  m[10] = -1;
  m[12] = -1;
  m[13] = yDown ? 1 : -1;
  m[15] = 1;
  return m;
}
