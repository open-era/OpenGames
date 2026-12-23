import {
  clamp,
  dist2D,
  resolveTelegraphSec,
  type RngInterface,
  type SimTickContext,
} from '@engine';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_X,
  CORE_Y,
  ENEMY_ARCHETYPES,
  getWaveBlueprint,
  MIN_TELEGRAPH_SEC,
  OVERDRIVE_LIGHTNING_DMG,
  OVERDRIVE_LIGHTNING_TARGETS,
  OVERDRIVE_MAX,
  OVERDRIVE_SHIELD_SEC,
  SPAWN_ANCHORS,
  type EnemyKind,
} from '../content/catalog.ts';
import type { AetherWorld, EnemyEntity, SimEvent } from './types.ts';

export function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function makeEnemy(
  w: AetherWorld,
  kind: EnemyKind,
  x: number,
  y: number,
  waveScale: number,
  animPhase: number,
): EnemyEntity {
  const spec = ENEMY_ARCHETYPES[kind];
  const hpMult = 1 + Math.max(0, waveScale - 1) * 0.22;
  const maxHp = Math.round(spec.maxHp * hpMult);
  w.nextId += 1;
  return {
    id: `${kind}_${w.nextId}`,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.atan2(CORE_Y - y, CORE_X - x),
    radius: spec.radius,
    hp: maxHp,
    maxHp,
    shieldHp: spec.hasShield ? Math.round(55 * hpMult) : 0,
    shieldBrokenTimer: 0,
    attackCd: spec.attackCooldown * 0.55,
    telegraphTimer: 0,
    telegraphDuration: resolveTelegraphSec(Math.max(MIN_TELEGRAPH_SEC, spec.telegraphSec), 'brisk-arcade'),
    telegraphTargetX: CORE_X,
    telegraphTargetY: CORE_Y,
    lungeTimer: 0,
    lungeVx: 0,
    lungeVy: 0,
    stunTimer: 0,
    hitFlash: 0,
    animPhase,
    wardenPattern: 0,
  };
}

export function pickWeightedEnemy(rng: RngInterface, wave: number): EnemyKind {
  const bp = getWaveBlueprint(wave);
  let total = 0;
  for (const item of bp.weights) total += item.weight;
  let roll = rng.range(0, total);
  for (const item of bp.weights) {
    roll -= item.weight;
    if (roll <= 0) return item.kind;
  }
  return 'wisp';
}

export function spawnPickup(
  w: AetherWorld,
  kind: 'shard' | 'heal',
  x: number,
  y: number,
  value: number,
  phase: number,
): void {
  if (w.pickups.length >= 24) return;
  w.nextId += 1;
  w.pickups.push({
    id: `${kind}_${w.nextId}`,
    kind,
    x: clamp(x, ARENA_MIN_X + 26, ARENA_MAX_X - 26),
    y: clamp(y, ARENA_MIN_Y + 26, ARENA_MAX_Y - 26),
    life: kind === 'heal' ? 20 : 16,
    phase,
    value,
  });
}

export function queuePortalSpawn(
  w: AetherWorld,
  kind: EnemyKind,
  ctx: SimTickContext<SimEvent>,
  preferredAnchor?: number,
): void {
  const idx =
    preferredAnchor !== undefined
      ? preferredAnchor % SPAWN_ANCHORS.length
      : ctx.rng.int(0, SPAWN_ANCHORS.length - 1);
  const anchor = SPAWN_ANCHORS[idx] ?? [140, 120];
  const sx = clamp(anchor[0] + ctx.rng.range(-24, 24), ARENA_MIN_X + 36, ARENA_MAX_X - 36);
  const sy = clamp(anchor[1] + ctx.rng.range(-20, 20), ARENA_MIN_Y + 36, ARENA_MAX_Y - 36);
  w.nextId += 1;
  const id = `portal_${w.nextId}`;
  w.portals.push({ id, x: sx, y: sy, timer: 0.72, duration: 0.72, spawnKind: kind, spawned: false });
  ctx.emit({ kind: 'portal_open', id, x: sx, y: sy });
}

