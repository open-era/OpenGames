import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D } from '@engine/2d';
import {
  ARENA_CX,
  ARENA_CY,
  BOSS_NOVA_WINDUP,
  BOSS_STORM_WINDUP,
  BOSS_SUMMON_WINDUP,
  CORE_X,
  CORE_Y,
  FX,
  GALLERY_ROW1_Y,
  GALLERY_ROW2_Y,
  PAL,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';
import type { AetherEvent, AetherWorld } from '../sim/types.ts';
import {
  drawCore,
  drawDamageNumbers,
  drawEnemy,
  drawEnemyBolt,
  drawEnemyShadows,
  drawHazardZone,
  drawHero,
  drawMortarShell,
  drawPickup,
  drawPlayerBolt,
  drawShieldOverlay,
  drawSlashVisual,
} from './actors.ts';
import { bakeTerrainAssets, drawBackdropLayers, drawCornerShadows, drawDeckLayer, type TerrainAssets } from './terrain.ts';
import { drawGalleryLabels, drawGalleryVfx, playEventVfx, updateTrackedAuras, type HudSafeArea } from './vfx.ts';

export interface AetherRenderer {
  readonly stage: Stage2D;
  readonly terrain: TerrainAssets;
  playTime: number;
  lastTick: number;
  camX: number;
  camY: number;
  camReady: boolean;
  zoom: number;
  zoomTarget: number;
  titleZoom: number;
}

const CAM_VIEW_W = 640;
const CAM_VIEW_H = 360;

export function setupAetherRenderer(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): AetherRenderer | null {
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  stage.setPaletteOverrides({ bloomThreshold: 0.90, bloomIntensity: 0.22 });
  const terrain = bakeTerrainAssets(stage);
  return {
    stage,
    terrain,
    playTime: 0,
    lastTick: -1,
    camX: ARENA_CX,
    camY: ARENA_CY,
    camReady: false,
    zoom: 1,
    zoomTarget: 1,
    titleZoom: 1,
  };
}

function updateCamera(w: AetherWorld, r: AetherRenderer, frameTime: number): HudSafeArea {
  const stage = r.stage;
  const gal = w.galleryFocus !== null;

  if (gal) {
    r.camX = ARENA_CX;
    r.camY = ARENA_CY;
    r.camReady = true;
    r.zoom = 1;
    r.zoomTarget = 1;
    stage.camera.width = WORLD_W;
    stage.camera.height = WORLD_H;
    stage.camera.zoom = 1;
    stage.camera.x = WORLD_W * 0.5;
    stage.camera.y = WORLD_H * 0.5;
    return { camTop: 0, hudSafeY: 70 };
  }

  const mode = w.outcome === 'playing' ? 'playing' : 'title';
  if (mode === 'title') {
    // Title screen framing: keep the hero + Sanctuary Core unobstructed under a top crest.
    // Zoom out slightly and center on the core/hero midpoint so the whole deck breathes.
    const targetZ = 1.52;
    r.titleZoom += (targetZ - r.titleZoom) * 0.06;
    r.zoom = r.titleZoom;
    const tx = CORE_X * 0.62 + w.hero.x * 0.38;
    const ty = CORE_Y * 0.62 + w.hero.y * 0.38 + 14;
    r.camX += (tx - r.camX) * 0.08;
    r.camY += (ty - r.camY) * 0.08;
    stage.camera.width = CAM_VIEW_W;
    stage.camera.height = CAM_VIEW_H;
    stage.camera.zoom = r.zoom;
    stage.camera.x = r.camX;
    stage.camera.y = r.camY;
    return { camTop: r.camY - CAM_VIEW_H / (2 * r.zoom), hudSafeY: r.camY - CAM_VIEW_H / (2 * r.zoom) + 88 };
  }

  r.titleZoom += (1 - r.titleZoom) * 0.12;
  r.zoomTarget = 1.0 + Math.sin(frameTime * 0.7) * 0.004;
  r.zoom += (r.zoomTarget - r.zoom) * 0.1;

  const minX = Math.min(ARENA_CX, CAM_VIEW_W * 0.5);
  const maxX = Math.max(ARENA_CX, WORLD_W - CAM_VIEW_W * 0.5);
  const minY = Math.min(ARENA_CY, CAM_VIEW_H * 0.5);
  const maxY = Math.max(ARENA_CY, WORLD_H - CAM_VIEW_H * 0.5);
  // Lead slightly toward the aim/threat and clamp to the world bounds.
  const targetX = clamp(w.hero.x + w.hero.vx * 0.16, minX, maxX);
  const targetY = clamp(w.hero.y + w.hero.vy * 0.16, minY, maxY);
  if (!r.camReady) {
    r.camX = targetX;
    r.camY = targetY;
    r.camReady = true;
  } else {
    r.camX += (targetX - r.camX) * 0.12;
    r.camY += (targetY - r.camY) * 0.12;
  }
  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = r.zoom;
  stage.camera.x = r.camX;
  stage.camera.y = r.camY;
  const camTop = r.camY - CAM_VIEW_H / (2 * r.zoom);
  return { camTop, hudSafeY: camTop + 88 };
}

function isTitleish(w: AetherWorld): boolean {
  return w.galleryFocus === null && w.outcome !== 'playing';
}

export function renderAether(
  w: AetherWorld,
  frame: RenderFrameContext,
  r: AetherRenderer,
  events: readonly AetherEvent[],
): void {
  const stage = r.stage;
  const gal = w.galleryFocus !== null;

  // Advance the renderer's animation clock from simulation time (keeps title + gallery alive).
  if (gal) {
    r.playTime = frame.time;
  } else if (w.time < r.playTime - 0.1 || w.tick < r.lastTick) {
    // Restart detected: reset animation clock.
    r.playTime = frame.time;
    r.camReady = false;
    r.titleZoom = 1.5;
  } else {
    r.playTime = Math.max(r.playTime, w.time);
  }
  r.lastTick = w.tick;

  const safe = updateCamera(w, r, frame.time);
  const t = r.playTime;
  const fxTime = gal ? frame.time : t;

  stage.beginFrame(frame);

  // Event-driven VFX and juice (never runs on the static title or gallery scenes).
  if (!gal && w.outcome === 'playing') {
    playEventVfx(stage, w, events, safe);
    for (const ev of events) {
      if (ev.kind === 'shoot') {
        frame.juice.shake(0.4);
      } else if (ev.kind === 'slash') {
        frame.juice.shake(1.8);
        frame.juice.squash('player', 1.12, 0.9, 110);
      } else if (ev.kind === 'hit') {
        frame.juice.squash(ev.targetId, 1.12, 0.88, 90);
        if (ev.heavy) frame.juice.flash(ev.targetId, 0x35f2ff, 90);
      } else if (ev.kind === 'kill') {
        frame.juice.shake(ev.boss ? 6 : 1.4);
        frame.juice.squash(ev.id, 1.2, 0.82, 100);
        if (ev.boss) frame.juice.flash('boss', 0xffffff, 180);
      } else if (ev.kind === 'dash') {
        frame.juice.shake(1.1);
      } else if (ev.kind === 'overdrive') {
        frame.juice.shake(4.2);
        frame.juice.flash('player', 0x35f2ff, 150);
      } else if (ev.kind === 'hero-hurt') {
        frame.juice.shake(5);
        frame.juice.flash('player', 0xff3b5c, 160);
      } else if (ev.kind === 'core-hurt') {
        frame.juice.shake(2.4);
        frame.juice.flash('core', 0xff3b5c, 140);
      } else if (ev.kind === 'explode') {
        frame.juice.shake(ev.hazardKind === 'nova' ? 4.5 : 1.8);
      } else if (ev.kind === 'pickup') {
        frame.juice.squash('player', 1.1, 0.9, 90);
      } else if (ev.kind === 'victory') {
        frame.juice.shake(2);
      } else if (ev.kind === 'gameover') {
        frame.juice.shake(6);
      }
    }
  } else if (!gal && (w.outcome === 'victory' || w.outcome === 'gameover') && events.length > 0) {
    // Still play one-shot bursts on the finishing beat.
    playEventVfx(stage, w, events, safe);
  }

  // Layer 1: obsidian void, parallax monoliths, drifting embers.
  drawBackdropLayers(stage, w.galleryFocus ?? null, r.camX, r.camY, t);

  // Layer 2: runestone-slate bastion deck, conduits, pylons (or gallery plinths).
  drawDeckLayer(stage, r.terrain, w.galleryFocus ?? null, t);

  // Layer 3: contact shadows & hazard telegraph rings on the ground plane.
  stage.markLayer();
  if (gal) {
    for (const p of w.pickups) {
      stage.drawRect(p.x, p.y + 14, 26, 10, 0x000000, { radius: 5, mat: 'shadow', alpha: 0.4 });
    }
    stage.drawRect(galleryCoreX(), GALLERY_ROW1_Y + 24, 62, 22, 0x000000, { radius: 11, mat: 'shadow', alpha: 0.46 });
  } else {
    stage.drawRect(w.hero.x, w.hero.y + 20, 42, 15, 0x000000, { radius: 7, mat: 'shadow', alpha: 0.44, entityId: 'player' });
    drawEnemyShadows(stage, w, t);
    for (const z of w.hazards) {
      if (z.kind !== 'storm') drawHazardZone(stage, z, t);
    }
    for (const s of w.shells) drawMortarShell(stage, s);
  }

  // Layer 4: Sanctuary Core, pickups, actors, synced projectiles, slash visuals.
  stage.markLayer();
  if (gal) {
    drawCore(stage, galleryCoreX(), GALLERY_ROW1_Y, 100, 100, 0, t, false);
    for (const p of w.pickups) drawPickup(stage, p, t);
    for (const e of w.enemies) drawEnemy(stage, e, t);
    drawHero(stage, w.hero, t, true);
  } else {
    drawCore(stage, w.core.x, w.core.y, w.core.hp, w.core.maxHp, w.core.hurtFlash, t, true);
    for (const p of w.pickups) drawPickup(stage, p, t);
    for (const s of w.shells) drawMortarShell(stage, s);
    for (const b of w.enemyBolts) drawEnemyBolt(stage, b);
    for (const b of w.bolts) drawPlayerBolt(stage, b);
    for (const e of w.enemies) drawEnemy(stage, e, t);
    drawHero(stage, w.hero, t, false);
    drawShieldOverlay(stage, w.hero, t);
    for (const s of w.slashes) drawSlashVisual(stage, s.x, s.y, s.angle, s.t, s.dur);
    drawDamageNumbers(stage, w, t);
  }

  // Layer 5: OpenVFX, tracked auras, legend overlay, foreground motes, gallery pedestals.
  stage.markLayer();
  if (gal) {
    drawGalleryVfx(stage, fxTime);
  } else {
    updateTrackedAuras(stage, w);
  }

  // Foreground drifting light motes to anchor depth.
  for (let i = 0; i < 10; i += 1) {
    const fx = ((i * 197.3 + 60) % WORLD_W);
    const fy = ((i * 113.7 + 40 + t * (10 + (i % 4) * 4)) % WORLD_H);
    stage.drawCircle(fx, fy, 2.6, i % 2 === 0 ? PAL.cyan : PAL.violet, { mat: 'gloss', alpha: 0.14 + 0.1 * Math.sin(t + i) });
  }

  if (gal) {
    drawGalleryLabels(stage);
  }

  // World-space boss telegraph callout.
  if (!gal && w.outcome === 'playing') {
    const boss = w.enemies.find((e) => e.kind === 'boss');
    if (boss && boss.state === 'windup') {
      const label = boss.pattern % 3 === 1 ? 'STORM STRIKE' : boss.pattern % 3 === 2 ? 'SUMMONING' : 'NOVA BURST';
      const barW = 96;
      const k = Math.min(1, boss.timer / Math.max(0.01, boss.windupDur));
      const bx = boss.x;
      const by = Math.max(safe.camTop + 96, boss.y - boss.radius - 34);
      stage.drawRect(bx, by, barW + 4, 9, 0x060a16, { radius: 4, mat: 'flat', alpha: 0.85 });
      stage.drawRect(bx - (barW * (1 - k)) / 2, by, barW * k, 5, k > 0.7 ? PAL.white : PAL.gold, { radius: 2.5, mat: 'gloss' });
      stage.text.drawWorldText(bx, by - 12, label, {
        size: 14,
        weight: 900,
        color: boss.enraged ? '#ff3b5c' : '#ffd166',
        outlineColor: 'rgba(4, 7, 18, 0.92)',
        outlineWidth: 4,
      });
    }
  }

  drawCornerShadows(stage, t);
  stage.endFrame(frame);
}

function galleryCoreX(): number {
  // Sanctuary Core pedestal is the 6th Row 1 spot (x = 678).
  return 678;
}

export const RENDERER_CONSTANTS = {
  BOSS_NOVA_WINDUP,
  BOSS_STORM_WINDUP,
  BOSS_SUMMON_WINDUP,
  GALLERY_ROW2_Y,
  FX,
} as const;
