import { clamp, dist2D, normalizeSafe2D, type SimTickContext } from '@engine';
import {
  ARENA_MAX_X,
  ARENA_MAX_Y,
  ARENA_MIN_X,
  ARENA_MIN_Y,
  CORE_RADIUS,
  ENEMY_CATALOG,
  HITBOX_GENEROSITY,
  OVERDRIVE_HEAL_SEC,
  OVERDRIVE_MAX,
  PICKUP_MAGNET_RANGE,
  PLAYER_HURT_RADIUS,
  SPAWN_GATES,
  type EnemyKind,
} from '../content/catalog.ts';
import type { BastionWorld, EnemyEntity, SimEvent } from './types.ts';

export function allocId(world: BastionWorld, prefix: string): string {
  world.nextId += 1;
  return `${prefix}_${world.nextId}`;
}

export function spawnEnemy(world: BastionWorld, kind: EnemyKind, x: number, y: number): EnemyEntity {
  const spec = ENEMY_CATALOG[kind];
  const hp = Math.round(spec.baseHp + (world.wave - 1) * spec.hpPerWave);
  const angleToCore = Math.atan2(world.core.y - y, world.core.x - x);
  const enemy: EnemyEntity = {
    id: allocId(world, kind),
    kind,
    x: clamp(x, ARENA_MIN_X + 26, ARENA_MAX_X - 26),
    y: clamp(y, ARENA_MIN_Y + 26, ARENA_MAX_Y - 26),
    vx: 0,
    vy: 0,
    facing: angleToCore,
    hp,
    maxHp: hp,
    radius: spec.radius,
    attackCd: spec.attackCd * 0.55,
    telegraphTimer: 0,
    telegraphMax: spec.telegraphSec,
    telegraphType: 'none',
    telegraphTargetX: world.core.x,
    telegraphTargetY: world.core.y,
    hitFlash: 0,
    stunTimer: 0,
    animPhase: (world.nextId * 1.13) % (Math.PI * 2),
  };
  world.enemies.push(enemy);
  return enemy;
}

export function openSpawnPortal(
  world: BastionWorld,
  kind: EnemyKind,
  ctx: SimTickContext<SimEvent>,
): void {
  const gate = ctx.rng.pick(SPAWN_GATES);
  const ox = ctx.rng.range(-18, 18);
  const oy = ctx.rng.range(-18, 18);
  const x = clamp(gate.x + ox, ARENA_MIN_X + 30, ARENA_MAX_X - 30);
  const y = clamp(gate.y + oy, ARENA_MIN_Y + 30, ARENA_MAX_Y - 30);
  const duration = kind === 'warden' ? 1.1 : 0.78;
  const id = allocId(world, 'portal');
  world.portals.push({ id, x, y, kind, timer: duration, duration });
  ctx.emit({ type: 'portalOpen', id, x, y, duration, isBoss: kind === 'warden' });
}

export function damageEnemy(
  world: BastionWorld,
  enemy: EnemyEntity,
  rawDamage: number,
  hitAngle: number,
  bypassShield: boolean,
  crit: boolean,
  ctx: SimTickContext<SimEvent>,
): void {
  if (enemy.hp <= 0) return;
  const spec = ENEMY_CATALOG[enemy.kind];
  let shielded = false;
  let dmg = rawDamage;

  if (!bypassShield && spec.frontShieldReduction > 0) {
    const incomingDirX = -Math.cos(hitAngle);
    const incomingDirY = -Math.sin(hitAngle);
    const faceX = Math.cos(enemy.facing);
    const faceY = Math.sin(enemy.facing);
    const dot = incomingDirX * faceX + incomingDirY * faceY;
    if (dot > 0.35) {
      shielded = true;
      dmg = Math.max(4, Math.round(rawDamage * (1 - spec.frontShieldReduction)));
    }
  }

  enemy.hp -= dmg;
  enemy.hitFlash = 0.14;
  const kb = spec.isBoss ? 22 : shielded ? 36 : 82;
  enemy.vx += Math.cos(hitAngle) * kb;
  enemy.vy += Math.sin(hitAngle) * kb;

  const lethal = enemy.hp <= 0;
  ctx.emit({
    type: 'enemyHit',
    targetId: enemy.id,
    x: enemy.x,
    y: enemy.y,
    angle: hitAngle,
    damage: dmg,
    shielded,
    lethal,
    crit,
  });

  if (lethal) {
    world.kills += 1;
    world.combo = Math.min(20, world.combo + 1);
    world.comboTimer = 4.4;
    const mult = 1 + Math.min(2.5, world.combo * 0.12);
    const pts = Math.round(spec.score * mult);
    world.score += pts;
    world.player.overdrive = clamp(
      world.player.overdrive + (spec.isBoss ? 36 : enemy.kind === 'brute' ? 14 : 9),
      0,
      OVERDRIVE_MAX,
    );
    ctx.emit({
      type: 'enemyKilled',
      targetId: enemy.id,
      x: enemy.x,
      y: enemy.y,
      kind: enemy.kind,
      score: pts,
      isBoss: spec.isBoss,
    });
    spawnDropsForEnemy(world, enemy, ctx);
  }
}

