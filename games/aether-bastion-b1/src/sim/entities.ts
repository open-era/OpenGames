import { clamp, dist2D, normalizeSafe2D, type SimTickContext } from '@engine';
import {
  ARENA_MARGIN,
  CORE_RADIUS,
  CORE_X,
  CORE_Y,
  ENEMY_ARCHETYPES,
  OVERDRIVE_LIGHTNING_DAMAGE,
  OVERDRIVE_MAX,
  OVERDRIVE_SHIELD_SEC,
  PICKUP_COLLECT_SCALE,
  PLAYER_BOLT_DAMAGE,
  PLAYER_BOLT_SPEED,
  PLAYER_HURT_RADIUS,
  PLAYER_SLASH_DAMAGE,
  PLAYER_SLASH_RANGE,
  SPAWN_GATES,
  WORLD_H,
  WORLD_W,
} from '../content/waves.ts';
import type {
  BastionEvent,
  BastionWorld,
  EnemyEntity,
  EnemyKind,
  HitTier,
  PickupKind,
} from './types.ts';

function allocId(w: BastionWorld, prefix: string): string {
  w.nextId += 1;
  return `${prefix}_${w.nextId}`;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function spawnEnemy(
  w: BastionWorld,
  kind: EnemyKind,
  ctx: SimTickContext<BastionEvent>,
  overridePos?: { readonly x: number; readonly y: number },
): EnemyEntity {
  const spec = ENEMY_ARCHETYPES[kind];
  let sx = overridePos?.x ?? CORE_X;
  let sy = overridePos?.y ?? ARENA_MARGIN + 40;
  if (!overridePos) {
    let bestGate = SPAWN_GATES[0] ?? { x: 118, y: 114 };
    let bestScore = -Infinity;
    for (let i = 0; i < SPAWN_GATES.length; i += 1) {
      const gate = SPAWN_GATES[i];
      if (!gate) continue;
      const dPlayer = dist2D(gate.x, gate.y, w.player.x, w.player.y);
      const jitter = ctx.rng.range(0, 140);
      const score = Math.min(dPlayer, 360) + jitter;
      if (score > bestScore) {
        bestScore = score;
        bestGate = gate;
      }
    }
    sx = clamp(bestGate.x + ctx.rng.range(-22, 22), ARENA_MARGIN + 20, WORLD_W - ARENA_MARGIN - 20);
    sy = clamp(bestGate.y + ctx.rng.range(-22, 22), ARENA_MARGIN + 20, WORLD_H - ARENA_MARGIN - 20);
  }

  const waveScale = 1 + (w.wave - 1) * 0.14;
  const maxHp = Math.round(spec.baseHp * waveScale);
  const toCore = normalizeSafe2D(CORE_X - sx, CORE_Y - sy);
  const enemy: EnemyEntity = {
    id: allocId(w, kind),
    kind,
    x: sx,
    y: sy,
    vx: 0,
    vy: 0,
    angle: Math.atan2(toCore.y, toCore.x),
    radius: spec.radius,
    hp: maxHp,
    maxHp,
    speed: spec.speed * (1 + Math.min(0.32, (w.wave - 1) * 0.035)),
    scoreValue: spec.scoreValue,
    aiState: 'advance',
    stateTimer: 0,
    telegraphDuration: spec.telegraphSec,
    targetX: CORE_X,
    targetY: CORE_Y,
    attackCd: ctx.rng.range(0.45, 0.95),
    animPhase: ctx.rng.range(0, Math.PI * 2),
    hitFlash: 0,
    shieldArc: spec.shieldArc,
    summonCd: kind === 'warden' ? 6.5 : 0,
  };
  w.enemies.push(enemy);
  if (kind === 'warden') w.bossActiveId = enemy.id;
  ctx.emit({ kind: 'spawnPortal', x: sx, y: sy, boss: kind === 'warden' });
  return enemy;
}

export function spawnPickup(
  w: BastionWorld,
  kind: PickupKind,
  x: number,
  y: number,
  ctx: SimTickContext<BastionEvent>,
  value = 25,
): void {
  const a = ctx.rng.angle();
  const spd = ctx.rng.range(52, 118);
  w.pickups.push({
    id: allocId(w, kind),
    kind,
    x: clamp(x, ARENA_MARGIN + 16, WORLD_W - ARENA_MARGIN - 16),
    y: clamp(y, ARENA_MARGIN + 16, WORLD_H - ARENA_MARGIN - 16),
    vx: Math.cos(a) * spd,
    vy: Math.sin(a) * spd,
    radius: kind === 'heal' ? 14 : 12,
    value,
    age: 0,
    maxAge: 16,
    phase: ctx.rng.range(0, Math.PI * 2),
  });
}

export function fireArcaneBolt(
  w: BastionWorld,
  aimAngle: number,
  ctx: SimTickContext<BastionEvent>,
): void {
  const p = w.player;
  p.shotsFired += 1;
  const crit = p.shotsFired % 4 === 0;
  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const muzzleX = p.x + dirX * 22;
  const muzzleY = p.y + dirY * 22;
  const dmg = Math.round(PLAYER_BOLT_DAMAGE * (1 + (w.wave - 1) * 0.06) * (crit ? 1.55 : 1));
  const life = 0.72;
  w.projectiles.push({
    id: allocId(w, 'bolt'),
    x: muzzleX,
    y: muzzleY,
    vx: dirX * PLAYER_BOLT_SPEED,
    vy: dirY * PLAYER_BOLT_SPEED,
    angle: aimAngle,
    radius: crit ? 9 : 7,
    damage: dmg,
    life,
    maxLife: life,
    pierce: crit ? 1 : 0,
    fromPlayer: true,
    crit,
  });

  // Compute approximate visual flight endpoint for OpenVFX projectile.bolt
  let travelDist = 290;
  for (let i = 0; i < w.enemies.length; i += 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const dx = e.x - muzzleX;
    const dy = e.y - muzzleY;
    const proj = dx * dirX + dy * dirY;
    if (proj > 12 && proj < travelDist) {
      const perp = Math.abs(-dy * dirX + dx * dirY);
      if (perp <= e.radius * 1.35 + 14) travelDist = proj;
    }
  }
  ctx.emit({
    kind: 'boltFire',
    x: muzzleX,
    y: muzzleY,
    tx: muzzleX + dirX * travelDist,
    ty: muzzleY + dirY * travelDist,
    angle: aimAngle,
    crit,
  });
}

export function performBladeSlash(
  w: BastionWorld,
  aimAngle: number,
  ctx: SimTickContext<BastionEvent>,
): void {
  const p = w.player;
  p.slashAngle = aimAngle;
  p.slashVisualTimer = 0.24;
  const reach = PLAYER_SLASH_RANGE;
  let hitCount = 0;
  const baseDmg = Math.round(PLAYER_SLASH_DAMAGE * (1 + (w.wave - 1) * 0.08));

  for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
    const e = w.enemies[i];
    if (!e || e.hp <= 0) continue;
    const d = dist2D(p.x, p.y, e.x, e.y);
    if (d > reach + e.radius * 1.15) continue;
    const toE = Math.atan2(e.y - p.y, e.x - p.x);
    if (Math.abs(angleDiff(toE, aimAngle)) > 1.25 && d > e.radius + 26) continue;

    // Blade slash bypasses Shielded Sentinel frontal armor and deals heavy/crit impact!
    const crit = e.kind === 'sentinel' || e.aiState === 'telegraph';
    const dmg = crit ? Math.round(baseDmg * 1.35) : baseDmg;
    const tier: HitTier = crit ? 'crit' : 'heavy';
    damageEnemy(w, e, dmg, tier, false, Math.cos(toE) * 140, Math.sin(toE) * 140, ctx);
    hitCount += 1;
  }

  ctx.emit({
    kind: 'bladeSlash',
    x: p.x + Math.cos(aimAngle) * 16,
    y: p.y + Math.sin(aimAngle) * 16,
    angle: aimAngle,
    reach,
    hitCount,
  });
}

