import { clamp, dist2D, normalizeSafe2D, type MutableBotInput, type RngInterface } from '@engine';
import {
  CORE_X,
  CORE_Y,
  OVERDRIVE_MAX,
  PLAYER_SLASH_RANGE,
  WORLD_H,
  WORLD_W,
} from '../content/waves.ts';
import type { BastionAction, BastionWorld, EnemyEntity } from './types.ts';

export function runBastionBot(
  w: BastionWorld,
  out: MutableBotInput<BastionAction>,
  ctx: { readonly rng: RngInterface; readonly tick: number; readonly time: number; readonly skill: number },
): void {
  if (w.galleryFocus !== null || w.outcome !== 'playing') return;

  const s = clamp(ctx.skill, 0.1, 1);
  const p = w.player;

  // 1. Evaluate highest-priority target (Boss > Brute > Sentinel > Wisp threatening Core or Player)
  let primaryEnemy: EnemyEntity | null = null;
  let bestThreatScore = -Infinity;
  let closeEnemies = 0;

  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const dP = dist2D(p.x, p.y, e.x, e.y);
    const dC = dist2D(CORE_X, CORE_Y, e.x, e.y);
    if (dP <= PLAYER_SLASH_RANGE * 1.1) closeEnemies += 1;
    const kindBonus = e.kind === 'warden' ? 220 : e.kind === 'brute' ? 120 : e.kind === 'sentinel' ? 80 : 35;
    const score = kindBonus - dP * 0.42 - dC * 0.35 + (e.aiState === 'telegraph' ? 60 : 0);
    if (score > bestThreatScore) {
      bestThreatScore = score;
      primaryEnemy = e;
    }
  }

  // 2. Steering vector: dodge telegraphs first, kite threats, grab shards/heals, anchor near Core
  let sx = (CORE_X - p.x) * 0.22;
  let sy = (CORE_Y - p.y) * 0.22;
  let urgentDanger = false;

  // Dodge active enemy attack telegraphs (high-skill bots read telegraphs cleanly!)
  const telegraphReactScale = 0.25 + s * 0.95;
  for (let i = 0; i < w.telegraphs.length; i += 1) {
    const tz = w.telegraphs[i];
    if (!tz || tz.detonated) continue;
    const d = dist2D(p.x, p.y, tz.x, tz.y);
    const safeR = tz.radius + 36;
    if (d < safeR) {
      const away = d > 0.01 ? normalizeSafe2D(p.x - tz.x, p.y - tz.y) : { x: 1, y: 0, len: 1 };
      const urgency = 1 + (1 - tz.timer / Math.max(0.1, tz.duration)) * 2.2;
      sx += away.x * 460 * urgency * telegraphReactScale;
      sy += away.y * 460 * urgency * telegraphReactScale;
      if (tz.timer < 0.38 && d < tz.radius + 14) urgentDanger = true;
    }
  }

  // Kite nearby enemies and flank Shielded Sentinels
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const d = dist2D(p.x, p.y, e.x, e.y);
    const keepDist = e.kind === 'warden' ? 145 : e.kind === 'sentinel' ? 92 : 108;
    if (d < keepDist && d > 0.01) {
      const away = normalizeSafe2D(p.x - e.x, p.y - e.y);
      const push = ((keepDist - d) / keepDist) * (220 + s * 140);
      sx += away.x * push;
      sy += away.y * push;
      if (d < e.radius + 34 && e.aiState === 'attack') urgentDanger = true;
    }
  }

  // Seek valuable pickups (heals when hurt, shards to charge Overdrive & combo)
  let bestPickupScore = 0;
  let pxTarget = p.x;
  let pyTarget = p.y;
  for (let i = 0; i < w.pickups.length; i += 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    const d = dist2D(p.x, p.y, pk.x, pk.y);
    const priority = pk.kind === 'heal' && p.hp < p.maxHp ? 360 : 180;
    const val = priority - d * 0.55;
    if (val > bestPickupScore) {
      bestPickupScore = val;
      pxTarget = pk.x;
      pyTarget = pk.y;
    }
  }
  if (bestPickupScore > 20 && !urgentDanger) {
    const toPk = normalizeSafe2D(pxTarget - p.x, pyTarget - p.y);
    sx += toPk.x * (165 + s * 110);
    sy += toPk.y * (165 + s * 110);
  } else if (primaryEnemy && !urgentDanger) {
    // Orbit around primary target at effective firing distance
    const toE = normalizeSafe2D(primaryEnemy.x - p.x, primaryEnemy.y - p.y);
    const d = dist2D(p.x, p.y, primaryEnemy.x, primaryEnemy.y);
    const orbitSign = (Math.floor(ctx.time / 3.5) % 2 === 0 ? 1 : -1);
    const radial = d > 195 ? 0.65 : d < 125 ? -0.55 : 0.1;
    sx += (toE.x * radial - toE.y * 0.72 * orbitSign) * 190;
    sy += (toE.y * radial + toE.x * 0.72 * orbitSign) * 190;
  }

  // Add slight human-like imperfection at lower skill settings
  if (s < 0.9) {
    const jitter = (1 - s) * 120;
    sx += ctx.rng.range(-jitter, jitter);
    sy += ctx.rng.range(-jitter, jitter);
  }

  const move = normalizeSafe2D(sx, sy);
  const moveScale = 0.42 + s * 0.58;
  out.setMove(move.x * moveScale, move.y * moveScale);

  // 3. Aim & Combat Actions
  if (primaryEnemy) {
    const leadT = s * 0.14;
    const aimX = clamp(primaryEnemy.x + primaryEnemy.vx * leadT, 0, WORLD_W);
    const aimY = clamp(primaryEnemy.y + primaryEnemy.vy * leadT, 0, WORLD_H);
    const fireProb = 0.35 + s * 0.65;
    const shouldShoot = s >= 0.7 || ctx.rng.chance(fireProb);
    out.setPointer(aimX / WORLD_W, aimY / WORLD_H, shouldShoot);
    if (shouldShoot) out.hold('fire');

    const dPrimary = dist2D(p.x, p.y, primaryEnemy.x, primaryEnemy.y);
    if (p.slashCd <= 0 && (closeEnemies > 0 || dPrimary <= PLAYER_SLASH_RANGE * 0.98) && s >= 0.35) {
      out.tap('slash');
    }
  } else {
    out.setPointer(CORE_X / WORLD_W, CORE_Y / WORLD_H, false);
  }

  // 4. Dash to evade imminent telegraph / lunge
  if (urgentDanger && p.dashCd <= 0 && s >= 0.4) {
    out.tap('dash');
  }

  // 5. Trigger Overdrive Lightning + Shield Pulse when charged and enemies are present
  if (p.overdrive >= OVERDRIVE_MAX && s >= 0.45 && (w.enemies.length >= 2 || w.bossActiveId !== null)) {
    out.tap('overdrive');
  }
}
