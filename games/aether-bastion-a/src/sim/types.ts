export type BastionAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'fire'
  | 'slash'
  | 'dash'
  | 'overdrive';

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'boss';

export type EnemyAiState = 'approach' | 'telegraph' | 'attack' | 'recover';

export type BossAttackPattern = 'ring-volley' | 'mortar-barrage' | 'storm-surge';

export type HitSeverity = 'light' | 'heavy' | 'crit';

export type PickupKind = 'shard' | 'heal';

export type GalleryFocus =
  | null
  | 'all'
  | 'hero'
  | 'core'
  | 'wisp'
  | 'sentinel'
  | 'brute'
  | 'boss'
  | 'pickup'
  | 'vfx';

export const WORLD_W = 1040;
export const WORLD_H = 640;
export const ARENA_MARGIN = 34;

export const CORE_X = WORLD_W * 0.5;
export const CORE_Y = WORLD_H * 0.5;
export const CORE_RADIUS = 30;
export const CORE_MAX_HP = 100;

export const PLAYER_MAX_HP = 5;
export const PLAYER_HURT_RADIUS = 11.5; // 80/125 player-favoring hurtbox (~0.75x of visual 16u)
export const PLAYER_SPEED = 248;
export const DASH_SPEED = 610;
export const DASH_DURATION = 0.24;
export const DASH_IFRAMES = 0.28;
export const DASH_COOLDOWN = 1.05;

export const BOLT_COOLDOWN = 0.16;
export const BOLT_SPEED = 560;
export const SLASH_COOLDOWN = 0.42;
export const SLASH_RANGE = 88;
export const SLASH_HALF_ARC = 1.08; // ~124 deg sweep

export const OVERDRIVE_MAX = 100;
export const SHIELD_DURATION = 3.2;

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  moveAngle: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  shieldTimer: number;
  invuln: number;
  dashTimer: number;
  dashCd: number;
  dashDirX: number;
  dashDirY: number;
  fireCd: number;
  slashCd: number;
  slashAnimTimer: number;
  slashAnimAngle: number;
  overdrive: number;
  overdrivePulseTimer: number;
  stridePhase: number;
  muzzleFlashTimer: number;
  shotParity: number;
}

export interface SanctuaryCoreState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  healFlash: number;
  pulsePhase: number;
}

export interface EnemyEntity {
  readonly id: string;
  readonly kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: EnemyAiState;
  stateTimer: number;
  telegraphDuration: number;
  telegraphX: number;
  telegraphY: number;
  telegraphRadius: number;
  attackCd: number;
  animPhase: number;
  hitFlash: number;
  bossPattern: BossAttackPattern;
  bossCycle: number;
  shieldArc: number; // > 0 for Shielded Sentinel frontal shield
  scoreValue: number;
}

export interface ProjectileEntity {
  readonly id: string;
  readonly friendly: boolean;
  readonly kind: 'bolt' | 'enemy-orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  crit: boolean;
}

export interface HazardTelegraph {
  readonly id: string;
  readonly sourceKind: 'brute' | 'boss';
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
  detonated: boolean;
  postFlash: number;
}

export interface PickupEntity {
  readonly id: string;
  readonly kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  phase: number;
}

export type BastionEvent =
  | { readonly kind: 'bolt-fire'; readonly x: number; readonly y: number; readonly angle: number; readonly crit: boolean }
  | { readonly kind: 'blade-slash'; readonly x: number; readonly y: number; readonly angle: number; readonly range: number }
  | {
      readonly kind: 'enemy-hit';
      readonly id: string;
      readonly x: number;
      readonly y: number;
      readonly damage: number;
      readonly severity: HitSeverity;
      readonly blocked?: boolean;
      readonly angle: number;
    }
  | {
      readonly kind: 'enemy-death';
      readonly id: string;
      readonly enemyKind: EnemyKind;
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly points: number;
    }
  | { readonly kind: 'player-dash'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'player-hit'; readonly x: number; readonly y: number; readonly shielded: boolean }
  | { readonly kind: 'core-hit'; readonly x: number; readonly y: number; readonly hp: number }
  | { readonly kind: 'telegraph-start'; readonly x: number; readonly y: number; readonly radius: number; readonly isBoss: boolean }
  | { readonly kind: 'mortar-blast'; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: 'pickup-shard'; readonly x: number; readonly y: number; readonly points: number }
  | { readonly kind: 'pickup-heal'; readonly x: number; readonly y: number; readonly coreHealed: number }
  | {
      readonly kind: 'overdrive-cast';
      readonly x: number;
      readonly y: number;
      readonly targets: readonly { readonly x: number; readonly y: number; readonly damage: number }[];
    }
  | { readonly kind: 'wave-start'; readonly wave: number; readonly isBossWave: boolean }
  | { readonly kind: 'gameover' };

export interface BastionWorld {
  readonly seed: number;
  readonly galleryFocus: GalleryFocus;
  tick: number;
  time: number;
  outcome: 'playing' | 'gameover';
  score: number;
  combo: number;
  comboTimer: number;
  kills: number;
  wave: number;
  waveTimer: number;
  waveBannerTimer: number;
  spawnTimer: number;
  spawnBudget: number;
  bossSpawnedThisWave: boolean;
  nextEntitySeq: number;
  player: PlayerState;
  core: SanctuaryCoreState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  hazards: HazardTelegraph[];
  pickups: PickupEntity[];
  pointerWorldX: number;
  pointerWorldY: number;
  pointerActive: boolean;
}
