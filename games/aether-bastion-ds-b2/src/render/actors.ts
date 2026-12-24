import type { Stage2D } from '@engine/2d';
import {
  ARENA_CX,
  ARENA_CY,
  BOSS_NOVA_WINDUP,
  BOSS_STORM_WINDUP,
  CORE_MAX_HP,
  MORTAR_FLIGHT,
  MORTAR_RADIUS,
  PAL,
  SHIELD_BLOCK_RADIUS,
  SHIELD_ORBIT_RADIUS,
} from '../content/catalog.ts';
import type {
  AetherWorld,
  Enemy,
  EnemyBolt,
  HazardZone,
  HeroState,
  MortarShell,
  Pickup,
  PlayerBolt,
} from '../sim/types.ts';

function drawShadow(stage: Stage2D, x: number, y: number, w: number, h: number, entityId?: string, alpha = 0.42): void {
  stage.drawRect(x, y, w, h, 0x000000, { radius: h * 0.5, mat: 'shadow', alpha, entityId });
}

// ── Hero: articulated 12-part Arcane Vanguard ───────────────────────────────
export function drawHero(stage: Stage2D, h: HeroState, time: number, gallery: boolean): void {
  const moving = Math.hypot(h.vx, h.vy) > 20;
  const bob = moving ? Math.sin(h.stridePhase * 2) * 1.8 : Math.sin(time * 2.2) * 1.2;
  const lean = Math.cos(h.stridePhase) * (moving ? 2.4 : 0.6);
  const x = h.x;
  const y = h.y + bob * 0.5;
  const ang = h.aimAngle;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const flash = h.hurtFlash > 0 && Math.floor(time * 30) % 2 === 0;
  const body = flash ? PAL.white : PAL.heroArmor;
  const plate = flash ? PAL.cyanBright : PAL.heroPlate;
  const trim = flash ? PAL.white : PAL.heroTrim;
  const dashFade = h.dashTimer > 0 ? 0.72 : 1;

  // 1) Ground contact shadow + arcane foot aura ring (carries the hero's focal bounds tag).
  drawShadow(stage, x, y + 20, 44, 16, 'player', 0.46);
  stage.drawRect(x, y + 16, 47, 43, PAL.cyanDeep, { radius: 18, mat: 'gloss', alpha: gallery ? 0.28 : 0.2, entityId: 'player', glow: 0.25 });
  stage.drawRing(x, y + 16, 25, 2.4, PAL.cyan, { mat: 'gloss', alpha: gallery ? 0.7 : 0.45 });

  // 2) Energy cloak / cape trailing behind (tagged so the hero's focal AABB includes the full rig).
  stage.drawRect(x - ca * 15 - lean * 0.4, y - sa * 15 + 3, 26, 12, PAL.cyanDeep, { radius: 6, mat: 'gouache', alpha: 0.85 * dashFade, entityId: 'player' });
  stage.drawRect(x - ca * 20, y - sa * 20 + 1, 14, 7, PAL.violet, { radius: 3.5, mat: 'gloss', alpha: 0.65 });

  // 3) Back power cell / thruster pack.
  stage.drawRect(x - ca * 13, y - sa * 13 - 1, 16, 12, PAL.steel, { radius: 4, mat: 'lit' });
  stage.drawCircle(x - ca * 18, y - sa * 18, 3.6, PAL.cyan, { mat: 'gloss', glow: 0.4 });

  // 4) Legs (rotating hip-to-knee plates, animated with stride).
  for (const side of [-1, 1]) {
    const px = x + Math.cos(ang + Math.PI * 0.5) * side * 8;
    const py = y + Math.sin(ang + Math.PI * 0.5) * side * 8 + 9 + Math.sin(h.stridePhase + (side > 0 ? 0 : Math.PI)) * 2.2;
    stage.drawRect(px, py, 10, 13, PAL.steel, { radius: 4, mat: 'lit' });
    stage.drawRect(px + ca * 2, py + 5, 12, 6, PAL.steelLight, { radius: 3, mat: 'gloss' });
  }

  // 5) Torso cuirass.
  stage.drawRect(x, y + 1, 25, 25, body, { radius: 8, mat: 'gouache' });
  stage.drawRect(x, y - 1, 19, 16, plate, { radius: 6, mat: 'lit' });
  // 6) Chest rune core.
  stage.drawCircle(x, y + 1, 4.6, PAL.cyan, { mat: 'gloss', glow: 0.4, alpha: 0.9 });
  stage.drawRing(x, y + 1, 7.5, 1.6, PAL.cyanBright, { mat: 'gloss', alpha: 0.75 });

  // 7-8) Pauldrons (layered shoulder plates).
  for (const side of [-1, 1]) {
    const ox = Math.cos(ang + Math.PI * 0.5) * side * 15;
    const oy = Math.sin(ang + Math.PI * 0.5) * side * 15;
    stage.drawRect(x + ox, y + oy - 1, 13, 15, trim, { radius: 5, mat: 'lit' });
    stage.drawRect(x + ox * 1.05, y + oy - 4, 8, 8, plate, { radius: 3.5, mat: 'gloss' });
    stage.drawCircle(x + ox * 1.15, y + oy - 5, 2, PAL.cyanBright, { mat: 'gloss', alpha: 0.85 });
  }

  // 9) Head cowl + antennae + visor.
  const hx = x + ca * 3;
  const hy = y - 14 + sa * 2;
  stage.drawRect(hx, hy, 16, 15, body, { radius: 6, mat: 'gouache' });
  stage.drawRect(hx + ca * 3, hy + sa * 3, 11, 8, plate, { radius: 3.5, mat: 'lit' });
  stage.drawRect(hx + ca * 7, hy + sa * 7, 6, 4, PAL.cyanBright, { radius: 2, mat: 'gloss', glow: 0.35 });
  stage.drawRect(hx - ca * 5, hy - 10, 2.4, 8, trim, { radius: 1.2, mat: 'lit', entityId: 'player' });
  stage.drawCircle(hx - ca * 5, hy - 11, 2.6, PAL.violet, { mat: 'gloss', glow: 0.35, entityId: 'player' });

  // 10) Aiming arm + arcane bolt-cannon, pivoted to aimAngle.
  const armX = x + ca * 9 + Math.cos(ang + Math.PI * 0.5) * 12;
  const armY = y + sa * 9 + Math.sin(ang + Math.PI * 0.5) * 12;
  stage.drawRect(armX, armY, 17, 9, plate, { radius: 4, mat: 'lit' });
  const gunX = x + ca * 22 + Math.cos(ang + Math.PI * 0.5) * 9;
  const gunY = y + sa * 22 + Math.sin(ang + Math.PI * 0.5) * 9;
  stage.drawRect(gunX, gunY, 22, 8, PAL.steel, { radius: 3, mat: 'gouache' });
  stage.drawRect(gunX + ca * 8, gunY + sa * 8, 12, 5, trim, { radius: 2, mat: 'gloss' });
  stage.drawCircle(gunX + ca * 14, gunY + sa * 14, 3.1, PAL.cyan, { mat: 'gloss', glow: 0.45 });
  if (h.muzzleFlash > 0) {
    stage.drawCircle(gunX + ca * 20, gunY + sa * 20, 7, PAL.cyanBright, { mat: 'gloss', glow: 0.35, alpha: 0.85 });
  }

  // 11) Off-hand arcane blade emitter.
  const bx = x + ca * 10 - Math.cos(ang + Math.PI * 0.5) * 13;
  const by = y + sa * 10 - Math.sin(ang + Math.PI * 0.5) * 13;
  stage.drawRect(bx, by, 14, 6, trim, { radius: 3, mat: 'lit' });
  stage.drawRect(bx + ca * 9, by + sa * 9, 12, 3.4, PAL.cyanBright, { radius: 1.7, mat: 'gloss', glow: 0.3 });
  if (h.slashTimer > 0) {
    stage.drawCircle(bx + ca * 12, by + sa * 12, 5, PAL.cyanBright, { mat: 'gloss', glow: 0.4, alpha: 0.8 });
  }

  // 12) Feet thruster glow + dash streak shimmer.
  if (h.dashTimer > 0) {
    for (let i = 1; i <= 3; i += 1) {
      const tx = x - ca * i * 13;
      const ty = y - sa * i * 13;
      stage.drawRect(tx, ty, 16 - i * 2, 20 - i * 2, PAL.cyan, { radius: 8, mat: 'gloss', alpha: 0.32 - i * 0.07 });
    }
  }
}

