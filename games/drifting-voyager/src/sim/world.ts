/**
 * Pure deterministic simulation for Drifting Voyager (`drifting-voyager`).
 * Strictly zero DOM, Canvas, WebAudio, Math.random, or wall-clock references.
 */

import {
  clamp,
  lerp,
  normalizeSafe2D,
  resolveTelegraphSec,
  type InputSnapshot,
  type InspectedEntity,
  type SimInitContext,
  type SimTickContext,
  type WorldInspection,
} from '@engine';
import { launchSpeedForCharge, stepBallisticVelocity } from './ballistics.ts';
import { evaluateSpeedMedal, getStageDefinition } from './stages.ts';
import {
  ARCHER_H,
  ARCHER_START_X,
  ARCHER_W,
  FULL_DRAW_SEC,
  GRAVITY,
  MAX_WARDS,
  PIER_MAX_X,
  PIER_MIN_X,
  PIER_Y,
  WATERLINE_Y,
  WORLD_H,
  WORLD_W,
  type ArrowEntity,
  type DriftingWorld,
  type TargetEntity,
  type TargetKind,
  type VoyagerAction,
  type VoyagerEvent,
} from './types.ts';

function nextId(w: DriftingWorld, prefix: string): string {
  w.nextEntityId += 1;
  return `${prefix}-${w.nextEntityId}`;
}

function targetSpec(kind: TargetKind): { radius: number; w: number; h: number; hp: number; points: number; bobAmp: number } {
  switch (kind) {
    case 'buoy':
      return { radius: 32, w: 66, h: 78, hp: 1, points: 100, bobAmp: 6 };
    case 'skiff':
      return { radius: 36, w: 90, h: 72, hp: 1, points: 140, bobAmp: 5 };
    case 'vane':
      return { radius: 34, w: 72, h: 84, hp: 2, points: 180, bobAmp: 4 };
    case 'corsair':
      return { radius: 40, w: 102, h: 78, hp: 2, points: 240, bobAmp: 5 };
    case 'bell':
      return { radius: 34, w: 72, h: 84, hp: 99, points: 120, bobAmp: 5 };
    case 'galleon':
      return { radius: 66, w: 156, h: 114, hp: 3, points: 500, bobAmp: 7 };
  }
}

function spawnStageTargets(w: DriftingWorld, stageNum: number, rng: SimInitContext['rng']): void {
  const def = getStageDefinition(stageNum);
  w.stage = def.stage;
  w.stageName = def.name;
  w.stageTime = 0;
  w.stageBannerSec = 2.4;
  w.bossActive = def.isBossStage;
  w.bellSpawnedForStage = true;
  w.targets = [];
  w.flares = [];

  // Initialize stage wind deterministically with slight seed jitter
  const jitter = rng.range(-18, 18);
  w.wind.current = clamp(def.baseWind + jitter, -210, 210);
  w.wind.target = w.wind.current;
  w.wind.telegraphSec = 0;
  w.wind.telegraphTotal = resolveTelegraphSec(0.84, 'brisk-arcade');
  w.wind.shiftTimer = def.shiftEverySec;

  for (const sp of def.spawns) {
    const spec = targetSpec(sp.kind);
    const id = nextId(w, sp.kind);
    const closedInit = sp.kind === 'vane' && rng.chance(0.45);
    const attackBase = sp.kind === 'galleon' ? 2.6 : 3.2;
    w.targets.push({
      id,
      kind: sp.kind,
      x: sp.x,
      y: sp.y,
      baseX: sp.x,
      baseY: sp.y,
      vx: 0,
      vy: 0,
      radius: spec.radius,
      w: spec.w,
      h: spec.h,
      hp: spec.hp,
      maxHp: spec.hp,
      points: spec.points,
      phase: sp.phase,
      patrolSpeed: sp.patrolSpeed,
      patrolAmpX: sp.patrolAmpX,
      patrolAmpY: sp.patrolAmpY,
      bobAmp: spec.bobAmp,
      shutterClosed: closedInit,
      shutterTimer: 2.6 + rng.range(0, 1.4),
      shutterTelegraph: 0,
      attackTimer: attackBase + rng.range(0.4, 1.8),
      telegraphSec: 0,
      telegraphTotal: resolveTelegraphSec(sp.kind === 'galleon' ? 0.95 : 0.88, 'brisk-arcade'),
      flashSec: 0,
      alive: true,
      bossLanterns: [true, true, true],
      ringCooldown: 0,
    });
  }
}

