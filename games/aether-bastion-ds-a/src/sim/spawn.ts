import { clamp } from '@engine';
import type { RngInterface, SimInitContext } from '@engine';
import {
  ARENA_H, ARENA_MARGIN, ARENA_W, BOLT_LIFE, BOLT_RADIUS, BOLT_SPEED, CORE_MAX_HP, CORE_X, CORE_Y,
  ENEMY_STATS, MORTAR_CORE_DAMAGE, MORTAR_DAMAGE, MORTAR_RADIUS, OVERDRIVE_MAX, OVERDRIVE_PULSE_RADIUS,
  OVERDRIVE_SHIELD, PLAYER_MAX_HP, WAVES, type EnemyKind,
} from '../content/waves.ts';
import type { BastionEvent, BastionWorld, Bolt, Enemy, GalleryFocus, Pickup, Zone, ZoneKind } from './types.ts';

export const VIEW_HALF_W = 314;
export const VIEW_HALF_H = 177;

/** Gallery pedestal anchor positions (world units). */
export const GALLERY_SPOTS = {
  hero: { x: 600, y: 430 },
  allHero: { x: 150, y: 470 },
  wisp: { x: 580, y: 118 },
  sentinel: { x: 740, y: 118 },
  brute: { x: 900, y: 118 },
  warden: { x: 1062, y: 118 },
  core: { x: 300, y: 118 },
  shard: { x: 160, y: 118 },
  heal: { x: 225, y: 118 },
  bolt: { x: 118, y: 300 },
  slash: { x: 262, y: 300 },
  hit: { x: 398, y: 300 },
  blast: { x: 538, y: 300 },
  dash: { x: 676, y: 300 },
  telegraph: { x: 818, y: 300 },
  pickup: { x: 958, y: 300 },
  overdrive: { x: 1082, y: 300 },
} as const;

export function resolveGalleryFocus(scene: string | null, params: Readonly<Record<string, string>>): GalleryFocus {
  if (!scene) return null;
  if (scene === 'gallery') return 'all';
  if (!scene.startsWith('gallery')) return null;
  const sub = (params['id'] ?? params['entry'] ?? scene.slice(8).replace(/^:/, '')).toLowerCase();
  if (sub === '' || sub === 'all') return 'all';
  if (sub === 'enemy') return 'sentinel';
  if (sub === 'pickup') return 'shard';
  if (sub === 'boss') return 'warden';
  if (sub === 'hero' || sub === 'wisp' || sub === 'sentinel' || sub === 'brute' || sub === 'warden' || sub === 'core' || sub === 'shard' || sub === 'heal' || sub === 'bolt' || sub === 'slash' || sub === 'hit' || sub === 'blast' || sub === 'dash' || sub === 'telegraph' || sub === 'pickup' || sub === 'overdrive') {
    return sub;
  }
  return 'all';
}

export function baseWorld(): BastionWorld {
  return {
    scene: null,
    galleryFocus: null,
    galleryTick: 0,
    tick: 0,
    time: 0,
    outcome: 'playing',
    frameId: 0,
    px: CORE_X - 18,
    py: CORE_Y + 150,
    vx: 0,
    vy: 0,
    moveX: 0,
    moveY: 0,
    aimX: CORE_X + 40,
    aimY: CORE_Y + 40,
    aimAngle: 0,
    stridePhase: 0,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    shield: 0,
    shieldMax: OVERDRIVE_SHIELD,
    energy: 0,
    overdriveTimer: 0,
    overdriveTick: 0,
    dashCd: 0,
    dashTimer: 0,
    dashDirX: 1,
    dashDirY: 0,
    invuln: 0,
    hurtFlash: 0,
    fireCd: 0,
    slashCd: 0,
    slashTimer: 0,
    slashAngle: 0,
    slashId: 0,
    slashHeavy: false,
    score: 0,
    kills: 0,
    shards: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    coreX: CORE_X,
    coreY: CORE_Y,
    coreHp: CORE_MAX_HP,
    coreMaxHp: CORE_MAX_HP,
    corePulse: 0,
    coreHitFlash: 0,
    wave: 1,
    waveTitle: WAVES[0]?.title ?? 'FIRST LIGHT',
    waveSubtitle: WAVES[0]?.subtitle ?? '',
    waveBanner: 0,
    waveSpawnCounts: WAVES.map(() => 0),
    bossesDefeated: 0,
    victoryShown: false,
    camX: CORE_X,
    camY: CORE_Y + 120,
    enemies: [],
    bolts: [],
    zones: [],
    shells: [],
    pickups: [],
    trailMarks: [],
    pulses: [],
    lightnings: [],
    nextId: 1,
  };
}

export interface TickCtx {
  readonly rng: RngInterface;
  readonly emit: (ev: BastionEvent) => void;
  readonly time: number;
}