// ── Swarm Wisp ──────────────────────────────────────────────────────────────
function drawWisp(stage: Stage2D, e: Enemy, time: number): void {
  const x = e.x;
  const y = e.y;
  const bob = Math.sin(time * 6 + e.phase) * 2.4;
  const flash = e.hurtFlash > 0;
  const charging = e.state === 'windup';
  const charge = charging ? Math.min(1, e.timer / Math.max(0.01, e.windupDur)) : 0;

  // Tattered wings.
  const flap = Math.sin(time * 14 + e.phase) * 0.35;
  for (const side of [-1, 1]) {
    const a = e.angle + side * (0.95 + flap);
    stage.drawRect(x + Math.cos(a) * 13, y + Math.sin(a) * 13 + bob * 0.4, 18, 9, flash ? PAL.white : PAL.violet, {
      radius: 4.5,
      mat: 'gouache',
      alpha: 0.82,
    });
    stage.drawRect(x + Math.cos(a) * 19, y + Math.sin(a) * 19 + bob * 0.4, 10, 4, PAL.magenta, { radius: 2, mat: 'gloss', alpha: 0.70 });
  }
  // Body core.
  stage.drawRect(x, y + bob, 22, 20, flash ? PAL.white : 0x3b1c63, { radius: 9, mat: 'gouache' });
  stage.drawCircle(x + Math.cos(e.angle) * 3, y + bob + Math.sin(e.angle) * 3, 6.2, flash ? PAL.white : PAL.magenta, { mat: 'gloss', glow: 0.35 });
  stage.drawCircle(x + Math.cos(e.angle) * 5, y + bob + Math.sin(e.angle) * 5, 2.6, PAL.gold, { mat: 'gloss' });
  const trace = Math.cos(time * 9 + e.phase) * 10;
  stage.drawRect(x - Math.cos(e.angle) * 12, y + trace * 0.5 + bob, 5, 5, PAL.violet, { radius: 2.5, mat: 'gloss', alpha: 0.7 });
  stage.drawRect(x - Math.cos(e.angle) * 17, y - trace * 0.4 + bob, 3.6, 3.6, PAL.magenta, { radius: 1.8, mat: 'gloss', alpha: 0.55 });

  // Wind-up telegraph ring + lunge arrow.
  if (charging) {
    stage.drawRing(x, y, e.radius + 10 + (1 - charge) * 12, 2.6, PAL.gold, { mat: 'gloss', alpha: 0.55 + 0.4 * charge });
    const lx = x + e.lungeDirX * (26 + charge * 26);
    const ly = y + e.lungeDirY * (26 + charge * 26);
    stage.drawRect(lx, ly, 16 + charge * 12, 5, PAL.magenta, { radius: 2.5, mat: 'gloss', alpha: 0.7 });
    stage.drawCircle(lx + e.lungeDirX * 10, ly + e.lungeDirY * 10, 4 + charge * 2, PAL.gold, { mat: 'gloss', alpha: 0.85, glow: 0.3 });
  }
}

