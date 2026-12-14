import { clamp } from '../core/math.ts';
import type { MusicMoodId, MusicState, MusicTimbreId } from '../core/types.ts';

interface TimbreVoice {
  readonly bassWave: OscillatorType;
  readonly arpWave: OscillatorType;
  readonly padWave: OscillatorType;
  readonly cutoffScale: number;
  readonly arpDecay: number;
  readonly hatGainScale: number;
  readonly kickGainScale: number;
}

export const MUSIC_TIMBRE_VOICES: Readonly<Record<MusicTimbreId, TimbreVoice>> = {
  synth: { bassWave: 'sawtooth', arpWave: 'square', padWave: 'triangle', cutoffScale: 1.0, arpDecay: 0.78, hatGainScale: 1.0, kickGainScale: 1.0 },
  'lofi-keys': { bassWave: 'sine', arpWave: 'triangle', padWave: 'sine', cutoffScale: 0.58, arpDecay: 1.15, hatGainScale: 0.45, kickGainScale: 0.7 },
  'acoustic-pluck': { bassWave: 'triangle', arpWave: 'triangle', padWave: 'sine', cutoffScale: 0.78, arpDecay: 0.45, hatGainScale: 0.35, kickGainScale: 0.5 },
  'dark-drone': { bassWave: 'triangle', arpWave: 'sine', padWave: 'sawtooth', cutoffScale: 0.42, arpDecay: 1.35, hatGainScale: 0.25, kickGainScale: 0.65 },
  industrial: { bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'square', cutoffScale: 0.92, arpDecay: 0.5, hatGainScale: 1.45, kickGainScale: 1.25 },
  'jazz-brush': { bassWave: 'triangle', arpWave: 'sine', padWave: 'sine', cutoffScale: 0.62, arpDecay: 0.95, hatGainScale: 0.85, kickGainScale: 0.55 },
  harpsichord: { bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'triangle', cutoffScale: 1.12, arpDecay: 0.36, hatGainScale: 0.25, kickGainScale: 0.4 },
  'tribal-drums': { bassWave: 'sine', arpWave: 'triangle', padWave: 'triangle', cutoffScale: 0.72, arpDecay: 0.52, hatGainScale: 1.3, kickGainScale: 1.45 },
  'fm-16bit': { bassWave: 'sawtooth', arpWave: 'square', padWave: 'sawtooth', cutoffScale: 1.18, arpDecay: 0.62, hatGainScale: 1.15, kickGainScale: 1.15 },
  'synth-arp': { bassWave: 'triangle', arpWave: 'sawtooth', padWave: 'sawtooth', cutoffScale: 1.22, arpDecay: 0.48, hatGainScale: 1.10, kickGainScale: 1.05 },
  'cathedral-organ': { bassWave: 'square', arpWave: 'square', padWave: 'sawtooth', cutoffScale: 0.86, arpDecay: 1.45, hatGainScale: 0.12, kickGainScale: 0.25 },
  'electric-piano': { bassWave: 'sine', arpWave: 'sine', padWave: 'triangle', cutoffScale: 0.68, arpDecay: 1.25, hatGainScale: 0.65, kickGainScale: 0.62 },
  'space-pad': { bassWave: 'sine', arpWave: 'sine', padWave: 'sine', cutoffScale: 0.48, arpDecay: 1.60, hatGainScale: 0.15, kickGainScale: 0.22 },
  'bowed-strings': { bassWave: 'sawtooth', arpWave: 'triangle', padWave: 'sawtooth', cutoffScale: 0.72, arpDecay: 1.48, hatGainScale: 0.18, kickGainScale: 0.32 },
  'muted-twang': { bassWave: 'triangle', arpWave: 'sawtooth', padWave: 'triangle', cutoffScale: 1.06, arpDecay: 0.40, hatGainScale: 0.78, kickGainScale: 0.88 },
  'glitch-bitcrush': { bassWave: 'square', arpWave: 'square', padWave: 'square', cutoffScale: 1.28, arpDecay: 0.30, hatGainScale: 1.38, kickGainScale: 1.30 },
  'sonar-pulse': { bassWave: 'sine', arpWave: 'sine', padWave: 'triangle', cutoffScale: 0.52, arpDecay: 1.55, hatGainScale: 0.22, kickGainScale: 0.45 },
  'koto-shamisen': { bassWave: 'triangle', arpWave: 'sawtooth', padWave: 'sine', cutoffScale: 0.96, arpDecay: 0.34, hatGainScale: 0.32, kickGainScale: 0.42 },
  'brass-fanfare': { bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'triangle', cutoffScale: 1.08, arpDecay: 1.12, hatGainScale: 0.68, kickGainScale: 1.28 },
  'steel-drum': { bassWave: 'triangle', arpWave: 'triangle', padWave: 'sine', cutoffScale: 0.94, arpDecay: 0.64, hatGainScale: 0.92, kickGainScale: 0.78 },
  'sub-bass-dub': { bassWave: 'sine', arpWave: 'triangle', padWave: 'sine', cutoffScale: 0.46, arpDecay: 0.88, hatGainScale: 0.74, kickGainScale: 1.38 },
  'marimba-wood': { bassWave: 'sine', arpWave: 'triangle', padWave: 'sine', cutoffScale: 0.84, arpDecay: 0.38, hatGainScale: 0.72, kickGainScale: 1.12 },
  'sitar-drone': { bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'sawtooth', cutoffScale: 0.92, arpDecay: 1.32, hatGainScale: 0.48, kickGainScale: 0.76 },
  'accordion-folk': { bassWave: 'triangle', arpWave: 'sawtooth', padWave: 'triangle', cutoffScale: 0.88, arpDecay: 0.96, hatGainScale: 0.56, kickGainScale: 0.68 },
  'choir-pad': { bassWave: 'sine', arpWave: 'sine', padWave: 'triangle', cutoffScale: 0.64, arpDecay: 1.65, hatGainScale: 0.14, kickGainScale: 0.28 },
  'shakuhachi-flute': { bassWave: 'sine', arpWave: 'sine', padWave: 'triangle', cutoffScale: 0.56, arpDecay: 1.52, hatGainScale: 0.28, kickGainScale: 0.24 },
  'kalimba-thumb': { bassWave: 'triangle', arpWave: 'sine', padWave: 'sine', cutoffScale: 0.80, arpDecay: 0.42, hatGainScale: 0.42, kickGainScale: 0.62 },
  'acid-303-bass': { bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'square', cutoffScale: 1.32, arpDecay: 0.44, hatGainScale: 1.32, kickGainScale: 1.40 },
  'harp-celesta': { bassWave: 'sine', arpWave: 'triangle', padWave: 'sine', cutoffScale: 1.04, arpDecay: 1.08, hatGainScale: 0.18, kickGainScale: 0.30 },
};

