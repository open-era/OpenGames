import type { AudioDirectorInterface } from '@engine';
import type { BastionEvent, BastionWorld } from '../sim/types.ts';

/**
 * Layered procedural WebAudio scoring for Aether Bastion.
 * SFX layer: sfx() presets + FM tone sweeps (laser bolts, slash rings, crits, telegraph chimes).
 * Music layer: adaptive synthwave-pulse intensity driven by wave / overdrive / boss state.
 */

interface AudioState {
  lastBossWave: number;
  lastBoltTone: number;
  lastSlashTone: number;
  lastZapTone: number;
  lastEnergy: number;
  intensity: number;
  bossActive: boolean;
  overdriveOn: boolean;
  lastMusicAt: number;
}

export function createBastionAudio(): { onEvents(events: readonly BastionEvent[], audio: AudioDirectorInterface, world: BastionWorld): void; reset(): void } {
  const st: AudioState = {
    lastBossWave: -1,
    lastBoltTone: 0,
    lastSlashTone: 0,
    lastZapTone: 0,
    lastEnergy: 0,
    intensity: 0.55,
    bossActive: false,
    overdriveOn: false,
    lastMusicAt: -10,
  };

  function setIntensity(audio: AudioDirectorInterface, world: BastionWorld, time: number): void {
    const boss = world.enemies.some((e) => e.active && (e.kind === 'warden' || e.kind === 'warden-prime'));
    const od = world.overdriveTimer > 0;
    let target = 0.42 + Math.min(0.3, world.wave * 0.05);
    if (boss) target = 0.92;
    if (od) target = Math.min(1, target + 0.16);
    if (world.hp < world.maxHp * 0.3 || world.coreHp < world.coreMaxHp * 0.3) target = Math.min(1, target + 0.1);
    const changedFlags = boss !== st.bossActive || od !== st.overdriveOn;
    st.bossActive = boss;
    st.overdriveOn = od;
    if (changedFlags || time - st.lastMusicAt > 1.4) {
      st.lastMusicAt = time;
      st.intensity += (target - st.intensity) * (changedFlags ? 0.7 : 0.35);
      audio.setMusic({ intensity: +st.intensity.toFixed(2), active: true });
    }
  }

  function onEvents(events: readonly BastionEvent[], audio: AudioDirectorInterface, world: BastionWorld): void {
    const t = world.time;
    for (const ev of events) {
      switch (ev.kind) {
        case 'bolt': {
          // Sci-fi laser synth: FM sweep via preset + high harmonic ping.
          if (ev.overdrive) audio.sfx('laser', { pitch: 1.32, volume: 0.55, rateLimitMs: 40 });
          else audio.sfx('shoot', { pitch: 1.08 + ((world.frameId * 7) % 5) * 0.035, volume: 0.62, rateLimitMs: 30 });
          if (t - st.lastBoltTone > 0.05) {
            st.lastBoltTone = t;
            audio.playTone?.(ev.overdrive ? 1480 : 1120, { wave: 'triangle', duration: 0.09, volume: ev.overdrive ? 0.1 : 0.075, attack: 0.004, release: 0.07 });
          }
          break;
        }
        case 'slash': {
          audio.sfx('swordClash', { pitch: 1.18, volume: 0.62, rateLimitMs: 60 });
          audio.sfx('dash', { pitch: 1.35, volume: 0.35, rateLimitMs: 60 });
          if (t - st.lastSlashTone > 0.06) {
            st.lastSlashTone = t;
            audio.playTone?.(520, { wave: 'sawtooth', duration: 0.16, volume: 0.1, attack: 0.006, release: 0.12, detune: 18 });
          }
          break;
        }
        case 'hit': {
          if (ev.weight === 'crit') {
            audio.sfx('hit', { pitch: 1.3, volume: 0.85, rateLimitMs: 35 });
            audio.sfx('chime', { pitch: 1.5, volume: 0.4, rateLimitMs: 50 });
            audio.playTone?.(1760, { wave: 'square', duration: 0.1, volume: 0.08, attack: 0.003, release: 0.08 });
          } else if (ev.weight === 'heavy') {
            audio.sfx('hit', { pitch: 0.92, volume: 0.8, rateLimitMs: 35 });
            audio.sfx('swordClash', { pitch: 0.86, volume: 0.34, rateLimitMs: 60 });
          } else {
            audio.sfx('hit', { pitch: 1.18, volume: 0.5, rateLimitMs: 35 });
          }
          break;
        }
        case 'shieldHit': {
          audio.playTone?.(980, { wave: 'triangle', duration: 0.08, volume: 0.08, attack: 0.004, release: 0.06, detune: 24 });
          break;
        }
        case 'shieldBreak': {
          audio.sfx('swordClash', { pitch: 0.72, volume: 0.7, rateLimitMs: 60 });
          audio.sfx('alarm', { pitch: 1.12, volume: 0.4, rateLimitMs: 120 });
          break;
        }
        case 'kill': {
          if (ev.boss) {
            audio.sfx('explosion', { pitch: 0.72, volume: 0.95, rateLimitMs: 80 });
            audio.sfx('victory', { pitch: 0.9, volume: 0.55, rateLimitMs: 200 });
          } else {
            const pitch = ev.enemy === 'brute' ? 0.78 : ev.enemy === 'sentinel' ? 0.92 : 1.15;
            audio.sfx('explosion', { pitch, volume: 0.6, rateLimitMs: 55 });
          }
          break;
        }
        case 'pickupShard': {
          audio.sfx('coin', { pitch: 1.06 + ((world.shards % 5) * 0.06), volume: 0.5, rateLimitMs: 45 });
          break;
        }
        case 'pickupHeart': {
          audio.sfx('powerup', { pitch: 1.08, volume: 0.55, rateLimitMs: 160 });
          audio.playTone?.(660, { wave: 'sine', duration: 0.28, volume: 0.1, attack: 0.02, release: 0.2 });
          break;
        }
        case 'dash': {
          audio.sfx('dash', { pitch: 1.1, volume: 0.62, rateLimitMs: 60 });
          break;
        }
        case 'telegraph': {
          // Distinct wind-up cue so every attack is readable by ear as well as by eye.
          if (ev.zone === 'mortar') {
            audio.sfx('alarm', { pitch: 0.86, volume: 0.32, rateLimitMs: 140 });
            audio.playTone?.(240, { wave: 'sawtooth', duration: 0.24, volume: 0.09, attack: 0.04, release: 0.16 });
          } else if (ev.zone === 'lightning') {
            audio.sfx('alarm', { pitch: 1.3, volume: 0.4, rateLimitMs: 130 });
            audio.playTone?.(1320, { wave: 'square', duration: 0.16, volume: 0.07, attack: 0.01, release: 0.1, detune: 20 });
          } else if (ev.zone === 'pulse') {
            audio.sfx('alarm', { pitch: 1.0, volume: 0.38, rateLimitMs: 120 });
            audio.playTone?.(420, { wave: 'triangle', duration: 0.22, volume: 0.1, attack: 0.03, release: 0.16 });
          } else {
            audio.sfx('uiHover', { pitch: 0.8, volume: 0.4, rateLimitMs: 70 });
          }
          break;
        }
        case 'strike': {
          if (ev.zone === 'lightning') {
            audio.sfx('explosion', { pitch: 1.35, volume: 0.55, rateLimitMs: 50 });
            audio.sfx('laser', { pitch: 0.8, volume: 0.4, rateLimitMs: 50 });
          } else if (ev.zone === 'mortar') {
            audio.sfx('explosion', { pitch: 0.82, volume: 0.78, rateLimitMs: 50 });
          } else if (ev.zone === 'pulse') {
            audio.sfx('explosion', { pitch: 1.05, volume: 0.5, rateLimitMs: 50 });
          } else {
            audio.sfx('hit', { pitch: 1.3, volume: 0.4, rateLimitMs: 40 });
          }
          break;
        }
        case 'overdrive': {
          audio.sfx('powerup', { pitch: 0.82, volume: 0.85, rateLimitMs: 100 });
          audio.sfx('alarm', { pitch: 1.25, volume: 0.5, rateLimitMs: 100 });
          audio.playChord?.([392, 587.33, 783.99], { wave: 'sawtooth', duration: 0.5, volume: 0.2, attack: 0.02, release: 0.3 });
          break;
        }
        case 'pulse': {
          audio.sfx('explosion', { pitch: 0.68, volume: 0.6, rateLimitMs: 60 });
          break;
        }
        case 'lightning': {
          if (t - st.lastZapTone > 0.035) {
            st.lastZapTone = t;
            audio.sfx('laser', { pitch: 1.42, volume: 0.42, rateLimitMs: 30 });
            audio.playTone?.(2200, { wave: 'sawtooth', duration: 0.06, volume: 0.055, attack: 0.002, release: 0.05, detune: 30 });
          }
          break;
        }
        case 'hurt': {
          audio.sfx('hit', { pitch: 0.66, volume: 0.92, rateLimitMs: 80 });
          audio.sfx('alarm', { pitch: 0.72, volume: 0.36, rateLimitMs: 200 });
          break;
        }
        case 'shieldAbsorb': {
          audio.playTone?.(760, { wave: 'triangle', duration: 0.14, volume: 0.12, attack: 0.006, release: 0.11, detune: 12 });
          break;
        }
        case 'coreHit': {
          audio.sfx('alarm', { pitch: 0.6, volume: 0.5, rateLimitMs: 160 });
          audio.sfx('hit', { pitch: 0.55, volume: 0.55, rateLimitMs: 80 });
          break;
        }
        case 'spawn': {
          if (ev.enemy === 'warden' || ev.enemy === 'warden-prime') {
            audio.sfx('alarm', { pitch: 0.66, volume: 0.62, rateLimitMs: 400 });
            audio.playChord?.([110, 164.81, 220], { wave: 'sawtooth', duration: 0.9, volume: 0.2, attack: 0.08, release: 0.6 });
          }
          break;
        }
        case 'wave': {
          audio.sfx('powerup', { pitch: 0.86, volume: 0.55, rateLimitMs: 300 });
          audio.sfx('alarm', { pitch: 1.08, volume: 0.36, rateLimitMs: 300 });
          break;
        }
        case 'victory': {
          audio.sfx('victory', { pitch: 1.0, volume: 0.95, rateLimitMs: 300 });
          break;
        }
        case 'gameover': {
          audio.sfx('gameover', { pitch: 0.95, volume: 0.9, rateLimitMs: 300 });
          break;
        }
        default:
          break;
      }
    }
    setIntensity(audio, world, t);
    st.lastEnergy = world.energy;
    if (world.wave !== st.lastBossWave && (world.wave === 3 || world.wave === 6)) {
      st.lastBossWave = world.wave;
    }
  }

  return {
    onEvents,
    reset(): void {
      st.lastBossWave = -1;
      st.bossActive = false;
      st.overdriveOn = false;
      st.intensity = 0.55;
    },
  };
}
