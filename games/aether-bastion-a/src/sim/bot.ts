import { clamp, normalizeSafe2D, type MutableBotInput, type RngInterface } from '@engine';
import {
  ARENA_MARGIN,
  CORE_X,
  CORE_Y,
  OVERDRIVE_MAX,
  SLASH_RANGE,
  WORLD_H,
  WORLD_W,
  type BastionAction,
  type BastionWorld,
  type EnemyEntity,
} from './types.ts';
import { CAM_VIEW_H, CAM_VIEW_W, computeCameraCenter } from './world.ts';

function pickPriorityTarget(w: BastionWorld): EnemyEntity | null {
  const p = w.player;
  let best: EnemyEntity | null = null;
  let bestScore = -Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const distP = Math.hypot(e.x - p.x, e.y - p.y);
    const distC = Math.hypot(e.x - CORE_X, e.y - CORE_Y);
    const kindWeight = e.kind === 'boss' ? 180 : e.kind === 'brute' ? 115 : e.kind === 'wisp' ? 85 : 70;
    const coreThreat = distC < 150 ? 90 : 0;
    const score = kindWeight + coreThreat - distP * 0.45;
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

export function runBastionBot(
  w: BastionWorld,
  out: MutableBotInput<BastionAction>,
  rng: RngInterface,
  skill: number,
): void {
  if (w.galleryFocus !== null || w.outcome !== 'playing') return;

  const sk = clamp(skill, 0.1, 1);
  const p = w.player;

  // 1. Threat evasion vector (mortar hazards, hostile orbs, telegraphing enemies)
  let steerX = 0;
  let steerY = 0;
  let urgentDanger = false;

  for (const hz of w.hazards) {
    if (hz.detonated) continue;
    const dx = p.x - hz.x;
    const dy = p.y - hz.y;
    const d = Math.hypot(dx, dy);
    const safeR = hz.radius + 36;
    if (d < safeR) {
      const away = normalizeSafe2D(dx, dy);
      const urgency = (safeR - d) / safeR;
      steerX += away.x * (3.8 + urgency * 4.5) * sk;
      steerY += away.y * (3.8 + urgency * 4.5) * sk;
      if (hz.elapsed / Math.max(0.1, hz.duration) > 0.55 && d < hz.radius + 8) {
        urgentDanger = true;
      }
    }
  }

  for (const pr of w.projectiles) {
    if (pr.friendly) continue;
    const dx = p.x - pr.x;
    const dy = p.y - pr.y;
    const d = Math.hypot(dx, dy);
    if (d < 92) {
      // Sidestep perpendicular to projectile trajectory
      const perp = normalizeSafe2D(-pr.vy, pr.vx);
      const side = dx * perp.x + dy * perp.y >= 0 ? 1 : -1;
      steerX += perp.x * side * 3.4 * sk;
      steerY += perp.y * side * 3.4 * sk;
      if (d < 42) urgentDanger = true;
    }
  }

  let closestEnemyDist = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < closestEnemyDist) closestEnemyDist = d;

    const keepDist = e.state === 'telegraph' || e.state === 'attack' ? e.radius + 95 : e.radius + 58;
    if (d < keepDist) {
      const away = normalizeSafe2D(dx, dy);
      const mult = e.state === 'telegraph' || e.state === 'attack' ? 3.2 : 1.7;
      steerX += away.x * mult * ((keepDist - d) / keepDist) * sk;
      steerY += away.y * mult * ((keepDist - d) / keepDist) * sk;
      if ((e.state === 'telegraph' || e.state === 'attack') && d < e.radius + 54) {
        urgentDanger = true;
      }
    }
  }

  // 2. Pickup collection (prioritize heal if damaged, else nearby crystal shards)
  let bestPickup: { readonly x: number; readonly y: number; readonly weight: number } | null = null;
  for (const pk of w.pickups) {
    const d = Math.hypot(pk.x - p.x, pk.y - p.y);
    const bonus = pk.kind === 'heal' && (p.hp < p.maxHp || w.core.hp < 82) ? 240 : 0;
    const weight = bonus + 150 - d;
    if (!bestPickup || weight > bestPickup.weight) {
      bestPickup = { x: pk.x, y: pk.y, weight };
    }
  }
  if (bestPickup && bestPickup.weight > -60) {
    const toPk = normalizeSafe2D(bestPickup.x - p.x, bestPickup.y - p.y);
    steerX += toPk.x * (1.25 * sk);
    steerY += toPk.y * (1.25 * sk);
  }

  // 3. Orbit & engage priority target near the Sanctuary Core
  const target = pickPriorityTarget(w);
  if (target) {
    const toT = normalizeSafe2D(target.x - p.x, target.y - p.y);
    const dist = Math.hypot(target.x - p.x, target.y - p.y);
    // Strafe around target at ideal combat distance (~120u)
    const strafeDir = (Math.floor(w.time * 0.45) % 2 === 0 ? 1 : -1) * sk;
    steerX += -toT.y * 0.85 * strafeDir;
    steerY += toT.x * 0.85 * strafeDir;
    if (dist > 185) {
      steerX += toT.x * 1.1;
      steerY += toT.y * 1.1;
    }

    // Aim pointer accurately (with wider scatter & intermittent fire for low-skill bots)
    const jitter = (1 - sk) * 110;
    const aimX = target.x + target.vx * 0.12 * sk + rng.range(-jitter, jitter);
    const aimY = target.y + target.vy * 0.12 * sk + rng.range(-jitter, jitter);
    const cam = computeCameraCenter(p.x, p.y);
    const normX = clamp((aimX - cam.x) / CAM_VIEW_W + 0.5, 0.04, 0.96);
    const normY = clamp((aimY - cam.y) / CAM_VIEW_H + 0.5, 0.04, 0.96);
    const shouldFire = sk > 0.45 || rng.chance(0.52);
    out.setPointer(normX, normY, shouldFire);
    if (shouldFire) out.hold('fire');

    if (closestEnemyDist <= SLASH_RANGE + 8 && sk > 0.45) {
      out.tap('slash');
    }
  } else {
    // Gently patrol around the Sanctuary Core
    const orbitAngle = w.time * 0.7;
    const goalX = CORE_X + Math.cos(orbitAngle) * 120;
    const goalY = CORE_Y + Math.sin(orbitAngle) * 95;
    const toGoal = normalizeSafe2D(goalX - p.x, goalY - p.y);
    steerX += toGoal.x * 0.9;
    steerY += toGoal.y * 0.9;
  }

  // 4. Arena boundary & core margin soft repulsion
  const wallPad = ARENA_MARGIN + 74;
  if (p.x < wallPad) steerX += 2.2;
  if (p.x > WORLD_W - wallPad) steerX -= 2.2;
  if (p.y < wallPad) steerY += 2.2;
  if (p.y > WORLD_H - wallPad) steerY -= 2.2;

  const coreDx = p.x - CORE_X;
  const coreDy = p.y - CORE_Y;
  const coreD = Math.hypot(coreDx, coreDy);
  if (coreD < 78) {
    const outCore = normalizeSafe2D(coreDx, coreDy);
    steerX += outCore.x * 1.6;
    steerY += outCore.y * 1.6;
  }

  // Low-skill bot drifts slightly sluggishly so skill gradient is clean
  if (sk < 0.35 && rng.chance(0.42)) {
    steerX *= 0.25;
    steerY *= 0.25;
  }

  const move = normalizeSafe2D(steerX, steerY);
  out.setMove(move.x, move.y);

  // 5. Phase Dash through urgent telegraphs or periodic combat reposition
  if (p.dashCd <= 0 && ((urgentDanger && sk > 0.35) || (sk > 0.75 && w.enemies.length >= 3 && closestEnemyDist < 68))) {
    out.tap('dash');
  }

  // 6. Unleash Overdrive Lightning + Shield Pulse when charged & enemies present
  if (p.overdrive >= OVERDRIVE_MAX && w.enemies.length >= 2 && sk > 0.3) {
    out.tap('overdrive');
  }
}
