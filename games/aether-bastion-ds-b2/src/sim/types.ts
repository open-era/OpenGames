import type { EnemyKind, HazardKind, PickupKind } from '../content/catalog.ts';

export type AetherAction = 'left' | 'right' | 'up' | 'down' | 'attack' | 'slash' | 'dash' | 'overdrive';

export type GalleryFocus = 'all' | null;

export type AetherEvent =
  | { readonly kind: 'shoot'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'slash'; readonly x: number; readonly y: number; readonly angle: number }
  | {
      readonly kind: 'hit';
      readonly x: number;
      readonly y: number;
      readonly angle: number;
      readonly amount: number;
      readonly targetId: string;
      readonly heavy: boolean;
      readonly lethal: boolean;
      readonly shield: boolean;
      readonly enemyKind: EnemyKind;
    }
  | {
      readonly kind: 'kill';
      readonly x: number;
      readonly y: number;
      readonly id: string;
      readonly enemyKind: EnemyKind;
      readonly score: number;
      readonly boss: boolean;
    }
  | { readonly kind: 'dash'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'overdrive'; readonly x: number; readonly y: number; readonly targets: readonly { readonly x: number; readonly y: number }[] }
  | { readonly kind: 'shield-on'; readonly x: number; readonly y: number }
  | { readonly kind: 'shield-block'; readonly x: number; readonly y: number }
  | { readonly kind: 'shield-off'; readonly x: number; readonly y: number }
  | { readonly kind: 'shield-zap'; readonly x: number; readonly y: number; readonly angle: number }
  | { readonly kind: 'pickup'; readonly x: number; readonly y: number; readonly points: number; readonly pickupKind: PickupKind }
  | { readonly kind: 'heal'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly kind: 'hazard'; readonly x: number; readonly y: number; readonly radius: number; readonly hazardKind: HazardKind; readonly dur: number }
  | { readonly kind: 'explode'; readonly x: number; readonly y: number; readonly radius: number; readonly hazardKind: HazardKind }
  | { readonly kind: 'lightning-impact'; readonly x: number; readonly y: number }
  | { readonly kind: 'enemy-shoot'; readonly x: number; readonly y: number; readonly angle: number; readonly boss: boolean }
  | { readonly kind: 'hero-hurt'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly kind: 'core-hurt'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly kind: 'portal'; readonly x: number; readonly y: number }
  | { readonly kind: 'wave'; readonly wave: number; readonly boss: boolean }
  | { readonly kind: 'victory'; readonly x: number; readonly y: number }
  | { readonly kind: 'gameover'; readonly x: number; readonly y: number };

export interface HeroState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  invuln: number;
  hurtFlash: number;
  stridePhase: number;
  dashCd: number;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  attackCd: number;
  muzzleFlash: number;
  muzzleSide: number;
  slashCd: number;
  slashTimer: number;
  slashAngle: number;
  overdriveCd: number;
  shieldTimer: number;
  shieldTick: number;
  healTimer: number;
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
  speed: number;
  dmg: number;
  baseScore: number;
  state: 'chase' | 'windup' | 'attack' | 'recover';
  timer: number;
  windupDur: number;
  attackCd: number;
  angle: number;
  phase: number;
  hurtFlash: number;
  stun: number;
  shieldHp: number;
  shieldMax: number;
  shieldRegen: number;
  pattern: number;
  bossWave: number;
  enraged: boolean;
  lungeDirX: number;
  lungeDirY: number;
  lungeHit: boolean;
  targetX: number;
  targetY: number;
  hazardId: string;
  summonLeft: number;
}

export interface PlayerBolt {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  radius: number;
  hot: boolean;
}

export interface EnemyBolt {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  radius: number;
  angle: number;
  boss: boolean;
}

export interface MortarShell {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  hazardId: string;
}

export interface HazardZone {
  id: string;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  t: number;
  dur: number;
  angle: number;
  dmgHero: number;
  dmgCore: number;
  ownerId: string;
}

export interface Pickup {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  value: number;
  phase: number;
}

export interface SlashArc {
  x: number;
  y: number;
  angle: number;
  t: number;
  dur: number;
}

export type Outcome = 'playing' | 'victory' | 'gameover';

export interface AetherWorld {
  scene: string | null;
  galleryFocus: GalleryFocus;
  seed: number;
  time: number;
  tick: number;
  outcome: Outcome;
  endTimer: number;
  hero: HeroState;
  core: { x: number; y: number; hp: number; maxHp: number; hurtFlash: number };
  enemies: Enemy[];
  bolts: PlayerBolt[];
  enemyBolts: EnemyBolt[];
  shells: MortarShell[];
  hazards: HazardZone[];
  pickups: Pickup[];
  slashes: SlashArc[];
  wave: number;
  waveTimer: number;
  waveDur: number;
  spawnTimer: number;
  waveQueue: EnemyKind[];
  waveBossSpawned: boolean;
  score: number;
  kills: number;
  combo: number;
  comboTimer: number;
  multiplier: number;
  coreDrainCd: number;
  nextId: number;
  events: AetherEvent[];
}
