import type { AudioDirectorInterface } from '@engine';
import type { AetherWorld, SimEvent } from './sim/types.ts';

/**
 * Layered procedural WebAudio soundscape for Aether Bastion.
 * Uses crisp rate-limited presets + harmonic synth accents while OpenVFX runs with `sound: false`.
 */
export function handleAetherAudio(
  events: readonly SimEvent[],
  audio: AudioDirectorInterface,
  world: AetherWorld,
): void {
  for (const ev of events) {
    if (ev.kind === 'muzzle') {
      audio.sfx('laser', { pitch: 1.25 + (world.combo % 3) * 0.04, volume: 0.34, rateLimitMs: 70 });
    } else if (ev.kind === 'slash') {
      audio.sfx('swordClash', { pitch: ev.crit ? 1.22 : 1.0, volume: 0.62, rateLimitMs: 90 });
      audio.playTone?.(ev.crit ? 660 : 440, { wave: 'sawtooth', duration: 0.09, volume: 0.16, release: 0.07 });
    } else if (ev.kind === 'hit') {
      if (ev.shielded) {
        audio.sfx('woodTap', { pitch: 1.35, volume: 0.42, rateLimitMs: 65 });
      } else {
        audio.sfx('hit', { pitch: ev.crit ? 1.3 : 1.05, volume: ev.heavy ? 0.55 : 0.36, rateLimitMs: 55 });
      }
    } else if (ev.kind === 'kill') {
      audio.sfx('explosion', { pitch: ev.boss ? 0.68 : 1.08, volume: ev.boss ? 0.85 : 0.52, rateLimitMs: 80 });
      if (ev.boss) {
        audio.playChord?.([220, 330, 440, 660], { wave: 'triangle', duration: 0.45, volume: 0.24 });
      }
    } else if (ev.kind === 'dash') {
      audio.sfx('dash', { pitch: 1.15, volume: 0.52, rateLimitMs: 120 });
    } else if (ev.kind === 'telegraph') {
      audio.sfx('alarm', { pitch: ev.enemyKind === 'warden' ? 0.85 : 1.12, volume: 0.26, rateLimitMs: 260 });
    } else if (ev.kind === 'pickup_shard') {
      audio.sfx('coin', { pitch: 1.0 + Math.min(0.45, world.combo * 0.05), volume: 0.46, rateLimitMs: 60 });
    } else if (ev.kind === 'pickup_heal') {
      audio.sfx('chime', { pitch: 1.12, volume: 0.58, rateLimitMs: 140 });
      audio.playChord?.([523.25, 659.25, 783.99], { wave: 'sine', duration: 0.28, volume: 0.18 });
    } else if (ev.kind === 'overdrive') {
      audio.sfx('powerup', { pitch: 0.92, volume: 0.78 });
      audio.playChord?.([261.63, 392.0, 523.25, 783.99], { wave: 'sawtooth', duration: 0.38, volume: 0.22 });
    } else if (ev.kind === 'shield_break') {
      audio.sfx('swordClash', { pitch: 1.45, volume: 0.72, rateLimitMs: 120 });
      audio.playTone?.(980, { wave: 'triangle', duration: 0.14, volume: 0.22 });
    } else if (ev.kind === 'player_hit' || ev.kind === 'core_hit') {
      audio.sfx('hit', { pitch: 0.72, volume: 0.65, rateLimitMs: 140 });
    } else if (ev.kind === 'wave_clear') {
      audio.sfx('victory', { pitch: 1.05, volume: 0.65 });
      audio.playChord?.([329.63, 440, 554.37, 659.25], { wave: 'triangle', duration: 0.4, volume: 0.2 });
    }
  }
}
