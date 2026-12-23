import type { AudioDirectorInterface } from '@engine';
import { WORLD_W } from './content/catalog';
import type { SimEvent, WorldState } from './sim/types';

function panFromX(x: number): number {
  return Math.max(-0.85, Math.min(0.85, ((x / WORLD_W) - 0.5) * 1.6));
}

export function onAudio(
  events: readonly SimEvent[],
  audio: AudioDirectorInterface,
  world: WorldState,
): void {
  const hasBoss = world.enemies.some((e) => e.kind === 'warden');
  const danger = Math.min(1, (world.enemies.length / 10) * 0.65 + (hasBoss ? 0.35 : 0) + (world.wave - 1) * 0.03);
  audio.setMusic({
    mood: 'synthwave-pulse',
    intensity: 0.34 + danger * 0.64,
    active: world.outcome === 'playing' && world.scene !== 'gallery',
  });

  for (const ev of events) {
    switch (ev.type) {
      case 'muzzle':
        audio.sfx('shoot', { pitch: 1.08 + (world.combo % 4) * 0.03, volume: 0.42, pan: panFromX(ev.x), rateLimitMs: 70 });
        break;
      case 'slash':
        audio.sfx('swordClash', { pitch: 0.96, volume: 0.72, pan: panFromX(ev.x), rateLimitMs: 120 });
        audio.playTone?.(290, { duration: 0.11, volume: 0.22, pan: panFromX(ev.x) });
        break;
      case 'hit':
        audio.sfx('hit', {
          pitch: ev.crit ? 1.28 : 1.02,
          volume: ev.crit ? 0.55 : 0.38,
          pan: panFromX(ev.x),
          rateLimitMs: 65,
        });
        break;
      case 'kill':
        audio.sfx(ev.kind === 'warden' ? 'explosion' : 'laser', {
          pitch: ev.kind === 'warden' ? 0.72 : 1.15,
          volume: ev.kind === 'warden' ? 0.85 : 0.48,
          pan: panFromX(ev.x),
          rateLimitMs: 80,
        });
        if (ev.kind === 'warden') {
          audio.playChord?.([220, 330, 440, 660], { duration: 0.36, volume: 0.32 });
        }
        break;
      case 'explosion':
        audio.sfx('explosion', { pitch: ev.isBoss ? 0.78 : 1.0, volume: 0.58, pan: panFromX(ev.x), rateLimitMs: 90 });
        break;
      case 'dash':
        audio.sfx('dash', { pitch: 1.12, volume: 0.65, pan: panFromX(ev.x), rateLimitMs: 120 });
        break;
      case 'telegraph':
        audio.sfx('alarm', { pitch: ev.kind === 'boss_ring' ? 0.85 : 1.1, volume: 0.34, pan: panFromX(ev.x), rateLimitMs: 220 });
        break;
      case 'pickup_shard':
        audio.sfx('coin', { pitch: 1.05 + Math.min(0.4, world.combo * 0.025), volume: 0.52, pan: panFromX(ev.x), rateLimitMs: 65 });
        break;
      case 'pickup_mend':
        audio.sfx('chime', { pitch: 1.1, volume: 0.65, pan: panFromX(ev.x), rateLimitMs: 160 });
        audio.playChord?.([523.25, 659.25, 783.99], { duration: 0.24, volume: 0.24 });
        break;
      case 'overdrive_lightning':
        audio.sfx('powerup', { pitch: 1.0 + ev.index * 0.12, volume: 0.72, pan: panFromX(ev.x), rateLimitMs: 90 });
        audio.playTone?.(680 + ev.index * 110, { duration: 0.14, volume: 0.24, pan: panFromX(ev.x) });
        break;
      case 'shield_on':
        audio.playChord?.([392, 523.25, 783.99], { duration: 0.28, volume: 0.28 });
        break;
      case 'player_hurt':
      case 'core_hurt':
        audio.sfx('hit', { pitch: 0.65, volume: 0.72, pan: panFromX(ev.x), rateLimitMs: 140 });
        break;
      case 'wave_start':
        audio.sfx(ev.hasBoss ? 'alarm' : 'chime', { pitch: ev.hasBoss ? 0.78 : 1.0, volume: 0.68 });
        audio.playChord?.(ev.hasBoss ? [196, 233.08, 293.66] : [440, 554.37, 659.25], {
          duration: 0.34,
          volume: 0.26,
        });
        break;
      case 'gameover':
        audio.sfx('gameover', { volume: 0.78 });
        break;
      default:
        break;
    }
  }
}
