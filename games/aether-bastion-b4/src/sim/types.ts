import type { EnemyKind } from '../content/catalog.ts';

export type ActionId =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'fire'
  | 'slash'
  | 'dash'
  | 'overdrive';

export interface PlayerState {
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
  hitFlash: number;
  stridePhase: number;
}

export interface CoreState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  pulsePhase: number;
  hitFlash: number;
}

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
  attackCd: number;
  telegraphTimer: number;
  telegraphMax: number;
  telegraphType: 'none' | 'lunge' | 'slam' | 'mortar' | 'volley';
  telegraphTargetX: number;
  telegraphTargetY: number;
  hitFlash: number;
  stunTimer: number;
  animPhase: number;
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
  maxLife: number;
  kind: 'bolt' | 'lance';
}

export interface HazardZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  damagePlayer: number;
  damageCore: number;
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
}

export interface SpawnPortal {
  id: string;
  x: number;
  y: number;
  kind: EnemyKind;
  timer: number;
  duration: number;
}

export type SimEvent =
  | { type: 'boltFired'; x: number; y: number; angle: number }
  | { type: 'slashSwing'; x: number; y: number; angle: number }
  | { type: 'dashStart'; x: number; y: number; angle: number }
  | { type: 'overdriveCast'; x: number; y: number; targets: readonly { x: number; y: number }[] }
  | { type: 'enemyHit'; targetId: string; x: number; y: number; angle: number; damage: number; shielded: boolean; lethal: boolean; crit: boolean }
  | { type: 'enemyKilled'; targetId: string; x: number; y: number; kind: EnemyKind; score: number; isBoss: boolean }
  | { type: 'playerHit'; x: number; y: number; damage: number; shielded: boolean }
  | { type: 'coreHit'; x: number; y: number; damage: number }
  | { type: 'hazardSpawn'; id: string; x: number; y: number; radius: number; duration: number }
  | { type: 'hazardExplode'; x: number; y: number; radius: number }
  | { type: 'portalOpen'; id: string; x: number; y: number; duration: number; isBoss: boolean }
  | { type: 'pickupCollected'; kind: 'shard' | 'mend'; x: number; y: number; value: number; healAmount: number }
  | { type: 'waveStart'; wave: number; hasBoss: boolean }
  | { type: 'waveClear'; wave: number; coreHeal: number }
  | { type: 'gameOver'; reason: 'player' | 'core' };

export interface BastionWorld {
  scene: string | null;
  time: number;
  tick: number;
  nextId: number;
  outcome: 'playing' | 'gameover';
  gameOverReason: 'none' | 'player' | 'core';
  score: number;
  kills: number;
  combo: number;
  comboTimer: number;
  wave: number;
  waveBannerTimer: number;
  waveIntermission: number;
  spawnQueue: EnemyKind[];
  spawnTimer: number;
  maxActiveEnemies: number;
  spawnInterval: number;
  pointerUsed: boolean;
  player: PlayerState;
  core: CoreState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  hazards: HazardZone[];
  pickups: PickupEntity[];
  portals: SpawnPortal[];
}
