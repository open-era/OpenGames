import { clamp, dist2D, normalizeSafe2D, type MutableBotInput } from '@engine';
import { DECK, ENEMY_SPECS, HERO_CFG, WORLD_H, WORLD_W } from '../content/catalog.js';
import type { AetherAction, AetherWorld, EnemyEntity } from './types.js';

export function computeBotInput(
  world: AetherWorld,
  out: MutableBotInput<AetherAction>,
  ctx: { rng: { next(): number }; tick: number; time: number; skill: number },
): void {
  if (world.outcome !== 'playing' || world.scene === 'gallery') return;
  const skill = clamp(ctx.skill, 0, 1);
  if (skill < 0.12) return; // AFK / ultra-novice agency baseline

  const h = world.hero;
  const target = pickPriorityTarget(world);

  // Aim at priority target (scaled accuracy by skill)
  if (target) {
    const wobble = (1 - skill) * 0.42 * Math.sin(ctx.time * 4.7);
    const leadT = skill * 0.16;
    const aimX = target.x + target.vx * leadT;
    const aimY = target.y + target.vy * leadT;
    const ang = Math.atan2(aimY - h.y, aimX - h.x) + wobble;
    const px = clamp((h.x + Math.cos(ang) * 140) / WORLD_W, 0.05, 0.95);
    const py = clamp((h.y + Math.sin(ang) * 140) / WORLD_H, 0.05, 0.95);
    out.setPointer(px, py, true);
    out.hold('fire');
  }

  // Compute smart movement vector: avoid hazards & projectiles, collect mend/shards, kite around core
  let moveX = 0;
  let moveY = 0;
  let urgentDanger = false;

  // 1. Dodge telegraphed mortar/rift zones
  for (const hz of world.hazards) {
    const d = dist2D(h.x, h.y, hz.x, hz.y);
    if (d < hz.radius + 44) {
      const away = normalizeSafe2D(h.x - hz.x, h.y - hz.y);
      const w = (1 - d / (hz.radius + 44)) * 3.2;
      moveX += away.x * w;
      moveY += away.y * w;
      if (hz.elapsed / hz.duration > 0.48 && d < hz.radius + 14) urgentDanger = true;
    }
  }

  // 2. Dodge incoming enemy projectiles
  for (const p of world.projectiles) {
    if (p.owner !== 'enemy') continue;
    const d = dist2D(h.x, h.y, p.x, p.y);
    if (d < 110) {
      const toHeroX = h.x - p.x;
      const toHeroY = h.y - p.y;
      const dot = toHeroX * p.vx + toHeroY * p.vy;
      if (dot > 0) {
        const perp = normalizeSafe2D(-p.vy, p.vx);
        const side = perp.x * toHeroX + perp.y * toHeroY >= 0 ? 1 : -1;
        moveX += perp.x * side * 2.4;
        moveY += perp.y * side * 2.4;
        if (d < 52) urgentDanger = true;
      }
    }
  }

  // 3. Keep optimal combat spacing & flank shielded enemies
  if (target) {
    const d = dist2D(h.x, h.y, target.x, target.y);
    const toTarget = normalizeSafe2D(target.x - h.x, target.y - h.y);
    const orbitDir = (world.wave + Math.floor(ctx.time / 3.5)) % 2 === 0 ? 1 : -1;
    const desiredDist = target.kind === 'sentinel' ? 88 : 132;
    if (d < desiredDist - 24) {
      moveX -= toTarget.x * 1.45;
      moveY -= toTarget.y * 1.45;
    } else if (d > desiredDist + 65) {
      moveX += toTarget.x * 1.05;
      moveY += toTarget.y * 1.05;
    }
    moveX += -toTarget.y * orbitDir * 0.95;
    moveY += toTarget.x * orbitDir * 0.95;

    if (d < 46 && target.phase === 'lunge') urgentDanger = true;
  } else {
    // Orbit Sanctuary Core gently when awaiting portal spawns
    const orbitA = ctx.time * 0.9;
    const gx = world.core.x + Math.cos(orbitA) * 110;
    const gy = world.core.y + Math.sin(orbitA) * 85;
    const toGoal = normalizeSafe2D(gx - h.x, gy - h.y);
    moveX += toGoal.x;
    moveY += toGoal.y;
  }

  // 4. Opportunistic Mend Orb / Aether Shard pickup sweep
  for (const pk of world.pickups) {
    const d = dist2D(h.x, h.y, pk.x, pk.y);
    const wantMend = pk.kind === 'mend' && (h.hp < h.maxHp * 0.85 || world.core.hp < world.core.maxHp * 0.85);
    if (d < (wantMend ? 220 : 125)) {
      const toPk = normalizeSafe2D(pk.x - h.x, pk.y - h.y);
      const w = wantMend ? 1.85 : 0.72;
      moveX += toPk.x * w;
      moveY += toPk.y * w;
    }
  }

  // 5. Soft pull away from bastion walls so hero stays centered on deck
  if (h.x < DECK.minX + 66) moveX += 1.5;
  if (h.x > DECK.maxX - 66) moveX -= 1.5;
  if (h.y < DECK.minY + 58) moveY += 1.5;
  if (h.y > DECK.maxY - 58) moveY -= 1.5;

  const finalMove = normalizeSafe2D(moveX, moveY);
  const responsiveness = 0.45 + skill * 0.55;
  out.setMove(finalMove.x * responsiveness, finalMove.y * responsiveness);

  // 6. Trigger Blade Slash cleanly when foe is in cleave range
  if (skill >= 0.4 && h.slashCd <= 0 && target && dist2D(h.x, h.y, target.x, target.y) <= HERO_CFG.slashReach + 12) {
    out.tap('slash');
  }

  // 7. Trigger Phase Dash on danger OR periodically to close/reposition visibly
  const tacticalDash =
    skill >= 0.55 && h.dashCd <= 0 && target && dist2D(h.x, h.y, target.x, target.y) > 205 && ctx.tick % 90 === 0;
  if (skill >= 0.45 && h.dashCd <= 0 && (urgentDanger || tacticalDash)) {
    out.tap('dash');
  }

  // 8. Trigger Overdrive Lightning Storm + Aegis Shield as soon as charged with active enemies
  if (skill >= 0.45 && h.overdrive >= HERO_CFG.overdriveMax && world.enemies.length >= 2) {
    out.tap('overdrive');
  }
}

function pickPriorityTarget(world: AetherWorld): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestScore = Infinity;
  for (const e of world.enemies) {
    if (e.hp <= 0) continue;
    const distCore = dist2D(e.x, e.y, world.core.x, world.core.y);
    const distHero = dist2D(e.x, e.y, world.hero.x, world.hero.y);
    const bossBonus = ENEMY_SPECS[e.kind].isBoss ? -85 : 0;
    const score = Math.min(distCore * 0.85, distHero) + bossBonus;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}
