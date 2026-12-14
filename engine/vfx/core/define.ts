// defineEffect and defineShape check a definition once, at import, so a broken effect fails loudly in the
// factory tools and never inside a running game.
import type { EffectDef, ShapeDef, Timing } from './types.ts';

/** The effect categories. An effect id starts with one of these. */
export const CATEGORIES = [
  'impact', 'explosion', 'slash', 'projectile', 'muzzle', 'beam', 'pickup', 'reward', 'heal', 'buff', 'debuff',
  'shield', 'aura', 'spawn', 'death', 'portal', 'teleport', 'summon', 'charge', 'dash', 'jump', 'footstep',
  'trail', 'fire', 'smoke', 'water', 'ice', 'lightning', 'wind', 'earth', 'poison', 'holy', 'shadow', 'arcane',
  'nature', 'weather', 'ambient', 'light', 'screen', 'transition', 'ui', 'text', 'status', 'celebration',
  'vehicle', 'destruction', 'liquid', 'energy', 'tech', 'cosmic', 'signature',
] as const;

const TIMINGS: readonly Timing[] = ['once', 'loop', 'sustained', 'reactive', 'transition'];
/** The longest `release` and `attack`, in seconds. The player holds a definition that skipped this check to it too. */
export const MAX_FADE = 10;
const ID = /^[a-z]+\.[a-z0-9]+(-[a-z0-9]+)*$/;

export function effectProblems(def: EffectDef): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, message: string): void => {
    if (!ok) problems.push(message);
  };
  need(ID.test(def.id), 'id must look like "category.kebab-name"');
  need(def.id.split('.')[0] === def.category, 'id must start with its category');
  need((CATEGORIES as readonly string[]).includes(def.category), `category "${def.category}" is not in CATEGORIES`);
  need(def.title.length >= 3 && def.title.length <= 40, 'title must be 3 to 40 characters');
  need(def.use.length >= 30 && def.use.length <= 240, '"use" must be one sentence of 30 to 240 characters');
  need(def.find.en.length >= 3, 'find.en needs at least three search phrases');
  need(def.find.zh.length >= 2, 'find.zh needs at least two search phrases');
  need(TIMINGS.includes(def.timing), 'timing is not one of the five modes');
  need(def.duration > 0 && def.duration <= 30, 'duration must be between 0 and 30 seconds');
  need(def.extent > 0 && def.extent <= 40, 'extent must be between 0 and 40 units');
  need(def.extentMax === undefined || (def.extentMax >= def.extent && def.extentMax <= 40), 'extentMax must be at least extent and at most 40 units');
  const cyclic = def.timing === 'loop' || def.timing === 'sustained' || def.timing === 'reactive';
  need(!cyclic || (def.release !== undefined && def.release > 0), 'loop, sustained and reactive effects need a release time');
  need(def.release === undefined || (def.release > 0 && def.release <= MAX_FADE), `release must be more than 0 and at most ${MAX_FADE} seconds`);
  need(def.attack === undefined || (def.attack >= 0 && def.attack <= MAX_FADE), `attack must be between 0 and ${MAX_FADE} seconds`);
  const variants = Object.keys(def.variants ?? {});
  need(variants.length <= 12, 'at most 12 variants');
  for (const name of variants) {
    const v = def.variants?.[name];
    need(/^[a-z][a-zA-Z0-9]*$/.test(name), `variant "${name}" must be camelCase`);
    need(typeof v?.about === 'string' && v.about.length >= 8, `variant "${name}" needs an "about" sentence`);
    need(v?.variant === undefined, `variant "${name}" cannot name another variant`);
  }
  const names = Object.keys(def.params);
  // Every effect is fully customisable, so it declares many parameters; the cap only keeps `info` readable.
  need(names.length <= 24, 'at most 24 parameters');
  for (const name of names) {
    const p = def.params[name];
    if (!p) continue;
    need(/^[a-z][a-zA-Z0-9]*$/.test(name), `parameter "${name}" must be camelCase`);
    need(p.min < p.max && p.default >= p.min && p.default <= p.max, `parameter "${name}" needs min < max and a default in range`);
    need(p.about.length >= 8, `parameter "${name}" needs a description`);
  }
  return problems;
}

/** Declare an effect. Parameter names are inferred, so `fx.p.<name>` is typed inside build. */
export function defineEffect<K extends string>(def: EffectDef<K>): EffectDef {
  const plain = def as unknown as EffectDef;
  const problems = effectProblems(plain);
  if (problems.length > 0) throw new Error(`Effect "${def.id}": ${problems.join('; ')}`);
  return Object.freeze(plain);
}

export function defineShape(def: ShapeDef): ShapeDef {
  if (!/^[a-z][a-z0-9-]*$/.test(def.name)) throw new Error(`Shape "${def.name}": name must be kebab case`);
  if (Object.keys(def.params).length > 16) throw new Error(`Shape "${def.name}": at most 16 parameters`);
  if (!def.glsl.includes(def.warp ? 'vec2 warp(' : 'vec4 shape(')) {
    throw new Error(`Shape "${def.name}": glsl must define ${def.warp ? 'vec2 warp(vec2 uv)' : 'vec4 shape(vec2 uv)'}`);
  }
  return Object.freeze(def);
}
