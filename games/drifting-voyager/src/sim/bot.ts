/**
 * Skill-scaled automated playtester for Drifting Voyager (`ctx.skill` in 0..1).
 * Pure deterministic: uses only `ctx.rng` and exact ballistic solver.
 */

import { clamp, type MutableBotInput, type RngInterface } from '@engine';
import { solveBallisticAim } from './ballistics.ts';
import {
  PIER_MAX_X,
  PIER_MIN_X,
  WORLD_H,
  WORLD_W,
  type DriftingWorld,
  type TargetEntity,
  type VoyagerAction,
} from './types.ts';

function pickPriorityTarget(w: DriftingWorld, skill: number): { x: number; y: number; vx: number; vy: number; isFlare: boolean } | null {
  // High-skill bot intercepts incoming sea-flares mid-air!
  if (skill >= 0.55) {
    let bestFlare: { x: number; y: number; vx: number; vy: number } | null = null;
    let bestDist = Infinity;
    for (const fl of w.flares) {
      if (!fl.active || fl.x < w.archer.x + 110) continue;
      const d = fl.x - w.archer.x;
      if (d < bestDist) {
        bestDist = d;
        bestFlare = { x: fl.x, y: fl.y, vx: fl.vx, vy: fl.vy };
      }
    }
    if (bestFlare) {
      return { ...bestFlare, isFlare: true };
    }
  }

  // Ring Extraction Bell to bank big unbanked haul when safe (high skill)
  if (skill >= 0.65 && w.unbankedHaul >= 650) {
    const bell = w.targets.find((t) => t.alive && t.kind === 'bell' && t.ringCooldown <= 0);
    if (bell) {
      return { x: bell.x, y: bell.y, vx: bell.vx, vy: bell.vy, isFlare: false };
    }
  }

  // Pick best combat target: prioritize telegraphing corsairs, boss lanterns, open vanes, buoys/skiffs
  let chosen: TargetEntity | null = null;
  let bestScore = -Infinity;
  for (const t of w.targets) {
    if (!t.alive || t.kind === 'bell') continue;
    let priority = 100 - Math.abs(t.x - 760) * 0.04;
    if (t.kind === 'galleon') priority += 90;
    if (t.kind === 'corsair') priority += t.telegraphSec > 0 ? 120 : 65;
    if (t.kind === 'vane') {
      if (t.shutterClosed && skill >= 0.5) priority -= 85;
      else priority += 35;
    }
    if (t.kind === 'skiff') priority += 40;
    if (priority > bestScore) {
      bestScore = priority;
      chosen = t;
    }
  }

  if (!chosen) return null;

  // For Ghost Brigantine Boss, aim directly at an active lantern weakpoint!
  if (chosen.kind === 'galleon') {
    const offsets: readonly (readonly [number, number])[] = [[-46, 2], [0, -14], [46, 2]];
    const litIdx = chosen.bossLanterns.findIndex((lit) => lit);
    const off = offsets[litIdx >= 0 ? litIdx : 1]!;
    return {
      x: chosen.x + off[0],
      y: chosen.y + off[1],
      vx: chosen.vx,
      vy: chosen.vy,
      isFlare: false,
    };
  }

  return { x: chosen.x, y: chosen.y, vx: chosen.vx, vy: chosen.vy, isFlare: false };
}

export function runVoyagerBot(
  w: DriftingWorld,
  out: MutableBotInput<VoyagerAction>,
  ctx: { readonly rng: RngInterface; readonly tick: number; readonly time: number; readonly skill: number },
): void {
  if (w.galleryMode || w.outcome !== 'playing') return;

  const skill = clamp(ctx.skill, 0, 1);
  const originX = w.archer.x + 14;
  const originY = w.archer.y - 50;

  // 1. Dodge incoming sea-flares by stepping along the stone pier
  if (w.flares.length > 0 && skill >= 0.35) {
    let threatX: number | null = null;
    for (const fl of w.flares) {
      if (!fl.active || fl.x > 460) continue;
      threatX = fl.x;
      break;
    }
    if (threatX !== null) {
      const dodgeDir = w.archer.x > (PIER_MIN_X + PIER_MAX_X) * 0.5 ? -1 : 1;
      out.setMove(dodgeDir, 0);
      if (dodgeDir < 0) out.hold('left');
      else out.hold('right');
    }
  }

  const target = pickPriorityTarget(w, skill);
  if (!target) return;

  // 2. Skill-scaled ballistic solve:
  // High skill (0.9) compensates wind & moving target lead accurately;
  // Low skill (0.25) under-compensates crosswind, under-leads targets, and adds deterministic jitter!
  const windComp = clamp(0.18 + skill * 0.84, 0.15, 1.0);
  const leadFactor = clamp(0.2 + skill * 0.8, 0.15, 1.0);
  const sol = solveBallisticAim(
    originX,
    originY,
    target.x,
    target.y,
    target.vx,
    target.vy,
    w.wind.current,
    windComp,
    leadFactor,
  );

  // Deterministic skill error envelope (low skill wobbles noticeably, high skill is razor sharp)
  const jitterRad = (1 - skill) * 0.32;
  const errWave = Math.sin(ctx.tick * 0.13 + w.stage * 2.1) * jitterRad;
  const randNudge = (ctx.rng.next() - 0.5) * jitterRad * 0.55;
  const desiredAngle = clamp(sol.angle + errWave + randNudge, -1.2, 0.22);

  // Project desired aim angle into normalized pointer coordinates so visual aim & bow match
  const aimDist = 340;
  const ptrX = clamp((originX + Math.cos(desiredAngle) * aimDist) / WORLD_W, 0.12, 0.98);
  const ptrY = clamp((originY + Math.sin(desiredAngle) * aimDist) / WORLD_H, 0.04, 0.92);

  // Desired charge threshold scales with skill (low skill releases early or over-holds)
  const desiredCharge = target.isFlare
    ? Math.max(0.62, sol.charge * 0.9)
    : clamp(sol.charge - (1 - skill) * 0.16, 0.58, 0.96);

  // Engage Focus Breath on boss / strong crosswinds for high skill
  if (skill >= 0.72 && (Math.abs(w.wind.current) > 105 || w.flares.length > 0) && w.archer.focusMeter > 0.35) {
    out.hold('focus');
  }

  // Draw & release cadence
  const a = w.archer;
  if (a.bowState === 'recover') {
    out.setPointer(ptrX, ptrY, false);
    return;
  }

  // Low-skill bot pauses briefly between draws
  if (a.bowState === 'idle' && skill < 0.45 && (ctx.tick % 24) < 10) {
    out.setPointer(ptrX, ptrY, false);
    return;
  }

  const angleDiff = Math.abs(a.aimAngle - desiredAngle);
  if (a.bowState === 'idle') {
    out.setPointer(ptrX, ptrY, true);
    out.hold('fire');
  } else if (a.drawCharge < desiredCharge || (angleDiff > 0.08 && a.holdSec < 0.35)) {
    out.setPointer(ptrX, ptrY, true);
    out.hold('fire');
  } else {
    // Release arrow!
    out.setPointer(ptrX, ptrY, false);
  }
}
