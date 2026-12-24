import { resolveTelegraphSec } from '@engine';

// ── World & arena ────────────────────────────────────────────────────────────
export const WORLD_W = 960;
export const WORLD_H = 640;
export const ARENA_LEFT = 144;
export const ARENA_RIGHT = 816;
export const ARENA_TOP = 120;
export const ARENA_BOTTOM = 520;
export const ARENA_CX = 480;
export const ARENA_CY = 320;
export const CORE_X = 480;
export const CORE_Y = 320;

// ── Telegraphs (every attack wind-up >= 0.58s via resolveTelegraphSec) ──────
export const TELEGRAPH_SEC = Math.max(0.58, resolveTelegraphSec(0.62));
export const WISP_WINDUP = TELEGRAPH_SEC;
export const SENTINEL_WINDUP = Math.max(0.58, resolveTelegraphSec(0.74));
export const MORTAR_WINDUP = Math.max(0.58, resolveTelegraphSec(0.95));
export const MORTAR_FLIGHT = 0.55;
export const MORTAR_RADIUS = 64;
export const BOSS_NOVA_WINDUP = Math.max(0.58, resolveTelegraphSec(0.85));
export const BOSS_STORM_WINDUP = Math.max(0.58, resolveTelegraphSec(0.8));
export const BOSS_SUMMON_WINDUP = Math.max(0.58, resolveTelegraphSec(0.7));

// ── Hero tuning ──────────────────────────────────────────────────────────────
export const HERO_RADIUS = 16;
export const HERO_SPEED = 236;
export const HERO_MAX_HP = 100;
export const BOLT_CD = 0.185;
export const BOLT_SPEED = 570;
export const BOLT_DMG = 13;
export const BOLT_LIFE = 0.9;
export const BOLT_RADIUS = 5;
export const SLASH_CD = 0.82;
export const SLASH_TIME = 0.22;
export const SLASH_RANGE = 92;
export const SLASH_HALF_ARC = 1.2;
export const SLASH_DMG = 34;
export const DASH_CD = 1.3;
export const DASH_TIME = 0.17;
export const DASH_SPEED = 660;
export const DASH_IFRAMES = 0.36;
export const OVERDRIVE_CD = 7.0;
export const OVERDRIVE_RANGE = 430;
export const OVERDRIVE_TARGETS = 5;
export const OVERDRIVE_DMG = 44;
export const SHIELD_TIME = 6.0;
export const SHIELD_REDUCTION = 0.5;
export const SHIELD_BLOCK_RADIUS = 46;
export const SHIELD_ORBIT_RADIUS = 52;
export const SHIELD_ORBIT_CD = 0.4;
export const SHIELD_ORBIT_DMG = 16;

// ── Core, pickups, combo ─────────────────────────────────────────────────────
export const CORE_MAX_HP = 100;
export const CORE_DRAIN_CD = 0.55;
export const CORE_REGEN = 0.8;
export const PICKUP_MAGNET = 112;
export const PICKUP_COLLECT = 26;
export const PICKUP_VALUE_MOTE = 15;
export const PICKUP_VALUE_HEAL = 20;
export const PICKUP_SURGE_CD = 3.0;
export const COMBO_WINDOW = 3.6;

export function multiplierFor(combo: number): number {
  return 1 + Math.min(2, Math.floor(combo / 5) * 0.5);
}

// ── Waves ────────────────────────────────────────────────────────────────────
export const TOTAL_WAVES = 9;
export const WAVE_SEC = 20;
export const WAVE_MIN_SEC = 14;

export type EnemyKind = 'wisp' | 'sentinel' | 'mortar' | 'boss';
export type AddKind = 'wisp' | 'sentinel' | 'mortar';
export type HazardKind = 'mortar' | 'nova' | 'storm' | 'sector';
export type PickupKind = 'mote' | 'heal' | 'surge';

export interface WaveDef {
  readonly adds: Partial<Record<AddKind, number>>;
  readonly maxActive: number;
  readonly interval: number;
  readonly boss: boolean;
  readonly bossHp: number;
}

