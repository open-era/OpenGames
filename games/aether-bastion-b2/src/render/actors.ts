import { lerpColorHex, type Palette2D, type Stage2D } from '@engine/2d';
import type { AetherWorld, EnemyEntity } from '../sim/types.ts';

function drawMiniHpBar(stage: Stage2D, x: number, y: number, w: number, ratio: number, fillHex: number): void {
  const clamped = Math.max(0, Math.min(1, ratio));
  stage.drawRect(x, y, w + 4, 7, 0x070b14, { radius: 3.5, mat: 'flat', alpha: 0.86 });
  if (clamped > 0.01) {
    const fw = Math.max(3, w * clamped);
    stage.drawRect(x - (w - fw) * 0.5, y, fw, 3.8, fillHex, { radius: 2, mat: 'emissive', glow: 0.4 });
  }
}

/**
 * Multi-part Sanctuary Core (12 subparts): stepped runestone plinth, 4 orbiting containment prongs,
 * faceted crystalline heart, and pulsing aether halo.
 */
export function drawSanctuaryCore(
  stage: Stage2D,
  cx: number,
  cy: number,
  hpRatio: number,
  spin: number,
  hitFlash: number,
  showIntegrityRing: boolean,
): void {
  const healthyHex = hpRatio > 0.45 ? 0x22d3ee : hpRatio > 0.25 ? 0xf59e0b : 0xf43f5e;
  const heartHex = hitFlash > 0 ? 0xffffff : healthyHex;

  // 1. Stepped octagonal bastion plinth
  stage.drawPoly(cx, cy, 34, 8, Math.PI * 0.125, 0x162036, { mat: 'gouache', entityId: 'sanctuary_core' });
  stage.drawPoly(cx, cy, 27, 8, Math.PI * 0.125, 0x253554, { mat: 'lit', entityId: 'sanctuary_core' });
  stage.drawRing(cx, cy, 23, 2.2, 0xf59e0b, { mat: 'gloss', entityId: 'sanctuary_core' });

  // 2. 4 orbiting arcane containment prongs
  for (let k = 0; k < 4; k += 1) {
    const a = spin + k * Math.PI * 0.5;
    const px = cx + Math.cos(a) * 23.5;
    const py = cy + Math.sin(a) * 23.5;
    stage.drawCapsule(px, py, 10, 3.2, a, 0x334155, { mat: 'gouache', entityId: 'sanctuary_core' });
    stage.drawCircle(px + Math.cos(a) * 3.5, py + Math.sin(a) * 3.5, 2.4, heartHex, {
      mat: 'emissive',
      glow: 0.65,
      entityId: 'sanctuary_core',
    });
  }

  // 3. Faceted crystalline Sanctuary Heart
  stage.drawPoly(cx, cy, 16, 6, -spin * 0.7, lerpColorHex(heartHex, 0x0f172a, 0.45), {
    mat: 'gouache',
    entityId: 'sanctuary_core',
  });
  stage.drawPoly(cx, cy, 11.2, 6, spin * 1.1, heartHex, { mat: 'gloss', entityId: 'sanctuary_core' });
  stage.drawCircle(cx, cy, 5.4, 0xecfeff, { mat: 'emissive', glow: 0.9, entityId: 'sanctuary_core' });

  // 4. World-space integrity halo ring
  if (showIntegrityRing) {
    stage.drawRing(cx, cy, 38.5, 2.2, 0x0f172a, { mat: 'flat', alpha: 0.65 });
    stage.drawRing(cx, cy, 38.5, 1.8, heartHex, { mat: 'emissive', glow: 0.35, alpha: 0.45 + hpRatio * 0.45 });
  }
}

/**
 * Multi-part 3/4 top-down articulated Aether Vanguard Hero (15 subparts, ~38x46u -> ~76x92px at 1280x720).
 * Features rune thruster pack, flowing plasma mantle, greaves, armored cuirass, pauldrons,
 * aimed Runic Bolt Caster, sweeping Energy Blade, and horned visor helm.
 */
