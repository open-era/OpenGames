/**
 * Pure deterministic arrow wind-ballistics physics & skill-scaled ballistic solver.
 * Zero Math.random, DOM, or renderer dependencies.
 */

import { clamp } from '@engine';
import {
  ARROW_DRAG,
  GRAVITY,
  MAX_DRAW_SPEED,
  MIN_DRAW_SPEED,
  WORLD_H,
  WORLD_W,
} from './types.ts';

export interface BallisticPoint {
  readonly x: number;
  readonly y: number;
}

export interface BallisticSolution {
  readonly angle: number;
  readonly charge: number;
  readonly flightSec: number;
}

/** Convert draw charge (0..1) into initial arrow launch speed (px/s). */
export function launchSpeedForCharge(charge: number): number {
  const c = clamp(charge, 0, 1);
  // Smooth ease-out curve so partial draws still feel snappy while full draw rockets cleanly
  return MIN_DRAW_SPEED + (MAX_DRAW_SPEED - MIN_DRAW_SPEED) * (0.25 * c + 0.75 * c * c);
}

/** Advance a single deterministic ballistic arrow substep with gravity, wind acceleration & air drag. */
export function stepBallisticVelocity(
  vx: number,
  vy: number,
  windAccel: number,
  dt: number,
): { readonly vx: number; readonly vy: number } {
  const dragFactor = Math.max(0, 1 - ARROW_DRAG * dt);
  const nvx = (vx + windAccel * dt) * dragFactor;
  const nvy = (vy + GRAVITY * dt) * dragFactor;
  return { vx: nvx, vy: nvy };
}

/** Generate a short fading initial trajectory sightline (stops halfway so wind reading stays skill-based). */
export function sampleSightlinePreview(
  startX: number,
  startY: number,
  angle: number,
  charge: number,
  windAccel: number,
  focused: boolean,
): BallisticPoint[] {
  const speed = launchSpeedForCharge(charge);
  let x = startX;
  let y = startY;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  const pts: BallisticPoint[] = [];
  const stepDt = 1 / 60;
  // Focus Breath extends sightline accuracy slightly while normal sightline previews first ~0.48s
  const totalSteps = focused ? 40 : 28;
  const windHint = focused ? windAccel * 0.85 : windAccel * 0.35;

  for (let i = 1; i <= totalSteps; i++) {
    const next = stepBallisticVelocity(vx, vy, windHint, stepDt);
    vx = next.vx;
    vy = next.vy;
    x += vx * stepDt;
    y += vy * stepDt;
    if (i % 3 === 0) {
      pts.push({ x, y });
    }
    if (x > WORLD_W || y > WORLD_H) break;
  }
  return pts;
}

/**
 * Deterministic iterative ballistic intercept solver for the skill-scaled automated playtester.
 * Computes launch angle & charge to hit a moving target `(tx, ty, tvx, tvy)` under gravity, drag, and wind.
 */
export function solveBallisticAim(
  startX: number,
  startY: number,
  tx: number,
  ty: number,
  tvx: number,
  tvy: number,
  windAccel: number,
  windCompensation: number,
  leadFactor: number,
): BallisticSolution {
  const dx0 = Math.max(80, tx - startX);
  const charge = clamp(0.62 + (dx0 / 1100) * 0.36, 0.65, 0.98);
  const speed = launchSpeedForCharge(charge);
  const effectiveWind = windAccel * clamp(windCompensation, 0, 1);

  // Initial flight time estimate
  let flightSec = clamp(dx0 / Math.max(420, speed * 0.82), 0.2, 2.2);
  let bestAngle = -0.35;

  // 4 Gauss-Newton / fixed-point iterations using exact substep simulation error correction
  for (let iter = 0; iter < 4; iter++) {
    const predX = tx + tvx * flightSec * leadFactor;
    const predY = ty + tvy * flightSec * leadFactor;
    const dx = Math.max(40, predX - startX);
    const dy = predY - startY;

    // Closed-form drag-adjusted approximation for initial guess
    const dragBoost = 1 + ARROW_DRAG * flightSec * 0.48;
    const reqVx = (dx * dragBoost - 0.5 * effectiveWind * flightSec * flightSec) / Math.max(0.12, flightSec);
    const reqVy = (dy * dragBoost - 0.5 * GRAVITY * flightSec * flightSec) / Math.max(0.12, flightSec);
    bestAngle = clamp(Math.atan2(reqVy, Math.max(80, reqVx)), -1.18, 0.22);

    // Roll forward to measure actual crossing time & vertical residual
    let sx = startX;
    let sy = startY;
    let svx = Math.cos(bestAngle) * speed;
    let svy = Math.sin(bestAngle) * speed;
    const stepDt = 1 / 60;
    let t = 0;
    while (t < 2.5 && sx < predX) {
      const next = stepBallisticVelocity(svx, svy, effectiveWind, stepDt);
      svx = next.vx;
      svy = next.vy;
      sx += svx * stepDt;
      sy += svy * stepDt;
      t += stepDt;
    }
    const yErr = sy - predY;
    bestAngle = clamp(bestAngle - yErr / Math.max(260, dx * 1.15), -1.18, 0.22);
    flightSec = clamp(t, 0.16, 2.3);
  }

  return { angle: bestAngle, charge, flightSec };
}
