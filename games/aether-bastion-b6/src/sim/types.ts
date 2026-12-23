import type { EnemyKind } from '../content/catalog.js';

export type AetherAction =
  | 'moveLeft'
  | 'moveRight'
  | 'moveUp'
  | 'moveDown'
  | 'fire'
  | 'slash'
  | 'dash'
  | 'overdrive';

export interface HeroState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  slashCd: number;
  slashAnim: number;
  slashAngle: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  iframeTimer: number;
  shieldTimer: number;
  healAuraTimer: number;
  overdrive: number;
  stridePhase: number;
  recoil: number;
  hitFlash: number;
}

export interface CoreState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  pulsePhase: number;
  hitFlash: number;
}

export type EnemyPhase = 'chase' | 'telegraph' | 'lunge' | 'recover';

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  phase: EnemyPhase;
  phaseTimer: number;
  telegraphMax: number;
  attackCd: number;
  attackStyle: 'lunge' | 'lance' | 'mortar' | 'barrage' | 'rift';
  targetX: number;
  targetY: number;
  hitFlash: number;
  animPhase: number;
  shieldFlash: number;
}

export interface ProjectileEntity {
  id: string;
  owner: 'hero' | 'enemy';
  kind: 'bolt' | 'lance' | 'wardenOrb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
}

export interface HazardZone {
  id: string;
  sourceId: string;
  kind: 'mortar' | 'rift';
  x: number;
  y: number;
  originX: number;
  originY: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
}

export interface SpawnPortal {
  id: string;
  x: number;
  y: number;
  kind: EnemyKind;
  elapsed: number;
  duration: number;
}

export interface PickupEntity {
  id: string;
  kind: 'shard' | 'mend';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  bobPhase: number;
}

export type AetherEvent =
  | { type: 'boltFired'; x: number; y: number; angle: number }
  | { type: 'slash'; x: number; y: number; angle: number; hits: number }
  | { type: 'dash'; x: number; y: number; angle: number }
  | { type: 'hit'; targetId: string; x: number; y: number; angle: number; damage: number; shielded: boolean; crit: boolean; lethal: boolean }
  | { type: 'enemyKilled'; id: string; kind: EnemyKind; x: number; y: number; score: number }
  | { type: 'heroHit'; x: number; y: number; damage: number; shielded: boolean }
  | { type: 'coreHit'; x: number; y: number; damage: number }
  | { type: 'hazardTelegraph'; id: string; x: number; y: number; radius: number; duration: number; kind: 'mortar' | 'rift' }
  | { type: 'hazardImpact'; x: number; y: number; radius: number; kind: 'mortar' | 'rift' }
  | { type: 'portalOpen'; id: string; x: number; y: number; kind: EnemyKind }
  | { type: 'pickup'; kind: 'shard' | 'mend'; x: number; y: number; value: number }
  | { type: 'overdrive'; x: number; y: number; targets: ReadonlyArray<{ x: number; y: number; damage: number; id: string }> }
  | { type: 'waveStart'; wave: number; hasBoss: boolean }
  | { type: 'gameOver'; reason: 'hero' | 'core'; score: number; wave: number };

export interface AetherWorld {
  tick: number;
  time: number;
  scene: string;
  score: number;
  combo: number;
  comboTimer: number;
  wave: number;
  waveTimer: number;
  waveRemainingToSpawn: number;
  waveBossPending: boolean;
  spawnTimer: number;
  breatherTimer: number;
  kills: number;
  overdriveCasts: number;
  outcome: 'playing' | 'lost';
  lossReason: 'none' | 'hero' | 'core';
  nextEntitySeq: number;
  hero: HeroState;
  core: CoreState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  hazards: HazardZone[];
  portals: SpawnPortal[];
  pickups: PickupEntity[];
  minTelegraphSec: number;
}
