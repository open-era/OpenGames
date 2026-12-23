import { lerpColorHex, type Palette2D, type Stage2D, type Texture2DHandle } from '@engine/2d';
import { ARENA_MARGIN, CORE_RADIUS, SPAWN_GATES, WORLD_H, WORLD_W } from '../content/waves.ts';
import type { BastionWorld } from '../sim/types.ts';

/**
 * Bakes a 4-frame x 2-row (256x128, 64x64 cells) painterly pickup atlas:
 * Row 0: Faceted neon-gold/cyan Crystal Shards with dark ink outline & gyro halo.
 * Row 1: Radiant emerald-cyan Sanctuary Heal Orbs with cross-rune crest & specular sheen.
 */
export function bakePickupAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('bastion-pickups', cell * frames, cell * 2, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const phase = (f / frames) * Math.PI;

      // Row 0: Crystal Shard
      ctx.save();
      ctx.translate(cx, cell * 0.5);
      ctx.save();
      ctx.rotate(phase);
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 10, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 10, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const pts: readonly [number, number][] = [
        [0, -21],
        [12, -6],
        [9, 13],
        [0, 20],
        [-9, 13],
        [-12, -6],
      ];
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        const pt = pts[i] ?? [0, 0];
        if (i === 0) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(-12, -20, 12, 20);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.45, '#f59e0b');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#070b14';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 251, 235, 0.72)';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(7, -5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-7, -5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Row 1: Heal Orb
      ctx.save();
      ctx.translate(cx, cell * 1.5);
      ctx.save();
      ctx.rotate(-phase);
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, -0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, -0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const rGrad = ctx.createRadialGradient(-5, -6, 2, 0, 0, 17);
      rGrad.addColorStop(0, '#d1fae5');
      rGrad.addColorStop(0.45, '#10b981');
      rGrad.addColorStop(1, '#065f46');
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fillStyle = rGrad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#061018';
      ctx.stroke();

      // Crisp restoration cross crest
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(-2.6, -8.5, 5.2, 17);
      ctx.fillRect(-8.5, -2.6, 17, 5.2);
      ctx.restore();
    }
  });
}

/** Layer 1: Atmospheric deep arcane abyss + 0.25x parallax monolith conduits. */
export function drawBackdropLayer(
  stage: Stage2D,
  camX: number,
  camY: number,
  pal: Palette2D,
  time: number,
): void {
  stage.markLayer();
  const parX = (camX - WORLD_W * 0.5) * 0.28;
  const parY = (camY - WORLD_H * 0.5) * 0.28;
  stage.drawRect(WORLD_W * 0.5 + parX, WORLD_H * 0.5 + parY, WORLD_W + 320, WORLD_H + 320, pal.bgBottom, {
    mat: 'flat',
    alpha: 0.65,
  });

  // Distant floating monolith conduits visible beyond the bastion walls
  const pulse = 0.22 + Math.sin(time * 1.8) * 0.08;
  const pillars: readonly [number, number][] = [
    [-85, 120],
    [-95, 580],
    [WORLD_W + 85, 140],
    [WORLD_W + 95, 560],
    [220, -75],
    [900, -75],
    [220, WORLD_H + 75],
    [900, WORLD_H + 75],
  ];
  for (let i = 0; i < pillars.length; i += 1) {
    const pt = pillars[i];
    if (!pt) continue;
    const px = pt[0] + parX;
    const py = pt[1] + parY;
    stage.drawRect(px, py, 56, 56, 0x0d1528, { radius: 8, mat: 'lit', alpha: 0.85 });
    stage.drawRing(px, py, 20, 2.2, pal.accent, { mat: 'gloss', alpha: pulse + 0.2 });
  }
}

