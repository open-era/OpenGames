import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AUDIO_STYLE_IDS, AUDIO_STYLE_RECIPES } from '../core/matrix-axes.ts';
import type { MusicTimbreId, SfxPresetId } from '../core/types.ts';
import { createAudioDirector } from './audio-director.ts';
import { MUSIC_MOOD_IDS, MUSIC_TIMBRE_VOICES, createMusicSequencer, resolveSequencerNoteHz } from './music-sequencer.ts';
import { SFX_PRESET_IDS, synthesizeSfxBuffer } from './sfx-presets.ts';

const EXPECTED_PRESETS: readonly SfxPresetId[] = [
  'jump',
  'land',
  'shoot',
  'laser',
  'hit',
  'explosion',
  'coin',
  'powerup',
  'dash',
  'alarm',
  'victory',
  'gameover',
  'uiClick',
  'uiHover',
  'cardFlip',
  'woodTap',
  'diceRoll',
  'footstep',
  'splash',
  'swordClash',
  'chime',
  'pageTurn',
];

function analyzePcm(buf: Float32Array): { rms: number; peak: number; hasNonFinite: boolean } {
  let sumSq = 0;
  let peak = 0;
  let hasNonFinite = false;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i] ?? 0;
    if (!Number.isFinite(v)) {
      hasNonFinite = true;
      continue;
    }
    const a = Math.abs(v);
    if (a > peak) peak = a;
    sumSq += v * v;
  }
  const rms = buf.length > 0 ? Math.sqrt(sumSq / buf.length) : 0;
  return { rms, peak, hasNonFinite };
}

describe('synthesizeSfxBuffer', () => {
  it('covers all 22 SfxPresetId presets with rich, finite, clipping-free PCM', () => {
    assert.equal(SFX_PRESET_IDS.length, 22);
    assert.deepEqual(SFX_PRESET_IDS, EXPECTED_PRESETS);

    for (const preset of EXPECTED_PRESETS) {
      const pcm = synthesizeSfxBuffer(preset, 44100);
      assert.ok(pcm instanceof Float32Array, `${preset} should return Float32Array`);
      assert.ok(pcm.length > 500, `${preset} buffer should have audible length`);

      const { rms, peak, hasNonFinite } = analyzePcm(pcm);
      assert.equal(hasNonFinite, false, `${preset} must contain zero NaN/Infinity samples`);
      assert.ok(rms > 0.02, `${preset} rms (${rms.toFixed(4)}) must exceed 0.02`);
      assert.ok(peak < 0.85 && peak < 0.98, `${preset} peak (${peak.toFixed(4)}) must be < 0.85`);
    }
  });

  it('respects pitch and volume options and remains deterministic', () => {
    const a = synthesizeSfxBuffer('coin', 48000, { pitch: 1.2, volume: 0.5 });
    const b = synthesizeSfxBuffer('coin', 48000, { pitch: 1.2, volume: 0.5 });
    assert.deepEqual(a, b);

    const { rms, peak, hasNonFinite } = analyzePcm(a);
    assert.equal(hasNonFinite, false);
    assert.ok(rms > 0.02);
    assert.ok(peak < 0.5);

    const muted = synthesizeSfxBuffer('jump', 22050, { volume: 0 });
    assert.equal(analyzePcm(muted).peak, 0);
  });
});

