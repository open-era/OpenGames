// Styling: what a game changes about an effect without editing it (Styling in types.ts). This file merges the styles
// that apply to one play (the whole game's, the effect's, named variants, the event binding's and the play's own) and
// turns them into the numbers, the theme and the look the player and the layers read. Every effect gets all of it;
// effect files do nothing.
import { MARK_SHAPES, SOUND_NAMES } from './types.ts';
import type {
  Blend, Clip, Colors, Look, MarkShape, PartStyle, Picture, Rgb, Role, SoundName, SoundSwap, Styling, Theme, ThemedSprite,
} from './types.ts';

/** One part's changes, merged. */
export interface PartMods {
  off: boolean;
  size: number;
  opacity: number;
  glow: number;
  density: number;
  hue: number;
  saturation: number;
  brightness: number;
  /** Seconds of the effect's time the part starts later, and how much faster it plays. */
  delay: number;
  speed: number;
  /** Moved, turned and stretched in the effect's own frame. */
  dx: number; dy: number; rot: number; sx: number; sy: number;
  sprite: MarkShape | Picture | null;
  blend: Blend | null;
  /** Outermost first: each later entry is applied over the earlier ones. */
  colors: readonly Colors[];
}

/** The styles that apply to one play, merged. */
export interface Style {
  scale: number;
  intensity: number;
  speed: number;
  opacity: number;
  glow: number;
  density: number;
  particleSize: number;
  gravity: number;
  wind: number;
  spin: number;
  volume: number;
  pitch: number;
  shake: number;
  zoom: number;
  hitstop: number;
  light: number;
  flash: number;
  hue: number;
  saturation: number;
  brightness: number;
  order: number;
  /** false, true (across the forward axis) or 'x' (left to right in its own frame). */
  mirror: boolean | 'x';
  reduced: boolean;
  /** Along the effect's forward axis and across it; null when not stretched. */
  stretch: readonly [number, number] | null;
  /** Seconds on the game's clock before the play starts. */
  delay: number;
  sounds: Partial<Record<SoundName, SoundSwap>> | null;
  colors: readonly Colors[];
  shapes: Partial<Record<ThemedSprite, MarkShape>> | null;
  /** The game's own pictures for the theme's particle kinds (the entries of Styling.shapes that are pictures). */
  pictures: Partial<Record<ThemedSprite, Picture>> | null;
  lift: number | null;
  jitter: number | null;
  backdrop: 'dark' | 'light' | null;
  theme: Theme | null;
  edge: number | null;
  outline: number | null;
  pixel: number | null;
  fps: number | null;
  chunk: number | null;
  solid: number | null;
  font: { family?: string; weight?: number; outline?: number } | null;
  blend: Blend | null;
  /** In the game's units from the effect's origin, along the effect's own up axis. */
  floor: { y: number; bounce: number; friction: number } | null;
  clip: Clip | null;
  parts: Readonly<Record<string, PartMods>> | null;
  params: Readonly<Record<string, number>> | undefined;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hold = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const BLENDS: readonly string[] = ['normal', 'add', 'multiply', 'screen'];
const isBlend = (v: unknown): v is Blend => typeof v === 'string' && BLENDS.includes(v);
/** A picture of the game's own: an object that holds an image. */
export const isPicture = (v: unknown): v is Picture => typeof v === 'object' && v !== null && 'image' in v && (v as Picture).image != null;
const isMark = (v: unknown): v is MarkShape => typeof v === 'string' && (MARK_SHAPES as readonly string[]).includes(v);
const pair = (v: unknown): v is readonly [number, number] => Array.isArray(v) && num(v[0]) && num(v[1]);

/** The style of a play nothing was changed for. */
export const PLAIN: Style = {
  scale: 1, intensity: 1, speed: 1, opacity: 1, glow: 1, density: 1, particleSize: 1, gravity: 1, wind: 0, spin: 0,
  volume: 1, pitch: 1, shake: 1, zoom: 1, hitstop: 1, light: 1, flash: 1, hue: 0, saturation: 1, brightness: 1, order: 0,
  mirror: false, reduced: false, stretch: null, delay: 0, sounds: null, colors: [], shapes: null, pictures: null, lift: null, jitter: null,
  backdrop: null, theme: null, edge: null, outline: null, pixel: null, fps: null, chunk: null, solid: null, font: null,
  blend: null, floor: null, clip: null, parts: null, params: undefined,
};

/** The variants a style names (Styling.variant: one name or several), in the order they are laid over one another. */
export function variantNames(s: Styling | undefined): readonly string[] {
  const v: unknown = s?.variant;
  if (typeof v === 'string') return v === '' ? [] : [v];
  return Array.isArray(v) ? v.filter((name): name is string => typeof name === 'string' && name !== '') : [];
}

/** Where in `list` (outermost first) the nearest style that names a variant is (Styling.variant), or -1. */
export function variantAt(list: readonly (Styling | undefined)[]): number {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (variantNames(list[i]).length > 0) return i;
  }
  return -1;
}

