import { createStage2D, type Stage2D } from '@engine/2d';
import type { GameMeta, RenderFrameContext, VisualMetrics } from '@engine';
import { CORE_POS, DECK, WORLD_H, WORLD_W } from '../content/catalog';
import type { SimEvent, WorldState } from '../sim/types';
import {
  drawArcaneVanguard,
  drawCoreLinkAccent,
  drawEnemy,
  drawGroundIndicators,
  drawPickup,
  drawProjectile,
  drawSanctuaryCore,
} from './actors';
import {
  createTerrainAssets,
  drawAbyssAndMonoliths,
  drawBastionDeck,
  drawUnderDeckPlinth,
  type TerrainAssets,
} from './terrain';
import { createVfxBridge, resetVfxBridge, syncAndEmitVfx, type VfxBridge } from './vfx';

export interface GameRenderer {
  stage: Stage2D;
  terrain: TerrainAssets;
  vfx: VfxBridge;
  camX: number;
  camY: number;
  lastMode: string;
  lastFrameTime: number;
}

export function setupRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): GameRenderer | null {
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  stage.setPaletteOverrides({ bloomThreshold: 0.90, bloomIntensity: 0.22 });
  const terrain = createTerrainAssets(stage);
  return {
    stage,
    terrain,
    vfx: createVfxBridge(),
    camX: DECK.cx,
    camY: DECK.cy,
    lastMode: 'title',
    lastFrameTime: 0,
  };
}

