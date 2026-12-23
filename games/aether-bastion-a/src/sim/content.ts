import { resolveTelegraphSec } from '@engine';
import type { EnemyKind, GalleryFocus } from './types.ts';

export interface EnemyArchetypeSpec {
  readonly kind: EnemyKind;
  readonly label: string;
  readonly radius: number;
  readonly baseHp: number;
  readonly speed: number;
  readonly telegraphSec: number;
  readonly attackCd: number;
  readonly scoreValue: number;
  readonly shieldArc: number;
  readonly shardDrops: number;
}

export const ENEMY_SPECS: Readonly<Record<EnemyKind, EnemyArchetypeSpec>> = {
  wisp: {
    kind: 'wisp',
    label: 'Swarm Wisp',
    radius: 15,
    baseHp: 46,
    speed: 148,
    telegraphSec: Math.max(0.58, resolveTelegraphSec(0.58, 'brisk-arcade')),
    attackCd: 1.45,
    scoreValue: 90,
    shieldArc: 0,
    shardDrops: 1,
  },
  sentinel: {
    kind: 'sentinel',
    label: 'Shielded Sentinel',
    radius: 20,
    baseHp: 108,
    speed: 100,
    telegraphSec: Math.max(0.66, resolveTelegraphSec(0.66, 'brisk-arcade')),
    attackCd: 1.85,
    scoreValue: 170,
    shieldArc: 1.15,
    shardDrops: 2,
  },
  brute: {
    kind: 'brute',
    label: 'Mortar Brute',
    radius: 24,
    baseHp: 156,
    speed: 74,
    telegraphSec: Math.max(0.88, resolveTelegraphSec(0.88, 'brisk-arcade')),
    attackCd: 2.55,
    scoreValue: 260,
    shieldArc: 0,
    shardDrops: 3,
  },
  boss: {
    kind: 'boss',
    label: 'Storm Warden',
    radius: 36,
    baseHp: 740,
    speed: 86,
    telegraphSec: Math.max(0.80, resolveTelegraphSec(0.80, 'brisk-arcade')),
    attackCd: 1.95,
    scoreValue: 1200,
    shieldArc: 0,
    shardDrops: 8,
  },
};

export interface WaveDefinition {
  readonly wave: number;
  readonly durationSec: number;
  readonly spawnInterval: number;
  readonly maxActive: number;
  readonly hasBoss: boolean;
  readonly weights: readonly { readonly item: EnemyKind; readonly weight: number }[];
  readonly hpScale: number;
  readonly speedScale: number;
}

export function getWaveDefinition(wave: number): WaveDefinition {
  const w = Math.max(1, Math.floor(wave));
  const hasBoss = w >= 3 && w % 2 === 1;
  const hpScale = 1 + (w - 1) * 0.14;
  const speedScale = Math.min(1.38, 1 + (w - 1) * 0.045);

  if (w === 1) {
    return {
      wave: 1,
      durationSec: 25,
      spawnInterval: 1.05,
      maxActive: 11,
      hasBoss: false,
      weights: [
        { item: 'wisp', weight: 7 },
        { item: 'sentinel', weight: 3 },
      ],
      hpScale,
      speedScale,
    };
  }
  if (w === 2) {
    return {
      wave: 2,
      durationSec: 28,
      spawnInterval: 0.92,
      maxActive: 14,
      hasBoss: false,
      weights: [
        { item: 'wisp', weight: 5 },
        { item: 'sentinel', weight: 4 },
        { item: 'brute', weight: 3 },
      ],
      hpScale,
      speedScale,
    };
  }
  if (hasBoss) {
    return {
      wave: w,
      durationSec: 36,
      spawnInterval: Math.max(0.78, 1.18 - (w - 3) * 0.06),
      maxActive: Math.min(18, 13 + Math.floor(w * 0.6)),
      hasBoss: true,
      weights: [
        { item: 'wisp', weight: 6 },
        { item: 'sentinel', weight: 3 },
        { item: 'brute', weight: 3 },
      ],
      hpScale,
      speedScale,
    };
  }
  return {
    wave: w,
    durationSec: 30,
    spawnInterval: Math.max(0.66, 0.92 - (w - 3) * 0.05),
    maxActive: Math.min(20, 14 + Math.floor(w * 0.7)),
    hasBoss: false,
    weights: [
      { item: 'wisp', weight: 5 },
      { item: 'sentinel', weight: 4 },
      { item: 'brute', weight: 4 },
    ],
    hpScale,
    speedScale,
  };
}

export function parseGalleryFocus(scene: string): GalleryFocus {
  if (scene === 'gallery' || scene === 'gallery:all') return 'all';
  if (scene === 'gallery:hero') return 'hero';
  if (scene === 'gallery:core') return 'core';
  if (scene === 'gallery:wisp') return 'wisp';
  if (scene === 'gallery:sentinel') return 'sentinel';
  if (scene === 'gallery:brute') return 'brute';
  if (scene === 'gallery:boss') return 'boss';
  if (scene === 'gallery:pickup') return 'pickup';
  if (scene === 'gallery:vfx') return 'vfx';
  return null;
}

export const GALLERY_ENTRIES = [
  { id: 'hero', label: 'Arcane Vanguard', category: 'hero' as const, scene: 'gallery:hero' },
  { id: 'core', label: 'Sanctuary Core', category: 'prop' as const, scene: 'gallery:core' },
  { id: 'wisp', label: 'Swarm Wisp', category: 'enemy' as const, scene: 'gallery:wisp' },
  { id: 'sentinel', label: 'Shielded Sentinel', category: 'enemy' as const, scene: 'gallery:sentinel' },
  { id: 'brute', label: 'Mortar Brute', category: 'enemy' as const, scene: 'gallery:brute' },
  { id: 'boss', label: 'Storm Warden Boss', category: 'boss' as const, scene: 'gallery:boss' },
  { id: 'pickup', label: 'Aether Pickups', category: 'prop' as const, scene: 'gallery:pickup' },
  { id: 'vfx', label: '8 Manual VFX Suite', category: 'vfx' as const, scene: 'gallery:vfx' },
] as const;
