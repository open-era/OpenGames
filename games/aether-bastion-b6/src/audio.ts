import type { AudioDirectorInterface } from '@engine';
import { WORLD_W } from './content/catalog.ts';
import type { AetherEvent, AetherWorld } from './sim/types.ts';

function panFromX(x: number): number {
  return Math.max(-0.8, Math.min(0.8, ((x / WORLD_W) - 0.5) * 1.4));
}

export function handleBastionAudio(
  events: readonly AetherEvent[],
  audio: AudioDirectorInterface,
  world: AetherWorld,
): void {
  const hasBoss = world.enemies.some((e) => e.kind === 'warden');
  const danger = Math.min(1, world.enemies.length / 8 + (hasBoss ? 0.35 : 0));
  audio.setMusic({
    mood: 'synthwave-pulse',
    intensity: 0.36 + danger * 0.6,
    active: world.outcome === 'playing' && !world.scene.startsWith('gallery'),
  });

  for (const ev of events) {
    switch (ev.type) {
      case 'boltFired':
        audio.sfx('laser', { pitch: 1.18, volume: 0.36, pan: panFromX(ev.x), rateLimitMs: 75 });
        break;
      case 'slash':
        audio.sfx('swordClash', { pitch: ev.hits > 0 ? 1.12 : 0.92, volume: 0.62, pan: panFromX(ev.x), rateLimitMs: 90 });
        audio.playTone?.(ev.hits > 0 ? 520 : 340, { duration: 0.11, wave: 'sawtooth', volume: 0.14, pan: panFromX(ev.x) });
        break;
      case 'dash':
        audio.sfx('dash', { pitch: 1.15, volume: 0.55, pan: panFromX(ev.x), rateLimitMs: 120 });
        break;
      case 'hit':
        audio.sfx('hit', {
          pitch: ev.shielded ? 1.45 : ev.crit ? 1.2 : 0.96,
          volume: ev.shielded ? 0.32 : 0.42,
          pan: panFromX(ev.x),
          rateLimitMs: 65,
        });
        break;
      case 'enemyKilled':
        audio.sfx('explosion', {
          pitch: ev.kind === 'warden' ? 0.65 : ev.kind === 'brute' ? 0.82 : 1.1,
          volume: ev.kind === 'warden' ? 0.85 : 0.55,
          pan: panFromX(ev.x),
          rateLimitMs: 70,
        });
        if (ev.kind === 'warden') {
          audio.playChord?.([220, 277.18, 329.63, 440], { duration: 0.45, wave: 'triangle', volume: 0.24 });
        }
        break;
      case 'pickup':
        if (ev.kind === 'shard') {
          audio.sfx('coin', { pitch: 1.05 + Math.min(0.4, world.combo * 0.03), volume: 0.45, pan: panFromX(ev.x), rateLimitMs: 60 });
        } else {
          audio.sfx('powerup', { pitch: 1.12, volume: 0.6, pan: panFromX(ev.x), rateLimitMs: 120 });
          audio.playChord?.([523.25, 659.25, 783.99], { duration: 0.28, wave: 'sine', volume: 0.18, pan: panFromX(ev.x) });
        }
        break;
      case 'overdrive':
        audio.sfx('powerup', { pitch: 0.9, volume: 0.78, rateLimitMs: 150 });
        audio.sfx('explosion', { pitch: 1.25, volume: 0.65, rateLimitMs: 150 });
        audio.playChord?.([261.63, 392.0, 523.25, 659.25], { duration: 0.42, wave: 'sawtooth', volume: 0.2 });
        break;
      case 'heroHit':
      case 'coreHit':
        audio.sfx('alarm', { pitch: ev.type === 'coreHit' ? 0.78 : 1.0, volume: 0.52, pan: panFromX(ev.x), rateLimitMs: 140 });
        break;
      case 'waveStart':
        audio.sfx(ev.hasBoss ? 'alarm' : 'chime', { pitch: ev.hasBoss ? 0.72 : 1.05, volume: 0.64, rateLimitMs: 200 });
        if (ev.hasBoss) {
          audio.playChord?.([146.83, 174.61, 220], { duration: 0.55, wave: 'sawtooth', volume: 0.22 });
        }
        break;
      case 'gameOver':
        audio.sfx('gameover', { volume: 0.75 });
        break;
      default:
        break;
    }
  }
}
