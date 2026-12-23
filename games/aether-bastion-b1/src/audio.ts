import { clamp, type AudioDirectorInterface } from '@engine';
import { CORE_X } from './content/waves.ts';
import type { BastionEvent, BastionWorld } from './sim/types.ts';

function spatialPan(x: number): number {
  return clamp((x - CORE_X) / 500, -0.82, 0.82);
}

/**
 * Layered WebAudio choreography with spatial panning, combo pitch ladders,
 * rate-limited anti-clip protection, and dynamic synthwave-pulse adaptive music.
 */
export function handleBastionAudio(
  events: readonly BastionEvent[],
  audio: AudioDirectorInterface,
  world: BastionWorld,
): void {
  if (world.galleryFocus !== null) return;

  const comboStep = 1 + (world.player.combo % 8) * 0.032;

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev) continue;

    if (ev.kind === 'boltFire') {
      const pan = spatialPan(ev.x);
      audio.sfx(ev.crit ? 'laser' : 'shoot', {
        pitch: (ev.crit ? 1.18 : 0.96) * comboStep,
        volume: ev.crit ? 0.52 : 0.36,
        pan,
        rateLimitMs: 65,
      });
    } else if (ev.kind === 'bladeSlash') {
      const pan = spatialPan(ev.x);
      audio.sfx('swordClash', {
        pitch: ev.hitCount > 0 ? 1.15 : 0.92,
        volume: 0.62,
        pan,
        rateLimitMs: 85,
      });
      audio.playTone?.(ev.hitCount > 0 ? 440 : 310, {
        wave: 'sawtooth',
        duration: 0.11,
        attack: 0.005,
        release: 0.09,
        volume: 0.22,
        pan,
      });
    } else if (ev.kind === 'hit') {
      const pan = spatialPan(ev.x);
      audio.sfx('hit', {
        pitch: ev.tier === 'crit' ? 1.38 : ev.shielded ? 0.68 : 1.04,
        volume: ev.tier === 'crit' ? 0.62 : 0.42,
        pan,
        rateLimitMs: 55,
      });
      if (ev.tier === 'crit') {
        audio.playTone?.(880 * comboStep, {
          wave: 'triangle',
          duration: 0.09,
          volume: 0.24,
          pan,
        });
      }
    } else if (ev.kind === 'enemyDeath') {
      const pan = spatialPan(ev.x);
      audio.sfx('explosion', {
        pitch: ev.boss ? 0.62 : ev.enemyKind === 'brute' ? 0.8 : 1.08,
        volume: ev.boss ? 0.88 : 0.56,
        pan,
        rateLimitMs: 70,
      });
      if (ev.boss) {
        audio.playChord?.([220, 277.18, 329.63, 440], {
          wave: 'sawtooth',
          duration: 0.55,
          volume: 0.32,
          pan,
        });
      }
    } else if (ev.kind === 'dash') {
      audio.sfx('dash', {
        pitch: 1.08,
        volume: 0.55,
        pan: spatialPan(ev.x),
        rateLimitMs: 90,
      });
    } else if (ev.kind === 'telegraphStart') {
      audio.sfx('alarm', {
        pitch: ev.enemyKind === 'warden' ? 0.78 : ev.enemyKind === 'brute' ? 0.92 : 1.18,
        volume: ev.enemyKind === 'warden' ? 0.5 : 0.34,
        pan: spatialPan(ev.x),
        rateLimitMs: 110,
      });
    } else if (ev.kind === 'pickupShard') {
      audio.sfx('coin', {
        pitch: 0.94 + Math.min(0.45, ev.combo * 0.03),
        volume: 0.44,
        pan: spatialPan(ev.x),
        rateLimitMs: 55,
      });
    } else if (ev.kind === 'pickupHeal') {
      audio.sfx('chime', { pitch: 1.12, volume: 0.6, pan: spatialPan(ev.x) });
      audio.playChord?.([523.25, 659.25, 783.99], {
        wave: 'sine',
        duration: 0.32,
        volume: 0.26,
        pan: spatialPan(ev.x),
      });
    } else if (ev.kind === 'overdriveCast') {
      audio.sfx('powerup', { pitch: 1.05, volume: 0.78, pan: 0 });
      audio.sfx('explosion', { pitch: 0.72, volume: 0.64, pan: 0 });
      audio.playChord?.([293.66, 440, 587.33, 880], {
        wave: 'triangle',
        duration: 0.48,
        volume: 0.3,
      });
    } else if (ev.kind === 'playerHurt') {
      audio.sfx('hit', { pitch: 0.58, volume: 0.78, pan: spatialPan(ev.x) });
      if (ev.remainingHp <= 0) audio.sfx('gameover', { volume: 0.8 });
    } else if (ev.kind === 'coreHurt') {
      audio.sfx('alarm', { pitch: 0.68, volume: 0.66, pan: 0, rateLimitMs: 160 });
      if (ev.remainingHp <= 0) audio.sfx('gameover', { volume: 0.8 });
    } else if (ev.kind === 'waveBanner') {
      audio.sfx(ev.bossWave ? 'alarm' : 'powerup', {
        pitch: ev.bossWave ? 0.72 : 1.14,
        volume: 0.62,
      });
    }
  }

  // Dynamic adaptive music intensity scaling with threat density and Storm Warden boss presence
  const danger = clamp(
    world.enemies.length / 10 + (world.bossActiveId ? 0.45 : 0) + (world.core.hp < 50 ? 0.25 : 0),
    0,
    1,
  );
  audio.setMusic({
    mood: 'synthwave-pulse',
    timbre: 'synth-arp',
    bpm: world.bossActiveId ? 136 : 124,
    intensity: 0.35 + danger * 0.65,
    active: world.outcome === 'playing',
  });
}
