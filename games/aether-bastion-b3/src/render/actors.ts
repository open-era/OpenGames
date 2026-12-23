import type { Stage2D } from '@engine/2d';
import { ARENA_CX, ARENA_CY, CORE_RADIUS } from '../content/catalog.ts';
import type { BastionWorld, EnemyEntity, PickupEntity, ProjectileEntity } from '../sim/types.ts';

function rotOffset(angle: number, lx: number, ly: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [lx * c - ly * s, lx * s + ly * c];
}

function drawOctagon(
  stage: Stage2D,
  x: number,
  y: number,
  r: number,
  color: number,
  rot: number,
  mat: 'lit' | 'gouache' | 'gloss',
  entityId?: string,
): void {
  const s = r * 1.52;
  stage.drawRect(x, y, s, s, color, { rotation: rot, radius: r * 0.24, mat, entityId });
  stage.drawRect(x, y, s, s, color, { rotation: rot + Math.PI / 4, radius: r * 0.24, mat, entityId });
}

function drawDiamond(
  stage: Stage2D,
  x: number,
  y: number,
  r: number,
  color: number,
  rot: number,
  mat: 'lit' | 'gouache' | 'gloss',
  entityId?: string,
  alpha = 1,
): void {
  const s = r * 1.38;
  stage.drawRect(x, y, s, s, color, { rotation: rot + Math.PI / 4, radius: r * 0.16, mat, entityId, alpha });
}

export function drawSanctuaryCore(
  stage: Stage2D,
  cx: number,
  cy: number,
  time: number,
  hpRatio: number,
  hitFlash: number,
  scale = 1,
): void {
  const r = CORE_RADIUS * scale;
  const pulse = 0.86 + Math.sin(time * 3.8) * 0.14;
  const coreCol = hitFlash > 0 ? 0xffffff : hpRatio > 0.35 ? 0x38bdf8 : 0xf43f5e;
  const innerCol = hitFlash > 0 ? 0xfef08a : hpRatio > 0.35 ? 0xe0f2fe : 0xfda4af;

  // Octagonal runestone base
  drawOctagon(stage, cx, cy, r * 1.06, 0x162440, 0, 'lit');
  drawOctagon(stage, cx, cy, r * 0.86, 0x263c66, Math.PI / 8, 'gouache');
  stage.drawRing(cx, cy, r * 0.78, 2.6 * scale, coreCol, { mat: 'gloss', alpha: 0.8 });

  // 4 floating stabilizer ring fins
  for (let i = 0; i < 4; i += 1) {
    const ang = time * 0.75 + (i * Math.PI) * 0.5;
    const fx = cx + Math.cos(ang) * (r * 0.94);
    const fy = cy + Math.sin(ang) * (r * 0.94);
    stage.drawRect(fx, fy, 11 * scale, 5 * scale, 0x475569, { rotation: ang + Math.PI * 0.5, radius: 2, mat: 'lit' });
    stage.drawCircle(fx, fy, 2.5 * scale, coreCol, { mat: 'gloss' });
  }

  // Rotating crystal prism + glowing reactor heart
  drawDiamond(stage, cx, cy, r * 0.58 * pulse, 0x0ea5e9, -time * 0.9, 'gloss', undefined, 0.86);
  drawDiamond(stage, cx, cy, r * 0.42, coreCol, time * 1.4, 'gloss');
  stage.drawCircle(cx, cy, r * 0.24 * pulse, innerCol, { mat: 'gloss' });
}

export function drawPickup(stage: Stage2D, pk: PickupEntity, time: number): void {
  const bob = Math.sin(time * 4.5 + pk.phase) * 2.5;
  const x = pk.x;
  const y = pk.y + bob;
  if (pk.kind === 'shard') {
    drawDiamond(stage, x, y, 10, 0x0284c7, 0, 'lit', pk.id);
    drawDiamond(stage, x, y, 6.8, 0x38bdf8, 0, 'gloss', pk.id);
    stage.drawCircle(x, y - 1, 3.1, 0xfef08a, { mat: 'gloss', entityId: pk.id });
  } else {
    stage.drawCircle(x, y, 10, 0x065f46, { mat: 'lit', entityId: pk.id });
    stage.drawRing(x, y, 10, 2.2, 0x34d399, { mat: 'gloss', entityId: pk.id });
    stage.drawRect(x, y, 11, 3.8, 0xa7f3d0, { radius: 1.5, mat: 'gloss', entityId: pk.id });
    stage.drawRect(x, y, 3.8, 11, 0xa7f3d0, { radius: 1.5, mat: 'gloss', entityId: pk.id });
  }
}