interface MoodConfig {
  readonly bpm: number;
  readonly rootsMidi: readonly [number, number, number, number];
  readonly chordOffsets: readonly [number, number, number, number];
  readonly bassWave: OscillatorType;
  readonly arpWave: OscillatorType;
  readonly padWave: OscillatorType;
  readonly minCutoff: number;
  readonly maxCutoff: number;
  readonly bassMask: number;
  readonly kickMask: number;
  readonly hatMask: number;
}

type BuiltInMoodId = 'arcade-drive' | 'synthwave-pulse' | 'cozy-chiptune' | 'tactical-ambient';

export const MUSIC_MOOD_IDS: readonly BuiltInMoodId[] = [
  'arcade-drive', 'synthwave-pulse', 'cozy-chiptune', 'tactical-ambient',
] as const;

const MOODS: Readonly<Record<BuiltInMoodId, MoodConfig>> = {
  'arcade-drive': {
    bpm: 130, rootsMidi: [45, 41, 48, 43], chordOffsets: [0, 3, 7, 12],
    bassWave: 'sawtooth', arpWave: 'square', padWave: 'triangle',
    minCutoff: 950, maxCutoff: 4200,
    bassMask: 0b1011_1010_1011_1010, kickMask: 0b1000_1000_1000_1000, hatMask: 0b0010_0010_0010_0010,
  },
  'synthwave-pulse': {
    bpm: 108, rootsMidi: [40, 36, 43, 38], chordOffsets: [0, 3, 7, 10],
    bassWave: 'sawtooth', arpWave: 'sawtooth', padWave: 'sawtooth',
    minCutoff: 800, maxCutoff: 3600,
    bassMask: 0b1111_1111_1111_1111, kickMask: 0b1000_0000_1000_0000, hatMask: 0b0010_0010_0010_0010,
  },
  'cozy-chiptune': {
    bpm: 116, rootsMidi: [48, 45, 41, 43], chordOffsets: [0, 4, 7, 12],
    bassWave: 'triangle', arpWave: 'triangle', padWave: 'triangle',
    minCutoff: 1100, maxCutoff: 4500,
    bassMask: 0b1000_1010_1000_1010, kickMask: 0b1000_0000_1000_0000, hatMask: 0b0010_0000_0010_0010,
  },
  'tactical-ambient': {
    bpm: 92, rootsMidi: [38, 34, 41, 36], chordOffsets: [0, 7, 10, 14],
    bassWave: 'triangle', arpWave: 'sine', padWave: 'triangle',
    minCutoff: 700, maxCutoff: 2800,
    bassMask: 0b1000_0010_0000_1000, kickMask: 0b1000_0000_0010_0000, hatMask: 0b0000_0010_0000_0010,
  },
};

