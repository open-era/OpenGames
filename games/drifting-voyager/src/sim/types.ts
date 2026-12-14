/**
 * Pure simulation contracts and constants for Drifting Voyager (`drifting-voyager`).
 * Zero DOM, Canvas, WebAudio, or Math.random usage.
 */

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const WATERLINE_Y = 552;
export const PIER_Y = 508;
export const PIER_MIN_X = 96;
export const PIER_MAX_X = 224;
export const ARCHER_START_X = 154;
export const ARCHER_W = 78;
export const ARCHER_H = 92;

export const GRAVITY = 520;
export const ARROW_DRAG = 0.24;
export const MIN_DRAW_SPEED = 490;
export const MAX_DRAW_SPEED = 1120;
export const FULL_DRAW_SEC = 0.56;
export const MAX_WARDS = 3;

export type VoyagerAction = 'fire' | 'cancel' | 'focus' | 'left' | 'right' | 'up' | 'down';

export type TargetKind = 'buoy' | 'skiff' | 'vane' | 'corsair' | 'bell' | 'galleon';

export type MedalTier = 'NONE' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export type BowFsmState = 'idle' | 'draw' | 'fullDraw' | 'recover';

export interface WindState {
  current: number;          // px/s^2 horizontal wind acceleration (-240..+240)
  target: number;           // upcoming wind target
  telegraphSec: number;     // > 0 while announcing upcoming shift (>= 0.72s)
  telegraphTotal: number;
  shiftTimer: number;       // seconds until next shift
  gustPhase: number;        // smooth oscillation phase
}

export interface ArcherState {
  x: number;
  y: number;
  vx: number;
  aimAngle: number;         // radians (-1.22 to +0.26)
  bowState: BowFsmState;
  drawCharge: number;       // 0..1
  holdSec: number;
  recoverSec: number;
  swayPhase: number;
  focusMeter: number;       // 0..1
  focusActive: boolean;
  wards: number;            // 0..MAX_WARDS
  invulnSec: number;
  lastShotAngle: number;
  recoilSec: number;
  stepFrame: number;
  dragOriginX: number;
  dragOriginY: number;
  isPointerDrawing: boolean;
  isKeyDrawing: boolean;
}

export interface TargetEntity {
  id: string;
  kind: TargetKind;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  radius: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  points: number;
  phase: number;
  patrolSpeed: number;
  patrolAmpX: number;
  patrolAmpY: number;
  bobAmp: number;
  shutterClosed: boolean;
  shutterTimer: number;
  shutterTelegraph: number; // >= 0.60s telegraph before toggling
  attackTimer: number;
  telegraphSec: number;     // >= 0.72s before firing sea-flare
  telegraphTotal: number;
  flashSec: number;
  alive: boolean;
  bossLanterns: [boolean, boolean, boolean];
  ringCooldown: number;
}

export interface ArrowEntity {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  bounces: number;
  active: boolean;
  trail: { x: number; y: number }[];
  powered: boolean;
}

export interface HazardFlare {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  age: number;
  active: boolean;
  sourceX: number;
  sourceY: number;
}

export type VoyagerEvent =
  | { readonly kind: 'drawStart' }
  | { readonly kind: 'shoot'; readonly x: number; readonly y: number; readonly power: number; readonly focused: boolean }
  | { readonly kind: 'bullseye'; readonly x: number; readonly y: number; readonly points: number; readonly combo: number; readonly targetId: string }
  | { readonly kind: 'hit'; readonly x: number; readonly y: number; readonly points: number; readonly combo: number; readonly targetId: string; readonly ring: 'outer' | 'inner' }
  | { readonly kind: 'ricochet'; readonly x: number; readonly y: number }
  | { readonly kind: 'splash'; readonly x: number; readonly y: number }
  | { readonly kind: 'bank'; readonly x: number; readonly y: number; readonly amount: number; readonly restoredWard: boolean }
  | { readonly kind: 'intercept'; readonly x: number; readonly y: number; readonly points: number }
  | { readonly kind: 'windShift'; readonly nextWind: number }
  | { readonly kind: 'flareTelegraph'; readonly x: number; readonly y: number }
  | { readonly kind: 'flareLaunch'; readonly x: number; readonly y: number }
  | { readonly kind: 'playerHit'; readonly x: number; readonly y: number; readonly lostLoot: number; readonly wardsLeft: number }
  | { readonly kind: 'stageClear'; readonly stage: number; readonly medal: MedalTier; readonly bonus: number }
  | { readonly kind: 'bossReveal'; readonly stage: number }
  | { readonly kind: 'gameover'; readonly finalScore: number };

export interface StageDefinition {
  readonly stage: number;
  readonly name: string;
  readonly baseWind: number;
  readonly windRange: number;
  readonly shiftEverySec: number;
  readonly parSec: number;
  readonly isBossStage: boolean;
  readonly lightingShift: number; // 0..1 atmospheric tint shift per stage
  readonly spawns: readonly {
    readonly kind: TargetKind;
    readonly x: number;
    readonly y: number;
    readonly patrolAmpX: number;
    readonly patrolAmpY: number;
    readonly patrolSpeed: number;
    readonly phase: number;
  }[];
}

export interface DriftingWorld {
  tick: number;
  time: number;
  stageTime: number;
  stage: number;
  stageName: string;
  stageBannerSec: number;
  bankedScore: number;
  unbankedHaul: number;
  score: number;            // bankedScore + unbankedHaul (total displayed & tracked)
  combo: number;
  maxCombo: number;
  bullseyes: number;
  shotsFired: number;
  shotsHit: number;
  medalsEarned: number;
  lastMedal: MedalTier;
  arrowsQuiver: number;     // bonus streak gauge / infinite arrows with brisk cadence
  outcome: 'playing' | 'gameover' | 'victory';
  galleryMode: boolean;
  nextEntityId: number;
  wind: WindState;
  archer: ArcherState;
  targets: TargetEntity[];
  arrows: ArrowEntity[];
  flares: HazardFlare[];
  bellSpawnedForStage: boolean;
  stageTransitionSec: number;
  bossActive: boolean;
  lastBankPulse: number;
}
