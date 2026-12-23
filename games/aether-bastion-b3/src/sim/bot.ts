import { normalizeSafe2D, type MutableBotInput } from '@engine';
import {
  ARENA_CX,
  ARENA_CY,
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  OVERDRIVE_MAX,
  SLASH_RANGE,
} from '../content/catalog.ts';
import type { BastionWorld } from './types.ts';
import type { BastionAction } from './world.ts';

export function runBastionBot(w: BastionWorld, out: MutableBotInput<BastionAction>, skill: number): void {
  out.setMove(0, 0);
  if (w.status !== 'playing' || w.galleryFocus !== null || skill <= 0.02) {
    return;
  }

  let steerX = 0;
  let steerY = 0;
  let urgentDash = false;

  // 1. Evade telegraphed hazard rings
  for (const h of w.hazards) {
    const dx = w.px - h.x;
    const dy = w.py - h.y;
    const d = Math.hypot(dx, dy);
    if (d < h.radius + 34) {
      const away = normalizeSafe2D(dx || 1, dy || 0.2);
      steerX += away.x * 3.4;
      steerY += away.y * 3.4;
      if (h.elapsed / h.duration > 0.5 && d < h.radius + 10 && skill >= 0.45) {
        urgentDash = true;
      }
    }
  }

  // Dodge incoming Storm Warden plasma orbs
  for (const p of w.projectiles) {
    if (p.friendly || p.kind !== 'warden-orb') continue;
    const dx = w.px - p.x;
    const dy = w.py - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 80) {
      const perp = normalizeSafe2D(-p.vy, p.vx);
      steerX += perp.x * 2.5;
      steerY += perp.y * 2.5;
      if (d < 36 && skill >= 0.6) urgentDash = true;
    }
  }

  // 2. Prioritize threats: Boss > Mortar > Core-adjacent > Nearest
  let target = w.enemies[0] ?? null;
  let bestScore = -1e9;
  for (const e of w.enemies) {
    const dHero = Math.hypot(e.x - w.px, e.y - w.py);
    const dCore = Math.hypot(e.x - ARENA_CX, e.y - ARENA_CY);
    const priority = (e.isBoss ? 190 : 0) + (e.kind === 'mortar' ? 60 : 0) - dHero * 0.7 - dCore * 0.45;
    if (priority > bestScore) {
      bestScore = priority;
      target = e;
    }
  }

  if (target) {
    const dx = target.x - w.px;
    const dy = target.y - w.py;
    const dist = Math.hypot(dx, dy);
    const toTarget = normalizeSafe2D(dx, dy);

    // Close in on Shielded Sentinels to break shields with Blade Slash
    const wantCloseSlash =
      skill >= 0.45 &&
      target.kind === 'sentinel' &&
      target.shieldBrokenTimer <= 0 &&
      dist < 170;

    if (wantCloseSlash) {
      steerX += toTarget.x * 1.55;
      steerY += toTarget.y * 1.55;
    } else if (dist < 85 && target.kind !== 'sentinel') {
      steerX -= toTarget.x * 1.35;
      steerY -= toTarget.y * 1.35;
      steerX += -toTarget.y * 0.85;
      steerY += toTarget.x * 0.85;
    } else if (dist > 180) {
      steerX += toTarget.x * 1.15;
      steerY += toTarget.y * 1.15;
    } else {
      const strafeDir = Math.sin(w.time * 0.9) >= 0 ? 1 : -1;
      steerX += -toTarget.y * 0.95 * strafeDir;
      steerY += toTarget.x * 0.95 * strafeDir;
    }

    const fireDuty = skill >= 0.7 ? 10 : skill >= 0.35 ? 8 : 4;
    if ((Math.floor(w.time * 20) % 10) < fireDuty) {
      out.hold('fire');
    }
    if (dist <= SLASH_RANGE + target.radius && w.slashCd <= 0 && skill >= 0.35) {
      out.tap('slash');
    }
  }

  // 3. Collect nearby shards & mend orbs
  for (const pk of w.pickups) {
    const dx = pk.x - w.px;
    const dy = pk.y - w.py;
    const d = Math.hypot(dx, dy);
    const weight = pk.kind === 'mend' && w.hp < w.maxHp * 0.78 ? 2.5 : 1.0;
    if (d < 175) {
      const toPk = normalizeSafe2D(dx, dy);
      steerX += toPk.x * weight;
      steerY += toPk.y * weight;
    }
  }

  // 4. Arena bounds & Sanctuary Core spacing
  if (w.px < ARENA_MIN_X + 64) steerX += 1.6;
  if (w.px > ARENA_MAX_X - 64) steerX -= 1.6;
  if (w.py < ARENA_MIN_Y + 64) steerY += 1.6;
  if (w.py > ARENA_MAX_Y - 64) steerY -= 1.6;

  const cdx = w.px - ARENA_CX;
  const cdy = w.py - ARENA_CY;
  const cd = Math.hypot(cdx, cdy);
  if (cd < 78) {
    const awayCore = normalizeSafe2D(cdx || 1, cdy || 0.2);
    steerX += awayCore.x * 1.4;
    steerY += awayCore.y * 1.4;
  }

  const finalMove = normalizeSafe2D(steerX, steerY);
  const speedScale = skill >= 0.75 ? 1 : 0.65 + skill * 0.35;
  out.setMove(finalMove.x * speedScale, finalMove.y * speedScale);

  // 5. Phase Dash & Overdrive
  if (urgentDash && w.dashCd <= 0) {
    out.tap('dash');
  }
  const hasBoss = w.enemies.some((e) => e.isBoss);
  if (w.overdrive >= OVERDRIVE_MAX && (w.enemies.length >= 3 || hasBoss) && skill >= 0.4) {
    out.tap('overdrive');
  }
}