export const WAVES: readonly WaveDef[] = [
  { adds: { wisp: 8 }, maxActive: 4, interval: 1.15, boss: false, bossHp: 0 },
  { adds: { wisp: 7, sentinel: 2 }, maxActive: 5, interval: 1.05, boss: false, bossHp: 0 },
  { adds: { wisp: 5, sentinel: 2 }, maxActive: 6, interval: 1.0, boss: true, bossHp: 340 },
  { adds: { wisp: 7, sentinel: 3, mortar: 2 }, maxActive: 6, interval: 0.95, boss: false, bossHp: 0 },
  { adds: { wisp: 5, sentinel: 2, mortar: 2 }, maxActive: 6, interval: 0.92, boss: true, bossHp: 470 },
  { adds: { wisp: 8, sentinel: 3, mortar: 3 }, maxActive: 7, interval: 0.88, boss: false, bossHp: 0 },
  { adds: { wisp: 6, sentinel: 3, mortar: 2 }, maxActive: 7, interval: 0.85, boss: true, bossHp: 600 },
  { adds: { wisp: 9, sentinel: 4, mortar: 3 }, maxActive: 7, interval: 0.82, boss: false, bossHp: 0 },
  { adds: { wisp: 7, sentinel: 3, mortar: 3 }, maxActive: 7, interval: 0.78, boss: true, bossHp: 760 },
];

export function waveDef(wave: number): WaveDef {
  const idx = Math.max(0, Math.min(WAVES.length - 1, wave - 1));
  const def = WAVES[idx];
  return def ?? WAVES[0]!;
}

export interface EnemyStats {
  readonly hp: number;
  readonly shield: number;
  readonly radius: number;
  readonly speed: number;
  readonly dmg: number;
  readonly score: number;
}

export function enemyStats(kind: EnemyKind, wave: number, bossHp = 340): EnemyStats {
  switch (kind) {
    case 'wisp':
      return { hp: Math.round(24 + wave * 2.4), shield: 0, radius: 13, speed: 108 + wave * 3.5, dmg: 8, score: 20 };
    case 'sentinel':
      return { hp: Math.round(46 + wave * 4.5), shield: Math.round(30 + wave * 2.5), radius: 20, speed: 52 + wave * 1.5, dmg: 9, score: 45 };
    case 'mortar':
      return { hp: Math.round(96 + wave * 8), shield: 0, radius: 24, speed: 38 + wave * 1.2, dmg: 16, score: 70 };
    case 'boss':
      return { hp: bossHp, shield: 0, radius: 34, speed: 50 + wave * 1.5, dmg: 16, score: 260 };
  }
}

// ── Gallery layout (2-row studio pedestals) ─────────────────────────────────
export const GALLERY_ROW1_Y = 172;
export const GALLERY_ROW2_Y = 428;

export interface GallerySpot {
  readonly key: string;
  readonly x: number;
}

export const GALLERY_ROW1: readonly GallerySpot[] = [
  { key: 'hero', x: 84 },
  { key: 'wisp', x: 194 },
  { key: 'sentinel', x: 304 },
  { key: 'mortar', x: 414 },
  { key: 'boss', x: 548 },
  { key: 'core', x: 678 },
  { key: 'pickups', x: 806 },
];

export const GALLERY_ROW2: readonly GallerySpot[] = [
  { key: 'muzzle', x: 66 },
  { key: 'slash', x: 184 },
  { key: 'spark', x: 302 },
  { key: 'countdown', x: 420 },
  { key: 'blast', x: 538 },
  { key: 'dash', x: 656 },
  { key: 'lightning', x: 774 },
  { key: 'shield', x: 892 },
];

export function gallerySpot(row: readonly GallerySpot[], key: string): number {
  const found = row.find((s) => s.key === key);
  return found ? found.x : ARENA_CX;
}

// ── Palette & VFX hex strings ────────────────────────────────────────────────
export const PAL = {
  voidTop: 0x05060f,
  voidBot: 0x0b0b1e,
  monolith: 0x12152b,
  monolithEdge: 0x27305a,
  deckEdge: 0x101728,
  deckRim: 0x2c3a5e,
  deckTrim: 0x18233d,
  pylonBase: 0x1a2440,
  pylonPlate: 0x32446b,
  slate: 0x3d4f78,
  cyan: 0x35f2ff,
  cyanBright: 0xbdfbff,
  cyanDeep: 0x0c6f8f,
  violet: 0xa855f7,
  magenta: 0xff2a85,
  gold: 0xffd166,
  green: 0x6dffb0,
  orange: 0xff9a3d,
  red: 0xff3b5c,
  white: 0xffffff,
  heroArmor: 0x16213c,
  heroPlate: 0x3b4f7a,
  heroTrim: 0x6f8fc4,
  steel: 0x263352,
  steelLight: 0x51688f,
  iron: 0x3a2a3a,
  ember: 0xff7a3d,
} as const;

export const FX = {
  cyan: '#35f2ff',
  cyanBright: '#e6fbff',
  cyanSoft: '#8ff8ff',
  violet: '#a855f7',
  magenta: '#ff2a85',
  gold: '#ffd166',
  green: '#6dffb0',
  orange: '#ff9a3d',
  red: '#ff3b5c',
  white: '#ffffff',
} as const;
