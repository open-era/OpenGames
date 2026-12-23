import { createStage2D, type Stage2D } from '@engine/2d';
import type { GameMeta, RenderFrameContext } from '@engine';
import { WORLD_H, WORLD_W } from '../content/catalog.ts';
import type { AetherEvent, AetherWorld, EnemyEntity } from '../sim/types.ts';
import {
  drawActorsAndProjectiles,
  drawAetherShard,
  drawHeroVanguard,
  drawMendOrb,
  drawMortarBrute,
  drawSanctuaryCore,
  drawShadowsTelegraphsAndPickups,
  drawShieldSentinel,
  drawStormWarden,
  drawSwarmWisp,
} from './actors.ts';
import {
  GALLERY_LAYOUT,
  createTerrainAssets,
  drawAbyssLayer,
  drawBastionDeckLayer,
  drawGalleryStudioBackdrop,
  type TerrainAssets,
} from './terrain.ts';
import { BastionVfxController } from './vfx.ts';

export interface BastionRenderer {
  readonly stage: Stage2D;
  readonly terrain: TerrainAssets;
  readonly vfx: BastionVfxController;
  camX: number;
  camY: number;
  lastTime: number;
}

export function setupBastionRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BastionRenderer | null {
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  stage.setPaletteOverrides({ bloomThreshold: 0.90, bloomIntensity: 0.22 });
  const terrain = createTerrainAssets(stage);
  return {
    stage,
    terrain,
    vfx: new BastionVfxController(),
    camX: WORLD_W * 0.5,
    camY: WORLD_H * 0.5,
    lastTime: 0,
  };
}

export function renderBastionWorld(
  world: AetherWorld,
  frame: RenderFrameContext,
  renderer: BastionRenderer,
  events: readonly AetherEvent[],
): void {
  const { stage, terrain, vfx } = renderer;

  if (world.scene.startsWith('gallery')) {
    renderGalleryScene(stage, terrain, vfx, frame);
    return;
  }

  // Compute framing zoom so 1280x720 shows full bastion deck + abyss monoliths AND hero >= 95px
  const viewW = Math.max(320, frame.width);
  const viewH = Math.max(240, frame.height);
  const zoom = Math.min(viewW / 900, viewH / 506);

  const isTitleView = world.tick === 0;
  const targetCamX = isTitleView ? 480 : 480 + (world.hero.x - 480) * 0.24;
  const targetCamY = isTitleView ? 316 : 318 + (world.hero.y - 318) * 0.24;
  const frameDt = Math.min(0.05, Math.max(0.001, frame.time - renderer.lastTime));
  renderer.lastTime = frame.time;

  if (isTitleView) {
    renderer.camX = targetCamX;
    renderer.camY = targetCamY;
  } else {
    const smooth = Math.min(1, frameDt * 6.5);
    renderer.camX += (targetCamX - renderer.camX) * smooth;
    renderer.camY += (targetCamY - renderer.camY) * smooth;
  }

  // Event-driven tactile camera juice
  for (const ev of events) {
    if (ev.type === 'overdrive') {
      frame.juice.shake(0.55);
      frame.juice.hitstop(0.035);
    } else if (ev.type === 'enemyKilled' && ev.kind === 'warden') {
      frame.juice.shake(0.65);
      frame.juice.hitstop(0.05);
    } else if (ev.type === 'slash' && ev.hits > 0) {
      frame.juice.shake(0.24);
    } else if (ev.type === 'heroHit' || ev.type === 'coreHit') {
      frame.juice.shake(0.32);
    }
  }

  stage.camera.x = renderer.camX;
  stage.camera.y = renderer.camY;
  stage.camera.zoom = zoom;

  stage.beginFrame(frame);

  // Layer 1: Obsidian Abyss & Parallax Monoliths
  drawAbyssLayer(stage, renderer.camX, renderer.camY, frame.time);

  // Layer 2: Floating Runestone Bastion Deck, Conduits & Pylons
  drawBastionDeckLayer(stage, terrain, frame.time, world.core.pulsePhase + frame.time * 1.2);

  // Layer 3: Ground Contact Shadows, Telegraphs & Gold/Emerald Pickups
  drawShadowsTelegraphsAndPickups(stage, world, frame.time);

  // Layer 4: Articulated Actors & Live 1:1 Projectiles
  drawActorsAndProjectiles(stage, world, frame.time);

  // Layer 5: OpenVFX & Foreground Atmospheric Aether Motes
  stage.markLayer();
  const camTopY = renderer.camY - viewH / (2 * zoom);
  vfx.syncTrackedAuras(stage, world);
  vfx.processEvents(stage, world, events, camTopY);
  drawForegroundAetherMotes(stage, frame.time);
  stage.vfx.draw();

  stage.endFrame(frame);
}

function drawForegroundAetherMotes(stage: Stage2D, time: number): void {
  for (let i = 0; i < 14; i++) {
    const mx = 110 + ((i * 197 + time * 16) % 740);
    const my = 96 + ((i * 131 + Math.sin(time * 0.9 + i) * 32) % 456);
    const alpha = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(time * 2.6 + i * 1.4));
    const col = i % 3 === 0 ? 0x67e8f9 : i % 3 === 1 ? 0xffd84a : 0xc084fc;
    stage.drawCircle(mx, my, 1.8, col, { mat: 'flat', alpha });
  }
}