// ── Shielded Sentinel ───────────────────────────────────────────────────────
function drawSentinel(stage: Stage2D, e: Enemy, time: number): void {
  const x = e.x;
  const y = e.y;
  const flash = e.hurtFlash > 0;
  const charging = e.state === 'windup';
  const charge = charging ? Math.min(1, e.timer / Math.max(0.01, e.windupDur)) : 0;
  const fa = e.angle;

  // Heavy treads / base ring.
  stage.drawRect(x, y + 19, 46, 16, 0x000000, { radius: 8, mat: 'shadow', alpha: 0.42 });
  stage.drawRect(x, y + 10, 42, 30, flash ? PAL.white : PAL.iron, { radius: 11, mat: 'gouache' });
  stage.drawRect(x, y + 4, 36, 22, flash ? PAL.cyanBright : PAL.steelLight, { radius: 9, mat: 'lit' });
  // Rotating halo rings.
  stage.drawRing(x, y + 2, 30, 2.2, PAL.gold, { mat: 'gloss', alpha: 0.55 });
  stage.drawRing(x, y + 2, 34 + Math.sin(time * 3 + e.phase) * 2, 1.6, PAL.orange, { mat: 'gloss', alpha: 0.4 });

  // Towering frontal energy shield (regenerating).
  const shieldRatio = e.shieldMax > 0 ? Math.max(0, e.shieldHp / e.shieldMax) : 0;
  if (shieldRatio > 0.02) {
    const sx = x + Math.cos(fa) * 19;
    const sy = y + Math.sin(fa) * 19;
    const col = shieldRatio > 0.5 ? PAL.gold : PAL.orange;
    stage.drawRect(sx, sy, 26, 46, col, { radius: 11, mat: 'gloss', alpha: 0.22 + 0.25 * shieldRatio });
    stage.drawRing(x, y + 2, 25, 2.4, col, { mat: 'gloss', alpha: 0.35 + 0.55 * shieldRatio });
    stage.drawRect(sx, sy, 8, 36, shieldRatio > 0.5 ? PAL.cyanBright : PAL.orange, { radius: 4, mat: 'gloss', alpha: 0.55 });
  }

  // Central eye emitter.
  stage.drawCircle(x + Math.cos(fa) * 5, y + 2 + Math.sin(fa) * 5, 7.5, charging ? PAL.orange : PAL.gold, { mat: 'gloss', glow: 0.35 });
  stage.drawCircle(x + Math.cos(fa) * 7, y + 2 + Math.sin(fa) * 7, 3.2, 0xfff3d1, { mat: 'gloss' });

  // Floating sentinel fins.
  for (let i = 0; i < 3; i += 1) {
    const a = time * 1.6 + e.phase + (i * Math.PI * 2) / 3;
    const fx = x + Math.cos(a) * 27;
    const fy = y + 2 + Math.sin(a) * 15;
    stage.drawRect(fx, fy, 9, 6, PAL.orange, { radius: 3, mat: 'lit', alpha: 0.88 });
  }

  // Telegraphed aim cone.
  if (charging) {
    const len = 72 + charge * 42;
    for (let i = 0; i < 4; i += 1) {
      const d = 26 + (len - 26) * (i / 4);
      stage.drawRect(x + Math.cos(fa) * d, y + 2 + Math.sin(fa) * d, 13, 5, PAL.gold, { radius: 2.5, mat: 'gloss', alpha: 0.3 + 0.45 * charge });
    }
    stage.drawCircle(x + Math.cos(fa) * len, y + 2 + Math.sin(fa) * len, 5 + charge * 4, PAL.orange, { mat: 'gloss', glow: 0.3, alpha: 0.8 });
  }
}