export function drawProjectile(stage: Stage2D, p: ProjectileEntity, time: number): void {
  if (p.kind === 'bolt') {
    const [tx, ty] = rotOffset(p.angle, -8, 0);
    stage.drawRect(p.x + tx, p.y + ty, 16, 4.5, 0x0284c7, { rotation: p.angle, radius: 2.2, mat: 'gloss', alpha: 0.72 });
    stage.drawRect(p.x, p.y, 14, 5.5, 0x38bdf8, { rotation: p.angle, radius: 2.7, mat: 'gloss' });
    stage.drawCircle(p.x + Math.cos(p.angle) * 4, p.y + Math.sin(p.angle) * 4, 3.2, 0xf0f9ff, { mat: 'gloss' });
  } else if (p.kind === 'mortar') {
    const t = 1 - Math.max(0, p.life / Math.max(0.01, p.maxLife));
    const arcY = -Math.sin(t * Math.PI) * 58;
    const sc = 0.85 + Math.sin(t * Math.PI) * 0.45;
    stage.drawCircle(p.x, p.y, 7, 0x000000, { mat: 'shadow', alpha: 0.35 });
    stage.drawCircle(p.x, p.y + arcY, 8.5 * sc, 0x9a3412, { mat: 'lit' });
    stage.drawCircle(p.x, p.y + arcY, 5.6 * sc, 0xfb923c, { mat: 'gloss' });
    stage.drawCircle(p.x, p.y + arcY - 1, 2.8 * sc, 0xfef08a, { mat: 'gloss' });
  } else {
    const rot = time * 8;
    drawDiamond(stage, p.x, p.y, 8.5, 0x7e22ce, rot, 'gloss', undefined, 0.85);
    stage.drawCircle(p.x, p.y, 5.4, 0xe879f9, { mat: 'gloss' });
    stage.drawCircle(p.x, p.y, 2.8, 0xffffff, { mat: 'gloss' });
  }
}