export function createDriftingWorld(ctx: SimInitContext): DriftingWorld {
  const galleryMode = ctx.scene === 'gallery';
  const startStage = ctx.scene === 'boss' ? 4 : 1;

  const world: DriftingWorld = {
    tick: 0,
    time: 0,
    stageTime: 0,
    stage: startStage,
    stageName: 'HARBOR DUSK',
    stageBannerSec: 2.2,
    bankedScore: 0,
    unbankedHaul: 0,
    score: 0,
    combo: 0,
    maxCombo: 0,
    bullseyes: 0,
    shotsFired: 0,
    shotsHit: 0,
    medalsEarned: 0,
    lastMedal: 'NONE',
    arrowsQuiver: 12,
    outcome: 'playing',
    galleryMode,
    nextEntityId: 0,
    wind: {
      current: -36,
      target: -36,
      telegraphSec: 0,
      telegraphTotal: resolveTelegraphSec(0.84, 'brisk-arcade'),
      shiftTimer: 10,
      gustPhase: 0,
    },
    archer: {
      x: ARCHER_START_X,
      y: PIER_Y,
      vx: 0,
      aimAngle: -0.44,
      bowState: 'idle',
      drawCharge: 0,
      holdSec: 0,
      recoverSec: 0,
      swayPhase: 0,
      focusMeter: 1,
      focusActive: false,
      wards: MAX_WARDS,
      invulnSec: 0,
      lastShotAngle: -0.44,
      recoilSec: 0,
      stepFrame: 0,
      dragOriginX: 0,
      dragOriginY: 0,
      isPointerDrawing: false,
      isKeyDrawing: false,
    },
    targets: [],
    arrows: [],
    flares: [],
    bellSpawnedForStage: false,
    stageTransitionSec: 0,
    bossActive: false,
    lastBankPulse: 0,
  };

  if (!galleryMode) {
    spawnStageTargets(world, startStage, ctx.rng);
  }
  return world;
}

function bowOrigin(w: DriftingWorld): { readonly x: number; readonly y: number } {
  return { x: w.archer.x + 14, y: w.archer.y - 50 };
}

function fireArrow(w: DriftingWorld, ctx: SimTickContext<VoyagerEvent>): void {
  const a = w.archer;
  const origin = bowOrigin(w);
  const charge = clamp(Math.max(0.56, a.drawCharge), 0.56, 1);
  // Subtle breath sway at prolonged full hold (suppressed during Focus Breath)
  const swayAmp = a.focusActive ? 0.004 : a.holdSec > 1.3 ? 0.032 : 0.008;
  const swayOffset = Math.sin(a.swayPhase * 3.4) * swayAmp;
  const angle = clamp(a.aimAngle + swayOffset, -1.24, 0.24);
  const speed = launchSpeedForCharge(charge);

  const arrow: ArrowEntity = {
    id: nextId(w, 'arrow'),
    x: origin.x + Math.cos(angle) * 26,
    y: origin.y + Math.sin(angle) * 26,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    age: 0,
    bounces: 0,
    active: true,
    trail: [{ x: origin.x, y: origin.y }],
    powered: charge >= 0.86 || a.focusActive,
  };
  w.arrows.push(arrow);
  if (w.arrows.length > 14) {
    w.arrows.shift();
  }

  w.shotsFired += 1;
  a.lastShotAngle = angle;
  a.bowState = 'recover';
  a.recoverSec = 0.16;
  a.drawCharge = 0;
  a.holdSec = 0;
  a.recoilSec = 0.14;
  a.isPointerDrawing = false;
  a.isKeyDrawing = false;
  ctx.emit({ kind: 'shoot', x: arrow.x, y: arrow.y, power: charge, focused: a.focusActive });
}

