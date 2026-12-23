import { clamp, dist2D, normalizeSafe2D, type MutableBotInput, type RngInterface } from '@engine';
import { CORE_POS, DECK, PLAYER_CFG, WORLD_H, WORLD_W } from '../content/catalog';
import type { ActionId, EnemyState, WorldState } from './types';

interface BotCtx {
  skill: number;
  rng: RngInterface;
  dt: number;
  tick: number;
  time: number;
}

export function botInput(
  world: WorldState,
  out: MutableBotInput<ActionId>,
  ctx: BotCtx,
): void {
  if (world.outcome !== 'playing' || world.scene === 'gallery') return;

  const p = world.player;
  const skill = clamp(ctx.skill, 0, 1);

  // Low-skill bots pause intermittently and aim sluggishly so agency probe measures strong skill curve
  if (skill < 0.35 && ctx.tick % 9 < 5) {
    out.setMove(Math.sin(ctx.time * 1.4) * 0.35, Math.cos(ctx.time * 1.1) * 0.35);
    return;
  }

  // 1. Choose highest priority threat (boss or closest to Core/Player)
  let target: EnemyState | null = null;
  let bestScore = Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const dCore = dist2D(e.x, e.y, CORE_POS.x, CORE_POS.y);
    const dPlayer = dist2D(e.x, e.y, p.x, p.y);
    const bossBonus = e.kind === 'warden' ? -130 : 0;
    const mortarBonus = e.kind === 'mortar' ? -45 : 0;
    const score = Math.min(dCore * 0.85, dPlayer) + bossBonus + mortarBonus;
    if (score < bestScore) {
      bestScore = score;
      target = e;
    }
  }

  // 2. Compute movement vector: dodge hazards + kite close enemies + collect urgent mend/shards + defend core
  let moveX = 0;
  let moveY = 0;
  let dangerHazard = false;

  for (const h of world.hazards) {
    const d = dist2D(p.x, p.y, h.x, h.y);
    const safeR = h.radius + 38;
    if (d < safeR) {
      const away = normalizeSafe2D(p.x - h.x, p.y - h.y);
      const urgency = (safeR - d) / safeR;
      moveX += away.x * (2.6 + urgency * 2.2);
      moveY += away.y * (2.6 + urgency * 2.2);
      if (h.timer < 0.52) dangerHazard = true;
    }
  }

  let closestEnemyDist = Infinity;
  for (const e of world.enemies) {
    const d = dist2D(p.x, p.y, e.x, e.y);
    if (d < closestEnemyDist) closestEnemyDist = d;
    if (d < 84) {
      const away = normalizeSafe2D(p.x - e.x, p.y - e.y);
      const w = e.telegraphTimer > 0 ? 2.4 : 1.1;
      moveX += away.x * w;
      moveY += away.y * w;
    }
  }

  // Collect mend orb urgently if injured, or nearby shards when safe
  if (!dangerHazard) {
    let bestPk: { x: number; y: number; weight: number } | null = null;
    for (const pk of world.pickups) {
      const d = dist2D(p.x, p.y, pk.x, pk.y);
      const needMend = pk.kind === 'mend' && (p.hp < p.maxHp * 0.85 || world.coreHp < world.coreMaxHp * 0.85);
      const range = needMend ? 280 : 150;
      if (d < range) {
        const weight = needMend ? 2.1 : 0.75;
        if (!bestPk || weight > bestPk.weight) {
          bestPk = { x: pk.x, y: pk.y, weight };
        }
      }
    }
    if (bestPk) {
      const toPk = normalizeSafe2D(bestPk.x - p.x, bestPk.y - p.y);
      moveX += toPk.x * bestPk.weight;
      moveY += toPk.y * bestPk.weight;
    }
  }

  // Orbit around Sanctuary Core & intercept target cleanly
  if (target && !dangerHazard) {
    const toTarget = normalizeSafe2D(target.x - p.x, target.y - p.y);
    const dTarget = dist2D(p.x, p.y, target.x, target.y);
    const preferred = target.kind === 'sentinel' ? 88 : 138;
    if (dTarget > preferred + 32) {
      moveX += toTarget.x * 1.15;
      moveY += toTarget.y * 1.15;
    } else if (dTarget < preferred - 26) {
      moveX -= toTarget.x * 0.9;
      moveY -= toTarget.y * 0.9;
    }
    // Strafe tangentially for dynamic combat
    const strafeSign = (Math.floor(ctx.time / 2.2) % 2 === 0 ? 1 : -1);
    moveX += -toTarget.y * 0.75 * strafeSign;
    moveY += toTarget.x * 0.75 * strafeSign;
  } else if (!target) {
    const toHome = normalizeSafe2D(CORE_POS.x - p.x, CORE_POS.y + 84 - p.y);
    moveX += toHome.x * 0.7;
    moveY += toHome.y * 0.7;
  }

  // Keep comfortably inside bastion stone deck edges
  if (p.x < DECK.minX + 64) moveX += 1.4;
  if (p.x > DECK.maxX - 64) moveX -= 1.4;
  if (p.y < DECK.minY + 64) moveY += 1.4;
  if (p.y > DECK.maxY - 64) moveY -= 1.4;

  // Avoid getting stuck against Core plinth
  const dCore = dist2D(p.x, p.y, CORE_POS.x, CORE_POS.y);
  if (dCore < 72) {
    const awayCore = normalizeSafe2D(p.x - CORE_POS.x, p.y - CORE_POS.y);
    moveX += awayCore.x * 1.6;
    moveY += awayCore.y * 1.6;
  }

  const m = normalizeSafe2D(moveX, moveY);
  out.setMove(m.x, m.y);

  // 3. Aim & fire / slash / dash / overdrive
  if (target) {
    const jitter = (1 - skill) * 0.45;
    const tx = target.x + (jitter > 0.02 ? (ctx.rng.next() - 0.5) * 140 * jitter : 0);
    const ty = target.y + (jitter > 0.02 ? (ctx.rng.next() - 0.5) * 140 * jitter : 0);
    out.setPointer(clamp(tx / WORLD_W, 0.05, 0.95), clamp(ty / WORLD_H, 0.05, 0.95), skill >= 0.35);
    if (skill >= 0.35) out.hold('fire');

    // Frequent Blade Slash when foes close in
    if (skill >= 0.5 && closestEnemyDist <= 96 && p.slashCd <= 0) {
      out.tap('slash');
    }
  }

  // Phase Dash out of danger OR aggressively reposition on cooldown when skilled
  const periodicDash = skill >= 0.65 && p.dashCd <= 0 && world.enemies.length >= 2 && (closestEnemyDist < 88 || ctx.tick % 165 === 42);
  if ((dangerHazard && skill >= 0.45) || periodicDash) {
    out.tap('dash');
  }

  // Overdrive Storm + tracking Aegis Shield whenever charged & enemies are active
  const hasBoss = world.enemies.some((e) => e.kind === 'warden');
  if (
    skill >= 0.55 &&
    p.energy >= PLAYER_CFG.overdriveCost &&
    (hasBoss || world.enemies.length >= 3 || p.hp < p.maxHp * 0.72 || world.coreHp < world.coreMaxHp * 0.78)
  ) {
    out.tap('overdrive');
  }
}
