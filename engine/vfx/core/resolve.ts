// Working out what one play draws with, from what the game gave: the look of a theme and element, the effect's
// parameters, the styles that apply with their named variants, the floor and the clip area. The player calls these
// when an effect is played and again when it is restyled while it plays.
import { clamp01, hex } from './curve.ts';
import type { ClipArea } from './frame.ts';
import { isPicture, mergeStyles, variantAt, variantNames } from './style.ts';
import type { Style } from './style.ts';
import { hash01 } from './rng.ts';
import { ROLES } from './types.ts';
import type { EffectDef, Element, Look, PartStyle, Rgb, Role, Styling, Theme, Vec3, View } from './types.ts';

export function resolveLook(theme: Theme, element: Element | null, backdrop: 'dark' | 'light' = 'dark'): Look {
  const rgb = {} as Record<Role, Rgb>;
  const light = backdrop === 'light';
  for (const role of ROLES) {
    rgb[role] = hex((light ? element?.onLight?.[role] : undefined) ?? element?.roles[role] ?? (light ? theme.onLight?.[role] : undefined) ?? theme.roles[role]);
  }
  return {
    theme, element, backdrop, rgb,
    sprites: { ...theme.sprites, ...(element?.sprites ?? {}) },
    edge: theme.edge, outline: theme.outline, glow: theme.glow * (backdrop === 'light' ? 0.25 : 1), chunk: theme.chunk,
    solid: Math.min(1, Math.max(0, theme.solid ?? 0)),
    lift: element?.lift ?? 0, jitter: element?.jitter ?? 0, gravity: 1, wind: 0,
  };
}

/** The camera frame of a flat 2D host. */
export function view2d(yDown: boolean, groundSquash = 1): View {
  const y = yDown ? -1 : 1;
  return { right: [1, 0, 0], up: [0, y, 0], normal: [0, 0, 1], groundX: [1, 0, 0], groundY: [0, y * groundSquash, 0], groundN: [0, 0, 1] };
}

export const dot = (a: Vec3, x: number, y: number, z: number): number => a[0] * x + a[1] * y + a[2] * z;
/** The value when it is a finite number, otherwise the fallback: nothing that is not finite reaches an effect. */
export const finite = (v: number | undefined, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/**
 * Parameters as a play resolves them: the play's own value, else the binding's, else the default. A value that is not
 * a finite number becomes the default; then each is clamped to its declared range. describeEffect uses this too.
 */
export function resolveParams(def: EffectDef, own?: Readonly<Record<string, number>>, bound?: Readonly<Record<string, number>>): Record<string, number> {
  const params: Record<string, number> = {};
  for (const name in def.params) {
    const spec = def.params[name];
    if (!spec) continue;
    const raw = own?.[name] ?? bound?.[name] ?? spec.default;
    params[name] = Math.min(spec.max, Math.max(spec.min, Number.isFinite(raw) ? raw : spec.default));
  }
  return params;
}

/** Intensity as a play resolves it: each factor that is not a finite number counts as 1; the product is held to 0.25..3. */
export function resolveIntensity(own?: number, bound?: number): number {
  return Math.min(3, Math.max(0.25, finite(own, 1) * finite(bound, 1)));
}

/**
 * The style of one play: the styles that apply, outermost first, merged. A named variant is one of the effect's own
 * ready-made restyles (several may be named: each is laid over the one before). They go just under the style that
 * names them, so whatever that style and the nearer ones say is laid over the variants.
 */
export function resolveStyle(def: EffectDef, styles: readonly (Styling | undefined)[], warn: (message: string) => void): Style {
  const list = [...styles];
  const from = variantAt(list);
  if (from >= 0) {
    const presets: Styling[] = [];
    for (const named of variantNames(list[from])) {
      const preset = def.variants && Object.hasOwn(def.variants, named) ? def.variants[named] : undefined;
      if (preset) presets.push(preset);
      else {
        const have = Object.keys(def.variants ?? {});
        warn(`OpenVFX: effect "${def.id}" has no variant "${named}"${have.length > 0 ? ` (it has: ${have.join(', ')})` : ''}. Played without it.`);
      }
    }
    list.splice(from, 0, ...presets);
  }
  // Styling.vary: a take on the effect by number, laid just under the nearest style that asks for one, so the
  // parameters that style names still win. It starts from what the styles under it give (a variant's included).
  let at = list.length - 1;
  while (at >= 0 && list[at]?.vary === undefined) at -= 1;
  const take = at >= 0 ? varyOf(list[at]?.vary) : null;
  if (take) list.splice(at, 0, { params: varied(def, take.seed, take.amount, mergeStyles(list.slice(0, at)).params) });
  return mergeStyles(list);
}

/** A shared style (PlayOptions.shared) and the styles it is itself laid over (its own `shared`, and so on), outermost first. */
export function sharedChain(shared: unknown): Styling[] {
  const chain: Styling[] = [];
  for (let s = shared; typeof s === 'object' && s !== null && chain.length < 16; s = (s as { shared?: unknown }).shared) chain.unshift(s as Styling);
  return chain;
}

/** Styling.vary as a seed and an amount held to 0..1 (0.5 when not given); null when it is neither a number nor { seed }. */
export function varyOf(v: unknown): { seed: number; amount: number } | null {
  if (typeof v === 'number') return Number.isFinite(v) ? { seed: v, amount: 0.5 } : null;
  if (typeof v !== 'object' || v === null) return null;
  const { seed, amount } = v as { seed?: unknown; amount?: unknown };
  return typeof seed === 'number' && Number.isFinite(seed) ? { seed, amount: clamp01(finite(amount as number | undefined, 0.5)) } : null;
}

/**
 * Take number `seed` of an effect: each parameter it declares, moved from where it is (`base`, else its default)
 * towards a point of its own range picked by the seed and the parameter's name, `amount` of the way. A parameter
 * keeps its pick when the effect gains or loses others.
 */
export function varied(def: EffectDef, seed: number, amount: number, base?: Readonly<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of Object.keys(def.params)) {
    const spec = def.params[name];
    if (!spec) continue;
    let named = 2166136261;
    for (let i = 0; i < name.length; i += 1) named = Math.imul(named ^ name.charCodeAt(i), 16777619);
    const given = base?.[name];
    const from = typeof given === 'number' && Number.isFinite(given) ? Math.min(spec.max, Math.max(spec.min, given)) : spec.default;
    out[name] = from + (spec.min + (spec.max - spec.min) * hash01(seed, named, 0x7a6b) - from) * amount;
  }
  return out;
}