type Part = { -readonly [K in keyof PartMods]: K extends 'colors' ? Colors[] : PartMods[K] };
const newPart = (): Part => ({
  off: false, size: 1, opacity: 1, glow: 1, density: 1, hue: 0, saturation: 1, brightness: 1, delay: 0, speed: 1,
  dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, sprite: null, blend: null, colors: [],
});

/**
 * Merge styles given outermost first (the game's '*', the effect's, its variants, the binding's, the play's).
 * Numbers that multiply are multiplied and then held to their ranges; everything else stacks so the nearest wins; a
 * value that is not a finite number, or not of the right kind, counts as not given.
 */
export function mergeStyles(list: readonly (Styling | undefined)[]): Style {
  let scale = 1; let intensity = 1; let speed = 1; let opacity = 1; let glow = 1; let density = 1; let particleSize = 1;
  let gravity = 1; let volume = 1; let pitch = 1; let shake = 1; let zoom = 1; let hitstop = 1; let light = 1; let flash = 1;
  let saturation = 1; let brightness = 1;
  let hue = 0; let wind = 0; let spin = 0; let order = 0; let delay = 0;
  let mirror: boolean | 'x' = false; let reduced = false;
  let lift: number | null = null; let jitter: number | null = null;
  let edge: number | null = null; let outline: number | null = null; let pixel: number | null = null;
  let fps: number | null = null; let chunk: number | null = null; let solid: number | null = null;
  let backdrop: 'dark' | 'light' | null = null;
  let theme: Theme | null = null;
  let font: { family?: string; weight?: number; outline?: number } | null = null;
  let blend: Blend | null = null;
  let floor: { y: number; bounce: number; friction: number } | null = null;
  let clip: Clip | null = null;
  let colors: Colors[] | null = null;
  let shapes: Partial<Record<ThemedSprite, MarkShape>> | null = null;
  let pictures: Partial<Record<ThemedSprite, Picture>> | null = null;
  let stretch: [number, number] | null = null;
  let sounds: Partial<Record<SoundName, SoundSwap>> | null = null;
  let parts: Record<string, Part> | null = null;
  let params: Record<string, number> | undefined;
  for (const s of list) {
    if (!s) continue;
    if (num(s.scale)) scale *= s.scale;
    if (num(s.intensity)) intensity *= s.intensity;
    if (num(s.speed)) speed *= s.speed;
    if (num(s.opacity)) opacity *= s.opacity;
    if (num(s.glow)) glow *= s.glow;
    if (num(s.density)) density *= s.density;
    if (num(s.particleSize)) particleSize *= s.particleSize;
    if (num(s.gravity)) gravity *= s.gravity;
    if (num(s.volume)) volume *= s.volume;
    if (num(s.pitch)) pitch *= s.pitch;
    if (num(s.shake)) shake *= s.shake;
    if (num(s.zoom)) zoom *= s.zoom;
    if (num(s.hitstop)) hitstop *= s.hitstop;
    if (num(s.light)) light *= s.light;
    if (num(s.flash)) flash *= s.flash;
    if (num(s.saturation)) saturation *= s.saturation;
    if (num(s.brightness)) brightness *= s.brightness;
    if (num(s.hue)) hue += s.hue;
    if (num(s.wind)) wind = s.wind;
    if (num(s.spin)) spin = s.spin;
    if (num(s.order)) order = s.order;
    if (num(s.delay)) delay = hold(s.delay, 0, 60);
    if (typeof s.mirror === 'boolean' || s.mirror === 'x') mirror = s.mirror;
    if (typeof s.reduced === 'boolean') reduced = s.reduced;
    if (num(s.lift)) lift = s.lift;
    if (num(s.jitter)) jitter = hold(s.jitter, 0, 1);
    if (num(s.edge)) edge = hold(s.edge, 0, 1);
    if (num(s.outline)) outline = hold(s.outline, 0, 0.5);
    if (num(s.pixel)) pixel = hold(s.pixel, 0, 16);
    if (num(s.fps)) fps = hold(s.fps, 0, 120);
    if (num(s.chunk)) chunk = hold(s.chunk, 0.25, 4);
    if (num(s.solid)) solid = hold(s.solid, 0, 1);
    if (s.backdrop === 'dark' || s.backdrop === 'light') backdrop = s.backdrop;
    if (isTheme(s.theme)) theme = s.theme;
    if (isBlend(s.blend)) blend = s.blend;
    if (s.floor === null) floor = null;
    else if (s.floor && typeof s.floor === 'object' && num(s.floor.y)) {
      floor = { y: s.floor.y, bounce: hold(num(s.floor.bounce) ? s.floor.bounce : 0.45, 0, 1), friction: hold(num(s.floor.friction) ? s.floor.friction : 0.35, 0, 1) };
    }
    if (s.clip === null) clip = null;
    else if (isClip(s.clip)) clip = s.clip;
    if (s.font && typeof s.font === 'object') {
      const f: { family?: string; weight?: number; outline?: number } = { ...(font ?? {}) };
      if (typeof s.font.family === 'string' && s.font.family !== '') f.family = s.font.family;
      if (num(s.font.weight)) f.weight = hold(s.font.weight, 100, 900);
      if (num(s.font.outline)) f.outline = hold(s.font.outline, 0, 1);
      font = f;
    }
    if (isColors(s.colors)) (colors ??= []).push(s.colors);
    if (s.shapes && typeof s.shapes === 'object') {
      // A kind is drawn as a mark or as a picture: the nearest of either wins and clears the other.
      for (const kind of Object.keys(s.shapes) as ThemedSprite[]) {
        const to: unknown = s.shapes[kind];
        if (isPicture(to)) { (pictures ??= {})[kind] = to; if (shapes) delete shapes[kind]; }
        else if (isMark(to)) { (shapes ??= {})[kind] = to; if (pictures) delete pictures[kind]; }
      }
    }
    if (s.params && typeof s.params === 'object') params = { ...(params ?? {}), ...s.params };
    if (pair(s.stretch) && s.stretch[0] > 0 && s.stretch[1] > 0) {
      stretch = [hold((stretch?.[0] ?? 1) * s.stretch[0], 0.1, 10), hold((stretch?.[1] ?? 1) * s.stretch[1], 0.1, 10)];
    }
    if (s.sounds && typeof s.sounds === 'object') {
      for (const from of Object.keys(s.sounds) as SoundName[]) {
        const to = s.sounds[from];
        if (!SOUND_NAMES.includes(from)) continue;
        const named = typeof to === 'string' && SOUND_NAMES.includes(to);
        const asset = typeof to === 'object' && to !== null && (typeof to.url === 'string' || to.buffer != null);
        if (to === false || named || asset || typeof to === 'function') (sounds ??= {})[from] = to;
      }
    }
    if (s.parts && typeof s.parts === 'object') {
      parts ??= {};
      for (const name of Object.keys(s.parts)) {
        const from: PartStyle | undefined = s.parts[name];
        if (!from || typeof from !== 'object') continue;
        const to = (parts[name] ??= newPart());
        if (typeof from.off === 'boolean') to.off = from.off;
        if (num(from.size)) to.size *= from.size;
        if (num(from.opacity)) to.opacity *= from.opacity;
        if (num(from.glow)) to.glow *= from.glow;
        if (num(from.density)) to.density *= from.density;
        if (num(from.hue)) to.hue += from.hue;
        if (num(from.saturation)) to.saturation *= from.saturation;
        if (num(from.brightness)) to.brightness *= from.brightness;
        if (num(from.delay)) to.delay += from.delay;
        if (num(from.speed) && from.speed > 0) to.speed *= from.speed;
        if (pair(from.offset)) { to.dx += from.offset[0]; to.dy += from.offset[1]; }
        if (num(from.rotation)) to.rot += from.rotation;
        if (pair(from.stretch) && from.stretch[0] > 0 && from.stretch[1] > 0) { to.sx *= from.stretch[0]; to.sy *= from.stretch[1]; }
        if (isMark(from.sprite) || isPicture(from.sprite)) to.sprite = from.sprite;
        if (isBlend(from.blend)) to.blend = from.blend;
        if (isColors(from.colors)) to.colors.push(from.colors);
      }
    }
  }
  if (parts) {
    for (const name of Object.keys(parts)) {
      const p = parts[name];
      if (!p) continue;
      p.size = hold(p.size, 0, 8); p.opacity = hold(p.opacity, 0, 1); p.glow = hold(p.glow, 0, 4); p.density = hold(p.density, 0, 2);
      p.saturation = hold(p.saturation, 0, 4); p.brightness = hold(p.brightness, 0, 4);
      p.delay = hold(p.delay, -10, 10); p.speed = hold(p.speed, 0.1, 10); p.sx = hold(p.sx, 0.1, 10); p.sy = hold(p.sy, 0.1, 10);
    }
  }
  return {
    // A scale of 0 or less would turn the effect inside out or to nothing: it counts as not given, as before.
    scale: scale > 0 ? scale : 1,
    intensity: hold(intensity, 0.25, 3), speed: hold(speed, 0.1, 10), opacity: hold(opacity, 0, 1),
    glow: hold(glow, 0, 4), density: hold(density, 0, 2), particleSize: hold(particleSize, 0.1, 8), gravity: hold(gravity, -4, 4),
    wind: hold(wind, -200, 200), spin: hold(spin, -60, 60),
    volume: hold(volume, 0, 4), pitch: hold(pitch, 0.25, 4), shake: hold(shake, 0, 4), zoom: hold(zoom, 0, 4), hitstop: hold(hitstop, 0, 4),
    light: hold(light, 0, 4), flash: hold(flash, 0, 1), hue, saturation: hold(saturation, 0, 4), brightness: hold(brightness, 0, 4), order,
    mirror, reduced, stretch: stretch && (stretch[0] !== 1 || stretch[1] !== 1) ? stretch : null,
    delay, sounds, colors: colors ?? [], shapes, pictures, lift, jitter, backdrop, theme, edge, outline, pixel, fps, chunk, solid, font,
    blend, floor, clip, parts, params,
  };
}

