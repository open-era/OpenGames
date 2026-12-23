import { clamp, type GameMeta, type RenderFrameContext } from '@engine';
import { createStage2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_X,
  CORE_Y,
  CORNER_PYLONS,
  WORLD_H,
  WORLD_W,
} from '../content/catalog.ts';
import type { AetherWorld, SimEvent } from '../sim/types.ts';
import { GALLERY_ROW1_XS, GALLERY_ROW1_Y } from '../sim/world.ts';
import {
  drawEnemyActor,
  drawProjectiles,
  drawSanctuaryCore,
  drawTelegraphGroundRings,
  drawVanguardHero,
} from './actors.ts';
import { bakeHealAtlas, bakeShardAtlas } from './atlases.ts';
import {
  createWorldVfxState,
  dispatchWorldVfx,
  GALLERY_ROW2_LABELS,
  GALLERY_ROW2_XS,
  GALLERY_ROW2_Y,
  renderGalleryVfxShowcase,
  type WorldVfxState,
} from './vfx.ts';

export interface AetherRenderer {
  readonly stage: Stage2D;
  readonly floorTex: Texture2DHandle;
  readonly shardAtlas: Texture2DHandle;
  readonly healAtlas: Texture2DHandle;
  readonly vfxState: WorldVfxState;
  camX: number;
  camY: number;
  camReady: boolean;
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
  const floorTex = stage.bakeTerrain('runestone-slate', 512, 512, 77);
  const shardAtlas = bakeShardAtlas(stage);
  const healAtlas = bakeHealAtlas(stage);
  return {
    stage,
    floorTex,
    shardAtlas,
    healAtlas,
    vfxState: createWorldVfxState(),
    camX: CORE_X,
    camY: CORE_Y + 72,
    camReady: false,
  };
}

function drawPedestal(
  stage: Stage2D,
  x: number,
  y: number,
  label: string,
  accentHex: number,
  width = 96,
): void {
  stage.drawRect(x, y + 26, width + 10, 22, 0x000000, { radius: 11, mat: 'shadow', alpha: 0.52 });
  stage.drawRect(x, y + 22, width, 16, 0x162136, { radius: 8, mat: 'gouache' });
  stage.drawRect(x, y + 19, width - 12, 9, 0x263552, { radius: 4.5, mat: 'lit' });
  // Sleek flat glowing accent trim strip along the pedestal rim (never intersects actor or label!)
  stage.drawRect(x, y + 15.5, width - 22, 2.8, accentHex, { radius: 1.4, mat: 'emissive', glow: 0.55 });
  stage.text.drawWorldText(x, y + 46, label, {
    size: 13.5,
    weight: 800,
    color: '#e2e8f0',
    outlineColor: 'rgba(4, 7, 16, 0.94)',
    outlineWidth: 3.8,
  });
}

function drawAbyssParallax(stage: Stage2D, camX: number, camY: number, time: number): void {
  const par1X = (camX - CORE_X) * 0.22;
  const par1Y = (camY - CORE_Y) * 0.22;
  const par2X = (camX - CORE_X) * 0.38;
  const par2Y = (camY - CORE_Y) * 0.38;

  // Deep midnight void fill
  stage.drawRect(CORE_X, CORE_Y, WORLD_W + 460, WORLD_H + 460, 0x050915, { mat: 'flat' });

  // Far parallax abyss monolith spires around all four recessed sides
  const monoliths: readonly [number, number, number, number, number][] = [
    [-24, 70, 54, 150, 0x0e1930],
    [190, -24, 74, 92, 0x111e38],
    [520, -34, 96, 86, 0x101c34],
    [850, -24, 74, 92, 0x111e38],
    [WORLD_W + 24, 90, 56, 155, 0x0e1930],
    [WORLD_W + 28, 360, 62, 165, 0x111e38],
    [WORLD_W + 20, 550, 58, 140, 0x0e1930],
    [840, WORLD_H + 26, 84, 98, 0x111e38],
    [520, WORLD_H + 34, 108, 90, 0x0f1b33],
    [200, WORLD_H + 26, 84, 98, 0x111e38],
    [-26, 330, 60, 168, 0x111e38],
    [-20, 540, 56, 140, 0x0e1930],
  ];
  const pulse = 0.42 + Math.sin(time * 2.1) * 0.14;
  for (let i = 0; i < monoliths.length; i += 1) {
    const m = monoliths[i];
    if (!m) continue;
    const mx = m[0] + par1X;
    const my = m[1] + par1Y;
    stage.drawRect(mx, my, m[2], m[3], m[4], { radius: 6, mat: 'lit' });
    stage.drawRect(mx, my, m[2] * 0.14, m[3] * 0.72, i % 2 === 0 ? 0x22d3ee : 0xa855f7, {
      radius: 2,
      mat: 'emissive',
      glow: 0.45,
      alpha: pulse,
    });
  }

  // Mid-parallax floating conduit buttress bridges connecting bastion edges to abyss
  const bridges: readonly [number, number, number, number][] = [
    [ARENA_MIN_X - 42, CORE_Y, 84, 30],
    [ARENA_MAX_X + 42, CORE_Y, 84, 30],
    [CORE_X, ARENA_MIN_Y - 38, 34, 78],
    [CORE_X, ARENA_MAX_Y + 38, 34, 78],
  ];
  for (const b of bridges) {
    stage.drawRect(b[0] + par2X * 0.35, b[1] + par2Y * 0.35, b[2], b[3], 0x15223c, { radius: 4, mat: 'gouache' });
    stage.drawRect(b[0] + par2X * 0.35, b[1] + par2Y * 0.35, b[2] * 0.78, b[3] * 0.18, 0x38bdf8, {
      radius: 2,
      mat: 'emissive',
      glow: 0.4,
      alpha: 0.55,
    });
  }
}