describe('createAudioDirector in Node', () => {
  it('gracefully no-ops in headless Node without browser globals', () => {
    assert.equal(MUSIC_MOOD_IDS.length, 4);
    const audio = createAudioDirector({ muted: false });
    audio.unlock();
    audio.setFoleyProfile({ pitchScale: 0.92, lowpassHz: 3200, gainScale: 0.88 });
    audio.setFoleyProfile(null);
    audio.setFoleyProfile({ pitchScale: 1.15, lowpassHz: 11000, gainScale: 1.0 });
    audio.sfx('jump', { pan: -0.4, pitch: 1.05 });
    audio.sfx('cardFlip', { volume: 0.6 });
    audio.playTone?.(440, { duration: 0.2, wave: 'triangle' });
    audio.playChord?.([261.63, 329.63, 392.0], { duration: 0.3, bus: 'music' });
    audio.setMusic({ mood: 'arcade-drive', intensity: 0.7, active: true, scaleHz: AUDIO_STYLE_RECIPES['lofi-cozy'].scaleHz });
    audio.setVolumes({ master: 0.6, music: 0.5, sfx: 0.8 });
    assert.deepEqual(audio.getVolumes(), {
      master: 0.6,
      music: 0.5,
      sfx: 0.8,
      muted: false,
    });
    audio.stopMusic();
    audio.dispose();

    // Every AudioStyleId harmonic scale resolves to audible finite frequencies and a valid MusicTimbreId
    for (const id of AUDIO_STYLE_IDS) {
      const recipe = AUDIO_STYLE_RECIPES[id];
      const scale = recipe.scaleHz;
      for (let i = 0; i < 4; i++) {
        const hz = resolveSequencerNoteHz(scale, i, 1, 69);
        assert.ok(Number.isFinite(hz) && hz >= 36 && hz <= 12000, `${id} scaleHz[${i}] out of range: ${hz}`);
      }
      assert.ok(recipe.timbre in MUSIC_TIMBRE_VOICES, `${id} timbre "${recipe.timbre}" missing from MUSIC_TIMBRE_VOICES`);
    }
    assert.equal(Math.round(resolveSequencerNoteHz(null, 0, 1, 69)), 440);
    const expectedTimbres: readonly MusicTimbreId[] = [
      'synth',
      'lofi-keys',
      'acoustic-pluck',
      'dark-drone',
      'industrial',
      'jazz-brush',
      'harpsichord',
      'tribal-drums',
      'fm-16bit',
      'synth-arp',
      'cathedral-organ',
      'electric-piano',
      'space-pad',
      'bowed-strings',
      'muted-twang',
      'glitch-bitcrush',
      'sonar-pulse',
      'koto-shamisen',
      'brass-fanfare',
      'steel-drum',
      'sub-bass-dub',
      'marimba-wood',
      'sitar-drone',
      'accordion-folk',
      'choir-pad',
      'shakuhachi-flute',
      'kalimba-thumb',
      'acid-303-bass',
      'harp-celesta',
    ];
    assert.equal(Object.keys(MUSIC_TIMBRE_VOICES).length, 29);
    for (const timbre of expectedTimbres) {
      const voice = MUSIC_TIMBRE_VOICES[timbre];
      assert.ok(voice, `Missing timbre voice for ${timbre}`);
      assert.ok(voice.cutoffScale > 0 && voice.arpDecay > 0);
    }
  });

  it('applies bpmScale without compounding across repeated sequencer updates', () => {
    const startTimes: number[] = [];
    const mkParam = () => ({
      value: 0,
      setValueAtTime() {},
      setTargetAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    let nowSec = 0;
    const mockCtx = {
      sampleRate: 44100,
      get currentTime() { return nowSec; },
      createBiquadFilter: () => ({ type: 'lowpass', frequency: mkParam(), Q: mkParam(), connect() {}, disconnect() {} }),
      createGain: () => ({ gain: mkParam(), connect() {}, disconnect() {} }),
      createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => ({ buffer: null, connect() {}, disconnect() {}, start() {}, onended: null }),
      createOscillator: () => ({
        type: 'sine',
        frequency: mkParam(),
        detune: mkParam(),
        connect() {},
        disconnect() {},
        start(t?: number) { if (typeof t === 'number') startTimes.push(t); },
        stop() {},
        onended: null,
      }),
    } as unknown as AudioContext;
    const mockDest = {} as AudioNode;
    const seq = createMusicSequencer(mockCtx, mockDest);
    try {
      // Base 120 BPM * 1.25 = 150 BPM -> 16th-note step = 100ms; repeated updates must not compound bpmScale
      seq.update({ mood: 'synthwave-pulse', bpm: 120, bpmScale: 1.25, intensity: 0.7, active: true });
      const firstBatch = Array.from(new Set(startTimes.filter((t) => t > 0).map((t) => Math.round(t * 1000))));
      assert.ok(firstBatch.includes(100), `Expected 100ms 16th-note step at 150 BPM, got ${JSON.stringify(firstBatch)}`);

      // Advance clock, re-apply intensity + same bpmScale multiple times; step must stay 100ms (not 80ms / 64ms)
      seq.stop();
      startTimes.length = 0;
      nowSec = 1.0;
      seq.update({ intensity: 0.75, bpmScale: 1.25, active: true });
      seq.update({ intensity: 0.85, bpmScale: 1.25, active: true });
      const secondBatch = Array.from(new Set(startTimes.map((t) => Math.round((t - 1.0) * 1000)))).filter((dt) => dt > 0);
      assert.ok(secondBatch.includes(100), `Expected non-compounded 100ms step, got ${JSON.stringify(secondBatch)}`);
      assert.equal(secondBatch.includes(80), false, 'bpmScale must not compound across updates');
    } finally {
      seq.dispose();
    }
  });

  it('schedules only finite enveloped voices with clean bass/pad/arp registers (no stuck low-bass drone)', () => {
    const voices: Array<{ type: string; freq: number; start: number; stop: number | null }> = [];
    const mkParam = (onSet?: (v: number) => void) => ({
      value: 0,
      setValueAtTime(v: number) { onSet?.(v); },
      setTargetAtTime(v: number) { onSet?.(v); },
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const mockCtx = {
      sampleRate: 44100,
      currentTime: 0,
      createBiquadFilter: () => ({ type: 'lowpass', frequency: mkParam(), Q: mkParam(), connect() {}, disconnect() {} }),
      createGain: () => ({ gain: mkParam(), connect() {}, disconnect() {} }),
      createBuffer: (_ch: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
      createBufferSource: () => ({ buffer: null, connect() {}, disconnect() {}, start() {}, onended: null }),
      createOscillator: () => {
        const rec = { type: 'sine', freq: 0, start: 0, stop: null as number | null };
        voices.push(rec);
        return {
          get type() { return rec.type; },
          set type(v: string) { rec.type = v; },
          frequency: mkParam((v) => { rec.freq = v; }),
          detune: mkParam(),
          connect() {},
          disconnect() {},
          start(t?: number) { rec.start = t ?? 0; },
          stop(t?: number) { rec.stop = t ?? 0; },
          onended: null,
        };
      },
    } as unknown as AudioContext;

    for (const styleId of ['chiptune-8bit', 'dark-ambient', 'industrial-metal-riff'] as const) {
      voices.length = 0;
      const recipe = AUDIO_STYLE_RECIPES[styleId];
      const seq = createMusicSequencer(mockCtx, {} as AudioNode);
      try {
        seq.update({
          mood: recipe.musicMood === 'none' || recipe.musicMood === 'custom' ? 'arcade-drive' : recipe.musicMood,
          bpm: recipe.bpm || 120,
          timbre: recipe.timbre,
          scaleHz: recipe.scaleHz,
          intensity: 0.6,
          active: true,
        });
        assert.ok(voices.length >= 3, `${styleId}: expected scheduled voices`);
        for (const v of voices) {
          assert.ok(v.stop !== null && v.stop > v.start, `${styleId}: oscillator must have finite stop time (no infinite drone)`);
          const dur = v.stop - v.start;
          assert.ok(dur <= 2.0, `${styleId}: voice duration ${dur.toFixed(3)}s should stay finite & musical`);
          if (v.freq > 0) {
            assert.ok(v.freq >= 70, `${styleId}: voice freq ${v.freq.toFixed(1)}Hz must stay above sub-bass mud`);
          }
        }
      } finally {
        seq.dispose();
      }
    }
  });
});
