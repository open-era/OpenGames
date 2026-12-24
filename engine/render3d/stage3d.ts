import * as THREE from 'three';
import type { GameMeta, QualityTier, RenderFrameContext, VisualMetrics, VisualPresetId } from '../core/types.ts';
import {
  applyArtStyle3D,
  applyPreset3D,
  buildProceduralEnvMap3D,
  getPreset3DConfig,
  getPreset3DConfigForArtStyle,
  PRESET_KEY_LIGHT_NAME,
  type ApplyPreset3DOptions,
} from './presets3d.ts';
import { createPostPipeline3D, type PostPipeline3D } from './post3d.ts';
import { createBurstParticles3D, disposeObject3D, warmupStage3D, type BurstParticles3D } from './kit3d.ts';
import { clearProceduralPbrCache } from './materials3d.ts';
import { computeSceneVisualMetrics3D, type SceneMetricsOptions3D } from './metrics3d.ts';
import { TacticalOverlay3D, type WorldPoint3D } from './overlay2d.ts';
import { minQualityTier, QualityGovernor } from './quality-governor.ts';
import { StageVfx } from '../effects/stage-vfx.ts';
import { getRemoteOpenVfx } from '../effects/openvfx-api.ts';
import { mountOpenGames3D, type OpenGames3DOptions } from '../vfx/hosts/opengames3d.ts';

export { computeSceneVisualMetrics3D, type SceneMetricsOptions3D };

export interface Stage3D {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly post: PostPipeline3D;
  readonly overlay: TacticalOverlay3D;
  readonly vfx: StageVfx;
  /** @deprecated Use vfx.play() or vfx.cue(). */
  readonly particles: BurstParticles3D;
  readonly governor: QualityGovernor;
  usePreset(preset: VisualPresetId, opts?: ApplyPreset3DOptions): void;
  setCameraLookAt(pos: WorldPoint3D, target: WorldPoint3D): void;
  focusShadows(target: WorldPoint3D, radius?: number): void;
  setHeroObject(obj: THREE.Object3D | null): void;
  getVisualMetrics(): Partial<VisualMetrics>;
  warmup(): void;
  beginFrame(frame: RenderFrameContext): void;
  endFrame(frame: RenderFrameContext): void;
  dispose(): void;
}

const ZERO_SHAKE = { x: 0, y: 0, angle: 0 } as const;
const SHAKE_WORLD_SCALE = 0.022;