export function makeEnemy(id: string, kind: EnemyKind, x: number, y: number, seedOffset: number): Enemy {
  const st = ENEMY_STATS[kind];
  const shieldMax = kind === 'sentinel' ? 24 : 0;
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: st.hp,
    maxHp: st.hp,
    radius: st.radius,
    shield: shieldMax,
    shieldMax,
    shieldBroken: 0,
    shieldRegenDelay: 0,
    state: 'spawn',
    stateT: 0.55,
    stateDur: 0.55,
    angle: 0,
    hitFlash: 0,
    cooldown: 0.75 + (seedOffset % 7) * 0.1,
    attackCount: 0,
    windupZone: -1,
    targetX: x,
    targetY: y,
    windupTotal: 0.6,
    slashMark: 0,
    orbitDir: seedOffset % 2 === 0 ? 1 : -1,
    phase: (seedOffset % 11) * 0.57,
    charge: 0,
    coreDrainTick: 0,
    active: true,
  };
}

export function makeBolt(w: BastionWorld, x: number, y: number, angle: number, dmg: number, crit: boolean, overdrive: boolean): Bolt {
  const b: Bolt = {
    id: w.nextId,
    x,
    y,
    vx: Math.cos(angle) * BOLT_SPEED,
    vy: Math.sin(angle) * BOLT_SPEED,
    angle,
    life: BOLT_LIFE,
    total: BOLT_LIFE,
    dmg,
    crit,
    overdrive,
    radius: BOLT_RADIUS,
    active: true,
  };
  w.nextId += 1;
  w.bolts.push(b);
  return b;
}

export function makeZone(
  w: BastionWorld,
  kind: ZoneKind,
  x: number,
  y: number,
  radius: number,
  warnSec: number,
  damage: number,
  coreDamage: number,
  sourceId: string,
): Zone {
  const sec = Math.max(0.56, warnSec);
  const z: Zone = {
    id: w.nextId,
    kind,
    x: clamp(x, ARENA_MARGIN + 8, ARENA_W - ARENA_MARGIN - 8),
    y: clamp(y, ARENA_MARGIN + 8, ARENA_H - ARENA_MARGIN - 8),
    radius,
    timer: sec,
    total: sec,
    phase: 'warn',
    strikeT: 0,
    damage,
    coreDamage,
    sourceId,
    dealt: false,
    angle: 0,
    active: true,
  };
  w.nextId += 1;
  w.zones.push(z);
  return z;
}

export function makePickup(w: BastionWorld, kind: 'shard' | 'heart', x: number, y: number, angle: number, speed: number, value: number): void {
  const p: Pickup = {
    id: `pk_${w.nextId}`,
    kind,
    x: clamp(x, ARENA_MARGIN + 6, ARENA_W - ARENA_MARGIN - 6),
    y: clamp(y, ARENA_MARGIN + 6, ARENA_H - ARENA_MARGIN - 6),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    age: 0,
    value,
    phase: (w.nextId % 13) * 0.5,
    active: true,
  };
  w.nextId += 1;
  w.pickups.push(p);
}