// ── Mortar Brute ────────────────────────────────────────────────────────────
function drawMortar(stage: Stage2D, e: Enemy, time: number): void {
  const x = e.x;
  const y = e.y;
  const flash = e.hurtFlash > 0;
  const charging = e.state === 'windup';
  const charge = charging ? Math.min(1, e.timer / Math.max(0.01, e.windupDur)) : 0;
  const stomp = Math.sin(time * 5 + e.phase) * 1.6;

  stage.drawRect(x, y + 24, 58, 20, 0x000000, { radius: 10, mat: 'shadow', alpha: 0.48 });
  // Layered juggernaut chassis.
  stage.drawRect(x, y + 10 + stomp * 0.4, 54, 42, flash ? PAL.white : 0x2a1d2c, { radius: 15, mat: 'gouache' });
  stage.drawRect(x, y + 3 + stomp * 0.4, 44, 30, flash ? PAL.cyanBright : PAL.steelLight, { radius: 12, mat: 'lit' });
  // Front siege mantle.
  stage.drawRect(x + Math.cos(e.angle) * 16, y + 6 + Math.sin(e.angle) * 12, 22, 34, PAL.iron, { radius: 9, mat: 'gouache' });
  // Mortar barrel (angled up).
  const bx = x + Math.cos(e.angle) * 8;
  const by = y - 8 + Math.sin(e.angle) * 6;
  stage.drawRect(bx, by, 36, 18, PAL.steel, { radius: 8, mat: 'gouache' });
  stage.drawCircle(bx + Math.cos(e.angle) * 15, by + Math.sin(e.angle) * 8, 9.5, PAL.ember, {
    mat: 'gloss',
    glow: 0.35,
    alpha: charging ? 1 : 0.72,
  });
  stage.drawCircle(bx + Math.cos(e.angle) * 15, by + Math.sin(e.angle) * 8, charging ? 5.2 + charge * 2.5 : 3.6, 0xfff1c2, { mat: 'gloss' });

  // Tank treads.
  for (const side of [-1, 1]) {
    stage.drawRect(x + side * 24, y + 16, 13, 26, PAL.steelLight, { radius: 5, mat: 'lit' });
    for (let i = 0; i < 3; i += 1) {
      stage.drawRect(x + side * 24, y + 6 + i * 9, 15, 4, PAL.orange, { radius: 2, mat: 'gloss', alpha: 0.65 });
    }
  }

  // Charging warning glow.
  if (charging) {
    stage.drawRing(x, y, e.radius + 12 + (1 - charge) * 10, 2.8, PAL.orange, { mat: 'gloss', alpha: 0.5 + 0.4 * charge });
    stage.drawRing(x, y, 10 + charge * 14, 3, PAL.red, { mat: 'gloss', alpha: 0.6 });
  }
}