function updateWind(w: DriftingWorld, dt: number, ctx: SimTickContext<VoyagerEvent>): void {
  const def = getStageDefinition(w.stage);
  w.wind.gustPhase += dt * 1.4;

  if (w.wind.telegraphSec > 0) {
    w.wind.telegraphSec = Math.max(0, w.wind.telegraphSec - dt);
    if (w.wind.telegraphSec === 0) {
      // Shift settles smoothly over the next 1.2s
      w.wind.shiftTimer = def.shiftEverySec;
    }
  } else {
    w.wind.current = lerp(w.wind.current, w.wind.target, clamp(dt * 2.4, 0, 1));
    w.wind.shiftTimer -= dt;
    if (w.wind.shiftTimer <= 0) {
      const sign = w.wind.current >= 0 ? -1 : 1;
      const mag = ctx.rng.range(def.windRange * 0.48, def.windRange);
      w.wind.target = clamp(sign * mag, -210, 210);
      w.wind.telegraphTotal = resolveTelegraphSec(0.84, 'brisk-arcade');
      w.wind.telegraphSec = w.wind.telegraphTotal;
      ctx.emit({ kind: 'windShift', nextWind: w.wind.target });
    }
  }
}

function updateArcherAndBow(
  w: DriftingWorld,
  input: InputSnapshot<VoyagerAction>,
  dt: number,
  ctx: SimTickContext<VoyagerEvent>,
): void {
  const a = w.archer;
  a.swayPhase += dt;
  if (a.invulnSec > 0) a.invulnSec = Math.max(0, a.invulnSec - dt);
  if (a.recoilSec > 0) a.recoilSec = Math.max(0, a.recoilSec - dt);
  if (a.recoverSec > 0) {
    a.recoverSec = Math.max(0, a.recoverSec - dt);
    if (a.recoverSec === 0 && a.bowState === 'recover') {
      a.bowState = 'idle';
    }
  }

  // Pier lateral movement (dodging telegraphed sea-flares)
  const moveX = clamp(input.moveX + input.axis('left', 'right'), -1, 1);
  const targetVx = moveX * 185;
  a.vx = lerp(a.vx, targetVx, clamp(dt * 14, 0, 1));
  a.x = clamp(a.x + a.vx * dt, PIER_MIN_X, PIER_MAX_X);

  // Focus Breath (Shift / E)
  const wantsFocus = input.held('focus');
  if (wantsFocus && a.focusMeter > 0.08) {
    a.focusActive = true;
    a.focusMeter = Math.max(0, a.focusMeter - dt * 0.52);
  } else {
    a.focusActive = false;
    a.focusMeter = Math.min(1, a.focusMeter + dt * 0.28);
  }

  // Keyboard/Gamepad pitch control (Up/Down or W/S)
  const pitchInput = clamp(input.axis('up', 'down') + input.moveY, -1, 1);
  if (Math.abs(pitchInput) > 0.05) {
    a.aimAngle = clamp(a.aimAngle + pitchInput * 1.45 * dt, -1.22, 0.24);
  }

  // Pointer aiming (normalized 0..1 mapped to world 1280x720)
  const ptrWx = input.pointerNormX * WORLD_W;
  const ptrWy = input.pointerNormY * WORLD_H;
  const origin = bowOrigin(w);
  const hasPointerAim = input.pointerDown || input.pointerPressed || Math.abs(input.pointerDeltaX) > 0.01 || Math.abs(input.pointerDeltaY) > 0.01;

  if (input.pointerPressed) {
    a.dragOriginX = ptrWx;
    a.dragOriginY = ptrWy;
  }

  if (hasPointerAim && (input.activeDevice === 'mouse' || input.activeDevice === 'touch' || input.pointerDown)) {
    const dragDx = a.dragOriginX - ptrWx;
    const dragDy = a.dragOriginY - ptrWy;
    const dragDist = Math.hypot(dragDx, dragDy);
    if (a.isPointerDrawing && dragDist > 34 && dragDx > 16) {
      // Slingshot pull-back vector when dragging backward from anchor
      const dir = normalizeSafe2D(dragDx, dragDy);
      a.aimAngle = clamp(Math.atan2(dir.y, Math.max(0.18, dir.x)), -1.22, 0.24);
    } else if (ptrWx > origin.x + 18) {
      // Direct aim toward cove reticle
      const dir = normalizeSafe2D(ptrWx - origin.x, ptrWy - origin.y);
      a.aimAngle = clamp(Math.atan2(dir.y, Math.max(0.18, dir.x)), -1.22, 0.24);
    }
  }

  // Cancel draw cleanly on Right Click / Cancel
  if ((input.secondaryPressed || input.pressed('cancel')) && (a.bowState === 'draw' || a.bowState === 'fullDraw')) {
    a.bowState = 'idle';
    a.drawCharge = 0;
    a.holdSec = 0;
    a.isPointerDrawing = false;
    a.isKeyDrawing = false;
    return;
  }

  // Start draw via Pointer or Fire key/button
  const pointerStarts = input.pointerPressed || (input.pointerDown && !a.isPointerDrawing && a.bowState === 'idle');
  const keyStarts = input.pressed('fire', 4) || (input.held('fire') && !a.isKeyDrawing && a.bowState === 'idle');

  if (a.bowState === 'idle' && (pointerStarts || keyStarts)) {
    a.bowState = 'draw';
    a.drawCharge = 0.14;
    a.holdSec = 0;
    a.isPointerDrawing = pointerStarts;
    a.isKeyDrawing = !pointerStarts;
    ctx.emit({ kind: 'drawStart' });
  }

  if (a.bowState === 'draw' || a.bowState === 'fullDraw') {
    const stillHeld = a.isPointerDrawing ? input.pointerDown : input.held('fire');
    if (stillHeld) {
      const chargeRate = a.focusActive ? 1.25 / FULL_DRAW_SEC : 1 / FULL_DRAW_SEC;
      a.drawCharge = Math.min(1, a.drawCharge + dt * chargeRate);
      if (a.drawCharge >= 0.99) {
        a.bowState = 'fullDraw';
        a.holdSec += dt;
      }
    } else {
      fireArrow(w, ctx);
    }
  }
}

