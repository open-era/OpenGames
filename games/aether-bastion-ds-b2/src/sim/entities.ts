import type { RngInterface } from '@engine';
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  CORE_MAX_HP,
  CORE_X,
  CORE_Y,
  GALLERY_ROW1,
  GALLERY_ROW1_Y,
  GALLERY_ROW2_Y,
  HERO_MAX_HP,
  PICKUP_VALUE_MOTE,
  TOTAL_WAVES,
  enemyStats,
  multiplierFor,
  waveDef,
  type AddKind,
  type EnemyKind,
  type PickupKind,
} from '../content/catalog.ts';
import type {
  AetherEvent,
  AetherWorld,
  Enemy,
  HazardZone,
  HeroState,
  Pickup,
} from './types.ts';

export function makeHero(x: number, y: number): HeroState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    aimAngle: -Math.PI * 0.5,
    hp: HERO_MAX_HP,
    maxHp: HERO_MAX_HP,
    invuln: 0.5,
    hurtFlash: 0,
    stridePhase: 0,
    dashCd: 0,
    dashTimer: 0,
    dashDirX: 1,
    dashDirY: 0,
    attackCd: 0,
    muzzleFlash: 0,
    muzzleSide: 1,
    slashCd: 0,
    slashTimer: 0,
    slashAngle: -Math.PI * 0.5,
    overdriveCd: 0,
    shieldTimer: 0,
    shieldTick: 0,
    healTimer: 0,
  };
}

export function spawnEnemy(
  w: AetherWorld,
  kind: EnemyKind,
  x: number,
  y: number,
  rng: RngInterface,
  bossWave = 0,
): Enemy {
  const def = waveDef(w.wave);
  const stats = enemyStats(kind, w.wave, def.bossHp > 0 ? def.bossHp : 300);
  const enemy: Enemy = {
    id: `e${w.nextId++}`,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    speed: stats.speed,
    dmg: stats.dmg,
    baseScore: stats.score,
    state: 'chase',
    timer: 0,
    windupDur: 0,
    attackCd: rng.range(0.7, 1.9),
    angle: Math.atan2(CORE_Y - y, CORE_X - x),
    phase: rng.angle(),
    hurtFlash: 0,
    stun: 0,
    shieldHp: stats.shield,
    shieldMax: stats.shield,
    shieldRegen: 0,
    pattern: 0,
    bossWave,
    enraged: false,
    lungeDirX: 0,
    lungeDirY: 0,
    lungeHit: false,
    targetX: CORE_X,
    targetY: CORE_Y,
    hazardId: '',
    summonLeft: 0,
  };
  w.enemies.push(enemy);
  return enemy;
}

export function spawnPickup(
  w: AetherWorld,
  kind: PickupKind,
  x: number,
  y: number,
  rng: RngInterface,
): void {
  const angle = rng.angle();
  const speed = kind === 'surge' ? rng.range(30, 80) : rng.range(50, 130);
  const pickup: Pickup = {
    id: `p${w.nextId++}`,
    kind,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: 0,
    value: kind === 'mote' ? PICKUP_VALUE_MOTE : kind === 'heal' ? 18 : 35,
    phase: rng.angle(),
  };
  w.pickups.push(pickup);
}

export function addHazard(
  w: AetherWorld,
  kind: HazardZone['kind'],
  x: number,
  y: number,
  radius: number,
  dur: number,
  dmgHero: number,
  dmgCore: number,
  ownerId: string,
  angle = 0,
): HazardZone {
  const zone: HazardZone = {
    id: `h${w.nextId++}`,
    kind,
    x,
    y,
    radius,
    t: 0,
    dur,
    angle,
    dmgHero,
    dmgCore,
    ownerId,
  };
  w.hazards.push(zone);
  return zone;
}

export function emitEv(w: AetherWorld, ev: AetherEvent): void {
  w.events.push(ev);
}

/** Pick a spawn point on the deck rim, biased away from the hero. */
export function rimSpawnPoint(
  rng: RngInterface,
  px: number,
  py: number,
  margin = 26,
): { x: number; y: number } {
  for (let i = 0; i < 6; i += 1) {
    const side = rng.int(0, 3);
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = rng.range(ARENA_LEFT + margin, ARENA_RIGHT - margin);
      y = ARENA_TOP + margin;
    } else if (side === 1) {
      x = ARENA_RIGHT - margin;
      y = rng.range(ARENA_TOP + margin, ARENA_BOTTOM - margin);
    } else if (side === 2) {
      x = rng.range(ARENA_LEFT + margin, ARENA_RIGHT - margin);
      y = ARENA_BOTTOM - margin;
    } else {
      x = ARENA_LEFT + margin;
      y = rng.range(ARENA_TOP + margin, ARENA_BOTTOM - margin);
    }
    if (Math.hypot(x - px, y - py) > 150 || i === 5) return { x, y };
  }
  return { x: ARENA_LEFT + margin, y: ARENA_TOP + margin };
}