// ── Storm Warden (Boss) ─────────────────────────────────────────────────────
function drawStormWarden(stage: Stage2D, e: Enemy, time: number): void {
  const x = e.x;
  const y = e.y;
  const flash = e.hurtFlash > 0;
  const charging = e.state === 'windup';
  const charge = charging ? Math.min(1, e.timer / Math.max(0.01, e.windupDur)) : 0;
  const enr = e.enraged;
  const main = enr ? PAL.red : PAL.violet;
  const accent = enr ? PAL.orange : PAL.cyan;
  const hover = Math.sin(time * 2.6 + e.phase) * 3.4;

  // Ground shadow + storm aura rings.
  stage.drawRect(x, y + 36, 88, 26, 0x000000, { radius: 13, mat: 'shadow', alpha: 0.5 });
  stage.drawRing(x, y + 6, 52 + Math.sin(time * 3) * 3, 3, main, { mat: 'gloss', alpha: 0.55 });
  stage.drawRing(x, y + 6, 62 + Math.cos(time * 2.2) * 4, 2, accent, { mat: 'gloss', alpha: 0.42 });

  // Rotating storm shards (6 orbiting blades).
  for (let i = 0; i < 6; i += 1) {
    const a = time * 1.3 + e.phase + (i * Math.PI * 2) / 6;
    const rx = x + Math.cos(a) * 50;
    const ry = y + 6 + Math.sin(a) * 30 + hover * 0.3;
    stage.drawRect(rx, ry, 17, 8, enr ? PAL.orange : PAL.violet, { radius: 3.5, mat: 'gloss', alpha: 0.85 });
    stage.drawCircle(rx, ry, 3, PAL.cyanBright, { mat: 'gloss', alpha: 0.9 });
  }

  // Crowned torso / armor.
  stage.drawRect(x, y - 2 + hover * 0.4, 60, 56, flash ? PAL.white : 0x24143f, { radius: 20, mat: 'gouache' });
  stage.drawRect(x, y - 8 + hover * 0.4, 48, 40, flash ? PAL.cyanBright : 0x4a3178, { radius: 16, mat: 'lit' });
  stage.drawRect(x, y - 18 + hover * 0.4, 34, 24, flash ? PAL.white : main, { radius: 11, mat: 'gouache' });
  // Core eye.
  stage.drawCircle(x, y - 3 + hover * 0.4, 11.5, flash ? PAL.white : accent, { mat: 'gloss', glow: 0.4, alpha: charging ? 1 : 0.86 });
  stage.drawCircle(x, y - 3 + hover * 0.4, 5.4, 0xffffff, { mat: 'gloss', alpha: 0.92 });
  // Storm crown prongs.
  for (const side of [-1, 1]) {
    stage.drawRect(x + side * 19, y - 30 + hover * 0.4, 9, 24, enr ? PAL.orange : PAL.cyan, { radius: 4, mat: 'gloss' });
    stage.drawRect(x + side * 30, y - 14 + hover * 0.4, 16, 10, PAL.steelLight, { radius: 4, mat: 'lit' });
    stage.drawCircle(x + side * 36, y - 14 + hover * 0.4, 4, accent, { mat: 'gloss', glow: 0.35 });
  }
  // Lightning cracks across body.
  stage.drawRect(x - 12, y + 8 + hover * 0.4, 5, 14, accent, { radius: 2, mat: 'gloss', alpha: 0.75 + 0.2 * Math.sin(time * 12) });
  stage.drawRect(x + 8, y + 6 + hover * 0.4, 4, 18, accent, { radius: 2, mat: 'gloss', alpha: 0.75 + 0.2 * Math.cos(time * 10) });

  // Charge glow before release.
  if (charging) {
    stage.drawRing(x, y - 4, 44 + (1 - charge) * 16, 3.2, accent, { mat: 'gloss', alpha: 0.45 + 0.45 * charge });
    stage.drawRing(x, y - 4, 24 + charge * 18, 2.4, enr ? PAL.red : PAL.gold, { mat: 'gloss', alpha: 0.55 + 0.3 * charge });
  }
}

export function drawEnemy(stage: Stage2D, e: Enemy, time: number): void {
  if (e.kind === 'wisp') drawWisp(stage, e, time);
  else if (e.kind === 'sentinel') drawSentinel(stage, e, time);
  else if (e.kind === 'mortar') drawMortar(stage, e, time);
  else drawStormWarden(stage, e, time);
}

