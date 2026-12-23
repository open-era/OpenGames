import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import {
  WORLD_H,
  WORLD_W,
  type BastionEvent,
  type BastionWorld,
} from '../sim/types.ts';
import { CAM_VIEW_H, CAM_VIEW_W } from '../sim/world.ts';
import {
  bakeHealAtlas,
  bakeShardAtlas,
  drawArcaneVanguard,
  drawContactShadows,
  drawEnemyActor,
  drawSanctuaryCore,
} from './actors.ts';
import { drawArenaFloorAndWalls, drawParallaxVista, drawStudioPedestal } from './terrain.ts';
import { ManualVfxEngine } from './vfx.ts';

export interface BastionRenderer2D {
  readonly stage: Stage2D;
  readonly slateTex: Texture2DHandle;
  readonly shardAtlas: Texture2DHandle;
  readonly healAtlas: Texture2DHandle;
  readonly manualVfx: ManualVfxEngine;
  camX: number;
  camY: number;
  camReady: boolean;
}

export function setupBastionRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BastionRenderer2D | null {
  // Arm A Control: Zero OpenVFX options or calls — pure Stage2D + manual VFX engine
  const stage = createStage2D(canvas, overlay, meta);
  if (!stage) return null;

  // Enforce tight neon-arcane HDR bloom (threshold >= 0.88, strength <= 0.26)
  stage.setPaletteOverrides({
    bgTop: 0x060a18,
    bgBottom: 0x0b1228,
    accent: 0x00f5ff,
    player: 0x00d9ff,
    playerGlow: 0x67e8f9,
    enemy: 0xe11d48,
    enemyGlow: 0xff2a85,
    pickupGold: 0xffe600,
    pickupCyan: 0x38bdf8,
    bloomThreshold: 0.9,
    bloomIntensity: 0.22,
    vignette: 0.34,
    scanlines: 0.04,
  });

  const slateTex = stage.bakeTerrain('runestone-slate', 512, 512, 77);
  const shardAtlas = bakeShardAtlas(stage);
  const healAtlas = bakeHealAtlas(stage);

  return {
    stage,
    slateTex,
    shardAtlas,
    healAtlas,
    manualVfx: new ManualVfxEngine(),
    camX: WORLD_W * 0.5,
    camY: WORLD_H * 0.5,
    camReady: false,
  };
}

function updateCamera(w: BastionWorld, r: BastionRenderer2D): void {
  const stage = r.stage;
  if (w.galleryFocus !== null) {
    const single = w.galleryFocus !== 'all';
    stage.camera.width = single ? (w.galleryFocus === 'vfx' ? 760 : 420) : 760;
    stage.camera.height = single ? (w.galleryFocus === 'vfx' ? 428 : 236) : 428;
    stage.camera.x = WORLD_W * 0.5;
    stage.camera.y = WORLD_H * 0.51;
    stage.camera.zoom = 1;
    return;
  }

  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = 1;

  const minX = Math.min(WORLD_W * 0.5, CAM_VIEW_W * 0.5 - 16);
  const maxX = Math.max(WORLD_W * 0.5, WORLD_W - CAM_VIEW_W * 0.5 + 16);
  const minY = Math.min(WORLD_H * 0.5, CAM_VIEW_H * 0.5 - 16);
  const maxY = Math.max(WORLD_H * 0.5, WORLD_H - CAM_VIEW_H * 0.5 + 16);

  const lookX = Math.cos(w.player.aimAngle) * 18 + w.player.vx * 0.08;
  const lookY = Math.sin(w.player.aimAngle) * 12 + w.player.vy * 0.08;
  const targetX = clamp(w.player.x + lookX, minX, maxX);
  const targetY = clamp(w.player.y + lookY, minY, maxY);

  if (!r.camReady) {
    r.camX = targetX;
    r.camY = targetY;
    r.camReady = true;
  } else {
    r.camX += (targetX - r.camX) * 0.14;
    r.camY += (targetY - r.camY) * 0.14;
  }
  stage.camera.x = r.camX;
  stage.camera.y = r.camY;
}