function isColors(c: unknown): c is Colors {
  return typeof c === 'string' || typeof c === 'number' || Array.isArray(c) || (typeof c === 'object' && c !== null);
}

/** A clip that names a usable region: a box with a size, or a circle with a radius. */
function isClip(c: unknown): c is Clip {
  if (typeof c !== 'object' || c === null) return false;
  const k = c as Clip;
  const box = Array.isArray(k.box) && k.box.length >= 4 && k.box.every(num) && (k.box[2] ?? 0) > 0 && (k.box[3] ?? 0) > 0;
  const circle = Array.isArray(k.circle) && k.circle.length >= 3 && k.circle.every(num) && (k.circle[2] ?? 0) > 0;
  return box || circle;
}

/** Enough of a theme to draw with: a game may pass one it wrote, so the fields the core reads are checked. */
function isTheme(t: unknown): t is Theme {
  if (typeof t !== 'object' || t === null) return false;
  const th = t as Partial<Theme>;
  return typeof th.roles === 'object' && th.roles !== null && typeof th.sprites === 'object' && th.sprites !== null &&
    num(th.edge) && num(th.outline) && num(th.glow) && num(th.fps) && num(th.pixel) && num(th.chunk) &&
    typeof th.sound === 'object' && th.sound !== null && typeof th.font === 'object' && th.font !== null;
}