export function triggerOverdrive(
  w: BastionWorld,
  ctx: SimTickContext<BastionEvent>,
): void {
  const p = w.player;
  p.overdrive = 0;
  p.shieldTimer = Math.max(p.shieldTimer, OVERDRIVE_SHIELD_SEC);
  p.invulnTimer = Math.max(p.invulnTimer, 0.75);

  // Pick up to 5 highest-priority enemies (boss first, then closest)
  const candidates = w.enemies
    .filter((e) => e.hp > 0)
    .sort((a, b) => {
      if (a.kind === 'warden' && b.kind !== 'warden') return -1;
      if (b.kind === 'warden' && a.kind !== 'warden') return 1;
      return dist2D(p.x, p.y, a.x, a.y) - dist2D(p.x, p.y, b.x, b.y);
    })
    .slice(0, 5);

  const strikes: { x: number; y: number; damage: number }[] = [];
  const dmg = Math.round(OVERDRIVE_LIGHTNING_DAMAGE * (1 + (w.wave - 1) * 0.1));

  for (let i = 0; i < candidates.length; i += 1) {
    const e = candidates[i];
    if (!e) continue;
    strikes.push({ x: e.x, y: e.y, damage: dmg });
    const away = normalizeSafe2D(e.x - p.x, e.y - p.y);
    damageEnemy(w, e, dmg, 'crit', false, away.x * 160, away.y * 160, ctx);
  }

  // If no enemies present, still strike two dramatic perimeter arcs around the vanguard
  if (strikes.length === 0) {
    strikes.push(
      { x: clamp(p.x + 88, ARENA_MARGIN, WORLD_W - ARENA_MARGIN), y: p.y, damage: dmg },
      { x: clamp(p.x - 88, ARENA_MARGIN, WORLD_W - ARENA_MARGIN), y: p.y, damage: dmg },
    );
  }

  // Clear threatening nearby telegraphs with the arcane dispel shockwave
  for (let i = 0; i < w.telegraphs.length; i += 1) {
    const tz = w.telegraphs[i];
    if (!tz || tz.detonated) continue;
    if (dist2D(p.x, p.y, tz.x, tz.y) <= 210) {
      tz.detonated = true;
    }
  }

  ctx.emit({
    kind: 'overdriveCast',
    x: p.x,
    y: p.y,
    strikes,
    shieldDuration: OVERDRIVE_SHIELD_SEC,
  });
}