export function drawEnemyShadows(stage: Stage2D, w: AetherWorld, time: number): void {
  for (const e of w.enemies) {
    if (e.kind === 'boss') continue; // boss draws its own shadow
    const wd = e.radius * 2.1;
    drawShadow(stage, e.x, e.y + e.radius * 0.72, wd, e.radius * 0.78, e.id, 0.4);
  }
  for (const p of w.pickups) {
    drawShadow(stage, p.x, p.y + 10, 20, 8, p.id, 0.34);
  }
  for (const z of w.hazards) {
    if (z.kind === 'storm') {
      // Lightning target rune.
      const k = Math.min(1, z.t / Math.max(0.01, z.dur));
      stage.drawRing(z.x, z.y, z.radius, 2.6, PAL.gold, { mat: 'gloss', alpha: 0.4 + 0.45 * k });
      stage.drawRing(z.x, z.y, z.radius * (1.05 - k * 0.85), 3.2, PAL.cyanBright, { mat: 'gloss', alpha: 0.4 + 0.5 * k });
      stage.drawCircle(z.x, z.y, 6 + k * 5, PAL.cyan, { mat: 'gloss', alpha: 0.45 + 0.4 * k, glow: 0.3 });
      stage.drawRect(z.x, z.y, 44 * k, 3, PAL.gold, { mat: 'gloss', alpha: 0.8 });
      stage.drawRect(z.x, z.y, 3, 44 * k, PAL.gold, { mat: 'gloss', alpha: 0.8 });
    } else {
      // Empty tint for mortar/nova; rings drawn in hazard layer.
    }
  }
}

// ── Sanctuary Core ──────────────────────────────────────────────────────────
export function drawCore(stage: Stage2D, x: number, y: number, hp: number, maxHp: number, hurtFlash: number, time: number, showBar: boolean): void {
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
  const flash = hurtFlash > 0;
  const main = flash ? PAL.white : ratio > 0.5 ? PAL.cyan : ratio > 0.25 ? PAL.gold : PAL.red;

  // Rotating containment rings.
  stage.drawRing(x, y + 2, 31 + pulse * 2, 2.6, main, { mat: 'gloss', alpha: 0.75 });
  stage.drawRing(x, y + 2, 38 - pulse * 1.5, 1.8, PAL.violet, { mat: 'gloss', alpha: 0.6 });
  for (let i = 0; i < 4; i += 1) {
    const a = time * 1.15 + (i * Math.PI) / 2;
    stage.drawCircle(x + Math.cos(a) * 35, y + 2 + Math.sin(a) * 16, 4.2, PAL.cyanBright, { mat: 'gloss', glow: 0.35, alpha: 0.9 });
  }
  // Crystal body (faceted diamond built from rotated slabs).
  stage.drawRect(x, y + 1, 30, 34, main, { radius: 10, mat: 'gloss', glow: 0.42, alpha: flash ? 1 : 0.92 });
  stage.drawRect(x, y - 2, 20, 24, PAL.cyanBright, { radius: 7, mat: 'gloss', alpha: 0.9 });
  stage.drawRect(x - 7, y + 1, 6, 18, PAL.white, { radius: 3, mat: 'gloss', alpha: 0.55 });
  stage.drawRect(x + 7, y + 2, 5, 14, PAL.cyanDeep, { radius: 2.5, mat: 'gouache', alpha: 0.55 });
  stage.drawCircle(x, y + 1, 6.5 + pulse * 1.4, PAL.white, { mat: 'gloss', glow: 0.45, alpha: 0.85 });

  // Health bar above the core (hidden in the studio gallery).
  if (showBar) {
    const bw = 70;
    stage.drawRect(x, y - 46, bw + 4, 10, 0x060a16, { radius: 4, mat: 'flat', alpha: 0.85 });
    stage.drawRect(x - (bw * (1 - ratio)) / 2, y - 46, bw * ratio, 6, main, { radius: 3, mat: 'gloss', glow: 0.2 });
  }
}