/** Layer 2: Textured runestone-slate arena floor, arcane dais, walls & Sanctuary Core. */
export function drawArenaLayer(
  stage: Stage2D,
  deckTex: Texture2DHandle,
  w: BastionWorld,
  pal: Palette2D,
  time: number,
): void {
  stage.markLayer();
  stage.drawSprite(deckTex, WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W + 32, WORLD_H + 32, {
    u0: 0,
    v0: 0,
    u1: (WORLD_W + 32) / 256,
    v1: (WORLD_H + 32) / 256,
    tint: 0x3b4a6b,
    lit: 0,
  });

  if (w.galleryFocus !== null) {
    drawGalleryPedestals(stage, w, pal);
    return;
  }

  // Carved arcane rune conduits radiating from the Sanctuary Core dais
  const cx = w.core.x;
  const cy = w.core.y;
  const conduitColor = lerpColorHex(pal.accent, 0x0f1f3d, 0.45);
  for (let k = 0; k < 4; k += 1) {
    const a = k * Math.PI * 0.5;
    stage.drawRect(
      cx + Math.cos(a) * 195,
      cy + Math.sin(a) * 195,
      260,
      7,
      conduitColor,
      { rotation: a, radius: 3, mat: 'lit', alpha: 0.45 },
    );
  }
  stage.drawRing(cx, cy, 185, 2.5, conduitColor, { mat: 'lit', alpha: 0.35 });
  stage.drawRing(cx, cy, 108, 3.2, pal.accent, { mat: 'gloss', alpha: 0.42 });

  // Armored beveled arena perimeter bastions
  const wallT = ARENA_MARGIN - 8;
  const wallCol = 0x131d33;
  const trimCol = 0x263759;
  stage.drawRect(WORLD_W * 0.5, wallT * 0.5, WORLD_W, wallT, wallCol, { mat: 'gouache' });
  stage.drawRect(WORLD_W * 0.5, WORLD_H - wallT * 0.5, WORLD_W, wallT, wallCol, { mat: 'gouache' });
  stage.drawRect(wallT * 0.5, WORLD_H * 0.5, wallT, WORLD_H, wallCol, { mat: 'gouache' });
  stage.drawRect(WORLD_W - wallT * 0.5, WORLD_H * 0.5, wallT, WORLD_H, wallCol, { mat: 'gouache' });

  // Inner metallic trim along arena edge
  stage.drawRect(WORLD_W * 0.5, wallT, WORLD_W - wallT * 2, 4.5, trimCol, { mat: 'lit' });
  stage.drawRect(WORLD_W * 0.5, WORLD_H - wallT, WORLD_W - wallT * 2, 4.5, trimCol, { mat: 'lit' });
  stage.drawRect(wallT, WORLD_H * 0.5, 4.5, WORLD_H - wallT * 2, trimCol, { mat: 'lit' });
  stage.drawRect(WORLD_W - wallT, WORLD_H * 0.5, 4.5, WORLD_H - wallT * 2, trimCol, { mat: 'lit' });

  // Corner arcane obelisks & spawn gate pads
  for (let i = 0; i < SPAWN_GATES.length; i += 1) {
    const g = SPAWN_GATES[i];
    if (!g) continue;
    const isCorner = i < 4;
    stage.drawPoly(g.x, g.y, isCorner ? 19 : 14, 6, Math.PI / 6, 0x1e293b, { mat: 'gouache' });
    stage.drawRing(g.x, g.y, isCorner ? 13 : 9.5, 2.2, isCorner ? pal.enemy : pal.accent, {
      mat: 'gloss',
      alpha: 0.65,
    });
  }

  drawSanctuaryCore(stage, w, pal, time);
}