function spawnDropsForEnemy(
  world: BastionWorld,
  enemy: EnemyEntity,
  ctx: SimTickContext<SimEvent>,
): void {
  const shardCount = enemy.kind === 'warden' ? 4 : enemy.kind === 'brute' ? 2 : 1;
  for (let i = 0; i < shardCount; i++) {
    const a = ctx.rng.angle();
    const spd = ctx.rng.range(45, 95);
    world.pickups.push({
      id: allocId(world, 'shard'),
      kind: 'shard',
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      value: 35 + world.wave * 5,
      life: 14,
    });
  }

  const dropMend =
    enemy.kind === 'warden' ||
    enemy.kind === 'brute' ||
    world.kills % 5 === 0 ||
    (world.core.hp < world.core.maxHp * 0.55 && ctx.rng.chance(0.32));

  if (dropMend) {
    const a = ctx.rng.angle();
    world.pickups.push({
      id: allocId(world, 'mend'),
      kind: 'mend',
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * 65,
      vy: Math.sin(a) * 65,
      value: 28,
      life: 16,
    });
  }
}

export function damagePlayer(world: BastionWorld, rawDmg: number, ctx: SimTickContext<SimEvent>): void {
  const p = world.player;
  if (p.iframeTimer > 0 || world.outcome !== 'playing') return;
  if (ctx.godMode) return;

  if (p.shieldTimer > 0) {
    p.hitFlash = 0.1;
    p.iframeTimer = 0.24;
    ctx.emit({ type: 'playerHit', x: p.x, y: p.y, damage: 0, shielded: true });
    return;
  }

  p.hp = Math.max(0, p.hp - rawDmg);
  p.hitFlash = 0.22;
  p.iframeTimer = 0.42;
  world.combo = Math.max(0, Math.floor(world.combo * 0.5));
  ctx.emit({ type: 'playerHit', x: p.x, y: p.y, damage: rawDmg, shielded: false });

  if (p.hp <= 0) {
    world.outcome = 'gameover';
    world.gameOverReason = 'player';
    ctx.emit({ type: 'gameOver', reason: 'player' });
  }
}

export function damageCore(world: BastionWorld, rawDmg: number, ctx: SimTickContext<SimEvent>): void {
  if (world.outcome !== 'playing' || ctx.godMode) return;
  world.core.hp = Math.max(0, world.core.hp - rawDmg);
  world.core.hitFlash = 0.22;
  ctx.emit({ type: 'coreHit', x: world.core.x, y: world.core.y, damage: rawDmg });

  if (world.core.hp <= 0) {
    world.outcome = 'gameover';
    world.gameOverReason = 'core';
    ctx.emit({ type: 'gameOver', reason: 'core' });
  }
}

