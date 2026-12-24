import { clamp, getArtStyleRecipe, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { WORLD_H, WORLD_W, type Starter2DEvent, type StarterWorld2D } from '../sim/world.ts';
import { bakeEnergyCoreAtlas, drawArticulatedDrone, drawArticulatedHero } from './sprites.ts';

export interface StarterRenderer2D {
  readonly stage: Stage2D;
  readonly deckTex: Texture2DHandle;
  readonly coreAtlas: Texture2DHandle;
  camX: number;
  camY: number;
  camReady: boolean;
}

const CAM_VIEW_W = 640;
const CAM_VIEW_H = 360;

export function setupStarterRenderer2D(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): StarterRenderer2D | null {
  // The cartridge's onAudio already scores these same events.
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  const art = getArtStyleRecipe(meta.artStyle);
  const deckTex = stage.bakeTerrain(art.terrain2dKind, 512, 512, 42);
  const coreAtlas = bakeEnergyCoreAtlas(stage);
  return {
    stage,
    deckTex,
    coreAtlas,
    camX: WORLD_W * 0.5,
    camY: WORLD_H * 0.5,
    camReady: false,
  };
}

function drawStudioPedestal(stage: Stage2D, x: number, y: number, label: string, accentHex: number): void {
  stage.drawRect(x, y + 26, 86, 26, 0x000000, { radius: 13, mat: 'shadow', alpha: 0.42 });
  stage.drawRect(x, y + 22, 76, 20, 0x1e293b, { radius: 10, mat: 'gouache' });
  stage.drawRect(x, y + 19, 66, 13, 0x334155, { radius: 6.5, mat: 'lit' });
  stage.drawRing(x, y + 19, 28, 2.2, accentHex, { mat: 'gloss' });
  stage.text.drawWorldText(x, y + 48, label, {
    size: 14,
    weight: 800,
    color: '#e2e8f0',
    outlineColor: 'rgba(5, 8, 18, 0.9)',
    outlineWidth: 3.5,
  });
}

function updateCamera(w: StarterWorld2D, r: StarterRenderer2D): void {
  const stage = r.stage;
  if (w.galleryFocus !== null) {
    const single = w.galleryFocus !== 'all';
    stage.camera.width = single ? 440 : 620;
    stage.camera.height = single ? 248 : 348;
    stage.camera.x = WORLD_W * 0.5;
    stage.camera.y = WORLD_H * 0.53;
    stage.camera.zoom = 1;
    return;
  }

  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = 1;
  const minX = Math.min(WORLD_W * 0.5, CAM_VIEW_W * 0.5 - 22);
  const maxX = Math.max(WORLD_W * 0.5, WORLD_W - CAM_VIEW_W * 0.5 + 22);
  const minY = Math.min(WORLD_H * 0.5, CAM_VIEW_H * 0.5 - 22);
  const maxY = Math.max(WORLD_H * 0.5, WORLD_H - CAM_VIEW_H * 0.5 + 22);
  const targetX = clamp(w.px + w.vx * 0.14, minX, maxX);
  const targetY = clamp(w.py + w.vy * 0.14, minY, maxY);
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

export function renderStarter2D(
  w: StarterWorld2D,
  frame: RenderFrameContext,
  r: StarterRenderer2D,
  events: readonly Starter2DEvent[],
): void {
  const stage = r.stage;
  updateCamera(w, r);
  stage.beginFrame(frame);
  const pal = stage.palette;

  for (const ev of events) {
    if (ev.kind === 'pickup') {
      stage.vfx.cue('pickup.gem', {
        x: ev.x, y: ev.y, text: `+${ev.points}`, colors: { gold: pal.pickupGold, primary: pal.pickupCyan },
      });
      frame.juice.squash('player', 1.18, 0.86, 120);
    } else if (ev.kind === 'hit') {
      stage.vfx.cue('explode.small', { x: ev.x, y: ev.y, colors: pal.enemy });
      frame.juice.flash('player', 0xffffff, 150);
    } else if (ev.kind === 'dash') {
      stage.vfx.play('impact.hit-spark', {
        x: ev.x, y: ev.y, colors: pal.playerGlow, rotation: w.angle + Math.PI,
        shake: 0, hitstop: 0, params: { spread: 0.65, sparks: 14, sparkSpeed: 18 },
        parts: { burst: { off: true }, ring: { off: true } },
      });
    }
  }

  // Layer 1: Atmospheric backdrop & mid-ground parallax infrastructure
  stage.markLayer();
  const parX = (r.camX - WORLD_W * 0.5) * 0.22;
  const parY = (r.camY - WORLD_H * 0.5) * 0.22;
  stage.drawRect(WORLD_W * 0.5 + parX, WORLD_H * 0.5 + parY, WORLD_W + 180, WORLD_H + 180, pal.bgBottom, {
    mat: 'flat',
    alpha: 0.4,
  });

  // Layer 2: Baked multi-layer dark-metal-deck floor & armored arena bulkheads
  stage.markLayer();
  stage.drawSprite(r.deckTex, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 64, WORLD_H + 64, {
    u0: 0,
    v0: 0,
    u1: (WORLD_W + 64) / 256,
    v1: (WORLD_H + 64) / 256,
    lit: 0,
  });

  if (w.galleryFocus === null) {
    const rail = 14;
    stage.drawRect(WORLD_W * 0.5, rail * 0.5, WORLD_W, rail, pal.solidFill, { mat: 'lit' });
    stage.drawRect(WORLD_W * 0.5, WORLD_H - rail * 0.5, WORLD_W, rail, pal.solidFill, { mat: 'lit' });
    stage.drawRect(rail * 0.5, WORLD_H * 0.5, rail, WORLD_H, pal.solidFill, { mat: 'lit' });
    stage.drawRect(WORLD_W - rail * 0.5, WORLD_H * 0.5, rail, WORLD_H, pal.solidFill, { mat: 'lit' });
    const corners: readonly [number, number][] = [
      [22, 22],
      [WORLD_W - 22, 22],
      [22, WORLD_H - 22],
      [WORLD_W - 22, WORLD_H - 22],
    ];
    for (const [cx, cy] of corners) {
      stage.drawRect(cx, cy, 18, 18, pal.solidStroke, { radius: 4, mat: 'lit' });
      stage.drawCircle(cx, cy, 3.2, pal.accent, { mat: 'gloss' });
    }
  } else {
    if (w.galleryFocus === 'all' || w.galleryFocus === 'hero') {
      drawStudioPedestal(stage, w.px, w.py, 'EXO-RUNNER HERO', pal.player);
    }
    if ((w.galleryFocus === 'all' || w.galleryFocus === 'pickup') && w.orbs[0]) {
      drawStudioPedestal(stage, w.orbs[0].x, w.orbs[0].y, 'ENERGY CORE', pal.pickupCyan);
    }
    if ((w.galleryFocus === 'all' || w.galleryFocus === 'enemy') && w.drones[0]) {
      drawStudioPedestal(stage, w.drones[0].x, w.drones[0].y, 'HUNTER DRONE', pal.enemy);
    }
  }

  // Layer 3: Soft elliptical ground contact shadows
  stage.markLayer();
  const showHero = w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'hero';
  for (const o of w.orbs) {
    if (!o.active) continue;
    stage.drawRect(o.x, o.y + 16, 28, 11, 0x000000, { radius: 5.5, mat: 'shadow', alpha: 0.34, entityId: o.id });
  }
  for (const d of w.drones) {
    stage.drawRect(d.x, d.y + d.radius * 0.85, d.radius * 2.1, d.radius * 0.85, 0x000000, {
      radius: d.radius * 0.42,
      mat: 'shadow',
      alpha: 0.36,
      entityId: d.id,
    });
  }
  if (showHero) {
    stage.drawRect(w.px, w.py + 19, 34, 13, 0x000000, {
      radius: 6.5,
      mat: 'shadow',
      alpha: 0.38,
      entityId: 'player',
    });
  }

  // Layer 4: Animated baked sprite-sheet energy cores
  stage.markLayer();
  const frameIdx = Math.floor(frame.time * 8) % 4;
  const u0 = frameIdx * 0.25;
  const u1 = u0 + 0.25;
  for (const o of w.orbs) {
    if (!o.active) continue;
    const bob = Math.sin(frame.time * 4.2 + o.phase) * 2.8;
    stage.drawSprite(r.coreAtlas, o.x, o.y - 2 + bob, 36, 36, {
      u0,
      v0: 0,
      u1,
      v1: 1,
      lit: 0.35,
      glow: 0.25,
      entityId: o.id,
    });
  }

  // Layer 5: Multi-part articulated drones and Exo-Runner hero
  stage.markLayer();
  for (const d of w.drones) {
    drawArticulatedDrone(stage, d, pal);
  }
  if (showHero) {
    drawArticulatedHero(stage, w, pal, frame.time);
  }
  if (w.galleryFocus === 'all') {
    stage.vfx.showcase([
      { effect: 'pickup.coin', x: w.orbs[0]?.x ?? WORLD_W * 0.5, y: (w.orbs[0]?.y ?? WORLD_H * 0.5) - 18, options: { scale: 0.75, colors: pal.pickupCyan } },
    ], frame.time);
  }

  stage.endFrame(frame);
}
