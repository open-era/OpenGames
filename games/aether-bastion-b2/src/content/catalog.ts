export const WORLD_W = 1040;
export const WORLD_H = 620;

/** Recessed arena stone platform bounds (leaves abyss margins visible for Layer 1 parallax monoliths). */
export const ARENA_MIN_X = 94;
export const ARENA_MAX_X = WORLD_W - 94;
export const ARENA_MIN_Y = 76;
export const ARENA_MAX_Y = WORLD_H - 76;

export const CORE_X = WORLD_W * 0.5;
export const CORE_Y = WORLD_H * 0.5;
export const CORE_RADIUS = 30;
export const CORE_MAX_HP = 120;

export const HERO_MAX_HP = 5;
export const HERO_VISUAL_RADIUS = 17;
/** 80% player-favoring hurtbox vs visual silhouette. */
export const HERO_HURT_RADIUS = 13.5;
export const HERO_MOVE_SPEED = 248;
export const DASH_COOLDOWN = 1.15;
export const DASH_DURATION = 0.24;
export const DASH_SPEED = 610;

export const BOLT_COOLDOWN = 0.22;
export const BOLT_SPEED = 540;
/** 125% player-favoring offensive projectile radius. */
export const BOLT_HIT_RADIUS = 11;
export const BOLT_DAMAGE = 22;

export const SLASH_COOLDOWN = 0.44;
export const SLASH_TRIGGER_RANGE = 82;
export const SLASH_HIT_RADIUS = 96;
export const SLASH_ARC_HALF = 1.22; // ~140 deg total cleave
export const SLASH_DAMAGE = 44;

export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_SHIELD_SEC = 2.5;
export const OVERDRIVE_LIGHTNING_TARGETS = 5;
export const OVERDRIVE_LIGHTNING_DMG = 95;

export const MIN_TELEGRAPH_SEC = 0.58;

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'warden';

export interface EnemyArchetype {
  readonly kind: EnemyKind;
  readonly label: string;
  readonly maxHp: number;
  readonly radius: number;
  readonly speed: number;
  readonly score: number;
  readonly overdriveGain: number;
  readonly telegraphSec: number;
  readonly attackCooldown: number;
  readonly attackRange: number;
  readonly contactDamage: number;
  readonly coreDamage: number;
  readonly hasShield: boolean;
  readonly isBoss: boolean;
  readonly accentHex: number;
}

export const ENEMY_ARCHETYPES: Readonly<Record<EnemyKind, EnemyArchetype>> = {
  wisp: {
    kind: 'wisp',
    label: 'Swarm Wisp',
    maxHp: 42,
    radius: 15,
    speed: 134,
    score: 100,
    overdriveGain: 10,
    telegraphSec: 0.62,
    attackCooldown: 2.3,
    attackRange: 118,
    contactDamage: 1,
    coreDamage: 7,
    hasShield: false,
    isBoss: false,
    accentHex: 0xf43f5e,
  },
  sentinel: {
    kind: 'sentinel',
    label: 'Shielded Sentinel',
    maxHp: 110,
    radius: 20,
    speed: 88,
    score: 220,
    overdriveGain: 16,
    telegraphSec: 0.68,
    attackCooldown: 2.7,
    attackRange: 76,
    contactDamage: 1,
    coreDamage: 12,
    hasShield: true,
    isBoss: false,
    accentHex: 0xf59e0b,
  },
  brute: {
    kind: 'brute',
    label: 'Mortar Brute',
    maxHp: 145,
    radius: 23,
    speed: 64,
    score: 300,
    overdriveGain: 20,
    telegraphSec: 0.88,
    attackCooldown: 3.4,
    attackRange: 340,
    contactDamage: 1,
    coreDamage: 16,
    hasShield: false,
    isBoss: false,
    accentHex: 0xf97316,
  },
  warden: {
    kind: 'warden',
    label: 'Storm Warden',
    maxHp: 460,
    radius: 30,
    speed: 78,
    score: 900,
    overdriveGain: 45,
    telegraphSec: 0.85,
    attackCooldown: 2.8,
    attackRange: 360,
    contactDamage: 1,
    coreDamage: 18,
    hasShield: false,
    isBoss: true,
    accentHex: 0xc084fc,
  },
};

export interface WaveBlueprint {
  readonly wave: number;
  readonly targetActive: number;
  readonly totalKills: number;
  readonly bossWave: boolean;
  readonly weights: readonly { readonly kind: EnemyKind; readonly weight: number }[];
  readonly spawnInterval: number;
}

export function getWaveBlueprint(wave: number): WaveBlueprint {
  const w = Math.max(1, wave);
  const bossWave = w >= 3 && w % 2 === 1;
  if (w === 1) {
    return {
      wave: 1,
      targetActive: 6,
      totalKills: 11,
      bossWave: false,
      spawnInterval: 1.2,
      weights: [
        { kind: 'wisp', weight: 0.68 },
        { kind: 'sentinel', weight: 0.32 },
      ],
    };
  }
  if (w === 2) {
    return {
      wave: 2,
      targetActive: 7,
      totalKills: 15,
      bossWave: false,
      spawnInterval: 1.05,
      weights: [
        { kind: 'wisp', weight: 0.46 },
        { kind: 'sentinel', weight: 0.30 },
        { kind: 'brute', weight: 0.24 },
      ],
    };
  }
  return {
    wave: w,
    targetActive: Math.min(9, 6 + Math.floor(w * 0.5)),
    totalKills: bossWave ? 12 + w * 2 : 14 + w * 3,
    bossWave,
    spawnInterval: Math.max(0.72, 1.15 - w * 0.06),
    weights: [
      { kind: 'wisp', weight: 0.42 },
      { kind: 'sentinel', weight: 0.30 },
      { kind: 'brute', weight: 0.28 },
    ],
  };
}

/** 8 perimeter spawn anchors placed cleanly inside the arena stone platform. */
export const SPAWN_ANCHORS: readonly (readonly [number, number])[] = [
  [156, 134],
  [WORLD_W * 0.5, 114],
  [WORLD_W - 156, 134],
  [WORLD_W - 134, WORLD_H * 0.5],
  [WORLD_W - 156, WORLD_H - 134],
  [WORLD_W * 0.5, WORLD_H - 114],
  [156, WORLD_H - 134],
  [134, WORLD_H * 0.5],
];

export const CORNER_PYLONS: readonly (readonly [number, number])[] = [
  [146, 128],
  [WORLD_W - 146, 128],
  [WORLD_W - 146, WORLD_H - 128],
  [146, WORLD_H - 128],
];
