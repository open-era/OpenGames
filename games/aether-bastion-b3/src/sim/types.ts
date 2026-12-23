export type EnemyArchetype = 'wisp' | 'sentinel' | 'mortar' | 'warden';
export type PickupKind = 'shard' | 'mend';
export type ProjectileKind = 'bolt' | 'mortar' | 'warden-orb';
export type HazardKind = 'mortar-ring' | 'sentinel-slam' | 'warden-strike';

export interface WavePlan {
  readonly wave: number;
  readonly title: string;
  readonly targetActive: number;
  readonly quota: number;
  readonly spawnInterval: number;
  readonly hpScale: number;
  readonly weights: { readonly wisp: number; readonly sentinel: number; readonly mortar: number };
  readonly hasBoss: boolean;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  radius: number;
  shieldBrokenTimer: number;
  attackCd: number;
  telegraphTimer: number;
  telegraphDuration: number;
  telegraphKind: 'none' | 'lunge' | 'slam' | 'mortar' | 'storm';
  telegraphTargetX: number;
  telegraphTargetY: number;
  lungeTimer: number;
  lungeVx: number;
  lungeVy: number;
  hitFlash: number;
  animPhase: number;
  stride: number;
  isBoss: boolean;
}

export interface ProjectileEntity {
  id: string;
  kind: ProjectileKind;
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
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
}

export interface TelegraphHazard {
  id: string;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
  damage: number;
  ownerId: string;
}

export interface PickupEntity {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
  phase: number;
}

export interface ActivePortal {
  id: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export type BastionEvent =
  | { kind: 'bolt-fire'; x: number; y: number; angle: number }
  | { kind: 'slash'; x: number; y: number; angle: number; hitCount: number }
  | { kind: 'dash'; x: number; y: number; angle: number }
  | { kind: 'overdrive'; x: number; y: number; targets: readonly { x: number; y: number }[] }
  | { kind: 'enemy-hit'; targetId: string; x: number; y: number; damage: number; shielded: boolean; lethal: boolean; angle: number; crit: boolean }
  | { kind: 'enemy-kill'; x: number; y: number; score: number; isBoss: boolean; kindName: EnemyArchetype }
  | { kind: 'hero-hit'; x: number; y: number; damage: number; shielded: boolean }
  | { kind: 'core-hit'; x: number; y: number; damage: number }
  | { kind: 'pickup'; pickupKind: PickupKind; x: number; y: number; amount: number }
  | { kind: 'telegraph'; hazardId: string; hazardKind: HazardKind; x: number; y: number; radius: number; duration: number }
  | { kind: 'hazard-detonate'; hazardKind: HazardKind; x: number; y: number; radius: number }
  | { kind: 'portal-open'; x: number; y: number }
  | { kind: 'wave-start'; wave: number; title: string; hasBoss: boolean }
  | { kind: 'wave-clear'; wave: number; healX: number; healY: number };

export interface BastionWorld {
  time: number;
  status: 'playing' | 'over';
  galleryFocus: string | null;
  nextId: number;

  // Hero state
  px: number;
  py: number;
  vx: number;
  vy: number;
  aimAngle: number;
  stride: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  slashCd: number;
  slashAnim: number;
  dashCd: number;
  dashTimer: number;
  dashAngle: number;
  iframeTimer: number;
  shieldTimer: number;
  overdrive: number;
  heroHitFlash: number;

  // Sanctuary Core state
  coreHp: number;
  coreMaxHp: number;
  coreHitFlash: number;
  corePulse: number;

  // Wave & Score progression
  wave: number;
  waveTitle: string;
  waveBannerTimer: number;
  waveSpawned: number;
  waveKilled: number;
  waveQuota: number;
  bossSpawnedThisWave: boolean;
  spawnTimer: number;
  score: number;
  kills: number;
  combo: number;
  comboTimer: number;
  shardsCollected: number;
  wavesCleared: number;
  lastPointerActive: boolean;

  // Entities
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  hazards: TelegraphHazard[];
  pickups: PickupEntity[];
  portals: ActivePortal[];
}
