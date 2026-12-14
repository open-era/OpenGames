// What an effect declares, without playing it: its layer kinds, sounds, camera feel and signals. Generated files
// (the registry, the gallery) and the gate read this instead of parsing effect source.
import { Builder } from './layers.ts';
import type { LayerUse } from './layers.ts';
import { resolveIntensity, resolveLook, resolveParams } from './player.ts';
import type { EffectDef, Element, SoundName, Theme } from './types.ts';

export interface EffectSummary {
  layers: LayerUse[];
  /** Layer kinds used, each once, in first-use order. */
  kinds: LayerUse['kind'][];
  /** The effect's named parts, each once, in draw order: what a game restyles or switches off by name (Styling.parts). */
  parts: string[];
  sounds: { name: SoundName; at: number; when: 'start' | 'stop'; loop: boolean }[];
  feel: { at: number; when: 'start' | 'stop'; shake: number; hitstop: number; zoom: number }[];
  signals: { name: string; at: number }[];
  /**
   * Full-screen flash layers. The player's limiter counts each one every time it starts (each period of a looping one).
   * Described with `reduced`: 0, as the player draws no flash in reduced motion.
   */
  flashes: number;
  /**
   * Has a warp that reads the scene image, and whether every such warp has a fallback. Described with `reduced`: 0, as
   * the player draws neither a warp nor its fallback in reduced motion.
   */
  warps: number;
  warpsWithFallback: number;
  /** Travels by itself when the game does not move it. */
  moves: boolean;
}

export interface DescribeOptions {
  element?: Element | null;
  reduced?: boolean;
  intensity?: number;
  params?: Record<string, number>;
  text?: string;
  seed?: number;
}

export function describeEffect(def: EffectDef, theme: Theme, o: DescribeOptions = {}): EffectSummary {
  // Parameters, intensity and seed are resolved exactly as a play resolves them.
  const params = resolveParams(def, o.params);
  const reduced = o.reduced === true;
  const b = new Builder({
    def, look: resolveLook(theme, def.elemental ? (o.element ?? null) : null), params, intensity: resolveIntensity(o.intensity),
    text: o.text ?? '', seed: typeof o.seed === 'number' && Number.isFinite(o.seed) ? o.seed : 1, density: 1, reduced,
    inputs: new Map(), aim: { target: null },
  });
  if (reduced && def.reduced) def.reduced(b);
  else def.build(b);
  // In reduced motion the player draws no flash layer and no scene warp (nor the warp's fallback): not listed either.
  const layers = reduced ? b.uses.filter((u) => !u.flash && !u.warp) : b.uses;
  const kinds: LayerUse['kind'][] = [];
  for (const use of layers) if (!kinds.includes(use.kind)) kinds.push(use.kind);
  const warps = layers.filter((u) => u.warp);
  const parts: string[] = [];
  for (const use of layers) if (use.name !== undefined && !parts.includes(use.name)) parts.push(use.name);
  return {
    layers,
    kinds,
    parts,
    sounds: b.timed.filter((t) => t.kind === 'sound').map((t) => ({ name: t.name as SoundName, at: t.at, when: t.when, loop: t.sound?.loop === true })),
    feel: b.timed.filter((t) => t.kind === 'feel').map((t) => ({ at: t.at, when: t.when, shake: t.feel?.shake ?? 0, hitstop: t.feel?.hitstop ?? 0, zoom: t.feel?.zoom ?? 0 })),
    signals: b.timed.filter((t) => t.kind === 'signal').map((t) => ({ name: t.name ?? '', at: t.at })),
    flashes: reduced ? 0 : b.flashes,
    warps: warps.length,
    warpsWithFallback: warps.filter((u) => u.fallback).length,
    moves: b.motionFn !== null,
  };
}