function drawArenaArchitecture(stage: Stage2D, floorTex: Texture2DHandle, time: number): void {
  const platW = ARENA_MAX_X - ARENA_MIN_X;
  const platH = ARENA_MAX_Y - ARENA_MIN_Y;

  // Recessed bastion foundation shadow & beveled outer stone rim
  stage.drawRect(CORE_X, CORE_Y + 12, platW + 26, platH + 26, 0x02040a, { radius: 18, mat: 'shadow', alpha: 0.72 });
  stage.drawRect(CORE_X, CORE_Y, platW + 18, platH + 18, 0x1b2944, { radius: 14, mat: 'gouache' });
  stage.drawRect(CORE_X, CORE_Y, platW + 6, platH + 6, 0x0c1426, { radius: 10, mat: 'lit' });

  // Baked runestone-slate floor with midnight indigo tint for high-contrast combat readability
  stage.drawSprite(floorTex, CORE_X, CORE_Y, platW, platH, {
    u0: 0,
    v0: 0,
    u1: platW / 240,
    v1: platH / 240,
    tint: 0x52658a,
    lit: 0.15,
  });

  // Subtle dark slate atmospheric wash to unify floor tiles and keep actors popping
  stage.drawRect(CORE_X, CORE_Y, platW, platH, 0x091022, { radius: 8, mat: 'flat', alpha: 0.46 });

  // Architectural diagonal rune conduits linking all 4 corner pylons to the Sanctuary Core
  const conduitGlow = 0.38 + Math.sin(time * 3.0) * 0.12;
  for (const pylon of CORNER_PYLONS) {
    const px = pylon[0];
    const py = pylon[1];
    const dx = CORE_X - px;
    const dy = CORE_Y - py;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const midX = (px + CORE_X) * 0.5;
    const midY = (py + CORE_Y) * 0.5;
    stage.drawCapsule(midX, midY, len - 36, 5.2, ang, 0x121d35, { mat: 'lit', alpha: 0.85 });
    stage.drawCapsule(midX, midY, len - 44, 1.8, ang, 0x22d3ee, {
      mat: 'emissive',
      glow: 0.35,
      alpha: conduitGlow,
    });
  }

  // Cardinal floor channel inlays
  stage.drawCapsule(CORE_X, CORE_Y, platW - 72, 4.2, 0, 0x14203a, { mat: 'lit', alpha: 0.7 });
  stage.drawCapsule(CORE_X, CORE_Y, platH - 64, 4.2, Math.PI * 0.5, 0x14203a, { mat: 'lit', alpha: 0.7 });

  // Concentric Sanctuary Core architectural rings
  stage.drawRing(CORE_X, CORE_Y, 132, 3.0, 0x1e3152, { mat: 'lit', alpha: 0.72 });
  stage.drawRing(CORE_X, CORE_Y, 132, 1.2, 0x38bdf8, { mat: 'emissive', glow: 0.3, alpha: 0.38 });
  stage.drawRing(CORE_X, CORE_Y, 74, 2.4, 0x1f365c, { mat: 'lit', alpha: 0.8 });
  stage.drawRing(CORE_X, CORE_Y, 74, 1.4, 0x22d3ee, { mat: 'emissive', glow: 0.38, alpha: 0.48 });

  // Perimeter neon-trim rail accents
  stage.drawRect(CORE_X, ARENA_MIN_Y + 3, platW - 28, 3, 0x22d3ee, { mat: 'emissive', glow: 0.35, alpha: 0.42 });
  stage.drawRect(CORE_X, ARENA_MAX_Y - 3, platW - 28, 3, 0x22d3ee, { mat: 'emissive', glow: 0.35, alpha: 0.42 });
  stage.drawRect(ARENA_MIN_X + 3, CORE_Y, 3, platH - 28, 0xa855f7, { mat: 'emissive', glow: 0.35, alpha: 0.42 });
  stage.drawRect(ARENA_MAX_X - 3, CORE_Y, 3, platH - 28, 0xa855f7, { mat: 'emissive', glow: 0.35, alpha: 0.42 });

  // 4 Sculpted Corner Pylons with glowing arcane braziers
  for (const pylon of CORNER_PYLONS) {
    const px = pylon[0];
    const py = pylon[1];
    stage.drawRect(px, py + 7, 34, 18, 0x000000, { radius: 9, mat: 'shadow', alpha: 0.45 });
    stage.drawPoly(px, py, 19, 8, Math.PI * 0.125, 0x1e293b, { mat: 'gouache' });
    stage.drawPoly(px, py, 13, 6, time * 0.4, 0x334155, { mat: 'lit' });
    stage.drawRing(px, py, 9.5, 1.8, 0xf59e0b, { mat: 'gloss' });
    stage.drawCircle(px, py, 5.0, 0x22d3ee, { mat: 'emissive', glow: 0.75 });
  }
}