export function damageEnemy(
  w: AetherWorld,
  e: EnemyEntity,
  rawDamage: number,
  hitAngle: number,
  opts: { melee: boolean; crit?: boolean; overdrive?: boolean },
  ctx: SimTickContext<SimEvent>,
): boolean {
  let dmg = rawDamage;
  let shielded = false;
  let crit = Boolean(opts.crit);

  if (e.shieldHp > 0 && !opts.overdrive) {
    if (opts.melee) {
      e.shieldHp = 0;
      e.shieldBrokenTimer = 3.6;
      e.stunTimer = Math.max(e.stunTimer, 0.85);
      dmg = Math.round(rawDamage * 1.55);
      crit = true;
      ctx.emit({ kind: 'shield_break', x: e.x, y: e.y });
    } else {
      const toHit = Math.atan2(w.py - e.y, w.px - e.x);
      if (Math.abs(wrapAngleDiff(toHit, e.angle)) < 1.35) {
        shielded = true;
        e.shieldHp = Math.max(0, e.shieldHp - Math.round(rawDamage * 0.45));
        dmg = Math.max(4, Math.round(rawDamage * 0.25));
        if (e.shieldHp <= 0) {
          e.shieldBrokenTimer = 3.0;
          e.stunTimer = Math.max(e.stunTimer, 0.55);
          ctx.emit({ kind: 'shield_break', x: e.x, y: e.y });
        }
      }
    }
  }

  if (e.shieldBrokenTimer > 0 && !crit) dmg = Math.round(dmg * 1.25);

  e.hp = Math.max(0, e.hp - dmg);
  e.hitFlash = 0.14;
  const knock = opts.melee ? 125 : 42;
  const kbScale = e.kind === 'warden' ? 0.15 : e.kind === 'brute' ? 0.35 : 1.0;
  e.vx += Math.cos(hitAngle) * knock * kbScale;
  e.vy += Math.sin(hitAngle) * knock * kbScale;

  const lethal = e.hp <= 0;
  ctx.emit({
    kind: 'hit',
    x: e.x,
    y: e.y,
    angle: hitAngle,
    damage: dmg,
    heavy: opts.melee || dmg >= 40,
    crit,
    shielded,
    lethal,
  });

  if (lethal) {
    const spec = ENEMY_ARCHETYPES[e.kind];
    w.combo = Math.min(8, w.combo + 1);
    w.comboTimer = 4.6;
    const points = Math.round(spec.score * (1 + (w.combo - 1) * 0.25));
    w.score += points;
    w.killsTotal += 1;
    w.waveKills += 1;
    w.overdrive = Math.min(OVERDRIVE_MAX, w.overdrive + spec.overdriveGain);
    ctx.emit({ kind: 'kill', x: e.x, y: e.y, enemyKind: e.kind, points, boss: spec.isBoss });

    spawnPickup(w, 'shard', e.x + ctx.rng.range(-10, 10), e.y + ctx.rng.range(-10, 10), 50, ctx.rng.range(0, 6.28));
    if (spec.isBoss) {
      spawnPickup(w, 'shard', e.x + 22, e.y - 12, 100, ctx.rng.range(0, 6.28));
      spawnPickup(w, 'heal', e.x - 20, e.y + 14, 25, ctx.rng.range(0, 6.28));
    } else if (e.kind === 'brute' && (w.hp < w.maxHp || w.coreHp < w.coreMaxHp * 0.85)) {
      spawnPickup(w, 'heal', e.x + 14, e.y + 10, 20, ctx.rng.range(0, 6.28));
    }
  }
  return lethal;
}

export function hurtPlayer(w: AetherWorld, ctx: SimTickContext<SimEvent>): void {
  if (w.invuln > 0 || w.dashTimer > 0) return;
  if (w.shieldTimer > 0) {
    w.invuln = 0.35;
    ctx.emit({ kind: 'shield_break', x: w.px, y: w.py });
    return;
  }
  if (!ctx.godMode) w.hp = Math.max(0, w.hp - 1);
  w.invuln = 0.85;
  w.combo = 1;
  w.comboTimer = 0;
  ctx.emit({ kind: 'player_hit', x: w.px, y: w.py });
}

export function hurtCore(w: AetherWorld, amount: number, x: number, y: number, ctx: SimTickContext<SimEvent>): void {
  const dmg = w.shieldTimer > 0 ? Math.max(2, Math.round(amount * 0.35)) : amount;
  if (!ctx.godMode) w.coreHp = Math.max(0, w.coreHp - dmg);
  w.coreHitFlash = 0.22;
  ctx.emit({ kind: 'core_hit', x, y, damage: dmg });
}

export function triggerOverdrive(w: AetherWorld, ctx: SimTickContext<SimEvent>): void {
  w.overdrive = 0;
  w.shieldTimer = OVERDRIVE_SHIELD_SEC;
  w.invuln = Math.max(w.invuln, 0.75);
  w.coreHp = Math.min(w.coreMaxHp, w.coreHp + 14);
  w.healAuraTimer = Math.max(w.healAuraTimer, 1.3);

  const sorted = [...w.enemies].sort(
    (a, b) => dist2D(w.px, w.py, a.x, a.y) - dist2D(w.px, w.py, b.x, b.y),
  );
  const targets = sorted.slice(0, OVERDRIVE_LIGHTNING_TARGETS);
  const strikes: { x: number; y: number; damage: number; lethal: boolean }[] = [];

  for (const e of targets) {
    const angle = Math.atan2(e.y - w.py, e.x - w.px);
    const lethal = damageEnemy(w, e, OVERDRIVE_LIGHTNING_DMG, angle, { melee: false, crit: true, overdrive: true }, ctx);
    strikes.push({ x: e.x, y: e.y, damage: OVERDRIVE_LIGHTNING_DMG, lethal });
  }
  w.enemies = w.enemies.filter((e) => e.hp > 0);
  ctx.emit({ kind: 'overdrive', px: w.px, py: w.py, strikes });
}