function renderGallery(renderer: GameRenderer, frame: RenderFrameContext): void {
  const { stage, terrain } = renderer;
  const t = frame.time;

  stage.camera.x = WORLD_W * 0.5;
  stage.camera.y = WORLD_H * 0.5;
  stage.camera.zoom = 1.333;
  stage.beginFrame(frame);

  // Layer 1: Dark gallery backdrop
  stage.markLayer();
  stage.drawRect(WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 120, WORLD_H + 120, 0x060a18, { mat: 'flat' });
  stage.drawSprite(terrain.floorTex, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W, WORLD_H, {
    tint: 0x263c5e,
    lit: 0,
    alpha: 0.24,
  });

  // Layer 2: Sleek dark matte section framing plates with thin cyan/violet edge rim
  stage.markLayer();
  stage.drawRect(480, 214, 920, 182, 0x1e3a5f, { radius: 14, mat: 'flat', alpha: 0.72 });
  stage.drawRect(480, 214, 916, 178, 0x091122, { radius: 13, mat: 'flat', alpha: 0.94 });
  stage.drawRect(480, 444, 920, 190, 0x3b2768, { radius: 14, mat: 'flat', alpha: 0.72 });
  stage.drawRect(480, 444, 916, 186, 0x091122, { radius: 13, mat: 'flat', alpha: 0.94 });

  // Layer 3: Horizontal stone plinth strips for Row 1 (7 actors) & Row 2 (8 OpenVFX)
  stage.markLayer();
  const row1Labels = [
    'ARCANE VANGUARD',
    'SANCTUARY CORE',
    'SWARM WISP',
    'SHIELD SENTINEL',
    'MORTAR BRUTE',
    'STORM WARDEN',
    'SHARD & MEND',
  ];
  const row1Y = 204;
  const row1PlinthY = 250;
  for (let i = 0; i < 7; i++) {
    const px = 105 + i * 125;
    stage.drawRect(px, row1PlinthY, 108, 12, 0x1d2f50, { radius: 5, mat: 'lit' });
    stage.drawRect(px, row1PlinthY - 4, 92, 3, 0x38bdf8, { radius: 1.5, mat: 'gloss', alpha: 0.65, glow: 0.45 });
  }

  const row2Labels = [
    'BOLT MUZZLE',
    'BLADE SLASH',
    'IMPACT & POPUP',
    'MORTAR BLAST',
    'PHASE DASH',
    'FRACTURE RING',
    'STORM & RIFT',
    'AEGIS & MEND',
  ];
  const row2Y = 428;
  const row2PlinthY = 478;
  for (let i = 0; i < 8; i++) {
    const px = 76 + i * 115;
    stage.drawRect(px, row2PlinthY, 98, 12, 0x1d2f50, { radius: 5, mat: 'lit' });
    stage.drawRect(px, row2PlinthY - 4, 82, 3, 0xa855f7, { radius: 1.5, mat: 'gloss', alpha: 0.65, glow: 0.45 });
  }

  // Layer 4: 7 Articulated Actors & Pickups raised cleanly above Row 1 plinths (ZERO combat HP bars!)
  stage.markLayer();
  drawArcaneVanguard(
    stage,
    {
      x: 105,
      y: row1Y,
      aimAngle: -0.25,
      walkPhase: t * 3,
      hitFlash: 0,
      slashVisTimer: 0,
      slashAngle: -0.25,
      shieldTimer: 0,
    },
    t,
    0.96,
    true,
  );
  drawSanctuaryCore(stage, 230, row1Y, t, 1, 0, 0.96);
  drawEnemy(
    stage,
    { kind: 'wisp', x: 355, y: row1Y, facing: -0.2, hp: 30, maxHp: 30, radius: 15, hitFlash: 0, telegraphTimer: 0, telegraphDuration: 0.6, animPhase: t * 6 },
    t,
    false,
    1.15,
  );
  drawEnemy(
    stage,
    { kind: 'sentinel', x: 480, y: row1Y, facing: -0.2, hp: 64, maxHp: 64, radius: 20, hitFlash: 0, telegraphTimer: 0, telegraphDuration: 0.7, animPhase: t * 4 },
    t,
    false,
    1.05,
  );
  drawEnemy(
    stage,
    { kind: 'mortar', x: 605, y: row1Y, facing: -0.25, hp: 74, maxHp: 74, radius: 22, hitFlash: 0, telegraphTimer: 0, telegraphDuration: 0.95, animPhase: t * 4 },
    t,
    false,
    1.0,
  );
  drawEnemy(
    stage,
    { kind: 'warden', x: 730, y: row1Y, facing: -0.2, hp: 260, maxHp: 260, radius: 29, hitFlash: 0, telegraphTimer: 0, telegraphDuration: 0.85, animPhase: t * 3 },
    t,
    false,
    0.84,
  );
  drawPickup(stage, { kind: 'shard', x: 834, y: row1Y }, t, 1.35);
  drawPickup(stage, { kind: 'mend', x: 878, y: row1Y }, t, 1.35);

  // Layer 5: 8 Dedicated OpenVFX Pedestals via stage.vfx.showcase (omit period for auto peak-overlap cadence!)
  stage.markLayer();
  const p = (idx: number): number => 76 + idx * 115;
  stage.vfx.showcase(
    [
      {
        effect: 'muzzle.pistol-flash',
        x: p(0) - 6,
        y: row2Y,
        options: { variant: 'plasma', rotation: -0.15, scale: 0.92, colors: ['#00f5ff', '#ffffff'], intensity: 1.2 },
      },
      {
        effect: 'slash.arc',
        x: p(1) - 12,
        y: row2Y,
        options: {
          rotation: -0.25,
          scale: 0.92,
          intensity: 1.5,
          colors: ['#00f5ff', '#ffffff'],
          params: { reach: 1.0, width: 0.55 },
        },
      },
      {
        effect: 'impact.hit-spark',
        x: p(2) - 4,
        y: row2Y + 8,
        options: { rotation: -0.35, scale: 0.95, colors: ['#ffd84a', '#ffffff'], intensity: 1.25 },
      },
      {
        effect: 'text.damage-number',
        x: p(2) + 14,
        y: row2Y - 22,
        options: { text: '46', scale: 0.86, colors: ['#ffd84a', '#ffffff'], intensity: 1.15 },
      },
      {
        effect: 'explosion.blast',
        x: p(3),
        y: row2Y + 4,
        options: { element: 'fire', scale: 0.68, colors: ['#fb923c', '#ff3b6b'], intensity: 1.15 },
      },
      {
        effect: 'buff.dash-afterimage-streak',
        x: p(4) + 16,
        y: row2Y + 2,
        options: { scale: 0.88, intensity: 1.4, colors: ['#67e8f9', '#e0f2fe'] },
      },
      {
        effect: 'impact.fracture-countdown',
        x: p(5),
        y: row2Y + 4,
        options: { scale: 0.72, colors: ['#fb923c', '#ff3b6b'], intensity: 1.2 },
      },
      {
        effect: 'lightning.strike',
        x: p(6) - 14,
        y: row2Y + 12,
        options: { element: 'lightning', scale: 0.66, colors: ['#38bdf8', '#ffffff'], intensity: 1.3 },
      },
      {
        effect: 'portal.swirl',
        x: p(6) + 18,
        y: row2Y + 4,
        sustained: true,
        options: { scale: 0.56, colors: ['#a855f7', '#ec4899'], intensity: 1.15 },
      },
      {
        effect: 'shield.bubble',
        x: p(7) - 16,
        y: row2Y + 2,
        sustained: true,
        options: { scale: 0.64, colors: ['#00f5ff', '#bae6fd'], intensity: 1.2 },
      },
      {
        effect: 'heal.aura',
        x: p(7) + 18,
        y: row2Y + 4,
        sustained: true,
        options: { scale: 0.66, colors: ['#34d399', '#d1fae5'], intensity: 1.25 },
      },
      {
        effect: 'pickup.coin',
        x: p(2) - 18,
        y: row2Y - 22,
        options: { text: '+35', scale: 0.7, colors: ['#ffd84a', '#fffbeb'] },
      },
    ],
    t,
  );
  stage.vfx.draw();

  // Crisp gallery headers & pedestal captions
  stage.text.drawWorldText(480, 86, 'AETHER BASTION — STUDIO ASSET & OPENVFX GALLERY', {
    size: 20,
    weight: 700,
    color: '#e0f2fe',
    outlineColor: '#020617',
    outlineWidth: 4,
    align: 'center',
  });
  stage.text.drawWorldText(480, 114, 'ARTICULATED ACTORS & PICKUPS (ROW 1)  •  12 BOUND OPENVFX EFFECTS (ROW 2)', {
    size: 12,
    weight: 600,
    color: '#7dd3fc',
    outlineColor: '#020617',
    outlineWidth: 3,
    align: 'center',
  });

  for (const [i, lbl] of row1Labels.entries()) {
    stage.text.drawWorldText(105 + i * 125, 274, lbl, {
      size: 11,
      weight: 700,
      color: '#e2e8f0',
      outlineColor: '#020617',
      outlineWidth: 3,
      align: 'center',
    });
  }
  for (const [i, lbl] of row2Labels.entries()) {
    stage.text.drawWorldText(76 + i * 115, 502, lbl, {
      size: 11,
      weight: 700,
      color: '#e2e8f0',
      outlineColor: '#020617',
      outlineWidth: 3,
      align: 'center',
    });
  }

  stage.endFrame(frame);
}