function renderGalleryScene(
  stage: Stage2D,
  terrain: TerrainAssets,
  vfx: BastionVfxController,
  frame: RenderFrameContext,
): void {
  const viewW = Math.max(320, frame.width);
  const viewH = Math.max(240, frame.height);
  stage.camera.x = WORLD_W * 0.5;
  stage.camera.y = WORLD_H * 0.5;
  stage.camera.zoom = Math.min(viewW / 1060, viewH / 620);

  stage.beginFrame(frame);

  // Layers 1-3: Gallery obsidian backdrop, runestone strips & horizontal plinths
  drawGalleryStudioBackdrop(stage, terrain, frame.time);

  // Layer 4: Row 1 — 7 articulated actors & pickups cleanly raised above plinths (ZERO combat HP bars)
  stage.markLayer();
  const slots = GALLERY_LAYOUT.actorSlots;
  const t = frame.time;

  drawHeroVanguard(
    stage,
    {
      x: slots[0]!.x,
      y: slots[0]!.y - 2,
      aimAngle: -0.22 + Math.sin(t * 1.4) * 0.18,
      stridePhase: t * 4,
      slashAnim: 0,
      slashAngle: 0,
      recoil: 0,
      hitFlash: 0,
      shieldTimer: 0,
    },
    true,
  );
  drawSanctuaryCore(stage, slots[1]!.x, slots[1]!.y - 2, t * 2.2, 0, 1, false);
  drawSwarmWisp(stage, makeShowcaseEnemy('wisp', slots[2]!.x, slots[2]!.y - 2, t), t, false);
  drawShieldSentinel(stage, makeShowcaseEnemy('sentinel', slots[3]!.x, slots[3]!.y - 2, t), t, false);
  drawMortarBrute(stage, makeShowcaseEnemy('brute', slots[4]!.x, slots[4]!.y - 2, t), t, false);
  drawStormWarden(stage, makeShowcaseEnemy('warden', slots[5]!.x, slots[5]!.y - 4, t), t, false);
  drawAetherShard(stage, slots[6]!.x - 16, slots[6]!.y - 4 + Math.sin(t * 3.5) * 3, t * 2);
  drawMendOrb(stage, slots[6]!.x + 17, slots[6]!.y - 4 + Math.cos(t * 3.2) * 3, t * 2);

  // Layer 5: Row 2 — 8 dedicated OpenVFX pedestals + crisp gallery titles & labels
  stage.markLayer();
  vfx.renderGalleryShowcase(stage, t);
  stage.vfx.draw();
  drawForegroundAetherMotes(stage, t);

  stage.text.drawWorldText(WORLD_W * 0.5, 102, 'AETHER BASTION — ASSET & OPENVFX GALLERY', {
    size: 19,
    color: '#e0f2fe',
    outlineColor: '#050914',
    outlineWidth: 4,
    align: 'center',
  });
  stage.text.drawWorldText(WORLD_W * 0.5, 138, 'ARTICULATED ACTORS & PICKUPS', {
    size: 13,
    color: '#67e8f9',
    outlineColor: '#050914',
    outlineWidth: 3,
    align: 'center',
  });
  stage.text.drawWorldText(WORLD_W * 0.5, 362, 'OPENVFX COMBAT SUITE (12 BOUND EFFECTS)', {
    size: 13,
    color: '#c084fc',
    outlineColor: '#050914',
    outlineWidth: 3,
    align: 'center',
  });

  for (const slot of GALLERY_LAYOUT.actorSlots) {
    stage.text.drawWorldText(slot.x, slot.y + 66, slot.label, {
      size: 11,
      color: '#e2e8f0',
      outlineColor: '#040711',
      outlineWidth: 3,
      align: 'center',
    });
  }
  for (const slot of GALLERY_LAYOUT.vfxSlots) {
    stage.text.drawWorldText(slot.x, slot.y + 70, slot.label, {
      size: 11,
      color: '#e2e8f0',
      outlineColor: '#040711',
      outlineWidth: 3,
      align: 'center',
    });
  }

  stage.endFrame(frame);
}

function makeShowcaseEnemy(kind: EnemyEntity['kind'], x: number, y: number, time: number): EnemyEntity {
  return {
    id: `gallery-${kind}`,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: -0.25 + Math.sin(time * 0.9) * 0.25,
    hp: 100,
    maxHp: 100,
    radius: kind === 'warden' ? 34 : kind === 'brute' ? 25 : kind === 'sentinel' ? 22 : 17,
    phase: 'chase',
    phaseTimer: 0,
    telegraphMax: 0.7,
    attackCd: 1,
    attackStyle: 'lunge',
    targetX: x + 60,
    targetY: y,
    hitFlash: 0,
    animPhase: time * 4,
    shieldFlash: 0,
  };
}
