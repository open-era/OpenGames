import {
  lerpColorHex,
  type Palette2D,
  type Stage2D,
  type Texture2DHandle,
} from '@engine/2d';
import {
  OVERDRIVE_MAX,
  type BastionWorld,
  type EnemyEntity,
  type PlayerState,
  type SanctuaryCoreState,
} from '../sim/types.ts';

/**
 * Bakes a 4-frame (256x64) prismatic Crystal Shard sprite sheet with faceted cyan-gold gem & rotating halo.
 */
export function bakeShardAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('aether-crystal-shard', cell * frames, cell, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const cy = cell * 0.5;
      const rot = (f / frames) * Math.PI;

      ctx.save();
      ctx.translate(cx, cy);

      // Rotating golden gyro-ring
      ctx.save();
      ctx.rotate(rot);
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10.5, 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10.5, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Faceted hexagonal crystal shard
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.lineTo(13, -7);
      ctx.lineTo(11, 9);
      ctx.lineTo(0, 19);
      ctx.lineTo(-11, 9);
      ctx.lineTo(-13, -7);
      ctx.closePath();

      const grad = ctx.createLinearGradient(-12, -18, 12, 18);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.45, '#f59e0b');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#060a14';
      ctx.stroke();

      // Bright top crown highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(6, -6);
      ctx.lineTo(0, 1);
      ctx.lineTo(-6, -6);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  });
}

/**
 * Bakes a 4-frame (256x64) emerald-cyan Aether Heal Prism sprite sheet.
 */
export function bakeHealAtlas(stage: Stage2D): Texture2DHandle {
  const frames = 4;
  const cell = 64;
  return stage.bakeAtlas('aether-heal-prism', cell * frames, cell, (ctx) => {
    for (let f = 0; f < frames; f += 1) {
      const cx = f * cell + cell * 0.5;
      const cy = cell * 0.5;
      const pulse = 1 + Math.sin((f / frames) * Math.PI * 2) * 0.08;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);

      // Outer emerald halo ring
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();

      // Faceted cross emblem inside glowing orb
      const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
      grad.addColorStop(0, '#a7f3d0');
      grad.addColorStop(0.55, '#10b981');
      grad.addColorStop(1, '#065f46');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#04120e';
      ctx.stroke();

      // Crisp luminous '+' glyph
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(-3.2, -9.5, 6.4, 19);
      ctx.fillRect(-9.5, -3.2, 19, 6.4);

      ctx.restore();
    }
  });
}

/**
 * Multi-part articulated Sanctuary Core (10+ lit/gouache/gloss parts + rotating rune rings).
 */
