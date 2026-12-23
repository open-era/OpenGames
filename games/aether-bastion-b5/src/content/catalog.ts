import type { GalleryEntrySpec } from '@engine';

export const WORLD_W = 960;
export const WORLD_H = 640;

export const DECK = {
  minX: 144,
  maxX: 816,
  minY: 120,
  maxY: 520,
  cx: 480,
  cy: 320,
} as const;

export const CORE_POS = { x: DECK.cx, y: DECK.cy, radius: 34 } as const;

export const PLAYER_CFG = {
  maxHp: 120,
  coreMaxHp: 120,
  maxEnergy: 100,
  startEnergy: 64,
  overdriveCost: 45,
  speed: 248,
  dashSpeed: 640,
  dashDuration: 0.20,
  dashIframe: 0.36,
  dashCooldown: 1.25,
  fireCooldown: 0.19,
  slashCooldown: 0.56,
  slashRange: 98,
  slashDamage: 48,
  boltSpeed: 620,
  boltDamage: 18,
  hurtRadius: 14,
  visualRadius: 18,
  pickupMagnet: 168,
  shieldDuration: 3.6,
  mendDuration: 2.2,
} as const;

export type EnemyKind = 'wisp' | 'sentinel' | 'mortar' | 'warden';

export interface EnemySpec {
  readonly kind: EnemyKind;
  readonly name: string;
  readonly baseHp: number;
  readonly hpPerWave: number;
  readonly speed: number;
  readonly radius: number;
  readonly hitRadius: number;
  readonly damage: number;
  readonly score: number;
  readonly telegraphSec: number;
  readonly attackCooldown: number;
  readonly attackRange: number;
  readonly shieldArc: number;
  readonly shardDrop: number;
  readonly mendChance: number;
}

export const ENEMY_SPECS: Record<EnemyKind, EnemySpec> = {
  wisp: {
    kind: 'wisp',
    name: 'Swarm Wisp',
    baseHp: 40,
    hpPerWave: 6,
    speed: 126,
    radius: 15,
    hitRadius: 21,
    damage: 11,
    score: 100,
    telegraphSec: 0.58,
    attackCooldown: 1.35,
    attackRange: 64,
    shieldArc: 0,
    shardDrop: 1,
    mendChance: 0.06,
  },
  sentinel: {
    kind: 'sentinel',
    name: 'Shield Sentinel',
    baseHp: 84,
    hpPerWave: 11,
    speed: 82,
    radius: 20,
    hitRadius: 26,
    damage: 15,
    score: 180,
    telegraphSec: 0.68,
    attackCooldown: 1.65,
    attackRange: 72,
    shieldArc: 1.25,
    shardDrop: 1,
    mendChance: 0.20,
  },
  mortar: {
    kind: 'mortar',
    name: 'Mortar Brute',
    baseHp: 94,
    hpPerWave: 12,
    speed: 58,
    radius: 22,
    hitRadius: 28,
    damage: 19,
    score: 220,
    telegraphSec: 0.96,
    attackCooldown: 2.55,
    attackRange: 300,
    shieldArc: 0,
    shardDrop: 1,
    mendChance: 0.22,
  },
  warden: {
    kind: 'warden',
    name: 'Storm Warden',
    baseHp: 330,
    hpPerWave: 40,
    speed: 78,
    radius: 29,
    hitRadius: 36,
    damage: 22,
    score: 850,
    telegraphSec: 0.86,
    attackCooldown: 2.05,
    attackRange: 250,
    shieldArc: 0,
    shardDrop: 3,
    mendChance: 1.0,
  },
};

export interface WaveDef {
  readonly wave: number;
  readonly durationSec: number;
  readonly quota: number;
  readonly maxActive: number;
  readonly squadSize: number;
  readonly spawnInterval: number;
  readonly weights: readonly { kind: EnemyKind; weight: number }[];
  readonly hasBoss: boolean;
}

export function getWaveDef(wave: number): WaveDef {
  const w = Math.max(1, wave);
  const hasBoss = w >= 3 && w % 2 === 1;
  const maxActive = Math.min(12, 7 + Math.floor(w * 0.65));
  const squadSize = w >= 3 ? 3 : 2;
  const spawnInterval = Math.max(1.05, 1.85 - w * 0.08);
  const quota = 8 + w * 4;
  const durationSec = Math.min(20, 14 + Math.floor(w * 0.5));
  const weights: { kind: EnemyKind; weight: number }[] = [
    { kind: 'wisp', weight: Math.max(28, 60 - w * 3) },
    { kind: 'sentinel', weight: w >= 2 ? Math.min(38, 22 + w * 2) : 22 },
    { kind: 'mortar', weight: w >= 2 ? Math.min(34, 18 + w * 2) : 18 },
  ];
  return { wave: w, durationSec, quota, maxActive, squadSize, spawnInterval, weights, hasBoss };
}

export const GALLERY_ENTRIES: GalleryEntrySpec[] = [
  { id: 'vanguard', label: 'ARCANE VANGUARD', category: 'hero', scene: 'gallery' },
  { id: 'core', label: 'SANCTUARY CORE', category: 'prop', scene: 'gallery' },
  { id: 'wisp', label: 'SWARM WISP', category: 'enemy', scene: 'gallery' },
  { id: 'sentinel', label: 'SHIELD SENTINEL', category: 'enemy', scene: 'gallery' },
  { id: 'mortar', label: 'MORTAR BRUTE', category: 'enemy', scene: 'gallery' },
  { id: 'warden', label: 'STORM WARDEN', category: 'boss', scene: 'gallery' },
  { id: 'pickups', label: 'SHARD & MEND', category: 'prop', scene: 'gallery' },
  { id: 'vfx-muzzle', label: 'BOLT MUZZLE', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-slash', label: 'BLADE SLASH', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-spark', label: 'IMPACT & POPUP', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-blast', label: 'MORTAR BLAST', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-dash', label: 'PHASE DASH', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-telegraph', label: 'FRACTURE RING', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-storm', label: 'STORM & RIFT', category: 'vfx', scene: 'gallery' },
  { id: 'vfx-aegis', label: 'AEGIS & MEND', category: 'vfx', scene: 'gallery' },
];