export interface MusicSequencer {
  update(state: MusicState): void;
  stop(): void;
  dispose(): void;
}

const midiToHz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * Resolve a procedural sequencer voice frequency from either a custom `scaleHz` array
 * (e.g. `AudioStyleRecipe.scaleHz`) or the fallback MIDI root + semitone offset.
 */
export function resolveSequencerNoteHz(
  scaleHz: readonly number[] | null,
  degreeIdx: number,
  octaveMult: number,
  fallbackMidi: number,
): number {
  if (scaleHz && scaleHz.length >= 2) {
    const idx = ((degreeIdx % scaleHz.length) + scaleHz.length) % scaleHz.length;
    const base = scaleHz[idx] ?? 220;
    if (Number.isFinite(base) && base > 0) return clamp(base * octaveMult, 36, 12000);
  }
  return clamp(midiToHz(fallbackMidi), 36, 12000);
}

export function createMusicSequencer(ctx: AudioContext, destination: AudioNode): MusicSequencer {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;
  filter.Q.value = 0.85;

  const subTrim = ctx.createBiquadFilter();
  subTrim.type = 'highpass';
  subTrim.frequency.value = 60;
  subTrim.Q.value = 0.707;

  const outGain = ctx.createGain();
  outGain.gain.value = 0.0001;
  filter.connect(subTrim);
  subTrim.connect(outGain);
  outGain.connect(destination);

  const hatLen = Math.max(64, Math.floor(ctx.sampleRate * 0.05));
  const hatBuffer = ctx.createBuffer(1, hatLen, ctx.sampleRate);
  const hatData = hatBuffer.getChannelData(0);
  let seed = 0x517cc1b7;
  for (let i = 0; i < hatLen; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    hatData[i] = (((seed >>> 0) / 0x80000000) - 1) * Math.pow(1 - i / hatLen, 2.2);
  }

  let mood: BuiltInMoodId = 'arcade-drive';
  let baseBpm = MOODS[mood].bpm;
  let bpmScale = 1;
  let bpm = baseBpm;
  let customScaleHz: readonly number[] | null = null;
  let timbre: MusicTimbreId | null = null;
  let intensity = 0.5;
  let active = false;
  let stepIndex = 0;
  let nextNoteTime = 0;
  let timerId: ReturnType<typeof setInterval> | null = null;

  const foldIntoRegister = (hz: number, minHz: number, maxHz: number): number => {
    let f = hz;
    while (f > 0 && f < minHz) f *= 2;
    while (f > maxHz) f *= 0.5;
    return clamp(f, 36, 12000);
  };

  const schedulePadChord = (cfg: MoodConfig, bar: number, barRootMidi: number, t: number, barDur: number): void => {
    const raw1 = resolveSequencerNoteHz(customScaleHz, bar, 1, barRootMidi + 12);
    const raw2 = resolveSequencerNoteHz(customScaleHz, bar + 2, 1, barRootMidi + 12 + (cfg.chordOffsets[2] ?? 7));
    const freqs = [foldIntoRegister(raw1, 210, 440), foldIntoRegister(raw2, 260, 560)];
    const padDur = clamp(barDur * 0.68, 0.35, 1.8);
    const atk = Math.min(0.14, padDur * 0.28);
    const padWave: OscillatorType = cfg.padWave === 'sawtooth' || cfg.padWave === 'square' ? 'triangle' : cfg.padWave;
    const peak = 0.042 + intensity * 0.018;
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 0 ? padWave : 'sine';
      osc.frequency.setValueAtTime(freqs[i]!, t);
      osc.detune.value = i === 0 ? -4 : 4;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0006, t + padDur);
      osc.connect(g);
      g.connect(filter);
      osc.onended = () => { osc.disconnect(); g.disconnect(); };
      osc.start(t);
      osc.stop(t + padDur + 0.02);
    }
  };

  const scheduleTone = (type: OscillatorType, freq: number, t: number, dur: number, peak: number): void => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(g);
    g.connect(filter);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(t);
    osc.stop(t + dur + 0.01);
  };

  const scheduleKick = (t: number, peak: number): void => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(filter);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(t);
    osc.stop(t + 0.12);
  };

  const scheduleHat = (t: number, peak: number): void => {
    const src = ctx.createBufferSource();
    const hp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = hatBuffer;
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, t);
    g.gain.setValueAtTime(peak, t);
    src.connect(hp);
    hp.connect(g);
    g.connect(outGain);
    src.onended = () => { src.disconnect(); hp.disconnect(); g.disconnect(); };
    src.start(t);
  };

  const scheduleStep = (step: number, t: number): void => {
    const cfg = MOODS[mood];
    const stepDuration = 60 / bpm / 4;
    const bar = Math.floor(step / 16) % 4;
    const sub = step % 16;
    const bit = 1 << (15 - sub);
    const root = cfg.rootsMidi[bar] ?? 45;
    const tv = timbre ? MUSIC_TIMBRE_VOICES[timbre] : null;
    const bassWave = tv?.bassWave ?? cfg.bassWave;
    const arpWave = tv?.arpWave ?? cfg.arpWave;
    const arpDecay = tv?.arpDecay ?? 0.78;
    const kickScale = tv?.kickGainScale ?? 1.0;
    const hatScale = tv?.hatGainScale ?? 1.0;
    if (sub === 0) {
      schedulePadChord(tv ? { ...cfg, padWave: tv.padWave } : cfg, bar, root, t, stepDuration * 16);
    }

    if ((cfg.bassMask & bit) !== 0 || (intensity > 0.6 && sub % 2 === 1 && sub > 11)) {
      const oct = sub % 4 === 2 && intensity > 0.4 ? 12 : 0;
      const rawBass = resolveSequencerNoteHz(customScaleHz, bar, oct > 0 ? 1 : 0.5, root + oct);
      const bassHz = foldIntoRegister(rawBass, oct > 0 ? 130 : 73, oct > 0 ? 260 : 155);
      scheduleTone(bassWave, bassHz, t, Math.min(stepDuration * 0.56, 0.19), 0.145);
    }
    if (sub % 4 === 0 || (intensity > 0.25 && sub % 2 === 0) || (intensity > 0.65 && sub % 2 === 1)) {
      const deg = cfg.chordOffsets[(sub + bar) % 4] ?? 0;
      const highShift = intensity > 0.7 && sub % 4 === 3 ? 12 : 0;
      const rawArp = resolveSequencerNoteHz(customScaleHz, sub + bar, highShift > 0 ? 2 : 1, root + 24 + deg + highShift);
      const arpHz = foldIntoRegister(rawArp, 320, highShift > 0 ? 1320 : 880);
      scheduleTone(arpWave, arpHz, t, Math.min(stepDuration * arpDecay, 0.28), 0.15 + intensity * 0.06);
    }
    if ((cfg.kickMask & bit) !== 0) scheduleKick(t, (0.20 + intensity * 0.05) * kickScale);
    if ((cfg.hatMask & bit) !== 0 || (intensity > 0.55 && sub % 2 === 1)) scheduleHat(t, (0.055 + intensity * 0.04) * hatScale);
  };

  const tickLookahead = (): void => {
    if (!active) return;
    const stepDur = 60 / bpm / 4;
    const now = ctx.currentTime;
    if (nextNoteTime < now - 0.05) nextNoteTime = now;
    while (nextNoteTime < now + 0.16) {
      scheduleStep(stepIndex, nextNoteTime);
      nextNoteTime += stepDur;
      stepIndex = (stepIndex + 1) % 64;
    }
  };

  const stop = (): void => {
    active = false;
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    const now = ctx.currentTime;
    outGain.gain.cancelScheduledValues(now);
    outGain.gain.setTargetAtTime(0.0001, now, 0.04);
  };

  return {
    update(state: MusicState): void {
      if (state.mood === 'none' || state.mood === 'custom') {
        stop();
        return;
      }
      if (state.mood !== undefined) {
        mood = state.mood;
        if (state.bpm === undefined) baseBpm = MOODS[mood].bpm;
      }
      if (state.bpm !== undefined && Number.isFinite(state.bpm)) baseBpm = clamp(state.bpm, 60, 200);
      if (state.bpmScale !== undefined && Number.isFinite(state.bpmScale)) bpmScale = clamp(state.bpmScale, 0.5, 1.6);
      bpm = clamp(Math.round(baseBpm * bpmScale), 60, 200);
      if (state.scaleHz !== undefined) {
        const clean = state.scaleHz.filter((hz) => Number.isFinite(hz) && hz > 0);
        customScaleHz = clean.length >= 2 ? clean : null;
      }
      if (state.timbre !== undefined && state.timbre in MUSIC_TIMBRE_VOICES) {
        timbre = state.timbre;
      }
      if (state.intensity !== undefined) intensity = clamp(state.intensity, 0, 1);

      const cfg = MOODS[mood];
      const tv = timbre ? MUSIC_TIMBRE_VOICES[timbre] : null;
      const now = ctx.currentTime;
      filter.frequency.setTargetAtTime(
        (cfg.minCutoff + intensity * (cfg.maxCutoff - cfg.minCutoff)) * (tv?.cutoffScale ?? 1),
        now,
        0.08,
      );
      if (!(state.active ?? true)) {
        stop();
        return;
      }
      outGain.gain.cancelScheduledValues(now);
      outGain.gain.setTargetAtTime(1.0, now, 0.05);
      if (!active) {
        active = true;
        nextNoteTime = now;
        tickLookahead();
        timerId = setInterval(tickLookahead, 40);
      }
    },
    stop,
    dispose(): void {
      stop();
      filter.disconnect();
      subTrim.disconnect();
      outGain.disconnect();
    },
  };
}