export function drawSanctuaryCore(
  stage: Stage2D,
  core: SanctuaryCoreState,
  time: number,
  pal: Palette2D,
): void {
  const id = 'sanctuary-core';
  const hpRatio = Math.max(0, Math.min(1, core.hp / core.maxHp));
  const coreAccent = core.hitFlash > 0 ? 0xfb7185 : core.healFlash > 0 ? 0x34d399 : pal.player;
  const cx = core.x;
  const cy = core.y;

  // Octagonal runestone plinth base
  stage.drawPoly(cx, cy + 4, 34, 8, Math.PI * 0.125, 0x162136, { mat: 'gouache', entityId: id });
  stage.drawPoly(cx, cy + 2, 26, 8, Math.PI * 0.125, 0x263859, { mat: 'lit', entityId: id });

  // 4 armored containment struts
  for (let k = 0; k < 4; k += 1) {
    const a = k * Math.PI * 0.5 + Math.PI * 0.25;
    const sx = cx + Math.cos(a) * 23;
    const sy = cy + Math.sin(a) * 23;
    stage.drawRect(sx, sy, 10, 10, 0x334155, { radius: 2.5, rotation: a, mat: 'gouache', entityId: id });
    stage.drawCircle(sx, sy, 3.2, coreAccent, { mat: 'emissive', glow: 0.48, entityId: id });
  }

  // Rotating orbital energy ring
  const orbR = 25 + Math.sin(core.pulsePhase) * 1.4;
  stage.drawRing(cx, cy, orbR, 2.8, coreAccent, { mat: 'emissive', glow: 0.45, alpha: 0.78, entityId: id });

  // Central floating Aether Crystal Obelisk (bobbing slightly)
  const bob = Math.sin(time * 2.6) * 2.6;
  stage.drawPoly(cx, cy - 3 + bob, 16.5, 6, time * 0.55, lerpColorHex(coreAccent, 0x1e3a8a, 0.45), {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawPoly(cx, cy - 5 + bob, 11.2, 6, -time * 0.85, coreAccent, { mat: 'gloss', entityId: id });
  stage.drawCircle(cx, cy - 6 + bob, 5.2, 0xe0f2fe, { mat: 'emissive', glow: 0.72, entityId: id });

  // Diegetic core integrity bar beneath pedestal
  if (hpRatio < 0.995) {
    stage.text.drawBar(cx, cy + 38, 62, 6, hpRatio, hpRatio < 0.35 ? '#fb7185' : '#38bdf8', {
      world: true,
      radius: 3,
    });
  }
}

/**
 * Multi-part articulated Arcane Vanguard Hero (~38x46 world units -> ~76x92px at 1280x720).
 * Features 12+ lit gouache/gloss subparts: cloak/thruster rig, boots, torso, pauldrons,
 * arcane plasma blade, caster gauntlet, rune halo, and panoramic helmet visor.
 */
export function drawArcaneVanguard(
  stage: Stage2D,
  p: PlayerState,
  pal: Palette2D,
  time: number,
  ghostAlpha = 1,
  ghostTint?: number,
): void {
  const isGhost = ghostAlpha < 0.99;
  const id = isGhost ? undefined : 'player';
  const fx = Math.cos(p.aimAngle);
  const fy = Math.sin(p.aimAngle);
  const moveMag = Math.min(1, Math.hypot(p.vx, p.vy) / 250);
  const swing = Math.sin(p.stridePhase) * moveMag;
  const bob = Math.abs(Math.cos(p.stridePhase)) * moveMag * -2.2;
  const px = p.x;
  const py = p.y + bob;

  const armorPrimary = ghostTint ?? pal.player;
  const armorDeep = ghostTint ? lerpColorHex(ghostTint, 0x0b1630, 0.5) : lerpColorHex(pal.player, 0x111f3c, 0.56);
  const cloakIndigo = ghostTint ? ghostTint : 0x252a58;
  const trimGold = ghostTint ?? pal.pickupGold;
  const alpha = isGhost
    ? ghostAlpha
    : p.invuln > 0 && p.dashTimer <= 0 && Math.floor(time * 18) % 2 === 1
      ? 0.65
      : 1;

  // 1. Rear arcane rune halo & twin cyber-cloak tails
  const packX = px - fx * 6;
  const packY = py - 1 - fy * 3.5;
  if (!isGhost && p.overdrive >= OVERDRIVE_MAX) {
    stage.drawRing(px, py - 2, 23 + Math.sin(time * 7) * 1.6, 2.2, 0xffe600, {
      mat: 'emissive',
      glow: 0.62,
      alpha: 0.8,
      entityId: id,
    });
  }
  stage.drawCapsule(packX - 6.5, packY + 6, 17, 4.5, Math.PI * 0.55 - swing * 0.12, cloakIndigo, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });
  stage.drawCapsule(packX + 6.5, packY + 6, 17, 4.5, Math.PI * 0.45 + swing * 0.12, cloakIndigo, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });

  // Thruster plumes during dash or sprinting
  if (!isGhost && (p.dashTimer > 0 || moveMag > 0.35)) {
    const jetR = p.dashTimer > 0 ? 4.8 : 2.8;
    stage.drawCircle(packX - 5.5, packY + 10, jetR, pal.playerGlow, {
      mat: 'emissive',
      glow: p.dashTimer > 0 ? 0.95 : 0.42,
      alpha,
      entityId: id,
    });
    stage.drawCircle(packX + 5.5, packY + 10, jetR, pal.playerGlow, {
      mat: 'emissive',
      glow: p.dashTimer > 0 ? 0.95 : 0.42,
      alpha,
      entityId: id,
    });
  }

  // 2. Articulated armored boots / greaves
  stage.drawCapsule(px - 7.5, py + 15.5 + swing * 4.4, 11.5, 4.5, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });
  stage.drawCapsule(px + 7.5, py + 15.5 - swing * 4.4, 11.5, 4.5, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });

  // 3. Sculpted torso chestplate & golden-cyan core reactor sigil
  stage.drawRect(px, py + 2.5, 23, 20, armorDeep, { radius: 7.5, mat: 'gouache', alpha, entityId: id });
  stage.drawRect(px + fx * 1.6, py + 1.4, 16, 11.5, armorPrimary, {
    radius: 4.5,
    mat: 'gouache',
    alpha,
    entityId: id,
  });
  stage.drawPoly(px + fx * 2.2, py + 1.8, 4.6, 4, Math.PI * 0.25, trimGold, { mat: 'gloss', alpha, entityId: id });

  // 4. Shoulder pauldrons & gauntlets
  stage.drawCapsule(px - 14.2, py + 2.5 - swing * 3.2, 12.5, 4.8, Math.PI * 0.42, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });
  stage.drawCapsule(px + 14.2, py + 2.5 + swing * 3.2, 12.5, 4.8, -Math.PI * 0.42, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: id,
  });

  // 5. Arcane Energy Blade (swings rapidly during slashAnimTimer) + Right Caster Gauntlet
  if (!isGhost) {
    const slashProgress = p.slashAnimTimer > 0 ? 1 - p.slashAnimTimer / 0.22 : 0;
    const bladeAngle =
      p.slashAnimTimer > 0
        ? p.slashAnimAngle - 1.15 + slashProgress * 2.3
        : p.aimAngle + 0.95;
    const hiltX = px + Math.cos(bladeAngle) * 12;
    const hiltY = py + Math.sin(bladeAngle) * 12;
    const tipX = hiltX + Math.cos(bladeAngle) * 20;
    const tipY = hiltY + Math.sin(bladeAngle) * 20;
    stage.drawBeam(hiltX, hiltY, tipX, tipY, p.slashAnimTimer > 0 ? 5.2 : 3.2, 0x38bdf8, {
      mat: 'emissive',
      glow: p.slashAnimTimer > 0 ? 0.85 : 0.45,
      alpha: 0.92,
    });
    stage.drawCircle(hiltX, hiltY, 3.2, trimGold, { mat: 'gloss', entityId: id });

    // Caster gauntlet focusing gem on aim side
    const gunX = px + fx * 15;
    const gunY = py + fy * 15;
    stage.drawCircle(gunX, gunY, 4.4, armorDeep, { mat: 'gouache', entityId: id });
    stage.drawCircle(gunX + fx * 2.2, gunY + fy * 2.2, 2.6, pal.playerGlow, {
      mat: 'emissive',
      glow: 0.65,
      entityId: id,
    });
  }

  // 6. Sculpted Helmet Dome, Twin Crest Fins, and Glossy Panoramic Visor
  const headX = px + fx * 1.4;
  const headY = py - 11.5 + fy * 1.1;
  stage.drawPoly(headX - 8.5, headY - 6.8, 5.8, 3, -Math.PI * 0.68, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: id,
  });
  stage.drawPoly(headX + 8.5, headY - 6.8, 5.8, 3, -Math.PI * 0.32, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: id,
  });
  stage.drawCircle(headX, headY, 11.2, armorPrimary, { mat: 'gouache', alpha, entityId: id });

  const visorX = headX + fx * 3.6;
  const visorY = headY + 0.7 + fy * 2.5;
  stage.drawCapsule(visorX, visorY, 14, 3.8, fx * 0.14, 0x091022, { mat: 'lit', alpha, entityId: id });
  stage.drawCapsule(visorX, visorY - 0.3, 11.4, 2.5, fx * 0.14, pal.playerGlow, {
    mat: 'gloss',
    alpha,
    entityId: id,
  });
}