export function renderWorld(
  world: WorldState,
  frame: RenderFrameContext,
  renderer: GameRenderer,
  events: readonly SimEvent[],
): void {
  if (world.scene === 'gallery') {
    renderGallery(renderer, frame);
    return;
  }

  const { stage, terrain, vfx } = renderer;
  const isTitle = frame.mode === 'title';

  if (renderer.lastMode !== frame.mode && isTitle) {
    resetVfxBridge(vfx);
  }
  renderer.lastMode = frame.mode;

  // Camera framing: heroScreenSizePx >= 90px at 1280x720 while showcasing floating bastion + abyss monoliths
  const dt = Math.max(0.001, Math.min(0.05, frame.time - renderer.lastFrameTime));
  renderer.lastFrameTime = frame.time;
  const targetX = isTitle ? DECK.cx : DECK.cx + (world.player.x - DECK.cx) * 0.24;
  const targetY = isTitle ? DECK.cy : DECK.cy + (world.player.y - DECK.cy) * 0.24;
  renderer.camX += (targetX - renderer.camX) * Math.min(1, dt * 7);
  renderer.camY += (targetY - renderer.camY) * Math.min(1, dt * 7);

  stage.camera.x = renderer.camX;
  stage.camera.y = renderer.camY;
  stage.camera.zoom = isTitle ? 1.24 : 1.32;

  stage.beginFrame(frame);

  // Layer 1: Obsidian Abyss + Parallax Monoliths
  drawAbyssAndMonoliths(stage, frame.time, renderer.camX - DECK.cx, renderer.camY - DECK.cy);

  // Layer 2: Under-deck cyan levitation glow & 3D floating soffit
  drawUnderDeckPlinth(stage, frame.time);

  // Layer 3: Runestone Slate Bastion Deck, 3D Conduits, Sanctuary Dais & Pylons
  drawBastionDeck(stage, terrain, frame.time, world.coreHitFlash);

  // Layer 4: Articulated Actors, Pickups, Live Projectiles & Ground Telegraphs
  stage.markLayer();
  if (!isTitle) {
    drawGroundIndicators(stage, world.hazards, world.portals);
  }
  drawCoreLinkAccent(stage, world.coreHp / world.coreMaxHp, frame.time);
  drawSanctuaryCore(stage, CORE_POS.x, CORE_POS.y, frame.time, world.coreHp / world.coreMaxHp, world.coreHitFlash, 1);

  if (isTitle) {
    // Pristine Hero & Sanctuary vista on Title (no enemies cluttering center title card)
    drawArcaneVanguard(
      stage,
      {
        x: DECK.cx,
        y: DECK.cy + 106,
        aimAngle: -Math.PI * 0.5,
        walkPhase: frame.time * 2.2,
        hitFlash: 0,
        slashVisTimer: 0,
        slashAngle: -Math.PI * 0.5,
        shieldTimer: 0,
      },
      frame.time,
      1.05,
      true,
    );
    drawPickup(stage, { kind: 'shard', x: DECK.cx - 128, y: DECK.cy + 78 }, frame.time, 1.05);
    drawPickup(stage, { kind: 'mend', x: DECK.cx + 128, y: DECK.cy + 78 }, frame.time, 1.05);
  } else {
    for (const pk of world.pickups) {
      drawPickup(stage, pk, frame.time, 1);
    }
    for (const e of world.enemies) {
      drawEnemy(stage, e, frame.time, true, 1);
    }
    drawArcaneVanguard(stage, world.player, frame.time, 1.04, true);
    for (const proj of world.projectiles) {
      drawProjectile(stage, proj);
    }
  }

  // Layer 5: OpenVFX Combat & Ambient Layer (100% StageVfx)
  stage.markLayer();
  if (!isTitle) {
    syncAndEmitVfx(stage, vfx, world, events);
  }
  stage.vfx.draw();

  // Subtle corner atmospheric glow accent on Layer 5
  stage.drawRing(CORE_POS.x, CORE_POS.y, 138, 1.5, 0x38bdf8, {
    mat: 'gloss',
    alpha: 0.14 + 0.06 * Math.sin(frame.time * 2.1),
  });

  stage.endFrame(frame);
}

export function getVisualMetrics(renderer: GameRenderer): Partial<VisualMetrics> {
  return renderer.stage.getVisualMetrics();
}