// ── Pickups, bolts, telegraphs, shells, slashes, shield ─────────────────────
export function drawPickup(stage: Stage2D, p: Pickup, time: number): void {
  const bob = Math.sin(time * 4 + p.phase) * 2.6;
  const x = p.x;
  const y = p.y + bob;
  if (p.kind === 'mote') {
    stage.drawRect(x, y, 15, 15, PAL.gold, { radius: 7.5, mat: 'gloss', glow: 0.35 });
    stage.drawCircle(x, y, 6, 0xfff6cf, { mat: 'gloss' });
    stage.drawRing(x, y, 11 + Math.sin(time * 6 + p.phase) * 1.5, 1.6, PAL.gold, { mat: 'gloss', alpha: 0.5 });
  } else if (p.kind === 'heal') {
    stage.drawRect(x, y, 22, 22, PAL.green, { radius: 8, mat: 'gloss', glow: 0.3 });
    stage.drawRect(x, y, 12, 4.4, 0x08321d, { radius: 2, mat: 'flat' });
    stage.drawRect(x, y, 4.4, 12, 0x08321d, { radius: 2, mat: 'flat' });
    stage.drawRing(x, y, 15 + Math.sin(time * 5 + p.phase) * 2, 1.8, PAL.green, { mat: 'gloss', alpha: 0.5 });
  } else {
    stage.drawRect(x, y, 23, 23, PAL.violet, { radius: 6, mat: 'gloss', glow: 0.35 });
    stage.drawRect(x, y, 13, 13, PAL.cyanBright, { radius: 3, mat: 'gloss', alpha: 0.9 });
    stage.drawRect(x - 9, y, 4, 16, PAL.cyan, { mat: 'gloss', alpha: 0.9 });
    stage.drawRect(x + 9, y, 4, 16, PAL.cyan, { mat: 'gloss', alpha: 0.9 });
    stage.drawRing(x, y, 17 + Math.sin(time * 7 + p.phase) * 2, 1.8, PAL.cyan, { mat: 'gloss', alpha: 0.55 });
  }
}

export function drawPlayerBolt(stage: Stage2D, b: PlayerBolt): void {
  const a = Math.atan2(b.vy, b.vx);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  stage.drawRect(b.x - ca * 8, b.y - sa * 8, 22, 6, PAL.cyan, { radius: 3, mat: 'gloss', glow: 0.35, alpha: 0.55 });
  stage.drawRect(b.x, b.y, 14, 8, PAL.cyanBright, { radius: 4, mat: 'gloss', glow: 0.4 });
  stage.drawCircle(b.x + ca * 4, b.y + sa * 4, 4.4, PAL.white, { mat: 'gloss' });
}

export function drawEnemyBolt(stage: Stage2D, b: EnemyBolt): void {
  const col = b.boss ? PAL.violet : PAL.orange;
  const core = b.boss ? PAL.magenta : PAL.gold;
  stage.drawRect(b.x - Math.cos(b.angle) * 8, b.y - Math.sin(b.angle) * 8, 18, 9, col, { radius: 4.5, mat: 'gloss', alpha: 0.55 });
  stage.drawCircle(b.x, b.y, b.radius + 1, col, { mat: 'gloss', glow: 0.3, alpha: 0.92 });
  stage.drawCircle(b.x, b.y, b.radius * 0.52, core, { mat: 'gloss' });
}

export function drawMortarShell(stage: Stage2D, s: MortarShell): void {
  const k = Math.max(0, Math.min(1, s.t / Math.max(0.01, s.dur)));
  const x = s.x0 + (s.x1 - s.x0) * k;
  const y = s.y0 + (s.y1 - s.y0) * k - Math.sin(k * Math.PI) * 86;
  // Ground marker at the landing point while in flight.
  stage.drawRect(x, y + 34, 14, 8, 0x000000, { radius: 4, mat: 'shadow', alpha: 0.34 * (1 - k * 0.4) });
  stage.drawRect(x, y, 20, 16, PAL.ember, { radius: 7, mat: 'gloss', glow: 0.35 });
  stage.drawCircle(x, y, 6.5, 0xfff1c2, { mat: 'gloss' });
  stage.drawRect(x, y + 6, 12, 3, PAL.red, { radius: 1.5, mat: 'gloss', alpha: 0.7 });
}

export function drawHazardZone(stage: Stage2D, z: HazardZone, time: number): void {
  const k = Math.max(0, Math.min(1, z.t / Math.max(0.01, z.dur)));
  if (z.kind === 'mortar') {
    const outer = z.radius;
    const inner = outer * (1 - k * 0.86);
    stage.drawCircle(z.x, z.y, outer, PAL.orange, { mat: 'flat', alpha: 0.12 + 0.14 * k });
    stage.drawRing(z.x, z.y, outer, 2.6, PAL.orange, { mat: 'gloss', alpha: 0.5 + 0.4 * k });
    stage.drawRing(z.x, z.y, Math.max(4, inner), 3.0, k > 0.75 ? PAL.white : PAL.gold, { mat: 'gloss', alpha: 0.65 + 0.3 * k });
    stage.drawCircle(z.x, z.y, 5, PAL.gold, { mat: 'gloss', alpha: 0.75 });
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      stage.drawRect(z.x + Math.cos(a) * (outer - 8), z.y + Math.sin(a) * (outer - 8), 8, 3.4, PAL.red, { radius: 1.7, mat: 'gloss', alpha: 0.5 + 0.4 * k });
    }
    void MORTAR_RADIUS;
    void MORTAR_FLIGHT;
  } else if (z.kind === 'nova') {
    const outer = z.radius;
    const inner = outer * (1 - k * 0.92);
    stage.drawCircle(z.x, z.y, outer, PAL.magenta, { mat: 'flat', alpha: 0.1 + 0.16 * k });
    stage.drawRing(z.x, z.y, outer, 3.4, PAL.magenta, { mat: 'gloss', alpha: 0.55 + 0.35 * k });
    stage.drawRing(z.x, z.y, Math.max(6, inner), 4, k > 0.7 ? PAL.white : PAL.violet, { mat: 'gloss', alpha: 0.7 + 0.25 * k });
    // Blinking core warning.
    if (Math.floor(time * 10) % 2 === 0) {
      stage.drawCircle(z.x, z.y, 10 + k * 8, PAL.magenta, { mat: 'gloss', alpha: 0.55, glow: 0.3 });
    }
    void BOSS_NOVA_WINDUP;
    void BOSS_STORM_WINDUP;
  }
}

