import { clamp, dist2D, normalizeSafe2D, type MutableBotInput } from '@engine';
import {
  ARENA_H,
  ARENA_MARGIN,
  ARENA_W,
  BOLT_SPEED,
  CORE_RADIUS,
  OVERDRIVE_MAX,
  SLASH_RANGE,
} from '../content/waves.ts';
import type { BastionAction, BastionWorld, Enemy } from './types.ts';

const VIEW_HALF_W = 314;
const VIEW_HALF_H = 177;

function isBoss(e: Enemy): boolean {
  return e.kind === 'warden' || e.kind === 'warden-prime';
}

/**
 * Skill-scaled arena vanguard bot (writes into `out` which implements MutableBotInput).
 * - Dodges telegraphed zones (dash bursts at high skill, gentler reactions at low skill).
 * - Fights with aimed bolts, close-range blade slashes, and Overdrive when the gauge is full.
 * - Collects crystal shards and heal relics while guarding the sanctuary core.
 */
export function runBastionBot(
  w: BastionWorld,
  out: MutableBotInput<BastionAction>,
  skill = 0.85,
): void {
  const s = clamp(skill, 0, 1);
  if (w.outcome !== 'playing' || w.galleryFocus !== null) return;

  const t = w.time;
  const px = w.px;
  const py = w.py;

  // --- Threat & target selection ---
  let nearest: Enemy | null = null;
  let nearestD = Infinity;
  let threat: Enemy | null = null;
  let threatD = Infinity;
  let coreThreat: Enemy | null = null;
  let coreThreatD = Infinity;
  let nearCount = 0;
  for (const e of w.enemies) {
    if (!e.active || e.state === 'spawn') continue;
    const dp = dist2D(px, py, e.x, e.y);
    const dc = dist2D(w.coreX, w.coreY, e.x, e.y);
    if (dp < nearestD) { nearestD = dp; nearest = e; }
    if (dp < 130) nearCount += 1;
    if (isBoss(e) && dp < threatD) { threatD = dp; threat = e; }
    if (dc < coreThreatD) { coreThreatD = dc; coreThreat = e; }
  }

  // Prefer a boss if it is reasonably close; otherwise the enemy nearest the core (when the core is under pressure) or the nearest one.
  let target: Enemy | null = nearest;
  if (threat && (threatD < 300 || w.coreHp < 55)) target = threat;
  else if (coreThreat && w.coreHp < 80 && coreThreatD < coreThreat.radius + 60) target = coreThreat;

  // --- Zone danger assessment ---
  let dangerX = 0;
  let dangerY = 0;
  let urgentZone: { x: number; y: number; timer: number } | null = null;
  let inAnyWarn = false;
  // Low-skill bots react late (shorter lookahead window).
  const reactWindow = 0.18 + s * 0.85;
  for (const z of w.zones) {
    if (!z.active || z.phase !== 'warn') continue;
    const dx = px - z.x;
    const dy = py - z.y;
    const d = Math.hypot(dx, dy);
    const safeR = z.radius * 1.12 + 26;
    if (d >= safeR) continue;
    // Low-skill bot may not notice zones that just appeared or strike late.
    if (z.timer > reactWindow && s < 0.7) continue;
    inAnyWarn = true;
    const away = normalizeSafe2D(dx, dy);
    if (d < 0.5) {
      dangerX += Math.cos(z.id * 1.7) * 1.2;
      dangerY += Math.sin(z.id * 1.7) * 1.2;
    }
    const urgency = (1 - clamp(z.timer / Math.max(0.1, z.total), 0, 1)) * 0.7 + 0.6;
    const strength = 2.2 + urgency * (1.2 + s * 2.2);
    dangerX += away.x * strength;
    dangerY += away.y * strength;
    if (z.timer <= 0.44 && (urgentZone === null || z.timer < urgentZone.timer)) {
      urgentZone = { x: z.x, y: z.y, timer: z.timer };
    }
  }
  for (const p of w.pulses) {
    if (!p.active || p.kind !== 'overdrive') continue;
    const d = dist2D(px, py, p.x, p.y);
    if (d < p.radius + 6) {
      const away = normalizeSafe2D(px - p.x, py - p.y);
      dangerX += away.x * 2.4;
      dangerY += away.y * 2.4;
    }
  }

  // --- Steering ---
  let sx = 0;
  let sy = 0;

  // Guard the sanctuary: hold a ring ~100 units from the core, biased toward the threat.
  const bx = target ? target.x : w.coreX + Math.cos(t * 0.4) * 120;
  const by = target ? target.y : w.coreY + Math.sin(t * 0.4) * 120;
  const toCore = normalizeSafe2D(w.coreX - px, w.coreY - py);
  let guardAngle = Math.atan2(by - w.coreY, bx - w.coreX);
  const dCore = dist2D(px, py, w.coreX, w.coreY);
  if (dCore < 72) {
    // Too close to the core: step out to the guard ring.
    sx += -toCore.x * 1.6;
    sy += -toCore.y * 1.6;
  } else {
    // Orbit slowly around the core at guard radius, facing the threat axis.
    guardAngle += 0.55 * (Math.sin(t * 0.35) > 0 ? 1 : -1) * (0.35 + s * 0.35);
    const gx = w.coreX + Math.cos(guardAngle) * 104;
    const gy = w.coreY + Math.sin(guardAngle) * 104;
    const dg = normalizeSafe2D(gx - px, gy - py);
    sx += dg.x * (0.9 + s * 0.5);
    sy += dg.y * (0.9 + s * 0.5);
  }

  // Kite away from bodies (wisps hurt on contact).
  for (const e of w.enemies) {
    if (!e.active || e.state === 'spawn') continue;
    const d = dist2D(px, py, e.x, e.y);
    const panicR = e.kind === 'wisp' ? 52 : e.kind === 'brute' ? 74 : 64;
    if (d < panicR && d > 0.01) {
      const away = normalizeSafe2D(px - e.x, py - e.y);
      const wgt = (1 - d / panicR) * (e.kind === 'wisp' ? 2.3 : 1.3);
      sx += away.x * wgt;
      sy += away.y * wgt;
    }
  }

  // Shard / relic collection
  let bestShard: { x: number; y: number; d: number; heart: boolean } | null = null;
  const shardRange = 120 + s * 130;
  for (const p of w.pickups) {
    if (!p.active) continue;
    const d = dist2D(px, py, p.x, p.y);
    if (d > shardRange) continue;
    const isHeart = p.kind === 'heart';
    if (isHeart && w.hp > w.maxHp - 12) continue;
    const score = isHeart ? d * (0.3 - (1 - w.hp / w.maxHp) * 0.25) : d;
    if (!bestShard || score < bestShard.d) bestShard = { x: p.x, y: p.y, d: score, heart: isHeart };
  }
  if (bestShard && !inAnyWarn) {
    const dir = normalizeSafe2D(bestShard.x - px, bestShard.y - py);
    const wgt = bestShard.heart ? 2.6 : 1.35 * (0.4 + s);
    sx += dir.x * wgt;
    sy += dir.y * wgt;
  }

  // Avoid the sanctuary core body
  if (dCore < CORE_RADIUS + 34 && dCore > 0.01) {
    sx += -toCore.x * 1.5;
    sy += -toCore.y * 1.5;
  }

  // Wall avoidance
  const wallPad = 54;
  if (px < ARENA_MARGIN + wallPad) sx += 1.4;
  if (px > ARENA_W - ARENA_MARGIN - wallPad) sx -= 1.4;
  if (py < ARENA_MARGIN + wallPad) sy += 1.4;
  if (py > ARENA_H - ARENA_MARGIN - wallPad) sy -= 1.4;

  // Zones dominate
  sx += dangerX * 1.5;
  sy += dangerY * 1.5;

  const move = normalizeSafe2D(sx, sy);
  // Low-skill bots hesitate and move slower.
  const moveScale = 0.42 + s * 0.58;
  out.setMove(move.x * moveScale, move.y * moveScale);

  // Tactical dash: burst out of imminent zones (skilled bots only).
  if (s >= 0.45 && w.dashCd <= 0 && urgentZone !== null) {
    const d = dist2D(px, py, urgentZone.x, urgentZone.y);
    if (d < 86 || (urgentZone.timer < 0.28 && d < 140)) {
      out.tap('dash');
    }
  } else if (s >= 0.7 && w.dashCd <= 0 && nearCount >= 3 && w.hp < w.maxHp * 0.6 && nearest && nearestD < 46) {
    // Escape dash through a swarm when cornered.
    out.tap('dash');
  }

  // --- Aim & attack ---
  if (target) {
    const dx = target.x - px;
    const dy = target.y - py;
    const d = Math.hypot(dx, dy);
    // Lead the shot based on travel time; low-skill bots aim with slower error.
    const lead = (d / BOLT_SPEED) * (0.25 + s * 0.75);
    const jitterAmp = (1 - s) * 0.34;
    const jitter = jitterAmp > 0 ? Math.sin(t * 7.3 + target.phase) * jitterAmp : 0;
    const aimAng = Math.atan2(dy + target.vy * lead, dx + target.vx * lead) + jitter;
    const nx = clamp((px + Math.cos(aimAng) * 120 - w.camX) / VIEW_HALF_W, -1, 1);
    const ny = clamp((py + Math.sin(aimAng) * 120 - w.camY) / VIEW_HALF_H, -1, 1);
    const canFire = d < 320;
    out.setPointer(nx, ny, canFire);

    // Close-range blade slash (pierces sentinel shields and staggers mortar brutes)
    const reach = SLASH_RANGE + target.radius + 6;
    if (s >= 0.35 && d <= reach && w.slashCd <= 0) {
      // Aim the slash vector toward the target as well
      const snx = clamp((target.x - w.camX) / VIEW_HALF_W, -1, 1);
      const sny = clamp((target.y - w.camY) / VIEW_HALF_H, -1, 1);
      out.setPointer(snx, sny, true);
      out.tap('slash');
    }
  } else {
    // No target: gently aim where we are heading.
    const nx = clamp((px + move.x * 80 - w.camX) / VIEW_HALF_W, -1, 1);
    const ny = clamp((py + move.y * 80 - w.camY) / VIEW_HALF_H, -1, 1);
    out.setPointer(nx, ny, false);
  }

  // --- Overdrive when the energy gauge is full ---
  if (w.energy >= OVERDRIVE_MAX && w.overdriveTimer <= 0 && s >= 0.4) {
    const close = nearCount >= 1 && nearestD < 108;
    const crowd = nearCount >= 3;
    const clutch = w.hp < w.maxHp * 0.55 || w.coreHp < w.coreMaxHp * 0.5;
    const bossInRange = threat !== null && threatD < 130;
    if (close || crowd || clutch || bossInRange) {
      out.tap('overdrive');
    }
  }
}
