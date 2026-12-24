import { clamp, getArtStyleRecipe, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import {
  ARENA_H,
  ARENA_MARGIN,
  ARENA_W,
  COLORS,
  CORE_HEAL_RADIUS,
  VIEW_H,
  VIEW_W,
} from '../content/waves.ts';
import { galleryLabel } from '../sim/inspect.ts';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';
import { BastionFx, setPopupSink } from './fx.ts';
import {
  bakeShardAtlas,
  bakeSigilAtlas,
  drawBruteRig,
  drawCoreRig,
  drawHeroRig,
  drawPickupRig,
  drawSentinelRig,
  drawWardenRig,
  drawWispRig,
} from './rigs.ts';

export interface BastionRenderer2D {
  readonly stage: Stage2D;
  readonly deckTex: Texture2DHandle;
  readonly slateTex: Texture2DHandle;
  readonly sigilTex: Texture2DHandle;
  readonly shardAtlas: Texture2DHandle;
  readonly fx: BastionFx;
  camX: number;
  camY: number;
  camReady: boolean;
  lastFrameId: number;
  lastMode: string;
  shakeZoom: number;
  lastAnchorTime: number;
  lastViewW: number;
  lastViewH: number;
}

export function setupBastionRenderer2D(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  meta: GameMeta,
): BastionRenderer2D | null {
  // onAudio scores all events; all VFX are hand-built in fx.ts (Arm A control: zero OpenVFX).
  const stage = createStage2D(canvas, overlay, meta, { unit: 24, sound: false });
  if (!stage) return null;
  const art = getArtStyleRecipe(meta.artStyle);
  const deckTex = stage.bakeTerrain(art.terrain2dKind, 512, 512, 42);
  const slateTex = stage.bakeTerrain('runestone-slate', 512, 512, 7);
  const sigilTex = bakeSigilAtlas(stage);
  const shardAtlas = bakeShardAtlas(stage);
  return {
    stage,
    deckTex,
    slateTex,
    sigilTex,
    shardAtlas,
    fx: new BastionFx(),
    camX: ARENA_W * 0.5,
    camY: ARENA_H * 0.5,
    camReady: false,
    lastFrameId: -1,
    lastMode: '',
    shakeZoom: 1,
    lastAnchorTime: 0,
    lastViewW: 1280,
    lastViewH: 720,
  };
}

const PEDESTAL_POS: Readonly<Record<string, readonly [number, number]>> = {
  hero: [600, 430],
  wisp: [580, 118],
  sentinel: [740, 118],
  brute: [900, 118],
  warden: [1062, 118],
  core: [300, 118],
  shard: [160, 118],
  heal: [225, 118],
  bolt: [118, 300],
  slash: [262, 300],
  hit: [398, 300],
  blast: [538, 300],
  dash: [676, 300],
  telegraph: [818, 300],
  pickup: [958, 300],
  overdrive: [1082, 300],
};

function drawPedestal(stage: Stage2D, x: number, y: number, label: string, accent: number, r: number): void {
  stage.drawRect(x, y + r + 12, r * 3.1, r * 0.62, 0x000000, { radius: r * 0.3, mat: 'shadow', alpha: 0.5 });
  stage.drawRect(x, y + r + 5, r * 2.9, r * 0.56, 0x1b2742, { radius: r * 0.28, mat: 'gouache' });
  stage.drawRect(x, y + r + 1, r * 2.6, r * 0.4, 0x2f456b, { radius: r * 0.2, mat: 'lit' });
  stage.drawRing(x, y + r + 6, r * 1.28, 2.2, accent, { mat: 'gloss', glow: 0.35 });
  stage.drawRect(x, y + r + 30, r * 3.5, 20, 0x0a1226, { radius: 6, mat: 'flat', alpha: 0.84 });
  stage.drawRect(x, y + r + 41, r * 2.6, 1.6, accent, { radius: 0.8, mat: 'gloss', alpha: 0.8 });
  stage.text.drawWorldText(x, y + r + 30, label, {
    size: 11, weight: 800, color: '#e6f6ff', outlineColor: 'rgba(5,8,18,0.9)', outlineWidth: 3,
  });
}

function drawGalleryStage(stage: Stage2D, r: BastionRenderer2D, w: BastionWorld, frame: RenderFrameContext): void {
  const focus = w.galleryFocus;
  const pal = stage.palette;
  const single = focus !== 'all';
  stage.camera.width = single ? 600 : 1084;
  stage.camera.height = single ? 338 : 610;
  if (single && focus && PEDESTAL_POS[focus]) {
    const p = PEDESTAL_POS[focus];
    stage.camera.x = p[0];
    stage.camera.y = p[1] + 36;
  } else {
    stage.camera.x = ARENA_W * 0.5;
    stage.camera.y = ARENA_H * 0.5;
  }
  stage.camera.zoom = 1;
  const t = frame.realTime;

  // Layer 1: backdrop wash + studio light pools
  stage.markLayer();
  stage.drawRect(ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W + 220, ARENA_H + 220, pal.bgBottom, { mat: 'flat', alpha: 0.5 });
  stage.drawCircle(600, 470, 260, 0x1a3a7a, { mat: 'flat', alpha: 0.2 });
  stage.drawCircle(600, 120, 420, 0x2a1650, { mat: 'flat', alpha: 0.16 });

  // Layer 2: slate gallery floor + frame
  stage.markLayer();
  stage.drawSprite(r.slateTex, ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W + 40, ARENA_H + 40, {
    u0: 0, v0: 0, u1: (ARENA_W + 40) / 130, v1: (ARENA_H + 40) / 130, lit: 0.08, tint: 0x657c95,
  });
  stage.drawRect(ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W, ARENA_H, 0x060a18, { mat: 'flat', alpha: 0.34 });
  stage.drawRect(ARENA_W * 0.5, 8, ARENA_W, 6, 0x141d34, { mat: 'gouache' });
  stage.drawRect(ARENA_W * 0.5, ARENA_H - 8, ARENA_W, 6, 0x141d34, { mat: 'gouache' });
  stage.text.drawWorldText(stage.camera.x, stage.camera.y - stage.camera.height * 0.5 + (single ? 15 : 16), galleryLabel(focus), {
    size: single ? 12 : 15, weight: 900, color: '#dff8ff', outlineColor: 'rgba(4,8,20,0.92)', outlineWidth: 4,
  });

  // Layer 3: pedestals + sigil
  stage.markLayer();
  if (!single) {
    stage.drawSprite(r.sigilTex, 640, 560, 280, 280, { alpha: 0.22, lit: 0 });
    stage.drawSprite(r.sigilTex, 640, 560, 210, 210, { rotation: t * 0.2, alpha: 0.22, lit: 0 });
    drawPedestal(stage, 150, 470, 'ARCANE VANGUARD', pal.player, 26);
    drawPedestal(stage, 580, 118, 'SWARM WISP', pal.enemy, 24);
    drawPedestal(stage, 740, 118, 'SENTINEL', COLORS.magentaSoft, 26);
    drawPedestal(stage, 900, 118, 'MORTAR BRUTE', COLORS.hazardAmber, 30);
    drawPedestal(stage, 1062, 118, 'STORM WARDEN', COLORS.violet, 36);
    drawPedestal(stage, 300, 118, 'SANCTUARY CORE', COLORS.cyan, 28);
    drawPedestal(stage, 160, 118, 'CRYSTAL SHARD', pal.pickupCyan, 18);
    drawPedestal(stage, 225, 118, 'HEAL RELIC', COLORS.emerald, 18);
    drawPedestal(stage, 118, 300, '1 · ARCANE BOLT', pal.playerGlow, 26);
    drawPedestal(stage, 262, 300, '2 · BLADE SLASH', 0x9fefff, 40);
    drawPedestal(stage, 398, 300, '3 · HIT SPARKS', 0xfff0a8, 32);
    drawPedestal(stage, 538, 300, '4 · DEATH BLAST', COLORS.hazardAmber, 46);
    drawPedestal(stage, 676, 300, '5 · DASH TRAIL', pal.player, 32);
    drawPedestal(stage, 818, 300, '6 · TELEGRAPH 1.18s', 0xffd166, 46);
    drawPedestal(stage, 958, 300, '7 · PICKUP + HEAL', pal.pickupCyan, 38);
    drawPedestal(stage, 1082, 300, '8 · OVERDRIVE', 0xfff2b0, 50);
  } else if (focus) {
    const accent = focus === 'warden' ? COLORS.violet : focus === 'core' || focus === 'shard' || focus === 'bolt' || focus === 'pickup' ? COLORS.cyan : focus === 'heal' ? COLORS.emerald : focus === 'overdrive' || focus === 'hit' ? 0xfff2b0 : pal.player;
    drawPedestal(stage, 600, 430, galleryLabel(focus), accent, 34);
  }

  // Layer 4: contact shadows + telegraphs
  stage.markLayer();
  for (const e of w.enemies) {
    stage.drawRect(e.x, e.y + e.radius * 0.82, e.radius * 2.05, e.radius * 0.8, 0x000000, { radius: e.radius * 0.38, mat: 'shadow', alpha: 0.42 });
  }
  for (const p of w.pickups) {
    stage.drawRect(p.x, p.y + 11, 20, 8, 0x000000, { radius: 4, mat: 'shadow', alpha: 0.36 });
  }
  if (focus === 'all' || focus === 'hero') {
    stage.drawRect(w.px, w.py + 22, 42, 15, 0x000000, { radius: 7, mat: 'shadow', alpha: 0.45 });
  }
  r.fx.drawTelegraphs(stage, w, t);

  // Layer 5: actors
  stage.markLayer();
  drawCoreRig(stage, w.coreX, w.coreY, w.coreHp, w.coreMaxHp, w.corePulse, w.coreHitFlash, t);
  for (const p of w.pickups) drawPickupRig(stage, p, r.shardAtlas, t);
  for (const e of w.enemies) {
    if (e.kind === 'wisp') drawWispRig(stage, e, pal, t);
    else if (e.kind === 'sentinel') drawSentinelRig(stage, e, pal, t);
    else if (e.kind === 'brute') drawBruteRig(stage, e, pal, t);
    else drawWardenRig(stage, e, pal, t);
  }
  if (focus === 'all' || focus === 'hero') {
    drawHeroRig(stage, {
      px: w.px, py: w.py, aimAngle: w.aimAngle, stridePhase: w.stridePhase, vx: 0, vy: 0,
      invuln: 0, dashTimer: 0, overdriveTimer: 0, slashTimer: w.slashTimer, slashAngle: w.slashAngle,
      overdrive: false,
    }, pal, t);
  } else if (focus === 'overdrive') {
    drawHeroRig(stage, {
      px: 600, py: 430, aimAngle: -0.42, stridePhase: 1.2, vx: 0, vy: 0,
      invuln: 0, dashTimer: 0, overdriveTimer: 2.5, slashTimer: 0, slashAngle: 0, overdrive: true,
    }, pal, t);
  }

  // Layer 6: VFX front
  stage.markLayer();
  r.fx.drawFront(stage, w, t, pal);
}

function updateCamera(w: BastionWorld, r: BastionRenderer2D): void {
  const stage = r.stage;
  stage.camera.zoom = 1;
  if (w.galleryFocus !== null) return;
  stage.camera.width = VIEW_W;
  stage.camera.height = VIEW_H;
  const targetX = clamp(w.camX, VIEW_W * 0.5, ARENA_W - VIEW_W * 0.5);
  const targetY = clamp(w.camY, VIEW_H * 0.5, ARENA_H - VIEW_H * 0.5);
  if (!r.camReady) {
    r.camX = targetX;
    r.camY = targetY;
    r.camReady = true;
  } else {
    r.camX += (targetX - r.camX) * 0.22;
    r.camY += (targetY - r.camY) * 0.22;
  }
  stage.camera.x = r.camX;
  stage.camera.y = r.camY;
}

function drawArena(stage: Stage2D, r: BastionRenderer2D, w: BastionWorld, frame: RenderFrameContext, pal: Stage2D['palette']): void {
  const t = frame.realTime;

  // Layer 1: atmospheric parallax backdrop
  stage.markLayer();
  const parX = (r.camX - ARENA_W * 0.5) * 0.16;
  const parY = (r.camY - ARENA_H * 0.5) * 0.16;
  stage.drawRect(ARENA_W * 0.5 + parX, ARENA_H * 0.5 + parY, ARENA_W + 420, ARENA_H + 420, pal.bgBottom, { mat: 'flat', alpha: 0.5 });
  for (let i = 0; i < 5; i += 1) {
    const nx = ((i * 300 + t * (6 + i * 2)) % (ARENA_W + 320)) - 160 + parX;
    const ny = 96 + i * 128 + Math.sin(t * 0.3 + i) * 22 + parY;
    stage.drawCircle(nx, ny, 104 + i * 16, i % 2 === 0 ? 0x22307a : 0x5a1e6e, { mat: 'flat', alpha: 0.14 });
  }

  // Layer 2: baked slate-and-rune arena floor + machinery borders
  stage.markLayer();
  stage.drawSprite(r.slateTex, ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W + 24, ARENA_H + 24, {
    u0: 0, v0: 0, u1: (ARENA_W + 24) / 120, v1: (ARENA_H + 24) / 120, lit: 0.08, tint: 0x6f879f,
  });
  // Dark-metal deck inlay band around the sanctuary (second baked terrain texture)
  stage.drawSprite(r.deckTex, ARENA_W * 0.5, ARENA_H * 0.5, 560, 360, {
    u0: 0, v0: 0, u1: 1.1, v1: 0.75, alpha: 0.42, lit: 0.2,
  });
  stage.drawRect(ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W, ARENA_H, 0x070c1c, { mat: 'flat', alpha: 0.2 });

  // Layer 3: inlaid arcane circle + containment ring
  stage.markLayer();
  stage.drawSprite(r.sigilTex, w.coreX, w.coreY, 250, 250, { rotation: t * 0.05, alpha: 0.6, lit: 0, tint: 0x8fd8ff });
  stage.drawSprite(r.sigilTex, w.coreX, w.coreY, 170, 170, { rotation: -t * 0.08, alpha: 0.3, lit: 0 });
  stage.drawRing(w.coreX, w.coreY, 150, 3.0, 0x263c64, { mat: 'lit', alpha: 0.85 });
  stage.drawRing(w.coreX, w.coreY, 150, 1.3, COLORS.cyan, { mat: 'gloss', glow: 0.3, alpha: 0.42 + 0.14 * Math.sin(t * 2) });

  // Perimeter walls: sculpted bulkhead rim + rune rails + pylons
  const m = ARENA_MARGIN;
  stage.drawRect(ARENA_W * 0.5, m * 0.5, ARENA_W, m, 0x141d34, { mat: 'gouache' });
  stage.drawRect(ARENA_W * 0.5, ARENA_H - m * 0.5, ARENA_W, m, 0x141d34, { mat: 'gouache' });
  stage.drawRect(m * 0.5, ARENA_H * 0.5, m, ARENA_H, 0x141d34, { mat: 'gouache' });
  stage.drawRect(ARENA_W - m * 0.5, ARENA_H * 0.5, m, ARENA_H, 0x141d34, { mat: 'gouache' });
  const rail = 0.55 + 0.25 * Math.sin(t * 2.4);
  stage.drawRect(ARENA_W * 0.5, m + 1.5, ARENA_W - m * 2, 2.2, COLORS.cyan, { mat: 'gloss', glow: 0.35, alpha: rail });
  stage.drawRect(ARENA_W * 0.5, ARENA_H - m - 1.5, ARENA_W - m * 2, 2.2, COLORS.cyan, { mat: 'gloss', glow: 0.35, alpha: rail });
  stage.drawRect(m + 1.5, ARENA_H * 0.5, 2.2, ARENA_H - m * 2, COLORS.cyan, { mat: 'gloss', glow: 0.35, alpha: rail });
  stage.drawRect(ARENA_W - m - 1.5, ARENA_H * 0.5, 2.2, ARENA_H - m * 2, COLORS.cyan, { mat: 'gloss', glow: 0.35, alpha: rail });
  const corners: readonly [number, number][] = [
    [m + 10, m + 10], [ARENA_W - m - 10, m + 10], [m + 10, ARENA_H - m - 10], [ARENA_W - m - 10, ARENA_H - m - 10],
  ];
  for (const [cx, cy] of corners) {
    stage.drawPoly(cx, cy, 17, 6, 0, 0x22314e, { mat: 'gouache' });
    stage.drawPoly(cx, cy, 9, 4, t * 0.6, COLORS.magenta, { mat: 'gloss', glow: 0.4, alpha: 0.85 });
    stage.drawCircle(cx, cy, 3.4, 0xffe0f0, { mat: 'gloss', glow: 0.45 });
  }
  for (const [px, py] of [[ARENA_W * 0.5, m + 6], [ARENA_W * 0.5, ARENA_H - m - 6], [m + 6, ARENA_H * 0.5], [ARENA_W - m - 6, ARENA_H * 0.5]] as const) {
    const vertical = px === m + 6 || px === ARENA_W - m - 6;
    stage.drawRect(px, py, 46, 14, 0x1c2946, { radius: 5, rotation: vertical ? Math.PI * 0.5 : 0, mat: 'gouache' });
    stage.drawCircle(px, py, 4.2, COLORS.violet, { mat: 'gloss', glow: 0.4 });
  }
  // Sanctuary healing aura ring
  const healPulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  stage.drawRing(w.coreX, w.coreY, CORE_HEAL_RADIUS, 2.2, COLORS.emeraldSoft, { mat: 'gloss', glow: 0.35, alpha: 0.28 + 0.14 * healPulse });
  stage.drawCircle(w.coreX, w.coreY, CORE_HEAL_RADIUS * 0.92, COLORS.emerald, { mat: 'flat', alpha: 0.045 + 0.02 * healPulse });

  // Layer 4: telegraph floor decals (category 6) + contact shadows
  stage.markLayer();
  r.fx.drawTelegraphs(stage, w, t);

  stage.markLayer();
  for (const p of w.pickups) {
    if (!p.active) continue;
    stage.drawRect(p.x, p.y + 10, p.kind === 'shard' ? 18 : 24, 8, 0x000000, { radius: 4, mat: 'shadow', alpha: 0.36, entityId: p.id });
  }
  for (const e of w.enemies) {
    if (!e.active) continue;
    stage.drawRect(e.x, e.y + e.radius * 0.8, e.radius * 2.05, e.radius * 0.82, 0x000000, { radius: e.radius * 0.4, mat: 'shadow', alpha: 0.42, entityId: e.id });
  }
  stage.drawRect(w.px, w.py + 20, 46, 17, 0x000000, { radius: 8, mat: 'shadow', alpha: 0.48, entityId: 'player' });
}

export function renderBastion2D(
  w: BastionWorld,
  frame: RenderFrameContext,
  r: BastionRenderer2D,
  events: readonly BastionEvent[],
): void {
  const stage = r.stage;
  const pal = stage.palette;

  // Fresh world / restart / scene switch detection.
  const runKey = frame.runId ?? 0;
  if (r.lastFrameId !== -1 && runKey !== r.lastFrameId) {
    r.fx.reset();
    r.camReady = false;
    stage.text.clearPopups();
  }
  // A restart keeps the runId but rewinds sim time.
  if (frame.mode === 'playing' && frame.time + 0.25 < r.lastAnchorTime) {
    r.fx.reset();
    r.camReady = false;
    stage.text.clearPopups();
  }
  if (frame.mode === 'playing') r.lastAnchorTime = frame.time;
  if (r.lastMode === 'title' && frame.mode === 'playing') {
    r.fx.reset();
    r.camReady = false;
    stage.text.clearPopups();
  }
  r.lastFrameId = runKey;
  r.lastMode = frame.mode;

  const viewW = Math.max(1, frame.width);
  const viewH = Math.max(1, frame.height);
  updateCamera(w, r);

  // Feed simulation events into the manual FX field (only while playing).
  setPopupSink(stage.text);
  const realDt = r.lastViewW === viewW && r.lastViewH === viewH ? 1 / 60 : 1 / 60;
  r.lastViewW = viewW;
  r.lastViewH = viewH;
  if (w.galleryFocus === null) {
    if (frame.mode === 'playing') {
      r.fx.onEvents(events, w, frame, pal);
      r.fx.update(realDt, w);
    }
  } else {
    r.fx.update(realDt, w);
  }

  stage.beginFrame(frame);

  if (w.galleryFocus !== null) {
    drawGalleryStage(stage, r, w, frame);
    stage.endFrame(frame);
    if (frame.mode === 'playing' && w.galleryFocus === 'all') {
      stage.text.drawScreenText(viewW * 0.5, viewH - 18, 'AETHER BASTION · STUDIO GALLERY · HERO / ENEMIES / BOSS / PICKUPS / 8 VFX CATEGORIES', {
        size: 12, weight: 800, align: 'center', baseline: 'middle', color: '#9fe6ff', outlineColor: 'rgba(4,8,20,0.9)', outlineWidth: 3.5, alpha: 0.9,
      });
    }
    return;
  }

  // Subtle punch zoom during overdrive / victory
  const targetZoom = frame.reducedMotion ? 1 : w.overdriveTimer > 0 ? 1.03 : frame.mode === 'victory' ? 1.05 : 1;
  r.shakeZoom += (targetZoom - r.shakeZoom) * 0.12;
  stage.camera.zoom = r.shakeZoom;

  drawArena(stage, r, w, frame, pal);

  // Layer 5: sanctuary core, enemies, hero, pickups
  stage.markLayer();
  drawCoreRig(stage, w.coreX, w.coreY, w.coreHp, w.coreMaxHp, w.corePulse, w.coreHitFlash, frame.realTime);
  for (const e of w.enemies) {
    if (!e.active) continue;
    if (e.kind === 'wisp') drawWispRig(stage, e, pal, frame.realTime);
    else if (e.kind === 'sentinel') drawSentinelRig(stage, e, pal, frame.realTime);
    else if (e.kind === 'brute') drawBruteRig(stage, e, pal, frame.realTime);
    else drawWardenRig(stage, e, pal, frame.realTime);
  }
  if (frame.mode !== 'gameover') {
    drawHeroRig(stage, {
      px: w.px, py: w.py, aimAngle: w.aimAngle, stridePhase: w.stridePhase, vx: w.vx, vy: w.vy,
      invuln: w.invuln, dashTimer: w.dashTimer, overdriveTimer: w.overdriveTimer, slashTimer: w.slashTimer,
      slashAngle: w.slashAngle, overdrive: w.overdriveTimer > 0,
    }, pal, frame.realTime);
  }
  for (const p of w.pickups) drawPickupRig(stage, p, r.shardAtlas, frame.realTime);

  // Layer 6: VFX front (bolts, slash arc, trails, lightning, pulses, particles)
  stage.markLayer();
  r.fx.drawFront(stage, w, frame.realTime, pal);

  // Dotted aim ray so twin-stick aim reads on screen
  if (frame.mode === 'playing') {
    const ax = Math.cos(w.aimAngle);
    const ay = Math.sin(w.aimAngle);
    for (let i = 1; i <= 4; i += 1) {
      const d = 36 + i * 15;
      stage.drawCircle(w.px + ax * d, w.py + ay * d, 2.0 - i * 0.25, pal.playerGlow, { mat: 'gloss', alpha: 0.32 - i * 0.05, glow: 0.2 });
    }
  }

  stage.endFrame(frame);
  r.fx.drawOverlay(stage, w, frame);
}