function launchSeaFlare(
  w: DriftingWorld,
  srcX: number,
  srcY: number,
  ctx: SimTickContext<VoyagerEvent>,
): void {
  const targetX = clamp(w.archer.x + ctx.rng.range(-24, 24), PIER_MIN_X, PIER_MAX_X);
  const targetY = PIER_Y - 34;
  const flightT = 1.65;
  const vx = (targetX - srcX) / flightT;
  const vy = (targetY - srcY - 0.5 * (GRAVITY * 0.52) * flightT * flightT) / flightT;

  w.flares.push({
    id: nextId(w, 'flare'),
    x: srcX,
    y: srcY - 12,
    vx,
    vy,
    radius: 17,
    age: 0,
    active: true,
    sourceX: srcX,
    sourceY: srcY - 12,
  });
  ctx.emit({ kind: 'flareLaunch', x: srcX, y: srcY - 12 });
}

function updateTargets(w: DriftingWorld, dt: number, ctx: SimTickContext<VoyagerEvent>): void {
  const tTime = w.time;
  for (let i = 0; i < w.targets.length; i++) {
    const t = w.targets[i];
    if (!t || !t.alive) continue;

    if (t.flashSec > 0) t.flashSec = Math.max(0, t.flashSec - dt);
    if (t.ringCooldown > 0) t.ringCooldown = Math.max(0, t.ringCooldown - dt);

    // Choreographed sinusoidal patrol routes + coastal wave bob
    const prevX = t.x;
    const prevY = t.y;
    const ang = tTime * t.patrolSpeed + t.phase;
    const nx = clamp(t.baseX + Math.sin(ang) * t.patrolAmpX, 390, WORLD_W - 86);
    const ny = clamp(
      t.baseY + Math.cos(ang * 0.85) * t.patrolAmpY + Math.sin(tTime * 2.8 + t.phase) * t.bobAmp,
      146,
      WATERLINE_Y - 18,
    );
    t.vx = (nx - prevX) / Math.max(1e-4, dt);
    t.vy = (ny - prevY) / Math.max(1e-4, dt);
    t.x = nx;
    t.y = ny;

    // Shuttered Gale-Vane open/close cycle with >= 0.64s warning telegraph
    if (t.kind === 'vane') {
      if (t.shutterTelegraph > 0) {
        t.shutterTelegraph = Math.max(0, t.shutterTelegraph - dt);
        if (t.shutterTelegraph === 0) {
          t.shutterClosed = !t.shutterClosed;
          t.shutterTimer = t.shutterClosed ? 2.1 : 3.2;
        }
      } else {
        t.shutterTimer -= dt;
        if (t.shutterTimer <= 0) {
          t.shutterTelegraph = resolveTelegraphSec(0.72, 'brisk-arcade');
        }
      }
    }

    // Storm-Flare Corsair & Torchlit Brigantine telegraphed attacks (>= 0.79s)
    if (t.kind === 'corsair' || t.kind === 'galleon') {
      if (t.telegraphSec > 0) {
        t.telegraphSec = Math.max(0, t.telegraphSec - dt);
        if (t.telegraphSec === 0) {
          launchSeaFlare(w, t.x - 18, t.y - 10, ctx);
          if (t.kind === 'galleon') {
            // Boss launches a slight offset twin flare on high stages
            if (w.stage >= 6) {
              launchSeaFlare(w, t.x + 28, t.y - 16, ctx);
            }
          }
          t.attackTimer = t.kind === 'galleon' ? 3.5 : 4.2;
        }
      } else {
        t.attackTimer -= dt;
        if (t.attackTimer <= 0) {
          t.telegraphTotal = resolveTelegraphSec(t.kind === 'galleon' ? 0.95 : 0.88, 'brisk-arcade');
          t.telegraphSec = t.telegraphTotal;
          ctx.emit({ kind: 'flareTelegraph', x: t.x, y: t.y });
        }
      }
    }
  }
}