export function drawVanguardHero(
  stage: Stage2D,
  w: AetherWorld,
  pal: Palette2D,
  time: number,
  offsetY = 0,
): void {
  const ax = Math.cos(w.aimAngle);
  const ay = Math.sin(w.aimAngle);
  const rx = -ay;
  const ry = ax;
  const moveMag = Math.min(1, Math.hypot(w.vx, w.vy) / 230);
  const swing = Math.sin(w.stridePhase) * moveMag;
  const bob = Math.abs(Math.cos(w.stridePhase)) * moveMag * -2.0;
  const px = w.px;
  const py = w.py + bob + offsetY;

  const armorPrimary = pal.player;
  const armorDeep = lerpColorHex(pal.player, 0x0e182e, 0.56);
  const suitSlate = 0x1e293b;
  const trimGold = 0xf59e0b;
  const alpha = w.invuln > 0 && w.shieldTimer <= 0 && Math.floor(time * 18) % 2 === 1 ? 0.65 : 1;

  // 1. Flowing magenta-violet plasma scarf / mantle trailing opposite facing
  const capeWave = Math.sin(time * 7.5 + w.stridePhase) * 2.8;
  const capeX = px - ax * 10 + rx * capeWave * 0.45;
  const capeY = py + 3 - ay * 7 + ry * capeWave * 0.45;
  stage.drawCapsule(capeX, capeY, 19, 5.2, w.aimAngle + Math.PI + capeWave * 0.05, 0x7e22ce, {
    mat: 'gouache',
    alpha: alpha * 0.9,
    entityId: 'player',
  });
  stage.drawCapsule(capeX - ax * 4, capeY - ay * 3, 12, 3.2, w.aimAngle + Math.PI, 0xe879f9, {
    mat: 'gloss',
    alpha: alpha * 0.85,
    entityId: 'player',
  });

  // 2. Twin rear rune jump-jet thrusters
  const packX = px - ax * 6;
  const packY = py - 1 - ay * 4;
  stage.drawRect(packX - 7, packY, 7.2, 15, suitSlate, { radius: 3, mat: 'lit', alpha, entityId: 'player' });
  stage.drawRect(packX + 7, packY, 7.2, 15, suitSlate, { radius: 3, mat: 'lit', alpha, entityId: 'player' });
  const thrustGlow = w.dashTimer > 0 ? 1.15 : moveMag > 0.2 ? 0.45 : 0.25;
  stage.drawCircle(packX - 7, packY + 8.5, w.dashTimer > 0 ? 4.4 : 2.6, 0x22d3ee, {
    mat: 'emissive',
    glow: thrustGlow,
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(packX + 7, packY + 8.5, w.dashTimer > 0 ? 4.4 : 2.6, 0x22d3ee, {
    mat: 'emissive',
    glow: thrustGlow,
    alpha,
    entityId: 'player',
  });

  // 3. Articulated greaves / armored boots
  stage.drawCapsule(px - 7.5, py + 15.5 + swing * 4.5, 11.5, 4.5, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCapsule(px + 7.5, py + 15.5 - swing * 4.5, 11.5, 4.5, Math.PI * 0.5, armorDeep, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });

  // 4. Sculpted torso cuirass & golden chest reactor
  stage.drawRect(px, py + 2.5, 22, 19.5, armorDeep, { radius: 7, mat: 'gouache', alpha, entityId: 'player' });
  stage.drawRect(px + ax * 1.4, py + 1.5, 15.5, 11.5, armorPrimary, {
    radius: 4.5,
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(px + ax * 2.2, py + 1.8, 3.8, trimGold, { mat: 'gloss', alpha, entityId: 'player' });
  stage.drawCircle(px + ax * 2.4, py + 1.8, 2.0, 0xecfeff, { mat: 'emissive', glow: 0.7, alpha, entityId: 'player' });

  // 5. Armored pauldrons
  stage.drawCapsule(px - 13.5, py + 2.2 - swing * 3.0, 11.5, 4.6, Math.PI * 0.42, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });
  stage.drawCapsule(px + 13.5, py + 2.2 + swing * 3.0, 11.5, 4.6, -Math.PI * 0.42, armorPrimary, {
    mat: 'gouache',
    alpha,
    entityId: 'player',
  });

  // 6. Right-hand Runic Bolt Caster (tracks aimAngle)
  const gunX = px + ax * 13 + rx * 8.5;
  const gunY = py + 1 + ay * 13 + ry * 8.5;
  stage.drawCapsule(gunX, gunY, 16, 3.6, w.aimAngle, 0x1e293b, { mat: 'gouache', alpha, entityId: 'player' });
  stage.drawCapsule(gunX + ax * 4, gunY + ay * 4, 9, 2.1, w.aimAngle, 0x22d3ee, {
    mat: 'emissive',
    glow: 0.75,
    alpha,
    entityId: 'player',
  });

  // 7. Left-hand Energy Edge Blade (sweeps forward cleanly on Blade Slash)
  const slashBlend = w.slashVisualTimer > 0 ? Math.sin((w.slashVisualTimer / 0.22) * Math.PI) : 0;
  const bladeAngle = w.aimAngle - 0.85 + slashBlend * 2.1;
  const bHandX = px + Math.cos(bladeAngle) * 14 - rx * 6;
  const bHandY = py + 1 + Math.sin(bladeAngle) * 14 - ry * 6;
  stage.drawCapsule(bHandX, bHandY, 17 + slashBlend * 8, 2.6, bladeAngle, 0x38bdf8, {
    mat: 'gloss',
    alpha,
    entityId: 'player',
  });
  stage.drawCapsule(bHandX + Math.cos(bladeAngle) * 3, bHandY + Math.sin(bladeAngle) * 3, 12 + slashBlend * 6, 1.4, bladeAngle, 0xe0f2fe, {
    mat: 'emissive',
    glow: 0.7 + slashBlend * 0.4,
    alpha,
    entityId: 'player',
  });

  // 8. Horned Arcane Visor Helm
  const headX = px + ax * 1.4;
  const headY = py - 11.5 + ay * 1.1;
  stage.drawPoly(headX - 8.5, headY - 6.8, 5.8, 3, -Math.PI * 0.68, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: 'player',
  });
  stage.drawPoly(headX + 8.5, headY - 6.8, 5.8, 3, -Math.PI * 0.32, trimGold, {
    chevron: false,
    mat: 'lit',
    alpha,
    entityId: 'player',
  });
  stage.drawCircle(headX, headY, 10.8, armorPrimary, { mat: 'gouache', alpha, entityId: 'player' });

  const visorX = headX + ax * 3.4;
  const visorY = headY + 0.8 + ay * 2.4;
  stage.drawCapsule(visorX, visorY, 13.6, 3.6, ax * 0.14, 0x091020, { mat: 'lit', alpha, entityId: 'player' });
  stage.drawCapsule(visorX, visorY - 0.3, 11.2, 2.4, ax * 0.14, 0x67e8f9, {
    mat: 'gloss',
    alpha,
    entityId: 'player',
  });
}

/**
 * Archetype 1: Swarm Wisp (9 subparts) — swift crimson-magenta shard skimmer with swept plasma fins.
 */
function drawSwarmWisp(stage: Stage2D, e: EnemyEntity, time: number, showHpBar: boolean, offsetY: number): void {
  const id = e.id;
  const x = e.x;
  const y = e.y + Math.sin(e.animPhase) * 2.2 + offsetY;
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const rx = -fy;
  const ry = fx;
  const flash = e.hitFlash > 0;
  const bodyHex = flash ? 0xffffff : 0x3b1332;
  const coreHex = flash ? 0xffffff : e.telegraphTimer > 0 ? 0xfde047 : 0xf43f5e;
  const flap = Math.sin(e.animPhase * 1.6) * 0.22;

  // Swept twin wing blades
  stage.drawCapsule(x - fx * 3 + rx * 11, y - fy * 3 + ry * 11, 18, 4.2, e.angle + 2.35 + flap, 0x881337, {
    mat: 'gouache',
    entityId: id,
  });
  stage.drawCapsule(x - fx * 3 - rx * 11, y - fy * 3 - ry * 11, 18, 4.2, e.angle - 2.35 - flap, 0x881337, {
    mat: 'gouache',
    entityId: id,
  });
  // Glowing wing-edge accents
  stage.drawCapsule(x - fx * 5 + rx * 13, y - fy * 5 + ry * 13, 11, 1.8, e.angle + 2.35 + flap, 0xfb7185, {
    mat: 'emissive',
    glow: 0.65,
    entityId: id,
  });
  stage.drawCapsule(x - fx * 5 - rx * 13, y - fy * 5 - ry * 13, 11, 1.8, e.angle - 2.35 - flap, 0xfb7185, {
    mat: 'emissive',
    glow: 0.65,
    entityId: id,
  });
  // Plasma tail spike
  stage.drawPoly(x - fx * 13, y - fy * 13, 7, 3, e.angle + Math.PI, 0xe11d48, {
    chevron: false,
    mat: 'lit',
    entityId: id,
  });
  // Armored obsidian carapace + ruby optic
  stage.drawPoly(x, y, 13.5, 6, e.angle, bodyHex, { mat: 'gouache', entityId: id });
  stage.drawCircle(x + fx * 3, y + fy * 3, 6.2, 0x0f172a, { mat: 'lit', entityId: id });
  stage.drawCircle(x + fx * 4, y + fy * 4, 4.3, coreHex, { mat: 'gloss', entityId: id });
  stage.drawCircle(x + fx * 4.8, y + fy * 4.8, 2.0, 0xfff1f2, { mat: 'emissive', glow: 0.8, entityId: id });

  // Telegraph lunge pulse ring
  if (e.telegraphTimer > 0 && showHpBar) {
    const prog = 1 - e.telegraphTimer / Math.max(0.1, e.telegraphDuration);
    stage.drawRing(x, y, 18 + (1 - prog) * 10, 2.2, 0xf43f5e, { mat: 'emissive', glow: 0.65, alpha: 0.85 });
  }
  if (showHpBar && e.hp < e.maxHp) {
    drawMiniHpBar(stage, x, y - 22, 28, e.hp / e.maxHp, 0xf43f5e);
  }
  void time;
}

/**
 * Archetype 2: Shielded Sentinel (12 subparts) — armored bulwark knight with directional amber Aegis Shield.
 */
function drawShieldedSentinel(stage: Stage2D, e: EnemyEntity, time: number, showHpBar: boolean, offsetY: number): void {
  const id = e.id;
  const x = e.x;
  const y = e.y + offsetY;
  const fx = Math.cos(e.angle);
  const fy = Math.sin(e.angle);
  const rx = -fy;
  const ry = fx;
  const flash = e.hitFlash > 0;
  const hullDark = flash ? 0xffffff : 0x1e293b;
  const plateHex = flash ? 0xffffff : e.stunTimer > 0 ? 0x64748b : 0x475569;
  const trimHex = 0xf59e0b;

  // Heavy tread pods
  stage.drawCapsule(x + rx * 13, y + ry * 13, 20, 5.2, e.angle, 0x0f172a, { mat: 'gouache', entityId: id });
  stage.drawCapsule(x - rx * 13, y - ry * 13, 20, 5.2, e.angle, 0x0f172a, { mat: 'gouache', entityId: id });
  // Broad armored torso & twin brass pauldrons
  stage.drawPoly(x, y, 18.5, 8, e.angle + Math.PI * 0.125, hullDark, { mat: 'gouache', entityId: id });
  stage.drawCircle(x + rx * 12, y + ry * 12, 7.6, plateHex, { mat: 'gouache', entityId: id });
  stage.drawCircle(x - rx * 12, y - ry * 12, 7.6, plateHex, { mat: 'gouache', entityId: id });
  stage.drawCircle(x + rx * 12, y + ry * 12, 3.0, trimHex, { mat: 'gloss', entityId: id });
  stage.drawCircle(x - rx * 12, y - ry * 12, 3.0, trimHex, { mat: 'gloss', entityId: id });

  // Helm dome & glowing amber slit optic
  stage.drawCircle(x + fx * 2, y + fy * 2, 10.5, plateHex, { mat: 'gouache', entityId: id });
  stage.drawCapsule(x + fx * 7, y + fy * 7, 11, 2.8, e.angle + Math.PI * 0.5, 0x090d16, { mat: 'lit', entityId: id });
  stage.drawCapsule(
    x + fx * 7.5,
    y + fy * 7.5,
    8.5,
    1.8,
    e.angle + Math.PI * 0.5,
    e.telegraphTimer > 0 ? 0xf43f5e : 0xfbbf24,
    { mat: 'emissive', glow: 0.75, entityId: id },
  );

  // Frontal curved Hardlight Aegis Shield (shattered by close-range Blade Slash!)
  if (e.shieldHp > 0) {
    const shX = x + fx * 19;
    const shY = y + fy * 19;
    const pulse = 0.85 + Math.sin(time * 8 + e.animPhase) * 0.15;
    stage.drawCapsule(shX, shY, 26, 4.6, e.angle + Math.PI * 0.5, 0xd97706, {
      mat: 'gouache',
      alpha: 0.92,
      entityId: id,
    });
    stage.drawCapsule(shX + fx * 2.2, shY + fy * 2.2, 22, 2.4, e.angle + Math.PI * 0.5, 0xfef08a, {
      mat: 'emissive',
      glow: 0.75 * pulse,
      entityId: id,
    });
    stage.drawCircle(shX + rx * 11, shY + ry * 11, 2.8, 0xfde047, { mat: 'gloss', entityId: id });
    stage.drawCircle(shX - rx * 11, shY - ry * 11, 2.8, 0xfde047, { mat: 'gloss', entityId: id });
  }

  if (showHpBar && e.hp < e.maxHp) {
    drawMiniHpBar(stage, x, y - 27, 36, e.hp / e.maxHp, e.shieldHp > 0 ? 0xf59e0b : 0xfb7185);
  }
}

/**
 * Archetype 3: Mortar Brute (12 subparts) — quad-legged siege construct with dorsal plasma mortar cannon.
 */
function drawMortarBrute(stage: Stage2D, e: EnemyEntity, time: number, showHpBar: boolean, offsetY: number): void {
  const id = e.id;
  const x = e.x;
  const y = e.y + offsetY;
  const flash = e.hitFlash > 0;
  const chargePulse = e.telegraphTimer > 0 ? 1 : 0.35 + Math.sin(time * 5 + e.animPhase) * 0.15;
  const legAngs = [0.65, 2.45, -2.45, -0.65];

  // 4 heavy articulated hydraulic legs
  for (let k = 0; k < legAngs.length; k += 1) {
    const a = e.angle + (legAngs[k] ?? 0);
    const lx = x + Math.cos(a) * 19;
    const ly = y + Math.sin(a) * 19;
    stage.drawCapsule(x + Math.cos(a) * 11, y + Math.sin(a) * 11, 16, 4.6, a, 0x1e293b, { mat: 'gouache', entityId: id });
    stage.drawCircle(lx, ly, 5.2, 0x334155, { mat: 'gouache', entityId: id });
    stage.drawCircle(lx, ly, 2.1, 0xf97316, { mat: 'emissive', glow: 0.4, entityId: id });
  }

  // Hulking furnace chassis
  stage.drawPoly(x, y, 21, 8, Math.PI * 0.125, flash ? 0xffffff : 0x2b1815, { mat: 'gouache', entityId: id });
  stage.drawPoly(x, y, 15.5, 6, e.angle, flash ? 0xffffff : 0x7c2d12, { mat: 'gouache', entityId: id });

  // Dorsal plasma mortar barrel
  stage.drawCircle(x, y, 10.5, 0x0f172a, { mat: 'lit', entityId: id });
  stage.drawRing(x, y, 8.8, 2.4, 0xf97316, { mat: 'gloss', entityId: id });
  stage.drawCircle(x, y, 5.6 + chargePulse * 1.4, 0xfb923c, { mat: 'emissive', glow: 0.55 + chargePulse * 0.55, entityId: id });
  stage.drawCircle(x, y, 2.8, 0xffedd5, { mat: 'emissive', glow: 0.9, entityId: id });

  if (showHpBar && e.hp < e.maxHp) {
    drawMiniHpBar(stage, x, y - 31, 42, e.hp / e.maxHp, 0xf97316);
  }
}

/**
 * Mini-Boss: Storm Warden (15 subparts) — towering levitating Arcane Archon flanked by orbiting lightning pylons.
 */
function drawStormWarden(
  stage: Stage2D,
  e: EnemyEntity,
  time: number,
  showHpBar: boolean,
  offsetY: number,
  scale = 1,
): void {
  const id = e.id;
  const x = e.x;
  const y = e.y + Math.sin(time * 3.2) * 3.0 + offsetY;
  const s = scale;
  const flash = e.hitFlash > 0;
  const cloakHex = flash ? 0xffffff : 0x2e1065;
  const armorHex = flash ? 0xffffff : 0x581c87;
  const goldHex = 0xf59e0b;
  const stormHex = e.telegraphTimer > 0 ? 0xfde047 : 0xc084fc;

  // Orbiting crackling storm ring
  stage.drawRing(x, y, 32 * s, 2.2 * s, stormHex, { mat: 'emissive', glow: 0.5, alpha: 0.6, entityId: id });

  // Twin orbiting lightning pylon obelisks
  for (let k = 0; k < 2; k += 1) {
    const oa = time * 2.2 + k * Math.PI;
    const ox = x + Math.cos(oa) * 30 * s;
    const oy = y + Math.sin(oa) * 19 * s;
    stage.drawPoly(ox, oy, 8.5 * s, 4, oa, 0x1e1b4b, { mat: 'gouache', entityId: id });
    stage.drawCircle(ox, oy, 3.8 * s, 0x38bdf8, { mat: 'emissive', glow: 0.85, entityId: id });
  }

  // Layered armored mantle & gilded broad shoulders
  stage.drawPoly(x, y + 6 * s, 25 * s, 6, Math.PI * 0.5, cloakHex, { mat: 'gouache', entityId: id });
  stage.drawRect(x, y + 1 * s, 36 * s, 16 * s, armorHex, { radius: 7 * s, mat: 'gouache', entityId: id });
  stage.drawPoly(x - 19 * s, y - 3 * s, 10 * s, 3, -Math.PI * 0.72, goldHex, {
    chevron: false,
    mat: 'gouache',
    entityId: id,
  });
  stage.drawPoly(x + 19 * s, y - 3 * s, 10 * s, 3, -Math.PI * 0.28, goldHex, {
    chevron: false,
    mat: 'gouache',
    entityId: id,
  });

  // Chest storm core
  stage.drawCircle(x, y + 2 * s, 7.5 * s, 0x0f172a, { mat: 'lit', entityId: id });
  stage.drawCircle(x, y + 2 * s, 4.8 * s, stormHex, { mat: 'emissive', glow: 0.9, entityId: id });

  // Crowned tri-optic Archon helm
  const hy = y - 13 * s;
  stage.drawPoly(x, hy - 9 * s, 8.5 * s, 3, -Math.PI * 0.5, goldHex, {
    chevron: false,
    mat: 'gloss',
    entityId: id,
  });
  stage.drawCircle(x, hy, 12.5 * s, armorHex, { mat: 'gouache', entityId: id });
  stage.drawCircle(x - 4.5 * s, hy + 1 * s, 2.2 * s, 0x67e8f9, { mat: 'emissive', glow: 0.85, entityId: id });
  stage.drawCircle(x, hy - 1.5 * s, 2.8 * s, 0xfef08a, { mat: 'emissive', glow: 0.95, entityId: id });
  stage.drawCircle(x + 4.5 * s, hy + 1 * s, 2.2 * s, 0x67e8f9, { mat: 'emissive', glow: 0.85, entityId: id });

  if (showHpBar) {
    drawMiniHpBar(stage, x, y - 39 * s, 68 * s, e.hp / e.maxHp, 0xc084fc);
  }
}

export function drawEnemyActor(
  stage: Stage2D,
  e: EnemyEntity,
  time: number,
  showHpBar: boolean,
  offsetY = 0,
  galleryMode = false,
): void {
  if (e.kind === 'wisp') drawSwarmWisp(stage, e, time, showHpBar, offsetY);
  else if (e.kind === 'sentinel') drawShieldedSentinel(stage, e, time, showHpBar, offsetY);
  else if (e.kind === 'brute') drawMortarBrute(stage, e, time, showHpBar, offsetY);
  else drawStormWarden(stage, e, time, showHpBar, offsetY, galleryMode ? 0.78 : 1.0);
}

/**
 * 1:1 physics-synced rendering of active projectiles (never desynced from sim).
 */
export function drawProjectiles(stage: Stage2D, w: AetherWorld): void {
  for (const pr of w.projectiles) {
    if (pr.friendly) {
      stage.drawCapsule(pr.x, pr.y, 19, 3.6, pr.angle, 0x0284c7, { mat: 'gloss', entityId: pr.id });
      stage.drawCapsule(pr.x + Math.cos(pr.angle) * 2.5, pr.y + Math.sin(pr.angle) * 2.5, 13, 2.1, pr.angle, 0xe0f2fe, {
        mat: 'emissive',
        glow: 0.85,
        entityId: pr.id,
      });
    } else {
      stage.drawCircle(pr.x, pr.y, pr.radius + 1.5, 0x4c1d95, { mat: 'gouache', entityId: pr.id });
      stage.drawCircle(pr.x, pr.y, pr.radius * 0.72, pr.colorHex, { mat: 'emissive', glow: 0.8, entityId: pr.id });
      stage.drawCircle(pr.x, pr.y, pr.radius * 0.34, 0xfef08a, { mat: 'emissive', glow: 0.95, entityId: pr.id });
    }
  }
}

/**
 * Crisp grounded telegraph rings aligned 1:1 with simulation hazard zones and countdown progress.
 */
export function drawTelegraphGroundRings(stage: Stage2D, w: AetherWorld): void {
  for (const tz of w.telegraphs) {
    const prog = Math.max(0, Math.min(1, 1 - tz.timer / Math.max(0.05, tz.duration)));
    const ringHex = tz.enemyKind === 'warden' ? 0xc084fc : 0xf43f5e;
    stage.drawCircle(tz.x, tz.y, tz.radius, ringHex, { mat: 'flat', alpha: 0.12 + prog * 0.14 });
    stage.drawRing(tz.x, tz.y, tz.radius, 2.4, ringHex, { mat: 'emissive', glow: 0.55, alpha: 0.88 });
    // Closing inner countdown ring
    const innerR = Math.max(4, tz.radius * (1 - prog));
    stage.drawRing(tz.x, tz.y, innerR, 1.8, 0xfef08a, { mat: 'emissive', glow: 0.7, alpha: 0.85 });
  }
}
