import { clamp, dist2D, normalizeSafe2D, type MutableBotInput, type RngInterface } from '@engine';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_X,
  CORE_Y,
  OVERDRIVE_MAX,
  SLASH_RANGE,
} from '../content/catalog.ts';
import type { ActionId, BastionWorld, EnemyEntity } from './types.ts';

export function computeBotInput(
  world: BastionWorld,
  out: MutableBotInput<ActionId>,
  ctx: { readonly rng: RngInterface; readonly tick: number; readonly time: number; readonly skill: number },
): void {
  const p = world.player;
  const c = world.core;
  const skill = clamp(ctx.skill, 0, 1);

  if (world.outcome !== 'playing') return;

  // Pick highest-priority threat: protect Core from Sentinels/Brutes/Bosses & close threats
  let primaryTarget: EnemyEntity | null = null;
  let bestScore = -Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const dPlayer = dist2D(p.x, p.y, e.x, e.y);
    const dCore = dist2D(c.x, c.y, e.x, e.y);
    let score = 460 - dPlayer * 0.72 + (360 - dCore) * (0.55 + skill * 0.75);
    if (e.kind === 'warden') score += 170 * skill;
    if (e.kind === 'brute') score += 155 * skill;
    if (e.kind === 'sentinel' && dCore < 170) score += 130 * skill;
    if (dCore < 115) score += 220 * skill;
    if (score > bestScore) {
      bestScore = score;
      primaryTarget = e;
    }
  }

  // Movement forces: dodge hazards, evade incoming enemy lances, kite/intercept threats, grab pickups
  let steerX = 0;
  let steerY = 0;
  let dangerUrgency = 0;

  // 1. Evade telegraphed mortar rings strongly
  for (const h of world.hazards) {
    const d = dist2D(p.x, p.y, h.x, h.y);
    const safeR = h.radius + 36;
    if (d < safeR) {
      const away = normalizeSafe2D(p.x - h.x, p.y - h.y);
      const weight = (1.6 + skill * 2.2) * (1 - d / safeR + 0.35);
      steerX += away.x * weight;
      steerY += away.y * weight;
      if (h.timer < 0.36 && d < h.radius + 14) dangerUrgency += 1.4;
    }
  }

  // 2. Evade hostile projectiles
  for (const pr of world.projectiles) {
    if (pr.friendly) continue;
    const d = dist2D(p.x, p.y, pr.x, pr.y);
    if (d < 105) {
      const perpX = -pr.vy;
      const perpY = pr.vx;
      const side = normalizeSafe2D(perpX, perpY);
      const sign = (p.x - pr.x) * side.x + (p.y - pr.y) * side.y >= 0 ? 1 : -1;
      steerX += side.x * sign * (1.2 + skill * 1.4);
      steerY += side.y * sign * (1.2 + skill * 1.4);
      if (d < 52) dangerUrgency += 1.1;
    }
  }

  // 3. Collect Mend Orbs (high priority when hurt or Core hurt) & nearby Shards
  let bestPickup = null;
  let bestPkScore = -Infinity;
  for (const pk of world.pickups) {
    const d = dist2D(p.x, p.y, pk.x, pk.y);
    const urgency =
      pk.kind === 'mend'
        ? (p.hp < p.maxHp * 0.85 || c.hp < c.maxHp * 0.85 ? 290 : 120)
        : 75;
    const s = urgency - d * 0.55;
    if (s > bestPkScore && d < 240) {
      bestPkScore = s;
      bestPickup = pk;
    }
  }
  if (bestPickup && skill > 0.35) {
    const toPk = normalizeSafe2D(bestPickup.x - p.x, bestPickup.y - p.y);
    steerX += toPk.x * (bestPickup.kind === 'mend' ? 1.55 : 0.65) * skill;
    steerY += toPk.y * (bestPickup.kind === 'mend' ? 1.55 : 0.65) * skill;
  }

  // 4. Tactical spacing around enemies & Core
  if (primaryTarget) {
    const dT = dist2D(p.x, p.y, primaryTarget.x, primaryTarget.y);
    const toT = normalizeSafe2D(primaryTarget.x - p.x, primaryTarget.y - p.y);
    const desiredRange = primaryTarget.kind === 'sentinel' ? 92 : 145;

    if (dT > desiredRange + 28) {
      steerX += toT.x * 0.95;
      steerY += toT.y * 0.95;
    } else if (dT < desiredRange - 24) {
      steerX -= toT.x * 0.95;
      steerY -= toT.y * 0.95;
    }

    // Strafe around target (flanks Shielded Sentinels cleanly!)
    const strafeSign = (Math.floor(world.time * 0.45) % 2 === 0 ? 1 : -1);
    steerX += -toT.y * 0.65 * strafeSign;
    steerY += toT.x * 0.65 * strafeSign;
  } else {
    // Orbit Sanctuary Core during calm moments
    const orbitA = world.time * 0.7;
    const gx = CORE_X + Math.cos(orbitA) * 115;
    const gy = CORE_Y + Math.sin(orbitA) * 95;
    const toG = normalizeSafe2D(gx - p.x, gy - p.y);
    steerX += toG.x * 0.7;
    steerY += toG.y * 0.7;
  }

  // Push away from enemies actively telegraphing melee attacks
  for (const e of world.enemies) {
    const d = dist2D(p.x, p.y, e.x, e.y);
    if (d < 78) {
      const away = normalizeSafe2D(p.x - e.x, p.y - e.y);
      steerX += away.x * 1.4;
      steerY += away.y * 1.4;
      if (e.telegraphTimer > 0 && e.telegraphTimer < 0.28) dangerUrgency += 1.3;
    }
  }

  // Soft wall avoidance
  const pad = 54;
  if (p.x < ARENA_MIN_X + pad) steerX += 1.2;
  if (p.x > ARENA_MAX_X - pad) steerX -= 1.2;
  if (p.y < ARENA_MIN_Y + pad) steerY += 1.2;
  if (p.y > ARENA_MAX_Y - pad) steerY -= 1.2;

  // Low-skill noise / hesitation
  if (skill < 0.7) {
    const jitter = (1 - skill) * 1.1;
    steerX += Math.sin(world.time * 2.1 + ctx.tick * 0.03) * jitter;
    steerY += Math.cos(world.time * 1.7 + ctx.tick * 0.02) * jitter;
  }

  const move = normalizeSafe2D(steerX, steerY);
  if (move.len > 0.08) {
    out.setMove(move.x, move.y);
  }

  // Aim pointer at primary target (converted to normalized screen coords matching camera)
  const camX = clamp(CORE_X + (p.x - CORE_X) * 0.22, CORE_X - 55, CORE_X + 55);
  const camY = clamp(CORE_Y + (p.y - CORE_Y) * 0.22, CORE_Y - 38, CORE_Y + 38);
  const viewW = 1280 / 1.40;
  const viewH = 720 / 1.40;

  if (primaryTarget) {
    const lead = skill * 0.14;
    const err = (1 - skill) * 78;
    const tx = primaryTarget.x + primaryTarget.vx * lead + Math.sin(world.time * 4.3) * err;
    const ty = primaryTarget.y + primaryTarget.vy * lead + Math.cos(world.time * 3.7) * err;
    const nx = clamp((tx - camX) / viewW + 0.5, 0.05, 0.95);
    const ny = clamp((ty - camY) / viewH + 0.5, 0.05, 0.95);
    const fireNow = skill > 0.35 || ctx.tick % 3 !== 0;
    out.setPointer(nx, ny, fireNow);
    if (fireNow) out.hold('fire');

    if (dist2D(p.x, p.y, primaryTarget.x, primaryTarget.y) <= SLASH_RANGE && p.slashCd <= 0 && skill >= 0.45) {
      out.tap('slash');
    }
  } else {
    out.setPointer(0.5, 0.5, false);
  }

  // Dash on genuine danger
  if (dangerUrgency >= 1.0 && p.dashCd <= 0 && skill >= 0.5) {
    out.tap('dash');
  }

  // Trigger Storm Overdrive when charged and enemies are present
  const hasBoss = world.enemies.some((e) => e.kind === 'warden');
  if (
    p.overdrive >= OVERDRIVE_MAX &&
    skill >= 0.4 &&
    (world.enemies.length >= 2 || hasBoss || p.hp < p.maxHp * 0.65 || c.hp < c.maxHp * 0.72)
  ) {
    out.tap('overdrive');
  }
}