export function buildWaveQueue(wave: number): EnemyKind[] {
  const def = waveDef(wave);
  const queue: EnemyKind[] = [];
  const addKinds: AddKind[] = ['wisp', 'sentinel', 'mortar'];
  // Interleave archetypes so each wave has a readable mixture.
  const remaining: Record<AddKind, number> = {
    wisp: def.adds.wisp ?? 0,
    sentinel: def.adds.sentinel ?? 0,
    mortar: def.adds.mortar ?? 0,
  };
  const order: AddKind[] = [];
  let guard = 0;
  while (guard < 200) {
    let pushed = false;
    for (const k of addKinds) {
      if (remaining[k] > 0) {
        order.push(k);
        remaining[k] -= 1;
        pushed = true;
      }
    }
    if (!pushed) break;
    guard += 1;
  }
  // Open with wisps, sprinkle sentinels then mortars later.
  const wisps = order.filter((k) => k === 'wisp');
  const others = order.filter((k) => k !== 'wisp');
  const mixed: EnemyKind[] = [...wisps.slice(0, 2), ...others, ...wisps.slice(2)];
  queue.push(...mixed);
  if (def.boss) queue.push('boss');
  return queue;
}

export function initWave(w: AetherWorld, wave: number, rng: RngInterface, announce: boolean): void {
  w.wave = wave;
  w.waveTimer = 0;
  w.waveDur = 0;
  w.spawnTimer = 0.6;
  w.waveQueue = buildWaveQueue(wave);
  w.waveBossSpawned = !waveDef(wave).boss;
  if (announce) {
    emitEv(w, { kind: 'wave', wave, boss: waveDef(wave).boss });
  } else {
    emitEv(w, { kind: 'wave', wave, boss: waveDef(wave).boss });
  }
  void rng;
}

export function galleryPickup(kind: PickupKind, x: number, y: number, id: string): Pickup {
  return { id, kind, x, y, vx: 0, vy: 0, age: 0, value: 0, phase: id.length * 0.7 };
}

export function createGalleryWorld(scene: string): AetherWorld {
  const w: AetherWorld = {
    scene,
    galleryFocus: 'all',
    seed: 42,
    time: 0,
    tick: 0,
    outcome: 'playing',
    endTimer: 0,
    hero: makeHero(GALLERY_ROW1[0]?.x ?? 84, GALLERY_ROW1_Y),
    core: { x: GALLERY_ROW1[5]?.x ?? 678, y: GALLERY_ROW1_Y, hp: CORE_MAX_HP, maxHp: CORE_MAX_HP, hurtFlash: 0 },
    enemies: [
      { ...galleryEnemy('wisp', 194, GALLERY_ROW1_Y) },
      { ...galleryEnemy('sentinel', 304, GALLERY_ROW1_Y) },
      { ...galleryEnemy('mortar', 414, GALLERY_ROW1_Y) },
      { ...galleryEnemy('boss', 548, GALLERY_ROW1_Y) },
    ],
    bolts: [],
    enemyBolts: [],
    shells: [],
    hazards: [],
    pickups: [
      galleryPickup('mote', (GALLERY_ROW1[6]?.x ?? 806) - 20, GALLERY_ROW1_Y - 6, 'g_mote'),
      galleryPickup('heal', (GALLERY_ROW1[6]?.x ?? 806) - 14, GALLERY_ROW1_Y + 22, 'g_heal'),
      galleryPickup('surge', (GALLERY_ROW1[6]?.x ?? 806) + 24, GALLERY_ROW1_Y + 16, 'g_surge'),
    ],
    slashes: [],
    wave: TOTAL_WAVES,
    waveTimer: 0,
    waveDur: 0,
    spawnTimer: 0,
    waveQueue: [],
    waveBossSpawned: true,
    score: 0,
    kills: 0,
    combo: 0,
    comboTimer: 0,
    multiplier: 1,
    coreDrainCd: 0,
    nextId: 1,
    events: [],
  };
  void GALLERY_ROW2_Y;
  return w;
}

function galleryEnemy(kind: EnemyKind, x: number, y: number): Enemy {
  const stats = enemyStats(kind, 3, 340);
  return {
    id: `g_${kind}`,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    speed: stats.speed,
    dmg: stats.dmg,
    baseScore: stats.score,
    state: 'chase',
    timer: 0,
    windupDur: 0,
    attackCd: 1,
    angle: Math.PI * 0.5,
    phase: 0.6,
    hurtFlash: 0,
    stun: 0,
    shieldHp: stats.shield,
    shieldMax: stats.shield,
    shieldRegen: 0,
    pattern: 1,
    bossWave: 0,
    enraged: false,
    lungeDirX: 0,
    lungeDirY: 0,
    lungeHit: false,
    targetX: x,
    targetY: y + 40,
    hazardId: '',
    summonLeft: 0,
  };
}

export function refreshMultiplier(w: AetherWorld): void {
  w.multiplier = multiplierFor(w.combo);
}
