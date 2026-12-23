import { clamp, type AudioDirectorInterface } from '@engine';
import { WORLD_W, type BastionEvent, type BastionWorld } from './sim/types.ts';

function panForX(x: number): number {
  return clamp((x - WORLD_W * 0.5) / (WORLD_W * 0.45), -0.82, 0.82);
}

/**
 * Layered WebAudio choreography for Aether Bastion (pitch ladders, spatial panning,
 * anti-clip rate limits, melodic tones, and dynamic danger-scaled synthwave music).
 */
export function handleBastionAudio(
  events: readonly BastionEvent[],
  audio: AudioDirectorInterface,
  world: BastionWorld,
): void {
  const hasBoss = world.enemies.some((e) => e.kind === 'boss');
  const danger = clamp(world.enemies.length / 10 + (hasBoss ? 0.35 : 0), 0.2, 1);

  if (world.galleryFocus === null && world.outcome === 'playing') {
    audio.setMusic({
      mood: 'synthwave-pulse',
      timbre: hasBoss ? 'acid-303-bass' : 'synth-arp',
      bpmScale: hasBoss ? 1.12 : 1.0 + Math.min(0.14, (world.wave - 1) * 0.025),
      intensity: 0.32 + danger * 0.65,
      active: true,
    });
  } else {
    audio.setMusic({ active: false });
  }

  for (const ev of events) {
    if (ev.kind === 'bolt-fire') {
      audio.sfx('laser', {
        pitch: (ev.crit ? 1.24 : 0.96) + (world.combo % 5) * 0.025,
        volume: ev.crit ? 0.42 : 0.3,
        pan: panForX(ev.x),
        rateLimitMs: 65,
      });
    } else if (ev.kind === 'blade-slash') {
      audio.sfx('swordClash', {
        pitch: 1.05 + (world.combo % 4) * 0.04,
        volume: 0.55,
        pan: panForX(ev.x),
        rateLimitMs: 90,
      });
      audio.playTone?.(340, { wave: 'triangle', duration: 0.09, volume: 0.18, pan: panForX(ev.x) });
    } else if (ev.kind === 'enemy-hit') {
      audio.sfx('hit', {
        pitch: ev.blocked ? 1.45 : ev.severity === 'crit' ? 1.28 : 0.92,
        volume: ev.severity === 'crit' ? 0.52 : 0.34,
        pan: panForX(ev.x),
        rateLimitMs: 45,
      });
      if (ev.severity === 'crit') {
        audio.sfx('chime', { pitch: 1.35, volume: 0.32, pan: panForX(ev.x), rateLimitMs: 90 });
      }
    } else if (ev.kind === 'enemy-death') {
      audio.sfx('explosion', {
        pitch: ev.enemyKind === 'boss' ? 0.62 : 1.05,
        volume: ev.enemyKind === 'boss' ? 0.85 : 0.52,
        pan: panForX(ev.x),
        rateLimitMs: 70,
      });
      if (ev.enemyKind === 'boss') {
        audio.playChord?.([220, 330, 440, 659], { wave: 'sawtooth', duration: 0.42, volume: 0.24 });
      }
    } else if (ev.kind === 'player-dash') {
      audio.sfx('dash', { pitch: 1.12, volume: 0.52, pan: panForX(ev.x), rateLimitMs: 120 });
    } else if (ev.kind === 'player-hit') {
      audio.sfx(ev.shielded ? 'chime' : 'hit', {
        pitch: ev.shielded ? 0.85 : 0.65,
        volume: 0.68,
        pan: panForX(ev.x),
        rateLimitMs: 120,
      });
    } else if (ev.kind === 'core-hit') {
      audio.sfx('alarm', { pitch: 0.88, volume: 0.58, rateLimitMs: 260 });
    } else if (ev.kind === 'telegraph-start') {
      audio.sfx('alarm', {
        pitch: ev.isBoss ? 0.72 : 1.16,
        volume: ev.isBoss ? 0.52 : 0.26,
        pan: panForX(ev.x),
        rateLimitMs: 180,
      });
    } else if (ev.kind === 'mortar-blast') {
      audio.sfx('explosion', { pitch: 0.78, volume: 0.6, pan: panForX(ev.x), rateLimitMs: 110 });
    } else if (ev.kind === 'pickup-shard') {
      audio.sfx('coin', {
        pitch: 0.98 + (world.combo % 6) * 0.045,
        volume: 0.42,
        pan: panForX(ev.x),
        rateLimitMs: 55,
      });
    } else if (ev.kind === 'pickup-heal') {
      audio.sfx('powerup', { pitch: 1.12, volume: 0.58, pan: panForX(ev.x), rateLimitMs: 120 });
      audio.playChord?.([523.25, 659.25, 783.99], { wave: 'sine', duration: 0.24, volume: 0.16 });
    } else if (ev.kind === 'overdrive-cast') {
      audio.sfx('powerup', { pitch: 1.32, volume: 0.78, rateLimitMs: 200 });
      audio.sfx('laser', { pitch: 0.68, volume: 0.68, rateLimitMs: 200 });
      audio.playChord?.([261.63, 392.0, 523.25, 783.99], { wave: 'triangle', duration: 0.36, volume: 0.22 });
    } else if (ev.kind === 'wave-start') {
      audio.sfx(ev.isBossWave ? 'alarm' : 'chime', {
        pitch: ev.isBossWave ? 0.68 : 1.08,
        volume: 0.64,
        rateLimitMs: 300,
      });
    } else if (ev.kind === 'gameover') {
      audio.sfx('gameover', { volume: 0.8 });
    }
  }
}