export function renderBastionWorld(
  w: BastionWorld,
  frame: RenderFrameContext,
  r: BastionRenderer2D,
  events: readonly BastionEvent[],
): void {
  const stage = r.stage;
  updateCamera(w, r);
  stage.beginFrame(frame);
  const pal = stage.palette;

  // Step & ingest manual VFX events (ZERO OpenVFX!)
  r.manualVfx.ingestEvents(events, stage, frame, w);

  // LAYER 1: Atmospheric cyber-arcane vista & parallax monolith spires
  stage.markLayer();
  drawParallaxVista(stage, r.camX, r.camY, frame.time, pal);

  // LAYER 2: Baked runestone-slate arena floor, sanctuary conduits, walls & gallery pedestals
  stage.markLayer();
  drawArenaFloorAndWalls(stage, r.slateTex, w, frame.time, pal);

  if (w.galleryFocus !== null) {
    const showAll = w.galleryFocus === 'all';
    if (showAll || w.galleryFocus === 'hero') {
      drawStudioPedestal(stage, w.player.x, w.player.y, 'ARCANE VANGUARD', pal.player, 78);
    }
    if (showAll || w.galleryFocus === 'core') {
      drawStudioPedestal(stage, w.core.x, w.core.y, 'SANCTUARY CORE', pal.accent, 80);
    }
    for (const e of w.enemies) {
      const lbl =
        e.kind === 'wisp'
          ? 'SWARM WISP'
          : e.kind === 'sentinel'
            ? 'SHIELD SENTINEL'
            : e.kind === 'brute'
              ? 'MORTAR BRUTE'
              : 'STORM WARDEN';
      drawStudioPedestal(stage, e.x, e.y, lbl, e.kind === 'boss' ? 0xf59e0b : pal.enemy, e.kind === 'boss' ? 92 : 78);
    }
    if ((showAll || w.galleryFocus === 'pickup') && w.pickups[0]) {
      const midX = w.pickups[1] ? (w.pickups[0].x + w.pickups[1].x) * 0.5 : w.pickups[0].x;
      const midY = w.pickups[1] ? (w.pickups[0].y + w.pickups[1].y) * 0.5 : w.pickups[0].y;
      drawStudioPedestal(stage, midX, midY, 'SHARD & HEAL', pal.pickupGold, 80);
    }
  }

  // LAYER 3: Ground contact shadows, dash afterimages & >= 0.55s enemy warning telegraph rings
  stage.markLayer();
  drawContactShadows(stage, w);
  r.manualVfx.drawGroundVfx(stage, w, pal, frame.time);

  // LAYER 4: Baked sprite pickups, Sanctuary Core, articulated Enemies/Boss & Arcane Vanguard Hero
  stage.markLayer();
  const showAll = w.galleryFocus === null || w.galleryFocus === 'all';
  if (showAll || w.galleryFocus === 'core') {
    drawSanctuaryCore(stage, w.core, frame.time, pal);
  }

  const frameIdx = Math.floor(frame.time * 8) % 4;
  const u0 = frameIdx * 0.25;
  const u1 = u0 + 0.25;
  for (const pk of w.pickups) {
    const bob = Math.sin(pk.phase) * 2.6;
    const atlas = pk.kind === 'shard' ? r.shardAtlas : r.healAtlas;
    stage.drawSprite(atlas, pk.x, pk.y - 2 + bob, 32, 32, {
      u0,
      v0: 0,
      u1,
      v1: 1,
      lit: 0.35,
      glow: 0.24,
      entityId: pk.id,
    });
  }

  for (const e of w.enemies) {
    drawEnemyActor(stage, e, pal, frame.time, w.galleryFocus === null);
  }

  if (showAll || w.galleryFocus === 'hero') {
    drawArcaneVanguard(stage, w.player, pal, frame.time);
  }

  // LAYER 5: Foreground manual VFX (bolts, muzzle flashes, blade slash arcs, sparks, blasts, heal aura, overdrive)
  stage.markLayer();
  r.manualVfx.drawForegroundVfx(stage, w, frame.time);
  r.manualVfx.drawGalleryVfxShowcase(stage, w, pal, frame.time);

  // Tactical aim reticle & transient wave announcement on overlayCanvas (playing mode only!)
  if (w.galleryFocus === null && w.outcome === 'playing' && frame.mode === 'playing') {
    const retX = w.player.x + Math.cos(w.player.aimAngle) * 76;
    const retY = w.player.y + Math.sin(w.player.aimAngle) * 76;
    stage.text.drawReticle(retX, retY, 10, 0x00f5ff, {
      world: true,
      rotation: frame.time * 1.1,
      alpha: 0.65,
    });

    if (w.waveBannerTimer > 0) {
      const ba = clamp(w.waveBannerTimer / 0.6, 0, 1);
      const isBoss = w.wave >= 3 && w.wave % 2 === 1;
      stage.text.drawScreenText(
        frame.width * 0.5,
        frame.height * 0.22,
        isBoss ? `WAVE ${w.wave} · STORM WARDEN APPROACHES` : `WAVE ${String(w.wave).padStart(2, '0')} · DEFEND THE CORE`,
        {
          size: isBoss ? 24 : 20,
          weight: 900,
          align: 'center',
          baseline: 'middle',
          color: isBoss ? '#fde047' : '#67e8f9',
          outlineWidth: 4.5,
          alpha: ba,
        },
      );
    }
  }

  stage.endFrame(frame);
}
