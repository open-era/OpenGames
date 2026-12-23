export const WORLD_W = 960;
export const WORLD_H = 640;

export const DECK = {
  minX: 144,
  maxX: 816,
  minY: 120,
  maxY: 520,
  centerX: 480,
  centerY: 320,
  inset: 28,
} as const;

export const CORE_POS = { x: 480, y: 316 } as const;
export const CORE_RADIUS = 30;
export const CORE_MAX_HP = 220;

export const HERO_CFG = {
  startX: 404,
  startY: 344,
  visualRadius: 24,
  hurtRadius: 19, // 80% forgiving hurtbox
  speed: 232,
  maxHp: 130,
  fireCooldown: 0.21,
  boltSpeed: 640,
  boltDamage: 24,
  boltRadius: 7,
  slashCooldown: 0.62,
  slashReach: 102,
  slashHalfAngle: 1.26, // ~144 deg total arc
  slashDamage: 46,
  dashCooldown: 1.75,
  dashDuration: 0.24,
  dashIframes: 0.34,
  dashSpeed: 680,
  hurtIframes: 0.48,
  overdriveMax: 100,
  overdriveStart: 68,
  overdriveShieldSec: 4.5,
  overdriveStrikeDamage: 92,
  overdriveMaxTargets: 5,
  magnetRadius: 138,
} as const;

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'warden';

export interface EnemySpec {
  readonly kind: EnemyKind;
  readonly nameKey: string;
  readonly baseHp: number;
  readonly hpPerWave: number;
  readonly speed: number;
  readonly radius: number;
  readonly score: number;
  readonly overdriveGain: number;
  readonly preferredRange: number;
  readonly attackCooldown: number;
  readonly baseTelegraphSec: number;
  readonly damage: number;
  readonly shardCount: number;
  readonly mendChance: number;
  readonly hasFrontShield: boolean;
  readonly isBoss: boolean;
}

export const ENEMY_SPECS: Record<EnemyKind, EnemySpec> = {
  wisp: {
    kind: 'wisp',
    nameKey: 'enemy.wisp',
    baseHp: 46,
    hpPerWave: 7,
    speed: 144,
    radius: 17,
    score: 110,
    overdriveGain: 9,
    preferredRange: 118,
    attackCooldown: 1.9,
    baseTelegraphSec: 0.60,
    damage: 9,
    shardCount: 1,
    mendChance: 0.16,
    hasFrontShield: false,
    isBoss: false,
  },
  sentinel: {
    kind: 'sentinel',
    nameKey: 'enemy.sentinel',
    baseHp: 108,
    hpPerWave: 14,
    speed: 86,
    radius: 22,
    score: 210,
    overdriveGain: 15,
    preferredRange: 175,
    attackCooldown: 2.35,
    baseTelegraphSec: 0.68,
    damage: 11,
    shardCount: 2,
    mendChance: 0.26,
    hasFrontShield: true,
    isBoss: false,
  },
  brute: {
    kind: 'brute',
    nameKey: 'enemy.brute',
    baseHp: 148,
    hpPerWave: 18,
    speed: 62,
    radius: 25,
    score: 280,
    overdriveGain: 18,
    preferredRange: 250,
    attackCooldown: 3.1,
    baseTelegraphSec: 0.86,
    damage: 15,
    shardCount: 2,
    mendChance: 0.38,
    hasFrontShield: false,
    isBoss: false,
  },
  warden: {
    kind: 'warden',
    nameKey: 'enemy.warden',
    baseHp: 620,
    hpPerWave: 115,
    speed: 76,
    radius: 34,
    score: 1200,
    overdriveGain: 40,
    preferredRange: 205,
    attackCooldown: 2.55,
    baseTelegraphSec: 0.74,
    damage: 14,
    shardCount: 5,
    mendChance: 1.0,
    hasFrontShield: false,
    isBoss: true,
  },
};

export interface WavePlan {
  readonly totalBudget: number;
  readonly targetActive: number;
  readonly spawnInterval: number;
  readonly spawnBoss: boolean;
  readonly weights: ReadonlyArray<readonly [EnemyKind, number]>;
}

export function getWavePlan(wave: number): WavePlan {
  const spawnBoss = wave >= 3 && wave % 2 === 1;
  if (wave === 1) {
    return {
      totalBudget: 10,
      targetActive: 5,
      spawnInterval: 1.05,
      spawnBoss: false,
      weights: [
        ['wisp', 0.72],
        ['sentinel', 0.28],
      ],
    };
  }
  if (wave === 2) {
    return {
      totalBudget: 14,
      targetActive: 6,
      spawnInterval: 0.92,
      spawnBoss: false,
      weights: [
        ['wisp', 0.50],
        ['sentinel', 0.32],
        ['brute', 0.18],
      ],
    };
  }
  const targetActive = Math.min(9, 6 + Math.floor((wave - 2) / 2));
  const totalBudget = 13 + wave * 3;
  const spawnInterval = Math.max(0.58, 0.95 - wave * 0.04);
  return {
    totalBudget,
    targetActive,
    spawnInterval,
    spawnBoss,
    weights: [
      ['wisp', 0.42],
      ['sentinel', 0.32],
      ['brute', 0.26],
    ],
  };
}

export const RIFT_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [184, 162],
  [480, 148],
  [776, 162],
  [788, 316],
  [776, 474],
  [480, 492],
  [184, 474],
  [172, 316],
];

export const PYLON_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [162, 138],
  [798, 138],
  [798, 502],
  [162, 502],
];

export const HITBOX_GENEROSITY = 1.25;
