import type { AudioDirectorInterface } from '@engine';
import type { BastionEvent } from './sim/types.ts';

export function onBastionAudio(events: readonly BastionEvent[], audio: AudioDirectorInterface): void {
  for (const ev of events) {
    if (ev.kind === 'bolt-fire') {
      audio.sfx('shoot');
      audio.playTone?.(680, { duration: 0.055, wave: 'triangle', volume: 0.14 });
    } else if (ev.kind === 'slash') {
      audio.sfx('dash');
      audio.playTone?.(ev.hitCount > 0 ? 440 : 320, { duration: 0.09, wave: 'sawtooth', volume: 0.18 });
    } else if (ev.kind === 'dash') {
      audio.sfx('dash');
      audio.playTone?.(540, { duration: 0.11, wave: 'sine', volume: 0.16 });
    } else if (ev.kind === 'overdrive') {
      audio.sfx('powerup');
      audio.playChord?.([220, 330, 440, 660], { duration: 0.32, wave: 'sawtooth', volume: 0.22 });
    } else if (ev.kind === 'enemy-hit') {
      if (ev.shielded) {
        audio.playTone?.(920, { duration: 0.05, wave: 'square', volume: 0.12 });
      } else if (ev.crit) {
        audio.sfx('hit');
        audio.playTone?.(580, { duration: 0.08, wave: 'triangle', volume: 0.18 });
      }
    } else if (ev.kind === 'enemy-kill') {
      audio.sfx(ev.isBoss ? 'explosion' : 'hit');
      audio.playTone?.(ev.isBoss ? 110 : 190, { duration: ev.isBoss ? 0.34 : 0.14, wave: 'sawtooth', volume: 0.2 });
    } else if (ev.kind === 'hero-hit') {
      audio.sfx(ev.shielded ? 'coin' : 'hit');
      audio.playTone?.(ev.shielded ? 620 : 150, { duration: 0.13, wave: 'square', volume: 0.2 });
    } else if (ev.kind === 'core-hit') {
      audio.sfx('explosion');
      audio.playTone?.(125, { duration: 0.18, wave: 'sawtooth', volume: 0.22 });
    } else if (ev.kind === 'pickup') {
      audio.sfx(ev.pickupKind === 'mend' ? 'powerup' : 'coin');
      if (ev.pickupKind === 'mend') {
        audio.playChord?.([392, 494, 587], { duration: 0.22, wave: 'sine', volume: 0.18 });
      }
    } else if (ev.kind === 'telegraph') {
      audio.playTone?.(ev.hazardKind === 'warden-strike' ? 760 : 510, { duration: 0.08, wave: 'sine', volume: 0.13 });
    } else if (ev.kind === 'hazard-detonate') {
      audio.sfx('explosion');
    } else if (ev.kind === 'wave-start') {
      audio.playChord?.(ev.hasBoss ? [146, 174, 220, 293] : [261, 329, 392], { duration: 0.36, wave: 'triangle', volume: 0.22 });
    } else if (ev.kind === 'wave-clear') {
      audio.sfx('powerup');
      audio.playChord?.([330, 415, 494, 659], { duration: 0.3, wave: 'sine', volume: 0.2 });
    }
  }
}
