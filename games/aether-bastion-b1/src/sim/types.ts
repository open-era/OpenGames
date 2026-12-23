export type BastionAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'fire'
  | 'slash'
  | 'dash'
  | 'overdrive';

export type EnemyKind = 'wisp' | 'sentinel' | 'brute' | 'warden';
export type EnemyAiState = 'advance' | 'telegraph' | 'attack' | 'recover';
export type PickupKind = 'shard' | 'heal';
export type HitTier = 'light' | 'heavy' | 'crit';

export type GalleryFocus =
  | 'all'
  | 'hero'
  | 'wisp'
  | 'sentinel'
  | 'brute'
  | 'warden'
  | 'pickups'
  | 'vfx'
  | null;

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  moveAngle: number;
  stridePhase: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  slashCd: number;
  slashVisualTimer: number;
  slashAngle: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  invulnTimer: number;
  shieldTimer: number;
  overdrive: number;
  overdriveMax: number;
  combo: number;
  comboTimer: number;
  shotsFired: number;
}

export interface SanctuaryCoreState {
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  pulsePhase: number;
  damageFlash: number;
}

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
  speed: number;
  scoreValue: number;
  aiState: EnemyAiState;
  stateTimer: number;
  telegraphDuration: number;
  targetX: number;
  targetY: number;
  attackCd: number;
  animPhase: number;
  hitFlash: number;
  shieldArc: number;
  summonCd: number;
}

export interface ProjectileEntity {
  id: string;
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
  fromPlayer: boolean;
  crit: boolean;
}

export interface TelegraphZone {
  id: string;
  sourceId: string;
  sourceKind: EnemyKind;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  detonated: boolean;
}

export interface PickupEntity {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  age: number;
  maxAge: number;
  phase: number;
}

export type BastionEvent =
  | {
      readonly kind: 'boltFire';
      readonly x: number;
      readonly y: number;
      readonly tx: number;
      readonly ty: number;
      readonly angle: number;
      readonly crit: boolean;
    }
  | {
      readonly kind: 'bladeSlash';
      readonly x: number;
      readonly y: number;
      readonly angle: number;
      readonly reach: number;
      readonly hitCount: number;
    }
  | {
      readonly kind: 'hit';
      readonly x: number;
      readonly y: number;
      readonly amount: number;
      readonly tier: HitTier;
      readonly targetId: string;
      readonly shielded: boolean;
    }
  | {
      readonly kind: 'enemyDeath';
      readonly x: number;
      readonly y: number;
      readonly enemyKind: EnemyKind;
      readonly score: number;
      readonly boss: boolean;
    }
  | {
      readonly kind: 'dash';
      readonly x: number;
      readonly y: number;
      readonly angle: number;
    }
  | {
      readonly kind: 'telegraphStart';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly duration: number;
      readonly enemyKind: EnemyKind;
    }
  | {
      readonly kind: 'telegraphDetonate';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly enemyKind: EnemyKind;
    }
  | {
      readonly kind: 'pickupShard';
      readonly x: number;
      readonly y: number;
      readonly points: number;
      readonly combo: number;
    }
  | {
      readonly kind: 'pickupHeal';
      readonly x: number;
      readonly y: number;
      readonly healAmount: number;
    }
  | {
      readonly kind: 'overdriveCast';
      readonly x: number;
      readonly y: number;
      readonly strikes: readonly { readonly x: number; readonly y: number; readonly damage: number }[];
      readonly shieldDuration: number;
    }
  | {
      readonly kind: 'spawnPortal';
      readonly x: number;
      readonly y: number;
      readonly boss: boolean;
    }
  | {
      readonly kind: 'playerHurt';
      readonly x: number;
      readonly y: number;
      readonly remainingHp: number;
    }
  | {
      readonly kind: 'coreHurt';
      readonly x: number;
      readonly y: number;
      readonly remainingHp: number;
    }
  | {
      readonly kind: 'waveBanner';
      readonly wave: number;
      readonly bossWave: boolean;
    };

export interface BastionWorld {
  scene: string | null;
  galleryFocus: GalleryFocus;
  galleryVfxTimer: number;
  galleryVfxStep: number;
  time: number;
  nextId: number;
  score: number;
  kills: number;
  wave: number;
  waveElapsed: number;
  waveQuota: number;
  waveSpawned: number;
  waveKills: number;
  spawnTimer: number;
  bossSpawnedThisWave: boolean;
  bossActiveId: string | null;
  bannerTimer: number;
  bannerText: string;
  outcome: 'playing' | 'gameover' | 'victory';
  player: PlayerState;
  core: SanctuaryCoreState;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  telegraphs: TelegraphZone[];
  pickups: PickupEntity[];
}