function bossLanternWorldPos(t: TargetEntity, idx: 0 | 1 | 2): { readonly x: number; readonly y: number } {
  const offsets: readonly (readonly [number, number])[] = [
    [-46, 2],
    [0, -14],
    [46, 2],
  ];
  const off = offsets[idx]!;
  return { x: t.x + off[0], y: t.y + off[1] };
}

function addHaul(w: DriftingWorld, rawPoints: number): number {
  const mult = 1 + Math.min(3.0, w.combo * 0.25);
  const pts = Math.round(rawPoints * mult);
  w.unbankedHaul += pts;
  w.score = w.bankedScore + w.unbankedHaul;
  return pts;
}

function bankLoot(
  w: DriftingWorld,
  bx: number,
  by: number,
  bonus: number,
  restoreWard: boolean,
  ctx: SimTickContext<VoyagerEvent>,
  emitEvent = true,
): number {
  const totalBanked = w.unbankedHaul + bonus;
  w.bankedScore += totalBanked;
  w.unbankedHaul = 0;
  w.score = w.bankedScore;
  w.lastBankPulse = 1;
  let restored = false;
  if (restoreWard && w.archer.wards < MAX_WARDS) {
    w.archer.wards += 1;
    restored = true;
  }
  if (emitEvent) {
    ctx.emit({ kind: 'bank', x: bx, y: by, amount: totalBanked, restoredWard: restored });
  }
  return totalBanked;
}

