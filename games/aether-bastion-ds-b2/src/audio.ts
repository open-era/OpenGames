import type { AudioDirectorInterface } from '@engine';
import type { AetherEvent, AetherWorld } from './sim/types.ts';

/** Layered WebAudio scoring: punchy synth SFX + adaptive synthwave-pulse music. */
export function scoreAetherAudio(events: readonly AetherEvent[], audio: AudioDirectorInterface, world: AetherWorld): void {
  const danger = world.hero.hp < world.hero.maxHp * 0.5 || world.core.hp < world.core.maxHp * 0.45 ? 1 : 0.45;
  const boss = world.enemies.some((e) => e.kind === 'boss');
  audio.setMusic?.({
    mood: 'synthwave-pulse',
    intensity: Math.min(1, 0.32 + danger * 0.32 + (boss ? 0.22 : 0) + Math.min(0.16, world.wave * 0.02)),
    active: world.outcome === 'playing' && world.galleryFocus === null,
  });

  for (const ev of events) {
    switch (ev.kind) {
      case 'shoot':
        audio.sfx('shoot', { pitch: 1.45, volume: 0.34, rateLimitMs: 70 });
        audio.playTone?.(880, { duration: 0.05, wave: 'triangle', volume: 0.05 });
        break;
      case 'slash':
        audio.sfx('swordClash', { pitch: 1.22, volume: 0.62, rateLimitMs: 40 });
        audio.playTone?.(420, { duration: 0.12, wave: 'sawtooth', volume: 0.1 });
        audio.playTone?.(880, { duration: 0.1, wave: 'triangle', volume: 0.08 });
        break;
      case 'hit':
        if (ev.lethal) break;
        audio.sfx('hit', { pitch: ev.heavy ? 0.82 : 1.12, volume: ev.heavy ? 0.7 : 0.45, rateLimitMs: 45 });
        break;
      case 'kill':
        audio.sfx('explosion', {
          pitch: ev.boss ? 0.62 : 1.05 + (ev.enemyKind === 'wisp' ? 0.25 : 0),
          volume: ev.boss ? 0.95 : 0.6,
          rateLimitMs: 55,
        });
        if (ev.boss) {
          audio.playChord?.([220, 330, 440, 660], { duration: 0.9, wave: 'sawtooth', volume: 0.14 });
        }
        break;
      case 'dash':
        audio.sfx('dash', { pitch: 1.15, volume: 0.6, rateLimitMs: 90 });
        audio.playTone?.(1320, { duration: 0.16, wave: 'sine', volume: 0.07 });
        break;
      case 'overdrive':
        audio.sfx('powerup', { pitch: 0.9, volume: 0.75 });
        audio.sfx('alarm', { pitch: 1.25, volume: 0.5 });
        audio.playChord?.([330, 495, 660], { duration: 0.3, wave: 'sawtooth', volume: 0.11 });
        break;
      case 'shield-on':
        audio.sfx('chime', { pitch: 1.05, volume: 0.55 });
        break;
      case 'shield-block':
        audio.sfx('hit', { pitch: 1.55, volume: 0.45, rateLimitMs: 70 });
        break;
      case 'shield-zap':
        audio.sfx('laser', { pitch: 1.3, volume: 0.35, rateLimitMs: 90 });
        break;
      case 'pickup':
        audio.sfx('coin', { pitch: ev.pickupKind === 'mote' ? 1.1 : ev.pickupKind === 'heal' ? 0.82 : 0.92, volume: 0.5, rateLimitMs: 45 });
        if (ev.pickupKind === 'heal') audio.sfx('chime', { pitch: 0.95, volume: 0.45 });
        if (ev.pickupKind === 'surge') audio.sfx('powerup', { pitch: 1.3, volume: 0.5 });
        break;
      case 'heal':
        audio.playTone?.(660, { duration: 0.18, wave: 'sine', volume: 0.06 });
        break;
      case 'lightning-impact':
        audio.sfx('explosion', { pitch: 1.35, volume: 0.6, rateLimitMs: 60 });
        audio.playTone?.(140, { duration: 0.25, wave: 'sawtooth', volume: 0.12 });
        break;
      case 'explode':
        audio.sfx('explosion', { pitch: ev.hazardKind === 'nova' ? 0.85 : 0.95, volume: 0.62, rateLimitMs: 90 });
        break;
      case 'enemy-shoot':
        audio.sfx('laser', { pitch: ev.boss ? 0.72 : 0.9, volume: ev.boss ? 0.55 : 0.34, rateLimitMs: 80 });
        break;
      case 'portal':
        audio.sfx('dash', { pitch: 0.7, volume: 0.32, rateLimitMs: 120 });
        break;
      case 'hero-hurt':
        audio.sfx('alarm', { pitch: 1.1, volume: 0.55 });
        audio.playTone?.(196, { duration: 0.2, wave: 'square', volume: 0.09 });
        break;
      case 'core-hurt':
        audio.sfx('alarm', { pitch: 0.85, volume: 0.4, rateLimitMs: 220 });
        break;
      case 'wave':
        audio.sfx('chime', { pitch: ev.boss ? 0.7 : 1.1, volume: 0.5 });
        if (ev.boss) audio.playChord?.([196, 277, 392], { duration: 0.55, wave: 'sawtooth', volume: 0.12 });
        break;
      case 'victory':
        audio.sfx('victory', { volume: 0.9 });
        audio.playChord?.([523, 659, 784, 1047], { duration: 0.9, wave: 'triangle', volume: 0.16 });
        break;
      case 'gameover':
        audio.sfx('gameover', { volume: 0.85 });
        audio.playChord?.([220, 185, 147], { duration: 0.9, wave: 'sawtooth', volume: 0.14 });
        break;
      default:
        break;
    }
  }
}