export function drawArcaneVanguard(
  stage: Stage2D,
  x: number,
  y: number,
  aimAngle: number,
  stride: number,
  slashAnim: number,
  hitFlash: number,
  shieldActive: boolean,
  time: number,
): void {
  const id = 'player';
  const bodyCol = hitFlash > 0 ? 0xffffff : 0x1e3a5f;
  const armorCol = hitFlash > 0 ? 0xfef08a : 0x38bdf8;
  const trimCol = 0xe0f2fe;
  const swing = Math.sin(stride) * 3.2;

  // 1. Flowing arcane cloak / cape tail behind vanguard (>= 76px hero framing!)
  const [cx, cy] = rotOffset(aimAngle, -14, Math.sin(time * 6) * 2.2);
  drawDiamond(stage, x + cx, y + cy, 13, 0x1e1b4b, aimAngle, 'gouache', id);
  stage.drawRect(x + cx * 0.82, y + cy * 0.82, 14, 18, 0x312e81, { rotation: aimAngle, radius: 5, mat: 'lit', entityId: id });

  // 2. Articulated stride boots
  const [lfx, lfy] = rotOffset(aimAngle, swing, -10);
  const [rfx, rfy] = rotOffset(aimAngle, -swing, 10);
  stage.drawRect(x + lfx, y + lfy, 11, 7, 0x0f172a, { rotation: aimAngle, radius: 3, mat: 'lit', entityId: id });
  stage.drawRect(x + rfx, y + rfy, 11, 7, 0x0f172a, { rotation: aimAngle, radius: 3, mat: 'lit', entityId: id });

  // 3. Armored shoulder pauldrons with cyan vents
  const [lsx, lsy] = rotOffset(aimAngle, -2, -14);
  const [rsx, rsy] = rotOffset(aimAngle, -2, 14);
  stage.drawRect(x + lsx, y + lsy, 14, 10, 0x1e293b, { rotation: aimAngle, radius: 4, mat: 'lit', entityId: id });
  stage.drawRect(x + rsx, y + rsy, 14, 10, 0x1e293b, { rotation: aimAngle, radius: 4, mat: 'lit', entityId: id });
  stage.drawRect(x + lsx, y + lsy, 8, 3, armorCol, { rotation: aimAngle, radius: 1.5, mat: 'gloss', entityId: id });
  stage.drawRect(x + rsx, y + rsy, 8, 3, armorCol, { rotation: aimAngle, radius: 1.5, mat: 'gloss', entityId: id });

  // 4. Torso cuirass & glowing chest core
  stage.drawRect(x, y, 22, 24, bodyCol, { rotation: aimAngle, radius: 8, mat: 'gouache', entityId: id });
  stage.drawCircle(x, y, 6.2, armorCol, { mat: 'gloss', entityId: id });

  // 5. Off-hand Aegis buckler emitter
  const [shx, shy] = rotOffset(aimAngle, 9, -14);
  stage.drawRect(x + shx, y + shy, 6, 16, shieldActive ? 0x67e8f9 : 0x0ea5e9, {
    rotation: aimAngle + 0.25,
    radius: 3,
    mat: 'gloss',
    entityId: id,
  });

  // 6. Right-hand Arcane Lance / Blade Emitter (barrel tip at +24u)
  const slashSweep = slashAnim > 0 ? (slashAnim / 0.24 - 0.5) * 2.1 : 0;
  const weaponAng = aimAngle + slashSweep;
  const [wx, wy] = rotOffset(weaponAng, 14, 9);
  const [tipX, tipY] = rotOffset(weaponAng, 24, 9);
  stage.drawRect(x + wx, y + wy, 22, 6.5, 0x334155, { rotation: weaponAng, radius: 2.5, mat: 'lit', entityId: id });
  stage.drawRect(x + wx, y + wy, 18, 2.8, armorCol, { rotation: weaponAng, radius: 1.4, mat: 'gloss', entityId: id });
  stage.drawCircle(x + tipX, y + tipY, 3.8, trimCol, { mat: 'gloss', entityId: id });

  // 7. Articulated vanguard helm + glowing cyan visor
  const [hx, hy] = rotOffset(aimAngle, 3, 0);
  const [vx, vy] = rotOffset(aimAngle, 8, 0);
  stage.drawCircle(x + hx, y + hy, 10.5, 0x0f172a, { mat: 'lit', entityId: id });
  stage.drawCircle(x + hx, y + hy, 8.6, 0x334155, { mat: 'gouache', entityId: id });
  stage.drawRect(x + vx, y + vy, 4.5, 11, trimCol, { rotation: aimAngle, radius: 2, mat: 'gloss', entityId: id });
}

