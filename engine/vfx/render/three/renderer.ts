// three.js renderer: puts a core Frame into a three.js scene as ordinary meshes, so effects depth-test, sort and
// post-process with the game's own objects. It draws exactly what the plain WebGL2 renderer draws, from the same
// shader sources. The game passes its own THREE namespace in: this file never imports three at run time, because
// a second copy of three in one page breaks three's instanceof checks.
import type * as T from 'three';
import type { Art, DrawItem, Frame, LightItem, MarksItem, RibbonItem, ShapeItem, TextItem } from '../../core/frame.ts';
import {
  MARK_FLOATS, RIBBON_FLOATS, blendDefine, clipUniforms, marksFragment, marksVertex, pictureSize, pictureUv, quadVertex,
  ribbonFragment, ribbonVertex, screenToPlane, shapeFragment, shapeKey, textFragment,
} from '../../core/glsl.ts';
import type { Picture } from '../../core/types.ts';

/** The parts of the three.js namespace the renderer uses. Pass `import * as THREE from 'three'`. */
export type ThreeLib = Pick<typeof T,
  | 'BufferAttribute' | 'BufferGeometry' | 'CanvasTexture' | 'Group' | 'InstancedBufferGeometry'
  | 'InstancedInterleavedBuffer' | 'InterleavedBuffer' | 'InterleavedBufferAttribute' | 'Mesh' | 'PointLight'
  | 'ShaderMaterial' | 'Sphere' | 'Vector2' | 'Vector3' | 'Vector4'
  | 'GLSL3' | 'CustomBlending' | 'AddEquation' | 'OneFactor' | 'OneMinusSrcAlphaFactor' | 'DoubleSide'
  | 'LinearFilter' | 'DynamicDrawUsage' | 'SRGBColorSpace' | 'Texture' | 'Matrix4' | 'DstColorFactor' | 'ZeroFactor'
  | 'OneMinusDstColorFactor'>;

export interface ThreeRendererOptions {
  /** renderOrder of the first draw item; item i of a frame gets base + i, which keeps the painter's order. Default 0. */
  renderOrder?: number;
  /** Test effects against the scene's depth, so scene objects in front hide them. Default true. Screen overlays never test. */
  depthTest?: boolean;
  /** Drive a pool of THREE.PointLight from the effects' lights. Default false: frame lights are ignored. */
  lights?: boolean;
  /** Size of the light pool. It stays fixed so the game's lit materials are not recompiled as lights come and go. Default 4. */
  maxLights?: number;
  /** PointLight intensity (candela) = effect light intensity x radius squared x lightScale. Default 0.25. */
  lightScale?: number;
  /**
   * How camera-facing layers are tested against the scene's depth. Each is tested as if it were this many times its
   * own half-size nearer the camera, so a shield shows in front of the character it surrounds; and where an effect
   * with ground layers dips below its own floor, it is tested as if painted on that floor, so the floor does not cut
   * it in half. Objects in front of an effect still hide it. Default 1. 0 turns both off and leaves depth to three:
   * use 0 with a logarithmic or reversed depth buffer, which these corrections do not support.
   */
  depthBias?: number;
  /**
   * Let three's tone mapping (renderer.toneMapping) reach the effects, as it reaches the game's own materials. It
   * matters only where three draws straight to the screen: into a render target, such as a post-processing
   * composer's, three tone-maps no material, and the composer's output pass tone-maps effects and scene together
   * whatever this says. Set it when the game draws straight to the screen with tone mapping on, so effects are tone
   * mapped once on that path too. Default false: effect colours reach the screen as authored, as in the WebGL2 renderer.
   */
  toneMapped?: boolean;
}

/** The target being drawn to, in device pixels. */
export interface RenderSize {
  width: number;
  height: number;
  /** Device pixels per CSS pixel, so the pixel theme stays chunky on dense screens. Default 1. */
  pixelRatio?: number;
}

export interface ThreeRenderer {
  /** Add this to the scene and leave it at the identity: frame positions are already in world space. */
  readonly object: T.Group;
  /**
   * Sync the group to a frame. `camera` places effect-anchored screen overlays. Without `size`, the pixel size
   * and the screen aspect are read at draw time from the WebGLRenderer actually drawing (render targets included).
   */
  update(frame: Frame, camera: T.Camera, size?: RenderSize): void;
  /** Meshes shown by the last update. */
  readonly drawn: number;
  /** The light pool (empty unless `lights` is set). */
  readonly lights: readonly T.PointLight[];
  dispose(): void;
}

