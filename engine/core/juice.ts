/**
 * Deterministic visual game-feel ("juice") controller:
 * hitstop, value-noise trauma camera shake, entity flash & squash/stretch, and screen flash.
 * Pure TypeScript — zero DOM or non-deterministic clocks.
 */

import { clamp, lerp } from './math.ts';
import { valueNoise2D } from './rng.ts';
import type { EntityJuiceModifier, JuiceInterface } from './types.ts';

export interface JuiceOptions {
  readonly reducedMotion?: boolean;
  readonly seed?: number;
  readonly maxShakePx?: number;
  readonly maxShakeAngleRad?: number;
  readonly traumaDecayPerSec?: number;
  /** Global intensity multiplier (e.g. from `meta.tone` recipe `juiceScale`, 0 or clamped 0.25–2.0). */
  readonly scale?: number;
  /** Optional hitstop duration multiplier (clamped 0.25–2.0, default 1). */
  readonly hitstopScale?: number;
  /** Maximum single hitstop duration in milliseconds (default 55). */
  readonly maxHitstopMs?: number;
  /** Minimum visual-time cooldown between hitstops in seconds (default 0.28). */
  readonly hitstopCooldownSec?: number;
}

interface EntityModifierState {
  flashColor: number;
  flashRemainingSec: number;
  flashTotalSec: number;
  startScaleX: number;
  startScaleY: number;
  squashRemainingSec: number;
  squashTotalSec: number;
}

const IDENTITY_MODIFIER: EntityJuiceModifier = Object.freeze({
  scaleX: 1,
  scaleY: 1,
  flashColor: 0xffffff,
  flashMix: 0,
});

const ZERO_SHAKE = Object.freeze({ x: 0, y: 0, angle: 0 });
const ZERO_SCREEN_FLASH = Object.freeze({ colorHex: 0x000000, alpha: 0 });