export function damageEnemy(
  w: BastionWorld,
  e: EnemyEntity,
  amount: number,
  tier: HitTier,
  shielded: boolean,
  knockVx: number,
  knockVy: number,
  ctx: SimTickContext<BastionEvent>,
): void {
  if (e.hp <= 0) return;
  e.hp = Math.max(0, e.hp - amount);
  e.hitFlash = 0.14;
  const resist = e.kind === 'warden' ? 0.18 : e.kind === 'brute' ? 0.45 : 1;
  e.vx += knockVx * resist;
  e.vy += knockVy * resist;

  ctx.emit({
    kind: 'hit',
    x: e.x,
    y: e.y,
    amount,
    tier,
    targetId: e.id,
    shielded,
  });

  if (e.hp <= 0) {
    handleEnemyDeath(w, e, ctx);
  }
}

function handleEnemyDeath(
  w: BastionWorld,
  e: EnemyEntity,
  ctx: SimTickContext<BastionEvent>,
): void {
  const p = w.player;
  p.combo = Math.min(25, p.combo + 1);
  p.comboTimer = 4.2;
  const mult = 1 + Math.min(2.5, (p.combo - 1) * 0.12);
  const gained = Math.round(e.scoreValue * mult);
  w.score += gained;
  w.kills += 1;
  w.waveKills += 1;
  p.overdrive = Math.min(OVERDRIVE_MAX, p.overdrive + (e.kind === 'warden' ? 45 : e.kind === 'brute' ? 14 : 8));
  if (e.id === w.bossActiveId) w.bossActiveId = null;

  ctx.emit({
    kind: 'enemyDeath',
    x: e.x,
    y: e.y,
    enemyKind: e.kind,
    score: gained,
    boss: e.kind === 'warden',
  });

  const shardCount = e.kind === 'warden' ? 6 : e.kind === 'brute' ? 3 : e.kind === 'sentinel' ? 2 : 1;
  for (let i = 0; i < shardCount; i += 1) {
    spawnPickup(w, 'shard', e.x, e.y, ctx, e.kind === 'warden' ? 45 : 25);
  }
  const needHeal = p.hp < p.maxHp || w.core.hp < w.core.maxHp * 0.85;
  const healChance = e.kind === 'warden' ? 1 : needHeal ? 0.24 : 0.08;
  if (ctx.rng.chance(healChance)) {
    spawnPickup(w, 'heal', e.x, e.y, ctx, 1);
  }
}

