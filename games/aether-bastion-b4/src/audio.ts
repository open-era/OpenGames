import type { AudioDirectorInterface } from '@engine';
import type { BastionWorld, SimEvent } from './sim/types.ts';

export function handleBastionAudio(
  events: readonly SimEvent[],
  audio: AudioDirectorInterface,
  world: BastionWorld,
): void {
  const playing = world.outcome === 'playing' && world.scene !== 'gallery';
  const danger = Math.min(
    1,
    world.enemies.length * 0.08 +
      (world.enemies.some((e) => e.kind === 'warden') ? 0.35 : 0) +
      (1 - world.core.hp / world.core.maxHp) * 0.45,
  );
  audio.setMusic({
    mood: 'synthwave-pulse',
    intensity: 0.36 + danger * 0.64,
    active: playing,
  });

  if (!playing) return;

  for (const ev of events) {
    switch (ev.type) {
      case 'boltFired':
        audio.sfx('laser', { pitch: 1.18, volume: 0.32, rateLimitMs: 70 });
        break;
      case 'slashSwing':
        audio.sfx('swordClash', { pitch: 1.12, volume: 0.58, rateLimitMs: 110 });
        audio.playTone?.(540, { duration: 0.09, wave: 'triangle', volume: 0.14 });
        break;
      case 'dashStart':
        audio.sfx('dash', { pitch: 1.06, volume: 0.62, rateLimitMs: 150 });
        break;
      case 'overdriveCast':
        audio.sfx('powerup', { pitch: 1.0, volume: 0.78, rateLimitMs: 250 });
        audio.playChord?.([261.6, 329.6, 392.0, 523.2], {
          duration: 0.32,
          wave: 'sawtooth',
          volume: 0.16,
        });
        break;
      case 'enemyHit':
        audio.sfx('hit', {
          pitch: ev.shielded ? 0.72 : ev.crit ? 1.28 : 1.02,
          volume: ev.crit ? 0.48 : 0.32,
          rateLimitMs: 55,
        });
        break;
      case 'enemyKilled':
        audio.sfx('explosion', {
          pitch: ev.isBoss ? 0.62 : 1.08,
          volume: ev.isBoss ? 0.85 : 0.52,
          rateLimitMs: 90,
        });
        break;
      case 'playerHit':
        audio.sfx(ev.shielded ? 'chime' : 'alarm', {
          pitch: ev.shielded ? 1.35 : 0.86,
          volume: 0.6,
          rateLimitMs: 120,
        });
        break;
      case 'coreHit':
        audio.sfx('alarm', { pitch: 0.74, volume: 0.58, rateLimitMs: 180 });
        break;
      case 'hazardExplode':
        audio.sfx('explosion', { pitch: 0.82, volume: 0.54, rateLimitMs: 120 });
        break;
      case 'pickupCollected':
        audio.sfx(ev.kind === 'mend' ? 'powerup' : 'coin', {
          pitch: ev.kind === 'mend' ? 1.15 : 1.22,
          volume: 0.48,
          rateLimitMs: 75,
        });
        break;
      case 'waveStart':
        audio.sfx(ev.hasBoss ? 'alarm' : 'chime', { pitch: ev.hasBoss ? 0.68 : 1.1, volume: 0.68 });
        break;
      case 'waveClear':
        audio.sfx('victory', { pitch: 1.08, volume: 0.66 });
        audio.playChord?.([392.0, 493.9, 587.3], { duration: 0.28, wave: 'triangle', volume: 0.14 });
        break;
      case 'gameOver':
        audio.sfx('gameover', { volume: 0.8 });
        break;
      default:
        break;
    }
  }
}
