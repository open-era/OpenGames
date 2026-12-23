import type { EnemyArchetype, WavePlan } from '../sim/types.ts';

export const WORLD_W = 960;
export const WORLD_H = 640;

export const ARENA_MIN_X = 144;
export const ARENA_MAX_X = 816;
export const ARENA_MIN_Y = 120;
export const ARENA_MAX_Y = 520;
export const ARENA_CX = WORLD_W * 0.5;
export const ARENA_CY = WORLD_H * 0.5;
export const CORE_RADIUS = 30;

export const HERO_VISUAL_RADIUS = 18;
export const HERO_HURT_RADIUS = HERO_VISUAL_RADIUS * 0.8; // 80/125 player-favoring
export const HERO_SPEED = 205;
export const HERO_MAX_HP = 100;
export const CORE_MAX_HP = 140;

export const FIRE_COOLDOWN = 0.21;
export const BOLT_SPEED = 470;
export const BOLT_DAMAGE = 22;
export const SLASH_COOLDOWN = 0.52;
export const SLASH_RANGE = 68;
export const SLASH_DAMAGE = 46;
export const DASH_COOLDOWN = 1.3;
export const DASH_DURATION = 0.22;
export const DASH_IFRAMES = 0.30;
export const DASH_SPEED = 520;
export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_SHIELD_SEC = 3.2;

export interface EnemySpec {
  readonly kind: EnemyArchetype;
  readonly label: string;
  readonly visualRadius: number;
  readonly hp: number;
  readonly speed: number;
  readonly damage: number;
  readonly score: number;
  readonly overdriveGain: number;
  readonly telegraphBaseSec: number;
  readonly attackCooldown: number;
  readonly attackRange: number;
  readonly hasFrontShield: boolean;
}

export const ENEMY_SPECS: Readonly<Record<EnemyArchetype, EnemySpec>> = {
  wisp: {
    kind: 'wisp',
    label: 'Swarm Wisp',
    visualRadius: 14,
    hp: 38,
    speed: 118,
    damage: 10,
    score: 80,
    overdriveGain: 10,
    telegraphBaseSec: 0.58,
    attackCooldown: 1.55,
    attackRange: 64,
    hasFrontShield: false,
  },
  sentinel: {
    kind: 'sentinel',
    label: 'Shielded Sentinel',
    visualRadius: 19,
    hp: 96,
    speed: 74,
    damage: 16,
    score: 160,
    overdriveGain: 18,
    telegraphBaseSec: 0.68,
    attackCooldown: 2.1,
    attackRange: 62,
    hasFrontShield: true,
  },
  mortar: {
    kind: 'mortar',
    label: 'Mortar Brute',
    visualRadius: 21,
    hp: 112,
    speed: 54,
    damage: 18,
    score: 200,
    overdriveGain: 20,
    telegraphBaseSec: 0.86,
    attackCooldown: 3.1,
    attackRange: 295,
    hasFrontShield: false,
  },
  warden: {
    kind: 'warden',
    label: 'Storm Warden',
    visualRadius: 28,
    hp: 420,
    speed: 68,
    damage: 20,
    score: 850,
    overdriveGain: 45,
    telegraphBaseSec: 0.82,
    attackCooldown: 2.45,
    attackRange: 280,
    hasFrontShield: false,
  },
};

export const PORTAL_ANCHORS: readonly { readonly x: number; readonly y: number }[] = [
  { x: ARENA_MIN_X + 38, y: ARENA_MIN_Y + 38 },
  { x: ARENA_MAX_X - 38, y: ARENA_MIN_Y + 38 },
  { x: ARENA_MIN_X + 38, y: ARENA_MAX_Y - 38 },
  { x: ARENA_MAX_X - 38, y: ARENA_MAX_Y - 38 },
  { x: ARENA_CX, y: ARENA_MIN_Y + 30 },
  { x: ARENA_CX, y: ARENA_MAX_Y - 30 },
  { x: ARENA_MIN_X + 34, y: ARENA_CY },
  { x: ARENA_MAX_X - 34, y: ARENA_CY },
];

export function getWavePlan(wave: number): WavePlan {
  const isBossWave = wave >= 3 && wave % 2 === 1;
  const scale = 1 + (wave - 1) * 0.14;
  if (wave === 1) {
    return {
      wave,
      title: 'WAVE 1 — RIFT BREACH',
      targetActive: 5,
      quota: 9,
      spawnInterval: 2.1,
      hpScale: 1,
      weights: { wisp: 0.72, sentinel: 0.28, mortar: 0 },
      hasBoss: false,
    };
  }
  if (wave === 2) {
    return {
      wave,
      title: 'WAVE 2 — SIEGE VANGUARD',
      targetActive: 6,
      quota: 12,
      spawnInterval: 1.9,
      hpScale: 1.12,
      weights: { wisp: 0.48, sentinel: 0.3, mortar: 0.22 },
      hasBoss: false,
    };
  }
  if (isBossWave) {
    const tier = Math.floor((wave - 1) / 2);
    return {
      wave,
      title: tier === 1 ? 'WAVE 3 — STORM WARDEN' : `WAVE ${wave} — STORM WARDEN MK-${tier}`,
      targetActive: Math.min(8, 5 + tier),
      quota: 10 + tier * 3,
      spawnInterval: Math.max(1.5, 2.2 - tier * 0.15),
      hpScale: scale,
      weights: { wisp: 0.46, sentinel: 0.32, mortar: 0.22 },
      hasBoss: true,
    };
  }
  return {
    wave,
    title: `WAVE ${wave} — BASTION ASSAULT`,
    targetActive: Math.min(8, 6 + Math.floor(wave / 3)),
    quota: 13 + wave * 2,
    spawnInterval: Math.max(1.35, 2.0 - wave * 0.08),
    hpScale: scale,
    weights: { wisp: 0.4, sentinel: 0.32, mortar: 0.28 },
    hasBoss: false,
  };
}
