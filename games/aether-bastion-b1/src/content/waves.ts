import { resolveTelegraphSec } from '@engine';
import type { EnemyKind } from '../sim/types.ts';

export const WORLD_W = 1120;
export const WORLD_H = 720;
export const ARENA_MARGIN = 44;

export const CORE_X = WORLD_W * 0.5;
export const CORE_Y = WORLD_H * 0.5;
export const CORE_RADIUS = 30;
export const CORE_MAX_HP = 120;

export const PLAYER_MAX_HP = 5;
export const PLAYER_VISUAL_W = 36;
export const PLAYER_VISUAL_H = 42;
export const PLAYER_HURT_RADIUS = 12; // 80% player-favoring hurtbox vs ~16-18 visual radius
export const PLAYER_SPEED = 278;
export const PLAYER_DASH_SPEED = 660;
export const PLAYER_DASH_DURATION = 0.24;
export const PLAYER_DASH_COOLDOWN = 0.95;
export const PLAYER_FIRE_COOLDOWN = 0.21;
export const PLAYER_SLASH_COOLDOWN = 0.52;
export const PLAYER_SLASH_RANGE = 82;
export const PLAYER_BOLT_SPEED = 620;
export const PLAYER_BOLT_DAMAGE = 22;
export const PLAYER_SLASH_DAMAGE = 42;
export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_SHIELD_SEC = 2.4;
export const OVERDRIVE_LIGHTNING_DAMAGE = 95;
export const PICKUP_COLLECT_SCALE = 1.28; // 125%+ player-favoring collection radius

export interface EnemyArchetypeSpec {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly radius: number;
  readonly baseHp: number;
  readonly speed: number;
  readonly scoreValue: number;
  readonly telegraphSec: number;
  readonly attackCooldown: number;
  readonly attackRange: number;
  readonly damage: number;
  readonly shieldArc: number;
}

const PACING = 'brisk-arcade' as const;

export const ENEMY_ARCHETYPES: Readonly<Record<EnemyKind, EnemyArchetypeSpec>> = {
  wisp: {
    kind: 'wisp',
    name: 'Swarm Wisp',
    radius: 15,
    baseHp: 38,
    speed: 122,
    scoreValue: 35,
    telegraphSec: Math.max(0.6, resolveTelegraphSec(0.64, PACING)),
    attackCooldown: 1.55,
    attackRange: 118,
    damage: 1,
    shieldArc: 0,
  },
  sentinel: {
    kind: 'sentinel',
    name: 'Shielded Sentinel',
    radius: 20,
    baseHp: 96,
    speed: 84,
    scoreValue: 80,
    telegraphSec: Math.max(0.72, resolveTelegraphSec(0.76, PACING)),
    attackCooldown: 2.05,
    attackRange: 96,
    damage: 1,
    shieldArc: 1.15, // Frontal ~130 deg energy barrier
  },
  brute: {
    kind: 'brute',
    name: 'Mortar Brute',
    radius: 24,
    baseHp: 138,
    speed: 62,
    scoreValue: 125,
    telegraphSec: Math.max(0.85, resolveTelegraphSec(0.9, PACING)),
    attackCooldown: 2.65,
    attackRange: 300,
    damage: 1,
    shieldArc: 0,
  },
  warden: {
    kind: 'warden',
    name: 'Storm Warden',
    radius: 32,
    baseHp: 460,
    speed: 74,
    scoreValue: 500,
    telegraphSec: Math.max(0.82, resolveTelegraphSec(0.88, PACING)),
    attackCooldown: 2.15,
    attackRange: 320,
    damage: 1,
    shieldArc: 0,
  },
};

export interface WaveDefinition {
  readonly wave: number;
  readonly quota: number;
  readonly spawnInterval: number;
  readonly maxActive: number;
  readonly bossWave: boolean;
  readonly weights: readonly { readonly item: EnemyKind; readonly weight: number }[];
}

export function getWaveDefinition(wave: number): WaveDefinition {
  const w = Math.max(1, Math.floor(wave));
  const bossWave = w % 3 === 0;
  if (w === 1) {
    return {
      wave: w,
      quota: 10,
      spawnInterval: 1.55,
      maxActive: 6,
      bossWave: false,
      weights: [
        { item: 'wisp', weight: 80 },
        { item: 'sentinel', weight: 20 },
      ],
    };
  }
  if (w === 2) {
    return {
      wave: w,
      quota: 14,
      spawnInterval: 1.35,
      maxActive: 8,
      bossWave: false,
      weights: [
        { item: 'wisp', weight: 46 },
        { item: 'sentinel', weight: 32 },
        { item: 'brute', weight: 22 },
      ],
    };
  }
  const tier = Math.floor((w - 1) / 3);
  return {
    wave: w,
    quota: 14 + w * 2,
    spawnInterval: Math.max(0.75, 1.3 - tier * 0.14 - (w % 3) * 0.08),
    maxActive: Math.min(14, 8 + Math.floor(w * 0.85)),
    bossWave,
    weights: [
      { item: 'wisp', weight: 40 },
      { item: 'sentinel', weight: 33 },
      { item: 'brute', weight: 27 },
    ],
  };
}

export const SPAWN_GATES: readonly { readonly x: number; readonly y: number }[] = [
  { x: 118, y: 114 },
  { x: WORLD_W - 118, y: 114 },
  { x: 118, y: WORLD_H - 114 },
  { x: WORLD_W - 118, y: WORLD_H - 114 },
  { x: WORLD_W * 0.5, y: 84 },
  { x: WORLD_W * 0.5, y: WORLD_H - 84 },
  { x: 88, y: WORLD_H * 0.5 },
  { x: WORLD_W - 88, y: WORLD_H * 0.5 },
];