export function stepEnemies(world: BastionWorld, ctx: SimTickContext<SimEvent>): void {
  const dt = ctx.dt;
  const p = world.player;
  const c = world.core;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i]!;
    const spec = ENEMY_CATALOG[e.kind];
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackCd = Math.max(0, e.attackCd - dt);
    e.animPhase += dt * (e.kind === 'wisp' ? 7.2 : e.kind === 'brute' ? 4.4 : 5.4);

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.vx *= Math.max(0, 1 - dt * 6);
      e.vy *= Math.max(0, 1 - dt * 6);
      e.x = clamp(e.x + e.vx * dt, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
      e.y = clamp(e.y + e.vy * dt, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);
      continue;
    }

    const dPlayer = dist2D(e.x, e.y, p.x, p.y);
    const dCore = dist2D(e.x, e.y, c.x, c.y);
    const targetCore =
      e.kind === 'sentinel'
        ? dCore < dPlayer + 68
        : e.kind === 'brute'
          ? dCore < dPlayer + 24
          : dCore < dPlayer - 24;
    const tx = targetCore ? c.x : p.x;
    const ty = targetCore ? c.y : p.y;
    const distTarget = targetCore ? dCore : dPlayer;

    if (e.telegraphTimer > 0) {
      e.telegraphTimer -= dt;
      e.vx *= Math.max(0, 1 - dt * 8);
      e.vy *= Math.max(0, 1 - dt * 8);
      e.facing = Math.atan2(e.telegraphTargetY - e.y, e.telegraphTargetX - e.x);

      if (e.telegraphTimer <= 0) {
        executeEnemyAttack(world, e, ctx);
      }
    } else {
      const dir = normalizeSafe2D(tx - e.x, ty - e.y);
      const speed = spec.speed + (world.wave - 1) * spec.speedPerWave;
      const desiredDist = targetCore ? CORE_RADIUS + e.radius + 14 : spec.preferredRange;

      let moveWeight = 1;
      if (e.kind === 'brute' && distTarget < spec.preferredRange * 0.85) {
        moveWeight = -0.35;
      } else if (distTarget <= desiredDist) {
        moveWeight = 0.15;
      }

      // Soft separation between enemies
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < world.enemies.length; j++) {
        if (i === j) continue;
        const o = world.enemies[j]!;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const minSep = e.radius + o.radius + 10;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minSep * minSep) {
          const d = Math.sqrt(d2);
          const push = (minSep - d) / minSep;
          sepX += (dx / d) * push * 130;
          sepY += (dy / d) * push * 130;
        }
      }

      const desiredVx = dir.x * speed * moveWeight + sepX;
      const desiredVy = dir.y * speed * moveWeight + sepY;
      e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6.5);
      e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6.5);
      e.facing = Math.atan2(ty - e.y, tx - e.x);

      // Start telegraphed attack when in range and off cooldown
      const canAttack =
        e.attackCd <= 0 &&
        (e.kind === 'brute'
          ? distTarget <= 330
          : e.kind === 'warden'
            ? distTarget <= 310
            : distTarget <= (targetCore ? CORE_RADIUS + e.radius + 32 : spec.preferredRange + 26));

      if (canAttack) {
        startEnemyTelegraph(world, e, tx, ty, ctx);
      }
    }

    e.x = clamp(e.x + e.vx * dt, ARENA_MIN_X + e.radius, ARENA_MAX_X - e.radius);
    e.y = clamp(e.y + e.vy * dt, ARENA_MIN_Y + e.radius, ARENA_MAX_Y - e.radius);

    // Keep outside Sanctuary Core pedestal center
    const cdx = e.x - c.x;
    const cdy = e.y - c.y;
    const cd = Math.hypot(cdx, cdy);
    const minCore = CORE_RADIUS + e.radius + 4;
    if (cd > 0.001 && cd < minCore) {
      e.x = c.x + (cdx / cd) * minCore;
      e.y = c.y + (cdy / cd) * minCore;
    }
  }

  world.enemies = world.enemies.filter((e) => e.hp > 0);
}

