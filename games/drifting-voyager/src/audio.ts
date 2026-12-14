/**
 * Layered 8-bit chiptune & retro-bitcrushed foley choreography for Drifting Voyager.
 * Honors `chiptune-8bit`, `cozy-chiptune`, `retro-mono-crunch`, and `retro-bitcrushed`.
 */

import {
  clamp,
  getAudioStyleRecipe,
  getRuntimeProceduralAudioFoley,
  getRuntimeSoundMix,
  type AudioDirectorInterface,
} from '@engine';
import { recordVoyagerRun } from './persistence.ts';
import { WORLD_W, type DriftingWorld, type VoyagerEvent } from './sim/types.ts';

function panForX(x: number): number {
  // Retro mono crunch leans centered while preserving subtle directional awareness
  return clamp(((x / WORLD_W) * 2 - 1) * 0.38, -0.5, 0.5);
}

export function playVoyagerAudio(
  events: readonly VoyagerEvent[],
  audio: AudioDirectorInterface,
  world: DriftingWorld,
): void {
  const recipe = getAudioStyleRecipe('chiptune-8bit');
  const mix = getRuntimeSoundMix('retro-mono-crunch');
  const foley = getRuntimeProceduralAudioFoley('retro-bitcrushed');
  const scale = recipe.scaleHz;
  const pitchMul = foley.pitchScale;
  const sfxVol = mix.sfxVolume;
  const danger = clamp(world.flares.length * 0.35 + (world.bossActive ? 0.32 : 0) + (world.stage - 1) * 0.08, 0, 1);

  audio.setMusic({
    mood: 'cozy-chiptune',
    timbre: 'fm-16bit',
    bpmScale: 1 + danger * 0.14,
    intensity: clamp(0.38 + danger * 0.56, 0.32, 0.94) * mix.musicVolume,
    active: world.outcome === 'playing' && !world.galleryMode,
  });

  for (const ev of events) {
    switch (ev.kind) {
      case 'drawStart':
        audio.sfx('woodTap', { pitch: 0.88 * pitchMul, volume: 0.42 * sfxVol, rateLimitMs: 80 });
        break;
      case 'shoot':
        audio.sfx('shoot', {
          pitch: (0.95 + ev.power * 0.25 + (ev.focused ? 0.12 : 0)) * pitchMul,
          volume: 0.72 * sfxVol,
          pan: -0.25,
          rateLimitMs: 55,
        });
        break;
      case 'bullseye': {
        const note = scale[(ev.combo + 2) % scale.length] ?? 523.25;
        audio.sfx('coin', {
          pitch: (1.0 + Math.min(0.45, ev.combo * 0.045)) * pitchMul,
          volume: 0.85 * sfxVol,
          pan: panForX(ev.x),
          rateLimitMs: 50,
        });
        audio.playChord?.([note, note * 1.25, note * 1.5], { wave: 'square', duration: 0.22, volume: 0.13 * sfxVol });
        break;
      }
      case 'hit': {
        const note = scale[ev.combo % scale.length] ?? 392;
        audio.sfx('hit', {
          pitch: (0.96 + (ev.combo % 5) * 0.04) * pitchMul,
          volume: 0.75 * sfxVol,
          pan: panForX(ev.x),
          rateLimitMs: 50,
        });
        audio.playTone?.(note, { wave: 'square', duration: 0.12, volume: 0.11 * sfxVol });
        break;
      }
      case 'ricochet':
        audio.sfx('swordClash', { pitch: 1.22 * pitchMul, volume: 0.72 * sfxVol, pan: panForX(ev.x), rateLimitMs: 65 });
        break;
      case 'splash':
        audio.sfx('splash', { pitch: 0.92 * pitchMul, volume: 0.48 * sfxVol, pan: panForX(ev.x), rateLimitMs: 75 });
        break;
      case 'bank':
        audio.sfx('chime', { pitch: 1.05 * pitchMul, volume: 0.88 * sfxVol, pan: panForX(ev.x), rateLimitMs: 90 });
        audio.playChord?.([523.25, 659.25, 783.99, 1046.5], { wave: 'triangle', duration: 0.34, volume: 0.15 * sfxVol });
        break;
      case 'intercept':
        audio.sfx('powerup', { pitch: 1.12 * pitchMul, volume: 0.82 * sfxVol, pan: panForX(ev.x), rateLimitMs: 60 });
        break;
      case 'windShift':
        audio.sfx('dash', { pitch: 0.76 * pitchMul, volume: 0.52 * sfxVol, rateLimitMs: 220 });
        break;
      case 'flareTelegraph':
        audio.sfx('alarm', { pitch: 1.0 * pitchMul, volume: 0.65 * sfxVol, pan: panForX(ev.x), rateLimitMs: 180 });
        break;
      case 'flareLaunch':
        audio.sfx('explosion', { pitch: 1.15 * pitchMul, volume: 0.58 * sfxVol, pan: panForX(ev.x), rateLimitMs: 120 });
        break;
      case 'playerHit':
        audio.sfx('explosion', { pitch: 0.72 * pitchMul, volume: 0.88 * sfxVol, pan: -0.25, rateLimitMs: 100 });
        break;
      case 'stageClear':
        audio.sfx('victory', { pitch: 1.0, volume: 0.84 * sfxVol, rateLimitMs: 200 });
        recordVoyagerRun(world.score, world.stage, world.lastMedal, world.bullseyes);
        break;
      case 'bossReveal':
        audio.sfx('alarm', { pitch: 0.72 * pitchMul, volume: 0.82 * sfxVol, rateLimitMs: 240 });
        audio.playChord?.([196, 233.08, 293.66], { wave: 'sawtooth', duration: 0.42, volume: 0.14 * sfxVol });
        break;
      case 'gameover':
        audio.sfx('gameover', { pitch: 1.0, volume: 0.85 * sfxVol, rateLimitMs: 300 });
        recordVoyagerRun(world.score, world.stage, world.lastMedal, world.bullseyes);
        break;
    }
  }
}