const TEXT_PX = 64;
const TEXT_CACHE = 96;
/** Pictures kept as textures at once; the one drawn longest ago goes first. */
const PICTURE_CACHE = 64;

type Uniforms = Record<string, T.IUniform>;
type V4 = { value: T.Vector4 };
type V3 = { value: T.Vector3 };

type V2 = { value: T.Vector2 };

/**
 * One mesh's art style: its own uStyle and uInk, set from its item's art style (item.art) or else the frame's. Each
 * mesh has its own material already, so three uploads these with the rest of that material's uniforms.
 */
interface Look {
  style: V4; ink: V4;
  /** Art pixel size in CSS pixels; scaled by the drawing renderer's pixel ratio unless update() was given a size. */
  pixel: number;
}

/**
 * One mesh's blend and clip area. `blend` is the define its material is built with (see BLEND in core/glsl.ts), and
 * its blend factors follow it; the clip uniforms hold its item's clip area (see vfxClip), all zero without one.
 */
interface Extras {
  blend: string | null;
  clipA: V4; clipB: V4; clipUv: V4;
  clipM: { value: Float32Array };
  mask: { value: T.Texture | null };
}

/** A picture of the game's own made into a texture, and the size of its image then. */
interface PictureTexture { texture: T.Texture; size: readonly [number, number] }

interface Slot<G extends T.BufferGeometry> {
  mesh: T.Mesh<G, T.ShaderMaterial>;
  floor: V4; pull: V2; look: Look; x: Extras;
  /** Picture marks: the item's picture and its region (unused by ribbons). */
  tex: { value: T.Texture | null }; texUv: V4;
  /** Instance or vertex capacity of the geometry's buffer. */
  cap: number;
  data: Float32Array;
  buffer: T.InterleavedBuffer | null;
}

interface QuadSlot {
  mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  screen: boolean;
  pos: V4; u: V3; v: V3;
  floor: V4; pull: V2; look: Look; x: Extras;
  p: V4[]; c: V4[]; t: V4; q: V4;
  tex: { value: T.Texture | null };
  tint: V4;
}

class Pool<S> {
  readonly list: S[] = [];
  used = 0;
  private readonly make: () => S;
  constructor(make: () => S) {
    this.make = make;
  }
  next(): S {
    let s = this.list[this.used];
    if (!s) {
      s = this.make();
      this.list.push(s);
    }
    this.used += 1;
    return s;
  }
}

