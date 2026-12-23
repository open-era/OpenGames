import type { EnemyKind } from '../content/catalog';

export type ActionId =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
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
  energy: number;
  maxEnergy: number;
  fireCd: number;
  slashCd: number;
  slashVisTimer: number;
  slashAngle: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  iframeTimer: number;
  shieldTimer: number;
  mendTimer: number;
  hitFlash: number;
  walkPhase: number;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  hitRadius: number;
  aiTimer: number;
  attackCd: number;
  telegraphTimer: number;
  telegraphDuration: number;
  telegraphTargetX: number;
  telegraphTargetY: number;
  telegraphType: 'none' | 'lunge' | 'mortar' | 'slam';
  hitFlash: number;
  stunTimer: number;
  animPhase: number;
}

export interface ProjectileState {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  pierce: number;
}

export interface HazardState {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  kind: 'mortar' | 'boss_ring';
}

export interface PickupState {
  id: number;
  kind: 'shard' | 'mend';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  value: number;
}

export interface PortalState {
  id: number;
  x: number;
  y: number;
  timer: number;
  duration: number;
  pendingKind: EnemyKind;
  spawned: boolean;
}

export type SimEvent =
  | { type: 'muzzle'; x: number; y: number; angle: number }
  | { type: 'slash'; x: number; y: number; angle: number }
  | { type: 'hit'; targetId: number; x: number; y: number; angle: number; damage: number; crit: boolean; lethal: boolean }
  | { type: 'kill'; targetId: number; kind: EnemyKind; x: number; y: number; score: number }
  | { type: 'dash'; x: number; y: number; angle: number }
  | { type: 'telegraph'; x: number; y: number; radius: number; duration: number; kind: 'mortar' | 'boss_ring' }
  | { type: 'explosion'; x: number; y: number; scale: number; isBoss: boolean }
  | { type: 'pickup_shard'; x: number; y: number; text: string }
  | { type: 'pickup_mend'; x: number; y: number; amount: number }
  | { type: 'overdrive_lightning'; x: number; y: number; index: number }
  | { type: 'shield_on'; x: number; y: number }
  | { type: 'portal_open'; x: number; y: number }
  | { type: 'player_hurt'; x: number; y: number; damage: number }
  | { type: 'core_hurt'; x: number; y: number; damage: number }
  | { type: 'wave_start'; wave: number; hasBoss: boolean }
  | { type: 'gameover'; score: number; wave: number };

export interface WorldState {
  time: number;
  score: number;
  wave: number;
  waveTimer: number;
  waveKills: number;
  waveBannerTimer: number;
  waveBannerWave: number;
  waveBannerBoss: boolean;
  spawnTimer: number;
  bossSpawnedThisWave: boolean;
  combo: number;
  comboTimer: number;
  kills: number;
  coreHp: number;
  coreMaxHp: number;
  coreHitFlash: number;
  outcome: 'playing' | 'gameover' | 'victory';
  nextEntityId: number;
  scene: string | null;
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  hazards: HazardState[];
  pickups: PickupState[];
  portals: PortalState[];
}