/**
 * A colour to channels in 0..1, or null when it is not one. Read: '#rgb', '#rrggbb' (the # may be left out),
 * 'rgb(255, 45, 149)', and a whole number from 0 to 0xffffff, the way game engines write colours.
 */
export function parseColor(value: unknown): Rgb | null {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffff) return null;
    return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (m && m[1]) {
    const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
    const n = Number.parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const f = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(text);
  if (f) {
    const r = Number(f[1]); const g = Number(f[2]); const b = Number(f[3]);
    if (r <= 255 && g <= 255 && b <= 255) return [r / 255, g / 255, b / 255];
  }
  return null;
}

function toHsl(c: Rgb): [number, number, number] {
  const max = Math.max(c[0], c[1], c[2]);
  const min = Math.min(c[0], c[1], c[2]);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
  return [h / 6, Math.min(1, s), l];
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const k = (n: number): number => (n + ((h % 1) + 1) * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

const toward = (c: Rgb, target: number, t: number): Rgb => [c[0] + (target - c[0]) * t, c[1] + (target - c[1]) * t, c[2] + (target - c[2]) * t];

/** The second colour worked out from the main one: a neighbouring hue, a little deeper or lighter. */
function companion(main: Rgb, turn: number, lighten: number): Rgb {
  const [h, s, l] = toHsl(main);
  // A grey has no hue to turn: its companion is a lighter or darker grey.
  return fromHsl(h + turn, s, hold(l + lighten, 0.08, 0.94));
}

/** The roles an effect paints with. `dark`, `light` and `ink` are the theme's smoke, paper and outline: left alone. */
const MAIN_ROLES: readonly Role[] = ['primary', 'good', 'bad', 'gold'];

/** An exact colour over life: stops sorted by `at` (0 the start of a particle's or a layer's life, 1 its end). */
export type Ramp = readonly { at: number; rgb: Rgb }[];

/** Colour stops ([{ at, color }, ...]) as a ramp, or null when `colors` is not a list of stops. */
export function rampOf(colors: unknown): Ramp | null {
  if (!Array.isArray(colors) || colors.length === 0) return null;
  const out: { at: number; rgb: Rgb }[] = [];
  for (const stop of colors as readonly unknown[]) {
    if (typeof stop !== 'object' || stop === null || !('color' in stop)) return null;
    const s = stop as { at?: unknown; color?: unknown };
    const rgb = parseColor(s.color);
    if (rgb && num(s.at)) out.push({ at: hold(s.at, 0, 1), rgb });
  }
  return out.length > 0 ? out.sort((a, b) => a.at - b.at) : null;
}

/** The colour of a ramp at `u`, written to `out`. */
export function rampAt(ramp: Ramp, u: number, out: [number, number, number]): void {
  const first = ramp[0];
  const last = ramp[ramp.length - 1];
  if (!first || !last) return;
  if (u <= first.at) { out[0] = first.rgb[0]; out[1] = first.rgb[1]; out[2] = first.rgb[2]; return; }
  if (u >= last.at) { out[0] = last.rgb[0]; out[1] = last.rgb[1]; out[2] = last.rgb[2]; return; }
  let i = 1;
  while (i < ramp.length - 1 && (ramp[i]?.at ?? 1) < u) i += 1;
  const a = ramp[i - 1] ?? first;
  const b = ramp[i] ?? last;
  const t = b.at > a.at ? (u - a.at) / (b.at - a.at) : 0;
  out[0] = a.rgb[0] + (b.rgb[0] - a.rgb[0]) * t; out[1] = a.rgb[1] + (b.rgb[1] - a.rgb[1]) * t; out[2] = a.rgb[2] + (b.rgb[2] - a.rgb[2]) * t;
}

const rampRgb = (ramp: Ramp, u: number): Rgb => { const out: [number, number, number] = [0, 0, 0]; rampAt(ramp, u, out); return out; };

/**
 * A colour table with `colors` applied. One colour or a list recolours the whole effect: the main colour takes the
 * place of whichever main role the effect paints with (primary, good, bad, gold), the second and highlight colours
 * are worked out when not given, and the hot core is the main colour pulled most of the way to white. A list of
 * stops gives the roles the gradient's own colours (its start is the hot core, its middle the main colour, its end
 * the second colour), so shapes and anything else painted by role follow it too. An object sets exactly the roles
 * it names. `onLight`: the effect is drawn over a light background, where a core near white would vanish, so the
 * core worked out from one colour is that colour made deep instead, as the themes' own light-background colours are.
 */
export function recolour(rgb: Readonly<Record<Role, Rgb>>, colors: Colors, onLight = false): Record<Role, Rgb> {
  const out = { ...rgb };
  const ramp = rampOf(colors);
  if (ramp) {
    const main = rampRgb(ramp, 0.5);
    for (const role of MAIN_ROLES) out[role] = main;
    out.core = rampRgb(ramp, 0);
    out.accent = rampRgb(ramp, 0.25);
    out.secondary = rampRgb(ramp, 1);
    return out;
  }
  if (typeof colors === 'string' || typeof colors === 'number' || Array.isArray(colors)) {
    const list: readonly unknown[] = Array.isArray(colors) ? colors : [colors];
    const main = parseColor(list[0]);
    if (!main) return out;
    for (const role of MAIN_ROLES) out[role] = main;
    out.secondary = parseColor(list[1]) ?? companion(main, -30 / 360, -0.08);
    out.accent = parseColor(list[2]) ?? companion(main, 30 / 360, 0.1);
    out.core = parseColor(list[3]) ?? (onLight ? toward(main, 0, 0.5) : toward(main, 1, 0.78));
    return out;
  }
  const named = colors as Partial<Record<Role, unknown>>;
  for (const role of Object.keys(named) as Role[]) {
    if (!(role in rgb)) continue;
    const c = parseColor(named[role]);
    if (c) out[role] = c;
  }
  return out;
}

/** One colour turned round the colour wheel, made more or less vivid, lighter or darker. */
function tone(c: Rgb, hue: number, saturation: number, brightness: number): Rgb {
  const [h, s, l] = toHsl(c);
  return fromHsl(h + hue / 360, hold(s * saturation, 0, 1), hold(l * brightness, 0, 1));
}

/** Every colour but the outline ink, toned. */
function toned(rgb: Readonly<Record<Role, Rgb>>, hue: number, saturation: number, brightness: number): Record<Role, Rgb> {
  const out = { ...rgb };
  for (const role of Object.keys(rgb) as Role[]) if (role !== 'ink') out[role] = tone(rgb[role], hue, saturation, brightness);
  return out;
}

/**
 * The colours and the colour over life after a list of recolours (outermost first) and a tone. A whole recolour
 * that is not a list of stops takes the place of an earlier ramp; one that only names roles leaves it.
 */
function painted(base: Look, list: readonly Colors[], hue: number, saturation: number, brightness: number): { rgb: Record<Role, Rgb>; ramp: Ramp | undefined } {
  let rgb: Record<Role, Rgb> = base.rgb;
  let ramp: Ramp | undefined = base.ramp;
  for (const c of list) {
    const before = rgb;
    rgb = recolour(rgb, c, base.backdrop === 'light');
    const r = rampOf(c);
    if (r) ramp = r;
    else if ((typeof c !== 'object' || Array.isArray(c)) && rgb.primary !== before.primary) ramp = undefined;
  }
  if (hue !== 0 || saturation !== 1 || brightness !== 1) {
    rgb = toned(rgb, hue, saturation, brightness);
    if (ramp) ramp = ramp.map((s) => ({ at: s.at, rgb: tone(s.rgb, hue, saturation, brightness) }));
  }
  return { rgb, ramp };
}

/**
 * The theme a play draws in: the game's, or the one the style names, with the style's own edge, outline, pixel size,
 * frame rate, chunk, solid and font in place of the theme's. The same object comes back when nothing was changed.
 */
export function styledTheme(game: Theme, st: Style): Theme {
  const t = st.theme ?? game;
  if (st.edge === null && st.outline === null && st.pixel === null && st.fps === null && st.chunk === null && st.solid === null && !st.font) return t;
  return {
    ...t, edge: st.edge ?? t.edge, outline: st.outline ?? t.outline, pixel: st.pixel ?? t.pixel, fps: st.fps ?? t.fps,
    chunk: st.chunk ?? t.chunk, solid: st.solid ?? t.solid, font: st.font ? { ...t.font, ...st.font } : t.font,
  };
}

/**
 * The look a play draws with: the theme's (and element's) look with the style's colours, glow, shapes, pictures,
 * blend and forces. `floor` is the style's floor already brought into the effect's own units, or null.
 */
export function styledLook(base: Look, st: Style, floor: { y: number; bounce: number; friction: number } | null = null): Look {
  const tones = st.hue !== 0 || st.saturation !== 1 || st.brightness !== 1;
  if (st.colors.length === 0 && !tones && st.glow === 1 && !st.shapes && !st.pictures && st.lift === null && st.jitter === null &&
    st.gravity === 1 && st.wind === 0 && !st.blend && !floor) return base;
  const { rgb, ramp } = painted(base, st.colors, st.hue, st.saturation, st.brightness);
  const look: Look = {
    // Glow is the share of a mark drawn as added light, so it tops out at 1.
    ...base, rgb, glow: Math.min(1, base.glow * st.glow),
    sprites: st.shapes ? { ...base.sprites, ...st.shapes } : base.sprites,
    lift: st.lift ?? base.lift, jitter: st.jitter ?? base.jitter, gravity: base.gravity * st.gravity, wind: base.wind + st.wind,
  };
  // Left out when not given, so a look nothing was asked of carries no extra fields.
  if (ramp) look.ramp = ramp; else delete look.ramp;
  if (st.colors.length > 0) look.recoloured = true;
  if (st.blend) look.blend = st.blend;
  if (st.pictures) look.pictures = { ...(base.pictures ?? {}), ...st.pictures };
  if (floor) look.floor = floor;
  return look;
}

/** The look one named part draws with: the play's look with the part's own colours, tone, glow, blend and mark. */
export function partLook(look: Look, part: PartMods | undefined): Look {
  if (!part) return look;
  const tones = part.hue !== 0 || part.saturation !== 1 || part.brightness !== 1;
  if (part.colors.length === 0 && !tones && part.glow === 1 && !part.blend && !part.sprite) return look;
  const { rgb, ramp } = painted(look, part.colors, part.hue, part.saturation, part.brightness);
  const out: Look = { ...look, rgb, glow: Math.min(1, look.glow * part.glow) };
  if (ramp) out.ramp = ramp; else delete out.ramp;
  if (part.colors.length > 0) out.recoloured = true;
  if (part.blend) out.blend = part.blend;
  if (part.sprite) out.mark = part.sprite;
  return out;
}
