import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { ARENA_CX, ARENA_CY, WORLD_H, WORLD_W } from '../content/catalog.ts';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';
import {
  drawArcaneVanguard,
  drawCoreAndPickupsLayer,
  drawEnemyActor,
  drawPickup,
  drawSanctuaryCore,
} from './actors.ts';
import {
  drawAbyssLayer,
  drawArenaLayer,
  drawGalleryBackdropAndPedestals,
  drawShadowsAndTelegraphsLayer,
} from './terrain.ts';
import {
  createBastionVfxState,
  driveBastionVfx,
  driveGalleryVfxShowcase,
  resetBastionVfxState,
  type BastionVfxState,
} from './vfx.ts';

export interface BastionRenderer {
  readonly stage: Stage2D;
  readonly floorTex: Texture2DHandle;
  readonly vfx: BastionVfxState;
  camX: number;
  camY: number;
  camReady: boolean;
}

const CAM_VIEW_W = 640;
const CAM_VIEW_H = 360;

const GALLERY_ROW1: readonly { x: number; y: number; label: string; accent: number }[] = [
  { x: 68, y: 102, label: 'ARCANE VANGUARD', accent: 0x38bdf8 },
  { x: 152, y: 102, label: 'SANCTUARY CORE', accent: 0x67e8f9 },
  { x: 236, y: 102, label: 'SWARM WISP', accent: 0xf43f5e },
  { x: 320, y: 102, label: 'SHIELD SENTINEL', accent: 0x7dd3fc },
  { x: 404, y: 102, label: 'MORTAR BRUTE', accent: 0xfb923c },
  { x: 488, y: 102, label: 'STORM WARDEN', accent: 0xc084fc },
  { x: 572, y: 102, label: 'SHARD & MEND', accent: 0x34d399 },
];

const GALLERY_ROW2: readonly { x: number; y: number; label: string; accent: number }[] = [
  { x: 56, y: 248, label: 'MUZZLE FLASH', accent: 0x38bdf8 },
  { x: 131, y: 248, label: 'BLADE SLASH', accent: 0x67e8f9 },
  { x: 207, y: 248, label: 'HIT SPARK', accent: 0xfde047 },
  { x: 282, y: 248, label: 'BLAST BURST', accent: 0xfb923c },
  { x: 358, y: 248, label: 'DASH STREAK', accent: 0x67e8f9 },
  { x: 433, y: 248, label: 'TELEGRAPH', accent: 0xf97316 },
  { x: 509, y: 248, label: 'LIGHTNING', accent: 0xc084fc },
  { x: 584, y: 248, label: 'AEGIS SHIELD', accent: 0x38bdf8 },
];

export function setupBastionRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BastionRenderer | null {
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  const floorTex = stage.bakeTerrain('runestone-slate', 512, 512, 77);
  return {
    stage,
    floorTex,
    vfx: createBastionVfxState(),
    camX: ARENA_CX,
    camY: ARENA_CY + 32,
    camReady: false,
  };
}

export function disposeBastionRenderer(r: BastionRenderer): void {
  resetBastionVfxState(r.vfx);
  r.stage.dispose();
}