export function createThreeRenderer(THREE: ThreeLib, options: ThreeRendererOptions = {}): ThreeRenderer {
  const group = new THREE.Group();
  group.name = 'OpenVFX';
  group.userData.isVfx = true;
  const depthTest = options.depthTest !== false;
  const baseOrder = options.renderOrder ?? 0;
  const lightScale = options.lightScale ?? 0.25;
  const depthBias = depthTest ? Math.max(0, options.depthBias ?? 1) : 0;
  /** The shaders write their own depth. Off with depthBias 0, which leaves three's own depth untouched. */
  const deep = depthBias > 0;
  const groundN = new THREE.Vector3(0, 1, 0);

  let fixedSize: RenderSize | null = null;
  const viewport = new THREE.Vector4();
  const anchor = new THREE.Vector3();
  const big = new THREE.Sphere(new THREE.Vector3(), 1e9);

  const src = {
    marksVs: marksVertex('three', deep), marksFs: marksFragment('three', deep),
    ribbonVs: ribbonVertex('three', deep), ribbonFs: ribbonFragment('three', deep),
    quadVs: quadVertex('three', deep), textFs: textFragment('three', deep),
  };

  const material = (vertexShader: string, fragmentShader: string, uniforms: Uniforms, test: boolean): T.ShaderMaterial => {
    const m = new THREE.ShaderMaterial({
      name: 'OpenVFX', glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms,
      // Premultiplied "over" with a light share, exactly as gl2: (ONE, ONE_MINUS_SRC_ALPHA) for colour and alpha.
      transparent: true, blending: THREE.CustomBlending, premultipliedAlpha: true,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false, depthTest: test, toneMapped: options.toneMapped === true,
      // Without the shaders' own depth corrections, at least nudge every effect toward the camera as decals are, so a
      // layer lying on the game's floor does not flicker against it.
      polygonOffset: test && !deep, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      // Quads and ribbon triangles come in either winding. forceSinglePass stops three drawing a transparent
      // double-sided mesh as two passes (back faces, then front), which would reorder its triangles.
      side: THREE.DoubleSide, forceSinglePass: true,
    });
    m.userData.isVfx = true;
    return m;
  };

  /** Pixel size and screen aspect from the renderer drawing this mesh, unless update() was given a size. */
  const live = (r: T.WebGLRenderer, look: Look, q: V4 | null): void => {
    if (fixedSize) return;
    r.getCurrentViewport(viewport);
    look.style.value.x = look.pixel * r.getPixelRatio();
    look.style.value.w = viewport.w;
    if (q) q.value.y = viewport.z / Math.max(1, viewport.w);
  };

  const newLook = (): Look => ({ style: { value: new THREE.Vector4(0, 1, 0, 0) }, ink: { value: new THREE.Vector4(0, 0, 0, 1) }, pixel: 0 });

  /** Give a mesh its item's own art style when it has one (a play drawn in another style), else the frame's. */
  const paint = (look: Look, frame: Frame, art: Art | undefined): void => {
    look.pixel = art ? art.pixel : frame.style[0];
    look.style.value.set(look.pixel * (fixedSize?.pixelRatio ?? 1), art ? art.edge : frame.style[1], art ? art.outline : frame.style[2], fixedSize?.height ?? look.style.value.w);
    const ink = art ? art.ink : frame.ink;
    look.ink.value.set(ink[0], ink[1], ink[2], 1);
  };

  const newExtras = (): Extras => ({
    blend: null,
    clipA: { value: new THREE.Vector4() }, clipB: { value: new THREE.Vector4() }, clipUv: { value: new THREE.Vector4() },
    clipM: { value: new Float32Array(9) }, mask: { value: null },
  });
  const clipSet = (x: Extras): Uniforms => ({ uClipA: x.clipA, uClipB: x.clipB, uClipUv: x.clipUv, uClipM: x.clipM, uClipMask: x.mask });

  // Pictures of the game's own (picture marks and clip masks): one texture per image object, made the first time the
  // image can be drawn and kept, exactly as the gl2 renderer uploads it. An image still loading draws nothing until it
  // has loaded. A canvas the game draws on again is not uploaded again: to show new content, hand over another image.
  const pictures = new Map<object, PictureTexture>();
  const pictureTexture = (picture: Picture): PictureTexture | null => {
    const image = picture.image;
    if (typeof image !== 'object' || image === null) return null;
    const hit = pictures.get(image);
    if (hit) {
      pictures.delete(image);
      pictures.set(image, hit);
      return hit;
    }
    const size = pictureSize(image);
    if (!size) return null;
    // A picture three cannot upload (another origin without CORS) is reported by three once and then draws nothing.
    const texture = new THREE.Texture(image as TexImageSource);
    // Premultiplied, its colours as they are (no colour space), top row first, no mipmaps: as gl2 uploads it.
    texture.flipY = false;
    texture.premultiplyAlpha = true;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.userData.isVfx = true;
    texture.needsUpdate = true;
    const made = { texture, size };
    pictures.set(image, made);
    if (pictures.size > PICTURE_CACHE) {
      const oldest = pictures.keys().next().value;
      const old = oldest === undefined ? undefined : pictures.get(oldest);
      if (old && oldest !== undefined) {
        old.texture.dispose();
        pictures.delete(oldest);
      }
    }
    return made;
  };
  /** False while a picture the item needs (its marks' picture or its clip's mask) is still loading: it is not drawn. */
  const ready = (item: DrawItem): boolean =>
    (!item.clip?.mask || pictureTexture(item.clip.mask) !== null)
    && (item.kind !== 'marks' || !item.tex || pictureTexture(item.tex) !== null);

  /** The camera's view-projection, made when the first item with a clip area needs it in each update. */
  const viewProj = new THREE.Matrix4();
  let viewProjFor: T.Camera | null = null;
  const clipValues = new Float32Array(12);
  const uvValues = new Float32Array(4);

  /** Give a mesh its item's blend (define and factors) and clip area (uniforms and mask). */
  const dress = (m: T.ShaderMaterial, x: Extras, item: DrawItem, camera: T.Camera): void => {
    const d = blendDefine(item.blend);
    if (d !== x.blend) {
      if (x.blend !== null) delete m.defines[x.blend];
      if (d !== null) m.defines[d] = '';
      m.blendSrc = d === 'VFX_MULTIPLY' ? THREE.DstColorFactor : d === 'VFX_SCREEN' ? THREE.OneMinusDstColorFactor : THREE.OneFactor;
      m.blendDst = d === 'VFX_MULTIPLY' ? THREE.ZeroFactor : d === 'VFX_SCREEN' ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor;
      // Another define is another program; three keeps each one it builds, so items swapping slots cost no recompile.
      m.needsUpdate = true;
      x.blend = d;
    }
    const clip = item.clip;
    const mask = clip?.mask ? pictureTexture(clip.mask) : null;
    if (clip && viewProjFor !== camera) {
      camera.updateWorldMatrix(true, false);
      viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      viewProjFor = camera;
    }
    clipUniforms(clip, mask ? mask.size : null, viewProj.elements, clipValues);
    x.clipA.value.fromArray(clipValues, 0);
    x.clipB.value.fromArray(clipValues, 4);
    x.clipUv.value.fromArray(clipValues, 8);
    x.mask.value = mask ? mask.texture : null;
    if (clip && item.kind === 'shape' && item.screen) screenToPlane(viewProj.elements, item.pos[2], x.clipM.value);
  };

  const mesh = <G extends T.BufferGeometry>(geometry: G, mat: T.ShaderMaterial, look: Look, q: V4 | null): T.Mesh<G, T.ShaderMaterial> => {
    geometry.boundingSphere = big;
    geometry.userData.isVfx = true;
    const m = new THREE.Mesh(geometry, mat);
    m.name = 'OpenVFX';
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.visible = false;
    m.userData.isVfx = true;
    // Effects never block a game's picking.
    m.raycast = () => {};
    m.onBeforeRender = (r) => live(r, look, q);
    group.add(m);
    return m;
  };

  /** Six placeholder vertices: the vertex shaders build their corners from gl_VertexID. */
  const placeholder = (): T.BufferAttribute => new THREE.BufferAttribute(new Float32Array(18), 3);

  // ---------------------------------------------------------------- marks: instanced quads

  const marksGeometry = (cap: number): { geometry: T.InstancedBufferGeometry; data: Float32Array; buffer: T.InterleavedBuffer } => {
    const geometry = new THREE.InstancedBufferGeometry();
    const data = new Float32Array(cap * MARK_FLOATS);
    const buffer = new THREE.InstancedInterleavedBuffer(data, MARK_FLOATS, 1);
    buffer.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 5; i += 1) geometry.setAttribute(`a${i}`, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
    geometry.setAttribute('position', placeholder());
    geometry.instanceCount = 0;
    return { geometry, data, buffer };
  };

  const marks = new Pool<Slot<T.InstancedBufferGeometry>>(() => {
    const g = marksGeometry(64);
    const floor: V4 = { value: new THREE.Vector4() };
    const pull: V2 = { value: new THREE.Vector2() };
    const look = newLook();
    const x = newExtras();
    const tex = { value: null };
    const texUv: V4 = { value: new THREE.Vector4() };
    const uniforms = { uStyle: look.style, uInk: look.ink, uFloor: floor, uPull: pull, uTex: tex, uTexUv: texUv, ...clipSet(x) };
    const mat = material(src.marksVs, src.marksFs, uniforms, depthTest);
    return { mesh: mesh(g.geometry, mat, look, null), cap: 64, data: g.data, buffer: g.buffer, floor, pull, look, x, tex, texUv };
  });

  /** Set an item's depth uniforms: see PULL in core/glsl.ts. */
  const stand = (floor: V4, pull: V2, item: MarksItem | ShapeItem | TextItem | null): void => {
    if (!item) {
      floor.value.set(groundN.x, groundN.y, groundN.z, 0);
      pull.value.set(0, 0);
      return;
    }
    const on = item.lying !== true && !(item.kind === 'shape' && item.screen);
    floor.value.set(groundN.x, groundN.y, groundN.z, item.floor ?? 0);
    pull.value.set(on ? depthBias : 0, on && item.floor !== null && item.floor !== undefined ? 1 : 0);
  };

  const drawMarks = (frame: Frame, item: MarksItem, camera: T.Camera): T.Object3D => {
    const { first, count } = item;
    const s = marks.next();
    stand(s.floor, s.pull, item);
    paint(s.look, frame, item.art);
    dress(s.mesh.material, s.x, item, camera);
    const picture = item.tex ? pictureTexture(item.tex) : null;
    s.tex.value = picture ? picture.texture : null;
    if (item.tex && picture) {
      pictureUv(item.tex, picture.size, uvValues);
      s.texUv.value.fromArray(uvValues);
    }
    if (count > s.cap) {
      let cap = s.cap;
      while (cap < count) cap *= 2;
      const old = s.mesh.geometry;
      const g = marksGeometry(cap);
      g.geometry.boundingSphere = big;
      g.geometry.userData.isVfx = true;
      s.mesh.geometry = g.geometry;
      old.dispose();
      s.cap = cap; s.data = g.data; s.buffer = g.buffer;
    }
    const n = count * MARK_FLOATS;
    s.data.set(frame.marks.subarray(first * MARK_FLOATS, first * MARK_FLOATS + n));
    if (s.buffer) {
      s.buffer.clearUpdateRanges();
      s.buffer.addUpdateRange(0, n);
      s.buffer.needsUpdate = true;
    }
    s.mesh.geometry.instanceCount = count;
    return s.mesh;
  };

  // ---------------------------------------------------------------- ribbons: plain triangles

  const ribbonGeometry = (cap: number): { geometry: T.BufferGeometry; data: Float32Array; buffer: T.InterleavedBuffer } => {
    const geometry = new THREE.BufferGeometry();
    const data = new Float32Array(cap * RIBBON_FLOATS);
    const buffer = new THREE.InterleavedBuffer(data, RIBBON_FLOATS);
    buffer.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 3; i += 1) geometry.setAttribute(`b${i}`, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4));
    // three takes the vertex count from `position`, so the placeholder is as long as the buffer. It stays zero (and is
    // uploaded once): a game pass that swaps in scene.overrideMaterial then sees only degenerate triangles.
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 3), 3));
    return { geometry, data, buffer };
  };

  const ribbons = new Pool<Slot<T.BufferGeometry>>(() => {
    const g = ribbonGeometry(256);
    const floor: V4 = { value: new THREE.Vector4() };
    const pull: V2 = { value: new THREE.Vector2() };
    const look = newLook();
    const x = newExtras();
    const uniforms = { uStyle: look.style, uInk: look.ink, uFloor: floor, uPull: pull, ...clipSet(x) };
    const mat = material(src.ribbonVs, src.ribbonFs, uniforms, depthTest);
    const tex = { value: null };
    const texUv: V4 = { value: new THREE.Vector4() };
    return { mesh: mesh(g.geometry, mat, look, null), cap: 256, data: g.data, buffer: g.buffer, floor, pull, look, x, tex, texUv };
  });

  const drawRibbon = (frame: Frame, item: RibbonItem, camera: T.Camera): T.Object3D => {
    const { first, count } = item;
    const s = ribbons.next();
    stand(s.floor, s.pull, null);
    paint(s.look, frame, item.art);
    dress(s.mesh.material, s.x, item, camera);
    if (count > s.cap) {
      let cap = s.cap;
      while (cap < count) cap *= 2;
      const old = s.mesh.geometry;
      const g = ribbonGeometry(cap);
      g.geometry.boundingSphere = big;
      g.geometry.userData.isVfx = true;
      s.mesh.geometry = g.geometry;
      old.dispose();
      s.cap = cap; s.data = g.data; s.buffer = g.buffer;
    }
    const n = count * RIBBON_FLOATS;
    s.data.set(frame.verts.subarray(first * RIBBON_FLOATS, first * RIBBON_FLOATS + n));
    if (s.buffer) {
      s.buffer.clearUpdateRanges();
      s.buffer.addUpdateRange(0, n);
      s.buffer.needsUpdate = true;
    }
    s.mesh.geometry.setDrawRange(0, count);
    return s.mesh;
  };

  // ---------------------------------------------------------------- shapes and text: one quad each

  const quadSlot = (fragmentShader: string, screen: boolean, text: boolean): QuadSlot => {
    const v4 = (): V4 => ({ value: new THREE.Vector4() });
    const slot: Omit<QuadSlot, 'mesh'> = {
      screen,
      pos: v4(), u: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3() },
      floor: v4(), pull: { value: new THREE.Vector2() }, look: newLook(), x: newExtras(),
      p: [v4(), v4(), v4(), v4()], c: [v4(), v4(), v4()], t: v4(), q: v4(),
      tex: { value: null }, tint: v4(),
    };
    const uniforms: Uniforms = text
      ? { uStyle: slot.look.style, uPos: slot.pos, uU: slot.u, uV: slot.v, uFloor: slot.floor, uPull: slot.pull, uTex: slot.tex, uTint: slot.tint, uInk: slot.look.ink }
      : {
          uStyle: slot.look.style, uInk: slot.look.ink, uPos: slot.pos, uU: slot.u, uV: slot.v, uFloor: slot.floor, uPull: slot.pull, uT: slot.t, uQ: slot.q,
          uP0: slot.p[0] as V4, uP1: slot.p[1] as V4, uP2: slot.p[2] as V4, uP3: slot.p[3] as V4,
          uC0: slot.c[0] as V4, uC1: slot.c[1] as V4, uC2: slot.c[2] as V4,
        };
    Object.assign(uniforms, clipSet(slot.x));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', placeholder());
    const mat = material(src.quadVs, fragmentShader, uniforms, depthTest && !screen);
    return { ...slot, mesh: mesh(geometry, mat, slot.look, screen ? slot.q : null) };
  };

  const shapes = new Map<string, Pool<QuadSlot>>();
  const drawShape = (frame: Frame, item: ShapeItem, camera: T.Camera): T.Object3D | null => {
    // Warps need the scene image, which this renderer does not take; the core draws their fallback instead.
    if (item.def.warp) return null;
    const key = `${shapeKey(item.def)}|${item.screen ? 'screen' : 'world'}`;
    let pool = shapes.get(key);
    if (!pool) {
      const fs = shapeFragment('three', item.def, deep);
      const screen = item.screen;
      pool = new Pool(() => quadSlot(fs, screen, false));
      shapes.set(key, pool);
    }
    const s = pool.next();
    stand(s.floor, s.pull, item);
    paint(s.look, frame, item.art);
    dress(s.mesh.material, s.x, item, camera);
    let ax = 0;
    let ay = 0;
    let unit = 0;
    if (item.screen) {
      s.pos.value.set(0, 0, 0, 1);
      s.u.value.set(1, 0, 0);
      s.v.value.set(0, 1, 0);
      // One effect unit at the effect's origin, measured in half screen heights: what GLSL reads as UNIT.
      camera.updateWorldMatrix(true, false);
      anchor.set(item.pos[0], item.pos[1], item.pos[2]).applyMatrix4(camera.matrixWorldInverse);
      const e = camera.projectionMatrix.elements;
      unit = ((item.unit ?? 0) * Math.abs(e[5] ?? 1)) / (Math.abs((e[11] ?? 0) * anchor.z + (e[15] ?? 1)) || 1);
      if (item.anchor) {
        anchor.set(item.anchor[0], item.anchor[1], item.anchor[2]).project(camera);
        ax = anchor.x;
        ay = anchor.y;
      }
    } else {
      s.pos.value.set(item.pos[0], item.pos[1], item.pos[2], 0);
      s.u.value.set(item.u[0], item.u[1], item.u[2]);
      s.v.value.set(item.v[0], item.v[1], item.v[2]);
    }
    for (let i = 0; i < 4; i += 1) s.p[i]?.value.fromArray(item.p, i * 4);
    for (let i = 0; i < 3; i += 1) s.c[i]?.value.fromArray(item.c, i * 4);
    if (item.screen && s.c[2]) s.c[2].value.w = unit;
    s.t.value.set(item.t[0], item.t[1], item.t[2], item.t[3]);
    const aspect = item.screen ? (fixedSize ? fixedSize.width / Math.max(1, fixedSize.height) : s.q.value.y || 1) : item.aspect;
    s.q.value.set(item.add, aspect, ax, ay);
    return s.mesh;
  };

  const texts = new Map<string, { texture: T.CanvasTexture; aspect: number }>();
  const textTexture = (item: TextItem): { texture: T.CanvasTexture; aspect: number } | null => {
    const key = `${item.family}|${item.weight}|${item.outline}|${item.text}`;
    const hit = texts.get(key);
    if (hit) {
      texts.delete(key);
      texts.set(key, hit);
      return hit;
    }
    // The same drawing as the gl2 renderer's textTexture: white fill, black outline, read as tint and ink.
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
    const texture = new THREE.CanvasTexture(canvas);
    // Sampled as data (masks), exactly as uploaded: no flip, no colour decode, no mipmaps.
    texture.flipY = false;
    texture.premultiplyAlpha = false;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.userData.isVfx = true;
    const made = { texture, aspect: canvas.width / canvas.height };
    texts.set(key, made);
    if (texts.size > TEXT_CACHE) {
      const oldest = texts.keys().next().value;
      const old = oldest === undefined ? undefined : texts.get(oldest);
      if (old && oldest !== undefined) {
        old.texture.dispose();
        texts.delete(oldest);
      }
    }
    return made;
  };

  const textPool = new Pool<QuadSlot>(() => quadSlot(src.textFs, false, true));
  const drawText = (frame: Frame, item: TextItem, camera: T.Camera): T.Object3D | null => {
    const tex = textTexture(item);
    if (!tex) return null;
    const s = textPool.next();
    stand(s.floor, s.pull, item);
    paint(s.look, frame, item.art);
    dress(s.mesh.material, s.x, item, camera);
    const k = tex.aspect * 1.3;
    s.tex.value = tex.texture;
    s.pos.value.set(item.pos[0], item.pos[1], item.pos[2], 0);
    s.u.value.set(item.u[0] * k, item.u[1] * k, item.u[2] * k);
    s.v.value.set(item.v[0] * 1.3, item.v[1] * 1.3, item.v[2] * 1.3);
    s.tint.value.set(item.rgba[0], item.rgba[1], item.rgba[2], item.rgba[3]);
    return s.mesh;
  };

  // ---------------------------------------------------------------- lights

  const lights: T.PointLight[] = [];
  if (options.lights) {
    for (let i = 0; i < Math.max(0, options.maxLights ?? 4); i += 1) {
      const light = new THREE.PointLight(0xffffff, 0, 0, 2);
      light.name = 'OpenVFX light';
      light.userData.isVfx = true;
      group.add(light);
      lights.push(light);
    }
  }

  const syncLights = (list: readonly LightItem[]): void => {
    lights.forEach((light, i) => {
      const l = list[i];
      if (!l) {
        light.intensity = 0;
        return;
      }
      light.color.setRGB(l.r, l.g, l.b, THREE.SRGBColorSpace);
      light.intensity = l.intensity * l.radius * l.radius * lightScale;
      light.distance = l.radius;
      light.position.set(l.x, l.y, l.z);
    });
  };

  // ---------------------------------------------------------------- frame sync

  const pools = (): Pool<QuadSlot | Slot<T.BufferGeometry>>[] => [marks, ribbons, textPool, ...shapes.values()];
  let drawn = 0;

  const update = (frame: Frame, camera: T.Camera, size?: RenderSize): void => {
    fixedSize = size ?? null;
    groundN.set(frame.ground[0], frame.ground[1], frame.ground[2]);
    for (const p of pools()) p.used = 0;
    drawn = 0;
    viewProjFor = null;
    frame.items.forEach((item, i) => {
      if (!ready(item)) return;
      const obj = item.kind === 'marks' ? drawMarks(frame, item, camera)
        : item.kind === 'ribbon' ? drawRibbon(frame, item, camera)
        : item.kind === 'shape' ? drawShape(frame, item, camera)
        : drawText(frame, item, camera);
      if (!obj) return;
      obj.renderOrder = baseOrder + i;
      obj.visible = true;
      drawn += 1;
    });
    for (const p of pools()) {
      for (let i = p.used; i < p.list.length; i += 1) {
        const s = p.list[i];
        if (s) s.mesh.visible = false;
      }
    }
    if (options.lights) syncLights(frame.lights);
  };

  return {
    object: group,
    update,
    get drawn() { return drawn; },
    lights,
    dispose() {
      for (const p of pools()) {
        for (const s of p.list) {
          s.mesh.geometry.dispose();
          s.mesh.material.dispose();
          group.remove(s.mesh);
        }
        p.list.length = 0;
        p.used = 0;
      }
      shapes.clear();
      for (const t of texts.values()) t.texture.dispose();
      texts.clear();
      for (const t of pictures.values()) t.texture.dispose();
      pictures.clear();
      for (const light of lights) {
        group.remove(light);
        light.dispose();
      }
      lights.length = 0;
      group.removeFromParent();
    },
  };
}
