import type { EnemyKind } from '../content/catalog.ts';

export type AetherAction = 'left' | 'right' | 'up' | 'down' | 'fire' | 'slash' | 'dash' | 'overdrive';

export type GalleryFocus =
  | 'all'
  | 'hero'
  | 'core'
  | 'wisp'
  | 'sentinel'
  | 'brute'
  | 'warden'
  | 'pickup'
  | null;

export type SimEvent =
  | { readonly kind: 'muzzle'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'slash'; readonly x: number; readonly y: number; readonly angle: number; readonly crit: boolean }
  | {
      readonly kind: 'hit';
      readonly x: number;
      readonly y: number;
      readonly angle: number;
      readonly damage: number;
      readonly heavy: boolean;
      readonly crit: boolean;
      readonly shielded: boolean;
      readonly lethal: boolean;
    }
  | {
      readonly kind: 'kill';
      readonly x: number;
      readonly y: number;
      readonly enemyKind: EnemyKind;
      readonly points: number;
      readonly boss: boolean;
    }
  | { readonly kind: 'dash'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'telegraph'; readonly id: string; readonly x: number; readonly y: number; readonly radius: number; readonly duration: number; readonly enemyKind: EnemyKind }
  | { readonly kind: 'pickup_shard'; readonly x: number; readonly y: number; readonly points: number }
  | { readonly kind: 'pickup_heal'; readonly x: number; readonly y: number; readonly amount: number }
  | {
      readonly kind: 'overdrive';
      readonly px: number;
      readonly py: number;
      readonly strikes: readonly { readonly x: number; readonly y: number; readonly damage: number; readonly lethal: boolean }[];
    }
  | { readonly kind: 'player_hit'; readonly x: number; readonly y: number }
  | { readonly kind: 'core_hit'; readonly x: number; readonly y: number; readonly damage: number }
  | { readonly kind: 'shield_break'; readonly x: number; readonly y: number }
  | { readonly kind: 'portal_open'; readonly id: string; readonly x: number; readonly y: number }
  | { readonly kind: 'wave_clear'; readonly wave: number };

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  shieldBrokenTimer: number;
  attackCd: number;
  telegraphTimer: number;
  telegraphDuration: number;
  telegraphTargetX: number;
  telegraphTargetY: number;
  lungeTimer: number;
  lungeVx: number;
  lungeVy: number;
  stunTimer: number;
  hitFlash: number;
  animPhase: number;
  wardenPattern: number;
}

export interface ProjectileEntity {
  id: string;
  friendly: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  life: number;
  pierce: number;
  colorHex: number;
}

export interface TelegraphZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  damagePlayer: number;
  damageCore: number;
  enemyKind: EnemyKind;
}

export interface PickupEntity {
  id: string;
  kind: 'shard' | 'heal';
  x: number;
  y: number;
  life: number;
  phase: number;
  value: number;
}

export interface SpawnPortal {
  id: string;
  x: number;
  y: number;
  timer: number;
  duration: number;
  spawnKind: EnemyKind;
  spawned: boolean;
}

export interface AetherWorld {
  scene: string | null;
  galleryFocus: GalleryFocus;
  elapsed: number;
  nextId: number;

  // Vanguard Hero
  px: number;
  py: number;
  vx: number;
  vy: number;
  aimAngle: number;
  moveAngle: number;
  stridePhase: number;
  hp: number;
  maxHp: number;
  invuln: number;
  dashCd: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  boltCd: number;
  slashCd: number;
  slashVisualTimer: number;
  slashVisualAngle: number;
  overdrive: number;
  shieldTimer: number;
  healAuraTimer: number;

  // Sanctuary Core
  coreHp: number;
  coreMaxHp: number;
  coreHitFlash: number;
  coreSpin: number;

  // Progression & Scoring
  score: number;
  combo: number;
  comboTimer: number;
  wave: number;
  waveKills: number;
  waveKillsRequired: number;
  waveBannerTimer: number;
  bossSpawnedThisWave: boolean;
  spawnTimer: number;
  healDropTimer: number;
  killsTotal: number;

  // Active world entities
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  telegraphs: TelegraphZone[];
  pickups: PickupEntity[];
  portals: SpawnPortal[];
}