function updateCamera(w: BastionWorld, frame: RenderFrameContext, r: BastionRenderer): void {
  const stage = r.stage;
  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = 1;

  if (w.galleryFocus !== null) {
    stage.camera.x = 320;
    stage.camera.y = 180;
    return;
  }

  // Pristine Title Vista: frame Sanctuary Core + Vanguard + flanking conduits cleanly above modal
  if (frame.mode === 'title') {
    r.camX = ARENA_CX;
    r.camY = ARENA_CY + 36;
    r.camReady = false;
    stage.camera.x = r.camX;
    stage.camera.y = r.camY;
    return;
  }

  // Gameplay camera follows hero softly while keeping outer abyss margins visible near edges
  const minX = CAM_VIEW_W * 0.5 - 20;
  const maxX = WORLD_W - CAM_VIEW_W * 0.5 + 20;
  const minY = CAM_VIEW_H * 0.5 - 16;
  const maxY = WORLD_H - CAM_VIEW_H * 0.5 + 16;
  const targetX = clamp(w.px * 0.68 + ARENA_CX * 0.32 + w.vx * 0.08, minX, maxX);
  const targetY = clamp(w.py * 0.68 + ARENA_CY * 0.32 + w.vy * 0.08, minY, maxY);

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

function renderGalleryScene(w: BastionWorld, frame: RenderFrameContext, r: BastionRenderer): void {
  const stage = r.stage;
  // Layers 1 & 2: Studio backdrop + floor + 15 horizontal plinth strips
  drawGalleryBackdropAndPedestals(stage, r.floorTex, GALLERY_ROW1, GALLERY_ROW2);

  // Layer 3: Contact shadows beneath Row 1 actors
  stage.markLayer();
  for (const item of GALLERY_ROW1) {
    stage.drawRect(item.x, item.y + 20, 38, 10, 0x000000, { radius: 5, mat: 'shadow', alpha: 0.42 });
  }

  // Layer 4: Sanctuary Core & Pickups
  stage.markLayer();
  drawSanctuaryCore(stage, GALLERY_ROW1[1]!.x, GALLERY_ROW1[1]!.y - 2, frame.time, 1, 0, 0.72);
  for (const pk of w.pickups) {
    drawPickup(stage, pk, frame.time);
  }

  // Layer 5: Articulated Actors (zero combat HP bars!) + Row 2 OpenVFX Showcase
  stage.markLayer();
  drawArcaneVanguard(stage, GALLERY_ROW1[0]!.x, GALLERY_ROW1[0]!.y - 2, -0.25, frame.time * 4, 0, 0, true, frame.time);
  for (const e of w.enemies) {
    drawEnemyActor(stage, e, frame.time, false);
  }
  driveGalleryVfxShowcase(stage, GALLERY_ROW2, frame.time);
  stage.endFrame(frame);
}

export function renderBastionWorld(
  w: BastionWorld,
  frame: RenderFrameContext,
  r: BastionRenderer,
  events: readonly BastionEvent[],
): void {
  const stage = r.stage;
  updateCamera(w, frame, r);
  stage.beginFrame(frame);

  if (w.galleryFocus !== null) {
    renderGalleryScene(w, frame, r);
    return;
  }

  // Juice responses on events
  for (const ev of events) {
    if (ev.kind === 'slash') {
      frame.juice.squash('player', 1.18, 0.86, 110);
    } else if (ev.kind === 'hero-hit') {
      frame.juice.flash('player', ev.shielded ? 0x67e8f9 : 0xffffff, 150);
    } else if (ev.kind === 'enemy-hit') {
      frame.juice.flash(ev.targetId, 0xffffff, 95);
    } else if (ev.kind === 'pickup') {
      frame.juice.squash('player', 1.12, 0.9, 95);
    }
  }

  // Drive all 12 bound OpenVFX effects (zero manual particle pools!)
  driveBastionVfx(stage, w, events, r.vfx, frame.time);

  // Layer 1: Deep abyss & parallax obsidian monoliths
  stage.markLayer();
  drawAbyssLayer(stage, r.camX, r.camY, frame.time);

  // Layer 2: Baked runestone-slate arena, diagonal conduits, corner pylons
  stage.markLayer();
  drawArenaLayer(stage, r.floorTex, w, frame.time);

  // Layer 3: Ground contact shadows & warning telegraph zones
  stage.markLayer();
  drawShadowsAndTelegraphsLayer(stage, w);

  // Layer 4: Sanctuary Core, Pickups & 1:1 synced physics projectiles
  stage.markLayer();
  drawCoreAndPickupsLayer(stage, w, frame.time);

  // Layer 5: Articulated Enemies, Storm Warden Boss & Arcane Vanguard
  stage.markLayer();
  for (const e of w.enemies) {
    drawEnemyActor(stage, e, frame.time, frame.mode === 'playing');
  }
  drawArcaneVanguard(
    stage,
    w.px,
    w.py,
    w.aimAngle,
    w.stride,
    w.slashAnim,
    w.heroHitFlash,
    w.shieldTimer > 0,
    frame.time,
  );

  stage.endFrame(frame);
}