function updateCamera(w: AetherWorld, r: AetherRenderer): void {
  const stage = r.stage;
  if (w.galleryFocus !== null) {
    const single = w.galleryFocus !== 'all';
    stage.camera.width = single ? 480 : 980;
    stage.camera.height = single ? 270 : 551.25;
    stage.camera.x = CORE_X;
    stage.camera.y = single ? CORE_Y : 307;
    stage.camera.zoom = 1;
    return;
  }

  stage.camera.width = CAM_VIEW_W;
  stage.camera.height = CAM_VIEW_H;
  stage.camera.zoom = 1;

  // Clamp camera with recessed abyss margins visible near arena boundaries
  const minX = 290;
  const maxX = WORLD_W - 290;
  const minY = 154;
  const maxY = WORLD_H - 154;
  const targetX = clamp(w.px + w.vx * 0.12, minX, maxX);
  const targetY = clamp(w.py + w.vy * 0.12, minY, maxY);

  if (!r.camReady) {
    r.camX = targetX;
    r.camY = targetY;
    r.camReady = true;
  } else {
    r.camX += (targetX - r.camX) * 0.13;
    r.camY += (targetY - r.camY) * 0.13;
  }
  stage.camera.x = r.camX;
  stage.camera.y = r.camY;
}

function renderGalleryScene(w: AetherWorld, frame: RenderFrameContext, r: AetherRenderer): void {
  const stage = r.stage;
  const pal = stage.palette;
  const isAll = w.galleryFocus === 'all';

  // Layer 1: Dark studio backdrop
  stage.markLayer();
  stage.drawRect(CORE_X, CORE_Y, WORLD_W + 400, WORLD_H + 400, 0x060a16, { mat: 'flat' });

  // Layer 2: Runestone studio floor mat & pedestals
  stage.markLayer();
  stage.drawSprite(r.floorTex, CORE_X, CORE_Y, WORLD_W + 120, WORLD_H + 120, {
    u0: 0,
    v0: 0,
    u1: 4,
    v1: 2.5,
    tint: 0x3a4968,
    lit: 0.1,
  });
  stage.drawRect(CORE_X, CORE_Y, WORLD_W + 120, WORLD_H + 120, 0x080d1d, { mat: 'flat', alpha: 0.62 });

  if (isAll) {
    const row1Meta: readonly [number, string, number][] = [
      [GALLERY_ROW1_XS[0] ?? 128, 'VANGUARD HERO', 0x22d3ee],
      [GALLERY_ROW1_XS[1] ?? 258.6, 'SANCTUARY CORE', 0x38bdf8],
      [GALLERY_ROW1_XS[2] ?? 389.3, 'SWARM WISP', 0xf43f5e],
      [GALLERY_ROW1_XS[3] ?? 520, 'SENTINEL', 0xf59e0b],
      [GALLERY_ROW1_XS[4] ?? 650.7, 'MORTAR BRUTE', 0xf97316],
      [GALLERY_ROW1_XS[5] ?? 781.3, 'STORM WARDEN', 0xc084fc],
      [GALLERY_ROW1_XS[6] ?? 912, 'SHARD & MEND', 0x34d399],
    ];
    for (const item of row1Meta) {
      drawPedestal(stage, item[0], GALLERY_ROW1_Y + 6, item[1], item[2], 96);
    }

    // Subtle divider bar between Actor Row 1 and OpenVFX Row 2
    stage.drawRect(CORE_X, 306, 860, 2, 0x22d3ee, { mat: 'emissive', glow: 0.25, alpha: 0.28 });

    const row2Accents: readonly number[] = [
      0x22d3ee, 0x00f5ff, 0xfde047, 0xf97316, 0x818cf8, 0xf43f5e, 0x34d399, 0xc084fc,
    ];
    for (let i = 0; i < GALLERY_ROW2_XS.length; i += 1) {
      drawPedestal(
        stage,
        GALLERY_ROW2_XS[i] ?? 104,
        GALLERY_ROW2_Y + 8,
        GALLERY_ROW2_LABELS[i] ?? 'VFX',
        row2Accents[i] ?? 0x38bdf8,
        94,
      );
    }
  } else {
    drawPedestal(stage, CORE_X, CORE_Y + 8, w.galleryFocus?.toUpperCase() ?? 'ASSET', 0x22d3ee, 128);
  }

  // Layer 3: Contact shadows beneath Row 1 actors
  stage.markLayer();
  if (isAll || w.galleryFocus === 'hero') {
    stage.drawRect(w.px, w.py + 14, 34, 12, 0x000000, { radius: 6, mat: 'shadow', alpha: 0.4 });
  }
  if (isAll || w.galleryFocus === 'core') {
    const cx = isAll ? (GALLERY_ROW1_XS[1] ?? 258.6) : CORE_X;
    const cy = isAll ? GALLERY_ROW1_Y : CORE_Y;
    stage.drawRect(cx, cy + 16, 48, 16, 0x000000, { radius: 8, mat: 'shadow', alpha: 0.42 });
  }
  for (const e of w.enemies) {
    stage.drawRect(e.x, e.y + 15, e.radius * 1.9, e.radius * 0.72, 0x000000, { radius: 7, mat: 'shadow', alpha: 0.4 });
  }

  // Layer 4: Core & Pickups (raised cleanly above pedestal bar!)
  stage.markLayer();
  if (isAll || w.galleryFocus === 'core') {
    const cx = isAll ? (GALLERY_ROW1_XS[1] ?? 258.6) : CORE_X;
    const cy = isAll ? GALLERY_ROW1_Y - 12 : CORE_Y - 10;
    drawSanctuaryCore(stage, cx, cy, 1.0, w.coreSpin, 0, false);
  }
  const frameIdx = Math.floor(frame.time * 8) % 4;
  const u0 = frameIdx * 0.25;
  const u1 = u0 + 0.25;
  for (const pk of w.pickups) {
    const bob = Math.sin(frame.time * 4 + pk.phase) * 2.5;
    stage.drawSprite(pk.kind === 'heal' ? r.healAtlas : r.shardAtlas, pk.x, pk.y - 12 + bob, 36, 36, {
      u0,
      v0: 0,
      u1,
      v1: 1,
      lit: 0.35,
      glow: 0.25,
      entityId: pk.id,
    });
  }

  // Layer 5: Articulated Row 1 Actors (NO combat HP bars!) + Row 2 OpenVFX Showcase
  stage.markLayer();
  if (isAll || w.galleryFocus === 'hero') {
    drawVanguardHero(stage, w, pal, frame.time, -16);
  }
  for (const e of w.enemies) {
    drawEnemyActor(stage, e, frame.time, false, -16, true);
  }
  if (isAll) {
    renderGalleryVfxShowcase(stage, frame.time);
  }

  stage.endFrame(frame);
}

