import { clamp, dist2D, normalizeSafe2D, type MutableBotInput } from '@engine';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  CORE_X,
  CORE_Y,
  DASH_IFRAMES,
  HERO_RADIUS,
  MORTAR_RADIUS,
  OVERDRIVE_CD,
  SLASH_RANGE,
  SLASH_CD,
} from '../content/catalog.ts';
import type { AetherAction, AetherWorld, Enemy } from './types.ts';

function nearestEnemyTo(w: AetherWorld, x: number, y: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(x, y, e.x, e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function runAetherBot(
  w: AetherWorld,
  out: MutableBotInput<AetherAction>,
  skill = 0.85,
): void {
  if (w.galleryFocus !== null || w.outcome !== 'playing') return;
  const s = clamp(skill, 0.15, 1);
  const h = w.hero;

  // 1) Offensive targeting: hold primary fire; prefer nearest enemy or boss.
  out.hold('attack');

  const target = nearestEnemyTo(w, h.x, h.y);
  let destructibleThreat = false;
  for (const e of w.enemies) {
    if (e.hp > 0 && e.kind !== 'boss' && dist2D(e.x, e.y, CORE_X, CORE_Y) < 135) {
      destructibleThreat = true;
      break;
    }
  }

  // 2) Positioning: orbit the nearest enemy with a consistent handedness (no sign flips that
  // would deadlock movement), while staying in a guard ring around the Sanctuary Core.
  let sx = 0;
  let sy = 0;
  const dCore = dist2D(h.x, h.y, CORE_X, CORE_Y);
  const guardR = 104;
  const fromCore = normalizeSafe2D(h.x - CORE_X || 0.02, h.y - CORE_Y + 0.02);
  // Fixed clockwise tangent around the core (used for idle orbiting and core-guard bias).
  const coreTanX = -fromCore.y;
  const coreTanY = fromCore.x;

  if (target) {
    const toT = normalizeSafe2D(target.x - h.x, target.y - h.y);
    const dT = dist2D(h.x, h.y, target.x, target.y);
    const desired = target.kind === 'mortar' ? 172 : target.kind === 'boss' ? 150 : 122;
    // Radial spacing: back off when too close, close in when too far.
    if (dT < desired) {
      const k = Math.min(1.5, (desired - dT) / 44 + 0.35);
      sx -= toT.x * k;
      sy -= toT.y * k;
    } else if (dT > desired + 50) {
      sx += toT.x * 0.95;
      sy += toT.y * 0.95;
    }
    // Consistent orbit around the enemy (counter-clockwise).
    sx += -toT.y * 0.9 * (0.6 + s * 0.4);
    sy += toT.x * 0.9 * (0.6 + s * 0.4);
    // Stay tethered to the central guard ring so the core never gets abandoned.
    if (dCore > guardR + 44) {
      const pull = Math.min(2.2, 0.9 + (dCore - guardR - 44) / 60);
      sx -= fromCore.x * pull;
      sy -= fromCore.y * pull;
    } else if (dCore < guardR - 40) {
      sx += fromCore.x * 0.9;
      sy += fromCore.y * 0.9;
    }
  } else {
    // No foes: patrol a gentle circle around the core at guard radius.
    const radialErr = (dCore - guardR) / 60;
    sx += coreTanX * 1.0 - fromCore.x * radialErr;
    sy += coreTanY * 1.0 - fromCore.y * radialErr;
  }

  // Never sit directly on the core (prevents core siphons from double-hitting).
  if (dCore < 62) {
    const push = (62 - dCore) / 20 + 0.9;
    sx += fromCore.x * push;
    sy += fromCore.y * push;
  }

  // Collect nearby pickups when not under immediate threat (heals prioritized when hurt).
  let bestP: { x: number; y: number } | null = null;
  let bestPD = 190;
  for (const p of w.pickups) {
    const d = dist2D(h.x, h.y, p.x, p.y);
    const want = p.kind === 'heal' ? (h.hp < h.maxHp * 0.78 ? 1 : 0.35) : p.kind === 'surge' ? (h.overdriveCd > 1.5 ? 0.9 : 0.3) : 0.65;
    if (want > 0.5 && d < bestPD) {
      bestPD = d;
      bestP = p;
    }
  }
  if (bestP) {
    const pd = normalizeSafe2D(bestP.x - h.x, bestP.y - h.y);
    sx += pd.x * 0.8;
    sy += pd.y * 0.8;
  }

  // 3) Hazard avoidance: move out of telegraphed mortar/nova/storm zones.
  let imminentDanger = false;
  for (const z of w.hazards) {
    const d = dist2D(h.x, h.y, z.x, z.y);
    const dangerR = z.radius + HERO_RADIUS + 12;
    if (d < dangerR) {
      const away = normalizeSafe2D(h.x - z.x || 0.01, h.y - z.y + 0.02);
      const urgency = 1 - d / dangerR;
      const wgt = (2.3 + urgency * 2.6) * (0.55 + s * 0.45);
      sx += away.x * wgt;
      sy += away.y * wgt;
      const timeLeft = z.dur - z.t;
      if (timeLeft < DASH_IFRAMES * 0.72 + 0.04 && h.dashCd <= 0 && s >= 0.4) {
        imminentDanger = true;
      }
    }
  }

  // Sidestep incoming enemy bolts.
  for (const b of w.enemyBolts) {
    const d = dist2D(h.x, h.y, b.x, b.y);
    if (d < 78) {
      const rel = normalizeSafe2D(h.x - b.x, h.y - b.y);
      const spd = Math.hypot(b.vx, b.vy) || 1;
      const fx = b.vx / spd;
      const fy = b.vy / spd;
      const side = rel.x * -fy + rel.y * fx >= 0 ? 1 : -1;
      sx += -fy * side * 1.9;
      sy += fx * side * 1.9;
      if (d < 30 + (1 - s) * 20 && s >= 0.55) imminentDanger = true;
    }
  }

  // Charging/hugging enemies.
  for (const e of w.enemies) {
    if (e.hp <= 0) continue;
    const d = dist2D(h.x, h.y, e.x, e.y);
    if (e.kind === 'boss' && e.state === 'windup' && e.pattern % 3 === 1) {
      // Pattern 1 is Storm near the hero; already covered by hazards.
    }
    if (e.state === 'windup' && d < e.radius + 62) {
      const away = normalizeSafe2D(h.x - e.x || 0.01, h.y - e.y + 0.02);
      sx += away.x * 2.2;
      sy += away.y * 2.2;
      if (e.timer > e.windupDur - 0.22 && h.dashCd <= 0 && s >= 0.5) imminentDanger = true;
    }
    if (d < e.radius + HERO_RADIUS + 16 && e.kind !== 'boss') {
      const away = normalizeSafe2D(h.x - e.x || 0.01, h.y - e.y + 0.02);
      sx += away.x * 2.6;
      sy += away.y * 2.6;
    }
  }

  // 4) Keep inside the deck bounds with a soft margin.
  const m = 26;
  if (h.x < ARENA_LEFT + m) sx += 2.2;
  if (h.x > ARENA_RIGHT - m) sx -= 2.2;
  if (h.y < ARENA_TOP + m) sy += 2.2;
  if (h.y > ARENA_BOTTOM - m) sy -= 2.2;

  // Nudge toward the core if a stray enemy hugs it and we're far away.
  if (destructibleThreat && dCore > 170 && target) {
    const dT = dist2D(h.x, h.y, target.x, target.y);
    if (dT > 150) {
      const toCore = normalizeSafe2D(CORE_X - h.x, CORE_Y - h.y);
      sx += toCore.x * 1.2;
      sy += toCore.y * 1.2;
    }
  }

  const move = normalizeSafe2D(sx, sy);
  const speedScale = 0.62 + s * 0.38;
  let mx = move.x * speedScale;
  let my = move.y * speedScale;
  // Novices wobble slightly; experts commit to clean orbital arcs.
  const jitter = s < 0.65 ? (1 - s) * 0.5 : 0;
  if (jitter > 0) {
    mx += Math.cos(w.time * 1.4) * jitter;
    my += Math.sin(w.time * 1.1) * jitter;
  }
  out.setMove(mx, my);

  // 5) Abilities, scaled by skill.
  if (imminentDanger && h.dashCd <= 0 && s >= 0.4) {
    out.tap('dash');
  } else if (target && h.dashCd <= 0 && s >= 0.75) {
    const dT = dist2D(h.x, h.y, target.x, target.y);
    if (dT > 230 && dCore > 90) out.tap('dash');
  }

  if (target && h.slashCd <= 0 && s >= 0.35) {
    const dT = dist2D(h.x, h.y, target.x, target.y);
    if (dT < SLASH_RANGE + target.radius - 4) {
      out.tap('slash');
    }
  }

  // Overdrive when multiple foes are close, a boss is in the mix, or under pressure.
  if (h.overdriveCd <= 0 && s >= 0.3) {
    const nearFoes = w.enemies.filter((e) => e.hp > 0 && dist2D(h.x, h.y, e.x, e.y) < 240);
    const hasBoss = w.enemies.some((e) => e.kind === 'boss');
    const nearCoreThreat = destructibleThreat && dCore < 200;
    const hurt = h.hp < h.maxHp * 0.62;
    if ((nearFoes.length >= 2 && (hasBoss || nearCoreThreat || hurt || nearFoes.length >= 4)) || (hasBoss && nearFoes.length >= 1 && s >= 0.6)) {
      out.tap('overdrive');
    }
  }

  // Keep pressed ability cooldown constant referenced.
  void OVERDRIVE_CD;
  void SLASH_CD;
  void MORTAR_RADIUS;
}