function startEnemyTelegraph(
  world: BastionWorld,
  e: EnemyEntity,
  tx: number,
  ty: number,
  ctx: SimTickContext<SimEvent>,
): void {
  const spec = ENEMY_CATALOG[e.kind];
  e.telegraphMax = spec.telegraphSec;
  e.telegraphTimer = spec.telegraphSec;
  e.telegraphTargetX = tx;
  e.telegraphTargetY = ty;

  if (e.kind === 'wisp') {
    e.telegraphType = 'lunge';
  } else if (e.kind === 'sentinel') {
    e.telegraphType = 'slam';
  } else if (e.kind === 'brute') {
    e.telegraphType = 'mortar';
    spawnMortarHazard(world, tx, ty, 58, spec.telegraphSec, spec.damagePlayer, spec.damageCore, ctx);
  } else {
    // Storm Warden alternates triple mortar and 3-bolt arc volley
    if (ctx.rng.chance(0.5)) {
      e.telegraphType = 'mortar';
      const baseAngle = Math.atan2(ty - e.y, tx - e.x);
      for (let k = -1; k <= 1; k++) {
        const a = baseAngle + k * 0.45;
        const r = k === 0 ? Math.min(180, dist2D(e.x, e.y, tx, ty)) : 128;
        const hx = clamp(e.x + Math.cos(a) * r, ARENA_MIN_X + 48, ARENA_MAX_X - 48);
        const hy = clamp(e.y + Math.sin(a) * r, ARENA_MIN_Y + 48, ARENA_MAX_Y - 48);
        spawnMortarHazard(world, hx, hy, 56, 0.96, spec.damagePlayer, spec.damageCore, ctx);
      }
    } else {
      e.telegraphType = 'volley';
    }
  }
}

function spawnMortarHazard(
  world: BastionWorld,
  x: number,
  y: number,
  radius: number,
  duration: number,
  damagePlayerAmt: number,
  damageCoreAmt: number,
  ctx: SimTickContext<SimEvent>,
): void {
  const id = allocId(world, 'haz');
  const hx = clamp(x, ARENA_MIN_X + 42, ARENA_MAX_X - 42);
  const hy = clamp(y, ARENA_MIN_Y + 42, ARENA_MAX_Y - 42);
  world.hazards.push({
    id,
    x: hx,
    y: hy,
    radius,
    timer: duration,
    duration,
    damagePlayer: damagePlayerAmt,
    damageCore: damageCoreAmt,
  });
  ctx.emit({ type: 'hazardSpawn', id, x: hx, y: hy, radius, duration });
}

function executeEnemyAttack(
  world: BastionWorld,
  e: EnemyEntity,
  ctx: SimTickContext<SimEvent>,
): void {
  const spec = ENEMY_CATALOG[e.kind];
  const p = world.player;
  const c = world.core;
  const type = e.telegraphType;
  e.telegraphType = 'none';
  e.attackCd = spec.attackCd;

  if (type === 'lunge') {
    const dir = normalizeSafe2D(e.telegraphTargetX - e.x, e.telegraphTargetY - e.y);
    e.vx = dir.x * 360;
    e.vy = dir.y * 360;
    if (dist2D(e.x + dir.x * 38, e.y + dir.y * 38, p.x, p.y) <= e.radius + PLAYER_HURT_RADIUS + 26) {
      damagePlayer(world, spec.damagePlayer, ctx);
    }
    if (dist2D(e.x + dir.x * 38, e.y + dir.y * 38, c.x, c.y) <= CORE_RADIUS + e.radius + 24) {
      damageCore(world, spec.damageCore, ctx);
    }
  } else if (type === 'slam') {
    const slamRadius = 76;
    if (dist2D(e.x, e.y, p.x, p.y) <= slamRadius + PLAYER_HURT_RADIUS) {
      damagePlayer(world, spec.damagePlayer, ctx);
    }
    if (dist2D(e.x, e.y, c.x, c.y) <= slamRadius + CORE_RADIUS) {
      damageCore(world, spec.damageCore, ctx);
    }
    ctx.emit({ type: 'hazardExplode', x: e.x, y: e.y, radius: slamRadius * 0.7 });
  } else if (type === 'volley') {
    const base = Math.atan2(e.telegraphTargetY - e.y, e.telegraphTargetX - e.x);
    for (let k = -1; k <= 1; k++) {
      const a = base + k * 0.24;
      world.projectiles.push({
        id: allocId(world, 'lance'),
        friendly: false,
        x: e.x + Math.cos(a) * (e.radius + 10),
        y: e.y + Math.sin(a) * (e.radius + 10),
        vx: Math.cos(a) * 285,
        vy: Math.sin(a) * 285,
        angle: a,
        radius: 8,
        damage: spec.damagePlayer,
        life: 2.3,
        maxLife: 2.3,
        kind: 'lance',
      });
    }
  }
}

