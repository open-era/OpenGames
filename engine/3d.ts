/**
 * OpenGames 3D Engine Barrel (@engine/3d).
 * Exports pinned Three.js escape hatch, HDR Stage3D with VisualMetrics telemetry,
 * Atmospheric Visual Presets, Calibrated Post-Processing, GLTFLoader (.glb / .glb.gz),
 * Procedural & File PBR Materials, OpenVFX, 2D Tactical Overlay,
 * Quality Governor, and Progressive Asset Streamer.
 */

export * as THREE from 'three';
export type { StageVfx } from './effects/stage-vfx.ts';
export type { OpenGames3DOptions } from './vfx/hosts/opengames3d.ts';

export {
  createStage3D,
  computeSceneVisualMetrics3D,
  type Stage3D,
  type SceneMetricsOptions3D,
} from './render3d/stage3d.ts';

export {
  applyArtStyle3D,
  applyPreset3D,
  buildProceduralEnvMap3D,
  getPreset3DConfig,
  getPreset3DConfigForArtStyle,
  PRESET_RIG_NAME,
  PRESET_KEY_LIGHT_NAME,
  type ApplyPreset3DOptions,
  type Preset3DConfig,
} from './render3d/presets3d.ts';

export {
  createPostPipeline3D,
  type PostPipeline3D,
  type BloomSettings3D,
  type ActiveBloomSettings3D,
} from './render3d/post3d.ts';

export {
  createBurstParticles3D,
  createTrailRibbon3D,
  warmupStage3D,
  disposeObject3D,
  type BurstParticles3D,
  type TrailRibbon3D,
  type TrailRibbonOptions3D,
} from './render3d/kit3d.ts';

export * from './render3d/kit3d-ext.ts';

export {
  loadNormalizedGlb,
  createHitFlashBinder,
  GlbInstanceGroup,
  type LoadNormalizedGlbOptions,
  type NormalizedGlbAsset,
  type HitFlashBinding,
} from './render3d/gltf3d.ts';

export {
  createAnimationController3D,
  type AnimationController3D,
  type PlayAnimationOptions3D,
} from './render3d/animation3d.ts';

export {
  createInstancedGlbBatch,
  type InstancedGlbBatch,
} from './render3d/instanced-glb.ts';

export {
  loadTexture3D,
  bakeProceduralPbrMaterial,
  clearProceduralPbrCache,
  type LoadTexture3DOptions,
  type ProceduralPbrKind,
  type ProceduralPbrOptions,
} from './render3d/materials3d.ts';

export {
  TacticalOverlay3D,
  type WorldPoint3D,
  type BracketOptions,
  type HealthBarOptions,
  type ProjectedPoint3D,
} from './render3d/overlay2d.ts';

export {
  QualityGovernor,
  detectDevMode,
  minQualityTier,
  type QualitySnapshot,
  type QualityGovernorOptions,
} from './render3d/quality-governor.ts';

export {
  encodeBytesToBase64,
  decodeBase64ToBytes,
  compressGzip,
  decompressGzip,
  isGzipBytes,
  normalizeAssetId,
  hasEmbeddedAsset,
  consumeEmbeddedAsset,
  type EmbeddedScriptNodeLike,
  type DocumentLike,
  type EmbeddedAssetEntry,
} from './assets/deferred-stream.ts';

export {
  loadBinaryAsset,
  loadTextAsset,
  loadJsonAsset,
  loadImageAsset,
  inferMimeType,
  releaseCachedAsset,
  clearAssetCache,
} from './assets/asset-loader.ts';

export * from './physics/physics3d.ts';
export * from './physics/heightfield3d.ts';