export function hurtPlayer(
  w: BastionWorld,
  ctx: SimTickContext<BastionEvent>,
): void {
  const p = w.player;
  if (p.invulnTimer > 0 || p.dashTimer > 0 || p.shieldTimer > 0) return;
  if (!ctx.godMode) {
    p.hp = Math.max(0, p.hp - 1);
  } else {
    p.hp = Math.max(1, p.hp - 1);
  }
  p.invulnTimer = 1.05;
  p.combo = 0;
  p.comboTimer = 0;
  ctx.emit({ kind: 'playerHurt', x: p.x, y: p.y, remainingHp: p.hp });
  if (p.hp <= 0) w.outcome = 'gameover';
}

export function hurtCore(
  w: BastionWorld,
  damage: number,
  ctx: SimTickContext<BastionEvent>,
): void {
  const c = w.core;
  if (!ctx.godMode) {
    c.hp = Math.max(0, c.hp - damage);
  } else {
    c.hp = Math.max(10, c.hp - damage);
  }
  c.damageFlash = 0.35;
  ctx.emit({ kind: 'coreHurt', x: c.x, y: c.y, remainingHp: c.hp });
  if (c.hp <= 0) w.outcome = 'gameover';
}

function addTelegraphZone(
  w: BastionWorld,
  source: EnemyEntity,
  x: number,
  y: number,
  radius: number,
  duration: number,
  damage: number,
  ctx: SimTickContext<BastionEvent>,
): void {
  const safeDur = Math.max(0.58, duration);
  const cx = clamp(x, ARENA_MARGIN + 24, WORLD_W - ARENA_MARGIN - 24);
  const cy = clamp(y, ARENA_MARGIN + 24, WORLD_H - ARENA_MARGIN - 24);
  w.telegraphs.push({
    id: allocId(w, 'telegraph'),
    sourceId: source.id,
    sourceKind: source.kind,
    x: cx,
    y: cy,
    radius,
    timer: safeDur,
    duration: safeDur,
    damage,
    detonated: false,
  });
  ctx.emit({
    kind: 'telegraphStart',
    x: cx,
    y: cy,
    radius,
    duration: safeDur,
    enemyKind: source.kind,
  });
}

