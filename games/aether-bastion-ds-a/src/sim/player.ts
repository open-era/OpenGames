import { clamp, dist2D, normalizeSafe2D, type InputSnapshot, type SimTickContext } from '@engine';
import {
  ARENA_H, ARENA_MARGIN, ARENA_W, ATTACK_HITBOX_SCALE, BOLT_CRIT_CHANCE, BOLT_DMG, CORE_RADIUS, CORE_X, CORE_Y,
  DASH_CD, DASH_IFRAMES, DASH_SPEED, DASH_TIME, ENEMY_STATS, FIRE_INTERVAL, FIRE_INTERVAL_OVERDRIVE,
  OVERDRIVE_BOLT_DMG, OVERDRIVE_BOLT_INTERVAL, OVERDRIVE_BOLT_RANGE, OVERDRIVE_BOLT_TARGETS, OVERDRIVE_DURATION,
  OVERDRIVE_MAX, OVERDRIVE_PULSE_DMG, OVERDRIVE_PULSE_RADIUS, OVERDRIVE_SHIELD, PLAYER_RADIUS, PLAYER_SPEED,
  SLASH_ARC, SLASH_AUTO_RANGE, SLASH_CD, SLASH_DMG, SLASH_RANGE, VIEW_H, VIEW_W,
} from '../content/waves.ts';
import { addEnergy, damageCore, damageEnemy, isBossKind, updateBolts, updateCoreHeal, updateEnemy, updatePickups, updateWaves, updateZone } from './enemies.ts';
import { makeBolt, VIEW_HALF_H, VIEW_HALF_W, type TickCtx } from './spawn.ts';
import type { BastionAction, BastionEvent, BastionWorld, Enemy } from './types.ts';

export function stepGallery(w: BastionWorld, dt: number): void {
  w.galleryTick += dt;
  const t = w.galleryTick;
  w.stridePhase = t * 2.4;
  w.aimAngle = -0.42 + Math.sin(t * 0.9) * 0.2;
  w.aimX = w.px + Math.cos(w.aimAngle) * 40;
  w.aimY = w.py + Math.sin(w.aimAngle) * 40;
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e) continue;
    e.phase += dt;
    if (e.kind === 'brute') {
      e.charge = 0.5 + 0.34 * Math.sin(t * 1.5);
      e.angle = 0.18 + Math.sin(t) * 0.14;
      e.windupTotal = 0.6;
    } else {
      e.angle = 0.35 + Math.sin(t * 1.1 + i) * 0.45;
    }
  }
  for (const z of w.zones) {
    if (z.phase === 'warn') z.timer = z.total * (0.42 + 0.28 * (0.5 + 0.5 * Math.sin(t * 1.3)));
  }
  for (const p of w.pulses) {
    p.age = Math.min(p.total * 0.72, 0.12 + (0.5 + 0.5 * Math.sin(t * 1.7)) * p.total * 0.6);
  }
  for (let i = 0; i < w.lightnings.length; i += 1) {
    const l = w.lightnings[i];
    if (l) l.age = 0.04 + (0.5 + 0.5 * Math.sin(t * 2.1 + i)) * l.total * 0.7;
  }
  for (const p of w.pickups) p.phase += dt;
  w.corePulse = 0.4 + 0.3 * Math.sin(t * 2.2);
  w.slashTimer = 0.24;
  w.combo = 7 + Math.round(Math.sin(t * 0.6));
}

export function doSlash(w: BastionWorld, angle: number, tc: TickCtx): void {
  w.slashCd = SLASH_CD;
  w.slashTimer = 0.22;
  w.slashAngle = angle;
  w.slashHeavy = true;
  w.slashId += 1;
  w.fireCd = Math.max(w.fireCd, 0.04);
  const half = SLASH_ARC * 0.5;
  for (const e of w.enemies) {
    if (!e.active || e.state === 'spawn') continue;
    const dx = e.x - w.px;
    const dy = e.y - w.py;
    const d = Math.hypot(dx, dy);
    if (d > SLASH_RANGE * ATTACK_HITBOX_SCALE + e.radius) continue;
    const diff = Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle));
    if (Math.abs(diff) > half + 0.24) continue;
    damageEnemy(w, e, SLASH_DMG, { heavy: true, fromX: w.px, fromY: w.py, knockback: 190 }, tc);
  }
  // Parry-close mortar shells inside the arc.
  for (const s of w.shells) {
    if (!s.active) continue;
    const dx = s.tx - w.px;
    const dy = s.ty - w.py;
    const d = Math.hypot(dx, dy);
    if (d > SLASH_RANGE + 28) continue;
    const diff = Math.atan2(Math.sin(Math.atan2(dy, dx) - angle), Math.cos(Math.atan2(dy, dx) - angle));
    if (Math.abs(diff) > half + 0.24) continue;
    s.active = false;
    tc.emit({ kind: 'shieldBreak', x: s.tx, y: s.ty });
    w.score += 10;
  }
}