export function createStage3D(
  canvas: HTMLCanvasElement,
  overlayCanvas: HTMLCanvasElement,
  meta?: Partial<GameMeta>,
  effects?: Partial<OpenGames3DOptions>,
): Stage3D | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
  } catch {
    return null;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const initW = Math.max(1, meta?.viewport?.width ?? (canvas.clientWidth || canvas.width || 960));
  const initH = Math.max(1, meta?.viewport?.height ?? (canvas.clientHeight || canvas.height || 540));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, initW / initH, 0.2, 1000);
  camera.position.set(0, 18, 26);
  camera.lookAt(0, 0, 0);

  let currentPreset: VisualPresetId = meta?.preset ?? 'orbital-hdr';
  const initialArtStyle = meta?.artStyle;
  const initialLightingMood = meta?.lightingMood;
  const initialColorPaletteMood = meta?.colorPaletteMood;
  const hasStyledRig = Boolean(initialArtStyle || initialLightingMood || initialColorPaletteMood);
  let lastFramePreset: VisualPresetId | null = meta?.preset ?? null;
  let currentEnvMap: THREE.Texture | null = null;
  const applyEnvForPreset = (preset: VisualPresetId): void => {
    const overrides = hasStyledRig
      ? getPreset3DConfigForArtStyle(initialArtStyle ?? preset, initialLightingMood, initialColorPaletteMood)
      : undefined;
    const nextEnv = buildProceduralEnvMap3D(renderer, preset, overrides);
    if (currentEnvMap) currentEnvMap.dispose();
    currentEnvMap = nextEnv;
    scene.environment = nextEnv;
  };
  const initialCfg = hasStyledRig
    ? applyArtStyle3D(scene, initialArtStyle ?? currentPreset, {
        lightingMood: initialLightingMood,
        colorPaletteMood: initialColorPaletteMood,
      })
    : applyPreset3D(scene, currentPreset);
  applyEnvForPreset(currentPreset);

  let contextLost = false;
  const onContextLost = (e: Event): void => { e.preventDefault(); contextLost = true; };
  const onContextRestored = (): void => { contextLost = false; applyEnvForPreset(currentPreset); };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const vfxStageTarget = { scene, camera, renderer };
  const vfx = new StageVfx(
    options => (getRemoteOpenVfx()?.mountOpenGames3D ?? mountOpenGames3D)(THREE, vfxStageTarget, { toneMapped: true, ...options, maxLights: (options as OpenGames3DOptions).maxLights ?? 2 } as OpenGames3DOptions),
    meta,
    effects,
  );
  let legacy: ReturnType<typeof createBurstParticles3D> | undefined;

  const governor = new QualityGovernor({ initialTier: 'high' });
  const post = createPostPipeline3D(renderer, scene, camera, currentPreset, 'high');
  if (hasStyledRig) {
    post.setBloom({
      strength: initialCfg.bloomStrength,
      threshold: initialCfg.bloomThreshold,
      exposure: initialCfg.exposure,
    });
  }
  const overlay = new TacticalOverlay3D(overlayCanvas);

  let curW = initW;
  let curH = initH;
  let curDpr = 1;
  renderer.setPixelRatio(curDpr);
  renderer.setSize(curW, curH, false);
  post.setSize(curW, curH, curDpr);

  let lastRequestedQuality: QualityTier = 'high';
  let heroObject: THREE.Object3D | null = null;
  let lastMetrics: Partial<VisualMetrics> | null = null;
  let lastRenderedTriangles = 0;
  let lastRealTime = -1;
  let frameDtSec = 1 / 60;
  let currentFrame: RenderFrameContext | null = null;
  let shakeApplied = false;
  let currentShake: { readonly x: number; readonly y: number; readonly angle: number } = ZERO_SHAKE;
  const savedPos = new THREE.Vector3();
  const savedQuat = new THREE.Quaternion();
  const shakeVec = new THREE.Vector3();

  function applyShake(): void {
    if (shakeApplied) return;
    if (currentShake.x === 0 && currentShake.y === 0 && currentShake.angle === 0) return;
    savedPos.copy(camera.position);
    savedQuat.copy(camera.quaternion);
    shakeVec
      .set(currentShake.x * SHAKE_WORLD_SCALE, -currentShake.y * SHAKE_WORLD_SCALE, 0)
      .applyQuaternion(camera.quaternion);
    camera.position.add(shakeVec);
    if (currentShake.angle !== 0) {
      camera.rotateZ(currentShake.angle * 0.2);
    }
    shakeApplied = true;
  }

  function undoShake(): void {
    if (!shakeApplied) return;
    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    shakeApplied = false;
  }

  function usePreset(preset: VisualPresetId, opts?: ApplyPreset3DOptions): void {
    currentPreset = preset;
    applyPreset3D(scene, preset, opts);
    applyEnvForPreset(preset);
    post.applyPreset(preset);
  }

  function focusShadows(target: WorldPoint3D, radius = 36): void {
    const key = scene.getObjectByName(PRESET_KEY_LIGHT_NAME);
    if (!(key instanceof THREE.DirectionalLight)) return;
    const cfg = getPreset3DConfig(currentPreset);
    key.position.set(target.x + cfg.keyPos[0], target.y + cfg.keyPos[1], target.z + cfg.keyPos[2]);
    key.target.position.set(target.x, target.y, target.z);
    if (!key.target.parent) scene.add(key.target);
    const r = Math.max(8, radius);
    const sc = key.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r;
    sc.updateProjectionMatrix();
  }

  function setCameraLookAt(pos: WorldPoint3D, target: WorldPoint3D): void {
    undoShake();
    camera.position.set(pos.x, pos.y, pos.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(target.x, target.y, target.z);
    if (currentFrame) applyShake();
  }

  function setHeroObject(obj: THREE.Object3D | null): void {
    heroObject = obj;
  }

  function getVisualMetrics(): Partial<VisualMetrics> {
    if (lastMetrics) return lastMetrics;
    lastMetrics = computeSceneVisualMetrics3D(scene, camera, curW, curH, {
      heroObject,
      renderedTriangles: lastRenderedTriangles || renderer.info.render.triangles,
      bloom: post.getBloomSettings(),
    });
    return lastMetrics;
  }

  function warmup(): void {
    try {
      vfx.prewarm();
    } catch {
      /* headless fallback */
    }
    warmupStage3D(renderer, scene, camera);
  }

  function beginFrame(frame: RenderFrameContext): void {
    undoShake();
    currentFrame = frame;
    vfx.beginFrame(frame);
    legacy?.beginFrame(frame);

    const rawDelta = lastRealTime >= 0 && frame.realTime >= lastRealTime ? frame.realTime - lastRealTime : 1 / 60;
    if (rawDelta > 1.2) overlay.clearPopups();
    frameDtSec = Math.min(0.1, Math.max(0.001, rawDelta));
    lastRealTime = frame.realTime;

    if (frame.quality !== lastRequestedQuality) {
      lastRequestedQuality = frame.quality;
      governor.setTier(frame.quality);
    }
    const snap = governor.stepFrame(frameDtSec * 1000);
    const effectiveTier: QualityTier = snap.isDev
      ? frame.quality
      : minQualityTier(frame.quality, snap.tier);
    const effectiveDpr = governor.getEffectiveDpr(frame.dpr, frame.quality);

    const wantShadows = effectiveTier !== 'low';
    if (renderer.shadowMap.enabled !== wantShadows) {
      renderer.shadowMap.enabled = wantShadows;
    }
    post.setQuality(effectiveTier);

    if (lastFramePreset !== null && frame.preset !== lastFramePreset) {
      usePreset(frame.preset);
    }
    lastFramePreset = frame.preset;

    const w = Math.max(1, Math.floor(frame.width));
    const h = Math.max(1, Math.floor(frame.height));
    if (w !== curW || h !== curH || Math.abs(effectiveDpr - curDpr) > 0.005) {
      curW = w;
      curH = h;
      curDpr = effectiveDpr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(effectiveDpr);
      renderer.setSize(w, h, false);
      post.setSize(w, h, effectiveDpr);
    }

    overlay.beginFrame(w, h, frame.dpr);
    currentShake = frame.reducedMotion ? ZERO_SHAKE : frame.juice.getShakeOffset();
    applyShake();
  }

  function endFrame(frame: RenderFrameContext): void {
    legacy?.endFrame();
    const baseZoom = camera.zoom;
    if (vfx.zoom !== 1) {
      camera.zoom = baseZoom * vfx.zoom;
      camera.updateProjectionMatrix();
    }
    if (!contextLost) {
      vfx.draw();
      renderer.info.reset();
      post.render(frameDtSec);
      lastRenderedTriangles = renderer.info.render.triangles;
    }
    lastMetrics = null;

    const rawFlash = frame.juice.getScreenFlash();
    overlay.flush(camera, frameDtSec, frame.hudVisible, rawFlash);

    if (camera.zoom !== baseZoom) {
      camera.zoom = baseZoom;
      camera.updateProjectionMatrix();
    }
    undoShake();
    currentFrame = null;
  }

  function dispose(): void {
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    undoShake();
    currentFrame = null;
    heroObject = null;
    lastMetrics = null;
    overlay.clearPopups();
    vfx.dispose();
    legacy?.dispose();
    post.dispose();
    if (currentEnvMap) {
      currentEnvMap.dispose();
      currentEnvMap = null;
    }
    scene.environment = null;
    disposeObject3D(scene);
    clearProceduralPbrCache();
    renderer.dispose();
  }

  return {
    scene,
    camera,
    renderer,
    post,
    overlay,
    vfx,
    get particles() {
      if (!legacy) {
        legacy = createBurstParticles3D(512);
        if (currentFrame) legacy.beginFrame(currentFrame);
        scene.add(legacy.object);
      }
      return legacy;
    },
    governor,
    usePreset,
    setCameraLookAt,
    focusShadows,
    setHeroObject,
    getVisualMetrics,
    warmup,
    beginFrame,
    endFrame,
    dispose,
  };
}
