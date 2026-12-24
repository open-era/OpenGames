import type { EnemyKind } from '../content/waves.ts';

export type BastionAction = 'left' | 'right' | 'up' | 'down' | 'fire' | 'slash' | 'dash' | 'overdrive';

export type ZoneKind = 'mortar' | 'lightning' | 'pulse' | 'bash' | 'bite' | 'core-mortar';

export type HitWeight = 'light' | 'heavy' | 'crit';

export type GalleryFocus =
  | null
  | 'all'
  | 'hero'
  | 'wisp'
  | 'sentinel'
  | 'brute'
  | 'warden'
  | 'core'
  | 'shard'
  | 'heal'
  | 'bolt'
  | 'slash'
  | 'hit'
  | 'blast'
  | 'dash'
  | 'telegraph'
  | 'pickup'
  | 'overdrive';

export type BastionEvent =
  | { readonly kind: 'bolt'; readonly x: number; readonly y: number; readonly angle: number; readonly overdrive: boolean }
  | { readonly kind: 'slash'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'hit'; readonly weight: HitWeight; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly kind: 'shieldHit'; readonly x: number; readonly y: number }
  | { readonly kind: 'shieldBreak'; readonly x: number; readonly y: number }
  | { readonly kind: 'kill'; readonly x: number; readonly y: number; readonly enemy: EnemyKind; readonly boss: boolean }
  | { readonly kind: 'pickupShard'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly kind: 'pickupHeart'; readonly x: number; readonly y: number }
  | { readonly kind: 'dash'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'telegraph'; readonly x: number; readonly y: number; readonly radius: number; readonly zone: ZoneKind }
  | { readonly kind: 'strike'; readonly x: number; readonly y: number; readonly radius: number; readonly zone: ZoneKind }
  | { readonly kind: 'overdrive'; readonly x: number; readonly y: number }
  | { readonly kind: 'pulse'; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: 'lightning'; readonly x: number; readonly y: number; readonly radius: number; readonly sourceX: number; readonly sourceY: number }
  | { readonly kind: 'hurt'; readonly x: number; readonly y: number }
  | { readonly kind: 'shieldAbsorb'; readonly x: number; readonly y: number }
  | { readonly kind: 'coreHit'; readonly x: number; readonly y: number }
  | { readonly kind: 'spawn'; readonly x: number; readonly y: number; readonly enemy: EnemyKind }
  | { readonly kind: 'wave'; readonly wave: number }
  | { readonly kind: 'comboBreak' }
  | { readonly kind: 'victory' }
  | { readonly kind: 'gameover' };

export interface Bolt {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  life: number;
  total: number;
  dmg: number;
  crit: boolean;
  overdrive: boolean;
  radius: number;
  active: boolean;
}

export interface Enemy {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  shield: number;
  shieldMax: number;
  shieldBroken: number;
  shieldRegenDelay: number;
  state: 'spawn' | 'move' | 'windup' | 'lunge' | 'recover';
  stateT: number;
  stateDur: number;
  angle: number;
  hitFlash: number;
  cooldown: number;
  attackCount: number;
  windupZone: number;
  targetX: number;
  targetY: number;
  windupTotal: number;
  slashMark: number;
  orbitDir: number;
  phase: number;
  charge: number;
  coreDrainTick: number;
  active: boolean;
}

export interface Zone {
  id: number;
  kind: ZoneKind;
  x: number;
  y: number;
  radius: number;
  timer: number;
  total: number;
  phase: 'warn' | 'strike';
  strikeT: number;
  damage: number;
  coreDamage: number;
  sourceId: string;
  dealt: boolean;
  angle: number;
  active: boolean;
}

export interface Shell {
  id: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  kind: 'mortar';
  active: boolean;
}

export interface Pickup {
  id: string;
  kind: 'shard' | 'heart';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  value: number;
  phase: number;
  active: boolean;
}

export interface TrailMark {
  x: number;
  y: number;
  angle: number;
  life: number;
  total: number;
  active: boolean;
}

export interface PulseFx {
  x: number;
  y: number;
  radius: number;
  age: number;
  total: number;
  kind: 'overdrive' | 'shield';
  active: boolean;
}

export interface LightningFx {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  age: number;
  total: number;
  seed: number;
  active: boolean;
}

export interface BastionWorld {
  scene: string | null;
  galleryFocus: GalleryFocus;
  galleryTick: number;

  // Run state
  tick: number;
  time: number;
  outcome: 'playing' | 'gameover' | 'victory';
  frameId: number;

  // Player
  px: number;
  py: number;
  vx: number;
  vy: number;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  aimAngle: number;
  stridePhase: number;
  hp: number;
  maxHp: number;
  shield: number;
  shieldMax: number;
  energy: number;
  overdriveTimer: number;
  overdriveTick: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  invuln: number;
  hurtFlash: number;
  fireCd: number;
  slashCd: number;
  slashTimer: number;
  slashAngle: number;
  slashId: number;
  slashHeavy: boolean;

  // Score / combo
  score: number;
  kills: number;
  shards: number;
  combo: number;
  comboTimer: number;
  bestCombo: number;

  // Sanctuary core
  coreX: number;
  coreY: number;
  coreHp: number;
  coreMaxHp: number;
  corePulse: number;
  coreHitFlash: number;

  // Waves
  wave: number;
  waveTitle: string;
  waveSubtitle: string;
  waveBanner: number;
  waveSpawnCounts: number[];
  bossesDefeated: number;
  victoryShown: boolean;

  // Camera
  camX: number;
  camY: number;

  // Entities
  enemies: Enemy[];
  bolts: Bolt[];
  zones: Zone[];
  shells: Shell[];
  pickups: Pickup[];
  trailMarks: TrailMark[];
  pulses: PulseFx[];
  lightnings: LightningFx[];
  nextId: number;
}

export interface CameraPoint {
  readonly x: number;
  readonly y: number;
}