export function stepProjectiles(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  for (let i = w.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = w.projectiles[i];
    if (!pr) continue;
    pr.x += pr.vx * ctx.dt;
    pr.y += pr.vy * ctx.dt;
    pr.life -= ctx.dt;

    const outOfBounds =
      pr.x < ARENA_MARGIN - 12 ||
      pr.x > WORLD_W - ARENA_MARGIN + 12 ||
      pr.y < ARENA_MARGIN - 12 ||
      pr.y > WORLD_H - ARENA_MARGIN + 12;

    if (pr.life <= 0 || outOfBounds) {
      w.projectiles.splice(i, 1);
      continue;
    }

    if (pr.fromPlayer) {
      let consumed = false;
      for (let j = w.enemies.length - 1; j >= 0; j -= 1) {
        const e = w.enemies[j];
        if (!e || e.hp <= 0) continue;
        // 1.12x player-favoring enemy hitbox
        if (dist2D(pr.x, pr.y, e.x, e.y) <= e.radius * 1.12 + pr.radius) {
          let dmg = pr.damage;
          let shielded = false;
          if (e.kind === 'sentinel' && e.shieldArc > 0) {
            const incomingAngle = Math.atan2(pr.y - e.y, pr.x - e.x);
            if (Math.abs(angleDiff(incomingAngle, e.angle)) < e.shieldArc) {
              dmg = Math.max(6, Math.round(dmg * 0.45));
              shielded = true;
            }
          }
          const tier: HitTier = shielded ? 'light' : pr.crit ? 'crit' : 'heavy';
          const dir = normalizeSafe2D(pr.vx, pr.vy);
          damageEnemy(w, e, dmg, tier, shielded, dir.x * 85, dir.y * 85, ctx);
          if (pr.pierce > 0) {
            pr.pierce -= 1;
          } else {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) w.projectiles.splice(i, 1);
    }
  }
}

export function stepTelegraphs(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  const c = w.core;
  for (let i = w.telegraphs.length - 1; i >= 0; i -= 1) {
    const tz = w.telegraphs[i];
    if (!tz) continue;
    if (tz.detonated) {
      w.telegraphs.splice(i, 1);
      continue;
    }
    tz.timer -= ctx.dt;
    if (tz.timer <= 0) {
      tz.detonated = true;
      ctx.emit({
        kind: 'telegraphDetonate',
        x: tz.x,
        y: tz.y,
        radius: tz.radius,
        enemyKind: tz.sourceKind,
      });
      if (dist2D(p.x, p.y, tz.x, tz.y) <= tz.radius * 0.88 + PLAYER_HURT_RADIUS) {
        hurtPlayer(w, ctx);
      }
      if (dist2D(c.x, c.y, tz.x, tz.y) <= tz.radius + CORE_RADIUS * 0.85) {
        hurtCore(w, tz.sourceKind === 'warden' ? 14 : 10, ctx);
      }
      w.telegraphs.splice(i, 1);
    }
  }
}

export function stepEnemies(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  const c = w.core;

  for (let i = w.enemies.length - 1; i >= 0; i -= 1) {
    const e = w.enemies[i];
    if (!e) continue;
    if (e.hp <= 0) {
      w.enemies.splice(i, 1);
      continue;
    }

    const spec = ENEMY_ARCHETYPES[e.kind];
    e.animPhase += ctx.dt * (e.kind === 'wisp' ? 7.5 : 4.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - ctx.dt);
    if (e.attackCd > 0) e.attackCd = Math.max(0, e.attackCd - ctx.dt);

    // Choose target: Brutes & Sentinels threaten Core if closer, Wisps/Warden pressure Player & Core
    const dPlayer = dist2D(e.x, e.y, p.x, p.y);
    const dCore = dist2D(e.x, e.y, c.x, c.y);
    const preferCore = e.kind === 'sentinel' ? dCore < dPlayer * 1.1 : dCore < dPlayer * 0.72;
    const goalX = preferCore ? c.x : p.x;
    const goalY = preferCore ? c.y : p.y;
    const goalDist = preferCore ? dCore : dPlayer;

    // Storm Warden summons support wisps periodically
    if (e.kind === 'warden') {
      e.summonCd -= ctx.dt;
      if (e.summonCd <= 0 && w.enemies.length < 11) {
        e.summonCd = 7.5;
        for (let k = 0; k < 2; k += 1) {
          const sa = e.animPhase + k * Math.PI;
          spawnEnemy(w, 'wisp', ctx, {
            x: clamp(e.x + Math.cos(sa) * 76, ARENA_MARGIN + 24, WORLD_W - ARENA_MARGIN - 24),
            y: clamp(e.y + Math.sin(sa) * 76, ARENA_MARGIN + 24, WORLD_H - ARENA_MARGIN - 24),
          });
        }
      }
    }

    if (e.aiState === 'advance') {
      const toGoal = normalizeSafe2D(goalX - e.x, goalY - e.y);
      // Soft separation between enemies so silhouettes stay readable
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < w.enemies.length; j += 1) {
        if (i === j) continue;
        const other = w.enemies[j];
        if (!other || other.hp <= 0) continue;
        const d = dist2D(e.x, e.y, other.x, other.y);
        const minD = e.radius + other.radius + 14;
        if (d < minD && d > 0.01) {
          const push = (minD - d) / minD;
          sepX += ((e.x - other.x) / d) * push * 130;
          sepY += ((e.y - other.y) / d) * push * 130;
        }
      }
      // Subtle flank orbit for Wisps
      const strafe = e.kind === 'wisp' ? Math.sin(e.animPhase * 0.6) * 0.35 : 0;
      const moveX = (toGoal.x - toGoal.y * strafe) * e.speed + sepX;
      const moveY = (toGoal.y + toGoal.x * strafe) * e.speed + sepY;
      e.vx += (moveX - e.vx) * Math.min(1, ctx.dt * 7);
      e.vy += (moveY - e.vy) * Math.min(1, ctx.dt * 7);
      e.angle = Math.atan2(toGoal.y, toGoal.x);

      if (e.attackCd <= 0 && goalDist <= spec.attackRange) {
        e.aiState = 'telegraph';
        e.telegraphDuration = spec.telegraphSec;
        e.stateTimer = spec.telegraphSec;
        e.targetX = goalX;
        e.targetY = goalY;

        if (e.kind === 'brute') {
          addTelegraphZone(w, e, goalX, goalY, 54, spec.telegraphSec, spec.damage, ctx);
        } else if (e.kind === 'warden') {
          // Tri-mortar arcane barrage around target + player
          addTelegraphZone(w, e, p.x, p.y, 56, spec.telegraphSec, spec.damage, ctx);
          const a0 = e.angle + 0.6;
          const a1 = e.angle - 0.6;
          addTelegraphZone(w, e, p.x + Math.cos(a0) * 92, p.y + Math.sin(a0) * 92, 48, spec.telegraphSec + 0.12, spec.damage, ctx);
          addTelegraphZone(w, e, p.x + Math.cos(a1) * 92, p.y + Math.sin(a1) * 92, 48, spec.telegraphSec + 0.12, spec.damage, ctx);
        } else if (e.kind === 'sentinel') {
          const strikeX = e.x + Math.cos(e.angle) * 44;
          const strikeY = e.y + Math.sin(e.angle) * 44;
          addTelegraphZone(w, e, strikeX, strikeY, 44, spec.telegraphSec, spec.damage, ctx);
        } else {
          // Wisp telegraphs lunge landing zone >= 0.60s ahead
          const lungeX = e.x + Math.cos(e.angle) * Math.min(115, goalDist + 20);
          const lungeY = e.y + Math.sin(e.angle) * Math.min(115, goalDist + 20);
          e.targetX = clamp(lungeX, ARENA_MARGIN + 22, WORLD_W - ARENA_MARGIN - 22);
          e.targetY = clamp(lungeY, ARENA_MARGIN + 22, WORLD_H - ARENA_MARGIN - 22);
          addTelegraphZone(w, e, e.targetX, e.targetY, 34, spec.telegraphSec, spec.damage, ctx);
        }
      }
    } else if (e.aiState === 'telegraph') {
      // Slow down cleanly during wind-up so the player clearly reads the telegraph!
      e.vx *= Math.exp(-9 * ctx.dt);
      e.vy *= Math.exp(-9 * ctx.dt);
      e.stateTimer -= ctx.dt;
      if (e.stateTimer <= 0) {
        e.aiState = 'attack';
        e.stateTimer = e.kind === 'wisp' ? 0.24 : 0.28;
        if (e.kind === 'wisp') {
          const dir = normalizeSafe2D(e.targetX - e.x, e.targetY - e.y);
          e.vx = dir.x * 420;
          e.vy = dir.y * 420;
        }
      }
    } else if (e.aiState === 'attack') {
      e.stateTimer -= ctx.dt;
      e.vx *= Math.exp(-4.5 * ctx.dt);
      e.vy *= Math.exp(-4.5 * ctx.dt);
      if (e.kind === 'wisp') {
        if (dist2D(e.x, e.y, p.x, p.y) <= e.radius * 0.78 + PLAYER_HURT_RADIUS) {
          hurtPlayer(w, ctx);
        } else if (dist2D(e.x, e.y, c.x, c.y) <= e.radius + CORE_RADIUS) {
          hurtCore(w, 6, ctx);
          e.stateTimer = 0;
        }
      }
      if (e.stateTimer <= 0) {
        e.aiState = 'recover';
        e.stateTimer = 0.35;
        e.attackCd = spec.attackCooldown;
      }
    } else {
      e.vx *= Math.exp(-8 * ctx.dt);
      e.vy *= Math.exp(-8 * ctx.dt);
      e.stateTimer -= ctx.dt;
      if (e.stateTimer <= 0) e.aiState = 'advance';
    }

    e.x = clamp(e.x + e.vx * ctx.dt, ARENA_MARGIN + e.radius, WORLD_W - ARENA_MARGIN - e.radius);
    e.y = clamp(e.y + e.vy * ctx.dt, ARENA_MARGIN + e.radius, WORLD_H - ARENA_MARGIN - e.radius);

    // Keep enemies outside Sanctuary Core solid pedestal radius
    const dToCore = dist2D(e.x, e.y, c.x, c.y);
    const minCore = CORE_RADIUS + e.radius + 6;
    if (dToCore < minCore && dToCore > 0.01) {
      const push = normalizeSafe2D(e.x - c.x, e.y - c.y);
      e.x = c.x + push.x * minCore;
      e.y = c.y + push.y * minCore;
    }
  }
}

export function stepPickups(w: BastionWorld, ctx: SimTickContext<BastionEvent>): void {
  const p = w.player;
  for (let i = w.pickups.length - 1; i >= 0; i -= 1) {
    const pk = w.pickups[i];
    if (!pk) continue;
    pk.age += ctx.dt;
    if (pk.age >= pk.maxAge) {
      w.pickups.splice(i, 1);
      continue;
    }

    const d = dist2D(p.x, p.y, pk.x, pk.y);
    if (d < 118 && d > 0.01) {
      const pull = normalizeSafe2D(p.x - pk.x, p.y - pk.y);
      const strength = 220 + (1 - d / 118) * 320;
      pk.vx += pull.x * strength * ctx.dt * 5.2;
      pk.vy += pull.y * strength * ctx.dt * 5.2;
    } else {
      pk.vx *= Math.exp(-5 * ctx.dt);
      pk.vy *= Math.exp(-5 * ctx.dt);
    }

    pk.x = clamp(pk.x + pk.vx * ctx.dt, ARENA_MARGIN + 12, WORLD_W - ARENA_MARGIN - 12);
    pk.y = clamp(pk.y + pk.vy * ctx.dt, ARENA_MARGIN + 12, WORLD_H - ARENA_MARGIN - 12);

    const collectRadius = (18 + pk.radius) * PICKUP_COLLECT_SCALE;
    if (dist2D(p.x, p.y, pk.x, pk.y) <= collectRadius) {
      if (pk.kind === 'shard') {
        p.combo = Math.min(25, p.combo + 1);
        p.comboTimer = 4.2;
        const pts = Math.round(pk.value * (1 + Math.min(2, p.combo * 0.1)));
        w.score += pts;
        p.overdrive = Math.min(OVERDRIVE_MAX, p.overdrive + 9);
        w.core.hp = Math.min(w.core.maxHp, w.core.hp + 2);
        ctx.emit({ kind: 'pickupShard', x: pk.x, y: pk.y, points: pts, combo: p.combo });
      } else {
        p.hp = Math.min(p.maxHp, p.hp + pk.value);
        w.core.hp = Math.min(w.core.maxHp, w.core.hp + 12);
        w.score += 50;
        ctx.emit({ kind: 'pickupHeal', x: p.x, y: p.y, healAmount: pk.value });
      }
      w.pickups.splice(i, 1);
    }
  }
}
