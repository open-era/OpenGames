import { resolveTelegraphSec } from '@engine';

/** Pure content & tuning tables for Aether Bastion (no DOM, no randomness, no clocks). */

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'warden' | 'warden-prime';

export const ARENA_W = 1200;
export const ARENA_H = 680;
export const VIEW_W = 640;
export const VIEW_H = 360;
export const ARENA_MARGIN = 26;
export const CORE_X = 600;
export const CORE_Y = 156;
export const CORE_RADIUS = 24;
export const CORE_PEDESTAL_Y = 20;
export const CORE_MAX_HP = 100;
export const CORE_HEAL_RADIUS = 96;
export const TOTAL_RUN_SEC = 180;
export const MAX_ALIVE_ENEMIES = 26;

export const PLAYER_MAX_HP = 100;
export const PLAYER_SPEED = 180;
export const PLAYER_RADIUS = 12;
/** Player-favoring 80/125 hitboxes: hurtbox is 0.8x visual, damaging hitboxes are 1.25x. */
export const PLAYER_HURTBOX_SCALE = 0.8;
export const PLAYER_HURT_RADIUS = PLAYER_RADIUS * PLAYER_HURTBOX_SCALE;
export const ATTACK_HITBOX_SCALE = 1.25;

export const DASH_SPEED = 575;
export const DASH_TIME = 0.2;
export const DASH_IFRAMES = 0.3;
export const DASH_CD = 0.78;

export const BOLT_SPEED = 490;
export const BOLT_LIFE = 0.84;
export const BOLT_RADIUS = 5;
export const BOLT_DMG = 15;
export const BOLT_CRIT_CHANCE = 0.16;
export const BOLT_CRIT_MULT = 1.75;
export const FIRE_INTERVAL = 0.255;
export const FIRE_INTERVAL_OVERDRIVE = 0.15;

export const SLASH_RANGE = 60;
export const SLASH_ARC = 2.05;
export const SLASH_DMG = 29;
export const SLASH_CD = 0.52;
export const SLASH_AUTO_RANGE = 62;

export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_DURATION = 3.4;
export const OVERDRIVE_PULSE_RADIUS = 124;
export const OVERDRIVE_PULSE_DMG = 40;
export const OVERDRIVE_BOLT_DMG = 24;
export const OVERDRIVE_BOLT_INTERVAL = 0.2;
export const OVERDRIVE_BOLT_RANGE = 360;
export const OVERDRIVE_BOLT_TARGETS = 4;
export const OVERDRIVE_SHIELD = 45;

export const COMBO_WINDOW = 4.0;
export const COMBO_STEP = 0.15;
export const COMBO_CAP = 20;

export const ENERGY_PER_BOLT_HIT = 2.6;
export const ENERGY_PER_SLASH_HIT = 5.5;
export const ENERGY_PER_KILL = 6;
export const ENERGY_PER_SHARD = 5;

const pacing = 'brisk-arcade' as const;
/** Every enemy strike is telegraphed at >= 0.58s (studio floor 0.55s) before active damage. */
function telegraph(baseSec: number): number {
  return Math.max(0.58, resolveTelegraphSec(baseSec, pacing));
}
export const TELEGRAPH = {
  wisp: telegraph(0.68),
  bash: telegraph(0.82),
  mortar: telegraph(1.18),
  lightning: telegraph(1.06),
  pulse: telegraph(0.96),
} as const;

export interface EnemyStats {
  readonly label: string;
  readonly hp: number;
  readonly speed: number;
  readonly radius: number;
  readonly score: number;
  readonly drainCorePerSec: number;
  readonly contactDamage: number;
  readonly shards: number;
  readonly healChance: number;
}

export const ENEMY_STATS: Readonly<Record<EnemyKind, EnemyStats>> = {
  wisp: { label: 'Swarm Wisp', hp: 26, speed: 96, radius: 13, score: 25, drainCorePerSec: 1.2, contactDamage: 10, shards: 1, healChance: 0.06 },
  sentinel: { label: 'Shielded Sentinel', hp: 86, speed: 58, radius: 19, score: 70, drainCorePerSec: 2.2, contactDamage: 16, shards: 2, healChance: 0.2 },
  brute: { label: 'Mortar Brute', hp: 150, speed: 38, radius: 24, score: 115, drainCorePerSec: 2.6, contactDamage: 0, shards: 3, healChance: 0.34 },
  warden: { label: 'Storm Warden', hp: 520, speed: 46, radius: 30, score: 520, drainCorePerSec: 3.4, contactDamage: 0, shards: 8, healChance: 1 },
  'warden-prime': { label: 'Storm Warden Prime', hp: 820, speed: 52, radius: 32, score: 900, drainCorePerSec: 4.2, contactDamage: 0, shards: 12, healChance: 1 },
};

export const MORTAR_RADIUS = 62;
export const MORTAR_DAMAGE = 24;
export const MORTAR_CORE_DAMAGE = 16;
export const LIGHTNING_ZONE_RADIUS = 42;
export const LIGHTNING_DAMAGE = 18;
export const LIGHTNING_CORE_DAMAGE = 10;
export const PULSE_RADIUS = 138;
export const PULSE_DAMAGE = 20;
export const PULSE_CORE_DAMAGE = 14;

export type WaveGroupKind = EnemyKind;