/** A parameter the effect does not declare would be ignored silently (a misspelt name): say so once. */
export function checkParams(def: EffectDef, styles: readonly (Styling | undefined)[], warn: (message: string) => void): void {
  for (const s of styles) {
    if (!s?.params || typeof s.params !== 'object') continue;
    for (const name of Object.keys(s.params)) {
      if (!Object.hasOwn(def.params, name)) warn(`OpenVFX: effect "${def.id}" has no parameter "${name}" (it has: ${Object.keys(def.params).join(', ') || 'none'}). Ignored.`);
    }
  }
}

/**
 * A play's own options after handle.style(changes): each option given takes the place of the one before. `params`
 * are merged by name, and `parts` part by part and option by option, so one option of one part can be changed.
 */
export function restyled<T extends Styling>(own: T, changes: Styling): T {
  const next: T = { ...own, ...changes };
  if (changes.params && typeof changes.params === 'object') next.params = { ...(own.params ?? {}), ...changes.params };
  if (changes.parts && typeof changes.parts === 'object') {
    const parts: Record<string, PartStyle> = { ...(own.parts ?? {}) };
    for (const name of Object.keys(changes.parts)) {
      const part = changes.parts[name];
      if (part && typeof part === 'object') parts[name] = { ...(parts[name] ?? {}), ...part };
    }
    next.parts = parts;
  }
  return next;
}

/** Options that are read as the effect is drawn or as its events are sent: changing them needs no rebuild of its layers. */
const LIVE: ReadonlySet<string> = new Set([
  'opacity', 'light', 'scale', 'stretch', 'mirror', 'spin', 'order', 'shake', 'zoom', 'hitstop', 'volume', 'pitch', 'sounds', 'clip', 'speed', 'delay',
]);

/** Whether handle.style(changes) must build the effect's layers again. `floor`: the play has a floor, whose height follows its scale. */
export function needsBuild(changes: Styling, floor: boolean): boolean {
  for (const key of Object.keys(changes)) {
    if (!LIVE.has(key) || (floor && (key === 'scale' || key === 'stretch'))) return true;
  }
  return false;
}

/**
 * Whether a sim may go on from where it is after handle.style(changes), under its new colours and forces. What may
 * change how many particles it holds or when it runs (density, intensity, parameters, a variant, a take, reduced motion, a
 * part's density, speed or delay, or a part switched on or off) starts it again instead, replayed to this moment.
 */
export function keepsSims(changes: Styling): boolean {
  if ('density' in changes || 'intensity' in changes || 'params' in changes || 'variant' in changes || 'vary' in changes || 'reduced' in changes) return false;
  for (const part of Object.values(changes.parts ?? {})) {
    if (part && ('density' in part || 'off' in part || 'speed' in part || 'delay' in part)) return false;
  }
  return true;
}

/** The style's floor (Styling.floor, in the game's units from the effect's origin) in the effect's own units; null when none. */
export function floorIn(st: Style, unit: number): { y: number; bounce: number; friction: number } | null {
  const f = st.floor;
  if (!f) return null;
  return { y: f.y / (unit * (st.stretch?.[1] ?? 1)), bounce: f.bounce, friction: f.friction };
}

/** The style's clip (Styling.clip) as a renderer wants it: a centre and half sizes in host x and y. */
export function clipArea(st: Style): ClipArea | null {
  const clip = st.clip;
  if (!clip) return null;
  const soft = Math.max(0, finite(clip.soft, 0));
  const invert = clip.invert === true;
  const b = clip.box;
  if (b && b[2] > 0 && b[3] > 0) {
    const area: ClipArea = { circle: false, cx: b[0] + b[2] / 2, cy: b[1] + b[3] / 2, hx: b[2] / 2, hy: b[3] / 2, soft, invert };
    if (isPicture(clip.mask)) area.mask = clip.mask;
    return area;
  }
  const c = clip.circle;
  return c && c[2] > 0 ? { circle: true, cx: c[0], cy: c[1], hx: c[2], hy: c[2], soft, invert } : null;
}