/**
 * Multi-part articulated Swarm Wisp (8 lit/gouache/gloss parts).
 */
function drawSwarmWisp(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const hover = Math.sin(e.animPhase) * 2.8;
  const x = e.x;
  const y = e.y + hover;
  const hullDark = e.hitFlash > 0 ? 0xffffff : 0x2b123f;
  const bodyCol = e.hitFlash > 0 ? 0xffe4e6 : e.state === 'telegraph' ? 0xff4d94 : 0xc026d3;

  // Sweeping twin wing fins
  const flap = Math.sin(e.animPhase * 1.6) * 0.32;
  stage.drawCapsule(x - Math.cos(e.angle + 1.35) * r * 0.85, y - Math.sin(e.angle + 1.35) * r * 0.85, r * 1.4, 3.6, e.angle + 1.35 + flap, hullDark, {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawCapsule(x - Math.cos(e.angle - 1.35) * r * 0.85, y - Math.sin(e.angle - 1.35) * r * 0.85, r * 1.4, 3.6, e.angle - 1.35 - flap, hullDark, {
    mat: 'gouache',
    entityId: id,
  });

  // 2 orbiting crimson rune shards
  for (let k = 0; k < 2; k += 1) {
    const oa = e.animPhase * 1.3 + k * Math.PI;
    stage.drawPoly(x + Math.cos(oa) * (r * 1.05), y + Math.sin(oa) * (r * 0.72), 4.2, 4, oa, pal.enemyGlow, {
      mat: 'gloss',
      entityId: id,
    });
  }

  // Main faceted shell & glowing wisp eye
  stage.drawPoly(x, y, r * 0.92, 6, e.angle, hullDark, { mat: 'gouache', entityId: id });
  stage.drawCircle(x, y, r * 0.62, bodyCol, { mat: 'gouache', entityId: id });
  const ex = x + Math.cos(e.angle) * 4.2;
  const ey = y + Math.sin(e.angle) * 4.2;
  stage.drawCircle(ex, ey, r * 0.3, 0x11071e, { mat: 'lit', entityId: id });
  stage.drawCircle(ex, ey, r * 0.18, 0xfda4af, { mat: 'emissive', glow: 0.75, entityId: id });
}

/**
 * Multi-part articulated Shielded Sentinel (10+ lit/gouache/gloss parts + frontal energy buckler).
 */
function drawShieldedSentinel(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const x = e.x;
  const y = e.y;
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const rx = -fy;
  const ry = fx;

  const steelDark = e.hitFlash > 0 ? 0xf8fafc : 0x1e253b;
  const armorCrim = e.hitFlash > 0 ? 0xfecdd3 : pal.enemy;

  // Articulated energy spear lance on right flank
  const thrust = e.state === 'attack' ? 12 : e.state === 'telegraph' ? -5 : 0;
  const lanceX = x + rx * 14 + fx * (8 + thrust);
  const lanceY = y + ry * 14 + fy * (8 + thrust);
  stage.drawCapsule(lanceX, lanceY, 32, 3.2, e.angle, 0x475569, { mat: 'lit', entityId: id });
  stage.drawPoly(lanceX + fx * 17, lanceY + fy * 17, 6.8, 3, e.angle, pal.enemyGlow, {
    mat: 'gloss',
    entityId: id,
  });

  // Heavy shoulder plates & armored hexagonal torso
  stage.drawCapsule(x - rx * 14, y - ry * 14, 15, 5.2, e.angle + 0.25, steelDark, { mat: 'gouache', entityId: id });
  stage.drawCapsule(x + rx * 14, y + ry * 14, 15, 5.2, e.angle - 0.25, steelDark, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, r * 0.96, 6, e.angle + Math.PI / 6, steelDark, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, r * 0.68, 6, e.angle + Math.PI / 6, armorCrim, { mat: 'gouache', entityId: id });

  // Armored helm & fierce visor
  stage.drawCircle(x + fx * 2, y + fy * 2, r * 0.42, 0x0f172a, { mat: 'lit', entityId: id });
  stage.drawCapsule(x + fx * 6.5, y + fy * 6.5, 11, 2.4, e.angle + Math.PI * 0.5, 0xfda4af, {
    mat: 'emissive',
    glow: 0.72,
    entityId: id,
  });

  // Frontal glowing energy buckler shield (unmistakable directional silhouette)
  const shX = x + fx * (r + 5);
  const shY = y + fy * (r + 5);
  stage.drawCapsule(shX, shY, 26, 4.2, e.angle + Math.PI * 0.5, 0x38bdf8, {
    mat: 'gloss',
    alpha: 0.9,
    entityId: id,
  });
  stage.drawCapsule(shX + fx * 1.4, shY + fy * 1.4, 22, 2.2, e.angle + Math.PI * 0.5, 0xe0f2fe, {
    mat: 'emissive',
    glow: 0.65,
    alpha: 0.85,
    entityId: id,
  });
}

/**
 * Multi-part articulated Telegraphing Mortar Brute (11+ lit/gouache/gloss parts).
 */
function drawMortarBrute(stage: Stage2D, e: EnemyEntity, pal: Palette2D): void {
  const id = e.id;
  const r = e.radius;
  const stomp = Math.sin(e.animPhase) * 2.2;
  const x = e.x;
  const y = e.y;
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const rx = -fy;
  const ry = fx;

  const hullDark = e.hitFlash > 0 ? 0xf8fafc : 0x241628;
  const hullMid = e.hitFlash > 0 ? 0xfecaca : 0x9f1239;
  const firing = e.state === 'telegraph';

  // Heavy articulated siege legs
  stage.drawRect(x - rx * 14, y - ry * 14 + stomp, 13, 16, hullDark, { radius: 4, mat: 'gouache', entityId: id });
  stage.drawRect(x + rx * 14, y + ry * 14 - stomp, 13, 16, hullDark, { radius: 4, mat: 'gouache', entityId: id });

  // Twin shoulder mortar pods
  for (const side of [-1, 1] as const) {
    const px = x + rx * side * 19 - fx * 3;
    const py = y + ry * side * 19 - fy * 3;
    stage.drawCircle(px, py, 9.2, 0x334155, { mat: 'gouache', entityId: id });
    stage.drawCircle(px, py, 5.5, 0x0f172a, { mat: 'lit', entityId: id });
    stage.drawCircle(px, py, firing ? 4.4 : 2.8, firing ? 0xfbbf24 : pal.enemyGlow, {
      mat: 'emissive',
      glow: firing ? 0.85 : 0.45,
      entityId: id,
    });
  }

  // Bulky octagonal armored torso & glowing core furnace
  stage.drawPoly(x, y, r * 0.98, 8, Math.PI * 0.125, hullDark, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, r * 0.72, 8, Math.PI * 0.125, hullMid, { mat: 'gouache', entityId: id });
  stage.drawCircle(x, y, r * 0.36, 0x111827, { mat: 'lit', entityId: id });
  stage.drawCircle(x, y, r * 0.24, firing ? 0xfde047 : 0xfb7185, {
    mat: 'emissive',
    glow: firing ? 0.9 : 0.58,
    entityId: id,
  });

  // Armored cowl crest
  stage.drawRect(x + fx * 11, y + fy * 11, 14, 9, 0x475569, {
    radius: 3.5,
    rotation: e.angle,
    mat: 'lit',
    entityId: id,
  });
}

/**
 * Multi-part articulated Storm Warden Mini-Boss (14+ lit/gouache/gloss parts + orbiting storm pylons).
 */
function drawStormWardenBoss(stage: Stage2D, e: EnemyEntity, pal: Palette2D, time: number): void {
  const id = e.id;
  const r = e.radius;
  const x = e.x;
  const y = e.y;
  const hullDark = e.hitFlash > 0 ? 0xf8fafc : 0x1a102e;
  const armorRoyal = e.hitFlash > 0 ? 0xfecdd3 : 0xbe123c;
  const trimGold = 0xf59e0b;

  // 4 rotating orbital storm pylons linked by crackling arcs
  for (let k = 0; k < 4; k += 1) {
    const a = time * 1.45 + k * Math.PI * 0.5;
    const px = x + Math.cos(a) * (r + 14);
    const py = y + Math.sin(a) * (r + 14);
    stage.drawBeam(x, y, px, py, 2.2, 0xc084fc, { mat: 'emissive', glow: 0.45, alpha: 0.55 });
    stage.drawPoly(px, py, 8.5, 4, a, 0x312e81, { mat: 'gouache', entityId: id });
    stage.drawCircle(px, py, 3.8, e.state === 'telegraph' ? 0xfde047 : 0xf43f5e, {
      mat: 'emissive',
      glow: 0.72,
      entityId: id,
    });
  }

  // Sweeping dreadnought wing-vanes
  for (const side of [-1, 1] as const) {
    const wa = e.angle + side * 1.45;
    stage.drawCapsule(
      x + Math.cos(wa) * (r * 0.78),
      y + Math.sin(wa) * (r * 0.78),
      r * 1.55,
      7.5,
      wa,
      hullDark,
      { mat: 'gouache', entityId: id },
    );
    stage.drawCapsule(
      x + Math.cos(wa) * (r * 0.85),
      y + Math.sin(wa) * (r * 0.85),
      r * 1.1,
      3.0,
      wa,
      trimGold,
      { mat: 'gloss', entityId: id },
    );
  }

  // Massive octagonal chassis + gold filigree collar + triple storm reactor
  stage.drawPoly(x, y, r * 0.96, 8, Math.PI * 0.125, hullDark, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, r * 0.74, 8, Math.PI * 0.125, armorRoyal, { mat: 'gouache', entityId: id });
  stage.drawRing(x, y, r * 0.56, 3.4, trimGold, { mat: 'gloss', entityId: id });

  // Tri-core pulsing reactor & crown visor
  stage.drawCircle(x, y, r * 0.34, 0x0f0720, { mat: 'lit', entityId: id });
  stage.drawCircle(x, y, r * 0.22, e.state === 'telegraph' ? 0xfef08a : pal.enemyGlow, {
    mat: 'emissive',
    glow: 0.82,
    entityId: id,
  });
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  stage.drawPoly(x + fx * 12, y + fy * 12, 9.5, 3, e.angle, trimGold, { mat: 'gloss', entityId: id });
}

export function drawEnemyActor(
  stage: Stage2D,
  e: EnemyEntity,
  pal: Palette2D,
  time: number,
  showHpBar = true,
): void {
  if (e.kind === 'wisp') drawSwarmWisp(stage, e, pal);
  else if (e.kind === 'sentinel') drawShieldedSentinel(stage, e, pal);
  else if (e.kind === 'brute') drawMortarBrute(stage, e, pal);
  else drawStormWardenBoss(stage, e, pal, time);

  // Clean world-space HP bar for damaged elites/bosses during gameplay
  if (showHpBar && (e.hp < e.maxHp || e.kind === 'boss')) {
    const barW = e.kind === 'boss' ? 84 : e.kind === 'brute' ? 48 : 34;
    const barY = e.y - e.radius - (e.kind === 'boss' ? 18 : 11);
    stage.text.drawBar(e.x, barY, barW, e.kind === 'boss' ? 7 : 4.5, e.hp / Math.max(1, e.maxHp), e.kind === 'boss' ? '#fb7185' : '#f43f5e', {
      world: true,
      radius: 3,
      label: e.kind === 'boss' ? 'STORM WARDEN' : undefined,
    });
  }
}

export function drawContactShadows(stage: Stage2D, w: BastionWorld): void {
  const showAll = w.galleryFocus === null || w.galleryFocus === 'all';
  if (showAll || w.galleryFocus === 'core') {
    stage.drawRect(w.core.x, w.core.y + 22, 68, 22, 0x000000, {
      radius: 11,
      mat: 'shadow',
      alpha: 0.42,
      entityId: 'sanctuary-core',
    });
  }
  for (const pk of w.pickups) {
    stage.drawRect(pk.x, pk.y + 15, 24, 9, 0x000000, {
      radius: 4.5,
      mat: 'shadow',
      alpha: 0.32,
      entityId: pk.id,
    });
  }
  for (const e of w.enemies) {
    stage.drawRect(e.x, e.y + e.radius * 0.85, e.radius * 2.15, e.radius * 0.85, 0x000000, {
      radius: e.radius * 0.42,
      mat: 'shadow',
      alpha: 0.38,
      entityId: e.id,
    });
  }
  if (showAll || w.galleryFocus === 'hero') {
    stage.drawRect(w.player.x, w.player.y + 19, 36, 13, 0x000000, {
      radius: 6.5,
      mat: 'shadow',
      alpha: 0.4,
      entityId: 'player',
    });
  }
}