function updateArrowsAndCollisions(w: DriftingWorld, dt: number, ctx: SimTickContext<VoyagerEvent>): void {
  const subSteps = 2;
  const subDt = dt / subSteps;

  for (let i = 0; i < w.arrows.length; i++) {
    const ar = w.arrows[i];
    if (!ar || !ar.active) continue;
    ar.age += dt;

    for (let s = 0; s < subSteps && ar.active; s++) {
      const nextVel = stepBallisticVelocity(ar.vx, ar.vy, w.wind.current, subDt);
      ar.vx = nextVel.vx;
      ar.vy = nextVel.vy;
      ar.x += ar.vx * subDt;
      ar.y += ar.vy * subDt;
      ar.angle = Math.atan2(ar.vy, ar.vx);

      // 1. Mid-air Sea-Flare Intercept check (generous 1.35x player-favoring radius)
      for (let f = 0; f < w.flares.length; f++) {
        const fl = w.flares[f];
        if (!fl || !fl.active) continue;
        const dist = Math.hypot(ar.x - fl.x, ar.y - fl.y);
        if (dist <= fl.radius + 22) {
          fl.active = false;
          w.combo += 1;
          if (w.combo > w.maxCombo) w.maxCombo = w.combo;
          w.shotsHit += 1;
          const pts = addHaul(w, 160);
          ctx.emit({ kind: 'intercept', x: fl.x, y: fl.y, points: pts });
          // Arrow pierces through flare cleanly!
        }
      }

      // 2. Target collisions (1.12x player-favoring hitbox)
      for (let tIdx = 0; tIdx < w.targets.length && ar.active; tIdx++) {
        const t = w.targets[tIdx];
        if (!t || !t.alive) continue;

        // Special multi-weakpoint Boss Brigantine hit check
        if (t.kind === 'galleon') {
          let hitLantern = false;
          for (const li of [0, 1, 2] as const) {
            if (!t.bossLanterns[li]) continue;
            const lp = bossLanternWorldPos(t, li);
            const d = Math.hypot(ar.x - lp.x, ar.y - lp.y);
            if (d <= 28) {
              t.bossLanterns[li] = false;
              t.hp = Math.max(0, t.hp - 1);
              t.flashSec = 0.2;
              w.combo += 1;
              if (w.combo > w.maxCombo) w.maxCombo = w.combo;
              w.bullseyes += 1;
              w.shotsHit += 1;
              const pts = addHaul(w, t.hp === 0 ? 500 : 240);
              ar.active = false;
              hitLantern = true;
              if (t.hp <= 0) t.alive = false;
              ctx.emit({ kind: 'bullseye', x: lp.x, y: lp.y, points: pts, combo: w.combo, targetId: t.id });
              break;
            }
          }
          if (hitLantern) continue;
          // Hull body hit (damages nearest active lantern for generous readability)
          const hullDist = Math.hypot((ar.x - t.x) * 0.72, ar.y - t.y);
          if (hullDist <= 56) {
            const nextLit = t.bossLanterns.findIndex((lit) => lit);
            if (nextLit >= 0) {
              t.bossLanterns[nextLit as 0 | 1 | 2] = false;
            }
            t.hp = Math.max(0, t.hp - 1);
            t.flashSec = 0.18;
            w.combo += 1;
            if (w.combo > w.maxCombo) w.maxCombo = w.combo;
            w.shotsHit += 1;
            const pts = addHaul(w, t.hp === 0 ? 420 : 180);
            ar.active = false;
            if (t.hp <= 0) t.alive = false;
            ctx.emit({ kind: 'hit', x: ar.x, y: ar.y, points: pts, combo: w.combo, targetId: t.id, ring: 'inner' });
          }
          continue;
        }

        const hitRadius = t.radius * 1.12;
        const dist = Math.hypot(ar.x - t.x, ar.y - t.y);
        if (dist > hitRadius) continue;

        // Golden Harbor Extraction Bell: Banks unbanked haul!
        if (t.kind === 'bell') {
          if (t.ringCooldown <= 0) {
            t.ringCooldown = 1.6;
            t.flashSec = 0.3;
            w.shotsHit += 1;
            bankLoot(w, t.x, t.y, t.points, w.unbankedHaul >= 250, ctx);
            // Elastic celebratory bounce off the brass bell!
            ar.vx = -ar.vx * 0.45;
            ar.vy = -Math.abs(ar.vy) * 0.55 - 110;
            ar.bounces += 1;
            if (ar.bounces >= 2) ar.active = false;
          }
          continue;
        }

        // Closed Gale-Vane iron shutter -> Elastic bouncy ricochet (`elastic-bouncy`)!
        if (t.kind === 'vane' && t.shutterClosed && ar.bounces < 2) {
          ar.vx = -ar.vx * 0.62;
          ar.vy = -Math.abs(ar.vy) * 0.68 - 135;
          ar.x += Math.sign(ar.vx) * 14;
          ar.bounces += 1;
          t.flashSec = 0.15;
          ctx.emit({ kind: 'ricochet', x: ar.x, y: ar.y });
          continue;
        }

        // Clean hit on combat target!
        const isBullseye = dist <= t.radius * 0.48;
        const ring: 'inner' | 'outer' = dist <= t.radius * 0.82 ? 'inner' : 'outer';
        const dmg = isBullseye || ar.powered ? 2 : 1;
        t.hp = Math.max(0, t.hp - dmg);
        t.flashSec = 0.18;
        if (t.hp <= 0) {
          t.alive = false;
        }

        w.combo += 1;
        if (w.combo > w.maxCombo) w.maxCombo = w.combo;
        w.shotsHit += 1;
        const ringBonus = isBullseye ? 1.55 : ring === 'inner' ? 1.15 : 0.9;
        const bounceBonus = ar.bounces > 0 ? 1.5 : 1.0;
        const pts = addHaul(w, Math.round(t.points * ringBonus * bounceBonus));

        ar.active = false;
        if (isBullseye) {
          w.bullseyes += 1;
          ctx.emit({ kind: 'bullseye', x: t.x, y: t.y, points: pts, combo: w.combo, targetId: t.id });
        } else {
          ctx.emit({ kind: 'hit', x: ar.x, y: ar.y, points: pts, combo: w.combo, targetId: t.id, ring });
        }
      }

      // 3. Water splash or out-of-bounds cleanup
      if (ar.active && ar.y >= WATERLINE_Y + 12) {
        ar.active = false;
        w.combo = 0;
        ctx.emit({ kind: 'splash', x: ar.x, y: WATERLINE_Y + 8 });
      } else if (ar.active && (ar.x > WORLD_W + 60 || ar.x < -60 || ar.y > WORLD_H + 40 || ar.age > 4.2)) {
        ar.active = false;
        w.combo = 0;
      }
    }

    if (ar.active) {
      ar.trail.push({ x: ar.x, y: ar.y });
      if (ar.trail.length > 14) ar.trail.shift();
    }
  }

  w.arrows = w.arrows.filter((a) => a.active);
}