export function stepProjectilesHazardsPickups(
  world: BastionWorld,
  ctx: SimTickContext<SimEvent>,
): void {
  const dt = ctx.dt;
  const p = world.player;
  const c = world.core;

  // Projectiles
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const pr = world.projectiles[i]!;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    const out =
      pr.life <= 0 ||
      pr.x < ARENA_MIN_X - 18 ||
      pr.x > ARENA_MAX_X + 18 ||
      pr.y < ARENA_MIN_Y - 18 ||
      pr.y > ARENA_MAX_Y + 18;
    if (out) {
      world.projectiles.splice(i, 1);
      continue;
    }

    if (pr.friendly) {
      let hit = false;
      for (const e of world.enemies) {
        if (e.hp <= 0) continue;
        const hitR = e.radius * HITBOX_GENEROSITY + pr.radius;
        if (dist2D(pr.x, pr.y, e.x, e.y) <= hitR) {
          damageEnemy(world, e, pr.damage, pr.angle, false, false, ctx);
          hit = true;
          break;
        }
      }
      if (hit) world.projectiles.splice(i, 1);
    } else {
      if (dist2D(pr.x, pr.y, p.x, p.y) <= PLAYER_HURT_RADIUS + pr.radius) {
        damagePlayer(world, pr.damage, ctx);
        world.projectiles.splice(i, 1);
      } else if (dist2D(pr.x, pr.y, c.x, c.y) <= CORE_RADIUS + pr.radius) {
        damageCore(world, Math.round(pr.damage * 0.72), ctx);
        world.projectiles.splice(i, 1);
      }
    }
  }

  // Hazards (telegraphed mortar rings)
  for (let i = world.hazards.length - 1; i >= 0; i--) {
    const h = world.hazards[i]!;
    h.timer -= dt;
    if (h.timer <= 0) {
      if (dist2D(h.x, h.y, p.x, p.y) <= h.radius + PLAYER_HURT_RADIUS * 0.7) {
        damagePlayer(world, h.damagePlayer, ctx);
      }
      if (dist2D(h.x, h.y, c.x, c.y) <= h.radius + CORE_RADIUS * 0.65) {
        damageCore(world, h.damageCore, ctx);
      }
      ctx.emit({ type: 'hazardExplode', x: h.x, y: h.y, radius: h.radius });
      world.hazards.splice(i, 1);
    }
  }

  // Portals
  for (let i = world.portals.length - 1; i >= 0; i--) {
    const pt = world.portals[i]!;
    pt.timer -= dt;
    if (pt.timer <= 0) {
      spawnEnemy(world, pt.kind, pt.x, pt.y);
      world.portals.splice(i, 1);
    }
  }

  // Pickups
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pk = world.pickups[i]!;
    pk.life -= dt;
    pk.vx *= Math.max(0, 1 - dt * 5);
    pk.vy *= Math.max(0, 1 - dt * 5);
    const d = dist2D(pk.x, pk.y, p.x, p.y);
    if (d < PICKUP_MAGNET_RANGE) {
      const pull = normalizeSafe2D(p.x - pk.x, p.y - pk.y);
      const speed = 340 * (1 - d / PICKUP_MAGNET_RANGE) + 120;
      pk.vx = pull.x * speed;
      pk.vy = pull.y * speed;
    }
    pk.x = clamp(pk.x + pk.vx * dt, ARENA_MIN_X + 20, ARENA_MAX_X - 20);
    pk.y = clamp(pk.y + pk.vy * dt, ARENA_MIN_Y + 20, ARENA_MAX_Y - 20);

    if (d <= 28) {
      let healAmt = 0;
      if (pk.kind === 'shard') {
        world.score += pk.value;
        p.overdrive = clamp(p.overdrive + 11, 0, OVERDRIVE_MAX);
      } else {
        healAmt = 24;
        p.hp = Math.min(p.maxHp, p.hp + healAmt);
        c.hp = Math.min(c.maxHp, c.hp + 30);
        p.healAuraTimer = Math.max(p.healAuraTimer, OVERDRIVE_HEAL_SEC * 0.85);
        world.score += 60;
      }
      ctx.emit({
        type: 'pickupCollected',
        kind: pk.kind,
        x: pk.x,
        y: pk.y,
        value: pk.value,
        healAmount: healAmt,
      });
      world.pickups.splice(i, 1);
      continue;
    }

    if (pk.life <= 0) {
      world.pickups.splice(i, 1);
    }
  }
}
