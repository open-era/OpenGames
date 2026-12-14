/**
 * @engine/2d — Dependency-free WebGL2 Lit SDF & Textured Sprite/Terrain Renderer,
 * OpenVFX, DPR Overlay Kit, and 2D Collision/Physics Primitives.
 * Zero Three.js dependencies so 2D single-file HTML games stay compact.
 */

export * from './render2d/palettes.ts';
export type { StageVfx, StageVfxOptions } from './effects/stage-vfx.ts';
export {
  allocFbo2D,
  compileShader2D,
  createProg2D,
  createProgram2D,
  initGpu2D,
  type FboTarget2D,
  type GpuState2D,
  type Prog2D,
} from './render2d/shaders2d.ts';
export * from './render2d/sprites2d.ts';
export * from './render2d/terrain2d.ts';
export * from './render2d/metrics2d.ts';
export * from './render2d/particles2d.ts';
export * from './render2d/glyphs.ts';
export * from './render2d/renderer2d.ts';
export * from './render2d/camera-and-tiles2d.ts';
export * from './render2d/camera-rig-ext2d.ts';
export * from './render2d/sprite-anim2d.ts';
export * from './render2d/canvas2d-stage.ts';
export * from './render2d/canvas2d-textures.ts';
export * from './render2d/canvas2d-kit.ts';
export * from './render2d/canvas2d-fx.ts';
export * from './render2d/minimap2d.ts';
export * from './physics/physics2d.ts';
export * from './physics/tilemap2d.ts';
export * from './physics/raycast2d.ts';
export * from './physics/character2d.ts';