export function drawShieldOverlay(stage: Stage2D, h: HeroState, time: number): void {
  if (h.shieldTimer <= 0) return;
  const fade = h.shieldTimer < 0.8 ? 0.35 + 0.35 * Math.sin(time * 22) : 0.5;
  stage.drawRing(h.x, h.y, SHIELD_BLOCK_RADIUS - 4 + Math.sin(time * 5) * 1.6, 2.4, PAL.cyan, { mat: 'gloss', alpha: fade });
  // Orbiting arcane nodes.
  for (let i = 0; i < 3; i += 1) {
    const a = time * 3.1 + (i * Math.PI * 2) / 3;
    const nx = h.x + Math.cos(a) * SHIELD_ORBIT_RADIUS;
    const ny = h.y + Math.sin(a) * SHIELD_ORBIT_RADIUS * 0.9;
    stage.drawRect(nx, ny, 11, 11, PAL.cyanBright, { radius: 3.5, mat: 'gloss', glow: 0.3, alpha: 0.92 });
    stage.drawCircle(nx, ny, 3, PAL.violet, { mat: 'gloss' });
  }
}

export function drawSlashVisual(stage: Stage2D, x: number, y: number, angle: number, t: number, dur: number): void {
  const k = Math.max(0, Math.min(1, t / Math.max(0.01, dur)));
  const alpha = 1 - k;
  const sweep = 2.2;
  const start = angle - sweep * 0.55;
  const reach = 44 + k * 46;
  for (let i = 0; i < 7; i += 1) {
    const a = start + (i / 6) * sweep * (0.3 + k * 0.7);
    const px = x + Math.cos(a) * reach;
    const py = y + Math.sin(a) * reach;
    const wgt = 6 * alpha + 2;
    stage.drawRect(px, py, 26 - i * 1.6, wgt, i % 2 === 0 ? PAL.cyanBright : PAL.cyan, { radius: wgt * 0.5, mat: 'gloss', alpha: alpha * 0.85, glow: 0.3 });
  }
  stage.drawRing(x, y, reach * 0.82, 2.4, PAL.cyan, { mat: 'gloss', alpha: alpha * 0.5 });
}

export function drawDamageNumbers(stage: Stage2D, w: AetherWorld, time: number): void {
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
    if (e.kind === 'boss') continue; // boss uses top boss bar
    if (ratio >= 0.999 && e.shieldHp >= e.shieldMax) continue;
    const bw = e.kind === 'mortar' ? 46 : e.kind === 'sentinel' ? 38 : 26;
    const by = e.y - e.radius - 14;
    stage.drawRect(e.x, by, bw + 2, 7, 0x060a16, { radius: 3, mat: 'flat', alpha: 0.82 });
    stage.drawRect(e.x - (bw * (1 - ratio)) / 2, by, bw * ratio, 4, e.hurtFlash > 0 ? PAL.white : PAL.red, { radius: 2, mat: 'gloss' });
    if (e.kind === 'sentinel' && e.shieldMax > 0) {
      const sr = Math.max(0, e.shieldHp / e.shieldMax);
      if (sr > 0.02) {
        stage.drawRect(e.x - (bw * (1 - sr)) / 2, by - 5, bw * sr, 3, PAL.gold, { radius: 1.5, mat: 'gloss', alpha: 0.9 });
      }
    }
  }
  void time;
  void ARENA_CX;
  void ARENA_CY;
  void CORE_MAX_HP;
}