function updateFlares(w: DriftingWorld, dt: number, ctx: SimTickContext<VoyagerEvent>): void {
  const timeScale = w.archer.focusActive ? 0.58 : 1.0;
  const effDt = dt * timeScale;
  const archerCenterX = w.archer.x;
  const archerCenterY = w.archer.y - 40;
  const playerHurtRadius = 22; // 0.78x forgiving hurtbox

  for (let i = 0; i < w.flares.length; i++) {
    const fl = w.flares[i];
    if (!fl || !fl.active) continue;
    fl.age += effDt;
    fl.vy += GRAVITY * 0.52 * effDt;
    fl.x += fl.vx * effDt;
    fl.y += fl.vy * effDt;

    const dist = Math.hypot(fl.x - archerCenterX, fl.y - archerCenterY);
    if (dist <= fl.radius + playerHurtRadius) {
      fl.active = false;
      if (w.archer.invulnSec <= 0) {
        // Extraction lose-loot penalty: drop 50% of unbanked haul!
        const lostLoot = Math.floor(w.unbankedHaul * 0.5);
        w.unbankedHaul -= lostLoot;
        w.score = w.bankedScore + w.unbankedHaul;
        w.combo = 0;
        w.archer.invulnSec = 1.25;

        const nextWards = Math.max(0, w.archer.wards - 1);
        w.archer.wards = ctx.godMode ? Math.max(1, nextWards) : nextWards;
        ctx.emit({
          kind: 'playerHit',
          x: archerCenterX,
          y: archerCenterY,
          lostLoot,
          wardsLeft: w.archer.wards,
        });
        if (w.archer.wards <= 0) {
          w.outcome = 'gameover';
          ctx.emit({ kind: 'gameover', finalScore: w.score });
        }
      }
      continue;
    }

    if (fl.y >= WATERLINE_Y + 24 || fl.x < -40 || fl.age > 5) {
      fl.active = false;
      ctx.emit({ kind: 'splash', x: fl.x, y: WATERLINE_Y + 6 });
    }
  }
  w.flares = w.flares.filter((f) => f.active);
}