export interface SpawnGroup {
  readonly kind: WaveGroupKind;
  readonly count: number;
  readonly interval: number;
  readonly delay: number;
}

export interface WaveDef {
  readonly index: number;
  readonly title: string;
  readonly subtitle: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly groups: readonly SpawnGroup[];
}

export const WAVES: readonly WaveDef[] = [
  {
    index: 1, title: 'FIRST LIGHT', subtitle: 'Wisps breach the outer runes', startSec: 0, endSec: 22,
    groups: [
      { kind: 'wisp', count: 6, interval: 0.72, delay: 0.8 },
      { kind: 'wisp', count: 5, interval: 0.7, delay: 7.2 },
      { kind: 'wisp', count: 6, interval: 0.6, delay: 13.8 },
    ],
  },
  {
    index: 2, title: 'SHIELDWALL', subtitle: 'Sentinels advance behind aegis plates', startSec: 22, endSec: 52,
    groups: [
      { kind: 'sentinel', count: 2, interval: 2.0, delay: 0.9 },
      { kind: 'wisp', count: 7, interval: 0.6, delay: 2.0 },
      { kind: 'sentinel', count: 3, interval: 1.9, delay: 11.5 },
      { kind: 'wisp', count: 7, interval: 0.55, delay: 16.5 },
      { kind: 'sentinel', count: 2, interval: 2.0, delay: 24.5 },
    ],
  },
  {
    index: 3, title: 'THE STORM WARDEN', subtitle: 'A mini-boss descends on chained lightning', startSec: 52, endSec: 88,
    groups: [
      { kind: 'warden', count: 1, interval: 1.0, delay: 1.0 },
      { kind: 'wisp', count: 6, interval: 0.8, delay: 5.0 },
      { kind: 'brute', count: 2, interval: 2.6, delay: 8.5 },
      { kind: 'sentinel', count: 2, interval: 2.3, delay: 14.0 },
      { kind: 'wisp', count: 6, interval: 0.7, delay: 20.0 },
      { kind: 'brute', count: 1, interval: 1.0, delay: 27.0 },
    ],
  },
  {
    index: 4, title: 'CROSSFIRE', subtitle: 'Mortar brutes lock the sanctuary', startSec: 88, endSec: 114,
    groups: [
      { kind: 'brute', count: 3, interval: 2.1, delay: 1.0 },
      { kind: 'wisp', count: 9, interval: 0.5, delay: 1.6 },
      { kind: 'sentinel', count: 3, interval: 1.9, delay: 7.5 },
      { kind: 'wisp', count: 8, interval: 0.48, delay: 13.5 },
      { kind: 'brute', count: 1, interval: 1.0, delay: 19.5 },
    ],
  },
  {
    index: 5, title: 'SIEGE CHORUS', subtitle: 'Every archetype converges on the core', startSec: 114, endSec: 140,
    groups: [
      { kind: 'sentinel', count: 4, interval: 1.7, delay: 0.8 },
      { kind: 'brute', count: 3, interval: 2.1, delay: 2.6 },
      { kind: 'wisp', count: 11, interval: 0.45, delay: 4.5 },
      { kind: 'sentinel', count: 2, interval: 1.9, delay: 11.0 },
      { kind: 'brute', count: 2, interval: 2.2, delay: 12.5 },
      { kind: 'wisp', count: 6, interval: 0.55, delay: 17.0 },
    ],
  },
  {
    index: 6, title: 'WARDEN PRIME', subtitle: 'Defeat the Storm Warden Prime to secure the bastion', startSec: 140, endSec: TOTAL_RUN_SEC,
    groups: [
      { kind: 'warden-prime', count: 1, interval: 1.0, delay: 0.8 },
      { kind: 'wisp', count: 8, interval: 0.8, delay: 5.5 },
      { kind: 'sentinel', count: 2, interval: 2.2, delay: 11.0 },
      { kind: 'brute', count: 2, interval: 2.4, delay: 15.0 },
      { kind: 'wisp', count: 6, interval: 0.7, delay: 22.0 },
    ],
  },
];

export function waveForTime(t: number): WaveDef {
  for (let i = WAVES.length - 1; i >= 0; i -= 1) {
    const wave = WAVES[i];
    if (wave && t >= wave.startSec) return wave;
  }
  const first = WAVES[0];
  if (!first) throw new Error('WAVES table is empty');
  return first;
}

export function isBossKind(kind: EnemyKind): boolean {
  return kind === 'warden' || kind === 'warden-prime';
}

/** Palette constants shared by sim (event colors) and renderer. */
export const COLORS = {
  cyan: 0x35e8ff,
  cyanSoft: 0x7df6ff,
  cyanDeep: 0x1b8bd6,
  electric: 0x4f8dff,
  violet: 0x8b5cf6,
  violetDeep: 0x3a1e86,
  magenta: 0xff3d9a,
  magentaSoft: 0xff7ac2,
  gold: 0xffd166,
  goldDeep: 0xb8862b,
  emerald: 0x4ade80,
  emeraldSoft: 0x9af5b6,
  hazard: 0xff6a3d,
  hazardAmber: 0xffb05c,
  danger: 0xff4d6d,
  ink: 0x0b1024,
  slate: 0x334155,
  slateLight: 0x9fb3c8,
} as const;