export function renderAetherWorld(
  w: AetherWorld,
  frame: RenderFrameContext,
  r: AetherRenderer,
  events: readonly SimEvent[],
): void {
  const stage = r.stage;
  updateCamera(w, r);
  stage.beginFrame(frame);

  if (w.galleryFocus !== null) {
    renderGalleryScene(w, frame, r);
    return;
  }

  const pal = stage.palette;

  // Dispatch all 8 OpenVFX categories from sim events (zero manual particle pools!)
  dispatchWorldVfx(stage, w, frame, events, r.vfxState);

  // Layer 1: Deep cyber-arcane abyss & dual-parallax monolith pillars
  stage.markLayer();
  drawAbyssParallax(stage, r.camX, r.camY, frame.time);

  // Layer 2: Midnight runestone-slate bastion floor, diagonal conduits & corner pylons
  stage.markLayer();
  drawArenaArchitecture(stage, r.floorTex, frame.time);

  // Layer 3: Ground contact shadows & telegraph warning rings
  stage.markLayer();
  drawTelegraphGroundRings(stage, w);
  stage.drawRect(CORE_X, CORE_Y + 22, 68, 24, 0x000000, { radius: 12, mat: 'shadow', alpha: 0.45 });
  for (const pk of w.pickups) {
    stage.drawRect(pk.x, pk.y + 15, 26, 10, 0x000000, { radius: 5, mat: 'shadow', alpha: 0.36, entityId: pk.id });
  }
  for (const e of w.enemies) {
    stage.drawRect(e.x, e.y + e.radius * 0.85, e.radius * 2.1, e.radius * 0.82, 0x000000, {
      radius: e.radius * 0.4,
      mat: 'shadow',
      alpha: 0.42,
      entityId: e.id,
    });
  }
  stage.drawRect(w.px, w.py + 19, 36, 13, 0x000000, {
    radius: 6.5,
    mat: 'shadow',
    alpha: 0.42,
    entityId: 'player',
  });

  // Layer 4: Sanctuary Core, animated baked-atlas pickups, and 1:1 physics-synced projectiles
  stage.markLayer();
  drawSanctuaryCore(stage, CORE_X, CORE_Y, w.coreHp / Math.max(1, w.coreMaxHp), w.coreSpin, w.coreHitFlash, true);

  const frameIdx = Math.floor(frame.time * 8) % 4;
  const u0 = frameIdx * 0.25;
  const u1 = u0 + 0.25;
  for (const pk of w.pickups) {
    const bob = Math.sin(frame.time * 4.5 + pk.phase) * 2.8;
    stage.drawSprite(pk.kind === 'heal' ? r.healAtlas : r.shardAtlas, pk.x, pk.y - 2 + bob, 34, 34, {
      u0,
      v0: 0,
      u1,
      v1: 1,
      lit: 0.35,
      glow: 0.28,
      entityId: pk.id,
    });
  }
  drawProjectiles(stage, w);

  // Layer 5: Multi-part articulated enemies & Vanguard hero + OpenVFX effects
  stage.markLayer();
  for (const e of w.enemies) {
    drawEnemyActor(stage, e, frame.time, true, 0, false);
  }
  drawVanguardHero(stage, w, pal, frame.time, 0);

  // Explicitly draw OpenVFX layer before optional transient world banners
  stage.vfx.draw();

  // Transient wave banner strictly suppressed when not in active play (pristine Title vista!)
  if (frame.mode === 'playing' && w.waveBannerTimer > 0) {
    const alpha = Math.min(1, w.waveBannerTimer * 1.2);
    const bossWave = w.wave >= 3 && w.wave % 2 === 1;
    const bannerText = bossWave
      ? `WAVE ${String(w.wave).padStart(2, '0')} · STORM WARDEN APPROACHING`
      : `WAVE ${String(w.wave).padStart(2, '0')} · BASTION SURGE`;
    stage.text.drawWorldText(stage.camera.x, stage.camera.y - 102, bannerText, {
      size: 20,
      weight: 900,
      color: bossWave ? '#e9d5ff' : '#cffafe',
      outlineColor: 'rgba(5, 8, 20, 0.92)',
      outlineWidth: 5,
      alpha,
    });
  }

  stage.endFrame(frame);
}