export function stepDriftingWorld(
  w: DriftingWorld,
  input: InputSnapshot<VoyagerAction>,
  ctx: SimTickContext<VoyagerEvent>,
): void {
  const dt = ctx.dt;
  w.tick = ctx.tick;
  w.time += dt;

  if (w.galleryMode) {
    // Gentle showcase animation in ?scene=gallery
    w.archer.stepFrame = Math.floor(w.time * 6) % 2;
    w.wind.current = Math.sin(w.time * 1.1) * 95;
    return;
  }

  if (w.outcome !== 'playing') return;

  w.stageTime += dt;
  if (w.stageBannerSec > 0) w.stageBannerSec = Math.max(0, w.stageBannerSec - dt);
  if (w.lastBankPulse > 0) w.lastBankPulse = Math.max(0, w.lastBankPulse - dt * 1.8);
  w.archer.stepFrame = Math.floor(w.time * 12) % 2;

  updateWind(w, dt, ctx);
  updateArcherAndBow(w, input, dt, ctx);
  updateTargets(w, dt, ctx);
  updateArrowsAndCollisions(w, dt, ctx);
  updateFlares(w, dt, ctx);

  // Check if all combat targets (everything except the permanent Extraction Bell) are cleared
  const remainingCombat = w.targets.filter((t) => t.alive && t.kind !== 'bell').length;
  if (remainingCombat === 0 && w.stageTransitionSec <= 0) {
    const def = getStageDefinition(w.stage);
    const { medal, bonus } = evaluateSpeedMedal(w.stageTime, def.parSec);
    w.lastMedal = medal;
    w.medalsEarned += 1;
    // Auto-extract unbanked haul cleanly into the single stageClear celebration popup
    const totalExtracted = bankLoot(w, WORLD_W * 0.5, 240, bonus, false, ctx, false);
    ctx.emit({ kind: 'stageClear', stage: w.stage, medal, bonus: totalExtracted });
    w.stageTransitionSec = 1.35;
  }

  if (w.stageTransitionSec > 0) {
    w.stageTransitionSec = Math.max(0, w.stageTransitionSec - dt);
    if (w.stageTransitionSec === 0) {
      const nextStage = w.stage + 1;
      spawnStageTargets(w, nextStage, ctx.rng);
      if (w.bossActive) {
        ctx.emit({ kind: 'bossReveal', stage: nextStage });
      }
    }
  }
}

export function inspectDriftingWorld(w: DriftingWorld): WorldInspection {
  const entities: InspectedEntity[] = [
    {
      id: 'archer-voyager',
      tag: 'player',
      x: +w.archer.x.toFixed(1),
      y: +(w.archer.y - 44).toFixed(1),
      vx: +w.archer.vx.toFixed(1),
      vy: 0,
      w: ARCHER_W,
      h: ARCHER_H,
      hp: w.archer.wards,
      maxHp: MAX_WARDS,
      active: w.outcome === 'playing',
    },
  ];

  for (const t of w.targets) {
    if (!t.alive) continue;
    const tag = t.kind === 'bell' ? 'goal' : t.kind === 'corsair' || t.kind === 'galleon' ? 'enemy' : 'prop';
    entities.push({
      id: t.id,
      tag,
      x: +t.x.toFixed(1),
      y: +t.y.toFixed(1),
      vx: +t.vx.toFixed(1),
      vy: +t.vy.toFixed(1),
      w: t.w,
      h: t.h,
      radius: t.radius,
      hp: t.hp,
      maxHp: t.maxHp,
      active: true,
    });
  }

  for (const ar of w.arrows) {
    if (!ar.active) continue;
    entities.push({
      id: ar.id,
      tag: 'projectile',
      x: +ar.x.toFixed(1),
      y: +ar.y.toFixed(1),
      vx: +ar.vx.toFixed(1),
      vy: +ar.vy.toFixed(1),
      radius: 8,
      active: true,
    });
  }

  for (const fl of w.flares) {
    if (!fl.active) continue;
    entities.push({
      id: fl.id,
      tag: 'hazard',
      x: +fl.x.toFixed(1),
      y: +fl.y.toFixed(1),
      vx: +fl.vx.toFixed(1),
      vy: +fl.vy.toFixed(1),
      radius: fl.radius,
      active: true,
    });
  }

  return {
    score: w.score,
    wave: w.stage,
    level: w.stageName,
    objective: w.bossActive ? 'Snipe all 3 Ghost Brigantine lanterns' : 'Clear coastal targets & ring the Harbor Bell to bank haul',
    outcome: w.outcome,
    bounds: { minX: 0, maxX: WORLD_W, minY: 0, maxY: WORLD_H, plane: 'xy' },
    hud: {
      stage: w.stage,
      banked: w.bankedScore,
      haul: w.unbankedHaul,
      combo: w.combo,
      wards: w.archer.wards,
      wind: Math.round(w.wind.current),
      medal: w.lastMedal,
    },
    entities,
    extra: {
      bullseyes: w.bullseyes,
      shotsFired: w.shotsFired,
      shotsHit: w.shotsHit,
      medalsEarned: w.medalsEarned,
      bossActive: w.bossActive,
      stageTime: +w.stageTime.toFixed(2),
    },
  };
}
