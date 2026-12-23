import { resolveTelegraphSec } from '@engine';

export const WORLD_W = 960;
export const WORLD_H = 640;

export const ARENA_MIN_X = 144;
export const ARENA_MAX_X = 816;
export const ARENA_MIN_Y = 120;
export const ARENA_MAX_Y = 520;

export const CORE_X = 480;
export const CORE_Y = 320;
export const CORE_RADIUS = 30;
export const CORE_MAX_HP = 320;

export const PLAYER_MAX_HP = 120;
export const PLAYER_SPEED = 236;
export const PLAYER_DASH_SPEED = 690;
export const PLAYER_DASH_DURATION = 0.18;
export const PLAYER_DASH_IFRAMES = 0.32;
export const PLAYER_DASH_CD = 1.3;
export const PLAYER_VISUAL_RADIUS = 20;
export const PLAYER_HURT_RADIUS = 15; // 80% forgiving hurtbox

export const BOLT_COOLDOWN = 0.17;
export const BOLT_SPEED = 640;
export const BOLT_DAMAGE = 20;
export const BOLT_RADIUS = 7;

export const SLASH_COOLDOWN = 0.52;
export const SLASH_RANGE = 112;
export const SLASH_ARC_RAD = 1.55;
export const SLASH_DAMAGE = 42;

export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_START = 60;
export const OVERDRIVE_SHIELD_SEC = 4.4;
export const OVERDRIVE_HEAL_SEC = 2.6;
export const OVERDRIVE_LIGHTNING_TARGETS = 5;
export const OVERDRIVE_LIGHTNING_DMG = 95;

export const HITBOX_GENEROSITY = 1.25;
export const COMBO_DECAY_SEC = 4.4;
export const PICKUP_MAGNET_RANGE = 128;

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'warden';

export interface EnemyArchetype {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly baseHp: number;
  readonly hpPerWave: number;
  readonly speed: number;
  readonly speedPerWave: number;
  readonly radius: number;
  readonly score: number;
  readonly damagePlayer: number;
  readonly damageCore: number;
  readonly telegraphSec: number;
  readonly attackCd: number;
  readonly preferredRange: number;
  readonly frontShieldReduction: number;
  readonly isBoss: boolean;
}

const safeTelegraph = (sec: number): number => Math.max(0.58, resolveTelegraphSec(sec));

export const ENEMY_CATALOG: Record<EnemyKind, EnemyArchetype> = {
  wisp: {
    kind: 'wisp',
    name: 'Swarm Wisp',
    baseHp: 26,
    hpPerWave: 4,
    speed: 126,
    speedPerWave: 3.2,
    radius: 15,
    score: 80,
    damagePlayer: 10,
    damageCore: 8,
    telegraphSec: safeTelegraph(0.60),
    attackCd: 1.55,
    preferredRange: 72,
    frontShieldReduction: 0,
    isBoss: false,
  },
  sentinel: {
    kind: 'sentinel',
    name: 'Shielded Sentinel',
    baseHp: 70,
    hpPerWave: 10,
    speed: 74,
    speedPerWave: 2.0,
    radius: 20,
    score: 160,
    damagePlayer: 14,
    damageCore: 13,
    telegraphSec: safeTelegraph(0.68),
    attackCd: 2.15,
    preferredRange: 64,
    frontShieldReduction: 0.52,
    isBoss: false,
  },
  brute: {
    kind: 'brute',
    name: 'Mortar Brute',
    baseHp: 102,
    hpPerWave: 14,
    speed: 55,
    speedPerWave: 1.4,
    radius: 24,
    score: 240,
    damagePlayer: 15,
    damageCore: 12,
    telegraphSec: safeTelegraph(0.95),
    attackCd: 3.1,
    preferredRange: 215,
    frontShieldReduction: 0,
    isBoss: false,
  },
  warden: {
    kind: 'warden',
    name: 'Storm Warden',
    baseHp: 320,
    hpPerWave: 46,
    speed: 64,
    speedPerWave: 1.8,
    radius: 30,
    score: 520,
    damagePlayer: 18,
    damageCore: 14,
    telegraphSec: safeTelegraph(0.76),
    attackCd: 2.65,
    preferredRange: 170,
    frontShieldReduction: 0.18,
    isBoss: true,
  },
};

export interface SpawnGate {
  readonly x: number;
  readonly y: number;
}

export const SPAWN_GATES: readonly SpawnGate[] = [
  { x: 182, y: 156 },
  { x: 778, y: 156 },
  { x: 182, y: 484 },
  { x: 778, y: 484 },
  { x: 174, y: 320 },
  { x: 786, y: 320 },
];

export interface WavePlan {
  readonly wave: number;
  readonly queue: readonly EnemyKind[];
  readonly maxActive: number;
  readonly spawnInterval: number;
  readonly hasBoss: boolean;
}

export function buildWavePlan(wave: number): WavePlan {
  const hasBoss = wave >= 3 && wave % 2 === 1;
  const queue: EnemyKind[] = [];

  if (wave === 1) {
    queue.push('wisp', 'wisp', 'wisp', 'sentinel', 'wisp', 'wisp', 'sentinel', 'wisp', 'wisp', 'sentinel');
  } else if (wave === 2) {
    queue.push('wisp', 'sentinel', 'wisp', 'wisp', 'sentinel', 'brute', 'wisp', 'sentinel', 'wisp', 'brute', 'wisp', 'wisp');
  } else {
    const wisps = Math.min(11, 5 + Math.floor(wave * 0.8));
    const sentinels = Math.min(6, 2 + Math.floor(wave * 0.5));
    const brutes = Math.min(5, 2 + Math.floor((wave - 1) * 0.4));
    if (hasBoss) queue.push('warden');
    const maxLen = Math.max(wisps, sentinels, brutes);
    for (let i = 0; i < maxLen; i++) {
      if (i < wisps) queue.push('wisp');
      if (i < sentinels) queue.push('sentinel');
      if (i < brutes) queue.push('brute');
    }
  }

  return {
    wave,
    queue,
    maxActive: Math.min(8, 5 + Math.floor(wave * 0.55)),
    spawnInterval: Math.max(0.84, 1.48 - wave * 0.06),
    hasBoss,
  };
}