export function spawnGallery(w: BastionWorld): void {
  const focus = w.galleryFocus;
  const isAll = focus === 'all';
  const wants = (k: string): boolean => isAll || focus === k;
  const heroPos = focus === 'hero' ? GALLERY_SPOTS.hero : GALLERY_SPOTS.allHero;
  w.px = heroPos.x;
  w.py = heroPos.y;
  w.aimAngle = -0.42;
  w.aimX = w.px + Math.cos(w.aimAngle) * 40;
  w.aimY = w.py + Math.sin(w.aimAngle) * 40;
  w.hp = 86;
  w.energy = OVERDRIVE_MAX;
  w.score = 12840;
  w.shards = 42;
  w.kills = 37;
  w.combo = 7;
  w.wave = 3;

  const place = (kind: EnemyKind, gx: number, gy: number, idx: number, state: Enemy['state'] = 'move'): Enemy => {
    const e = makeEnemy(`g_${kind}_${idx}`, kind, gx, gy, idx);
    e.state = state;
    e.stateT = 0;
    e.angle = 0.35 + idx * 0.4;
    e.cooldown = 99;
    w.enemies.push(e);
    return e;
  };
  const solo = (key: keyof typeof GALLERY_SPOTS): { x: number; y: number } =>
    isAll ? GALLERY_SPOTS[key] : { x: 600, y: 430 };

  if (isAll) {
    place('wisp', GALLERY_SPOTS.wisp.x, GALLERY_SPOTS.wisp.y, 0);
    place('sentinel', GALLERY_SPOTS.sentinel.x, GALLERY_SPOTS.sentinel.y, 1);
    place('brute', GALLERY_SPOTS.brute.x, GALLERY_SPOTS.brute.y, 2, 'windup');
    place('warden', GALLERY_SPOTS.warden.x, GALLERY_SPOTS.warden.y, 3);
    place('wisp', 500, 178, 4);
    place('wisp', 648, 190, 5);
    w.coreHp = 82;
  } else if (focus === 'wisp') {
    place('wisp', 588, 420, 0);
    place('wisp', 640, 400, 1);
  } else if (focus === 'sentinel') {
    place('sentinel', 600, 424, 0);
  } else if (focus === 'brute') {
    place('brute', 600, 424, 0, 'windup');
  } else if (focus === 'warden') {
    place('warden', 600, 424, 0);
  }

  if (wants('shard')) {
    const p = solo('shard');
    makePickup(w, 'shard', p.x, p.y, 0, 0, 5);
  }
  if (wants('heal')) {
    const p = solo('heal');
    makePickup(w, 'heart', p.x, p.y, 0, 0, 24);
  }
  if (focus === 'core') {
    w.coreX = 600;
    w.coreY = 430;
  } else if (isAll) {
    w.coreX = GALLERY_SPOTS.core.x;
    w.coreY = GALLERY_SPOTS.core.y;
  }
  if (wants('bolt')) {
    const p = solo('bolt');
    const b = makeBolt(w, p.x, p.y, -0.12, 18, false, false);
    b.life = 999; b.total = 999; b.vx = 0; b.vy = 0;
    if (focus === 'bolt') {
      const b2 = makeBolt(w, p.x + 60, p.y - 8, -0.12, 24, true, true);
      b2.life = 999; b2.total = 999; b2.vx = 0; b2.vy = 0;
    }
  }
  if (wants('slash')) {
    w.slashTimer = 0.36;
    w.slashAngle = -0.55;
    w.slashHeavy = true;
    w.slashId += 1;
  }
  if (wants('hit')) {
    const p = solo('hit');
    w.pulses.push({ x: p.x, y: p.y, radius: 46, age: 0.12, total: 0.6, kind: 'shield', active: true });
  }
  if (wants('blast')) {
    const p = solo('blast');
    w.pulses.push({ x: p.x, y: p.y, radius: 84, age: 0.1, total: 0.7, kind: 'overdrive', active: true });
  }
  if (wants('dash')) {
    const p = solo('dash');
    for (let i = 0; i < 5; i += 1) {
      w.trailMarks.push({
        x: p.x - 66 + i * 15,
        y: p.y + (i - 2) * 6.5,
        angle: -0.25,
        life: 0.42 - i * 0.04,
        total: 0.5,
        active: true,
      });
    }
  }
  if (wants('telegraph')) {
    const p = solo('telegraph');
    makeZone(w, 'mortar', p.x, p.y, MORTAR_RADIUS, 1.18, MORTAR_DAMAGE, MORTAR_CORE_DAMAGE, 'gallery');
  }
  if (wants('pickup')) {
    const p = solo('pickup');
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      makePickup(w, i === 6 ? 'heart' : 'shard', p.x + Math.cos(a) * 38, p.y + Math.sin(a) * 26, a, 0, 5);
    }
  }
  if (wants('overdrive')) {
    const p = solo('overdrive');
    w.pulses.push({ x: p.x, y: p.y, radius: OVERDRIVE_PULSE_RADIUS, age: 0.16, total: 0.62, kind: 'overdrive', active: true });
    w.pulses.push({ x: p.x, y: p.y, radius: 62, age: 0.14, total: 0.8, kind: 'shield', active: true });
    w.lightnings.push({ sx: p.x - 86, sy: p.y - 56, tx: p.x, ty: p.y, age: 0.05, total: 0.34, seed: 7, active: true });
    w.lightnings.push({ sx: p.x + 84, sy: p.y - 62, tx: p.x + 6, ty: p.y + 4, age: 0.05, total: 0.34, seed: 19, active: true });
  }
}

export function createBastionWorld(ctx: SimInitContext): BastionWorld {
  const w = baseWorld();
  const galleryFocus = resolveGalleryFocus(ctx.scene, ctx.params);
  w.scene = ctx.scene;
  w.galleryFocus = galleryFocus;
  if (galleryFocus !== null) {
    spawnGallery(w);
    return w;
  }
  // Opening pack: three wisps drift in so the first seconds already have targets.
  const start = ctx.rng.angle();
  for (let i = 0; i < 3; i += 1) {
    const a = start + i * 2.1;
    const x = clamp(CORE_X + Math.cos(a) * 250, 70, ARENA_W - 70);
    const y = clamp(CORE_Y + 90 + Math.sin(a) * 170, 70, ARENA_H - 70);
    w.enemies.push(makeEnemy(`e_${w.nextId++}`, 'wisp', x, y, i));
  }
  w.waveSpawnCounts[0] = 3;
  w.waveBanner = 2.4;
  return w;
}