export function triggerOverdrive(w: BastionWorld, tc: TickCtx): void {
  w.energy = 0;
  w.overdriveTimer = OVERDRIVE_DURATION;
  w.overdriveTick = 0;
  w.shield = Math.max(w.shield, OVERDRIVE_SHIELD);
  w.invuln = Math.max(w.invuln, 0.4);
  w.pulses.push({ x: w.px, y: w.py, radius: OVERDRIVE_PULSE_RADIUS, age: 0, total: 0.52, kind: 'overdrive', active: true });
  w.pulses.push({ x: w.px, y: w.py, radius: 64, age: 0, total: 0.72, kind: 'shield', active: true });
  tc.emit({ kind: 'overdrive', x: w.px, y: w.py });
  tc.emit({ kind: 'pulse', x: w.px, y: w.py, radius: OVERDRIVE_PULSE_RADIUS });
  for (const e of w.enemies) {
    if (!e.active) continue;
    if (dist2D(w.px, w.py, e.x, e.y) <= OVERDRIVE_PULSE_RADIUS + e.radius) {
      damageEnemy(w, e, OVERDRIVE_PULSE_DMG, { heavy: true, fromX: w.px, fromY: w.py, knockback: 260 }, tc);
    }
  }
  w.coreHp = Math.min(w.coreMaxHp, w.coreHp + 6);
  w.corePulse = 0.5;
}
export function stepBastionWorld(
  w: BastionWorld,
  input: InputSnapshot<BastionAction>,
  ctx: SimTickContext<BastionEvent>,
): void {
  w.frameId += 1;
  if (w.galleryFocus !== null) {
    stepGallery(w, ctx.dt);
    return;
  }
  if (w.outcome !== 'playing') return;
  const dt = ctx.dt;
  const tc: TickCtx = { rng: ctx.rng, emit: ctx.emit, time: ctx.time };
  const emit = ctx.emit;
  w.tick += 1;
  w.time += dt;

  const mx = input.moveX || input.axis('left', 'right');
  const my = input.moveY || input.axis('up', 'down');
  const mv = normalizeSafe2D(mx, my);
  w.moveX = mv.x;
  w.moveY = mv.y;

  if (w.dashCd > 0) w.dashCd = Math.max(0, w.dashCd - dt);
  if (w.dashTimer > 0) w.dashTimer = Math.max(0, w.dashTimer - dt);
  if (w.invuln > 0) w.invuln = Math.max(0, w.invuln - dt);
  if (w.hurtFlash > 0) w.hurtFlash = Math.max(0, w.hurtFlash - dt);
  if (w.fireCd > 0) w.fireCd = Math.max(0, w.fireCd - dt);
  if (w.slashCd > 0) w.slashCd = Math.max(0, w.slashCd - dt);
  if (w.slashTimer > 0) w.slashTimer = Math.max(0, w.slashTimer - dt);
  if (w.corePulse > 0) w.corePulse = Math.max(0, w.corePulse - dt);
  if (w.coreHitFlash > 0) w.coreHitFlash = Math.max(0, w.coreHitFlash - dt);
  if (w.comboTimer > 0) {
    w.comboTimer -= dt;
    if (w.comboTimer <= 0) {
      if (w.combo >= 5) emit({ kind: 'comboBreak' });
      w.combo = 0;
      w.comboTimer = 0;
    }
  }
  if (w.overdriveTimer > 0) {
    w.overdriveTimer = Math.max(0, w.overdriveTimer - dt);
    if (w.overdriveTimer <= 0) w.shield = 0;
  }

  // Dash with brief i-frames
  if (input.pressed('dash', 4) && w.dashCd <= 0) {
    const dirX = mv.len > 0.1 ? mv.x : Math.cos(w.aimAngle);
    const dirY = mv.len > 0.1 ? mv.y : Math.sin(w.aimAngle);
    w.dashDirX = dirX;
    w.dashDirY = dirY;
    w.dashTimer = DASH_TIME;
    w.dashCd = DASH_CD;
    w.invuln = Math.max(w.invuln, DASH_IFRAMES);
    w.trailMarks.push({ x: w.px, y: w.py, angle: Math.atan2(dirY, dirX), life: 0.34, total: 0.34, active: true });
    emit({ kind: 'dash', x: w.px, y: w.py, angle: Math.atan2(dirY, dirX) });
  }

  // Movement integration (snappy top-down steering)
  if (w.dashTimer > 0) {
    w.vx = w.dashDirX * DASH_SPEED;
    w.vy = w.dashDirY * DASH_SPEED;
    if (Math.floor(w.dashTimer * 60) % 3 === 0) {
      w.trailMarks.push({ x: w.px, y: w.py, angle: Math.atan2(w.dashDirY, w.dashDirX), life: 0.3, total: 0.3, active: true });
    }
  } else {
    const accel = mv.len > 0.05 ? 16 : 20;
    w.vx += (mv.x * PLAYER_SPEED - w.vx) * Math.min(1, dt * accel);
    w.vy += (mv.y * PLAYER_SPEED - w.vy) * Math.min(1, dt * accel);
  }
  const prevX = w.px;
  const prevY = w.py;
  w.px = clamp(w.px + w.vx * dt, ARENA_MARGIN + 14, ARENA_W - ARENA_MARGIN - 14);
  w.py = clamp(w.py + w.vy * dt, ARENA_MARGIN + 14, ARENA_H - ARENA_MARGIN - 14);
  const dCoreP = dist2D(w.px, w.py, w.coreX, w.coreY);
  const minCore = CORE_RADIUS + PLAYER_RADIUS + 2;
  if (dCoreP < minCore && dCoreP > 0.001) {
    const push = normalizeSafe2D(w.px - w.coreX, w.py - w.coreY);
    w.px = w.coreX + push.x * minCore;
    w.py = w.coreY + push.y * minCore;
  }
  const moved = Math.hypot(w.px - prevX, w.py - prevY) / Math.max(1e-6, dt);
  w.stridePhase += (moved / PLAYER_SPEED) * dt * 9.5;

  // Aim from pointer (screen-normalized -> fixed camera world space)
  const aimWorldX = w.camX + input.pointerNormX * VIEW_HALF_W;
  const aimWorldY = w.camY + input.pointerNormY * VIEW_HALF_H;
  const aimDx = aimWorldX - w.px;
  const aimDy = aimWorldY - w.py;
  const aimDist = Math.hypot(aimDx, aimDy);
  w.aimX = aimWorldX;
  w.aimY = aimWorldY;
  let aimAngle = aimDist > 3 ? Math.atan2(aimDy, aimDx) : w.aimAngle;

  let nearest: Enemy | null = null;
  let nearestD = Infinity;
  let threat: Enemy | null = null;
  for (const e of w.enemies) {
    if (!e.active || e.state === 'spawn') continue;
    const d = dist2D(w.px, w.py, e.x, e.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
    if (isBossKind(e.kind)) { threat = e; break; }
  }
  // Auto-aim fallback: keyboard/pointer centered on the hero, or the pointer sits on top of the hero.
  const autoAim = (Math.abs(input.pointerNormX) < 0.02 && Math.abs(input.pointerNormY) < 0.02 && input.activeDevice !== 'mouse') || aimDist < 18;
  if (autoAim && nearest) {
    aimAngle = Math.atan2(nearest.y - w.py, nearest.x - w.px);
    w.aimX = nearest.x;
    w.aimY = nearest.y;
  }
  w.aimAngle = aimAngle;

  // Close-range blade slash (explicit or auto within blade reach)
  const slashPressed = input.pressed('slash', 4);
  const autoSlash = input.held('fire') && nearest !== null && nearestD <= SLASH_AUTO_RANGE + nearest.radius && w.slashCd <= 0 && w.fireCd > 0.012;
  if ((slashPressed || autoSlash) && w.slashCd <= 0) {
    let sa = aimAngle;
    if (slashPressed && nearest && (autoAim || input.activeDevice !== 'mouse')) {
      sa = Math.atan2(nearest.y - w.py, nearest.x - w.px);
    }
    w.aimAngle = sa;
    doSlash(w, sa, tc);
    emit({ kind: 'slash', x: w.px, y: w.py, angle: sa });
  }

  // Overdrive (E / Right-Click) when the energy gauge is full
  if ((input.pressed('overdrive', 4) || input.secondaryPressed) && w.energy >= OVERDRIVE_MAX && w.overdriveTimer <= 0) {
    triggerOverdrive(w, tc);
  }

  // Primary fire
  const firing = input.held('fire') || input.pointerDown;
  const interval = w.overdriveTimer > 0 ? FIRE_INTERVAL_OVERDRIVE : FIRE_INTERVAL;
  if (firing && w.fireCd <= 0) {
    const od = w.overdriveTimer > 0;
    const crit = ctx.rng.chance(BOLT_CRIT_CHANCE);
    const dmg = od ? OVERDRIVE_BOLT_DMG : BOLT_DMG;
    const ox = w.px + Math.cos(aimAngle) * 16;
    const oy = w.py + Math.sin(aimAngle) * 16;
    makeBolt(w, ox, oy, aimAngle, dmg, crit, od);
    w.fireCd = interval;
    emit({ kind: 'bolt', x: w.px, y: w.py, angle: aimAngle, overdrive: od });
  }

  // Overdrive chain lightning strikes
  if (w.overdriveTimer > 0) {
    w.overdriveTick -= dt;
    if (w.overdriveTick <= 0) {
      w.overdriveTick = OVERDRIVE_BOLT_INTERVAL;
      const targets: Enemy[] = [];
      for (const e of w.enemies) {
        if (!e.active || e.state === 'spawn') continue;
        if (dist2D(w.px, w.py, e.x, e.y) <= OVERDRIVE_BOLT_RANGE) targets.push(e);
      }
      targets.sort((a, b) => dist2D(w.px, w.py, a.x, a.y) - dist2D(w.px, w.py, b.x, b.y));
      const chain = targets.slice(0, OVERDRIVE_BOLT_TARGETS);
      let sx = w.px;
      let sy = w.py;
      for (let i = 0; i < chain.length; i += 1) {
        const e = chain[i];
        if (!e || !e.active) continue;
        w.lightnings.push({ sx, sy, tx: e.x, ty: e.y, age: 0, total: 0.26, seed: w.nextId * 31 + i, active: true });
        emit({ kind: 'lightning', x: e.x, y: e.y, radius: 22, sourceX: sx, sourceY: sy });
        damageEnemy(w, e, OVERDRIVE_BOLT_DMG, { crit: false, fromX: w.px, fromY: w.py, knockback: 40 }, tc);
        sx = e.x;
        sy = e.y;
      }
    }
  }

  // Zones (telegraphs -> strikes), then shells, enemies, separation, contact
  for (const z of w.zones) updateZone(w, z, dt, tc);
  for (const s of w.shells) {
    if (!s.active) continue;
    s.t += dt;
    if (s.t >= s.dur) s.active = false;
  }
  for (const e of w.enemies) updateEnemy(w, e, dt, tc);

  for (let i = 0; i < w.enemies.length; i += 1) {
    const a = w.enemies[i];
    if (!a || !a.active || isBossKind(a.kind)) continue;
    for (let j = i + 1; j < w.enemies.length; j += 1) {
      const b = w.enemies[j];
      if (!b || !b.active || isBossKind(b.kind)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = (a.radius + b.radius) * 0.82;
      if (d < min && d > 0.01) {
        const push = ((min - d) / d) * 0.5;
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }

  for (const e of w.enemies) {
    if (!e.active || e.state === 'spawn') continue;
    const st = ENEMY_STATS[e.kind];
    const dc = dist2D(w.coreX, w.coreY, e.x, e.y);
    if (dc <= CORE_RADIUS + e.radius + 8) {
      e.coreDrainTick += dt * st.drainCorePerSec;
      if (e.coreDrainTick >= 4) {
        e.coreDrainTick -= 4;
        damageCore(w, 4, tc);
      }
    }
  }

  updateBolts(w, dt, tc);
  updatePickups(w, dt, tc);
  updateCoreHeal(w, dt, tc);
  updateWaves(w, dt, tc);

  // Cleanup + fx decay
  w.enemies = w.enemies.filter((e) => e.active);
  w.bolts = w.bolts.filter((b) => b.active);
  w.zones = w.zones.filter((z) => z.active);
  w.shells = w.shells.filter((s) => s.active);
  w.pickups = w.pickups.filter((p) => p.active);
  for (let i = w.trailMarks.length - 1; i >= 0; i -= 1) {
    const m = w.trailMarks[i];
    if (!m) continue;
    m.life -= dt;
    if (m.life <= 0) w.trailMarks.splice(i, 1);
  }
  for (let i = w.pulses.length - 1; i >= 0; i -= 1) {
    const p = w.pulses[i];
    if (!p) continue;
    p.age += dt;
    if (p.age >= p.total) w.pulses.splice(i, 1);
  }
  for (let i = w.lightnings.length - 1; i >= 0; i -= 1) {
    const l = w.lightnings[i];
    if (!l) continue;
    l.age += dt;
    if (l.age >= l.total) w.lightnings.splice(i, 1);
  }

  // Camera follow (slight lookahead, clamped to the arena)
  const targetCamX = clamp(w.px + w.vx * 0.1, VIEW_HALF_W, ARENA_W - VIEW_HALF_W);
  const targetCamY = clamp(w.py + w.vy * 0.1, VIEW_HALF_H, ARENA_H - VIEW_HALF_H);
  w.camX += (targetCamX - w.camX) * Math.min(1, dt * 6);
  w.camY += (targetCamY - w.camY) * Math.min(1, dt * 6);
  if (!Number.isFinite(w.camX)) w.camX = CORE_X;
  if (!Number.isFinite(w.camY)) w.camY = CORE_Y;
}