export function createJuice(opts?: JuiceOptions): JuiceInterface {
  let reducedMotion = Boolean(opts?.reducedMotion);
  const seed = (opts?.seed ?? 0x51a7e) >>> 0;
  const rawScale = opts?.scale;
  const scale =
    typeof rawScale === 'number' && Number.isFinite(rawScale)
      ? (rawScale === 0 ? 0 : clamp(rawScale, 0.25, 2.0))
      : 1;
  const rawHitstopScale = opts?.hitstopScale;
  const hitstopScale =
    typeof rawHitstopScale === 'number' && Number.isFinite(rawHitstopScale) ? clamp(rawHitstopScale, 0.25, 2.0) : 1;
  const maxHitstopMs =
    typeof opts?.maxHitstopMs === 'number' && Number.isFinite(opts.maxHitstopMs)
      ? Math.max(0, opts.maxHitstopMs)
      : 55;
  const hitstopCooldownSec =
    typeof opts?.hitstopCooldownSec === 'number' && Number.isFinite(opts.hitstopCooldownSec)
      ? Math.max(0, opts.hitstopCooldownSec)
      : 0.28;
  const maxShakePx = (opts?.maxShakePx ?? 12) * scale;
  const maxShakeAngleRad = (opts?.maxShakeAngleRad ?? 0.035) * scale;
  const traumaDecay = opts?.traumaDecayPerSec ?? 2.6;

  let hitstopRemainingSec = 0;
  let lastHitstopVisualSec = -Infinity;
  let trauma = 0;
  let visualTimeSec = 0;

  let screenColorHex = 0xffffff;
  let screenPeakAlpha = 0;
  let screenRemainingSec = 0;
  let screenTotalSec = 0;

  const entityStates = new Map<string, EntityModifierState>();

  function getOrCreateEntity(entityId: string): EntityModifierState {
    let state = entityStates.get(entityId);
    if (state === undefined) {
      state = {
        flashColor: 0xffffff,
        flashRemainingSec: 0,
        flashTotalSec: 0,
        startScaleX: 1,
        startScaleY: 1,
        squashRemainingSec: 0,
        squashTotalSec: 0,
      };
      entityStates.set(entityId, state);
    }
    return state;
  }

  function hitstop(durationMs: number): void {
    if (!Number.isFinite(durationMs) || durationMs <= 0 || maxHitstopMs <= 0) return;
    if (hitstopCooldownSec > 0 && visualTimeSec - lastHitstopVisualSec < hitstopCooldownSec) {
      return;
    }
    const cappedMs = Math.min(durationMs * hitstopScale, maxHitstopMs);
    const sec = cappedMs / 1000;
    if (sec > hitstopRemainingSec) {
      hitstopRemainingSec = sec;
      lastHitstopVisualSec = visualTimeSec;
    }
  }

  function shake(addedTrauma: number): void {
    if (reducedMotion || !Number.isFinite(addedTrauma) || addedTrauma <= 0) {
      return;
    }
    trauma = clamp(trauma + addedTrauma * (1 - trauma * 0.55), 0, 1);
  }

  function getTrauma(): number {
    return reducedMotion ? 0 : trauma;
  }

  function flash(entityId: string, colorHex = 0xffffff, durationMs = 120): void {
    if (!entityId || !Number.isFinite(durationMs) || durationMs <= 0) return;
    const sec = durationMs / 1000;
    const state = getOrCreateEntity(entityId);
    state.flashColor = colorHex >>> 0;
    state.flashRemainingSec = sec;
    state.flashTotalSec = sec;
  }

  function squash(entityId: string, scaleX: number, scaleY: number, durationMs = 150): void {
    if (!entityId || !Number.isFinite(durationMs) || durationMs <= 0) return;
    const sec = durationMs / 1000;
    const state = getOrCreateEntity(entityId);
    const motionFactor = (reducedMotion ? 0.35 : 1) * scale;
    state.startScaleX = lerp(1, scaleX, motionFactor);
    state.startScaleY = lerp(1, scaleY, motionFactor);
    state.squashRemainingSec = sec;
    state.squashTotalSec = sec;
  }

  function screenFlash(colorHex: number, alpha = 0.6, durationMs = 180): void {
    if (!Number.isFinite(durationMs) || durationMs <= 0) return;
    const maxAllowedAlpha = reducedMotion ? 0.15 : 1;
    screenColorHex = colorHex >>> 0;
    screenPeakAlpha = clamp(alpha, 0, maxAllowedAlpha);
    screenTotalSec = durationMs / 1000;
    screenRemainingSec = screenTotalSec;
  }

  function getEntityModifier(entityId: string): EntityJuiceModifier {
    const state = entityStates.get(entityId);
    if (state === undefined) {
      return IDENTITY_MODIFIER;
    }
    const flashMix =
      state.flashTotalSec > 0 && state.flashRemainingSec > 0
        ? clamp(state.flashRemainingSec / state.flashTotalSec, 0, 1)
        : 0;

    let scaleX = 1;
    let scaleY = 1;
    if (state.squashTotalSec > 0 && state.squashRemainingSec > 0) {
      const t = clamp(state.squashRemainingSec / state.squashTotalSec, 0, 1);
      const ease = t * t;
      scaleX = lerp(1, state.startScaleX, ease);
      scaleY = lerp(1, state.startScaleY, ease);
    }

    return {
      scaleX,
      scaleY,
      flashColor: state.flashColor,
      flashMix,
    };
  }

  function getShakeOffset(): { readonly x: number; readonly y: number; readonly angle: number } {
    if (reducedMotion || trauma <= 0 || scale <= 0) {
      return ZERO_SHAKE;
    }
    const intensity = trauma * trauma;
    const x = maxShakePx * intensity * valueNoise2D(seed, visualTimeSec * 28, 11.3);
    const y = maxShakePx * intensity * valueNoise2D(seed, visualTimeSec * 28, 47.9);
    const angle = maxShakeAngleRad * intensity * valueNoise2D(seed, visualTimeSec * 24, 93.7);
    return { x, y, angle };
  }

  function getScreenFlash(): { readonly colorHex: number; readonly alpha: number } {
    if (screenRemainingSec <= 0 || screenTotalSec <= 0 || screenPeakAlpha <= 0) {
      return ZERO_SCREEN_FLASH;
    }
    const ratio = clamp(screenRemainingSec / screenTotalSec, 0, 1);
    return {
      colorHex: screenColorHex,
      alpha: screenPeakAlpha * ratio,
    };
  }

  function stepVisuals(realDtSec: number): void {
    if (!Number.isFinite(realDtSec) || realDtSec <= 0) return;
    visualTimeSec += realDtSec;
    trauma = Math.max(0, trauma - traumaDecay * realDtSec);

    if (screenRemainingSec > 0) {
      screenRemainingSec = Math.max(0, screenRemainingSec - realDtSec);
    }

    for (const [id, state] of entityStates) {
      if (state.flashRemainingSec > 0) {
        state.flashRemainingSec = Math.max(0, state.flashRemainingSec - realDtSec);
      }
      if (state.squashRemainingSec > 0) {
        state.squashRemainingSec = Math.max(0, state.squashRemainingSec - realDtSec);
      }
      if (state.flashRemainingSec <= 0 && state.squashRemainingSec <= 0) {
        entityStates.delete(id);
      }
    }
  }

  function consumeHitstop(simDtSec: number): boolean {
    if (hitstopRemainingSec <= 0) {
      return false;
    }
    const dt = Number.isFinite(simDtSec) && simDtSec > 0 ? simDtSec : 0;
    hitstopRemainingSec = Math.max(0, hitstopRemainingSec - dt);
    return true;
  }

  function setReducedMotion(reduced: boolean): void {
    reducedMotion = Boolean(reduced);
    if (reducedMotion) {
      trauma = 0;
      if (screenPeakAlpha > 0.15) screenPeakAlpha = 0.15;
    }
  }

  function reset(): void {
    hitstopRemainingSec = 0;
    lastHitstopVisualSec = -Infinity;
    trauma = 0;
    visualTimeSec = 0;
    screenRemainingSec = 0;
    screenTotalSec = 0;
    screenPeakAlpha = 0;
    entityStates.clear();
  }

  return {
    hitstop,
    shake,
    flash,
    squash,
    screenFlash,
    getEntityModifier,
    getShakeOffset,
    getTrauma,
    getScreenFlash,
    stepVisuals,
    consumeHitstop,
    setReducedMotion,
    reset,
  };
}