export function drawEnemyActor(stage: Stage2D, e: EnemyEntity, time: number, showHpBar: boolean): void {
  const flash = e.hitFlash > 0;
  const telePulse = e.telegraphTimer > 0 ? 0.5 + Math.sin(time * 26) * 0.5 : 0;
  const a = e.facing;

  if (e.kind === 'wisp') {
    const wingFlap = Math.sin(e.animPhase * 2.2) * 0.22;
    const bodyCol = flash ? 0xffffff : telePulse > 0.5 ? 0xfef08a : 0xf43f5e;
    const [lwX, lwY] = rotOffset(a - wingFlap, -5, -13);
    const [rwX, rwY] = rotOffset(a + wingFlap, -5, 13);
    const [tailX, tailY] = rotOffset(a, -12, 0);
    stage.drawRect(e.x + tailX, e.y + tailY, 12, 5, 0x881337, { rotation: a, radius: 2.5, mat: 'gouache', entityId: e.id });
    stage.drawRect(e.x + lwX, e.y + lwY, 15, 5.5, 0xe11d48, { rotation: a - 0.55 - wingFlap, radius: 2.5, mat: 'gloss', entityId: e.id });
    stage.drawRect(e.x + rwX, e.y + rwY, 15, 5.5, 0xe11d48, { rotation: a + 0.55 + wingFlap, radius: 2.5, mat: 'gloss', entityId: e.id });
    drawDiamond(stage, e.x, e.y, 12.5, 0x3b0724, a, 'lit', e.id);
    drawDiamond(stage, e.x, e.y, 9.2, bodyCol, a, 'gloss', e.id);
    const [ex, ey] = rotOffset(a, 5, 0);
    stage.drawCircle(e.x + ex, e.y + ey, 3.6, 0xfff1f2, { mat: 'gloss', entityId: e.id });
  } else if (e.kind === 'sentinel') {
    const hullCol = flash ? 0xbae6fd : 0x334155;
    const accent = e.telegraphTimer > 0 ? 0xfb7185 : flash ? 0xffffff : 0x38bdf8;
    const [lpX, lpY] = rotOffset(a, -3, -15);
    const [rpX, rpY] = rotOffset(a, -3, 15);
    stage.drawRect(e.x + lpX, e.y + lpY, 16, 11, 0x1e293b, { rotation: a, radius: 4, mat: 'lit', entityId: e.id });
    stage.drawRect(e.x + rpX, e.y + rpY, 16, 11, 0x1e293b, { rotation: a, radius: 4, mat: 'lit', entityId: e.id });
    drawOctagon(stage, e.x, e.y, 16.5, hullCol, a, 'gouache', e.id);
    stage.drawCircle(e.x, e.y, 9, 0x0f172a, { mat: 'lit', entityId: e.id });
    const [vx, vy] = rotOffset(a, 5, 0);
    stage.drawRect(e.x + vx, e.y + vy, 4, 10, accent, { rotation: a, radius: 1.5, mat: 'gloss', entityId: e.id });
    const [bx, by] = rotOffset(a, 10, 14);
    stage.drawRect(e.x + bx, e.y + by, 18, 5, 0xf43f5e, { rotation: a + (e.telegraphTimer > 0 ? -0.4 : 0), radius: 2, mat: 'gloss', entityId: e.id });
    if (e.shieldBrokenTimer <= 0) {
      const [sx, sy] = rotOffset(a, 17, 0);
      stage.drawRect(e.x + sx, e.y + sy, 6.5, 30, 0x0284c7, { rotation: a, radius: 3, mat: 'lit', entityId: e.id });
      stage.drawRect(e.x + sx + Math.cos(a) * 1.5, e.y + sy + Math.sin(a) * 1.5, 3.2, 26, 0x7dd3fc, {
        rotation: a,
        radius: 1.5,
        mat: 'gloss',
        entityId: e.id,
      });
    }
  } else if (e.kind === 'mortar') {
    const hull = flash ? 0xfdba74 : 0x431407;
    const plate = flash ? 0xfef08a : 0x9a3412;
    for (let k = 0; k < 3; k += 1) {
      const la = a + (k * Math.PI * 2) / 3 + Math.sin(e.stride + k) * 0.12;
      const lx = e.x + Math.cos(la) * 16;
      const ly = e.y + Math.sin(la) * 16;
      stage.drawRect(lx, ly, 12, 7, 0x1c1917, { rotation: la, radius: 3, mat: 'lit', entityId: e.id });
    }
    drawOctagon(stage, e.x, e.y, 18.5, hull, a, 'lit', e.id);
    drawOctagon(stage, e.x, e.y, 14, plate, a + Math.PI / 8, 'gouache', e.id);
    const [mx, my] = rotOffset(a, 7, 0);
    stage.drawRect(e.x + mx, e.y + my, 20, 11, 0x292524, { rotation: a, radius: 4, mat: 'lit', entityId: e.id });
    stage.drawCircle(e.x + mx + Math.cos(a) * 7, e.y + my + Math.sin(a) * 7, 5.2, e.telegraphTimer > 0 ? 0xfef08a : 0xfb923c, {
      mat: 'gloss',
      entityId: e.id,
    });
    stage.drawCircle(e.x - Math.cos(a) * 5, e.y - Math.sin(a) * 5, 5.5, 0xf97316, { mat: 'gloss', entityId: e.id });
  } else {
    // STORM WARDEN MINI-BOSS
    const hull = flash ? 0xd8b4fe : 0x2e1065;
    const trim = e.telegraphTimer > 0 ? 0xfef08a : 0xc084fc;
    for (let k = 0; k < 2; k += 1) {
      const oa = time * 2.3 + k * Math.PI;
      const ox = e.x + Math.cos(oa) * 32;
      const oy = e.y + Math.sin(oa) * 32;
      drawDiamond(stage, ox, oy, 7.5, 0x581c87, oa, 'lit', e.id);
      stage.drawCircle(ox, oy, 4.2, 0xe879f9, { mat: 'gloss', entityId: e.id });
    }
    const [lwX, lwY] = rotOffset(a, -8, -22);
    const [rwX, rwY] = rotOffset(a, -8, 22);
    stage.drawRect(e.x + lwX, e.y + lwY, 22, 12, 0x4c1d95, { rotation: a - 0.35, radius: 4, mat: 'gouache', entityId: e.id });
    stage.drawRect(e.x + rwX, e.y + rwY, 22, 12, 0x4c1d95, { rotation: a + 0.35, radius: 4, mat: 'gouache', entityId: e.id });
    drawOctagon(stage, e.x, e.y, 22, hull, a, 'lit', e.id);
    stage.drawRing(e.x, e.y, 17, 2.8, trim, { mat: 'gloss', entityId: e.id });
    stage.drawCircle(e.x, e.y, 10, 0x9333ea, { mat: 'gloss', entityId: e.id });
    stage.drawCircle(e.x, e.y, 5.2, 0xfaf5ff, { mat: 'gloss', entityId: e.id });
    const [lsX, lsY] = rotOffset(a, 18, -14);
    const [rsX, rsY] = rotOffset(a, 18, 14);
    stage.drawRect(e.x + lsX, e.y + lsY, 20, 4.5, 0x6b21a8, { rotation: a, radius: 2, mat: 'lit', entityId: e.id });
    stage.drawRect(e.x + rsX, e.y + rsY, 20, 4.5, 0x6b21a8, { rotation: a, radius: 2, mat: 'lit', entityId: e.id });
    stage.drawCircle(e.x + lsX + Math.cos(a) * 10, e.y + lsY + Math.sin(a) * 10, 4.2, 0x38bdf8, { mat: 'gloss', entityId: e.id });
    stage.drawCircle(e.x + rsX + Math.cos(a) * 10, e.y + rsY + Math.sin(a) * 10, 4.2, 0x38bdf8, { mat: 'gloss', entityId: e.id });
  }

  if (showHpBar && !e.isBoss && e.hp < e.maxHp && e.hp > 0) {
    const bw = Math.max(24, e.radius * 1.7);
    const by = e.y - e.radius - 10;
    const ratio = Math.max(0, e.hp / e.maxHp);
    stage.drawRect(e.x, by, bw + 2, 5, 0x020617, { radius: 2, mat: 'flat', alpha: 0.85 });
    stage.drawRect(e.x - bw * 0.5 * (1 - ratio), by, bw * ratio, 3.2, e.kind === 'mortar' ? 0xfb923c : 0xf43f5e, {
      radius: 1.5,
      mat: 'gloss',
    });
  }
}

export function drawCoreAndPickupsLayer(stage: Stage2D, w: BastionWorld, time: number): void {
  drawSanctuaryCore(stage, ARENA_CX, ARENA_CY, time, w.coreHp / w.coreMaxHp, w.coreHitFlash, 1);
  for (const pk of w.pickups) {
    drawPickup(stage, pk, time);
  }
  for (const p of w.projectiles) {
    drawProjectile(stage, p, time);
  }
}
