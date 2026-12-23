import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { WORLD_H, WORLD_W } from '../content/waves.ts';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';
import { drawActorsLayer, drawPickups } from './actors.ts';
import {
  bakePickupAtlas,
  drawArenaLayer,
  drawBackdropLayer,
  drawContactShadows,
} from './terrain.ts';
import { createVfxHandles, dispatchBastionVfx, type BastionVfxHandles } from './vfx.ts';

export interface BastionRenderer {
  readonly stage: Stage2D;
  readonly deckTex: Texture2DHandle;
  readonly pickupAtlas: Texture2DHandle;
  readonly vfxHandles: BastionVfxHandles;
  camX: number;
  camY: number;
  camReady: boolean;
}

// 680x382.5 world viewport at 1280x720 -> 1.882 px/unit -> 36x42 hero renders at ~68x79 px (>=52px)!
const CAM_VIEW_W = 680;
const CAM_VIEW_H = 382.5;

export function setupBastionRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BastionRenderer | null {
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;

  // Enforce crisp tight HDR bloom (threshold >= 0.88, strength <= 0.26) for neon-arcane clarity
  stage.setPaletteOverrides({
    bgTop: 0x050816,
    bgBottom: 0x0a1124,
    accent: 0x00e5ff,
    player: 0x00d9ff,
    playerGlow: 0x7df9ff,
    enemy: 0xff2a7a,
    enemyGlow: 0xff7ab8,
    pickupGold: 0xfacc15,
    pickupCyan: 0x38bdf8,
    hazard: 0xff3358,
    hazardGlow: 0xfbbf24,
    bloomThreshold: 0.9,
    bloomIntensity: 0.22,
    vignette: 0.26,
    scanlines: 0,
  });

  const deckTex = stage.bakeTerrain('runestone-slate', 512, 512, 777);
  const pickupAtlas = bakePickupAtlas(stage);

  return {
    stage,
    deckTex,
    pickupAtlas,
    vfxHandles: createVfxHandles(),
    camX: WORLD_W * 0.5,
    camY: WORLD_H * 0.5,
    camReady: false,
  };
}

function updateCamera(w: BastionWorld, r: BastionRenderer): void {
  const stage = r.stage;
  if (w.galleryFocus !== null) {
    const isAll = w.galleryFocus === 'all';
    stage.camera.width = isAll ? 760 : 420;
    stage.camera.height = isAll ? 427.5 : 236.25;
    stage.camera.x = WORLD_W * 0.5;
    stage.camera.y = WORLD_H * 0.52;
    stage.camera.zoom = 1;
    return;
  }

  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = 1;

  // Smoothly frame both the Vanguard Hero and Sanctuary Core direction with subtle aim lookahead
  const lookX = Math.cos(w.player.aimAngle) * 34;
  const lookY = Math.sin(w.player.aimAngle) * 24;
  const rawX = w.player.x * 0.78 + w.core.x * 0.22 + lookX;
  const rawY = w.player.y * 0.78 + w.core.y * 0.22 + lookY;

  const minX = CAM_VIEW_W * 0.5 - 16;
  const maxX = WORLD_W - CAM_VIEW_W * 0.5 + 16;
  const minY = CAM_VIEW_H * 0.5 - 16;
  const maxY = WORLD_H - CAM_VIEW_H * 0.5 + 16;
  const tx = clamp(rawX, Math.min(minX, WORLD_W * 0.5), Math.max(maxX, WORLD_W * 0.5));
  const ty = clamp(rawY, Math.min(minY, WORLD_H * 0.5), Math.max(maxY, WORLD_H * 0.5));

  if (!r.camReady) {
    r.camX = tx;
    r.camY = ty;
    r.camReady = true;
  } else {
    r.camX += (tx - r.camX) * 0.14;
    r.camY += (ty - r.camY) * 0.14;
  }
  stage.camera.x = r.camX;
  stage.camera.y = r.camY;
}

export function renderBastion(
  w: BastionWorld,
  frame: RenderFrameContext,
  r: BastionRenderer,
  events: readonly BastionEvent[],
): void {
  const stage = r.stage;
  updateCamera(w, r);
  stage.beginFrame(frame);
  const pal = stage.palette;

  // Layer 1: Atmospheric abyss & parallax monoliths
  drawBackdropLayer(stage, r.camX, r.camY, pal, frame.time);

  // Layer 2: Baked runestone-slate arena, arcane conduits, walls & Sanctuary Core
  drawArenaLayer(stage, r.deckTex, w, pal, frame.time);

  // Layer 3: Ground contact shadows
  drawContactShadows(stage, w);

  // Layer 4: Baked sprite pickups + multi-part articulated enemies, boss & Vanguard hero
  drawPickups(stage, r.pickupAtlas, w, frame.time);
  drawActorsLayer(stage, w, pal, frame.time);

  // Layer 5: OpenVFX layer covering all 8 required effect categories
  stage.markLayer();
  dispatchBastionVfx(stage, w, frame, events, r.vfxHandles);
  stage.vfx.draw();

  // Subtle world-space aim reticle during active combat
  if (w.galleryFocus === null && frame.mode === 'playing') {
    const retX = w.player.x + Math.cos(w.player.aimAngle) * 86;
    const retY = w.player.y + Math.sin(w.player.aimAngle) * 86;
    stage.text.drawReticle(retX, retY, 10, w.player.overdrive >= w.player.overdriveMax ? 0xfacc15 : 0x00f5ff, {
      world: true,
      rotation: frame.time * 1.4,
      alpha: 0.72,
    });
  }

  // Dramatic centered wave/boss callout banner in top-mid band (clear of center combat zone)
  if (w.galleryFocus === null && w.bannerTimer > 0 && w.bannerText) {
    const fade = Math.min(1, w.bannerTimer * 1.6);
    stage.text.drawScreenText(frame.width * 0.5, 96, w.bannerText, {
      size: 18,
      weight: 900,
      align: 'center',
      color: w.bossActiveId ? '#facc15' : '#7df9ff',
      outlineColor: 'rgba(5, 8, 22, 0.92)',
      outlineWidth: 4,
      alpha: fade,
    });
  }

  stage.endFrame(frame);
}
