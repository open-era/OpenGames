import { dist2D, normalizeSafe2D, type MutableBotInput } from '@engine';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_X,
  CORE_Y,
  OVERDRIVE_MAX,
  SLASH_TRIGGER_RANGE,
} from '../content/catalog.ts';
import type { AetherAction, AetherWorld, EnemyEntity, PickupEntity } from './types.ts';

export function runAetherBot(
  w: AetherWorld,
  out: MutableBotInput<AetherAction>,
  skill = 0.85,
  tick = 0,
): void {
  if (w.galleryFocus !== null || w.hp <= 0 || w.coreHp <= 0) return;
  const s = Math.max(0.05, Math.min(1, skill));

  // Low-skill bot reacts sluggishly and skips some combat decisions for realistic agency separation
  if (s < 0.3 && tick % 5 < 2) {
    out.setMove(Math.cos(tick * 0.03) * 0.35, Math.sin(tick * 0.03) * 0.35);
    if (tick % 14 === 0) out.hold('fire');
    return;
  }

  // 1. Trigger Overdrive whenever charged and at least 2 foes (or a boss) are active
  if (s >= 0.45 && w.overdrive >= OVERDRIVE_MAX && (w.enemies.length >= 2 || w.enemies.some((e) => e.kind === 'warden'))) {
    out.tap('overdrive');
  }

  let steerX = 0;
  let steerY = 0;
  let emergencyDash = false;

  // 2. Evade red warning telegraph zones immediately (dash out when skill is high!)
  for (const tz of w.telegraphs) {
    const d = dist2D(w.px, w.py, tz.x, tz.y);
    const dangerRadius = tz.radius + 34;
    if (d < dangerRadius) {
      const away = normalizeSafe2D(w.px - tz.x, w.py - tz.y);
      const ax = away.len > 0.01 ? away.x : 1;
      const ay = away.len > 0.01 ? away.y : 0;
      const urgency = (1 - d / dangerRadius) * (2.6 + s * 2.2);
      steerX += ax * urgency;
      steerY += ay * urgency;
      if (s >= 0.5 && tz.timer < 0.42 && d < tz.radius + 14 && w.dashCd <= 0) {
        emergencyDash = true;
      }
    }
  }

  // 3. Dodge incoming enemy projectiles
  for (const pr of w.projectiles) {
    if (pr.friendly) continue;
    const d = dist2D(w.px, w.py, pr.x, pr.y);
    if (d < 92) {
      const away = normalizeSafe2D(w.px - pr.x, w.py - pr.y);
      steerX += away.x * 2.2;
      steerY += away.y * 2.2;
      if (s >= 0.65 && d < 42 && w.dashCd <= 0) emergencyDash = true;
    }
  }

  // 4. Prioritize urgent mend orb when wounded or crystal shards nearby
  let bestPickup: PickupEntity | null = null;
  let bestPickupScore = -Infinity;
  for (const pk of w.pickups) {
    const d = dist2D(w.px, w.py, pk.x, pk.y);
    const needHeal = pk.kind === 'heal' && (w.hp < w.maxHp || w.coreHp < w.coreMaxHp * 0.78);
    const weight = needHeal ? 420 : 195;
    const sc = weight - d;
    if (sc > bestPickupScore) {
      bestPickupScore = sc;
      bestPickup = pk;
    }
  }

  // 5. Select highest-priority hostile: Sentinel with intact shield -> Storm Warden -> Brute -> nearest to core
  let focusEnemy: EnemyEntity | null = null;
  let bestEnemyScore = -Infinity;
  let closeSlashTarget = false;

  for (const e of w.enemies) {
    const dHero = dist2D(w.px, w.py, e.x, e.y);
    const dCore = dist2D(CORE_X, CORE_Y, e.x, e.y);
    if (dHero <= SLASH_TRIGGER_RANGE - 4) closeSlashTarget = true;

    let priority = 260 - dHero * 0.55 - dCore * 0.45;
    if (e.kind === 'warden') priority += 120;
    else if (e.kind === 'sentinel' && e.shieldHp > 0 && s >= 0.55) priority += 95;
    else if (e.kind === 'brute') priority += 70;

    if (priority > bestEnemyScore) {
      bestEnemyScore = priority;
      focusEnemy = e;
    }

    // Repel from enemy telegraphed lunges / close contact (except when deliberately slashing shielded sentinel)
    const wantsMeleeSentinel = e.kind === 'sentinel' && e.shieldHp > 0 && s >= 0.55 && w.slashCd <= 0.15;
    const personalSpace = e.telegraphTimer > 0 ? 96 : wantsMeleeSentinel ? 38 : 66;
    if (dHero < personalSpace && dHero > 0.01) {
      const away = normalizeSafe2D(w.px - e.x, w.py - e.y);
      steerX += away.x * (e.telegraphTimer > 0 ? 2.4 : 1.35);
      steerY += away.y * (e.telegraphTimer > 0 ? 2.4 : 1.35);
      if (e.telegraphTimer > 0 && e.telegraphTimer < 0.25 && dHero < 72 && w.dashCd <= 0 && s >= 0.55) {
        emergencyDash = true;
      }
    }
  }

  // 6. Combat positioning: close in on shielded Sentinel to shatter with Blade Slash, orbit others, or grab pickup
  if (bestPickup && bestPickupScore > 40) {
    const toPk = normalizeSafe2D(bestPickup.x - w.px, bestPickup.y - w.py);
    steerX += toPk.x * 1.45;
    steerY += toPk.y * 1.45;
  } else if (focusEnemy) {
    const d = dist2D(w.px, w.py, focusEnemy.x, focusEnemy.y);
    const toE = normalizeSafe2D(focusEnemy.x - w.px, focusEnemy.y - w.py);
    const orbitSign = tick % 240 < 120 ? 1 : -1;
    const tanX = -toE.y * orbitSign;
    const tanY = toE.x * orbitSign;

    if (focusEnemy.kind === 'sentinel' && focusEnemy.shieldHp > 0 && s >= 0.55) {
      // Dive in to break Aegis shield with melee Blade Slash!
      steerX += toE.x * 1.55 + tanX * 0.4;
      steerY += toE.y * 1.55 + tanY * 0.4;
      if (d > 95 && d < 175 && w.dashCd <= 0 && s >= 0.7) {
        emergencyDash = true;
      }
    } else if (d > 175) {
      steerX += toE.x * 1.15 + tanX * 0.45;
      steerY += toE.y * 1.15 + tanY * 0.45;
    } else {
      // Strafe cleanly around enemy while firing bolts
      steerX += tanX * 1.1 - toE.x * 0.25;
      steerY += tanY * 1.1 - toE.y * 0.25;
    }
  } else {
    // Orbit Sanctuary Core smoothly between spawns
    const orbitAngle = tick * 0.025;
    const targetX = CORE_X + Math.cos(orbitAngle) * 110;
    const targetY = CORE_Y + Math.sin(orbitAngle) * 110;
    const toPt = normalizeSafe2D(targetX - w.px, targetY - w.py);
    steerX += toPt.x;
    steerY += toPt.y;
  }

  // Soft keep-inside arena margins & away from Sanctuary Core center
  if (w.px < ARENA_MIN_X + 68) steerX += 1.4;
  if (w.px > ARENA_MAX_X - 68) steerX -= 1.4;
  if (w.py < ARENA_MIN_Y + 62) steerY += 1.4;
  if (w.py > ARENA_MAX_Y - 62) steerY -= 1.4;

  const coreD = dist2D(w.px, w.py, CORE_X, CORE_Y);
  if (coreD < 78) {
    const awayCore = normalizeSafe2D(w.px - CORE_X, w.py - CORE_Y);
    steerX += awayCore.x * 1.5;
    steerY += awayCore.y * 1.5;
  }

  const move = normalizeSafe2D(steerX, steerY);
  const speedScale = 0.55 + s * 0.45;
  out.setMove(move.x * speedScale, move.y * speedScale);

  if (emergencyDash) out.tap('dash');
  if (closeSlashTarget && w.slashCd <= 0 && s >= 0.4) {
    out.tap('slash');
  } else if (w.enemies.length > 0 && (s >= 0.45 || tick % 3 === 0)) {
    out.hold('fire');
  }
}