/** Multi-part articulated Sanctuary Core crystal monument. */
export function drawSanctuaryCore(
  stage: Stage2D,
  w: BastionWorld,
  pal: Palette2D,
  time: number,
): void {
  const c = w.core;
  const ratio = c.hp / Math.max(1, c.maxHp);
  const pulse = Math.sin(time * 3.4) * 2.4;
  const crystalMain = c.damageFlash > 0 ? 0xff4d6d : ratio > 0.35 ? pal.player : 0xf59e0b;
  const crystalRim = c.damageFlash > 0 ? 0xffb3c1 : pal.playerGlow;
  const id = 'sanctuary_core';

  // Octagonal stone & brass plinth
  stage.drawPoly(c.x, c.y, CORE_RADIUS + 14, 8, Math.PI * 0.125, 0x162036, { mat: 'gouache', entityId: id });
  stage.drawPoly(c.x, c.y, CORE_RADIUS + 6, 8, Math.PI * 0.125, 0x243452, { mat: 'lit', entityId: id });
  stage.drawRing(c.x, c.y, CORE_RADIUS + 10, 2.8, pal.pickupGold, { mat: 'gloss', entityId: id });

  // Rotating containment arcs (4 orbiting rune brackets)
  for (let k = 0; k < 4; k += 1) {
    const a = time * 0.9 + k * Math.PI * 0.5;
    const bx = c.x + Math.cos(a) * (CORE_RADIUS - 2);
    const by = c.y + Math.sin(a) * (CORE_RADIUS - 2);
    stage.drawRect(bx, by, 10, 5, pal.pickupGold, {
      rotation: a + Math.PI * 0.5,
      radius: 2,
      mat: 'gloss',
      entityId: id,
    });
  }

  // Sculpted central Aether Crystal spire
  stage.drawPoly(c.x, c.y - 2 + pulse * 0.3, 21, 6, time * 0.28, lerpColorHex(crystalMain, 0x0b1730, 0.45), {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawPoly(c.x, c.y - 3 + pulse * 0.3, 14, 6, -time * 0.45, crystalMain, {
    mat: 'gloss',
    entityId: id,
  });
  stage.drawCircle(c.x, c.y - 3 + pulse * 0.3, 6.5, crystalRim, {
    mat: 'emissive',
    glow: 0.72,
    entityId: id,
  });

  if (w.galleryFocus === null && ratio < 0.99) {
    stage.text.drawBar(c.x, c.y + CORE_RADIUS + 20, 66, 7, ratio, ratio > 0.35 ? 0x00f5ff : 0xff3b5c, {
      world: true,
      centered: true,
      bgColor: 'rgba(6, 11, 24, 0.85)',
    });
  }
}

function drawPedestal(stage: Stage2D, x: number, y: number, label: string, accentHex: number): void {
  stage.drawRect(x, y + 30, 112, 26, 0x000000, { radius: 13, mat: 'shadow', alpha: 0.48 });
  stage.drawRect(x, y + 25, 102, 20, 0x111a2e, { radius: 10, mat: 'gouache' });
  stage.drawRect(x, y + 22, 88, 12, 0x1e2c4a, { radius: 6, mat: 'lit' });
  stage.drawRect(x, y + 31, 78, 3.2, accentHex, { radius: 1.6, mat: 'gloss' });
  stage.text.drawWorldText(x, y + 54, label, {
    size: 13,
    weight: 800,
    color: '#e2e8f0',
    outlineColor: 'rgba(4, 8, 18, 0.94)',
    outlineWidth: 3.8,
  });
}

function drawGalleryPedestals(stage: Stage2D, w: BastionWorld, pal: Palette2D): void {
  const f = w.galleryFocus;
  const cx = WORLD_W * 0.5;
  const row1Y = WORLD_H * 0.36;
  const row2Y = WORLD_H * 0.68;
  const isAll = f === 'all';

  if (isAll || f === 'hero') drawPedestal(stage, w.player.x, w.player.y, 'ARCANE VANGUARD', pal.player);
  if (isAll || f === 'wisp') drawPedestal(stage, isAll ? cx - 90 : cx, isAll ? row1Y : WORLD_H * 0.52, 'SWARM WISP', pal.enemy);
  if (isAll || f === 'sentinel') drawPedestal(stage, isAll ? cx + 90 : cx, isAll ? row1Y : WORLD_H * 0.52, 'SHIELDED SENTINEL', pal.pickupGold);
  if (isAll || f === 'brute') drawPedestal(stage, isAll ? cx + 270 : cx, isAll ? row1Y : WORLD_H * 0.52, 'MORTAR BRUTE', pal.hazard);
  if (isAll || f === 'warden') drawPedestal(stage, isAll ? cx - 180 : cx, isAll ? row2Y : WORLD_H * 0.52, 'STORM WARDEN BOSS', 0xc084fc);
  if (isAll || f === 'pickups') drawPedestal(stage, isAll ? cx + 20 : cx, isAll ? row2Y : WORLD_H * 0.52, 'SHARD & HEAL ORB', pal.pickupCyan);
  if (isAll || f === 'vfx') {
    drawPedestal(stage, w.core.x, w.core.y, 'CORE & OPENVFX', pal.playerGlow);
    drawSanctuaryCore(stage, w, pal, w.time);
  }
}

/** Layer 3: Soft elliptical ground contact shadows under all actors and pickups. */
export function drawContactShadows(stage: Stage2D, w: BastionWorld): void {
  stage.markLayer();
  if (w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'vfx') {
    stage.drawRect(w.core.x, w.core.y + 18, CORE_RADIUS * 2.5, CORE_RADIUS * 0.95, 0x000000, {
      radius: CORE_RADIUS * 0.45,
      mat: 'shadow',
      alpha: 0.4,
      entityId: 'sanctuary_core',
    });
  }
  for (let i = 0; i < w.pickups.length; i += 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    stage.drawRect(pk.x, pk.y + 14, 24, 9, 0x000000, {
      radius: 4.5,
      mat: 'shadow',
      alpha: 0.34,
      entityId: pk.id,
    });
  }
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e) continue;
    stage.drawRect(e.x, e.y + e.radius * 0.85, e.radius * 2.15, e.radius * 0.82, 0x000000, {
      radius: e.radius * 0.4,
      mat: 'shadow',
      alpha: 0.38,
      entityId: e.id,
    });
  }
  if (w.galleryFocus === null || w.galleryFocus === 'all' || w.galleryFocus === 'hero') {
    stage.drawRect(w.player.x, w.player.y + 19, 36, 13, 0x000000, {
      radius: 6.5,
      mat: 'shadow',
      alpha: 0.4,
      entityId: 'player',
    });
  }
}
